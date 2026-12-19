import { json, fetchWithTimeout, readBodyCapped, UUID_RE } from './_lib.js';
/* Admin-only client creation. Caller JWT verified, admin role checked in DB,
   service key stays server-side. Creates auth user + profile + shop +
   subscription. Password is set by admin and returned never.
   Body: { email, password, shopName, ownerName?, plan?, period? }
   period: 'monthly' (default) | 'six_months' | 'yearly' — paid plans get
   ends_at = now + period (never a lifetime paid subscription).
   The body is read with a streaming cap (never buffered unbounded).
   On any failure after the auth user is created, the shop (if created,
   or found by owner lookup when its id never came back) and the auth
   user are deleted again, so no half-created client remains. */
const MAX_BODY_BYTES = 16 * 1024;
const PERIOD_MONTHS = { monthly: 1, six_months: 6, yearly: 12 };
async function sb(env, path, opts = {}) {
  const { token, ...rest } = opts;
  const r = await fetchWithTimeout(env.SUPABASE_URL + path, {
    ...rest,
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      authorization: 'Bearer ' + (token || env.SUPABASE_SERVICE_ROLE_KEY),
      'content-type': 'application/json', ...(opts.headers || {}) }
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error('supabase ' + r.status);
  return data;
}
function addMonths(date, months) {
  const d = new Date(date);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}
export async function onRequestPost({ request, env }) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: 'not configured' }, 503);
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'unauthorized' }, 401);
  let me;
  try {
    me = await sb(env, '/auth/v1/user', { token });
  } catch {
    return json({ error: 'unauthorized' }, 401);
  }
  if (!me || !me.id) return json({ error: 'unauthorized' }, 401);
  let userId = null, shopId = null;
  try {
    const prof = await sb(env, '/rest/v1/profiles?id=eq.' + encodeURIComponent(me.id) + '&select=role');
    if (!prof || !prof[0] || prof[0].role !== 'admin') return json({ error: 'forbidden' }, 403);
    // Streaming cap: an oversized/chunked body is cut off at the cap,
    // never fully buffered (request.json() would buffer it all).
    const declared = Number(request.headers.get('content-length') || 0);
    if (declared > MAX_BODY_BYTES) return json({ error: 'payload too large' }, 413);
    const rawBody = await readBodyCapped(request, MAX_BODY_BYTES);
    if (rawBody === null) return json({ error: 'payload too large' }, 413);
    let b;
    try { b = JSON.parse(rawBody); } catch { b = null; }
    if (!b || typeof b !== 'object' || Array.isArray(b))
      return json({ error: 'invalid body' }, 400);
    const email = String(b.email || '').trim(), password = String(b.password || '');
    const shopName = String(b.shopName || '').trim(), ownerName = String(b.ownerName || '').trim();
    const planCode = ['free', 'basic', 'premium', 'business'].includes(b.plan) ? b.plan : 'free';
    // Object.hasOwn, not a bare lookup: period 'constructor'/'__proto__'
    // would otherwise resolve through the prototype chain to a truthy
    // non-number and slip past the validity check.
    const period = b.period == null || b.period === '' ? 'monthly' : b.period;
    const periodMonths = typeof period === 'string' && Object.hasOwn(PERIOD_MONTHS, period)
      ? PERIOD_MONTHS[period]
      : null;
    if (!email.includes('@') || password.length < 10 || !shopName || !periodMonths)
      return json({ error: 'email, 10+ char password, shopName and valid period required' }, 400);
    const plans = await sb(env, '/rest/v1/plans?code=eq.' + planCode + '&select=id');
    if (!plans || !plans[0] || !UUID_RE.test(String(plans[0].id || '')))
      return json({ error: 'plan not found' }, 400);
    const user = await sb(env, '/auth/v1/admin/users', { method: 'POST',
      body: JSON.stringify({ email, password, email_confirm: true }) });
    // Capture any id that came back BEFORE validating it, so the
    // rollback below can still delete the orphan auth user.
    userId = user && typeof user.id === 'string' && user.id ? user.id : null;
    if (!userId || !UUID_RE.test(userId)) throw new Error('auth user create returned no valid id');
    // The auth trigger already created the profile; upsert instead of
    // insert so this never conflicts with it.
    await sb(env, '/rest/v1/profiles?on_conflict=id', { method: 'POST',
      headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ id: userId, role: 'owner', full_name: ownerName || null }) });
    const shops = await sb(env, '/rest/v1/shops', { method: 'POST',
      headers: { prefer: 'return=representation' },
      body: JSON.stringify({ owner_id: userId, name: shopName, email }) });
    // Same capture-before-validate: a malformed response must not strand
    // the created shop (rollback also looks it up by owner, below).
    shopId = Array.isArray(shops) && shops[0] && typeof shops[0].id === 'string' && shops[0].id
      ? shops[0].id
      : null;
    if (!shopId || !UUID_RE.test(shopId)) throw new Error('shop create returned no valid id');
    const endsAt = planCode === 'free'
      ? null
      : addMonths(new Date(), periodMonths).toISOString();
    // Shop insert auto-created a Free subscription; update that row to the
    // chosen plan instead of inserting a second live subscription.
    const subs = await sb(env,
      '/rest/v1/subscriptions?shop_id=eq.' + encodeURIComponent(shopId) +
      '&select=id&order=created_at.desc&limit=1');
    if (subs && subs[0]) {
      await sb(env, '/rest/v1/subscriptions?id=eq.' + encodeURIComponent(subs[0].id),
        { method: 'PATCH', headers: { prefer: 'return=minimal' },
          body: JSON.stringify({ plan_id: plans[0].id, status: 'active',
            starts_at: new Date().toISOString(), ends_at: endsAt }) });
    } else {
      await sb(env, '/rest/v1/subscriptions', { method: 'POST',
        headers: { prefer: 'return=minimal' },
        body: JSON.stringify({ shop_id: shopId, plan_id: plans[0].id,
          status: 'active', ends_at: endsAt }) });
    }
    return json({ ok: true, shopId });
  } catch (err) {
    console.error('admin-create-client failed:', err && err.message);
    // Roll back: delete the shop first (owner FK is restrict), then the
    // auth user (cascades the profile). Best effort, never mask the error.
    // If the shop was created but its id never came back (malformed
    // response), find it by owner so it is not stranded as an orphan
    // that also blocks deleting the auth user.
    if ((!shopId || !UUID_RE.test(shopId)) && userId && UUID_RE.test(userId)) {
      const orphans = await sb(env,
        '/rest/v1/shops?owner_id=eq.' + encodeURIComponent(userId) + '&select=id')
        .catch(() => null);
      if (Array.isArray(orphans)) {
        for (const orphan of orphans) {
          if (orphan && UUID_RE.test(String(orphan.id || ''))) {
            await sb(env, '/rest/v1/shops?id=eq.' + encodeURIComponent(orphan.id),
              { method: 'DELETE', headers: { prefer: 'return=minimal' } }).catch(() => null);
          }
        }
      }
    }
    if (shopId) {
      await sb(env, '/rest/v1/shops?id=eq.' + encodeURIComponent(shopId),
        { method: 'DELETE', headers: { prefer: 'return=minimal' } }).catch(() => null);
    }
    if (userId) {
      await sb(env, '/auth/v1/admin/users/' + encodeURIComponent(userId),
        { method: 'DELETE' }).catch(() => null);
    }
    return json({ error: 'client creation failed' }, 500);
  }
}
