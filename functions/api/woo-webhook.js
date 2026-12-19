// POST /api/woo-webhook
// Receives WooCommerce order webhooks (order.created / order.updated),
// upserts the order into Supabase with the service-role key (bypasses RLS —
// this is the only public write path, and it is secret-gated), replaces its
// line items, and, only for a new order or a status change, writes an
// in-app notification + automation log entry and sends a Telegram alert.
//
// Auth (C1, per-shop secret): the shop is resolved first (header
// x-fluctuate-shop-id, ?shop=<uuid>, or env DEFAULT_SHOP_ID for the pilot),
// then the delivery is verified against THAT shop's shops.webhook_secret
// (read server-side with the service-role key; the column is not readable
// by authenticated users). The global env WOO_WEBHOOK_SECRET is accepted
// only when the resolved shop is the DEFAULT_SHOP_ID pilot shop, so one
// leaked secret can never write into another client's shop.
//   1. WooCommerce native: set the webhook "Secret" in Woo to the shop's
//      webhook_secret -> x-wc-webhook-signature HMAC is verified.
//   2. Simple shared secret header: x-fluctuate-webhook-secret: <secret>
//      (for manual tests / non-Woo senders).
//
// Replay guard (M1): date_modified_gmt is REQUIRED (missing = 400, never
// treated as fresh), a future date beyond now+10min is rejected, and a
// delivery older than the stored order's is acked and ignored. An
// identical retry is acked only after verifying the stored line items
// match the payload: if the first delivery stored the order but failed
// replacing its items (500, so Woo retries), the identical retry falls
// through and re-inserts the items instead of acking them away.
// NOTE: two identical deliveries racing concurrently can still
// both pass the existing-order check before either writes; closing that
// needs a transactional ingest RPC in the DB (advisory lock + upsert in
// one transaction), deferred until it can be tested against a live DB.
// Notifications/Telegram fire only on insert or status change, never on
// plain retries/updates. Per-shop secrets shorter than 32 chars are
// refused (also a DB check constraint).
//
// Hardening (M6): 256KB body cap, field/item caps, type validation, and
// generic error responses (details go to server logs only).
// Telegram (M4): alerts go to shops.telegram_chat_id only; there is no
// global fallback chat for shop alerts.
//
// Env vars (names only, set in Cloudflare Pages): SUPABASE_URL,
// SUPABASE_SERVICE_ROLE_KEY, WOO_WEBHOOK_SECRET (pilot shop only),
// DEFAULT_SHOP_ID (optional), TELEGRAM_BOT_TOKEN.

import {
  json,
  safeEqual,
  verifyWooSignature,
  supabaseInsert,
  supabaseDelete,
  supabaseSelect,
  sendTelegram,
  escapeHtml,
  readBodyCapped,
  UUID_RE,
} from "./_lib.js";

// Woo status -> our order_status enum.
const STATUS_MAP = {
  pending: "pending",
  "on-hold": "on_hold",
  processing: "processing",
  completed: "completed",
  cancelled: "cancelled",
  refunded: "refunded",
  failed: "failed",
  "checkout-draft": "pending",
};

const MAX_BODY_BYTES = 256 * 1024;
const MAX_ITEMS = 100;

function num(v) {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) && n >= 0 && n <= 1e9 ? n : null;
}
// String field with a length cap; undefined/null -> null, wrong type -> throw.
function str(v, cap) {
  if (v == null) return null;
  if (typeof v !== "string") throw new Error("field type");
  const t = v.trim();
  return t ? t.slice(0, cap) : null;
}
function obj(v) {
  if (v == null) return {};
  if (typeof v !== "object" || Array.isArray(v)) throw new Error("field type");
  return v;
}
// Woo sends "2026-12-19T10:00:00" GMT without a zone designator.
function wooDate(v) {
  if (v == null || v === "") return null;
  if (typeof v !== "string") throw new Error("date type");
  const iso = /Z$|[+-]\d{2}:?\d{2}$/.test(v) ? v : `${v}Z`;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) throw new Error("invalid date");
  return ms;
}

// Key-order-independent JSON compare (stored raw_payload comes back from
// jsonb with normalized key order, so plain stringify would mismatch).
function canonical(v) {
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort()
      .map((k) => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
  }
  return JSON.stringify(v);
}

// Stored order_items vs the payload's mapped items, order-insensitive.
// unit_price comes back from PostgREST as a numeric string ("100.00"),
// so compare numerically; sku null/undefined normalize together.
function itemKey(it) {
  return canonical({
    name: it.name ?? null,
    sku: it.sku ?? null,
    quantity: Number(it.quantity),
    // numeric(12,2) storage rounds to cents; compare at that precision
    // so a 10.999 payload price does not mismatch its stored 11.00
    // on every identical retry.
    unit_price: Math.round(Number(it.unit_price) * 100) / 100,
  });
}
function itemsMatch(stored, expected) {
  if (!Array.isArray(stored) || stored.length !== expected.length) return false;
  const a = stored.map(itemKey).sort();
  const b = expected.map(itemKey).sort();
  return a.every((k, i) => k === b[i]);
}

export async function onRequestPost({ request, env }) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error("woo-webhook: server not configured");
    return json({ ok: false, error: "server not configured" }, 500);
  }

  // No signature header at all: reject before reading the body or
  // touching the DB. All pre-auth failures are a uniform 401 so the
  // endpoint is not an oracle for shop existence or secret setup.
  const wooSig = request.headers.get("x-wc-webhook-signature");
  const sharedSecret = request.headers.get("x-fluctuate-webhook-secret");
  if (!wooSig && !sharedSecret) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  // --- body cap (M6, streaming: never buffer past the cap) ----------------
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) return json({ ok: false, error: "payload too large" }, 413);
  const rawBody = await readBodyCapped(request, MAX_BODY_BYTES);
  if (rawBody === null) {
    return json({ ok: false, error: "payload too large" }, 413);
  }

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  // --- resolve shop, then verify against that shop's secret (C1) ---------
  const url = new URL(request.url);
  const shopId =
    request.headers.get("x-fluctuate-shop-id") ||
    url.searchParams.get("shop") ||
    env.DEFAULT_SHOP_ID ||
    "";
  if (!UUID_RE.test(shopId)) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  let shop;
  try {
    const shops = await supabaseSelect(
      env,
      "shops",
      { id: shopId },
      "id,name,status,telegram_chat_id,webhook_secret"
    );
    shop = shops[0] || null;
  } catch (err) {
    console.error("woo-webhook: shop lookup failed:", err.message);
    return json({ ok: false, error: "internal error" }, 500);
  }
  if (!shop) return json({ ok: false, error: "unauthorized" }, 401);

  const MIN_SECRET_LEN = 32;
  const candidates = [];
  if (shop.webhook_secret && shop.webhook_secret.length >= MIN_SECRET_LEN) {
    candidates.push(shop.webhook_secret);
  } else if (shop.webhook_secret) {
    console.error("woo-webhook: per-shop secret below minimum length for shop", shopId);
  }
  // Global secret: pilot shop only, never a master key for every shop.
  if (env.WOO_WEBHOOK_SECRET && env.WOO_WEBHOOK_SECRET.length >= MIN_SECRET_LEN
      && env.DEFAULT_SHOP_ID && shopId === env.DEFAULT_SHOP_ID) {
    candidates.push(env.WOO_WEBHOOK_SECRET);
  }
  if (!candidates.length) {
    console.error("woo-webhook: no webhook secret configured for shop", shopId);
    return json({ ok: false, error: "unauthorized" }, 401);
  }
  let authed = false;
  for (const secret of candidates) {
    if (
      (wooSig && (await verifyWooSignature(rawBody, wooSig, secret))) ||
      (sharedSecret && safeEqual(sharedSecret, secret))
    ) {
      authed = true;
      break;
    }
  }
  if (!authed) return json({ ok: false, error: "unauthorized" }, 401);

  // Woo sends a ping ({"webhook_id": ...}) when a webhook is first saved.
  if (payload.webhook_id && !payload.id) return json({ ok: true, ping: true });

  // Suspended/closed shops accept no orders (C2).
  if (shop.status !== "active") {
    console.error("woo-webhook: shop not active:", shopId, shop.status);
    return json({ ok: false, error: "shop not active" }, 403);
  }

  // --- validate + map Woo order -> orders row (M6) ------------------------
  let orderRow, items, modifiedMs;
  try {
    if (!Number.isInteger(payload.id) || payload.id <= 0) throw new Error("id");
    if (typeof payload.status !== "string" || !Object.hasOwn(STATUS_MAP, payload.status)) {
      throw new Error("status");
    }
    const billing = obj(payload.billing);
    const shipping = obj(payload.shipping);
    const customerName =
      [str(billing.first_name, 100), str(billing.last_name, 100)].filter(Boolean).join(" ") ||
      [str(shipping.first_name, 100), str(shipping.last_name, 100)].filter(Boolean).join(" ") ||
      null;
    const address =
      [str(billing.address_1, 300), str(billing.address_2, 300)].filter(Boolean).join(", ") || null;
    const total = num(payload.total);
    const shippingTotal = num(payload.shipping_total ?? 0);
    const discountTotal = num(payload.discount_total ?? 0);
    if (total === null || shippingTotal === null || discountTotal === null) {
      throw new Error("amounts");
    }
    const createdMs = wooDate(payload.date_created_gmt);
    modifiedMs = wooDate(payload.date_modified_gmt);
    // Replay safety: without date_modified_gmt freshness cannot be proven,
    // so the delivery is rejected instead of being treated as new.
    if (modifiedMs === null) throw new Error("date_modified_gmt required");
    const futureLimit = Date.now() + 10 * 60 * 1000; // 10min clock-skew tolerance
    if (modifiedMs > futureLimit || (createdMs && createdMs > futureLimit)) {
      throw new Error("date in future");
    }
    const paidMs = wooDate(payload.date_paid_gmt ?? payload.date_paid);
    const rawItems = payload.line_items == null ? [] : payload.line_items;
    if (!Array.isArray(rawItems) || rawItems.length > MAX_ITEMS) throw new Error("items");
    items = rawItems.map((it) => {
      const item = obj(it);
      const qty = Number(item.quantity);
      const price = num(item.price ?? 0);
      if (!Number.isInteger(qty) || qty < 1 || qty > 10000 || price === null) {
        throw new Error("item fields");
      }
      return {
        name: str(item.name, 500) || "Item",
        sku: str(item.sku, 100),
        quantity: qty,
        unit_price: price,
      };
    });
    orderRow = {
      shop_id: shopId,
      woo_order_id: payload.id,
      order_number:
        (typeof payload.number === "string" || typeof payload.number === "number"
          ? str(String(payload.number), 50)
          : null) || String(payload.id),
      source: "woocommerce",
      status: STATUS_MAP[payload.status],
      customer_name: customerName,
      customer_phone: str(billing.phone, 30),
      customer_email: str(billing.email, 254),
      customer_address: address,
      customer_district: str(billing.city, 100) || str(billing.state, 100),
      subtotal: Math.max(0, total - shippingTotal + discountTotal),
      delivery_charge: shippingTotal,
      discount: discountTotal,
      total,
      currency: str(payload.currency, 10) || "BDT",
      payment_method: str(payload.payment_method, 50),
      payment_status: paidMs ? "paid" : "unpaid",
      note: str(payload.customer_note, 2000),
      raw_payload: payload,
      ordered_at: createdMs ? new Date(createdMs).toISOString() : new Date().toISOString(),
    };
  } catch (err) {
    console.error("woo-webhook: invalid order payload:", err.message);
    return json({ ok: false, error: "invalid payload" }, 400);
  }

  // --- replay guard + notify decision (M1) --------------------------------
  let existing = null;
  let repairNotify = false;
  try {
    const rows = await supabaseSelect(
      env,
      "orders",
      { shop_id: shopId, woo_order_id: payload.id },
      "id,status,raw_payload,updated_at"
    );
    existing = rows[0] || null;
  } catch (err) {
    console.error("woo-webhook: existing-order lookup failed:", err.message);
    return json({ ok: false, error: "internal error" }, 500);
  }
  if (existing) {
    let storedMs = null;
    try {
      storedMs = wooDate(existing.raw_payload && existing.raw_payload.date_modified_gmt);
    } catch {
      storedMs = null;
    }
    // Legacy rows without a stored modified date fall back to updated_at,
    // so an old replay still cannot overwrite a newer stored order.
    if (storedMs === null && existing.updated_at) {
      const upd = Date.parse(existing.updated_at);
      if (Number.isFinite(upd)) storedMs = upd;
    }
    if (storedMs && modifiedMs < storedMs) {
      return json({ ok: true, stale: true, order_id: existing.id });
    }
    // Equal modified timestamp + identical payload = a retry of the
    // delivery already stored: ack without re-writing or re-notifying,
    // BUT only once the stored line items actually match. The order row
    // is upserted before its items are replaced, so a failure between
    // the two leaves a stored order with missing/stale items; acking
    // the retry here would lose those items permanently. On mismatch,
    // fall through: the upsert is a no-op rewrite and items are
    // replaced. Notification fires only if none exists yet.
    // Equal timestamp with different content is a same-second update and
    // is still processed.
    if (storedMs && modifiedMs === storedMs && existing.raw_payload
        && canonical(payload) === canonical(existing.raw_payload)) {
      let storedItems;
      try {
        storedItems = await supabaseSelect(
          env,
          "order_items",
          { order_id: existing.id },
          "name,sku,quantity,unit_price"
        );
      } catch (err) {
        // Cannot prove the items are synced: 500 so Woo retries again
        // rather than acking a possibly item-less order.
        console.error("woo-webhook: stored-items lookup failed:", err.message);
        return json({ ok: false, error: "internal error" }, 500);
      }
      if (itemsMatch(storedItems, items)) {
        return json({ ok: true, stale: true, order_id: existing.id });
      }
      console.error("woo-webhook: identical retry repairing line items for order", existing.id);
      // The failed first delivery also never reached the notification
      // step. If no notification exists for this order yet, this repair
      // delivery sends it (once); if one exists, stay silent.
      try {
        const prior = await supabaseSelect(
          env, "notifications", { order_id: existing.id }, "id");
        repairNotify = !prior || prior.length === 0;
      } catch (err) {
        console.error("woo-webhook: notification lookup failed:", err.message);
      }
    }
  }
  const shouldNotify = !existing || existing.status !== orderRow.status || repairNotify;

  let saved;
  try {
    // Upsert on (shop_id, woo_order_id): Woo retries / order.updated events
    // update the same row instead of creating duplicates. DB triggers
    // enforce subscription/plan limits on insert.
    saved = await supabaseInsert(env, "orders", [orderRow], {
      onConflict: "shop_id,woo_order_id",
    });
  } catch (err) {
    // 500 makes WooCommerce retry later, which is what we want on DB errors.
    console.error("woo-webhook: order upsert failed:", err.message);
    return json({ ok: false, error: "internal error" }, 500);
  }
  const order = saved && saved[0];
  if (!order) {
    console.error("woo-webhook: order upsert returned no row");
    return json({ ok: false, error: "internal error" }, 500);
  }

  // --- replace line items (idempotent across retries) ---------------------
  try {
    await supabaseDelete(env, "order_items", { order_id: order.id });
    if (items.length) {
      await supabaseInsert(
        env,
        "order_items",
        items.map((it) => ({ order_id: order.id, shop_id: shopId, ...it }))
      );
    }
  } catch (err) {
    console.error("woo-webhook: line items failed:", err.message);
    return json({ ok: false, error: "internal error" }, 500);
  }

  if (!shouldNotify) return json({ ok: true, order_id: order.id, notified: false });

  // --- notification + automation log + Telegram (best effort) -------------
  const topic = String(request.headers.get("x-wc-webhook-topic") || "order").slice(0, 100);
  const title = !existing
    ? `নতুন অর্ডার #${orderRow.order_number}`
    : `অর্ডার আপডেট #${orderRow.order_number}`;
  const body =
    `${orderRow.customer_name || "Customer"} · ${orderRow.customer_phone || "-"} · ` +
    `৳${orderRow.total} · ${orderRow.status}`;

  // M4: per-shop chat only, no global fallback.
  const telegramOk = shop.telegram_chat_id
    ? await sendTelegram(
        env,
        shop.telegram_chat_id,
        `<b>${escapeHtml(title)}</b>\n` +
          `${escapeHtml(shop.name || "Shop")}\n` +
          `নাম: ${escapeHtml(orderRow.customer_name || "-")}\n` +
          `ফোন: ${escapeHtml(orderRow.customer_phone || "-")}\n` +
          `ঠিকানা: ${escapeHtml(orderRow.customer_address || "-")}\n` +
          `মোট: ৳${orderRow.total} (${escapeHtml(orderRow.payment_method || "cod")})`
      )
    : false;

  try {
    await supabaseInsert(env, "notifications", [
      {
        shop_id: shopId,
        order_id: order.id,
        channel: "in_app",
        title,
        body,
        status: "sent",
        sent_at: new Date().toISOString(),
        metadata: { woo_order_id: payload.id, topic },
      },
    ]);
    await supabaseInsert(env, "automation_log", [
      {
        shop_id: shopId,
        order_id: order.id,
        event_type: "woo_webhook_received",
        status: "success",
        message: `${topic} -> order #${orderRow.order_number}, telegram=${telegramOk ? "sent" : "skipped/failed"}`,
        payload: { woo_order_id: payload.id, topic, telegram_ok: telegramOk },
      },
    ]);
  } catch (err) {
    // Log/notification failure: order is saved, still ack Woo with 200.
    console.error("woo-webhook: notification/log failed:", err.message);
  }

  return json({ ok: true, order_id: order.id, notified: true, telegram: telegramOk });
}

// Anything other than POST is not a webhook.
export async function onRequestGet() {
  return json({ ok: true, service: "woo-webhook", method: "POST only" });
}
