// POST /api/telegram-test
// Sends one test Telegram message so the bot token / chat id setup can be
// verified without placing a real WooCommerce order.
//
// Guarded by env ADMIN_TEST_SECRET: send header
//   x-fluctuate-admin-secret: <ADMIN_TEST_SECRET>
// Optional JSON body: { "text": "..." }. The destination is ALWAYS env
// TELEGRAM_CHAT_ID: a body chat_id naming any other chat is rejected, so
// this endpoint can never be used to message arbitrary chats.
//
// Env vars (names only): TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, ADMIN_TEST_SECRET

import { json, safeEqual, sendTelegram, escapeHtml, readBodyCapped } from "./_lib.js";

export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_TEST_SECRET || env.ADMIN_TEST_SECRET.length < 32
      || !env.TELEGRAM_BOT_TOKEN) {
    return json({ ok: false, error: "server not configured" }, 500);
  }
  const given = request.headers.get("x-fluctuate-admin-secret");
  if (!given || !safeEqual(given, env.ADMIN_TEST_SECRET)) {
    return json({ ok: false, error: "unauthorized" }, 401);
  }

  // Body cap: this endpoint only needs an optional short text/chat_id.
  const MAX_BODY_BYTES = 8 * 1024;
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY_BYTES) {
    return json({ ok: false, error: "payload too large" }, 413);
  }
  const rawBody = await readBodyCapped(request, MAX_BODY_BYTES);
  if (rawBody === null) {
    return json({ ok: false, error: "payload too large" }, 413);
  }
  let body = {};
  try {
    body = rawBody ? JSON.parse(rawBody) : {};
  } catch {
    body = {};
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) body = {};
  if (!env.TELEGRAM_CHAT_ID) {
    return json({ ok: false, error: "no chat id configured" }, 500);
  }
  if (body.chat_id != null && String(body.chat_id) !== String(env.TELEGRAM_CHAT_ID)) {
    return json({ ok: false, error: "chat_id not allowed" }, 400);
  }
  const chatId = env.TELEGRAM_CHAT_ID;

  const text = body.text
    ? escapeHtml(String(body.text).slice(0, 500))
    : "<b>Fluctuate Dashboard</b>\nTelegram test message — bot connection OK.";

  const ok = await sendTelegram(env, chatId, text);
  return json({ ok }, ok ? 200 : 502);
}

export async function onRequestGet() {
  return json({ ok: true, service: "telegram-test", method: "POST only" });
}
