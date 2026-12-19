// Shared helpers for Fluctuate Dashboard Cloudflare Pages Functions.
// Files starting with "_" are not routed by Pages; they are import-only.
//
// SECRETS: never hardcode values here. All secrets come from env vars set in
// the Cloudflare Pages project (Settings -> Environment variables):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
//   WOO_WEBHOOK_SECRET (pilot shop only; per-shop secrets live in
//   shops.webhook_secret), TELEGRAM_BOT_TOKEN,
//   TELEGRAM_CHAT_ID (admin test endpoint only, never a shop fallback),
//   DEFAULT_SHOP_ID, ADMIN_TEST_SECRET

// Every outbound fetch gets a hard timeout so a hung upstream cannot
// hold the function (and a webhook delivery) open indefinitely.
export function fetchWithTimeout(url, opts = {}, ms = 10000) {
  const signal = typeof AbortSignal !== "undefined" && AbortSignal.timeout
    ? AbortSignal.timeout(ms)
    : undefined;
  return fetch(url, { ...opts, signal: opts.signal || signal });
}

// Streaming body cap: reads at most maxBytes+1 and cancels the stream
// past the cap, so an oversized/chunked body is never fully buffered.
// Returns the decoded text, or null when the cap is exceeded.
export async function readBodyCapped(request, maxBytes) {
  if (!request.body) {
    const t = await request.text();
    return new TextEncoder().encode(t).length > maxBytes ? null : t;
  }
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const buf = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { buf.set(c, off); off += c.byteLength; }
  return new TextDecoder().decode(buf);
}

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

// Constant-time string comparison (length leak only, acceptable here).
export function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0;
}

// WooCommerce native webhook signature: base64(HMAC-SHA256(rawBody, secret)).
// Sent in the x-wc-webhook-signature header when a secret is set in Woo.
export async function verifyWooSignature(rawBody, signatureB64, secret) {
  if (!signatureB64 || !secret) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const expected = btoa(String.fromCharCode(...new Uint8Array(sig)));
  return safeEqual(expected, signatureB64.trim());
}

function supabaseHeaders(env, extra = {}) {
  return {
    apikey: env.SUPABASE_SERVICE_ROLE_KEY,
    authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    "content-type": "application/json",
    ...extra,
  };
}

// L1: table/column allowlists + encoded filter values, so no caller can
// smuggle PostgREST operators (or another table) through a filter string.
const ALLOWED_TABLES = new Set([
  "shops", "orders", "order_items", "notifications", "automation_log",
]);
const COLUMN_RE = /^[a-z][a-z0-9_]*$/;

function checkTable(table) {
  if (!ALLOWED_TABLES.has(table)) throw new Error(`table not allowed: ${table}`);
}
function checkColumns(list, what) {
  const cols = String(list).split(",").map((c) => c.trim());
  if (!cols.length || cols.some((c) => !COLUMN_RE.test(c))) {
    throw new Error(`invalid ${what}: ${list}`);
  }
  return cols.join(",");
}
// filters: { column: value } -> "column=eq.<encoded>" pairs only.
function filterQuery(filters) {
  return Object.entries(filters || {})
    .map(([col, val]) => {
      if (!COLUMN_RE.test(col)) throw new Error(`invalid filter column: ${col}`);
      return `${col}=eq.${encodeURIComponent(String(val))}`;
    })
    .join("&");
}

// POST rows to a table via PostgREST. Returns parsed JSON (or null).
// opts.onConflict: column list for upsert, e.g. "shop_id,woo_order_id".
export async function supabaseInsert(env, table, rows, opts = {}) {
  checkTable(table);
  const qs = opts.onConflict
    ? `?on_conflict=${encodeURIComponent(checkColumns(opts.onConflict, "on_conflict"))}`
    : "";
  const prefer = opts.onConflict
    ? "resolution=merge-duplicates,return=representation"
    : "return=representation";
  const res = await fetchWithTimeout(`${env.SUPABASE_URL}/rest/v1/${table}${qs}`, {
    method: "POST",
    headers: supabaseHeaders(env, { prefer }),
    body: JSON.stringify(rows),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase insert into ${table} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : null;
}

// DELETE rows matching equality filters, e.g. { order_id: "<uuid>" }.
export async function supabaseDelete(env, table, filters) {
  checkTable(table);
  const qs = filterQuery(filters);
  if (!qs) throw new Error("refusing unfiltered delete");
  const res = await fetchWithTimeout(`${env.SUPABASE_URL}/rest/v1/${table}?${qs}`, {
    method: "DELETE",
    headers: supabaseHeaders(env, { prefer: "return=minimal" }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Supabase delete from ${table} failed (${res.status}): ${text.slice(0, 300)}`);
  }
}

// GET rows matching equality filters; select is a column list.
export async function supabaseSelect(env, table, filters, select) {
  checkTable(table);
  const parts = [];
  const fq = filterQuery(filters);
  if (fq) parts.push(fq);
  if (select) parts.push(`select=${encodeURIComponent(checkColumns(select, "select"))}`);
  const res = await fetchWithTimeout(`${env.SUPABASE_URL}/rest/v1/${table}?${parts.join("&")}`, {
    headers: supabaseHeaders(env),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Supabase select from ${table} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : [];
}

// Send a Telegram message. Best-effort: returns true/false, never throws.
export async function sendTelegram(env, chatId, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !chatId) return false;
  try {
    const res = await fetchWithTimeout(
      `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: "HTML",
          disable_web_page_preview: true,
        }),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

export function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
