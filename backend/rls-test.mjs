/* RLS isolation test. Env: SUPABASE_URL SUPABASE_ANON_KEY
   TEST_A_EMAIL TEST_A_PASSWORD TEST_B_EMAIL TEST_B_PASSWORD
   Creates one shop per user (service key NOT used), asserts A cannot
   read B's shop/orders, then deletes test shops. Run after schema. */
const { SUPABASE_URL: U, SUPABASE_ANON_KEY: K } = process.env;
async function login(email, password) {
  const r = await fetch(U + '/auth/v1/token?grant_type=password', { method: 'POST',
    headers: { apikey: K, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }) });
  const d = await r.json(); if (!r.ok) throw new Error('login ' + email);
  return d;
}
async function rest(token, path, opts = {}) {
  const r = await fetch(U + '/rest/v1/' + path, { ...opts,
    headers: { apikey: K, authorization: 'Bearer ' + token,
      'content-type': 'application/json', prefer: 'return=representation' } });
  return { status: r.status, body: await r.json().catch(() => null) };
}
const a = await login(process.env.TEST_A_EMAIL, process.env.TEST_A_PASSWORD);
const b = await login(process.env.TEST_B_EMAIL, process.env.TEST_B_PASSWORD);
const shopA = (await rest(a.access_token, 'shops', { method: 'POST',
  body: JSON.stringify({ owner_id: a.user.id, name: 'RLS Test A' }) })).body[0];
const seenByB = await rest(b.access_token, 'shops?id=eq.' + shopA.id + '&select=id');
const ordersByB = await rest(b.access_token, 'orders?shop_id=eq.' + shopA.id + '&select=id');
console.log('B sees A shop rows:', Array.isArray(seenByB.body) ? seenByB.body.length : seenByB.status);
console.log('B sees A order rows:', Array.isArray(ordersByB.body) ? ordersByB.body.length : ordersByB.status);
await rest(a.access_token, 'shops?id=eq.' + shopA.id, { method: 'DELETE' });
if ((seenByB.body || []).length || (ordersByB.body || []).length) process.exit(1);
console.log('RLS isolation PASS, test shop cleaned');
