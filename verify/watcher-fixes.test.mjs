/* Mocked regression tests for the Watcher FAIL fixes. No network, no
   real keys: global fetch is stubbed per test.
   Run: node --test verify/watcher-fixes.test.mjs */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { onRequestPost as webhook } from '../functions/api/woo-webhook.js';
import { onRequestGet as config } from '../functions/api/config.js';
import { onRequestPost as adminCreate } from '../functions/api/admin-create-client.js';

const SHOP_ID = '11111111-1111-4111-8111-111111111111';
const ORDER_ID = '22222222-2222-4222-8222-222222222222';
const ADMIN_ID = '33333333-3333-4333-8333-333333333333';
const USER_ID = '44444444-4444-4444-8444-444444444444';
const NEW_SHOP_ID = '55555555-5555-4555-8555-555555555555';
const SECRET = 's'.repeat(40);
const jsonRes = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json' },
});

/* ---- 1. Webhook: identical retry after item-insert failure re-inserts ---- */
test('webhook identical retry repairs line items, then acks as stale', async () => {
  const now = new Date().toISOString().slice(0, 19);
  const payload = {
    id: 42, status: 'processing', number: '42', total: '500.00',
    shipping_total: '60.00', discount_total: '0.00', currency: 'BDT',
    payment_method: 'cod', date_created_gmt: now, date_modified_gmt: now,
    billing: { first_name: 'Test', last_name: 'Buyer', phone: '01700000000' },
    line_items: [
      { name: 'Widget', sku: 'W-1', quantity: 2, price: '200.00' },
      { name: 'Gadget', sku: null, quantity: 1, price: '40.00' },
    ],
  };
  const state = { order: null, items: [], notifications: [], itemInsertFails: 1, itemDeletes: 0, itemInserts: 0 };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = new URL(url);
    const method = opts.method || 'GET';
    if (u.pathname.endsWith('/shops')) {
      return jsonRes([{ id: SHOP_ID, name: 'Shop', status: 'active', telegram_chat_id: null, webhook_secret: SECRET }]);
    }
    if (u.pathname.endsWith('/orders') && method === 'GET') {
      return jsonRes(state.order ? [state.order] : []);
    }
    if (u.pathname.endsWith('/orders') && method === 'POST') {
      const row = JSON.parse(opts.body)[0];
      state.order = { id: ORDER_ID, status: row.status, raw_payload: row.raw_payload, updated_at: new Date().toISOString() };
      return jsonRes([{ id: ORDER_ID }]);
    }
    if (u.pathname.endsWith('/order_items') && method === 'GET') {
      // PostgREST returns numeric as string; matcher must cope.
      return jsonRes(state.items.map((it) => ({ ...it, unit_price: Number(it.unit_price).toFixed(2) })));
    }
    if (u.pathname.endsWith('/order_items') && method === 'DELETE') {
      state.itemDeletes += 1; state.items = []; return new Response(null, { status: 204 });
    }
    if (u.pathname.endsWith('/order_items') && method === 'POST') {
      if (state.itemInsertFails > 0) { state.itemInsertFails -= 1; return jsonRes({ error: 'boom' }, 500); }
      state.itemInserts += 1; state.items = JSON.parse(opts.body);
      return jsonRes(state.items);
    }
    if (u.pathname.endsWith('/notifications') && method === 'GET') return jsonRes(state.notifications);
    if (u.pathname.endsWith('/notifications') && method === 'POST') {
      state.notifications.push(...JSON.parse(opts.body)); return jsonRes([]);
    }
    if (u.pathname.endsWith('/automation_log')) return jsonRes([]);
    throw new Error('unexpected fetch ' + method + ' ' + url);
  };
  const env = { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'svc' };
  const deliver = () => webhook({
    request: new Request('https://app.test/api/woo-webhook', {
      method: 'POST',
      headers: { 'x-fluctuate-shop-id': SHOP_ID, 'x-fluctuate-webhook-secret': SECRET, 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    env,
  });
  try {
    const first = await deliver();
    assert.equal(first.status, 500, 'item insert failure must 500 so Woo retries');
    assert.equal(state.items.length, 0);

    const retry = await deliver();
    assert.equal(retry.status, 200);
    const retryBody = await retry.json();
    assert.notEqual(retryBody.stale, true, 'identical retry must not stale-ack missing items');
    assert.equal(state.items.length, 2, 'retry re-inserted the line items');
    assert.deepEqual(state.items.map((i) => i.name).sort(), ['Gadget', 'Widget']);
    assert.equal(state.notifications.length, 1, 'repair retry sends the lost notification once');

    const deletesBefore = state.itemDeletes, insertsBefore = state.itemInserts;
    const third = await deliver();
    assert.equal(third.status, 200);
    assert.equal((await third.json()).stale, true, 'once items match, identical retry acks stale');
    assert.equal(state.itemDeletes, deletesBefore, 'no item churn on true duplicate');
    assert.equal(state.itemInserts, insertsBefore);
    assert.equal(state.notifications.length, 1, 'no duplicate notification');
  } finally {
    globalThis.fetch = realFetch;
  }
});

/* ---- 3. Config: trim key before secret check, serve trimmed ---- */
test('config trims key before secret check and serves trimmed', async () => {
  const jwt = (role) => 'h.' + Buffer.from(JSON.stringify({ role })).toString('base64url') + '.s';
  let res = await config({ env: { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: '  sb_secret_leaked\n' } });
  assert.equal(res.status, 503, 'whitespace-padded sb_secret_ must be refused');
  res = await config({ env: { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: '\n ' + jwt('service_role') + ' ' } });
  assert.equal(res.status, 503, 'padded service_role JWT must be refused');
  res = await config({ env: { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: '  sb_publishable_abc\n' } });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).supabaseAnonKey, 'sb_publishable_abc', 'served trimmed');
  res = await config({ env: { SUPABASE_URL: 'https://sb.test', SUPABASE_ANON_KEY: '   ' } });
  assert.equal(res.status, 503, 'blank-after-trim is unconfigured');
});

/* ---- 2 + 8. Admin-create: period hasOwn, body cap, id validation/rollback ---- */
function adminFetchMock(overrides = {}) {
  const calls = [];
  const handler = async (url, opts = {}) => {
    const u = new URL(url);
    const method = opts.method || 'GET';
    calls.push({ path: u.pathname + u.search, method });
    if (u.pathname === '/auth/v1/user') return jsonRes({ id: ADMIN_ID });
    if (u.pathname === '/rest/v1/profiles' && method === 'GET') return jsonRes([{ role: 'admin' }]);
    if (u.pathname === '/rest/v1/plans') return jsonRes([{ id: NEW_SHOP_ID }]);
    if (u.pathname === '/auth/v1/admin/users' && method === 'POST') {
      return jsonRes(overrides.createdUser ?? { id: USER_ID });
    }
    if (u.pathname.startsWith('/auth/v1/admin/users/') && method === 'DELETE') return jsonRes({});
    if (u.pathname === '/rest/v1/profiles' && method === 'POST') return new Response(null, { status: 201 });
    if (u.pathname === '/rest/v1/shops' && method === 'POST') {
      return jsonRes(overrides.createdShops ?? [{ id: NEW_SHOP_ID }]);
    }
    if (u.pathname === '/rest/v1/shops' && method === 'GET') {
      return jsonRes(overrides.orphanShops ?? []);
    }
    if (u.pathname === '/rest/v1/shops' && method === 'DELETE') return new Response(null, { status: 204 });
    if (u.pathname === '/rest/v1/subscriptions' && method === 'GET') return jsonRes([]);
    if (u.pathname === '/rest/v1/subscriptions') return new Response(null, { status: 201 });
    throw new Error('unexpected fetch ' + method + ' ' + url);
  };
  return { calls, handler };
}
async function runAdmin(body, overrides) {
  const { calls, handler } = adminFetchMock(overrides);
  const realFetch = globalThis.fetch;
  globalThis.fetch = handler;
  try {
    const res = await adminCreate({
      request: new Request('https://app.test/api/admin-create-client', {
        method: 'POST',
        headers: { authorization: 'Bearer token', 'content-type': 'application/json' },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      }),
      env: { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'svc' },
    });
    return { res, calls };
  } finally {
    globalThis.fetch = realFetch;
  }
}
const validBody = { email: 'owner@example.com', password: 'long-enough-1', shopName: 'Shop' };

test('admin-create rejects prototype-chain period values', async () => {
  for (const period of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 12, {}]) {
    const { res, calls } = await runAdmin({ ...validBody, period });
    assert.equal(res.status, 400, `period ${JSON.stringify(period)} must be rejected`);
    assert.ok(!calls.some((c) => c.path === '/auth/v1/admin/users'), 'no user created');
  }
  const { res } = await runAdmin({ ...validBody, plan: 'premium', period: 'yearly' });
  assert.equal(res.status, 200, 'valid period still works');
});

test('admin-create caps body size (streaming)', async () => {
  const big = JSON.stringify({ ...validBody, shopName: 'x'.repeat(64 * 1024) });
  const { res, calls } = await runAdmin(big);
  assert.equal(res.status, 413);
  assert.ok(!calls.some((c) => c.path === '/auth/v1/admin/users'), 'no user created');

  // Chunked body with no content-length: the streaming reader must cut
  // it off at the cap instead of buffering the whole thing.
  const { calls: calls2, handler } = adminFetchMock();
  const realFetch = globalThis.fetch;
  globalThis.fetch = handler;
  try {
    const chunk = new TextEncoder().encode('x'.repeat(8192));
    const stream = new ReadableStream({
      start(controller) {
        for (let i = 0; i < 16; i++) controller.enqueue(chunk);
        controller.close();
      },
    });
    const res2 = await adminCreate({
      request: new Request('https://app.test/api/admin-create-client', {
        method: 'POST',
        headers: { authorization: 'Bearer token', 'content-type': 'application/json' },
        body: stream, duplex: 'half',
      }),
      env: { SUPABASE_URL: 'https://sb.test', SUPABASE_SERVICE_ROLE_KEY: 'svc' },
    });
    assert.equal(res2.status, 413, 'chunked oversized body capped while streaming');
    assert.ok(!calls2.some((c) => c.path === '/auth/v1/admin/users'));
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('admin-create validates user.id and rolls back the orphan', async () => {
  const { res, calls } = await runAdmin(validBody, { createdUser: { id: 'not-a-uuid' } });
  assert.equal(res.status, 500);
  assert.ok(calls.some((c) => c.method === 'DELETE' && c.path === '/auth/v1/admin/users/not-a-uuid'),
    'auth user deleted in rollback');
});

test('admin-create validates shops[0].id and rolls back shop + user', async () => {
  const { res, calls } = await runAdmin(validBody, {
    createdShops: [{}],
    orphanShops: [{ id: NEW_SHOP_ID }],
  });
  assert.equal(res.status, 500);
  assert.ok(calls.some((c) => c.method === 'DELETE' && c.path.startsWith('/rest/v1/shops?id=eq.' + NEW_SHOP_ID)),
    'orphan shop found by owner and deleted');
  assert.ok(calls.some((c) => c.method === 'DELETE' && c.path === '/auth/v1/admin/users/' + USER_ID),
    'auth user deleted in rollback');
});

/* ---- 4. Service worker: runtime wins, shell revalidates, put failure safe ---- */
function loadSw({ shell, runtime, fetchImpl }) {
  const handlers = {};
  const cachesByName = new Map();
  const makeCache = (store) => ({
    match: async (req) => store.get(typeof req === 'string' ? req : req.url),
    put: async (req, res) => {
      if (store.putError) throw store.putError;
      store.set(typeof req === 'string' ? req : req.url, res);
      store.puts.push(typeof req === 'string' ? req : req.url);
    },
    add: async () => {}, addAll: async () => {},
  });
  for (const [name, store] of [['shell', shell], ['runtime', runtime]]) {
    store.puts = [];
    cachesByName.set(name, makeCache(store));
  }
  const sandbox = {
    console, URL, Response, Headers,
    fetch: fetchImpl,
    caches: {
      open: async (name) => cachesByName.get(name.includes('shell') ? 'shell' : 'runtime'),
      keys: async () => [], delete: async () => true,
    },
    self: null,
  };
  sandbox.self = {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    registration: { scope: 'https://app.test/' },
    location: { origin: 'https://app.test' },
    clients: { claim: async () => {} },
    skipWaiting: () => {},
  };
  vm.createContext(sandbox);
  vm.runInContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), sandbox);
  return handlers;
}
const fakeReq = (url, mode = 'cors') => ({
  method: 'GET', url, mode, headers: new Headers(),
});

test('sw: runtime (revalidated) copy wins over pinned shell copy', async () => {
  const url = 'https://app.test/js/app.js';
  const shell = new Map([[url, new Response('shell-stale')]]);
  const runtime = new Map([[url, new Response('runtime-fresh')]]);
  const handlers = loadSw({ shell, runtime, fetchImpl: async () => new Response('network-newest') });
  let responded, waited;
  handlers.fetch({
    request: fakeReq(url),
    respondWith: (p) => { responded = p; },
    waitUntil: (p) => { waited = p; },
  });
  assert.equal(await (await responded).text(), 'runtime-fresh');
  await waited;
  assert.ok(shell.puts.includes(url), 'revalidation refreshes the shell entry too');
  assert.ok(runtime.puts.includes(url));
});

test('sw: navigation cache.put failure does not discard fresh response', async () => {
  const shell = new Map(); shell.putError = new Error('quota');
  const runtime = new Map();
  const handlers = loadSw({ shell, runtime, fetchImpl: async () => new Response('fresh-html') });
  let responded;
  handlers.fetch({
    request: fakeReq('https://app.test/', 'navigate'),
    respondWith: (p) => { responded = p; },
    waitUntil: () => {},
  });
  const res = await responded;
  assert.equal(await res.text(), 'fresh-html');
});

/* ---- 5/6/7. Schema invariants (static; no live Postgres here) ---- */
const schema = readFileSync(new URL('../backend/schema.sql', import.meta.url), 'utf8');

test('schema: suspended owner cannot shops_update/staff_update/staff_delete', () => {
  for (const policy of ['shops_update', 'staff_update', 'staff_delete']) {
    const block = schema.match(new RegExp(`create policy ${policy}[\\s\\S]*?;`))[0];
    assert.match(block, /shop_is_active/, policy + ' requires active shop');
    assert.match(block, /is_admin\(\)/, policy + ' keeps admin exempt');
    assert.match(block, /is_shop_owner/, policy + ' stays owner-only');
  }
  // Billing read paths stay available to a suspended owner.
  assert.match(schema, /create policy subscriptions_select[\s\S]*?is_shop_owner\(shop_id\)\);/);
});

test('schema: order_usage counts events, same-UUID reinsert is new usage', () => {
  const tableDef = schema.match(/create table if not exists public\.order_usage \([\s\S]*?\);/)[0];
  assert.doesNotMatch(tableDef, /unique/,
    'ledger must not be keyed by order id');
  assert.match(schema, /drop constraint if exists order_usage_order_id_shop_id_key/,
    'existing DBs drop the old unique constraint');
  const trigger = schema.match(/create or replace function public\.record_order_usage\(\)[\s\S]*?\$\$;/)[0];
  assert.doesNotMatch(trigger, /on conflict/, 'no dedupe on conflict');
  assert.match(trigger, /new\.shop_id is not distinct from old\.shop_id/,
    'same-shop update (webhook upsert) consumes nothing; real move counts');
  const count = schema.match(/select count\(\*\) into v_count from public\.order_usage[\s\S]*?;/)[0];
  assert.doesNotMatch(count, /order_id is distinct from new\.id/,
    'prior events for same UUID count toward the limit');
  assert.match(schema, /insert into public\.order_usage[\s\S]*?where not exists/,
    'backfill stays idempotent without a unique key');
});

test('schema: TrxID index re-run has no drop/recreate window', () => {
  assert.doesNotMatch(schema, /drop index if exists public\.payments_manual_txn_norm_uniq;/,
    'correct index is never unconditionally dropped');
  assert.match(schema, /create unique index if not exists payments_manual_txn_norm_uniq/);
  const swap = schema.match(/payments_manual_txn_norm_uniq_v2[\s\S]*?rename to payments_manual_txn_norm_uniq;/)[0];
  assert.ok(swap.indexOf('create unique index') < swap.indexOf('drop index'),
    'replacement built before legacy index is dropped');
  const legacyDrop = schema.indexOf('drop index if exists public.payments_manual_txn_uniq;');
  assert.ok(legacyDrop > schema.indexOf('pg_get_indexdef'),
    'legacy name dropped only after correct index is ensured');
});

test('sw cache version bumped', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /CACHE_VERSION = "v5"/);
});
