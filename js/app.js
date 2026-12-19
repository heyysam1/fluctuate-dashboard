/* Fluctuate Dashboard — Stitch UI base.
   Screens are the literal Stitch export markup (js/screens.js, generated
   by verify/build-stitch.py) styled by Tailwind compiled from the Stitch
   config (css/tailwind.css). This file only wires routing, animation,
   confirmation windows and data/backend behaviour onto that markup. */
(function () {
'use strict';
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const numOf = v => { const n = Number(typeof v === 'string' ? enDigits(v) : v);
  return Number.isFinite(n) ? n : 0; };
const money = n => '৳' + (typeof S!=='undefined' && S.lang==='bn' ? bnDigits(numOf(n).toLocaleString('en-IN')) : numOf(n).toLocaleString('en-IN'));
const bnDigits = s => String(s).replace(/[0-9]/g, d => '০১২৩৪৫৬৭৮৯'[d]);
const enDigits = s => String(s).replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d));

/* ---------- state (same storage shape as before) ---------- */
const LS = 'fluctuate_dashboard_v1';
function freshState() {
  return { lang: 'bn', theme: 'light', session: null, mode: 'live',
           dbs: { demo: clone(window.DEMO), live: clone(window.EMPTY) } };
}
function load() {
  try {
    const v = JSON.parse(localStorage.getItem(LS));
    if (!v || !v.dbs || !v.dbs.demo || !v.dbs.live) return null;
    if (!['bn','en'].includes(v.lang) || !['light','dark'].includes(v.theme)) return null;
    for (const k of ['demo','live']) {
      const d = v.dbs[k];
      if (!d.shop || !Array.isArray(d.orders) || !Array.isArray(d.products) ||
          !Array.isArray(d.notifications) || !Array.isArray(d.staff)) return null;
      if (!d.c3) d.c3 = clone(k === 'demo' ? window.DEMO.c3 : window.EMPTY.c3);
      const c3src = k === 'demo' ? window.DEMO.c3 : window.EMPTY.c3;
      for (const key of Object.keys(c3src)) if (d.c3[key] === undefined) d.c3[key] = clone(c3src[key]);
    }
    if (v.session && !['owner','admin','staff'].includes(v.session.type)) v.session = null;
    if (v.session && v.session.type === 'staff' &&
        !['manager','handler','viewer'].includes(v.session.role)) v.session = null;
    for (const k of ['demo','live']) {
      if (!Array.isArray(v.dbs[k].savedViews)) v.dbs[k].savedViews = [];
    }
    for (const k of ['demo','live']) ensureCounters(v.dbs[k]);
    return v;
  } catch (e) { return null; }
}
let S = load() || freshState();
/* Persisted-state canonicalisation (demo seed): an old browser may hold
   wrong seed photos (watch=shoe, saree=wallet), stale relative times,
   truncated report series or non-canonical statuses. Seed products
   p1-p8 always get their canonical photo/name regardless of what was
   persisted (user-added products are untouched); seeded orders get a
   real createdAt anchored before any in-app order so recent sorting is
   by time, never by ID/array order. */
const CANON_IMG={p1:'assets/img/stitch/32bf5973513e.jpg',p2:'assets/img/products/minimal-watch.jpg',p3:'assets/img/products/jamdani-saree.jpg',p4:'assets/img/products/leather-wallet.jpg',p5:'assets/img/products/runner-sneakers.jpg',p6:'assets/img/products/silk-hijab.jpg',p7:'assets/img/products/wireless-earbuds.jpg',p8:'assets/img/stitch/56bc1261f316.jpg'};
const canonImg = pid => CANON_IMG[pid] || null;
(function canonicalisePersisted(){
  const demo=S.dbs.demo;
  const seedById={}; (window.DEMO.products||[]).forEach(pr=>seedById[pr.id]=pr);
  (demo.products||[]).forEach(pr=>{ const seed=seedById[pr.id]; if(!seed) return;
    pr.img=seed.img; pr.name=seed.name; pr.desc=seed.desc;
    if(Array.isArray(pr.gallery)) pr.gallery=pr.gallery.filter(g=>g===seed.img);
  });
  const seedOrderById={}; (window.DEMO.orders||[]).forEach(o=>seedOrderById[o.id]=o);
  const statusMap={pending:'pending',confirmed:'confirmed',shipped:'shipped',delivered:'delivered',cancelled:'cancelled',canceled:'cancelled',processing:'confirmed',completed:'delivered'};
  for(const k of ['demo','live']){
    const d=S.dbs[k];
    const created=(d.orders||[]).map(o=>numOf(o.createdAt)).filter(Boolean);
    const base=created.length?Math.min(Date.now(),Math.min(...created)):Date.now();
    (d.orders||[]).forEach(o=>{
      o.status=statusMap[String(o.status||'').trim().toLowerCase()]||o.status;
      const seedOrder=k==='demo'?seedOrderById[o.id]:null;
      if(seedOrder){ /* seed IDs descend as age rises; re-anchor persisted
         demo rows so an old browser cannot keep inconsistent times. */
        o.minsAgo=seedOrder.minsAgo;
        o.createdAt=Date.now()-numOf(seedOrder.minsAgo)*60000;
      } else if(!o.createdAt && o.minsAgo!==undefined)
        o.createdAt=base-numOf(o.minsAgo)*60000;
      (o.items||[]).forEach(it=>{ const seed=seedById[it.pid];
        if(k==='demo'&&seed) it.name=seed.name; });
    });
    if(d.c3){
      const fixSeries=(arr,len,seedArr)=>{
        const src=Array.isArray(arr)?arr.map(numOf):[];
        if(src.length===len) return src;
        /* truncated/extended persisted series cannot be date-aligned:
           demo restores canonical history (today re-syncs on render),
           live pads unknown history with zeros at the front. */
        if(k==='demo') return (seedArr||[]).map(numOf).slice(-len);
        const out=src.slice(-len);
        while(out.length<len) out.unshift(0);
        return out;
      };
      if(k==='demo'&&Array.isArray(d.c3.autoLog)){
        const seedLog={}; (window.DEMO.c3.autoLog||[]).forEach(x=>seedLog[x.id]=x);
        d.c3.autoLog.forEach(x=>{ if(seedLog[x.id]) x.minsAgo=seedLog[x.id].minsAgo; });
      }
      d.c3.sales7=fixSeries(d.c3.sales7,7,window.DEMO.c3.sales7);
      d.c3.sales30=fixSeries(d.c3.sales30,30,window.DEMO.c3.sales30);
    }
  }
})();
for (const k of ['demo','live']) { ensureCounters(S.dbs[k]);
  S.dbs[k].notifications =
    S.dbs[k].notifications.filter(n => !String(n.id).startsWith('rt')); }
if (S.mode === 'live' && S.session && S.session.type !== 'staff' &&
    !sessionStorage.getItem('fluctuate-access-token')) S.session = null;
const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} };
const db = () => S.dbs[S.mode];
/* Persistent ID counters: seeded from the highest existing numeric ID so
   deletions can never cause reuse (list-length IDs skipped/reused). */
function maxNum(list, re) {
  return (list || []).reduce((m, x) => {
    const mm = String(x && x.id || '').match(re);
    return mm ? Math.max(m, Number(mm[1])) : m;
  }, 0);
}
function ensureCounters(d) {
  if (!d) return d;
  d.counters = d.counters || {};
  const c = d.counters;
  const clampCounter = (cur, max) =>
    numOf(cur) > max + 1 ? max : Math.max(numOf(cur), max);
  c.order = clampCounter(c.order, maxNum(d.orders, /^FD-(\d+)$/));
  c.staff = clampCounter(c.staff, maxNum(d.staff, /^STF-(\d+)$/));
  c.sku = clampCounter(c.sku, (d.products || []).reduce((m, pr) => {
      const mm = String(pr.sku || '').match(/^SKU-(\d+)$/);
      return mm ? Math.max(m, Number(mm[1])) : m;
    }, 0));
  /* Stable SKU per product: assigned once, persisted, never positional. */
  (d.products || []).forEach(pr => { if (!pr.sku) pr.sku = 'SKU-' + String(++c.sku).padStart(3, '0'); });
  c.shop = numOf(c.shop);
  if (d.c3 && d.c3.admin) c.shop = clampCounter(c.shop,
    maxNum(d.c3.admin.clients, /^SHOP-(\d+)$/));
  return d;
}
const nextOrderId = () => 'FD-' + (++ensureCounters(db()).counters.order);
const nextStaffId = () => 'STF-' + String(++ensureCounters(db()).counters.staff).padStart(2, '0');
const nextSku = () => 'SKU-' + String(++ensureCounters(db()).counters.sku).padStart(3, '0');
const nextShopId = () => 'SHOP-' + (++ensureCounters(db()).counters.shop);
/* Real elapsed time for orders created in-app; seeded rows keep minsAgo. */
const orderMins = o => o && o.createdAt
  ? Math.max(0, Math.round((Date.now() - o.createdAt) / 60000)) : numOf(o && o.minsAgo);
/* Free cap is per month: count only this month's orders (seeded rows
   carry minsAgo, in-app rows carry createdAt). */
function ordersThisMonth() {
  const now = new Date();
  return db().orders.filter(o => o.createdAt
    ? new Date(o.createdAt).getMonth() === now.getMonth() &&
      new Date(o.createdAt).getFullYear() === now.getFullYear()
    : orderMins(o) < 43200).length;
}
Object.assign(window.I18N.bn,{imageAdded:'ছবি যোগ হয়েছে'});
Object.assign(window.I18N.en,{imageAdded:'Image added'});
const t = (k, fb) => (window.I18N[S.lang] && window.I18N[S.lang][k]) || window.I18N.bn[k] || fb || k;
const role = () => !S.session ? null : S.session.type === 'admin' ? 'admin'
  : S.session.type === 'staff'
    ? (['manager','handler','viewer'].includes(S.session.role)
        ? S.session.role : 'viewer')
  : S.session.type === 'owner' ? 'owner' : 'viewer';
const isOwner = () => !!(S.session && S.session.type === 'owner');
const canManageProducts = () => ['owner','manager'].includes(role());
const prodById = id => db().products.find(p => p.id === id);
const effPrice = p => { const sp = Number(p.salePrice);
  return (Number.isFinite(sp) && sp > 0 && sp < numOf(p.price)) ? sp : numOf(p.price); };
function orderTotal(o) {
  const sub = o.items.reduce((s, it) => s + numOf(it.price) * numOf(it.qty), 0);
  return { sub, total: sub + numOf(o.delivery) };
}
/* ---- order side-effects: shipments, customer totals, report series ----
   One place applies/reverses them so detail, bulk and undo stay in sync.
   Counted-for-sales statuses: confirmed/shipped/delivered. Customer
   spent + today's report buckets move only when an order crosses into
   or out of that set; customer order count moves at creation. */
const COUNTED = ['confirmed','shipped','delivered'];
const ORDER_FLOW = { confirmed:['pending'], shipped:['confirmed'],
                     delivered:['shipped'], cancelled:['pending','confirmed'] };
function findCustomer(o) {
  const list = (db().c3 && db().c3.customers) || [];
  const digits = v => String(v || '').replace(/[^0-9]/g, '');
  return list.find(cu => digits(cu.phone) && digits(cu.phone) === digits(o.phone))
      || list.find(cu => cu.name === o.customer) || null;
}
function ensureCustomer(o) {
  if (!db().c3) return null;
  db().c3.customers = db().c3.customers || [];
  let cu = findCustomer(o);
  if (!cu) {
    cu = { id:'c' + Date.now(), name:o.customer, phone:o.phone,
           district:o.district || '', orders:0, spent:0, lastDays:0, note:'' };
    db().c3.customers.unshift(cu);
  }
  return cu;
}
function bumpSales(o, dir) {
  const amt = orderTotal(o).total * dir;
  const c = db().c3; if (!c) return;
  if (Array.isArray(c.sales7) && c.sales7.length)
    c.sales7[c.sales7.length - 1] = Math.max(0, numOf(c.sales7[c.sales7.length - 1]) + amt);
  if (Array.isArray(c.sales30) && c.sales30.length)
    c.sales30[c.sales30.length - 1] = Math.max(0, numOf(c.sales30[c.sales30.length - 1]) + amt);
  const cu = findCustomer(o);
  if (cu) { cu.spent = Math.max(0, numOf(cu.spent) + amt); cu.lastDays = 0; }
}
function syncShipment(o) {
  const c = db().c3; if (!c) return;
  c.shipments = c.shipments || [];
  const idx = c.shipments.findIndex(sh => sh.orderId === o.id);
  if (o.status === 'cancelled' || o.status === 'pending' || o.status === 'confirmed') {
    /* confirmed-but-not-shipped has no parcel yet; cancel removes it.
       A seeded in-transit row for a confirmed order is stale: drop it. */
    if (idx >= 0) c.shipments.splice(idx, 1);
    return;
  }
  const stage = o.status === 'delivered' ? 3 : 1;
  if (idx >= 0) {
    const sh = c.shipments[idx];
    sh.stage = o.status === 'delivered' ? 3
      : Math.min(2, Math.max(1, numOf(sh.stage)));
    sh.cod = orderTotal(o).total;
    sh.customer = o.customer; sh.district = o.district || sh.district || '';
    return;
  }
  const courier = (c.couriers || []).find(cu => cu.on) || (c.couriers || [])[0];
  const cname = courier ? courier.name : 'Steadfast';
  c.shipments.unshift({ id:'s' + Date.now() + o.id, orderId:o.id, auto:true,
    courier:cname,
    tracking:(cname.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'FD')
      + String(o.id).replace(/[^0-9]/g, ''),
    customer:o.customer, district:o.district || '', stage,
    cod:orderTotal(o).total });
}
/* Shipments must mirror order status exactly: a parcel exists only for
   shipped/delivered orders, stage/COD/customer follow the order. Seeded
   or persisted rows that contradict the order are dropped/repaired. */
function reconcileShipments() {
  const c = db().c3; if (!c) return;
  c.shipments = (c.shipments || []).filter(sh => {
    const o = db().orders.find(x => x.id === sh.orderId);
    return o && ['shipped','delivered'].includes(o.status);
  });
  db().orders.forEach(o => syncShipment(o));
}
/* Stock notifications must never contradict actual stock: update the
   existing low-stock note in place, remove it when stock recovers,
   create it when a product hits low/zero stock. */
function syncStockNotification(pr, oldName) {
  if (!pr) return;
  const list = db().notifications;
  /* id-keyed: rename must not orphan the note. Legacy notes without
     productId are adopted by title (current or pre-rename name) once. */
  const idx = list.findIndex(n => n.type === 'stock' &&
    (n.productId === pr.id ||
     (!n.productId && (n.title === pr.name || (oldName && n.title === oldName)))));
  const body = numOf(pr.stock) <= 0 ? 'স্টক শেষ হয়ে গেছে'
    : 'স্টক মাত্র ' + bnDigits(numOf(pr.stock)) + 'টি বাকি';
  if (numOf(pr.stock) > 5) { if (idx >= 0) list.splice(idx, 1); }
  else if (idx >= 0) {
    const n = list[idx];
    n.productId = pr.id;
    if (n.body !== body || n.title !== pr.name) {
      n.title = pr.name; n.body = body; n.minsAgo = 0; n.read = false;
    }
  } else list.unshift({ id:'stock-' + pr.id, type:'stock', productId:pr.id,
                         title:pr.name, body, minsAgo:0, read:false, orderId:null });
  const log = (db().c3 && db().c3.autoLog) || [];
  log.forEach(en => { if (en.ruleKey === 'lowStock' &&
      (en.productId === pr.id || String(en.target).startsWith(pr.name) ||
       (oldName && String(en.target).startsWith(oldName)))) {
    en.productId = pr.id;
    en.target = pr.name + ' • স্টক ' + bnDigits(numOf(pr.stock));
  } });
}
/* Today's counted sales, one source for Home hero + Reports last bar.
   Manual/confirmed orders move both together; no absolute drift. */
function todaySales() {
  return scopedOrders().filter(o => COUNTED.includes(o.status) && orderMins(o) < 1440)
    .reduce((sum, o) => sum + orderTotal(o).total, 0);
}
function syncTodaySales() {
  const c = db().c3; if (!c) return todaySales();
  const total = todaySales();
  if (Array.isArray(c.sales7) && c.sales7.length) c.sales7[c.sales7.length - 1] = total;
  if (Array.isArray(c.sales30) && c.sales30.length) c.sales30[c.sales30.length - 1] = total;
  return total;
}
/* Apply a status transition with all side-effects. Returns prev status. */
function setOrderStatus(o, next) {
  const prev = o.status;
  if (prev === next) return prev;
  if (next === 'cancelled' && o.stockTaken) {
    o.items.forEach(it => { const pr = prodById(it.pid);
      if (pr) { pr.stock += numOf(it.qty); syncStockNotification(pr); } });
    o.stockTaken = false;
  }
  if (!COUNTED.includes(prev) && COUNTED.includes(next)) bumpSales(o, 1);
  if (COUNTED.includes(prev) && !COUNTED.includes(next)) bumpSales(o, -1);
  o.status = next;
  syncShipment(o);
  return prev;
}
/* Double-submit guard for every create/submit action: the first click
   wins, repeats while it is in flight (incl. confirm windows) are
   ignored and the button is disabled + aria-busy until it settles. */
const inFlight = new Set();
async function guarded(key, el, fn) {
  if (inFlight.has(key)) return;
  inFlight.add(key);
  const btn = el && el.closest ? el.closest('button,a,[role="button"]') : null;
  if (btn) { btn.setAttribute('aria-busy', 'true');
    if ('disabled' in btn) btn.disabled = true; }
  try { return await fn(); }
  finally {
    inFlight.delete(key);
    if (btn && btn.isConnected) { btn.removeAttribute('aria-busy');
      if ('disabled' in btn) btn.disabled = false; }
  }
}
function ago(mins) {
  mins = numOf(mins);
  if (S.lang === 'en') {
    if (mins < 2) return 'just now';
    if (mins < 60) return mins + ' min ago';
    if (mins < 1440) return Math.round(mins / 60) + ' hr ago';
    const dd = Math.round(mins / 1440); return dd + (dd === 1 ? ' day ago' : ' days ago');
  }
  if (mins < 2) return 'এইমাত্র';
  if (mins < 60) return bnDigits(mins) + ' মিনিট আগে';
  if (mins < 1440) return bnDigits(Math.round(mins / 60)) + ' ঘণ্টা আগে';
  return bnDigits(Math.round(mins / 1440)) + ' দিন আগে';
}
const unread = () => db().notifications.filter(n => !n.read).length;
const normalizeBdPhone = v => { let d = enDigits(String(v ?? '')).replace(/[^0-9]/g,'');
  if (d.startsWith('00880')) d = '0' + d.slice(5);
  else if (d.startsWith('880')) d = '0' + d.slice(3);
  return /^01[3-9][0-9]{8}$/.test(d) ? d : null; };
const maskPhone = v => role() === 'viewer'
  ? String(v ?? '').replace(/\+?[0-9][0-9\- ]{6,}[0-9]/g, '01•••-••••••') : String(v ?? '');

/* ---------- routing: hash routes, refresh restores, back/forward ---------- */
const ROUTE_SCREEN = {
  'login':'login','admin-login':'admin_login','home':'home_dashboard',
  'orders':'orders_list','order-detail':'order_detail','order-add':'manual_order_add',
  'products':'products_list','product-add':'add_product','product-edit':'product_edit',
  'stock':'stock_update','notifications':'notifications','menu':'profile_account',
  'settings':'settings','customers':'customers','reports':'reports_sales',
  'automation':'automation','automation-log':'automation_log','courier':'courier_settings',
  'courier-add':'custom_courier_setup','shipments':'shipments_tracking',
  'inbox':'unified_inbox','chat':'inbox_chat','coupons':'coupons_discounts',
  'delivery-settings':'delivery_charge_settings','incomplete':'incomplete_orders',
  'staff':'staff_control','staff-detail':'staff_detail','plans':'plan_comparison',
  'payment':'payment','subscription':'subscription','notif-control':'notification_control',
  'profile-edit':'edit_profile','ai-chat':'ai_business_chat','mcp-add':'ai_product_add_mcp',
  'sheets':'google_sheets_sync','visitors':'visitor_analytics','site-health':'site_health_hosting',
  'admin':'admin_dashboard','admin-clients':'admin_client_list','admin-create':'admin_create_client',
  'admin-client':'admin_client_detail','admin-settings':'admin_system_settings',
  'help':'help_support','legal':'privacy_policy'
};
const PREAUTH = ['login','admin-login','legal','help'];
const DEPTH = { home:0, orders:1, products:1, menu:1 };
let route = { name: 'login', param: null };
let navDir = 'fwd', firstRender = true;
let ui = { loginTab:'owner', orderTab:'pending', orderQuery:'', productQuery:'',
           notifFilter:'all', arcOpen:false, planCycle:'monthly', reportRange:'weekly',
           payPlan:null, payMethod:'bKash', inboxFilter:'all', inboxQuery:'',
           customerQuery:'', staffQuery:'', adminQuery:'', visitorRange:'day',
           orderView:null, bulkMode:false, selectedOrders:{}, desktopOrderQuery:'' };

function parseHash() {
  const m = location.hash.match(/^#\/([a-z0-9-]+)(?:\/(.+))?$/i);
  if (!m) return null;
  let param = null;
  try { param = m[2] ? decodeURIComponent(m[2]) : null; } catch (e) { param = m[2]; }
  return { name: m[1], param };
}
const STAFF_DENY = ['plans','payment','subscription','staff','staff-detail',
  'ai-chat','mcp-add','profile-edit','admin','admin-clients','admin-create',
  'admin-client','admin-settings'];
const VIEWER_DENY = ['product-add','product-edit','order-add','stock',
  'courier-add','delivery-settings','coupons','automation','courier'];
const HANDLER_DENY = ['reports','automation','automation-log','courier',
  'sheets','visitors','site-health','coupons'];
function routeAllowed(name) {
  if (name === 'screen') return false; /* raw Stitch screens carry sample data */
  if (!ROUTE_SCREEN[name]) return false;
  if (!S.session) return PREAUTH.includes(name);
  if (name.startsWith('admin') && name !== 'admin-login') return role() === 'admin';
  if (role() === 'admin') return name.startsWith('admin') || PREAUTH.includes(name);
  if (S.session.type === 'staff') {
    if (STAFF_DENY.includes(name)) return false;
    if (role() === 'viewer' && VIEWER_DENY.includes(name)) return false;
    if (role() === 'handler' && HANDLER_DENY.includes(name)) return false;
  }
  return true;
}
const notFoundMsg = () => L('এই পেজটি পাওয়া যায়নি', 'Page not found');
function go(name, param) {
  if (!ROUTE_SCREEN[name]) { location.hash = '#/' + name; return; }
  if (!routeAllowed(name)) {
    toast(S.session ? (t('noPermission', 'অনুমতি নেই')) : t('loginBtn'));
    if (!S.session) location.hash = '#/login';
    return;
  }
  navDir = (DEPTH[name] ?? 2) < (DEPTH[route.name] ?? 2) ? 'back' : 'fwd';
  const h = '#/' + name + (param ? '/' + encodeURIComponent(param) : '');
  if (location.hash === h) { render(); return; }
  location.hash = h;
}
window.addEventListener('hashchange', () => {
  const r = parseHash();
  if (!r) {
    if (location.hash.startsWith('#/') && location.hash.length > 2) {
      route = { name:'not-found', param: location.hash.slice(2) };
      render(false); window.scrollTo(0, 0);
    }
    return;
  }
  navDir = (DEPTH[r.name] ?? 2) < (DEPTH[route.name] ?? 2) ? 'back' : 'fwd';
  route = r; ui.arcOpen = false;
  if (activeConfirmCancel) activeConfirmCancel();
  const staleToast = $('.fd-toast'); if (staleToast && staleToast.dataset.kind === 'error') staleToast.remove();
  ui.productImage = null;
  if (!ROUTE_SCREEN[route.name]) {
    route = { name:'not-found', param: route.name };
  } else if (!routeAllowed(route.name)) {
    route = { name: S.session ? 'home' : 'login', param: null };
    history.replaceState(null, '', '#/' + route.name);
    setTimeout(() => toast(S.session ? t('noPermission', 'অনুমতি নেই')
      : t('loginBtn'), 'error'), 60);
  }
  render(false); window.scrollTo(0, 0);
});

/* ---------- toast + confirmation window ---------- */
const buzz = ms => { try { if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(ms || 8); } catch (e) {} };
let lastToast = { msg:'', at:0 };
/* toast(msg, kind) or toast(msg, { actionLabel, onAction, duration }) —
   action toasts (undo) stay longer and are tappable. */
function toast(msg, kind) {
  const opts = kind && typeof kind === 'object' ? kind : null;
  if (!opts && msg === lastToast.msg && Date.now() - lastToast.at < 3500) return;
  lastToast = { msg, at:Date.now() };
  const old = $('.fd-toast'); if (old) old.remove();
  const el = document.createElement('div');
  el.className = 'fd-toast' + (opts ? ' has-action' : '');
  el.dataset.kind = opts ? 'ok' : (kind || 'ok');
  el.setAttribute('role','status'); el.setAttribute('aria-live','polite');
  el.innerHTML = '<span class="material-symbols-outlined">' +
    (!opts && kind==='error' ? 'info' : 'check_circle') + '</span><span>' + esc(msg) + '</span>' +
    (opts ? '<button type="button" class="fd-toast-action">' + esc(opts.actionLabel) + '</button>' : '');
  document.body.appendChild(el);
  let gone = false;
  const dismiss = () => { if (gone) return; gone = true;
    el.classList.add('out'); setTimeout(() => el.remove(), 220); };
  if (opts) $('.fd-toast-action', el).onclick = () => { dismiss(); opts.onAction(); };
  setTimeout(dismiss, opts ? (opts.duration || 5200) : 1900);
}
/* Inline field error: highlight + message + aria, cleared on input. */
function fieldError(el, msg) {
  if (!el) return;
  el.classList.add('fd-field-error');
  el.setAttribute('aria-invalid', 'true');
  let hint = el.parentElement && el.parentElement.querySelector(
    '.fd-inline-error[data-for="' + el.id + '"]');
  if (!hint) {
    hint = document.createElement('p');
    hint.className = 'fd-inline-error'; hint.dataset.for = el.id;
    hint.id = el.id + '-error';
    el.insertAdjacentElement('afterend', hint);
  }
  hint.textContent = msg;
  el.setAttribute('aria-describedby', hint.id);
  if (!el.dataset.errBound) { el.dataset.errBound = '1';
    el.addEventListener('input', () => clearFieldError(el)); }
}
function clearFieldError(el) {
  if (!el) return;
  el.classList.remove('fd-field-error', 'fd-field-warn');
  el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby');
  const hint = el.parentElement && el.parentElement.querySelector(
    '.fd-inline-error[data-for="' + el.id + '"], .fd-inline-warn[data-for="' + el.id + '"]');
  if (hint) hint.remove();
}
function fieldWarn(el, msg) {
  if (!el) return;
  el.classList.add('fd-field-warn');
  let hint = el.parentElement && el.parentElement.querySelector(
    '.fd-inline-warn[data-for="' + el.id + '"]');
  if (!hint) {
    hint = document.createElement('p');
    hint.className = 'fd-inline-warn'; hint.dataset.for = el.id;
    el.insertAdjacentElement('afterend', hint);
  }
  hint.textContent = msg;
  if (!el.dataset.errBound) { el.dataset.errBound = '1';
    el.addEventListener('input', () => clearFieldError(el)); }
}
let activeConfirmCancel = null;
function askConfirm(msg, danger) {
  return new Promise(resolve => {
    const o = document.createElement('div');
    o.className = 'fd-confirm-overlay';
    o.innerHTML = '<div class="fd-confirm-card" role="alertdialog" aria-modal="true">' +
      '<div class="fd-confirm-ico">' + (danger ? '!' : '?') + '</div>' +
      '<h3>' + esc(t('areYouSure', 'আপনি কি নিশ্চিত?')) + '</h3><p>' + esc(msg) + '</p>' +
      '<div class="fd-confirm-row"><button class="fd-btn-ghost fd-no">' + esc(t('noCancel', 'না, বাতিল')) +
      '</button><button class="' + (danger ? 'fd-btn-danger' : 'fd-btn-yellow') + ' fd-yes">' +
      esc(t('yesConfirm', 'হ্যাঁ, নিশ্চিত')) + '</button></div></div>';
    const prevFocus = document.activeElement;
    document.body.appendChild(o);
    let settled = false;
    const done = v => { if (settled) return; settled = true; if (v) buzz([12,40,18]);
      activeConfirmCancel = null;
      document.removeEventListener('keydown', onKey);
      o.classList.add('closing'); setTimeout(() => { o.remove();
        if (prevFocus && prevFocus.focus) prevFocus.focus(); }, 170); resolve(v); };
    const onKey = e => { if (e.key === 'Escape') done(false);
      if (e.key === 'Tab') { const btns = $$('button', o);
        const i = btns.indexOf(document.activeElement);
        e.preventDefault();
        btns[(i + (e.shiftKey ? btns.length - 1 : 1)) % btns.length].focus(); } };
    activeConfirmCancel = () => done(false);
    document.addEventListener('keydown', onKey);
    $('.fd-yes', o).onclick = () => done(true);
    $('.fd-no', o).onclick = () => done(false);
    o.onclick = e => { if (e.target === o) done(false); };
    $('.fd-no', o).focus();
  });
}
function showSkeleton(done) {
  const o = document.createElement('div');
  o.className = 'fd-skeleton';
  o.innerHTML = '<div class="sk-hero"></div><div class="sk-row"><div class="sk sk-card"></div>' +
    '<div class="sk sk-card"></div></div><div class="sk sk-line"></div><div class="sk sk-line short"></div>';
  document.body.appendChild(o);
  setTimeout(() => { o.classList.add('done');
    setTimeout(() => { o.remove(); if (done) done(); }, 230); }, 260);
}

/* ---------- English: Stitch dictionary + i18n pairs ---------- */
const EN_EXTRA = {
  'বিক্রির রিপোর্ট':'Sales Report','সাপ্তাহিক':'Weekly','মাসিক':'Monthly',
  'এই সপ্তাহের মোট বিক্রি':'Total sales this week','এই মাসের মোট বিক্রি':'Total sales this month',
  'দৈনিক বিক্রির হিসাব':'Daily sales','সেরা বিক্রিত পণ্য':'Top selling products',
  'গত সপ্তাহের চেয়ে':'vs last week','গত মাসের চেয়ে':'vs last month','বেশি':'more',
  'গত ৭ দিন':'Last 7 days','গত ৩০ দিন':'Last 30 days','গত':'Last','সব':'All',
  'সাইডবার নেভিগেশন':'Sidebar navigation','মূল পরিসংখ্যান':'Key statistics',
  'প্রধান নেভিগেশন':'Main navigation','অ্যাডমিন নেভিগেশন':'Admin navigation',
  'স্টাফ নেভিগেশন':'Staff navigation','স্টাফ প্রোফাইল':'Staff profile',
  'প্রোফাইল ও সেটিংস':'Profile and settings','ফিরে যান':'Go back',
  'নতুন যোগ করুন':'Add new','অপঠিত':'unread','স্টক কমান':'Decrease stock',
  'স্টক বাড়ান':'Increase stock','স্টক বাড়ান':'Increase stock',
  'পাবলিশ স্ট্যাটাস':'Publish status','পাঠান':'Send','অর্ডারের অবস্থা':'Order status',
  'আজকের সারসংক্ষেপ':'Today summary','কল করুন':'Call','ছবি সরান':'Remove image',
  'ডিফল্ট ভাষা নির্বাচন':'Default language','AI চ্যাট প্রশ্ন':'AI chat question',
  'নোটিফিকেশন':'Notifications','চালু হয়েছে':'Shipped',
  'সেটিংসে ফিরুন':'Back to Settings','যেমন':'e.g.','প্রিমিয়াম':'Premium',
  'ঈদ':'Eid','সামার':'Summer','কমা দিয়ে':'comma separated','কমা দিয়ে':'comma separated',
  'অর্ডার করার পর ক্রেতাকে দেখানোর নোট':'Note to show the customer after ordering',
  'কার্টে দেখানোর পণ্য':'Products to show in cart','সংশ্লিষ্ট পণ্য খুঁজুন':'Search related products',
  'নতুন ক্যাটাগরির নাম':'New category name','কাপড়':'Fabric','ব্যবহারবিধি':'usage',
  'বিস্তারিত তথ্য':'details','দৈর্ঘ্য':'Length','প্রস্থ':'Width','উচ্চতা':'Height',
  'চলমান':'In progress','বাতিল':'Cancelled','টি বিক্রি':' sold',
  'শনি':'Sat','রবি':'Sun','সোম':'Mon','মঙ্গল':'Tue','বুধ':'Wed','শুক্র':'Fri',
  'সেটিংস':'Settings','ভাষা':'Language','ডার্ক মোড':'Dark mode',
  'রাতের ব্যবহারের জন্য কালো থিম':'Black theme for night use',
  'নোটিফিকেশন সেটিংস':'Notification settings',
  'হোয়াটসঅ্যাপ, SMS, অ্যাপ পুশ ও শান্ত সময়':'WhatsApp, SMS, app push and quiet hours',
  'আইনি তথ্য':'Legal','গোপনীয়তা নীতি':'Privacy Policy','শর্তাবলী':'Terms',
  'রিফান্ড নীতি':'Refund Policy','সাধারণ জিজ্ঞাসা':'Common questions',
  'লগআউট করুন':'Log out','সক্রিয়':'Active',
  'ইউনিফাইড ইনবক্স':'Unified Inbox','WhatsApp ও Messenger চ্যাট':'WhatsApp and Messenger chats',
  'ভিজিটর অ্যানালিটিক্স':'Visitor Analytics','লাইভ ট্রাফিক, সোর্স ও ডিভাইস':'Live traffic, sources and devices',
  'সাইট হেলথ ও হোস্টিং':'Site Health & Hosting','অনলাইন':'Online','আপটাইম':'Uptime',
  'প্রোফাইল ও অ্যাকাউন্ট':'Profile & Account','দোকানের তথ্য':'Shop information',
  'ফোন নম্বর':'Phone number','দোকানের ঠিকানা':'Shop address','প্ল্যানের মেয়াদ':'Plan validity',
  'প্ল্যান':'Plan',
  'ক্রেতা তালিকা':'Customer List','মোট':'Total','জন ক্রেতা':'customers',
  'ওয়েবসাইট ইউজার':'Website users','জন রেজিস্টার্ড':'registered','আজ নতুন':'New today',
  'নিয়মিত':'Regular','মোট খরচ':'total spent','টি অর্ডার':' orders',
  'অটোমেশন':'Automation','মেসেজিং ও অর্ডার কানেক্টর':'Messaging & order connectors',
  'সংযুক্ত আছে':'Connected','সংযুক্ত নয়':'Not connected',
  'কুপন ও ডিসকাউন্ট':'Coupons & Discounts','নতুন প্রোমো কোড তৈরি':'Create a new promo code',
  'প্রোমো কোড':'Promo code','ডিসকাউন্ট':'Discount','মেয়াদ শেষ':'Expiry',
  'কুপন তৈরি করুন':'Create coupon','চলমান ক্যাম্পেইন কুপন':'Active campaign coupons',
  'ছাড়':'off','স্টাফ কন্ট্রোল':'Staff Control','স্টাফ যোগ করুন':'Add staff',
  'অর্ডার হ্যান্ডলার':'Order Handler','ম্যানেজার':'Manager','ভিউয়ার':'Viewer','নিষ্ক্রিয়':'Inactive',
  'সর্বশেষ সক্রিয়':'Last active','মিনিট আগে':'min ago','ঘণ্টা আগে':'hr ago','দিন আগে':'days ago',
  'প্ল্যান তুলনা':'Plan Comparison','মাস':'months','বার্ষিক':'Yearly','চিরদিন':'Forever',
  'বর্তমান প্ল্যান':'Current plan','নিন':'Choose','সবকিছু সহ':'Everything included',
  'পেমেন্ট করুন':'Make Payment','বকেয়া':'due','পেমেন্ট মাধ্যম বেছে নিন':'Choose payment method',
  'ব্যাংক':'Bank','নম্বর':'number','কপি':'Copy','পেমেন্ট জমা দিন':'Submit payment',
  'সাবস্ক্রিপশন':'Subscription','রিনিউ / পেমেন্ট করুন':'Renew / Pay',
  'ডেলিভারি চার্জ':'Delivery Charge',
  'অসম্পূর্ণ অর্ডার':'Incomplete Orders','কুরিয়ার সেটিংস':'Courier Settings',
  'অটোমেশন লগ':'Automation Log',
  'সাহায্য ও সাপোর্ট':'Help & Support','সাধারণ প্রশ্নাবলি':'Frequently asked questions',
  'সব FAQ দেখুন':'See all FAQs','সব পঠিত':'Mark all read',
  'অপঠিত':'unread','অর্ডার তালিকা':'Order List','আজ মোট':'Total today',
  'পেন্ডিং':'Pending','কনফার্মড':'Confirmed','শিপড':'Shipped','পণ্য তালিকা':'Product List',
  'পণ্য সক্রিয়':'products active','প্রোফাইল এডিট':'Edit Profile','সংরক্ষণ করুন':'Save',
  'মালিকের নাম':'Owner name','শপের নাম':'Shop name','ছবি বদলান':'Change photo',
  'মুছুন':'Delete','শপ লোগো বদলান':'Change shop logo','হেডারের ছবি এখান থেকে বদলাবে':'Header photo changes from here',
  'অ্যাডমিন প্যানেল লগইন':'Admin Panel Login','অ্যাডমিন ইমেইল':'Admin email',
  'পাসওয়ার্ড':'Password','পাসওয়ার্ড':'Password','অ্যাডমিন লগইন':'Admin Login',
  'শপ লগইন':'Shop Login','মালিক লগইন':'Owner Login','স্টাফ লগইন':'Staff Login',
  'শপ আইডি':'Shop ID','লগইন করুন':'Log in','পাসওয়ার্ড ভুলে গেছেন?':'Forgot password?',
  'আপনার শপের সব অর্ডার ও বিক্রি এক জায়গায়':'All your shop orders and sales in one place',
  'আপনার শপ আইডি ও পাসওয়ার্ড দিন':'Enter your shop ID and password',
  'ডেমো মোডে ঢুকুন':'Enter Demo Mode','অথবা':'or','হোম':'Home','অর্ডার':'Orders',
  'পণ্য':'Products','মেনু':'Menu','সাম্প্রতিক অর্ডার':'Recent orders','সব দেখুন':'See all',
  'আজকের বিক্রি':'Today\'s sales','আজকের অর্ডার':'Today\'s orders','পেন্ডিং অর্ডার':'Pending orders',
  'নিশ্চিতকরণ বাকি':'Confirmation pending','ক্রেতার কল বা মেসেজ অপেক্ষমাণ':'Customer call or message waiting',
  'ফ্রি প্ল্যানের ব্যবহার':'Free plan usage','এই মাসে অর্ডার':'Orders this month',
  'বেসিক অর্ডার তালিকা':'Basic order list','ম্যানুয়াল স্ট্যাটাস':'Manual status',
  'শুধু বেসিক অর্ডার তালিকা ও ম্যানুয়াল স্ট্যাটাস':'Basic order list and manual status only',
  'আপগ্রেড':'Upgrade','লকড':'Locked','লক করা':'locked',
  'AI বিজনেস চ্যাট':'AI Business Chat','AI পণ্য যোগ':'AI Product Add',
  'Google Sheets সিঙ্ক':'Google Sheets Sync','প্রিমিয়াম':'Premium','প্রিমিয়াম':'Premium',
  'এখন লাইভ':'Live now','জন':'people','আজকের মোট ভিজিটর':'Total visitors today',
  'ট্রাফিক ট্রেন্ড':'Traffic trend','শীর্ষ পেজ':'Top pages','ভিজিটর সোর্স':'Visitor sources',
  'ডিভাইস বিভাজন':'Device split','মোবাইল':'Mobile','ডেস্কটপ':'Desktop',
  'ভিজিটর লোকেশন':'Visitor location','কোন জেলা থেকে কাস্টমার আসছে দেখুন':'See which districts customers come from',
  'সপ্তাহ':'Week','অন্যান্য':'Other',
  'সিস্টেম ও সার্ভার':'System & Server','সাইট অনলাইন':'Site online',
  'স্পিড স্কোর':'Speed score','সিকিউরিটি ও ডোমেইন':'Security & domain',
  'হোস্টিং রিসোর্স':'Hosting resources','আপডেট ও ব্যাকআপ':'Updates & backup',
  'সেভ করুন':'Save','ঢাকার ভেতরে':'Inside Dhaka','ঢাকার বাইরে':'Outside Dhaka',
  'ফ্রি ডেলিভারি অফার':'Free delivery offer','সর্বনিম্ন অর্ডার পরিমাণ':'Minimum order amount',
  'এলাকা ভিত্তিক চার্জ':'Area-based charges','চেকআউটে স্বয়ংক্রিয়ভাবে যোগ হবে':'Added automatically at checkout',
  'নির্দিষ্ট টাকার বেশি অর্ডারে চার্জ ফ্রি':'Free above a certain order amount',
  'কল করুন':'Call','হোয়াটসঅ্যাপ':'WhatsApp','চেকআউট থেকে ফিরে যাওয়া ক্রেতা':'Customers who left checkout',
  'সম্ভাব্য রিকভারি বিক্রি':'Potential recovery sales','টি ড্রপ':'drops',
  'পার্সেল পথে আছে':'parcels on the way','পথে আছে':'On the way','ডেলিভার্ড':'Delivered',
  'পিকআপ বাকি':'Pickup pending','পিকআপ':'Pickup','ট্রানজিট':'Transit','ডেলিভারি':'Delivery',
  'সম্পন্ন':'Done','হাব':'Hub','বুকিং হয়েছে':'Booked','লিংকে ট্র্যাক করুন':'Track via link',
  'সংযুক্ত কুরিয়ার নির্বাচন করুন':'Choose connected couriers',
  'অটো ট্র্যাকিং আপডেট':'Auto tracking updates',
  'ডেলিভারি স্ট্যাটাস নিজে থেকেই আপডেট হবে':'Delivery status updates automatically',
  'সেভ ও টেস্ট করুন':'Save & test','কাস্টম API বা ট্র্যাকিং লিংক যোগ করুন':'Add custom API or tracking link',
  'যোগ করা কাস্টম কুরিয়ার':'Added custom couriers','টি যুক্ত':'added','এডিট':'Edit',
  'আরেকটি কাস্টম কুরিয়ার যোগ করুন':'Add another custom courier',
  'শুধু ট্র্যাকিং লিংক':'Tracking link only','ম্যানুয়াল নম্বর ও লিংক শেয়ার':'Manual number & link sharing',
  'অটো API ট্র্যাকিং চালু':'Auto API tracking on',
  'নতুন অর্ডার':'New order','নতুন মেসেজ':'New message','স্টক কম':'Low stock',
  'অর্ডার কনফার্ম বাকি':'Order confirmation pending','সাবস্ক্রিপশন মেয়াদ':'Subscription expiry',
  'পেমেন্ট':'Payment','সিস্টেম ঘোষণা':'System announcement','শান্ত সময় ও সাউন্ড':'Quiet hours & sound',
  'রাতে বিরক্ত করবেন না':'Do not disturb at night','নোটিফিকেশন সাউন্ড':'Notification sound',
  'ভাইব্রেশন':'Vibration','সেটিংস সংরক্ষণ করুন':'Save settings',
  'অ্যাপ পুশ':'App push','ইমেইল':'Email','সকাল':'Morning',
  'সাম্প্রতিক পাঠানো নোটিফিকেশন':'Recently sent notifications',
  'স্টাফ বিস্তারিত':'Staff Detail','নাম':'Name','রোল':'Role','অনুমতি':'Permissions',
  'সরাসরি কথা বলুন':'Talk directly','প্রতিদিন সকাল':'Daily','রাত':'night',
  'সাপোর্টে মেসেজ দিন':'Message support','সর্বশেষ আপডেট':'Last updated',
  'জানুয়ারি':'January','ফেব্রুয়ারি':'February',
  'আপনার দোকান':'Your Shop','মালিক':'Owner','ডেমো':'DEMO',
  'আজকের':'Today','গতকালের':'Yesterday','কনফার্মেশন':'Confirmation','কনফার্ম':'Confirm',
  'নোটিফিকেশনের ধরন':'Notification types','নোটিফিকেশন':'Notifications',
  'সব ফিচার এক জায়গায়':'All features in one place','সব ফিচার':'All features',
  'সাপোর্টে যোগাযোগ করুন':'Contact support','সাপোর্টে যোগাযোগ':'Contact support',
  'সাপোর্টে':'Support','সাপোর্ট':'Support','যোগাযোগ':'Contact',
  '৩০ দিন বাকি':'30 days left','দিন বাকি':'days left','বাকি আছে':'Pending','বাকি':'left',
  'নতুন পণ্য':'New Product','পণ্য যোগ':'Add Product',
  'অর্ডার যোগ':'Add Order','যোগ করুন':'Add','যোগ':'Add','নতুন':'New',
  'অর্ডারের পণ্য':'Order items','অর্ডারের':'Order','পণ্যের':'Product','প্রোফাইলের':'Profile',
  'ধরন':'types','মেয়াদ':'validity','প্ল্যানের':'Plan',
  'স্টক আপডেট':'Update Stock','স্টক':'Stock','সেভ':'Save','সংরক্ষণ':'Save',
  'ছবি':'Image','প্রধান ছবি':'Featured image','গ্যালারি':'Gallery',
  'মূল তথ্য':'Basic info','দাম ও অফার':'Price & offers','ক্যাটাগরি ও ট্যাগ':'Categories & tags',
  'ভ্যারিয়েশন':'Variations','শিপিং':'Shipping','আরো অপশন':'More options',
  'মোবাইল নম্বর':'Mobile number','ডেলিভারি ঠিকানা':'Delivery address',
  'পণ্য নির্বাচন করুন':'Select product','অর্ডার কনফার্ম করুন':'Confirm Order',
  'সব অর্ডার':'All orders','সব পণ্য':'All products','জরুরি স্টক প্রয়োজন':'Urgent stock needed',
  'মাত্র':'only','শেষ':'out','কম':'low',
  'সব পঠিত করুন':'Mark all read','কনফার্ম বাকি':'confirmation pending','পিক':'Peak',
  'সাইজ':'Size','দ্রুত − / + দিয়ে স্টক ঠিক করুন':'Use − / + to adjust stock',
  'দ্রুত':'Quickly','ঠিক করুন':'adjust','ও':'&','আপলোড করুন':'Upload','আপলোড':'Upload',
  'ড্র্যাগ করে সাজান':'drag to arrange','পারমালিংক':'Permalink','পণ্যের ধরন':'Product type',
  'বা':'or','সর্বোচ্চ':'max','নির্বাচন করুন':'Select','জানু':'Jan','ডিসেম্বর':'December',
  'কীভাবে':'How',
  'নতুন অর্ডার কনফার্ম হলে ক্রেতাকে সাথে সাথে হোয়াটসঅ্যাপ মেসেজ পাঠানো হবে।':'When a new order is confirmed, the customer instantly gets a WhatsApp message.',
  'দোকানের প্রতিটি নতুন অর্ডার ও স্টক অ্যালার্ট সরাসরি টেলিগ্রাম গ্রুপে যাবে।':'Every new order and stock alert goes straight to your Telegram group.',
  'ফেসবুক পেজের মেসেঞ্জার থেকে সরাসরি অর্ডার ও অটো-রিপ্লাই চালু করুন।':'Take orders and auto-replies directly from your Facebook Page Messenger.',
  
  'অটো ফলব্যাক ডেলিভারি':'Auto fallback delivery','সরাসরি':'Directly',
  'পাঠানো':'sent','মেসেজ':'Message','হোয়াটসঅ্যাপ':'WhatsApp','টেলিগ্রাম':'Telegram',
  'কুরিয়ারে পার্সেল বুকিং কীভাবে করব?':'How do I book a courier parcel?',
  'অর্ডার ডিটেইলস পেজে গিয়ে':'On the order details page, tap',
  'বাটনে চাপলেই কুরিয়ার পার্সেল বুক হয়ে যাবে।':'and the courier parcel will be booked.',
  'WhatsApp নোটিফিকেশন চালু করব কীভাবে?':'How do I turn on WhatsApp notifications?',
  'AI দিয়ে যোগ করা পণ্য কি সরাসরি লাইভ হয়?':'Do AI-added products go live directly?',
  'সকাল ১০টা':'10 AM','রাত ১০টা':'10 PM','টা':'','পেজে':'page','গিয়ে':'go',
  'আমি অর্ডার করে দিয়েছি। ডেলিভারি কবে পাবো?':'I have placed the order. When will I get delivery?',
  'করে দিয়েছি':'done','কবে':'when','পাবো':'get','ঠিক আছে':'OK',
  'দোকান':'Shop','নিউ মার্কেট':'New Market','ঢাকা':'Dhaka','চট্টগ্রাম':'Chattogram',
  'খুলনা':'Khulna','সিলেট':'Sylhet','রাজশাহী':'Rajshahi','ধানমন্ডি':'Dhanmondi',
  'মেসেজ পাঠিয়েছেন':'sent a message','পাঠিয়েছেন':'sent','আরো':'more',
  'কুরিয়ার ট্র্যাকিং':'Courier tracking','কুরিয়ার ট্র্যাকিং':'Courier tracking',
  'অর্ডার এসেছে':'Order received','এসেছে':'received','প্যাকেজিং':'Packaging',
  'কুরিয়ারে হস্তান্তর':'Handed to courier','হস্তান্তর':'handover','অটো/ওয়ান-ট্যাপ':'auto/one-tap',
  'সর্বমোট বিল':'Total bill','সিম্পল':'Simple','ভ্যারিয়েবল':'Variable','গ্রুপড':'Grouped',
  'এক্সর্নাল / অ্যাফিলিয়েট':'External / Affiliate','সংক্ষিপ্ত বিবরণ':'Short description',
  'বিস্তারিত বিবরণ':'Long description','বিবরণ':'Description','রং':'color','ওজন':'weight',
  'মাপ':'size','ড্রাফট':'Draft','পাবলিশ':'Publish','শপ লোগো':'Shop logo','লোগো':'logo',
  'বট':'bot','মেসেঞ্জার':'Messenger','না থাকলে':'if unavailable',
  'এবং তারপর':'and then','এবং':'and','তারপর':'then','দুঃখিত':'Sorry','এখনই':'right away',
  'করে দিচ্ছি':'doing it','ধন্যবাদ':'thank you','আগের':'Previous','খুব ভালো ছিল':'was very good',
  'আবার':'again','করলাম':'placed','পাঞ্জাবির':'Panjabi',
  'জিইসি মোড়':'GEC Mor','খুলশী':'Khulshi','আজ':'Today','সকাল ৭টা':'7 AM','৭টা':'7 AM','১০টা':'10','এক্সটার্নাল':'External','অটো':'Auto','শপ':'Shop','পাঞ্জাবিটা':'The panjabi','অ্যাফিলিয়েট':'Affiliate','১টি':'1 pc','ড্যাশবোর্ড ওভারভিউ':'Dashboard Overview','ওভারভিউ':'Overview','শনিবার':'Saturday','সাপ্তাহিক বিক্রির গ্রাফ':'Weekly sales graph','বিক্রির গ্রাফ':'sales graph','শেষ ৭ দিন':'Last 7 days','সব অর্ডার দেখুন':'View all orders','অর্ডার আইডি':'Order ID','ফোন':'Phone','অবস্থা':'Status','বৃহস্পতিবার':'Thu','বৃহ':'Thu','বৃহঃ':'Thu','পরিবর্তন':'Change','সাদা':'White','আপডেট':'Update','সফল':'successful','মাত্র ৩টি বাকি':'only 3 left','টি বাকি':'left','প্ল্যানের মেয়াদ আরো':'plan validity:','পাঞ্জাবিটার':'The panjabi','WhatsApp না থাকলে অটো SMS যাবে':'Auto SMS if WhatsApp is unavailable','WhatsApp না থাকলে SMS পাঠান':'Send SMS if WhatsApp is unavailable','ট্যাক্স':'Tax','দৃশ্যমানতা':'Visibility','তারিখ':'date',
  'দীর্ঘ বিবরণ (Long Description)':'Long description','প্রকাশিত (Published)':'Published',
  'হোয়াটসঅ্যাপ না থাকলে SMS পাঠান':'Send SMS if WhatsApp is unavailable','দেখুন':'View','বারকোড':'Barcode','ক্লাস':'class','সাধারণ':'Standard',
  'নতুন পণ্য যোগ':'Add New Product','ছবি (Featured ও গ্যালারি)':'Images (Featured & Gallery)',
  'গ্যালারি ছবি (Gallery — ড্র্যাগ করে সাজান)':'Gallery images (drag to arrange)',
  'পণ্যের ধরন (Product Type)':'Product type','সংক্ষিপ্ত বিবরণ (Short Description)':'Short description',
  'ফিচার্ড পণ্য (Featured)':'Featured product','হোয়াটসঅ্যাপ না থাকলে অটো SMS যাবে':'Auto SMS if WhatsApp is unavailable',
  'কুরিয়ার সিলেক্ট করুন':'Select courier','অন্যান্য কুরিয়ার':'Other couriers',
  'গ্রুপড (Grouped)':'Grouped','প্রধান ছবি (Featured Image)':'Featured image',
  'আপডেট সেভ করুন':'Save update','নতুন পণ্য যোগ করুন':'Add new product',
  'আইনি / Legal':'Legal','গোপনীয়তা নীতি / Privacy Policy':'Privacy Policy',
  'শর্তাবলি / Terms & Conditions':'Terms & Conditions','রিফান্ড নীতি / Refund Policy':'Refund Policy','জানিয়ে':'notify','সারসংক্ষেপ':'summary','ফিল্টার':'filter',
  'সময়সীমা':'time range','কমান':'decrease','বাড়ান':'increase','স্ট্যাটাস':'status',
  'পার্টনার':'partner','ফিরুন':'back','অটো পার্সেল বুকিং চালু':'Auto parcel booking on','জানিয়ে':'notify','ভারী':'Heavy','ফ্রি':'Free','লুকানো':'Hidden',
  'শুধু সার্চ':'Search only','শুধু শপ':'Shop only','কোড':'Code','অ্যাকশন':'Action',
  'সিম্পল (Simple)':'Simple','ভ্যারিয়েবল (Variable)':'Variable','শিপ হলে SMS':'SMS when shipped','মোট টাকা':'Total amount','ট্যাক্সযোগ্য':'Taxable','ট্যাক্সমুক্ত':'Tax-free',
  'দৃশ্যমান':'Visible','সাধারণ ডেলিভারি':'Standard Delivery','ব্যাকঅর্ডারে':'On backorder',
  'ক্রেতাকে জানিয়ে':'Notify customer','প্রিমিয়াম কটন পাঞ্জাবি':'Premium cotton panjabi',
  'পণ্যের মূল বৈশিষ্ট্য':'Product key features','কমা দিয়ে':'separate with commas',
  'কার্টে দেখানোর পণ্য':'Products to show in cart','ক্রেতাকে':'customer',
  'সংশ্লিষ্ট পণ্য খুঁজুন':'Search related products','API Key দিন':'Enter API Key','Secret Key দিন':'Enter Secret Key',
  'আপনার ব্যবসার ডেটা সম্পর্কে জিজ্ঞাসা করুন':'Ask about your business data',
  'কাপড়, সাইজ, ব্যবহারবিধি ও বিস্তারিত তথ্য':'Fabric, size, usage & details',
  'কটন, ঈদ, সামার':'cotton, Eid, summer','কমা দিয়ে আলাদা করুন':'separate with commas',
  'কার্টে দেখানোর নোট':'Note to show in cart','অর্ডার করার পর কাস্টমারকে দেখানোর নোট':'Note to show customer after ordering',
  'নতুন ক্যাটাগরির নাম':'New category name','পরিমাণ':'Amount','সময়':'Time','সময়':'Time','মোট পরিমাণ':'Total amount','মূল বৈশিষ্ট্য':'key features',
  'যেমন':'e.g.','দৈর্ঘ্য':'Length','প্রস্থ':'Width','উচ্চতা':'Height','ওজন (কেজি)':'Weight (kg)',
  'ঐচ্ছিক':'optional','ব্যবসার':'business','সম্পর্কে':'about','জিজ্ঞাসা করুন':'Ask',
  'পণ্যের মূল বৈশিষ্ট্য লিখুন':'Write the product key features','বিস্তারিত লিখুন':'Write details','কাস্টম':'Custom','সেটআপ':'Setup','যেকোনো':'Any','লোকাল':'local','থার্ড-পার্টি':'third-party','কানেকশন':'Connection','ট্র্যাকিং':'Tracking','প্যাটার্ন':'pattern','সহায়তা':'Help','অংশটি':'part','স্বয়ংক্রিয়ভাবে':'automatically','পার্সেলের':'parcel','পূরণ':'filled','সাড়া':'response','পাওয়া গেছে':'received','তখনই':'only then','কাজ করবে':'will work','যখন':'when','সুবিধা দেয়':'provides','শেয়ার':'share','অ্যাসাইন করা':'Assigned','চ্যাট':'chats','পারমিশন':'Permission','দেখা':'view','ক্রেতার নাম':'Customer name','ক্রেতার':'Customer','বিক্রি':'Sales','পরিচালনা':'manage','সাম্প্রতিক':'Recent','কার্যক্রম':'activity','করেছেন':'did','উপরের':'above','নম্বরে':'number','ট্রান্সফার':'transfer','নিচে':'below','স্ক্রিনশট':'screenshot','দিন':'days','ম্যানুয়াল':'Manual','ভেরিফিকেশন':'verification','গ্রেস':'grace','পিরিয়ড':'period','যাচাই':'verify','করে':'and','ম্যানুয়ালি':'manually','চালু':'activate','সাধারণত':'usually','কয়েক':'a few','ঘণ্টার':'hours','মধ্যে':'within','মেয়াদের':'expiry','পরও':'after','কিছুদিন':'some days','থাকবে':'remains','হঠাৎ':'suddenly','বন্ধ':'off','ইতিহাস':'history','এই মাসে':'This month','প্রশ্ন':'questions','আপনার':'your','আসল':'real','ডেটা':'data','থেকে':'from','উত্তর দেয়':'answers','কোন':'Which','সবচেয়ে':'most','ভালো চলছে':'selling well','কোনটা':'Which one','প্রমোট করবো':'should I promote','যুক্ত':'add','কোন ডেটা':'What data','সিঙ্ক':'sync','হওয়া':'','তালিকা':'list','সারাংশ':'summary','দৈনিক':'Daily','হিসাব':'report','প্রতি':'Every','পরিবর্তনের':'change','শিট':'sheet','হয়':'is','আসসালামু আলাইকুম':'Assalamu alaikum','ওয়ালাইকুম আসসালাম':'Walaikum assalam','ইয়ারবাডটার':'earbuds','ব্যাটারি':'battery','কতক্ষণ':'how long','যাবে':'last','কেসসহ':'with case','প্রায়':'about','ঘণ্টা':'hours','ব্যাকআপ':'backup','পাবেন':'you get','দাম কত':'What is the price','ওই':'that','শুধু':'only','লিংক':'link','করা':'','মি.':'min','আগে':'ago','উত্তর':'reply','দিয়েছেন':'gave','ঘ.':'hr','বর্তমানে':'Currently','সরান':'Remove','না':'not','দাম':'Price','স্বয়ংক্রিয়ভাবে':'automatically','টি':'','হয়েছে':'','হয়েছে':'','৪টি':'4'
};
/* en-dict.js (49KB) loads lazily, only when English is actually used,
   so Bangla mode never pays for it. EN_EXTRA alone covers core labels
   until the dictionary arrives, then translateDom re-runs. */
let EN_ALL = {}, EN_KEYS = [], enDictPromise = null;
function buildEnDict() {
  EN_ALL = Object.assign({}, window.EN_DICT || {}, EN_EXTRA);
  for (const k of Object.keys(window.I18N.bn)) {
    const bn = window.I18N.bn[k], en = window.I18N.en[k];
    if (typeof bn === 'string' && typeof en === 'string' && bn.length >= 4 &&
        /[\u0980-\u09FF]/.test(bn) && !bn.includes('{') && !EN_ALL[bn]) EN_ALL[bn] = en;
  }
  EN_KEYS = Object.keys(EN_ALL).sort((a, b) => b.length - a.length);
}
function ensureEnDict() {
  if (window.EN_DICT) { buildEnDict(); return Promise.resolve(); }
  if (!enDictPromise) enDictPromise = new Promise(resolve => {
    const sc = document.createElement('script');
    sc.src = 'js/en-dict.js';
    sc.onload = () => { buildEnDict(); resolve(); };
    sc.onerror = () => { buildEnDict(); resolve(); };
    document.head.appendChild(sc);
  });
  return enDictPromise;
}
buildEnDict();
function toEn(s) {
  let out = s;
  for (const k of EN_KEYS) {
    if (!k || !out.includes(k)) continue;
    if (out.trim() === k) { out = out.replace(k, EN_ALL[k]); continue; }
    if (k.length <= 4) {
      const re = new RegExp('(?<![\\u0980-\\u09FF])' +
        k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\u0980-\\u09FF])', 'g');
      out = out.replace(re, EN_ALL[k]);
    } else out = out.split(k).join(EN_ALL[k]);
  }
  out = out.replace(/([A-Za-z]+)(কের|ের|এর|শন|কে|তে|র)/g, '$1').replace(/।/g,'.')
           .replace(/\s{2,}/g, ' ');
  return enDigits(out);
}
/* User data (customer/product/shop/staff names, addresses, notes, chat
   text…) must never be dictionary-rewritten in English mode. Collect
   every Bangla string in the current db and shield it with placeholders
   while the surrounding UI text translates. */
function protectedStrings() {
  const out = new Set();
  const walk = v => {
    if (typeof v === 'string') {
      if (v.length >= 2 && /[\u0980-\u09FF]/.test(v)) out.add(v);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(db());
  if (S.session && S.session.name) out.add(S.session.name);
  return [...out].sort((a, b) => b.length - a.length);
}
function translateProtected(text, prot) {
  const saved = [];
  let out = text;
  for (const str of prot) {
    if (!out.includes(str)) continue;
    const token = '\uE000' + saved.length + '\uE001';
    saved.push(str);
    out = out.split(str).join(token);
  }
  out = toEn(out);
  saved.forEach((str, i) => { out = out.split('\uE000' + i + '\uE001').join(str); });
  return out;
}
function translateDom(root) {
  if (S.lang !== 'en') return;
  const prot = protectedStrings();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    const parent = n.parentElement;
    if (/[\u0980-\u09FF]/.test(n.nodeValue) && parent &&
        !parent.classList.contains('material-symbols-outlined') &&
        !parent.closest('[data-no-translate]'))
      n.nodeValue = translateProtected(n.nodeValue, prot);
  }
  const seenLegal = {};
  leafEls(root).forEach(e => {
    const tx = e.textContent.trim();
    if (['Legal','Privacy Policy','Terms & Conditions','Refund Policy','Terms'].includes(tx)) {
      if (seenLegal[tx]) e.style.display = 'none';
      seenLegal[tx] = 1;
    }
  });
  $$('[placeholder],[aria-label],[title],[alt]', root).forEach(el => {
    for (const a of ['placeholder','aria-label','title','alt']) {
      const v = el.getAttribute(a);
      if (v && /[\u0980-\u09FF]/.test(v)) el.setAttribute(a, translateProtected(v, prot));
    }
  });
}

/* ---------- shared chrome: Stitch bottom nav + plus arc ---------- */
const NAV_ITEMS = [
  { route:'home', icon:'home', label:() => t('home') },
  { route:'orders', icon:'receipt_long', label:() => t('orders') },
  { route:'products', icon:'inventory_2', label:() => t('products') },
  { route:'menu', icon:'grid_view', label:() => t('menu') }
];
function navHtml() {
  if (!S.session || ['login','admin-login'].includes(route.name) || role() === 'admin') return '';
  if (window.innerWidth >= 1024) return '';
  const active = NAV_ITEMS.some(i => i.route === route.name) ? route.name
    : route.name === 'settings' ? 'menu' : '';
  const item = i => '<a href="#/' + i.route + '" data-nav="' + i.route + '" aria-label="' +
    esc(i.label()) + '" class="fd-nav-item' + (active === i.route ? ' active' : '') + '">' +
    '<span class="material-symbols-outlined" style="font-size:22px">' + i.icon + '</span>' +
    '<span class="fd-nav-label">' + esc(i.label()) + '</span></a>';
  return '<nav class="fd-nav" aria-label="মূল নেভিগেশন"><div class="fd-nav-inner" id="fd-nav-inner">' +
    '<div class="fd-nav-ind" id="fd-nav-ind"></div>' +
    '<div class="fd-nav-side">' + item(NAV_ITEMS[0]) + item(NAV_ITEMS[1]) + '</div>' +
    '<div class="fd-plus"><button class="fd-plus-btn' + (ui.arcOpen ? ' open' : '') +
    '" id="fd-plus-btn" aria-label="' + esc(t('addNew', 'নতুন যোগ করুন')) + '">' +
    '<span class="material-symbols-outlined" style="font-size:26px">add</span></button></div>' +
    '<div class="fd-nav-side">' + item(NAV_ITEMS[2]) + item(NAV_ITEMS[3]) + '</div></div></nav>' +
    (ui.arcOpen ? arcHtml() : '');
}
function arcHtml() {
  const items = [
    { to:'product-add', icon:'add_box', label:t('addProduct', 'পণ্য যোগ') },
    { to:'order-add', icon:'add_shopping_cart', label:t('addOrder', 'অর্ডার যোগ') },
    { to:'stock', icon:'inventory', label:t('updateStock', 'স্টক আপডেট') }
  ];
  return '<div class="fd-arc-backdrop" id="fd-arc-backdrop"></div><div class="fd-arc">' +
    items.map(i => '<button class="fd-arc-item" data-arc="' + i.to + '">' +
      '<span class="fd-arc-ico"><span class="material-symbols-outlined">' + i.icon + '</span></span>' +
      '<span class="fd-arc-label">' + esc(i.label) + '</span></button>').join('') + '</div>';
}
let lastInd = null;
function placeIndicator(animate) {
  const inner = $('#fd-nav-inner'), ind = $('#fd-nav-ind');
  if (!inner || !ind) return;
  const act = $('.fd-nav-item.active', inner);
  if (!act) { ind.style.opacity = '0'; lastInd = null; return; }
  const ir = inner.getBoundingClientRect(), ar = act.getBoundingClientRect();
  const left = ar.left - ir.left, width = ar.width;
  if (animate && lastInd) {
    ind.style.transition = 'none';
    ind.style.left = lastInd.left + 'px'; ind.style.width = lastInd.width + 'px';
    ind.style.opacity = '1';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      ind.style.transition = '';
      ind.style.left = left + 'px'; ind.style.width = width + 'px';
    }));
  } else {
    ind.style.left = left + 'px'; ind.style.width = width + 'px'; ind.style.opacity = '1';
  }
  lastInd = { left, width };
}

/* ---------- screen selection ---------- */
function screenFor() {
  if (route.name === 'screen') return route.param;
  if (route.name === 'legal') return { privacy:'privacy_policy', terms:'terms_conditions',
    refund:'refund_policy' }[route.param] || 'privacy_policy';
  const wide = window.innerWidth >= 1024;
  if (route.name === 'home') {
    if (role() === 'handler') return 'staff_home_order_handler';
    if (role() === 'manager') return 'staff_home_manager';
    if (role() === 'viewer') return 'staff_home_viewer';
    if (wide) return 'desktop_home_dashboard';
    if (db().shop.plan === 'Free') return 'free_plan_home';
    if (S.theme === 'dark') return 'home_dashboard_dark';
    return 'home_dashboard';
  }
  if (wide && route.name === 'orders') return 'desktop_orders';
  if (wide && route.name === 'products') return 'desktop_products';
  if (wide && route.name === 'product-edit') return 'desktop_product_edit_woocommerce';
  return ROUTE_SCREEN[route.name] || 'home_dashboard';
}

/* ---------- hydration: wire db data onto Stitch markup ---------- */
function findByText(root, txt) {
  return $$('*', root).find(e => e.children.length === 0 && e.textContent.trim() === txt);
}
function replaceText(root, from, to) {
  const el = findByText(root, from); if (el) el.textContent = to; return el;
}
function scopedOrders() {
  let list = db().orders.slice();
  if (role() === 'handler') list = list.filter(o => o.assignedTo === S.session.staffId || !o.assignedTo);
  return list;
}
const STATUS_BN = { pending:'পেন্ডিং', confirmed:'কনফার্মড', shipped:'শিপড',
                    delivered:'ডেলিভার্ড', cancelled:'বাতিল',
                    processing:'প্রসেসিং', on_hold:'হোল্ডে আছে',
                    completed:'সম্পন্ন', returned:'ফেরত এসেছে',
                    refunded:'রিফান্ড হয়েছে', failed:'ব্যর্থ' };
const STATUS_EN = { pending:'Pending', confirmed:'Confirmed', shipped:'Shipped',
                    delivered:'Delivered', cancelled:'Cancelled',
                    processing:'Processing', on_hold:'On hold',
                    completed:'Completed', returned:'Returned',
                    refunded:'Refunded', failed:'Failed' };
const statusLabel = st => (S.lang === 'en' ? STATUS_EN : STATUS_BN)[st]
  || String(st || '').replace(/_/g, ' ');

/* আজকের কাজ: one action queue from real state. Only non-zero items. */
function actionQueueHtml() {
  const orders = scopedOrders();
  const pending = orders.filter(o => o.status === 'pending').length;
  const low = db().products.filter(pr => pr.stock <= 5).length;
  const inc = (c3().incomplete || []).length;
  const unreadMsgs = (c3().threads || []).reduce((a, th) => a + numOf(th.unread), 0);
  const items = [
    [pending, 'phone_callback', L('টি অর্ডার কনফার্ম বাকি', ' orders to confirm'), '#/orders', 'pending'],
    [low, 'inventory_2', L('টি পণ্যে স্টক কম', ' products low on stock'), '#/stock'],
    [inc, 'shopping_cart_checkout', L('টি অসম্পূর্ণ অর্ডার', ' incomplete orders'), '#/incomplete'],
    [unreadMsgs, 'forum', L('টি নতুন মেসেজ', ' unread messages'), '#/inbox']
  ].filter(i => i[0] > 0);
  const body = items.length ? items.map(i =>
    '<a class="fd-queue-item" href="' + i[3] + '"' +
    (i[4] ? ' data-queue-tab="' + i[4] + '"' : '') + '>' +
    '<span class="fd-menu-ico"><span class="material-symbols-outlined">' + i[1] + '</span></span>' +
    '<span style="flex:1"><b>' + esc(num(i[0])) + '</b>' + esc(i[2]) + '</span>' +
    '<span class="material-symbols-outlined" style="opacity:.45">chevron_right</span></a>').join('')
    : '<p class="fd-queue-clear">' + esc(L('সব কাজ শেষ — আজ আর কিছু বাকি নেই', 'All clear — nothing pending today')) + '</p>';
  return '<section id="fd-action-queue" class="fd-card fd-queue">' +
    '<h2 class="font-title text-title-lg">' + esc(L('আজকের কাজ', "Today's tasks")) + '</h2>' +
    body + '</section>';
}
function homeHost(root) {
  const main = $('main', root);
  if (main) return main;
  const aside = $('aside', root);
  if (aside && aside.parentElement) {
    const sib = [...aside.parentElement.children].find(c => c !== aside);
    if (sib) return sib;
  }
  return root.firstElementChild;
}
function insertActionQueue(root) {
  const host = homeHost(root);
  if (!host || $('#fd-action-queue', root)) return;
  const header = $('header', host);
  if (header && window.innerWidth >= 1024) {
    header.insertAdjacentHTML('afterend',
      '<div class="fd-home-cards">' + actionQueueHtml() + '</div>');
  } else host.insertAdjacentHTML('afterbegin', actionQueueHtml());
}
function hydrateHome(root) {
  replaceText(root, 'তানভীর হাসান', identity().name);
  const d = db(), orders = scopedOrders();
  const sales = syncTodaySales();
  replaceText(root, 'আরোহী ফ্যাশন', d.shop.name);
  replaceText(root, '৳48,250', money(sales));
  replaceText(root, '৳৪৮,২৫০', money(sales));
  replaceText(root, '৩৬', num(orders.length));
  replaceText(root, '১২', num(orders.filter(o => o.status === 'pending').length));
  replaceText(root, '৮', num(orders.filter(o => o.status === 'pending').length));
  replaceText(root, '36', String(orders.length));
  replaceText(root, '12', String(orders.filter(o => o.status === 'pending').length));
  replaceText(root, '8', String(orders.filter(o => o.status === 'pending').length));
  replaceText(root, '1,284', numOf(d.shop.websiteUsers).toLocaleString('en-IN'));
  const growth = $$('*', root).find(e => e.children.length === 0 &&
    e.textContent.includes('গতকালের'));
  if (growth) {
    const g = numOf(d.shop.salesGrowth);
    if (!g) growth.style.display = 'none';
    else growth.textContent = S.lang === 'en'
      ? (g > 0 ? '+' : '') + g + '% vs yesterday'
      : 'গতকালের তুলনায় ' + (g > 0 ? '+' : '') + bnDigits(g) + '%';
  }
  const newUsers = $$('*', root).find(e => e.children.length === 0 &&
    e.textContent.includes('আজ নতুন'));
  if (newUsers) newUsers.textContent = S.lang === 'en'
    ? 'New today: ' + numOf(d.shop.newUsersToday)
    : 'আজ নতুন: ' + bnDigits(numOf(d.shop.newUsersToday)) + ' জন';
  /* recent orders: clone Stitch cards */
  const cards = $$('a[href^="#/order-detail"]', root);
  if (cards.length && cards[0].parentElement) {
    const wrap = cards[0].parentElement, proto = cards[0].cloneNode(true);
    cards.forEach(c => c.remove());
    const recent = orders.slice().sort((a,b) => orderMins(a) - orderMins(b) || String(b.id).localeCompare(String(a.id))).slice(0, 3);
    if (!recent.length) {
      wrap.innerHTML = '<p class="font-body text-body-md text-light-on-surface-variant">' +
        esc(t('noOrders')) + '</p>';
    }
    recent.forEach(o => {
      const c = proto.cloneNode(true);
      c.href = '#/order-detail/' + encodeURIComponent(o.id);
      const spans = $$('span', c).filter(e => e.children.length === 0 &&
        !e.classList.contains('material-symbols-outlined'));
      if (spans[0]) spans[0].textContent = o.customer;
      if (spans[1]) spans[1].textContent = (o.items[0] ? o.items[0].name : '') + ' • ' + ago(orderMins(o));
      if (spans[2]) spans[2].textContent = money(orderTotal(o).total);
      if (spans[3]) spans[3].textContent = statusLabel(o.status);
      wrap.appendChild(c);
    });
  }
}

/* ---------- orders: saved views + bulk actions ---------- */
const ORDER_VIEWS = [
  { key:'pending', tab:'pending', label:() => L('পেন্ডিং','Pending') },
  { key:'today', today:true, label:() => L('আজকের','Today') },
  { key:'high', min:2000, label:() => L('বেশি মূল্য','High value') },
  { key:'outside', outside:true, label:() => L('ঢাকার বাইরে','Outside Dhaka') }
];
function savedViews() {
  if (!Array.isArray(db().savedViews)) db().savedViews = [];
  return db().savedViews;
}
function orderViewFilter(list) {
  const v = ORDER_VIEWS.find(x => x.key === ui.orderView);
  if (!v) return list;
  if (v.today) return list.filter(o => orderMins(o) < 1440);
  if (v.min) return list.filter(o => orderTotal(o).total >= v.min);
  if (v.outside) return list.filter(o => o.zone === 'outside' ||
    (o.district && o.district !== 'ঢাকা'));
  return list;
}
function ordersToolsHtml() {
  const chips = ORDER_VIEWS.map(v =>
    '<button type="button" class="fd-view-chip' +
    (ui.orderView === v.key ? ' on' : '') + '" data-order-view="' + v.key +
    '" aria-pressed="' + (ui.orderView === v.key) + '">' + esc(v.label()) + '</button>').join('') +
    savedViews().map(v =>
      '<span class="fd-view-chip-wrap"><button type="button" class="fd-view-chip' +
      (ui.orderView === v.id ? ' on' : '') + '" data-order-view="' + esc(v.id) +
      '" aria-pressed="' + (ui.orderView === v.id) + '">' + esc(v.name) + '</button>' +
      '<button type="button" class="fd-view-del" data-view-delete="' + esc(v.id) +
      '" aria-label="' + esc(L('ভিউ মুছুন','Delete view')) + '">×</button></span>').join('');
  const selCount = Object.keys(ui.selectedOrders).length;
  return '<div id="fd-orders-tools" class="fd-orders-tools">' +
    '<div class="fd-view-row" role="group" aria-label="' +
      esc(L('সেভ করা ভিউ','Saved views')) + '">' + chips +
      '<button type="button" class="fd-view-chip ghost" data-view-save-toggle="1">+ ' +
      esc(L('ভিউ সেভ','Save view')) + '</button>' +
      (role() !== 'viewer'
        ? '<button type="button" class="fd-view-chip ghost' + (ui.bulkMode ? ' on' : '') +
          '" data-bulk-toggle="1" aria-pressed="' + ui.bulkMode + '">' +
          esc(ui.bulkMode ? L('বাছাই বন্ধ','Done selecting') : L('একসাথে বাছুন','Select many')) +
          '</button>' : '') +
    '</div>' +
    '<div id="fd-view-save-row" class="fd-view-save-row" hidden>' +
      '<input id="fd-view-name" class="fd-input" maxlength="40" placeholder="' +
      esc(L('ভিউয়ের নাম (যেমন: আজকের পেন্ডিং)','View name (e.g. Today pending)')) + '">' +
      '<button type="button" class="fd-btn-main" data-view-save="1" style="width:auto;padding:12px 20px">' +
      esc(L('সেভ','Save')) + '</button></div>' +
    (ui.bulkMode && selCount
      ? '<div id="fd-bulk-bar" class="fd-bulk-bar" role="region" aria-label="' +
        esc(L('একসাথে কাজ','Bulk actions')) + '">' +
        '<b>' + num(selCount) + esc(L('টি বাছাই',' selected')) + '</b>' +
        '<button type="button" data-bulk-action="confirmed">' + esc(L('কনফার্ম','Confirm')) + '</button>' +
        '<button type="button" data-bulk-action="shipped">' + esc(L('শিপ','Ship')) + '</button>' +
        '<button type="button" data-bulk-action="delivered">' + esc(L('ডেলিভার্ড','Delivered')) + '</button>' +
        '<button type="button" class="danger" data-bulk-action="cancelled">' + esc(L('বাতিল','Cancel')) + '</button>' +
        '<button type="button" data-bulk-clear="1" aria-label="' + esc(L('বাছাই মুছুন','Clear selection')) + '">×</button></div>'
      : '') +
    '</div>';
}
function applyOrderView(key) {
  if (ui.orderView === key) { ui.orderView = null; render(false); return; }
  ui.orderView = key;
  const preset = ORDER_VIEWS.find(v => v.key === key);
  const saved = savedViews().find(v => v.id === key);
  if (preset && preset.tab) { ui.orderTab = preset.tab; ui.desktopOrderTab = preset.tab; }
  if (saved) { ui.orderTab = saved.tab || ui.orderTab; ui.desktopOrderTab = ui.orderTab; ui.orderQuery = saved.query || ''; ui.desktopOrderQuery = ui.orderQuery; }
  ui.selectedOrders = {};
  render(false);
}
async function bulkOrderAction(action) {
  if (role() === 'viewer') { toast(t('noPermission', 'অনুমতি নেই'), 'error'); return; }
  const targets = scopedOrders().filter(o =>
    ui.selectedOrders[o.id] && (ORDER_FLOW[action] || []).includes(o.status));
  if (!targets.length) {
    toast(L('এই ধাপে যাওয়ার মতো বাছাই করা অর্ডার নেই',
            'No selected order can move to this step'), 'error'); return;
  }
  if (action === 'cancelled' &&
      !(await askConfirm(num(targets.length) +
        L('টি অর্ডার বাতিল করবেন?', ' orders will be cancelled. Continue?'), true))) return;
  const prev = targets.map(o => [o, o.status]);
  targets.forEach(o => setOrderStatus(o, action));
  ui.selectedOrders = {}; save(); render(false);
  const label = statusLabel(action) + ' • ' + num(targets.length);
  if (action === 'cancelled') { toast(label); return; }
  toast(label, { actionLabel: L('ফিরিয়ে নিন', 'Undo'), onAction: () => {
    prev.forEach(([o, st]) => setOrderStatus(o, st));
    save(); render(false);
    toast(L('আগের অবস্থায় ফেরানো হয়েছে', 'Reverted'));
  } });
}

/* ---------- home: activation checklist + COD cash card ---------- */
function checklistHtml() {
  if (!isOwner() || db().checklistDismissed) return '';
  const dv = c3().delivery || {};
  const steps = [
    [!!(c3().profile && (c3().profile.phone || c3().profile.email)) ||
      db().shop.name !== 'আপনার দোকান',
     L('দোকানের তথ্য দিন','Add shop info'), '#/profile-edit'],
    [db().products.length > 0, L('প্রথম পণ্য যোগ করুন','Add your first product'),
     '#/product-add'],
    [!!dv.setByUser, L('ডেলিভারি চার্জ ঠিক করুন','Set delivery charges'),
     '#/delivery-settings'],
    [(c3().couriers || []).some(cu => cu.on),
     L('কুরিয়ার চালু করুন','Turn on a courier'), '#/courier'],
    [db().orders.length > 0, L('প্রথম অর্ডার নিন','Take your first order'),
     '#/order-add']
  ];
  const done = steps.filter(x => x[0]).length;
  if (done === steps.length) return '';
  return '<section id="fd-checklist" class="fd-card fd-checklist">' +
    '<div class="fd-checklist-head"><h2 class="font-title text-title-lg">' +
    esc(L('দোকান চালু করার ধাপ','Get your shop running')) + '</h2>' +
    '<span class="fd-chip">' + num(done) + '/' + num(steps.length) + '</span>' +
    '<button type="button" class="fd-view-del" data-checklist-dismiss="1" aria-label="' +
    esc(L('বন্ধ করুন','Dismiss')) + '">×</button></div>' +
    '<div class="fd-progress" role="progressbar" aria-valuenow="' + done +
    '" aria-valuemin="0" aria-valuemax="' + steps.length + '"><i style="width:' +
    Math.round(done / steps.length * 100) + '%"></i></div>' +
    steps.map(([ok, label, href]) =>
      '<a class="fd-queue-item' + (ok ? ' fd-step-done' : '') + '" href="' + href + '">' +
      '<span class="fd-menu-ico"><span class="material-symbols-outlined">' +
      (ok ? 'check_circle' : 'schedule') + '</span></span>' +
      '<span style="flex:1">' + esc(label) + '</span>' +
      '<span class="material-symbols-outlined" style="opacity:.45">chevron_right</span></a>'
    ).join('') + '</section>';
}
function codCardHtml() {
  if (role() === 'viewer') return '';
  const shipments = (c3().shipments || []).filter(sh => numOf(sh.stage) < 3);
  const inTransit = shipments.reduce((s, sh) => s + numOf(sh.cod), 0);
  const orders = scopedOrders();
  const toShip = orders.filter(o => o.status === 'confirmed')
    .reduce((s, o) => s + orderTotal(o).total, 0);
  const delivered = orders.filter(o => o.status === 'delivered')
    .reduce((s, o) => s + orderTotal(o).total, 0);
  if (!inTransit && !toShip && !delivered) return '';
  const row = (label, val, href, tab) =>
    '<a class="fd-queue-item" href="' + href + '"' +
    (tab ? ' data-queue-tab="' + tab + '"' : '') + '><span style="flex:1">' +
    esc(label) + '</span><b>' + esc(money(val)) + '</b></a>';
  return '<section id="fd-cod-card" class="fd-card fd-queue">' +
    '<h2 class="font-title text-title-lg">' +
    esc(L('COD ক্যাশ','COD cash')) + '</h2>' +
    row(L('কুরিয়ারের কাছে পাওনা','Due from courier') +
        (shipments.length ? ' • ' + num(shipments.length) + L('টি পার্সেল',' parcels') : ''),
        inTransit, '#/shipments') +
    row(L('পাঠানো বাকি (কনফার্মড)','Confirmed, to ship'), toShip, '#/orders', 'confirmed') +
    row(L('ডেলিভার্ড থেকে পাওয়া','Collected from delivered'), delivered, '#/reports') +
    '</section>';
}
function insertHomeCards(root) {
  const main = homeHost(root);
  if (!main) return;
  const queue = $('#fd-action-queue', root);
  if (!$('#fd-checklist', root)) {
    const html = checklistHtml();
    if (html) {
      if (queue) queue.insertAdjacentHTML('beforebegin', html);
      else main.insertAdjacentHTML('afterbegin', html);
    }
  }
  if (!$('#fd-cod-card', root)) {
    const html = codCardHtml();
    if (html) {
      const grid = $('.fd-home-cards', root);
      if (grid) grid.insertAdjacentHTML('beforeend', html);
      else if (queue) queue.insertAdjacentHTML('afterend', html);
      else main.insertAdjacentHTML('beforeend', html);
    }
  }
}

function searchResetHtml(kind) {
  return '<p style="text-align:center;padding:0 0 24px">' +
    '<button type="button" class="fd-btn-dark" data-search-reset="' + kind + '">' +
    esc(t('resetFilters')) + '</button></p>';
}
function hydrateOrders(root) {
  const d = db();
  const sub = $$('*', root).find(e => e.children.length === 0 &&
    e.textContent.includes('আজ মোট'));
  if (sub) sub.textContent = S.lang === 'en'
    ? scopedOrders().length + ' orders today'
    : 'আজ মোট ' + bnDigits(scopedOrders().length) + 'টি অর্ডার';
  /* search box (Stitch orders_search_filter pattern) above tabs */
  let tabs = $$('button', root).filter(b => ['পেন্ডিং','কনফার্মড','শিপড','ডেলিভার্ড','বাতিল']
    .includes(b.textContent.trim()));
  if (tabs.length && tabs[0].parentElement && !tabs.some(b => b.textContent.trim() === 'ডেলিভার্ড')) {
    ['ডেলিভার্ড','বাতিল'].forEach(lbl => {
      const c = tabs[0].cloneNode(true); c.textContent = lbl;
      tabs[0].parentElement.appendChild(c); tabs.push(c);
    });
    tabs[0].parentElement.style.overflowX = 'auto';
    tabs[0].parentElement.style.flexWrap = 'nowrap';
    tabs[0].parentElement.style.display = 'flex';
  }
  if (tabs[0] && tabs[0].parentElement) {
    tabs[0].parentElement.style.display = 'flex';
    tabs[0].parentElement.style.flexWrap = 'nowrap';
    tabs[0].parentElement.style.overflowX = 'auto';
    tabs[0].parentElement.style.scrollbarWidth = 'none';
  }
  tabs.forEach(b => {
    b.style.flex = '0 0 auto'; b.style.whiteSpace = 'nowrap';
    const st = { 'পেন্ডিং':'pending', 'কনফার্মড':'confirmed', 'শিপড':'shipped', 'ডেলিভার্ড':'delivered', 'বাতিল':'cancelled' }[b.textContent.trim()];
    b.dataset.orderTab = st;
    const on = ui.orderTab === st;
    b.className = b.className.replace(/bg-light-primary text-light-on-primary|text-light-on-surface-variant/g, '').trim() +
      (on ? ' bg-light-primary text-light-on-primary' : ' text-light-on-surface-variant');
  });
  ['#panel-confirmed','#panel-shipped'].forEach(sel => {
    const extra = $(sel, root); if (extra) extra.remove();
  });
  const panel = $('#panel-pending', root) || $$('a[href="#/order-detail"]', root)[0]?.parentElement;
  if (!panel) return;
  const proto = ($$('a[href="#/order-detail"]', root)[0] || panel.firstElementChild);
  if (!proto) return;
  const protoClone = proto.cloneNode(true);
  let list = orderViewFilter(scopedOrders().filter(o => o.status === ui.orderTab))
    .sort((a,b) => orderMins(a) - orderMins(b) || String(b.id).localeCompare(String(a.id)));
  if (ui.orderQuery) {
    const q = ui.orderQuery.toLowerCase(), qd = enDigits(q).replace(/[^0-9]/g, '');
    list = scopedOrders().filter(o => o.customer.toLowerCase().includes(q) ||
      o.id.toLowerCase().includes(q) || (o.district || '').toLowerCase().includes(q) ||
      o.items.some(it => it.name.toLowerCase().includes(q)) ||
      (qd && o.phone.replace(/[^0-9]/g, '').includes(qd)));
    list = orderViewFilter(list).sort((a,b) => orderMins(a) - orderMins(b) || String(b.id).localeCompare(String(a.id)));
  }
  if (sub) sub.textContent = S.lang === 'en'
    ? 'Showing ' + list.length + (list.length === 1 ? ' order' : ' orders')
    : 'দেখানো হচ্ছে ' + bnDigits(list.length) + 'টি অর্ডার';
  panel.innerHTML = '';
  if (!list.length) {
    panel.innerHTML = '<p class="font-body text-body-md text-light-on-surface-variant text-center py-gutter-xl">' +
      esc(ui.orderQuery ? t('noResults') : t('noOrders')) + '</p>' +
      (ui.orderQuery ? searchResetHtml('orders') : '');
  }
  list.forEach(o => {
    const c = protoClone.cloneNode(true);
    c.href = '#/order-detail/' + encodeURIComponent(o.id);
    if (ui.bulkMode && role() !== 'viewer') {
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.className = 'fd-bulk-check';
      cb.dataset.bulkCheck = o.id;
      cb.checked = !!ui.selectedOrders[o.id];
      cb.setAttribute('aria-label', L('অর্ডার বাছুন ','Select order ') + o.id);
      c.insertBefore(cb, c.firstChild);
    }
    const spans = $$('span', c).filter(e => e.children.length === 0);
    if (spans[0]) spans[0].textContent = o.customer;
    if (spans[1]) spans[1].textContent = money(orderTotal(o).total);
    if (spans[2]) spans[2].textContent = maskPhone(o.phone);
    if (spans[3]) spans[3].textContent = ago(orderMins(o));
    panel.appendChild(c);
  });
  if (!$('#fd-order-search', root) && tabs[0]) {
    const wrap = document.createElement('div');
    wrap.className = 'relative flex items-center';
    wrap.innerHTML = '<span class="material-symbols-outlined absolute left-4 text-title-lg text-light-on-surface-variant">search</span>' +
      '<input id="fd-order-search" type="search" value="' + esc(ui.orderQuery) + '" placeholder="' +
      esc(t('searchOrders')) + '" class="w-full pl-12 pr-gutter-lg py-gutter-md rounded-full bg-light-surface border border-light-outline font-body text-body-lg text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary">';
    const tabWrap = tabs[0].parentElement;
    tabWrap.parentElement.insertBefore(wrap, tabWrap);
    const inp = $('#fd-order-search', wrap);
    let deb; inp.addEventListener('input', () => {
      clearTimeout(deb); deb = setTimeout(() => {
        ui.orderQuery = inp.value; const pos = inp.selectionStart; render(false);
        const again = $('#fd-order-search');
        if (again) { again.focus(); try{again.setSelectionRange(pos,pos);}catch(e){} }
      }, 220);
    });
  }
  if (!$('#fd-orders-tools', root)) {
    const anchor = $('#fd-order-search', root);
    const host = anchor ? anchor.closest('div') : tabs[0] && tabs[0].parentElement;
    if (host && host.parentElement)
      host.insertAdjacentHTML('beforebegin', ordersToolsHtml());
  }
}

/* ---------- print invoice (order detail) ---------- */
function invoiceHtml(o) {
  const tot = orderTotal(o);
  const rows = o.items.map(it =>
    '<tr><td>' + esc(it.name) + (it.variant ? ' (' + esc(it.variant) + ')' : '') +
    '</td><td style="text-align:center">' + num(it.qty) + '</td><td style="text-align:right">' +
    esc(money(it.price)) + '</td><td style="text-align:right">' +
    esc(money(numOf(it.price) * numOf(it.qty))) + '</td></tr>').join('');
  return '<div class="fd-invoice-head"><b>' + esc(db().shop.name) + '</b>' +
    '<span>Fluctuate Dashboard</span></div>' +
    '<h1>' + esc(L('ইনভয়েস','Invoice')) + ' #' + esc(o.id) + '</h1>' +
    '<p>' + esc((S.lang === 'en' ? 'Today ' : 'আজ ') + realDateText()) +
    ' • ' + esc(statusLabel(o.status)) + '</p>' +
    '<p><b>' + esc(o.customer) + '</b><br>' + esc(maskPhone(o.phone)) + '<br>' +
    esc(maskPhone([o.address, o.district].filter(Boolean).join(', '))) + '</p>' +
    '<table><thead><tr><th>' + esc(L('পণ্য','Product')) + '</th><th>' +
    esc(L('পরিমাণ','Qty')) + '</th><th style="text-align:right">' +
    esc(L('দাম','Price')) + '</th><th style="text-align:right">' +
    esc(L('মোট','Total')) + '</th></tr></thead><tbody>' + rows + '</tbody></table>' +
    '<p class="fd-invoice-tot">' + esc(L('সাবটোটাল','Subtotal')) + ': ' +
    esc(money(tot.sub)) + '<br>' + esc(L('ডেলিভারি চার্জ','Delivery')) + ': ' +
    esc(money(o.delivery)) + '<br><b>' + esc(L('সর্বমোট (COD)','Grand total (COD)')) +
    ': ' + esc(money(tot.total)) + '</b></p>' +
    '<p class="fd-invoice-foot">' +
    esc(L('ধন্যবাদ! পণ্য হাতে পেয়ে টাকা পরিশোধ করুন।',
          'Thank you! Please pay on delivery.')) + '</p>';
}
function printInvoice() {
  const o = db().orders.find(x => x.id === route.param);
  if (!o) return;
  let sec = $('#fd-invoice');
  if (!sec) {
    sec = document.createElement('section');
    sec.id = 'fd-invoice';
    document.body.appendChild(sec);
  }
  sec.innerHTML = invoiceHtml(o);
  document.body.classList.add('fd-printing-invoice');
  const done = () => document.body.classList.remove('fd-printing-invoice');
  window.addEventListener('afterprint', done, { once:true });
  window.print();
  setTimeout(done, 1000);
}

function hydrateOrderDetail(root) {
  const o = db().orders.find(x => x.id === route.param);
  if (!o) {
    const main = $('main', root) || root.firstElementChild;
    if (main) main.innerHTML = emptyHtml(L('এই অর্ডারটি পাওয়া যায়নি', 'Order not found')) +
      '<a href="#/orders" class="fd-btn-main" style="display:block;text-align:center;margin-top:12px">' +
      esc(t('orders')) + '</a>';
    return;
  }
  const tot = orderTotal(o);
  /* item photo: canonical seed image / product image, never the
     Stitch sample panjabi left in the markup */
  const firstItem = o.items && o.items[0];
  const firstProd = firstItem ? prodById(firstItem.pid) : null;
  const itemImg = (S.mode === 'demo' && firstItem && canonImg(firstItem.pid)) ||
    (firstProd && firstProd.img) || null;
  if (itemImg) $$('img', root).forEach(im => {
    if ((im.getAttribute('src') || '').includes('fs-logo')) return;
    im.src = itemImg; im.alt = firstItem.name;
  });
  replaceText(root, 'সাবিনা ইয়াসমিন', o.customer);
  replaceText(root, 'সাবিনা ইয়াসমিন', o.customer);
  $$('*', root).forEach(e => {
    if (e.children.length) return;
    const tx = e.textContent.trim();
    if (/^01711-234567$/.test(tx)) e.textContent = maskPhone(o.phone);
    if ((tx.includes('উত্তরা') || tx.includes('ধানমন্ডি')) && tx.length < 80) e.textContent = maskPhone([o.address, o.district].filter(Boolean).join(', '));
    if (tx.includes('প্রিমিয়াম কটন পাঞ্জাবি') && o.items[0]) e.textContent = o.items[0].name;
    if (tx === '৳1,350' && o.items[0]) e.textContent = money(o.items[0].price);
    if (tx === '৳100') e.textContent = money(o.delivery);
    if (/^#?FL-2048$/.test(tx) || tx === 'FD-1042') e.textContent = '#' + o.id;
  });
  /* action buttons by label */
  $$('button, a', root).forEach(b => {
    const tx = b.textContent.trim();
    if (tx.includes('কনফার্ম করুন')) {
      b.dataset.orderAction = 'confirmed';
      if (o.status !== 'pending') b.style.display = 'none';
    }
    else if (tx.includes('শিপ করুন')) b.dataset.orderAction = 'shipped';
    else if (tx.includes('ডেলিভার্ড করুন') || tx.includes('ডেলিভারি সম্পন্ন'))
      b.dataset.orderAction = 'delivered';
    else if (tx.includes('SMS')) b.dataset.orderAction = 'sms';
    else if (tx.includes('কল')) b.dataset.orderAction = 'call';
    else if (tx.includes('বাতিল')) b.dataset.orderAction = 'cancelled';
  });
  const statusEl = $$('*', root).find(e => e.children.length === 0 &&
    ['পেন্ডিং','কনফার্মড','শিপড','ডেলিভার্ড','বাতিল'].includes(e.textContent.trim()));
  if (statusEl) statusEl.textContent = statusLabel(o.status);
  let smsSeen = 0;
  leafEls(root).forEach(e => {
    if (e.textContent.includes('কনফার্মেশন SMS পাঠানো হয়েছে')) {
      smsSeen++;
      if (smsSeen > 1) e.style.display = 'none';
    }
  });
  if (smsSeen) $$('button, a', root).forEach(b => {
    if (b.textContent.includes('কনফার্মেশন SMS পাঠান')) b.style.display = 'none';
  });
  /* real item line: quantity from the order, no fabricated size/time */
  leafEls(root).forEach(e => {
    const tx = e.textContent.trim();
    if (/সাইজ:\s*L/.test(tx) && o.items[0])
      e.textContent = (o.items[0].variant ? o.items[0].variant + ' • ' : '') +
        num(o.items[0].qty) + L('টি', ' pc');
    if (/^১১:২২ AM$|^11:22 AM$/.test(tx)) e.textContent = ago(orderMins(o));
    if (/আজ, সকাল ১১:২০|আজ, সকাল ১১:২২/.test(tx))
      e.textContent = ago(orderMins(o));
    if (tx.includes('কনফার্মেশন SMS পাঠানো হয়েছে') && o.status === 'pending')
      e.textContent = L('কনফার্মেশন বাকি', 'Confirmation pending');
  });
  /* contact row: real call / WhatsApp / copy — never the Stitch sample
     number; viewer role gets no usable number at all */
  $$('a[href^="tel:"]', root).forEach(a => {
    if (role() === 'viewer') { a.removeAttribute('href'); a.dataset.noPermission = '1'; }
    else a.href = 'tel:' + o.phone.replace(/[^0-9+]/g, '');
  });
  if (!$('#fd-contact-row', root)) {
    const main = $('main', root);
    const row = document.createElement('div');
    row.id = 'fd-contact-row'; row.className = 'fd-contact-row';
    if (role() === 'viewer') {
      row.innerHTML = '<span class="fd-contact-note">' +
        esc(L('ভিউয়ার রোলে নম্বর দেখা যায় না', 'Number hidden for viewer role')) + '</span>';
    } else {
      const intl = '880' + o.phone.replace(/[^0-9]/g, '').replace(/^0/, '');
      row.innerHTML =
        '<a class="fd-btn-dark" href="tel:' + esc(o.phone.replace(/[^0-9+]/g, '')) + '">' +
          esc(L('কল করুন', 'Call')) + '</a>' +
        '<a class="fd-btn-dark fd-wa" target="_blank" rel="noopener" href="https://wa.me/' +
          esc(intl) + '">' + esc(L('হোয়াটসঅ্যাপ', 'WhatsApp')) + '</a>' +
        '<button type="button" class="fd-btn-dark" data-copy-phone="' + esc(o.phone) + '">' +
          esc(L('নম্বর কপি', 'Copy number')) + '</button>';
    }
    row.insertAdjacentHTML('beforeend',
      '<button type="button" class="fd-btn-dark" data-print-invoice="1">' +
      esc(L('ইনভয়েস প্রিন্ট','Print invoice')) + '</button>');
    /* Stitch detail screen has no cancel button: add one (flow-guarded) */
    if (role() !== 'viewer' && o.status === 'shipped' &&
        !$$('[data-order-action="delivered"]', root).length)
      row.insertAdjacentHTML('beforeend',
        '<button type="button" class="fd-btn-main" data-order-action="delivered" ' +
        'style="width:auto;padding:10px 18px">' +
        esc(L('ডেলিভার্ড করুন','Mark delivered')) + '</button>');
    if (role() !== 'viewer' && ['pending','confirmed'].includes(o.status) &&
        !$$('[data-order-action="cancelled"]', root).length)
      row.insertAdjacentHTML('beforeend',
        '<button type="button" class="fd-btn-dark fd-cancel-btn" data-order-action="cancelled">' +
        esc(L('অর্ডার বাতিল','Cancel order')) + '</button>');
    if (main) main.insertBefore(row, main.firstChild);
  }
  /* viewer is read-only: no status-changing buttons at all */
  if (role() === 'viewer') $$('[data-order-action]', root).forEach(b => {
    if (['confirmed','shipped','delivered','cancelled'].includes(b.dataset.orderAction))
      b.style.display = 'none';
  });
  /* courier timeline only once a shipment really exists */
  const shipment = (c3().shipments || []).find(sh => sh.orderId === o.id);
  leafEls(root).forEach(e => {
    if (!e.textContent.includes('ট্র্যাকিং') || !e.textContent.includes('কুরি')) return;
    let box = e;
    while (box.parentElement && box.parentElement.tagName !== 'MAIN' &&
           box.parentElement.textContent.trim().length < 400) box = box.parentElement;
    if (!shipment && !['shipped','delivered'].includes(o.status))
      box.style.display = 'none';
    else if (shipment) {
      const courierEl = leafEls(box).find(x =>
        ['Steadfast','Pathao','RedX'].includes(x.textContent.trim()));
      if (courierEl) courierEl.textContent = shipment.courier + ' • ' + shipment.tracking;
      /* stage captions must match the real shipment stage */
      const stage = numOf(shipment.stage);
      leafEls(box).forEach(x => {
        const tx = x.textContent.trim();
        if (tx === 'অপেক্ষমাণ' && stage >= 1) x.textContent = L('সম্পন্ন','Done');
        if (tx === 'বাকি আছে' && stage >= 2)
          x.textContent = stage >= 3 ? L('ডেলিভার্ড','Delivered')
            : L('কুরিয়ারের কাছে আছে','With courier');
      });
    }
  });
  /* multi-item orders: full item list (Stitch card shows only item 1) */
  if (o.items.length > 1 && !$('#fd-order-items', root)) {
    const main = $('main', root);
    if (main) main.insertAdjacentHTML('beforeend',
      '<section id="fd-order-items" class="fd-card flex flex-col gap-gutter-sm">' +
      '<h2 class="font-title text-title-lg">' + esc(L('সব পণ্য','All items')) + '</h2>' +
      o.items.map(it => '<p class="flex items-center justify-between">' +
        '<span>' + esc(it.name) + ' × ' + num(it.qty) + '</span><b>' +
        esc(money(numOf(it.price) * numOf(it.qty))) + '</b></p>').join('') +
      '<p class="flex items-center justify-between"><span>' +
      esc(L('ডেলিভারি চার্জ','Delivery')) + '</span><b>' + esc(money(o.delivery)) +
      '</b></p><p class="flex items-center justify-between"><span><b>' +
      esc(L('মোট পরিমাণ','Total')) + '</b></span><b>' + esc(money(tot.total)) +
      '</b></p></section>');
  }
  root.dataset.orderId = o.id;
  const actBtn = $$('[data-order-action]', root)[0];
  if (actBtn) { const bar = actBtn.closest('div'); if (bar) bar.classList.add('fd-order-actions'); }
  const totalEl = $$('*', root).filter(e => e.children.length === 0 &&
    /^৳1,?510$|^৳1,450$/.test(e.textContent.trim())).pop();
  if (totalEl) totalEl.textContent = money(tot.total);
}
function hydrateProducts(root) {
  const sub = $$('*', root).find(e => e.children.length === 0 &&
    e.textContent.includes('পণ্য সক্রিয়'));
  if (sub) sub.textContent = S.lang === 'en'
    ? db().products.length + ' products active'
    : 'মোট ' + bnDigits(db().products.length) + 'টি পণ্য সক্রিয়';
  const cards = $$('article', root);
  if (!cards.length) return;
  const wrap = cards[0].parentElement, proto = cards[0].cloneNode(true);
  cards.forEach(c => c.remove());
  let list = db().products.slice();
  if (ui.productQuery) list = list.filter(p =>
    p.name.toLowerCase().includes(ui.productQuery.toLowerCase()));
  if (sub) sub.textContent = S.lang === 'en'
    ? list.length + ' products active'
    : 'মোট ' + bnDigits(list.length) + 'টি পণ্য সক্রিয়';
  if (!list.length) wrap.insertAdjacentHTML('beforeend',
    '<p class="font-body text-body-md text-light-on-surface-variant text-center py-gutter-xl">' +
    esc(ui.productQuery ? t('noResults') : t('noProducts')) + '</p>' +
    (ui.productQuery ? searchResetHtml('products') : ''));
  list.forEach((p, idx) => {
    const c = proto.cloneNode(true);
    c.style.cursor = 'pointer';
    c.dataset.productId = p.id;
    const h = $('h2', c); if (h) h.textContent = p.name;
    const img = $('img', c); if (img) { img.alt = p.name; img.src = p.img || 'assets/img/stitch/7b15af56633b.jpg'; }
    const spans = $$('span', c).filter(e => e.children.length === 0);
    const price = spans.find(e => e.textContent.trim().startsWith('৳'));
    if (price) price.textContent = money(effPrice(p)) +
      (effPrice(p) < numOf(p.price) ? '  ' : '');
    const stockNum = spans.find(e => /^[0-9]+$/.test(e.textContent.trim()));
    if (stockNum) stockNum.textContent = String(p.stock);
    const stockLbl = spans.find(e => e.textContent.includes('স্টক'));
    if (stockLbl) stockLbl.textContent = p.stock === 0 ? t('stockOut','স্টক শেষ')
      : p.stock <= 5 ? t('lowStock') : t('inStock', 'স্টকে আছে');
    wrap.appendChild(c);
  });
  const main = $('main', root);
  if (main && !$('#fd-product-search', root)) {
    const wrap2 = document.createElement('div');
    wrap2.className = 'relative flex items-center';
    wrap2.innerHTML = '<span class="material-symbols-outlined absolute left-4 text-title-lg text-light-on-surface-variant">search</span>' +
      '<input id="fd-product-search" type="search" value="' + esc(ui.productQuery) + '" placeholder="' +
      esc(t('searchProducts')) + '" class="w-full pl-12 pr-gutter-lg py-gutter-md rounded-full bg-light-surface border border-light-outline font-body text-body-lg text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary">';
    main.insertBefore(wrap2, main.firstChild);
    const inp = $('#fd-product-search', wrap2);
    let deb; inp.addEventListener('input', () => {
      clearTimeout(deb); deb = setTimeout(() => {
        ui.productQuery = inp.value; const pos = inp.selectionStart; render(false);
        const again = $('#fd-product-search');
        if (again) { again.focus(); try{again.setSelectionRange(pos,pos);}catch(e){} }
      }, 220);
    });
  }
}
function hydrateNotifications(root) {
  const chips = $$('button', root).filter(b =>
    ['সব','অর্ডার','মেসেজ','সিস্টেম','All','Orders','Messages','System'].includes(b.textContent.trim()));
  const NF = { 'সব':'all','অর্ডার':'order','মেসেজ':'message','সিস্টেম':'system',
               'All':'all','Orders':'order','Messages':'message','System':'system' };
  chips.forEach(b => { b.dataset.notifFilter = NF[b.textContent.trim()];
    const on = (ui.notifFilter || 'all') === b.dataset.notifFilter;
    b.classList.toggle('fd-notif-chip-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.style.setProperty('background', on ? '#0A0A0A' : (S.theme==='dark'?'#1E1E22':'#FFFFFF'), 'important');
    b.style.setProperty('color', on ? '#FFD500' : (S.theme==='dark'?'#FAFAFA':'#0A0A0A'), 'important');
    b.style.borderColor = on ? '#0A0A0A' : '';
    b.style.fontWeight = on ? '700' : ''; });
  const markAll = $$('button, a', root).find(b => b.textContent.includes('সব পঠিত'));
  if (markAll) markAll.dataset.markAll = '1';
  const unreadEl = $$('*', root).find(e => e.children.length === 0 &&
    e.textContent.includes('অপঠিত'));
  if (unreadEl) unreadEl.textContent = S.lang === 'en'
    ? unread() + ' unread' : bnDigits(unread()) + 'টি অপঠিত';
  const main = $('main', root);
  if (!main) return;
  $$('section', main).forEach(x => x.remove());
  let list = db().notifications.filter(n => !String(n.id).startsWith('rt')).slice();
  if (ui.notifFilter !== 'all') list = list.filter(n =>
    ui.notifFilter === 'order' ? ['order','confirm'].includes(n.type)
    : n.type === ui.notifFilter);
  const ICONS = { order:'shopping_bag', confirm:'phone_callback', stock:'inventory_2',
                  message:'chat', system:'campaign' };
  const sec = document.createElement('section');
  sec.className = 'flex flex-col gap-gutter-sm';
  sec.innerHTML = list.length ? list.map(n =>
    '<button class="fd-notif' + (n.read ? ' read' : '') + '" data-notif-id="' + esc(n.id) + '">' +
    '<span class="fd-notif-ico"><span class="material-symbols-outlined">' +
      (ICONS[n.type] || 'notifications') + '</span></span>' +
    '<span class="fd-notif-body"><span class="fd-notif-title">' + esc(n.title) + '</span><br>' +
    '<span class="fd-notif-text">' + esc(maskPhone(n.body)) + '</span></span>' +
    '<span class="fd-notif-time">' + esc(ago(n.minsAgo)) + '</span></button>').join('')
    : '<p class="fd-empty">' + esc(t('noNotifications')) + '</p>';
  main.appendChild(sec);
}
function hydrateLogin(root) {
  /* clear Stitch sample credentials */
  $$('input', root).forEach(inp => { inp.value = ''; });
  leafEls(root).forEach(e => {
    if (/Paperfly|কানেকশন সফল|কানেকশন সক্রিয়/.test(e.textContent)) {
      let box = e;
      while (box.parentElement && box.parentElement.tagName !== 'MAIN' &&
             box.parentElement.textContent.trim().length < 160) box = box.parentElement;
      box.style.display = 'none';
    }
  });
  if (route.name === 'admin-login') {
    const form = $('form', root) || root.firstElementChild;
    const btn = $$('a, button', root).find(b => b.textContent.includes('অ্যাডমিন লগইন') ||
      b.textContent.includes('Admin Login'));
    if (btn) { btn.dataset.adminLoginSubmit = '1'; btn.removeAttribute('href'); }
    if (form && !$('#fd-admin-demo-note', root)) {
      const note = document.createElement('p');
      note.id = 'fd-admin-demo-note';
      note.className = 'fd-demo-eyebrow';
      note.textContent = L('ব্যাকএন্ড কানেক্ট না থাকলে ডেমো অ্যাডমিন হিসেবে ঢুকবেন (ডেমো ডেটা, লেবেলসহ)',
        'Without a connected backend you enter as demo admin (labelled demo data)');
      form.appendChild(note);
    }
    return;
  }
  const form = $('form', root);
  if (form) form.dataset.loginForm = ui.loginTab;
  const loginBtn = $$('a, button', root).find(b => b.textContent.includes('লগইন করুন'));
  if (loginBtn) { loginBtn.dataset.loginSubmit = '1'; loginBtn.removeAttribute('href'); }
  const tabs = $$('[role="tab"]', root);
  tabs.forEach(tab => {
    const isStaff = tab.textContent.includes('স্টাফ');
    tab.dataset.loginTab = isStaff ? 'staff' : 'owner';
    tab.removeAttribute('href');
    tab.style.cursor = 'pointer';
    const on = ui.loginTab === (isStaff ? 'staff' : 'owner');
    tab.className = tab.className
      .replace(/bg-brand-yellow text-on-brand-yellow|text-light-on-surface-variant hover:text-light-on-surface/g, '')
      .trim() + (on ? ' bg-brand-yellow text-on-brand-yellow'
                    : ' text-light-on-surface-variant hover:text-light-on-surface');
    tab.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  if (ui.loginTab === 'staff') {
    const h = $$('h2', root)[0];
    if (h) h.textContent = t('staffLoginTitle');
    if (form && !$('#fd-staff-demo-note', root)) {
      const note = document.createElement('p');
      note.id = 'fd-staff-demo-note'; note.className = 'fd-demo-eyebrow';
      note.textContent = L('ডেমো স্টাফ: STF-01 / STF-02 / STF-03, পাসওয়ার্ড demo1234',
        'Demo staff: STF-01 / STF-02 / STF-03, password demo1234');
      form.appendChild(note);
    }
  }
  /* demo entry + eyebrow note (existing feature, Stitch-styled) */
  if (form && !$('#fd-demo-btn', root)) {
    const box = document.createElement('div');
    box.innerHTML = '<div class="fd-or"><span>' + esc(t('or')) + '</span></div>' +
      '<button type="button" class="fd-demo-btn" id="fd-demo-btn">' + esc(t('enterDemo')) + '</button>' +
      '<p class="fd-demo-eyebrow">' + esc(t('demoNote')) + '</p>';
    form.appendChild(box);
  }
}
function hydrateSettings(root) {
  replaceText(root, 'তানভীর হাসান', identity().name); replaceText(root, 'আরিফুল ইসলাম', identity().name);
  replaceText(root, 'আরোহী ফ্যাশন', db().shop.name);
  $$('*', root).forEach(e => {
    if (e.children.length === 0 && e.textContent.includes('SHOP-4021'))
      e.textContent = e.textContent.replace('SHOP-4021', db().shop.id);
    if (e.children.length === 0 && e.textContent.trim() === 'Basic Hub')
      e.textContent = db().shop.plan + ' Hub';
  });
  const langBtns = $$('button', root).filter(b =>
    ['বাংলা','English'].includes(b.textContent.trim()));
  langBtns.forEach(b => {
    b.dataset.lang = b.textContent.trim() === 'English' ? 'en' : 'bn';
    const on = S.lang === b.dataset.lang;
    b.classList.remove('bg-light-primary','text-light-on-primary','bg-brand-yellow','text-light-on-surface-variant');
    b.style.background = on ? '#0A0A0A' : 'transparent';
    b.style.color = on ? '#FFD500' : (S.theme === 'dark' ? '#D4D4D8' : '#52525B');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  const themeBox = $('input[type="checkbox"]', root);
  if (themeBox) { themeBox.checked = S.theme === 'dark'; themeBox.dataset.themeToggle = '1'; }
  const logout = $$('button, a', root).find(b => b.textContent.includes('লগআউট'));
  if (logout) { logout.dataset.logout = '1'; logout.removeAttribute('href'); }
  if (S.mode === 'demo') {
    const main = $('main', root) || root.firstElementChild;
    if (main && !$('#fd-exit-demo', root)) {
      const b = document.createElement('button');
      b.id = 'fd-exit-demo';
      b.className = 'w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-lg rounded-md bg-brand-yellow text-on-brand-yellow font-label text-title-md';
      b.textContent = t('exitDemo');
      main.appendChild(b);
    }
  }
}
function hydrateProfile(root) {
  replaceText(root, 'তানভীর হাসান', identity().name);
  replaceText(root, 'আরিফুল ইসলাম', identity().name);
  $$('*', root).forEach(e => {
    if (e.children.length) return;
    if (e.textContent.includes('আরোহী ফ্যাশন'))
      e.textContent = e.textContent.replace('আরোহী ফ্যাশন', db().shop.name);
    if (e.textContent.includes('SHOP-4021'))
      e.textContent = e.textContent.replace('SHOP-4021', db().shop.id || '—');
    if (e.textContent.includes('Premium প্ল্যান'))
      e.textContent = db().shop.plan + L(' প্ল্যান • সক্রিয়', ' plan • Active');
    if (/৩০ দিন বাকি|30 দিন বাকি/.test(e.textContent))
      e.textContent = curPlan() === 'Free' ? t('freePlanNote')
        : t('renewIn').replace('{n}', num(c3().subscription.renewInDays || 0));
    if (e.textContent.trim() === '01711-009988') e.textContent = identity().phone || e.textContent;
  });
  const logout = $$('button, a', root).find(b => b.textContent.includes('লগআউট'));
  if (logout) { logout.dataset.logout = '1'; logout.removeAttribute('href'); }
}
const SCREEN_LINK_MAP = {
  free_hub:'plans', basic_hub:'plans', premium_hub:'plans', business_hub:'plans',
  trial_upgrade_offer:'plans', call_confirmation:'orders', website_users:'customers',
  staff_accounts:'staff', inbox_connect:'automation', website_message_detail:'inbox',
  website_messages:'inbox', visitor_location_premium:'visitors',
  admin_category_selection:'admin-create', staff_login:'login'
};
function hydrateDesktop(root) {
  if (!$('aside', root)) return;
  const d = db();
  const bodies = $$('tbody', root);
  bodies.forEach(tb => {
    const sample = tb.textContent;
    if (sample.includes('#FL-')) {
      const rows = orderViewFilter(scopedOrders()).slice().sort((a,b) => orderMins(a) - orderMins(b) || String(b.id).localeCompare(String(a.id)));
      /* Filter baked into the row itself: queue-card / tab state must
         hold even before postFix search wiring runs (persisted
         browsers, slow paint). Search text overrides the tab, same
         rule applyDeskQuery uses. */
      const deskTab = ui.desktopOrderTab || 'all';
      const deskQ = (ui.desktopOrderQuery || '').trim().toLowerCase();
      const rowVisible = o => route.name !== 'orders' || deskQ ||
        deskTab === 'all' || o.status === deskTab;
      tb.innerHTML = rows.length ? rows.map(o =>
        '<tr class="border-b border-light-outline-variant" data-status="' + esc(o.status) + '"' +
        (rowVisible(o) ? '' : ' style="display:none"') + '><td class="py-3 px-4 font-bold">' +
        (ui.bulkMode && role() !== 'viewer'
          ? '<input type="checkbox" class="fd-bulk-check" data-bulk-check="' + esc(o.id) + '"' +
            (ui.selectedOrders[o.id] ? ' checked' : '') + ' aria-label="' +
            esc(L('অর্ডার বাছুন ','Select order ')) + esc(o.id) + '"> '
          : '') + '#' + esc(o.id) +
        '</td><td class="py-3 px-4">' + esc(o.customer) + '</td><td class="py-3 px-4">' + esc(maskPhone(o.phone)) +
        '</td><td class="py-3 px-4">' + esc(o.items.map(i => i.name).join(', ')) +
        '</td><td class="py-3 px-4 font-bold">' + money(orderTotal(o).total) +
        '</td><td class="py-3 px-4">' + esc(ago(orderMins(o))) +
        '</td><td class="py-3 px-4">' + esc(statusLabel(o.status)) + '</td></tr>').join('')
        : '<tr><td colspan="7" class="py-6 px-4 text-center">' + esc(t('noOrders')) + '</td></tr>';
    } else if (sample.includes('PRD-')) {
      tb.innerHTML = d.products.length ? d.products.map(pr =>
        '<tr class="border-b border-light-outline-variant' + (pr.stock <= 5 ? ' fd-low-row' : '') + '"><td class="py-3 px-4 font-bold"><span class="fd-prod-cell">' +
        ('<img src="' + esc(pr.img || 'assets/img/stitch/7b15af56633b.jpg') + '" alt="' + esc(pr.name) + '" class="fd-thumb">') +
        esc(pr.name) + '</span></td><td class="py-3 px-4">' + esc(pr.sku || '—') + '</td><td class="py-3 px-4">' +
        money(effPrice(pr)) + '</td><td class="py-3 px-4">' + num(pr.stock) +
        (pr.stock <= 5 ? ' <span class="fd-low-badge">' + esc(pr.stock === 0 ? t('stockOut','স্টক শেষ') : t('lowStock')) + '</span>' : '') + '</td>' +
        '<td class="py-3 px-4 text-right"><a class="fd-edit-link" href="#/product-edit/' + esc(pr.id) + '">' + esc(L('এডিট','Edit')) + '</a></td></tr>').join('')
        : '<tr><td colspan="5" class="py-6 px-4 text-center">' + esc(t('noProducts')) + '</td></tr>';
    }
  });
  const sales = syncTodaySales();
  const pend = scopedOrders().filter(o => o.status === 'pending').length;
  leafEls(root).filter(e => /^(৳48,250|36|12|8|৳11,560|9|4)$/.test(e.textContent.trim()))
    .forEach(e => {
      const v = e.textContent.trim();
      if (v.startsWith('৳')) e.textContent = money(sales);
      else if (['36','9'].includes(v)) e.textContent = num(scopedOrders().length);
      else e.textContent = num(pend);
    });
  leafEls(root).forEach(e => {
    if (e.textContent.trim() === 'পরিমাণ') e.textContent = 'মোট টাকা';
    if (e.textContent.includes('প্রিমিয়াম কটন পাঞ্জাবি — সম্পূর্ণ তথ্য'))
      e.textContent = t('productEditSub');
    if (/মোট ২৪টি|Total 24/.test(e.textContent))
      e.textContent = (S.lang === 'en' ? 'Total ' : 'মোট ') + num(d.products.length) +
        (S.lang === 'en' ? ' products' : 'টি পণ্য');
    if (/আজকের ৯টি অর্ডার|9 orders today/.test(e.textContent))
      e.textContent = num(d.orders.length) + (S.lang === 'en' ? ' orders' : 'টি অর্ডার');
  });
  if (!d.orders.length) $$('div', root).forEach(b => {
    const r = b.getBoundingClientRect();
    if (r.height > 40 && r.height < 220 && r.width > 8 && r.width < 90 &&
        b.children.length === 0) { b.style.height = '6px'; b.style.opacity = '.35'; }
  });
  const tabMap = { 'সব':'all', 'পেন্ডিং':'pending', 'কনফার্মড':'confirmed', 'শিপড':'shipped', 'ডেলিভার্ড':'delivered', 'বাতিল':'cancelled',
                   'All':'all', 'Pending':'pending', 'Confirmed':'confirmed', 'Shipped':'shipped', 'Delivered':'delivered', 'Cancelled':'cancelled' };
  $$('button', root).forEach(b => {
    const st = tabMap[b.textContent.trim()];
    if (!st || b.closest('aside')) return;
    b.dataset.desktopTab = st;
    const on = (ui.desktopOrderTab || 'all') === st;
    b.classList.remove('bg-light-primary','text-light-on-primary','bg-brand-yellow');
    b.style.background = on ? '#FFD500' : 'transparent';
    b.style.color = on ? '#0A0A0A' : '';
  });
}
function hydrateGeneric(root) {
  if (!db().orders.length) {
    hideContaining(root, '১৮টি পার্সেল');
    hideContaining(root, '৫টি ড্রপ');
  }
  if (!c3().couriers.some(cu => cu.on))
    leafEls(root).forEach(e => {
      if (e.textContent.trim() === 'সংযুক্ত') e.textContent = 'সংযুক্ত নয়';
    });
  leafEls(root).forEach(e => {
    /* identity placeholders only — never inbox thread names / sheet names */
    if (!['inbox','chat'].includes(route.name) && e.textContent.includes('তানভীর হাসান'))
      e.textContent = e.textContent.replace('তানভীর হাসান', identity().name);
    if (e.textContent.includes('SHOP-4021')) e.textContent = e.textContent.replace('SHOP-4021', identity().shopId || '—');
    if (route.name !== 'sheets' && e.textContent.includes('আরোহী ফ্যাশন'))
      e.textContent = e.textContent.replace('আরোহী ফ্যাশন', identity().shop);
  });
  /* rewrite raw-screen links to real routes; drop embedded duplicate navs */
  $$('a[href^="#/screen/"]', root).forEach(a => {
    const key = a.getAttribute('href').replace('#/screen/', '');
    a.href = '#/' + (SCREEN_LINK_MAP[key] || 'home');
  });
  $$('a[href="#/plus"]', root).forEach(a => {
    let node = a;
    for (let i = 0; i < 3 && node.parentElement; i++) {
      node = node.parentElement;
      if (node.querySelectorAll('a').length >= 4) break;
    }
    if (node && node !== root) node.remove();
  });
  /* password eye toggle on every password field */
  $$('input[type="password"]', root).forEach(inp => {
    if (inp.dataset.eye) return; inp.dataset.eye = '1';
    inp.style.paddingRight = '52px';
    const wrap = inp.parentElement;
    if (getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
    const eye = document.createElement('button');
    eye.type = 'button'; eye.className = 'pw-eye';
    eye.setAttribute('aria-label', t('showPassword'));
    eye.setAttribute('aria-pressed', 'false');
    eye.innerHTML = '<span class="material-symbols-outlined">visibility</span>';
    eye.onclick = e => {
      e.preventDefault();
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      eye.firstChild.textContent = show ? 'visibility_off' : 'visibility';
      eye.setAttribute('aria-pressed', show ? 'true' : 'false');
      eye.setAttribute('aria-label', show ? t('hidePassword') : t('showPassword'));
    };
    wrap.appendChild(eye);
  });
  /* leftover Stitch sample tel: links must never dial a sample number */
  $$('a[href^="tel:"]', root).forEach(a => {
    const num = a.getAttribute('href').slice(4).replace(/[^0-9]/g, '');
    const known = db().orders.some(o => o.phone.replace(/[^0-9]/g, '') === num) ||
      c3().threads.some(th => th.phone.replace(/[^0-9]/g, '') === num) ||
      c3().incomplete.some(x => x.phone.replace(/[^0-9]/g, '') === num);
    if (known) return;
    const card = a.closest('a,article,div');
    const ord = scopedOrders().find(o => card && card.textContent.includes(o.customer));
    if (ord && role() !== 'viewer') a.href = 'tel:' + ord.phone.replace(/[^0-9+]/g, '');
    else { a.removeAttribute('href'); a.dataset.noPermission = '1'; }
  });
  /* viewer: mask phones everywhere */
  if (role() === 'viewer') {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (/01[3-9][0-9]{2}-?[0-9]{6}/.test(n.nodeValue)) n.nodeValue = maskPhone(n.nodeValue);
    }
  }
}


/* ---------- plans, locks, identity ---------- */
const PLANS = {
  Free:     { rank:0, monthly:0,    six:0,    yearly:0 },
  Basic:    { rank:1, monthly:299,  six:1499, yearly:2499 },
  Premium:  { rank:2, monthly:699,  six:3499, yearly:5999 },
  Business: { rank:3, monthly:1499, six:7499, yearly:12999 }
};
const FEATURE_PLAN = {
  customers:'Basic', reports:'Basic', coupons:'Basic', courier:'Basic',
  'courier-add':'Basic', shipments:'Basic', incomplete:'Basic',
  'notif-control':'Basic',
  automation:'Premium', 'automation-log':'Premium', inbox:'Premium',
  chat:'Premium', staff:'Premium', 'staff-detail':'Premium',
  visitors:'Premium', sheets:'Premium',
  'ai-chat':'Business', 'mcp-add':'Business', 'site-health':'Business'
};
const planRank = p => (PLANS[p] || PLANS.Free).rank;
const curPlan = () => db().shop.plan || 'Free';
function lockedFor(name) {
  const need = FEATURE_PLAN[name];
  if (!need || role() === 'admin') return null;
  return planRank(curPlan()) < planRank(need) ? need : null;
}
const L = (bn, en) => S.lang === 'en' ? en : bn;
const num = n => S.lang === 'en' ? String(numOf(n)) : bnDigits(numOf(n));
const c3 = () => db().c3;
function identity() {
  const d = db();
  return {
    name: (S.session && S.session.name) || d.shop.owner,
    shop: d.shop.name, shopId: d.shop.id || '',
    phone: (c3().profile && c3().profile.phone) || '',
    email: (c3().profile && c3().profile.email) || '',
    address: (c3().profile && c3().profile.address) || ''
  };
}
function leafEls(root) {
  return $$('*', root).filter(e => e.children.length === 0 &&
    !e.classList.contains('material-symbols-outlined'));
}
function setLeafContaining(root, frag, val) {
  const el = leafEls(root).find(e => e.textContent.includes(frag));
  if (el) el.textContent = val;
  return el;
}
function hideContaining(root, frag) {
  leafEls(root).forEach(e => {
    if (!e.textContent.includes(frag)) return;
    let box = e;
    while (box.parentElement && box.parentElement !== root &&
           box.parentElement.tagName !== 'MAIN' &&
           box.parentElement.textContent.trim().length < 140)
      box = box.parentElement;
    if (box !== root && box.tagName !== 'MAIN') box.style.display = 'none';
  });
}
function ensureMain(root) {
  if ($('main', root) || $('aside', root)) return;
  const wrap = root.firstElementChild;
  if (!wrap) return;
  const main = document.createElement('main');
  main.className = 'flex flex-col gap-gutter-lg';
  [...wrap.children].forEach(ch => {
    if (ch.tagName !== 'HEADER') main.appendChild(ch);
  });
  wrap.appendChild(main);
}
const emptyHtml = msg => '<div class="fd-empty">' + esc(msg) + '</div>';
const demoNoteHtml = () => S.mode === 'demo'
  ? '<p class="fd-demo-eyebrow">' + esc(t('demoSimulated')) + '</p>' : '';

/* lock screen: keep header + nav, replace sample body entirely */
function renderLock(root, needPlan) {
  const main = $('main', root);
  const title = $('header h1', root);
  const feat = title ? title.textContent.trim() : '';
  const card = '<section class="fd-lock-card">' +
    '<div class="fd-lock-ico"><span class="material-symbols-outlined">lock</span></div>' +
    '<h2 class="font-headline text-headline-md" style="margin-bottom:8px">' +
    esc(t('lockedTitle')) + '</h2>' +
    '<p class="font-body text-body-lg" style="opacity:.75;margin-bottom:20px">' +
    esc(t('lockedSub').replace('{plan}', needPlan)) + '</p>' +
    (isOwner()
      ? '<button class="fd-btn-main" data-go-plans="1">' + esc(t('upgradeNow')) +
        ' — ' + esc(needPlan) + ' ' + esc(money(PLANS[needPlan].monthly)) +
        esc(L('/মাস', '/month')) + '</button>'
      : '<p class="font-body text-body-md" style="opacity:.7">' +
        esc(t('staffOwnerOnly')) + '</p>') +
    demoNoteHtml() + '</section>';
  if (main) main.innerHTML = card;
  else {
    const wrap = root.firstElementChild;
    if (wrap) { [...wrap.children].forEach(ch => { if (ch.tagName !== 'HEADER') ch.remove(); });
      wrap.insertAdjacentHTML('beforeend', '<main class="flex flex-col gap-gutter-lg">' + card + '</main>'); }
  }
  $$('input, textarea', root).forEach(inp => {
    let box = inp;
    while (box.parentElement && box.parentElement !== root &&
           box.parentElement.tagName !== 'MAIN' &&
           box.parentElement.textContent.trim().length < 200) box = box.parentElement;
    if (box !== root) box.style.display = 'none';
  });
  leafEls(root).forEach(e => {
    if (/প্রশ্ন:.*২০০|questions:.*200/i.test(e.textContent)) e.style.display = 'none';
  });
  leafEls(root).forEach(e => {
    if (/^২$|^21%$|^২১%$/.test(e.textContent.trim()) && !e.closest('header'))
      e.style.display = 'none';
  });
  leafEls(root).forEach(e => {
    if (/সফল মেসেজ|ব্যর্থ হয়েছে|successful Message|^42$/.test(e.textContent.trim()) &&
        !e.closest('main')) {
      let box = e;
      while (box.parentElement && box.parentElement.tagName !== 'MAIN' &&
             box.parentElement.textContent.trim().length < 120) box = box.parentElement;
      box.style.display = 'none';
    }
  });
  root.dataset.lockedPlan = needPlan;
  root.dataset.lockedFeature = feat;
}

/* ---------- header chrome: fixed demo slot + bell/profile ---------- */
const HDR_MAIN = ['home','orders','products','settings'];
function headerChrome(root) {
  /* legal/help are PREAUTH routes but still get the fixed demo slot when
     signed in (badge in demo mode, empty slot in clean/live mode) */
  if (!S.session || (PREAUTH.includes(route.name) &&
      route.name !== 'legal' && route.name !== 'help')) return;
  const header = $('header', root);
  if (!header) return;
  header.classList.add('fd-header');
  let bell = $$('a', header).find(a => a.getAttribute('href') === '#/notifications');
  let profile = $$('a', header).find(a =>
    ['#/settings','#/menu','#/profile-edit'].includes(a.getAttribute('href')) &&
    a.querySelector('img'));
  const actions = document.createElement('div');
  actions.className = 'fd-hdr-actions';
  const slot = document.createElement('span');
  slot.className = 'fd-demo-slot';
  slot.dataset.demoSlot = '1';
  if (S.mode === 'demo')
    slot.innerHTML = '<span class="fd-demo-badge">' + esc(L('ডেমো', 'DEMO')) + '</span>';
  actions.appendChild(slot);
  const wantBellProfile = HDR_MAIN.includes(route.name) && role() !== 'admin';
  const wantSearch = role() !== 'admin';
  if (wantSearch) {
    const searchBtn = document.createElement('button');
    searchBtn.type = 'button'; searchBtn.className = 'fd-hdr-bell fd-hdr-search';
    searchBtn.dataset.globalSearch = '1';
    searchBtn.setAttribute('aria-label', L('খুঁজুন', 'Search'));
    searchBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:22px">search</span>';
    actions.appendChild(searchBtn);
  }
  if (bell || wantBellProfile) {
    if (!bell) {
      bell = document.createElement('a');
      bell.href = '#/notifications';
      bell.innerHTML = '<span class="material-symbols-outlined" style="font-size:22px">notifications</span>';
    }
    bell.classList.add('fd-hdr-bell');
    bell.dataset.hdrBell = '1';
    bell.setAttribute('aria-label', t('notifications'));
    let badge = bell.querySelector('span.absolute, span[class*="absolute"], .fd-hdr-count');
    if (!badge) {
      badge = document.createElement('span');
      bell.appendChild(badge);
    }
    badge.className = 'fd-hdr-count';
    const n = unread();
    badge.textContent = num(n);
    badge.style.display = n ? '' : 'none';
    actions.appendChild(bell);
  }
  if (wantBellProfile && route.name !== 'menu') {
    if (!profile) {
      profile = document.createElement('a');
      profile.href = '#/menu';
      profile.textContent = (identity().name || '?').trim().charAt(0);
    }
    profile.classList.add('fd-hdr-profile');
    profile.dataset.hdrProfile = '1';
    profile.setAttribute('aria-label', t('profile'));
    const img = profile.querySelector('img');
    if (img) img.alt = identity().name;
    actions.appendChild(profile);
  }
  header.appendChild(actions);
}

/* ---------- home: free plan + staff variants ---------- */
function hydrateFreeHome(root) {
  const d = db(), orders = scopedOrders();
  $$('header a', root).forEach(a => {
    if (a.textContent.trim() === 'Free') a.style.display = 'none';
  });
  replaceText(root, 'আরোহী ফ্যাশন', d.shop.name);
  setLeafContaining(root, '১২টি', num(orders.length) + L('টি', ''));
  setLeafContaining(root, '৪২ / ৬০', num(ordersThisMonth()) + ' / ' + num(60));
  setLeafContaining(root, '১১ / ১৫', num(d.products.length) + ' / ' + num(15));
  const bars = $$('div[style*="width"]', root);
  if (bars[0]) bars[0].style.width = Math.min(100, orders.length / 60 * 100) + '%';
  if (bars[1]) bars[1].style.width = Math.min(100, d.products.length / 15 * 100) + '%';
  /* order rows: rebuild from real orders, drop sample + locked rows */
  const main = $('main', root);
  if (!main) return;
  const sections = $$(':scope > section', main);
  const listSec = sections[1];
  if (listSec) {
    const head = [...listSec.children].slice(0, 2);
    listSec.innerHTML = '';
    head.forEach(h => listSec.appendChild(h));
    if (!orders.length)
      listSec.insertAdjacentHTML('beforeend', emptyHtml(t('noOrders')));
    orders.slice(0, 5).forEach(o => {
      listSec.insertAdjacentHTML('beforeend',
        '<a href="#/order-detail/' + encodeURIComponent(o.id) +
        '" class="flex items-center justify-between" style="padding:6px 0">' +
        '<span class="flex flex-col"><span class="font-title text-title-md">' +
        esc(o.customer) + '</span><span class="font-mono text-mono-sm" style="opacity:.6">#' +
        esc(o.id) + ' • ' + esc(money(orderTotal(o).total)) + '</span></span>' +
        '<span class="fd-chip lock">' + esc(statusLabel(o.status)) +
        esc(L(' (ম্যানুয়াল)', ' (manual)')) + '</span></a>');
    });
  }
  /* locked-feature rows: correct unlocking plans */
  const lockSec = sections[sections.length - 1];
  if (lockSec && lockSec !== listSec) {
    const rows = [
      ['lock', L('আনলিমিটেড অর্ডার, কাস্টমার, রিপোর্ট ও কুপন', 'Unlimited orders, customers, reports & coupons'), 'Basic'],
      ['lock', L('অটোমেশন, ইনবক্স, স্টাফ ও Sheets সিঙ্ক', 'Automation, inbox, staff & Sheets sync'), 'Premium'],
      ['lock', L('AI চ্যাট, MCP ও সাইট হেলথ', 'AI chat, MCP & site health'), 'Business']
    ];
    const titleEl = lockSec.querySelector('h2');
    lockSec.innerHTML = '';
    if (titleEl) lockSec.appendChild(titleEl);
    rows.forEach(r => lockSec.insertAdjacentHTML('beforeend',
      '<a href="#/plans" class="flex items-center justify-between" style="padding:8px 0">' +
      '<span class="flex items-center" style="gap:10px"><span class="material-symbols-outlined">' +
      r[0] + '</span><span class="font-body text-body-md">' + esc(r[1]) + '</span></span>' +
      '<span class="fd-chip">' + esc(r[2]) + '</span></a>'));
  }
  hideContaining(root, '৬০টির পরের অর্ডার লক');
}
function hydrateStaffHome(root) {
  const orders = scopedOrders();
  replaceText(root, 'আরোহী ফ্যাশন', db().shop.name);
  leafEls(root).forEach(e => {
    const tx = e.textContent.trim();
    if (['রাকিবুল ইসলাম','নাফিসা করিম','তৌহিদুল আলম','রাকিব হাসান'].includes(tx))
      e.textContent = identity().name;
  });
  /* replace any sample order cards with scoped real orders */
  const cards = $$('a[href^="#/order-detail"]', root);
  if (cards.length && cards[0].parentElement) {
    const wrap = cards[0].parentElement, proto = cards[0].cloneNode(true);
    cards.forEach(c => c.remove());
    if (!orders.length) wrap.insertAdjacentHTML('beforeend', emptyHtml(t('noOrders')));
    orders.slice(0, 4).forEach(o => {
      const c = proto.cloneNode(true);
      c.href = '#/order-detail/' + encodeURIComponent(o.id);
      const spans = $$('span', c).filter(e => e.children.length === 0 &&
        !e.classList.contains('material-symbols-outlined'));
      if (spans[0]) spans[0].textContent = o.customer;
      if (spans[1]) spans[1].textContent = maskPhone(o.phone) + ' • ' + ago(orderMins(o));
      if (spans[2]) spans[2].textContent = money(orderTotal(o).total);
      if (spans[3]) spans[3].textContent = statusLabel(o.status);
      wrap.appendChild(c);
    });
  }
  /* counts: pending / total leaves that are bare sample numbers */
  const pending = orders.filter(o => o.status === 'pending').length;
  leafEls(root).forEach(e => {
    const tx = e.textContent.trim();
    if (/^(36|১২|12|8|৮|২৪|24)$/.test(tx)) e.textContent = num(pending);
  });
}

/* ---------- menu (profile) + feature list ---------- */
const MENU_GROUPS = [
  [['বিক্রি','Sales'], [
    ['customers','group','customers'], ['reports','monitoring','reports'],
    ['coupons','local_offer','coupons'],
    ['incomplete','shopping_cart_checkout','incomplete'] ]],
  [['ডেলিভারি','Delivery'], [
    ['courier','local_shipping','courier'], ['shipments','package_2','shipments'],
    ['delivery-settings','delivery_dining','deliverySettings'] ]],
  [['বাড়ান','Grow'], [
    ['inbox','forum','inbox'], ['automation','smart_toy','automation'],
    ['automation-log','history','autoLog'], ['visitors','visibility','visitors'],
    ['sheets','table_chart','sheets'], ['site-health','health_and_safety','siteHealth'],
    ['ai-chat','auto_awesome','aiChat'], ['mcp-add','extension','mcpAdd'] ]],
  [['দোকান','Shop'], [
    ['staff','badge','staff'], ['plans','payments','plansTitle'],
    ['subscription','receipt_long','subscriptionTitle'],
    ['notif-control','notifications_active','notifControl'],
    ['settings','settings','settings'], ['help','info','helpFaq'] ]]
];
function hydrateMenu(root) {
  const idn = identity();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (n.nodeValue.includes('আরোহী ফ্যাশন'))
      n.nodeValue = n.nodeValue.replace('আরোহী ফ্যাশন', idn.shop);
    if (n.nodeValue.includes('SHOP-4021'))
      n.nodeValue = n.nodeValue.replace('SHOP-4021', idn.shopId || '—');
  }
  replaceText(root, 'তানভীর হাসান', idn.name);
  leafEls(root).forEach(e => {
    if (e.textContent.includes('আরোহী ফ্যাশন'))
      e.textContent = e.textContent.replace('আরোহী ফ্যাশন', idn.shop);
    if (e.textContent.includes('SHOP-4021'))
      e.textContent = e.textContent.replace('SHOP-4021', idn.shopId || '—');
    let tx = e.textContent;
    if (tx.includes('Premium প্ল্যান'))
      e.textContent = curPlan() + L(' প্ল্যান • সক্রিয়', ' plan • Active');
    if (tx.trim() === '01711-009988') e.textContent = idn.phone || '—';
    if (tx.includes('ধানমন্ডি, ঢাকা')) e.textContent = idn.address || '—';
    if (/৩০ দিন বাকি|30 দিন/.test(tx))
      e.textContent = curPlan() === 'Free' ? t('freePlanNote')
        : t('renewIn').replace('{n}', num(c3().subscription.renewInDays || 0));
  });
  const main = $('main', root) || root.firstElementChild;
  if (!main || $('#fd-menu-list', root)) return;
  const list = document.createElement('section');
  list.id = 'fd-menu-list';
  list.className = 'flex flex-col gap-gutter-sm';
  list.style.marginTop = '18px';
  const h1 = $('header h1', root);
  if (h1) h1.textContent = t('menu');
  MENU_GROUPS.forEach(([[bnTitle, enTitle], items]) => {
    const visible = items.filter(([r]) => routeAllowed(r));
    if (!visible.length) return;
    list.insertAdjacentHTML('beforeend',
      '<h2 class="fd-menu-group">' + esc(L(bnTitle, enTitle)) + '</h2>');
    visible.forEach(([routeName, icon, key]) => {
      const need = lockedFor(routeName);
      list.insertAdjacentHTML('beforeend',
        '<a class="fd-menu-item" href="#/' + routeName + '" data-menu-item="' + routeName + '">' +
        '<span class="fd-menu-ico"><span class="material-symbols-outlined">' + icon + '</span></span>' +
        '<span class="font-title text-title-md" style="flex:1">' + esc(t(key)) + '</span>' +
        (need ? '<span class="fd-chip lock"><span class="material-symbols-outlined" style="font-size:13px;vertical-align:-2px">lock</span> ' +
          esc(need) + '</span>' : '') +
        '<span class="material-symbols-outlined" style="opacity:.45">chevron_right</span></a>');
    });
  });
  if (S.mode === 'demo') list.insertAdjacentHTML('beforeend', demoNoteHtml());
  main.appendChild(list);
}
function hydrateSettingsFull(root) {
  hydrateSettings(root);
  const idn = identity();
  leafEls(root).forEach(e => {
    let tx = e.textContent;
    if (tx.includes('SHOP-4021')) e.textContent = tx.replace('SHOP-4021', idn.shopId || '—');
    if (tx.includes('৯৯.৯৮%') || tx.includes('99.98'))
      e.textContent = planRank(curPlan()) >= 3 && c3().health.score
        ? L('অনলাইন • হেলথ স্কোর ', 'Online • Health score ') + num(c3().health.score)
        : L('Business প্ল্যানে সাইট হেলথ', 'Site health on Business plan');
    if (tx.trim() === 'Premium' && e.closest('a[href="#/inbox"]'))
      e.textContent = 'Premium';
  });
  /* plan hub link goes to plans, labelled with current plan */
  $$('a', root).forEach(a => {
    if ((a.getAttribute('href') || '').includes('basic_hub')) a.href = '#/plans';
  });
}
function hydrateProfileEdit(root) {
  const idn = identity();
  const inputs = $$('input', root);
  const textInputs = inputs.filter(i => ['text','tel','email'].includes(i.type));
  if (textInputs[0]) textInputs[0].value = idn.name;
  if (textInputs[1]) textInputs[1].value = idn.shop;
  if (textInputs[2]) textInputs[2].value = idn.phone;
  if (textInputs[3]) textInputs[3].value = idn.email;
  textInputs.forEach(i => { i.dataset.profileField = '1'; });
  const saveBtn = $$('button', root).find(b => b.textContent.includes('সংরক্ষণ'));
  if (saveBtn) saveBtn.dataset.profileSave = '1';
  leafEls(root).forEach(e => {
    if (e.textContent.trim() === 'ত') e.textContent = (idn.name || '?').charAt(0);
  });
  const main = $('main', root) || root.firstElementChild;
  if (main && !$('#fd-pw-change', root)) {
    const box = document.createElement('section');
    box.id = 'fd-pw-change';
    box.className = 'fd-card flex flex-col gap-gutter-md';
    box.style.marginTop = '18px';
    box.innerHTML = '<h2 class="font-title text-title-lg">' + esc(t('changePassword')) + '</h2>' +
      '<input type="password" id="fd-pw-cur" class="fd-input" placeholder="' + esc(t('currentPassword')) + '">' +
      '<input type="password" id="fd-pw-new" class="fd-input" placeholder="' + esc(t('newPassword')) + '">' +
      '<input type="password" id="fd-pw-confirm" class="fd-input" placeholder="' + esc(t('confirmPassword')) + '">' +
      '<button class="fd-btn-main" data-password-change="1">' + esc(t('changePassword')) + '</button>' +
      demoNoteHtml();
    main.appendChild(box);
  }
}

/* ---------- chunk3 screens: real-state hydration ---------- */
function hydrateCustomers(root) {
  const list = c3().customers.filter(cu =>
    !ui.customerQuery || cu.name.toLowerCase().includes(ui.customerQuery.toLowerCase()) ||
    cu.phone.includes(ui.customerQuery));
  setLeafContaining(root, '১৮৪', t('customersSub').replace('{n}', num(c3().customers.length)));
  leafEls(root).forEach(e => {
    if (e.textContent.includes('১,২৮৪') || e.textContent.includes('1,284'))
      e.textContent = num(db().shop.websiteUsers).toLocaleString
        ? db().shop.websiteUsers.toLocaleString('en-IN') + L(' জন রেজিস্টার্ড • আজ নতুন ', ' registered • New today ') + num(db().shop.newUsersToday)
        : e.textContent;
  });
  const main = $('main', root);
  if (!main) return;
  /* keep search + website-users card if present, rebuild customer cards */
  const cards = $$('article, a', main).filter(e =>
    /01712-445566|01819-778899|01911-332211|01675-990011/.test(e.textContent));
  const wrap = cards.length ? cards[0].parentElement : main;
  cards.forEach(c => c.remove());
  if (!$('#fd-customer-search', root)) {
    const box = document.createElement('div');
    box.innerHTML = '<input id="fd-customer-search" type="search" class="fd-input" value="' +
      esc(ui.customerQuery) + '" placeholder="' + esc(t('searchCustomers')) + '">';
    main.insertBefore(box, main.firstChild);
    const inp = $('#fd-customer-search', box);
    inp.addEventListener('input', () => {
      ui.customerQuery = inp.value;
      const pos = inp.selectionStart; render(false);
      const again = $('#fd-customer-search');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    });
  }
  const holder = document.createElement('div');
  holder.className = 'flex flex-col gap-gutter-sm';
  if (!list.length) holder.innerHTML = emptyHtml(ui.customerQuery ? t('noResults') : t('noCustomersSub')) + (ui.customerQuery ? searchResetHtml('customers') : '');
  list.forEach(cu => {
    holder.insertAdjacentHTML('beforeend',
      '<button class="fd-menu-item" data-customer-id="' + esc(cu.id) + '" style="text-align:left;width:100%">' +
      '<span class="fd-menu-ico"><span class="material-symbols-outlined">person</span></span>' +
      '<span style="flex:1"><span class="font-title text-title-md">' + esc(cu.name) + '</span>' +
      (cu.orders >= 5 ? ' <span class="fd-chip">' + esc(t('vip')) + '</span>' : '') +
      '<br><span class="font-body text-body-md" style="opacity:.65">' + esc(maskPhone(cu.phone)) +
      ' • ' + esc(cu.district) + ' • ' + num(cu.orders) + esc(L('টি অর্ডার', ' orders')) + '</span></span>' +
      '<span class="font-title text-title-md">' + esc(money(cu.spent)) + '</span></button>');
  });
  wrap.appendChild(holder);
  if (S.mode === 'demo') main.insertAdjacentHTML('beforeend', demoNoteHtml());
}
function showCustomerDetail(root, cu) {
  const old = $('#fd-customer-detail', root); if (old) old.remove();
  const orders = db().orders.filter(o => o.phone === cu.phone || o.customer === cu.name);
  const box = document.createElement('section');
  box.id = 'fd-customer-detail';
  box.className = 'fd-card flex flex-col gap-gutter-sm';
  box.innerHTML = '<h2 class="font-title text-title-lg">' + esc(cu.name) + '</h2>' +
    '<p class="font-body text-body-md" style="opacity:.7">' + esc(maskPhone(cu.phone)) +
    ' • ' + esc(cu.district) + '</p>' +
    '<p class="font-body text-body-md">' + esc(t('totalSpent')) + ': <b>' + esc(money(cu.spent)) +
    '</b> • ' + esc(t('orderCount')) + ': <b>' + num(cu.orders) + '</b></p>' +
    (cu.note ? '<p class="font-body text-body-md">' + esc(t('customerNote')) + ': ' + esc(cu.note) + '</p>' : '') +
    '<h3 class="font-title text-title-md">' + esc(t('orderHistory')) + '</h3>' +
    (orders.length ? orders.map(o =>
      '<a href="#/order-detail/' + encodeURIComponent(o.id) + '" class="flex items-center justify-between">' +
      '<span>#' + esc(o.id) + ' • ' + esc(statusLabel(o.status)) + '</span><b>' +
      esc(money(orderTotal(o).total)) + '</b></a>').join('')
      : emptyHtml(t('noOrders')));
  const main = $('main', root);
  if (main) { main.appendChild(box); box.scrollIntoView({ behavior:'smooth' }); }
}
function hydrateReports(root) {
  replaceText(root, 'আরোহী ফ্যাশন', db().shop.name);
  syncTodaySales();
  const monthly = ui.reportRange === 'monthly';
  const series = monthly ? c3().sales30 : c3().sales7;
  const total = series.reduce((a, b) => a + numOf(b), 0);
  const tabs = $$('header button', root);
  tabs.forEach((b, i) => {
    b.dataset.reportRange = i === 0 ? 'weekly' : 'monthly';
    const on = (i === 0) === !monthly;
    b.className = b.className.replace(/bg-light-primary text-light-on-primary|text-light-on-surface-variant/g, '').trim() +
      (on ? ' bg-light-primary text-light-on-primary' : ' text-light-on-surface-variant');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  setLeafContaining(root, 'মোট বিক্রি',
    monthly ? L('এই মাসের মোট বিক্রি', 'Total sales this month')
            : L('এই সপ্তাহের মোট বিক্রি', 'Total sales this week'));
  setLeafContaining(root, '2,46,800', money(total));
  const growth = leafEls(root).find(e => e.textContent.includes('গত সপ্তাহের') ||
    e.textContent.includes('গত মাসের'));
  if (growth) {
    const half = Math.floor(series.length / 2);
    const prev = series.slice(0, half).reduce((a, b) => a + numOf(b), 0);
    const cur = series.slice(half).reduce((a, b) => a + numOf(b), 0);
    const pct = prev ? Math.round((cur - prev) / prev * 100) : 0;
    growth.textContent = total
      ? L('আগের অর্ধেকের চেয়ে ', 'vs first half ') +
        (pct >= 0 ? '+' : '') + num(pct) + '%'
      : t('noSalesSub');
  }
  /* bars from real series (weekly 7 / monthly 10 buckets of 3 days).
     Fixed plot area with a real baseline: bar bottoms sit ON the
     baseline, labels live in their own row below it (no floating
     bars, no clipped labels, no baseline gap). Monthly labels are
     day ranges ending today, never a bare "28". */
  const chart = $$('div', root).find(e => e.className.includes('h-40'));
  if (chart) {
    const buckets = monthly
      ? Array.from({ length:10 }, (_, i) =>
          series.slice(i * 3, i * 3 + 3).reduce((a, b) => a + numOf(b), 0))
      : series.slice(-7);
    const dayNames = S.lang === 'en'
      ? ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
      : ['রবি','সোম','মঙ্গল','বুধ','বৃহ','শুক্র','শনি'];
    const labels = monthly
      ? buckets.map((_, i) => {
          /* 30-day window ending today: bucket i covers the 3 days
             ending (9-i)*3 days ago, labelled by real dates */
          const end = new Date(); end.setDate(end.getDate() - (9 - i) * 3);
          const start = new Date(end); start.setDate(start.getDate() - 2);
          const fmt = d => num(d.getDate());
          return fmt(start) + '–' + fmt(end);
        })
      : buckets.map((_, i) => i === buckets.length - 1
          ? L('আজ','Today')
          : dayNames[(new Date().getDay() - (buckets.length - 1 - i) + 70) % 7]);
    const max = Math.max(...buckets, 1);
    chart.className = chart.className.replace(/h-40/g, ''); chart.style.display='block'; chart.style.width='100%';
    chart.innerHTML =
      '<div class="fd-chart-plot">' + buckets.map((v, i) =>
        '<div class="fd-chart-col"><div class="fd-chart-bar' +
        (i === buckets.length - 1 ? ' today' : '') +
        '" style="height:' + (v > 0 ? Math.max(3, Math.round(v / max * 100)) : 0) +
        '%" title="' + esc(labels[i] + ' • ' + money(v)) + '"></div></div>').join('') +
      '</div><div class="fd-chart-labels">' + labels.map(l =>
        '<span>' + esc(l) + '</span>').join('') + '</div>';
  }
  /* top products from real orders */
  const agg = {};
  db().orders.filter(o => COUNTED.includes(o.status))
    .forEach(o => o.items.forEach(it => {
    const pr = prodById(it.pid);
    const key = it.pid || it.name;
    agg[key] = agg[key] || { name:(pr && pr.name) || it.name, qty:0, sum:0 };
    agg[key].qty += numOf(it.qty); agg[key].sum += numOf(it.price) * numOf(it.qty);
  }));
  /* best selling = most units first, revenue breaks ties */
  const top = Object.values(agg)
    .sort((a, b) => b.qty - a.qty || b.sum - a.sum).slice(0, 3)
    .map(v => [v.name, v]);
  const topSec = $$('section', root).find(s2 => s2.textContent.includes('সেরা বিক্রিত') ||
    s2.textContent.includes('Top selling'));
  if (topSec) {
    const h = topSec.querySelector('h2');
    topSec.innerHTML = '';
    if (h) topSec.appendChild(h);
    if (!top.length) topSec.insertAdjacentHTML('beforeend', emptyHtml(t('noSalesSub')));
    top.forEach(([name, v]) => topSec.insertAdjacentHTML('beforeend',
      '<div class="flex items-center justify-between" style="padding:6px 0">' +
      '<span class="flex flex-col"><span class="font-title text-title-md">' + esc(name) + '</span>' +
      '<span class="font-body text-body-md" style="opacity:.65">' + num(v.qty) +
      esc(L('টি বিক্রি', ' sold')) + '</span></span>' +
      '<span class="font-title text-title-md">' + esc(money(v.sum)) + '</span></div>'));
  }
  const counts = { delivered:0, active:0, cancelled:0 };
  db().orders.forEach(o => {
    if (o.status === 'delivered') counts.delivered++;
    else if (o.status === 'cancelled') counts.cancelled++;
    else counts.active++;
  });
  leafEls(root).forEach(e => {
    const tx = e.textContent.trim();
    if (tx === '142') e.textContent = num(counts.delivered);
    if (tx === '24') e.textContent = num(counts.active);
    if (tx === '5' && e.className.includes('headline')) e.textContent = num(counts.cancelled);
  });
  const main = $('main', root);
  if (main && S.mode === 'demo') main.insertAdjacentHTML('beforeend', demoNoteHtml());
}
const RULE_LABEL = { confirmWa:'ruleConfirmWa', shipSms:'ruleShipSms',
  deliveredWa:'ruleDeliveredWa', abandoned:'ruleAbandoned',
  lowStock:'ruleLowStock', reviewReq:'ruleReviewReq' };
function hydrateAutomation(root) {
  const ch = c3().channels || {};
  leafEls(root).forEach(e => {
    const tx = e.textContent;
    if (/WhatsApp|হোয়াটসঅ্যাপ|হোয়াটসঅ্যাপ/.test(tx) && /সংযুক্ত|Connected/.test(tx))
      e.textContent = 'WhatsApp ' + (ch.whatsapp ? L('সংযুক্ত আছে', 'connected') : L('সংযুক্ত নয়', 'not connected'));
    if (/Telegram|টেলিগ্রাম/.test(tx) && /সংযুক্ত|Connected/.test(tx))
      e.textContent = 'Telegram ' + (ch.telegram ? L('সংযুক্ত আছে', 'connected') : L('সংযুক্ত নয়', 'not connected'));
    if (/Messenger|মেসেঞ্জার/.test(tx) && /সংযুক্ত|Connected/.test(tx))
      e.textContent = 'Messenger ' + (ch.messenger ? L('সংযুক্ত আছে', 'connected') : L('সংযুক্ত নয়', 'not connected'));
  });
  const boxes = $$('input[type="checkbox"]', root);
  const chanKeys = ['whatsapp','telegram','messenger'];
  boxes.forEach((box, i) => {
    box.removeAttribute('data-auto-rule');
    if (chanKeys[i]) {
      box.checked = !!(c3().channels || {})[chanKeys[i]];
      box.dataset.channelToggle = chanKeys[i];
    }
  });
  const statusLeaves = leafEls(root).filter(e =>
    /^সংযুক্ত আছে$|^সংযুক্ত নয়$/.test(e.textContent.trim()));
  ['whatsapp','telegram','messenger'].forEach((key, i) => {
    if (statusLeaves[i]) statusLeaves[i].textContent =
      (c3().channels || {})[key] ? 'সংযুক্ত আছে' : 'সংযুক্ত নয়';
  });
  boxes.forEach((box, i) => {
    if (i === 3) { box.checked = !!c3().smsFallback; box.dataset.smsFallback = '1'; }
  });
  leafEls(root).forEach(e => {
    const tx = e.textContent;
    if (/সংযুক্ত আছে|সংযুক্ত নয়/.test(tx) && tx.length < 40) {
      const key = /WhatsApp|হোয়াটস/.test(tx) ? 'whatsapp'
        : /Telegram|টেলিগ্রাম/.test(tx) ? 'telegram'
        : /Messenger|মেসেঞ্জার/.test(tx) ? 'messenger' : null;
      if (key) e.textContent = tx.replace(/সংযুক্ত আছে|সংযুক্ত নয়/,
        (c3().channels || {})[key] ? 'সংযুক্ত আছে' : 'সংযুক্ত নয়');
    }
  });
  const main = $('main', root);
  if (main && !$('#fd-auto-rules', root)) {
    const sec = document.createElement('section');
    sec.id = 'fd-auto-rules';
    sec.className = 'fd-card flex flex-col gap-gutter-md';
    sec.innerHTML = '' +
      c3().autoRules.map(r =>
        '<label class="flex items-center justify-between" style="gap:12px">' +
        '<span class="font-body text-body-md">' + esc(t(RULE_LABEL[r.key] || r.key)) +
        ' <span class="fd-chip lock">' + esc(channelLabel(r.channel)) + '</span></span>' +
        '<input type="checkbox" data-auto-rule="' + esc(r.id) + '"' + (r.on ? ' checked' : '') +
        ' style="width:22px;height:22px;accent-color:#FFD500"></label>').join('') +
      '<a href="#/automation-log" class="fd-btn-dark" style="text-align:center">' +
      esc(t('autoLog')) + '</a>' + demoNoteHtml();
    main.appendChild(sec);
  }
}
function hydrateAutomationLog(root) {
  leafEls(root).forEach(e => {
    if (e.textContent.trim() === '42') e.textContent = num(c3().autoLog.filter(x => x.status === 'sent').length);
    if (e.textContent.trim() === '1') e.textContent = num(c3().autoLog.filter(x => x.status !== 'sent').length);
  });
  const lg = c3().autoLog;
  leafEls(root).forEach(e => {
    if (/সফল মেসেজ|successful/i.test(e.textContent) && e.textContent.length < 60)
      e.textContent = L('আজ সফল মেসেজ', 'Successful today');
    if (/ব্যর্থ হয়েছে|Failed/i.test(e.textContent) && e.textContent.length < 40)
      e.textContent = L('ব্যর্থ হয়েছে', 'Failed');
  });
  const main = $('main', root);
  if (!main) return;
  const log = c3().autoLog;
  main.innerHTML = log.length ? log.map(en =>
    '<div class="fd-card flex items-center justify-between" style="margin-bottom:10px">' +
    '<span class="flex flex-col"><span class="font-title text-title-md">' +
    esc(t(RULE_LABEL[en.ruleKey] || en.ruleKey)) + '</span>' +
    '<span class="font-body text-body-md" style="opacity:.65">' + esc(maskPhone(en.target)) +
    ' • ' + esc(ago(en.minsAgo)) + '</span></span>' +
    '<span class="fd-chip' + (en.status === 'sent' ? '' : ' lock') + '">' +
    esc(en.status === 'sent' ? t('sent') : t('failed')) + '</span></div>').join('')
    : emptyHtml(t('noAutoLogSub'));
  if (S.mode === 'demo') main.insertAdjacentHTML('beforeend', demoNoteHtml());
}
function hydrateCourier(root) {
  $$('input', root).forEach(inp => {
    if (/sf_live_|••••/.test(inp.value)) inp.value = '';
    if (inp.type === 'text' || inp.type === 'password')
      inp.placeholder = inp.type === 'password' ? 'Secret Key' : 'API Key';
  });
  const anyOn = c3().couriers.some(cu => cu.on);
  leafEls(root).forEach(e => {
    if (e.textContent.trim() === 'সংযুক্ত' && e.closest('header'))
      e.textContent = anyOn ? L('সংযুক্ত', 'Connected') : L('সংযুক্ত নয়', 'Not connected');
    if (/২টি যুক্ত|Paperfly|eCourier/.test(e.textContent)) {
      const box = e.closest('div');
      if (box) box.style.display = 'none';
    }
  });
  $$('button', root).forEach(b => {
    if (['এডিট','মুছুন','Edit','Delete'].includes(b.textContent.trim())) {
      let box = b;
      while (box.parentElement && box.parentElement.tagName !== 'MAIN' &&
             box.parentElement.textContent.trim().length < 80) box = box.parentElement;
      if (box !== root) box.style.display = 'none';
    }
  });
  if (!anyOn) leafEls(root).forEach(e => {
    if (/অটো পার্সেল বুকিং চালু/.test(e.textContent)) e.style.display = 'none';
  });
  hideContaining(root, 'Paperfly');
  hideContaining(root, 'eCourier');
  leafEls(root).forEach(el => {
    const tx = el.textContent.trim();
    if (['Steadfast','Pathao','RedX'].includes(tx)) {
      const card0 = el.closest('button, label, div');
      if (card0) {
        if (ui.courierSelMode !== S.mode + (S.session ? S.session.type : '')) {
          ui.courierSelMode = S.mode + (S.session ? S.session.type : '');
          const on = c3().couriers.find(cu => cu.on);
          ui.courierSel = on ? on.name : 'Steadfast';
        }
        card0.classList.remove('bg-brand-yellow','bg-light-surface','bg-light-primary');
        const sel0 = ui.courierSel === tx;
        card0.style.setProperty('background', sel0 ? '#FFD500' : 'transparent', 'important');
        card0.style.setProperty('color', sel0 ? '#0A0A0A' : (S.theme==='dark'?'#FAFAFA':'#0A0A0A'), 'important');
        $$('*', card0).forEach(ch => ch.style.setProperty('color',
          sel0 ? '#0A0A0A' : (S.theme==='dark'?'#FAFAFA':'#0A0A0A'), 'important'));
      }
      el = el.closest('button, label, div') || el;
      el.style.cursor = 'pointer';
      el.addEventListener('click', () => {
        ui.courierSel = tx;
        const cu = c3().couriers.find(x => x.name === tx);
        if (cu && !cu.on) { cu.on = true; save(); }
        leafEls(root).forEach(e => {
          if (/API$/.test(e.textContent.trim()) && e.textContent.length < 30)
            e.textContent = tx + ' API';
        });
        leafEls(root).forEach(e2 => {
          if (['Steadfast','Pathao','RedX'].includes(e2.textContent.trim())) {
            const card = e2.closest('button, label, div');
            if (card) {
              card.classList.remove('bg-light-surface','bg-light-primary');
              const sel1 = e2.textContent.trim() === tx;
              card.style.setProperty('background', sel1 ? '#FFD500' : 'transparent', 'important');
              card.style.setProperty('color', sel1 ? '#0A0A0A' : (S.theme==='dark'?'#FAFAFA':'#0A0A0A'), 'important');
              $$('*', card).forEach(ch => ch.style.setProperty('color',
                sel1 ? '#0A0A0A' : (S.theme==='dark'?'#FAFAFA':'#0A0A0A'), 'important'));
            }
          }
        });
        toast(tx + L(' নির্বাচিত', ' selected'));
      });
    }
  });
  $$('input[type="checkbox"]', root).forEach(box => {
    const near = box.closest('div')?.textContent || '';
    if (/অটো|auto/i.test(near) && near.length < 200) {
      box.checked = c3().autoTracking !== false;
      box.dataset.autoTracking = '1';
    }
  });
  leafEls(root).forEach(e => {
    if (e.textContent.trim() === '+ যোগ করুন' || e.textContent.trim() === 'যোগ করুন') {
      const box = e.closest('button, a, div');
      if (box) box.style.display = 'none';
    }
  });
  leafEls(root).forEach(e => {
    if (e.textContent.includes('আরেকটি কাস্টম কুরিয়ার')) {
      const box = e.closest('button, a, div');
      if (box) box.style.display = 'none';
    }
    if (e.textContent.includes('অন্যান্য কুরিয়ার')) {
      const box = e.closest('div');
      if (box) { box.style.cursor = 'pointer';
        box.addEventListener('click', () => go('courier-add')); }
    }
  });
  if (!leafEls(root).some(e => /API$/.test(e.textContent.trim()) && e.textContent.length < 30)) {
    const inp = $('input', root);
    if (inp) {
      const h = document.createElement('h2');
      h.className = 'font-title text-title-lg';
      h.textContent = (ui.courierSel || 'Steadfast') + ' API';
      const mn = $('main', root) || inp.parentElement; mn.insertBefore(h, mn.firstChild);
    }
  }
  $$('section', root).forEach(sec => {
    const visibleText = [...sec.querySelectorAll('*')].some(el =>
      el.children.length === 0 && el.textContent.trim() &&
      el.offsetParent !== null && getComputedStyle(el).display !== 'none');
    if (!visibleText && sec.children.length) sec.style.display = 'none';
  });
  leafEls(root).forEach(e => {
    if (/^(Steadfast|Pathao|RedX) API$/.test(e.textContent.trim()))
      e.textContent = (ui.courierSel || 'Steadfast') + ' API';
  });
  if (!anyOn) $$('.bg-success', root).forEach(e => { e.style.display = 'none'; });
  const saveBtn = $$('button', root).find(b => b.textContent.includes('সেভ ও টেস্ট'));
  if (saveBtn) { saveBtn.dataset.courierSave = '1'; saveBtn.type = 'button'; }
}
function hydrateShipments(root) {
  reconcileShipments();
  const list = c3().shipments;
  const onWay = list.filter(sh => numOf(sh.stage) < 3).length;
  const deliveredN = list.filter(sh => numOf(sh.stage) >= 3).length;
  const subText = num(onWay) + L('টি পার্সেল পথে আছে', ' parcels on the way') +
    (deliveredN ? ' • ' + num(deliveredN) + L('টি ডেলিভার্ড', ' delivered') : '');
  const subEl = leafEls(root).find(e =>
    /পার্সেল|parcels? on the way|18 parcels/i.test(e.textContent) &&
    e.textContent.trim().length < 80 && !e.closest('main'));
  if (subEl) subEl.textContent = subText;
  else setLeafContaining(root, '১৮টি পার্সেল', subText);
  const main = $('main', root);
  if (!main) return;
  main.innerHTML = list.length ? list.map(sh =>
    '<a href="#/order-detail/' + encodeURIComponent(sh.orderId) + '" class="fd-card flex flex-col gap-gutter-sm" style="margin-bottom:10px">' +
    '<span class="flex items-center justify-between"><b>#' + esc(sh.orderId) + ' • ' + esc(sh.customer) + '</b>' +
    '<span class="fd-chip">' + esc([t('stagePickup'), t('stageTransit'), t('stageOut'), t('stageDone')][sh.stage] || '') + '</span></span>' +
    '<span class="font-body text-body-md" style="opacity:.65">' + esc(sh.courier) + ' • ' +
    esc(t('trackingNo')) + ': ' + esc(sh.tracking) + ' • ' + esc(sh.district) + '</span>' +
    '<span class="font-body text-body-md">COD: <b>' + esc(money(sh.cod)) + '</b></span></a>').join('')
    : emptyHtml(t('noShipmentsSub'));
  if (S.mode === 'demo') main.insertAdjacentHTML('beforeend', demoNoteHtml());
}
function hydrateInbox(root) {
  if (S.mode !== 'demo') leafEls(root).forEach(e => {
    if (/^২$|^১$/.test(e.textContent.trim())) e.style.display = 'none';
  });
  const threads = c3().threads.filter(th =>
    (ui.inboxFilter === 'all' || th.channel === ui.inboxFilter) &&
    (!ui.inboxQuery || th.name.toLowerCase().includes(ui.inboxQuery.toLowerCase()) ||
     th.messages.some(m => m.text.toLowerCase().includes(ui.inboxQuery.toLowerCase()))));
  const chips = $$('button', root).filter(b =>
    ['সব','WhatsApp','Messenger','ওয়েবসাইট'].includes(b.textContent.trim()));
  chips.forEach(b => {
    const map = { 'সব':'all', 'WhatsApp':'WhatsApp', 'Messenger':'Messenger', 'ওয়েবসাইট':'Website' };
    b.dataset.inboxFilter = map[b.textContent.trim()];
  });
  const search = $('input[type="search"]', root);
  if (search && !search.dataset.bound) {
    search.dataset.bound = '1'; search.value = ui.inboxQuery;
    search.addEventListener('input', () => {
      ui.inboxQuery = search.value;
      const pos = search.selectionStart; render(false);
      const again = $('input[type="search"]');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    });
  }
  const main = $('main', root);
  if (!main) return;
  main.innerHTML = threads.length ? threads.map(th => {
    const last = th.messages[th.messages.length - 1];
    return '<a href="#/chat/' + encodeURIComponent(th.id) + '" class="fd-menu-item" data-thread-id="' +
      esc(th.id) + '" style="margin-bottom:10px">' +
      '<span class="fd-menu-ico"><span class="material-symbols-outlined">chat</span></span>' +
      '<span style="flex:1;min-width:0"><span class="font-title text-title-md">' + esc(th.name) + '</span>' +
      ' <span class="fd-chip lock">' + esc(channelLabel(th.channel)) + '</span><br>' +
      '<span class="font-body text-body-md" style="opacity:.65">' + esc(last ? last.text : '') + '</span></span>' +
      '<span class="flex flex-col" style="align-items:flex-end;gap:4px">' +
      '<span class="font-body text-body-md" style="opacity:.6">' + esc(ago(th.minsAgo)) + '</span>' +
      (th.unread ? '<span class="fd-chip">' + num(th.unread) + '</span>' : '') + '</span></a>';
  }).join('') : emptyHtml(t('noThreadsSub'));
  if (S.mode === 'demo') main.insertAdjacentHTML('beforeend', demoNoteHtml());
}
function currentThread() {
  if (route.param) return c3().threads.find(th => th.id === route.param) || null;
  return c3().threads[0] || null;
}
function hydrateChat(root) {
  const th = currentThread();
  const main = $('main', root);
  if (!th) {
    if (main) main.innerHTML = emptyHtml(t('noThreadsSub'));
    return;
  }
  root.dataset.threadId = th.id;
  leafEls(root).forEach(e => {
    const tx = e.textContent.trim();
    if (tx === 'সাবিনা ইয়াসমিন' && e.closest('header')) e.textContent = th.name;
    if (tx === 'WhatsApp' && e.closest('header')) e.textContent = th.channel;
    if (tx === '01712-345678') e.textContent = maskPhone(th.phone);
    if (/মোট অর্ডার ৪টি/.test(tx)) {
      const cu = c3().customers.find(c2 => c2.phone === th.phone);
      e.textContent = L('মোট অর্ডার ', 'Total orders ') + num(cu ? cu.orders : 0) + L('টি', '');
    }
    if (/মোট খরচ/.test(tx)) {
      const cu = c3().customers.find(c2 => c2.phone === th.phone);
      e.textContent = L('মোট খরচ ', 'Total spent ') + money(cu ? cu.spent : 0);
    }
    if (tx === '#FL-2048') {
      const o = db().orders.find(o2 => o2.phone === th.phone);
      e.textContent = o ? '#' + o.id : '';
    }
    if (/রিপ্লাই উইন্ডো/.test(tx)) e.textContent = '';
  });
  $$('a[href^="tel:"]', root).forEach(a => {
    if (role() === 'viewer') { a.removeAttribute('href'); a.dataset.noPermission = '1'; }
    else a.href = 'tel:' + th.phone.replace(/[^0-9+]/g, '');
  });
  const sel = $('select', root);
  if (sel) {
    const biz = planRank(curPlan()) >= 3;
    sel.innerHTML = '<option value="">' + esc(L('স্টাফকে অ্যাসাইন করুন', 'Assign to staff')) +
      (biz ? '' : ' (Business)') + '</option>' +
      db().staff.map(st => '<option value="' + esc(st.id) + '"' +
        (th.assignedTo === st.id ? ' selected' : '') + '>' + esc(st.name) + '</option>').join('');
    sel.disabled = !biz;
    sel.dataset.chatAssign = '1';
  }
  if (main) {
    main.innerHTML = '<div id="fd-chat-msgs" class="flex flex-col gap-gutter-sm">' +
      th.messages.map(m =>
        '<div style="display:flex;justify-content:' + (m.from === 'me' ? 'flex-end' : 'flex-start') + '">' +
        '<div style="max-width:80%;padding:10px 14px;border-radius:18px;' +
        (m.from === 'me' ? 'background:#0A0A0A;color:#fff' : 'background:#fff;color:#0A0A0A;box-shadow:0 2px 10px rgba(0,0,0,.06)') +
        '"><p class="font-body text-body-md">' + esc(m.text) + '</p>' +
        '<p style="font-size:11px;opacity:.6;text-align:right">' + esc(ago(m.minsAgo)) + '</p></div></div>').join('') +
      '</div>' + demoNoteHtml();
  }
  const input = $$('input[type="text"]', root).pop();
  if (input) { input.id = 'fd-chat-input'; input.placeholder = t('typeMessage'); }
  const sendBtn = $$('button', root).find(b => b.textContent.includes('send'));
  if (sendBtn) sendBtn.dataset.chatSend = '1';
  $$('button', root).forEach(b => {
    const tx = b.textContent.trim();
    if (['দাম কত?','ডেলিভারি চার্জ','অর্ডার কনফার্ম'].includes(tx)) b.dataset.chatQuick = tx;
  });
}
function hydrateCoupons(root) {
  hideContaining(root, 'নতুন কুপন চালু হয়েছে');
  const inputs = $$('input', root);
  const codeInp = inputs.find(i => i.type === 'text');
  const discInp = inputs.find(i => i.type === 'number');
  const dateInp = inputs.find(i => i.type === 'date');
  if (codeInp) { codeInp.id = 'fd-coupon-code'; codeInp.value = ''; }
  if (discInp) { discInp.id = 'fd-coupon-value'; discInp.value = ''; }
  if (dateInp) { dateInp.id = 'fd-coupon-expiry'; dateInp.value = ''; }
  const createBtn = $$('button', root).find(b => b.textContent.includes('কুপন তৈরি'));
  if (createBtn) createBtn.dataset.couponCreate = '1';
  const main = $('main', root);
  if (!main) return;
  const old = $('#fd-coupon-list', root); if (old) old.remove();
  /* remove static sample coupon cards */
  $$('*', main).forEach(e => {
    if (e.children.length === 0 && /^(EID20|WINTER10)$/.test(e.textContent.trim())) {
      let node = e;
      while (node.parentElement && node.parentElement !== main &&
             node.parentElement.textContent.trim().length < 90)
        node = node.parentElement;
      if (node !== main && node.parentElement === main) node.remove();
      else if (node !== e) node.remove();
    }
  });
  const sec = document.createElement('section');
  sec.id = 'fd-coupon-list';
  sec.className = 'flex flex-col gap-gutter-sm';
  sec.innerHTML = '<h2 class="font-title text-title-lg">' + esc(t('couponsTitle')) + '</h2>' +
    (c3().coupons.length ? c3().coupons.map(cp =>
      '<div class="fd-card flex items-center justify-between">' +
      '<span class="flex flex-col"><b class="font-title text-title-md">' + esc(cp.code) + '</b>' +
      '<span class="font-body text-body-md" style="opacity:.65">' +
      esc(cp.type === 'percent' ? num(cp.value) + L('% ছাড়', '% off')
        : cp.type === 'flat' ? money(cp.value) + L(' ছাড়', ' off') : t('freeDelivery')) +
      ' • ' + esc(t('minOrder')) + ' ' + esc(money(cp.minOrder)) + ' • ' +
      esc(t('usedTimes').replace('{a}', num(cp.used)).replace('{b}', num(cp.limit))) + '</span></span>' +
      '<span class="flex items-center" style="gap:8px">' +
      '<span class="fd-chip' + (cp.active ? '' : ' lock') + '">' +
      esc(numOf(cp.expiryDays) < 0 ? L('মেয়াদ শেষ','Expired')
        : cp.active ? L('চালু', 'Active') : L('বন্ধ', 'Off')) + '</span>' +
      '<button data-coupon-toggle="' + esc(cp.id) + '" aria-label="toggle">' +
      '<span class="material-symbols-outlined">' + (cp.active ? 'toggle_on' : 'toggle_off') + '</span></button>' +
      '<button data-coupon-delete="' + esc(cp.id) + '" aria-label="delete">' +
      '<span class="material-symbols-outlined">delete</span></button></span></div>').join('')
      : emptyHtml(t('noCouponsSub'))) + demoNoteHtml();
  main.appendChild(sec);
}
function hydrateIncomplete(root) {
  const list = c3().incomplete;
  const total = list.reduce((s, x) => s + numOf(x.amount), 0);
  setLeafContaining(root, '৫টি ড্রপ', num(list.length) + L('টি ড্রপ', ' drops'));
  setLeafContaining(root, '11,450', money(total));
  const main = $('main', root);
  if (!main) return;
  main.innerHTML = list.length ? list.map(x =>
    '<div class="fd-card flex flex-col gap-gutter-sm" style="margin-bottom:10px">' +
    '<span class="flex items-center justify-between"><b>' + esc(x.name) + '</b><b>' + esc(money(x.amount)) + '</b></span>' +
    '<span class="font-body text-body-md" style="opacity:.65">' + esc(maskPhone(x.phone)) + ' • ' +
    esc(x.product) + ' • ' + esc(ago(x.minsAgo)) + ' • ' +
    esc(t(x.step === 'payment' ? 'stepPayment' : x.step === 'address' ? 'stepAddress' : 'stepCheckout')) + '</span>' +
    '<span class="flex" style="gap:8px">' +
    (role() === 'viewer'
      ? '<button class="fd-btn-dark" data-no-permission="1">' + esc(t('call')) + '</button>'
      : '<a class="fd-btn-dark" href="tel:' + esc(x.phone.replace(/[^0-9+]/g, '')) + '">' + esc(t('call')) + '</a>') +
    '<button class="fd-btn-dark" data-incomplete-convert="' + esc(x.id) + '">' + esc(t('convertOrder')) + '</button>' +
    '<button class="fd-btn-dark" data-incomplete-dismiss="' + esc(x.id) + '">' + esc(t('dismiss')) + '</button>' +
    '</span></div>').join('')
    : emptyHtml(t('noIncompleteSub'));
  if (S.mode === 'demo') main.insertAdjacentHTML('beforeend', demoNoteHtml());
}
function hydrateDelivery(root) {
  hideContaining(root, 'ডেলিভারি চার্জ আপডেট হয়েছে');
  const nums = $$('input[type="number"]', root);
  const dv = c3().delivery;
  if (nums[0]) { nums[0].value = dv.inside; nums[0].id = 'fd-del-inside'; }
  if (nums[1]) { nums[1].value = dv.outside; nums[1].id = 'fd-del-outside'; }
  if (nums[2]) { nums[2].value = dv.freeAbove || ''; nums[2].id = 'fd-del-free'; }
  const box = $('input[type="checkbox"]', root);
  if (box) { box.checked = !!dv.freeAbove; box.id = 'fd-del-free-on'; }
  const saveBtn = $$('button', root).find(b => b.textContent.includes('সেভ'));
  if (saveBtn) saveBtn.dataset.deliverySave = '1';
}
const ROLE_LABEL = { manager:'roleManager', handler:'roleHandler', viewer:'roleViewer' };
const channelLabel = ch => ({ WhatsApp:'WhatsApp', Messenger:'Messenger',
  Website:L('ওয়েবসাইট','Website'), SMS:'SMS', App:L('অ্যাপ','App'),
  Telegram:'Telegram', Email:L('ইমেইল','Email') })[ch] || String(ch || '');
const methodLabel = mth => ({ bKash:'bKash', Nagad:'Nagad', Bank:L('ব্যাংক','Bank'),
  bkash:'bKash', nagad:'Nagad', rocket:'Rocket', bank:L('ব্যাংক','Bank'),
  cash:L('ক্যাশ','Cash'), cod:L('ক্যাশ অন ডেলিভারি','Cash on delivery') })[mth]
  || String(mth || '');
function hydrateStaff(root) {
  leafEls(root).forEach(e => {
    if (e.textContent.trim() === 'Business') e.textContent = 'Premium';
  });
  const search = $('input[type="search"]', root);
  if (search && !search.dataset.bound) {
    search.dataset.bound = '1'; search.value = ui.staffQuery;
    search.addEventListener('input', () => {
      ui.staffQuery = search.value;
      const pos = search.selectionStart; render(false);
      const again = $('input[type="search"]');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    });
  }
  const addLink = $$('a', root).find(a => (a.getAttribute('href') || '').includes('staff_accounts'));
  if (addLink) { addLink.removeAttribute('href'); addLink.dataset.staffAddToggle = '1'; }
  const main = $('main', root);
  if (!main) return;
  const list = db().staff.filter(st =>
    !ui.staffQuery || st.name.toLowerCase().includes(ui.staffQuery.toLowerCase()) ||
    st.role.includes(ui.staffQuery.toLowerCase()));
  main.innerHTML =
    '<div id="fd-staff-add" hidden class="fd-card flex flex-col gap-gutter-sm" style="margin-bottom:12px">' +
    '<input id="fd-staff-name" class="fd-input" placeholder="' + esc(t('staffName')) + '">' +
    '<input id="fd-staff-phone" class="fd-input" placeholder="' + esc(t('phone')) + '">' +
    '<select id="fd-staff-role" class="fd-input">' +
    '<option value="handler">' + esc(t('roleHandler')) + '</option>' +
    '<option value="manager">' + esc(t('roleManager')) + '</option>' +
    '<option value="viewer">' + esc(t('roleViewer')) + '</option></select>' +
    '<button class="fd-btn-main" data-staff-add="1">' + esc(t('addStaff')) + '</button></div>' +
    (list.length ? list.map(st =>
      '<a href="#/staff-detail/' + encodeURIComponent(st.id) + '" class="fd-menu-item" style="margin-bottom:10px">' +
      '<span class="fd-menu-ico"><span class="material-symbols-outlined">person</span></span>' +
      '<span style="flex:1"><span class="font-title text-title-md">' + esc(st.name) + '</span><br>' +
      '<span class="font-body text-body-md" style="opacity:.65">' + esc(maskPhone(st.phone)) + ' • ' + esc(st.id) + '</span></span>' +
      '<span class="fd-chip">' + esc(t(ROLE_LABEL[st.role] || st.role)) + '</span>' +
      '<span class="material-symbols-outlined" style="opacity:.45">chevron_right</span></a>').join('')
      : emptyHtml(t('noStaffSub'))) +
    '<p class="font-body text-body-md" style="opacity:.65">' +
    esc(curPlan() === 'Business'
      ? L('Business প্ল্যানে আনলিমিটেড স্টাফ','Unlimited staff on Business')
      : L('Premium প্ল্যানে সর্বোচ্চ ৫ জন স্টাফ', 'Up to 5 staff on Premium')) +
    ' • ' + num(db().staff.length) +
    (curPlan() === 'Business' ? '' : '/5') + '</p>' + demoNoteHtml();
}
function hydrateStaffDetail(root) {
  const st = db().staff.find(x => x.id === route.param);
  const main = $('main', root);
  if (!st) { if (main) main.innerHTML = emptyHtml(L('এই স্টাফ পাওয়া যায়নি','Staff not found')) +
      '<a href="#/staff" class="fd-btn-main" style="display:block;text-align:center;margin-top:12px">' +
      esc(t('staff')) + '</a>'; return; }
  root.dataset.staffId = st.id;
  leafEls(root).forEach(e => {
    if (e.textContent.trim() === 'Business') e.textContent = 'Premium';
  });
  const inputs = $$('input', root).filter(i => ['text','tel','email'].includes(i.type));
  if (inputs[0]) { inputs[0].value = st.name; inputs[0].id = 'fd-st-name'; }
  if (inputs[1]) { inputs[1].value = st.phone; inputs[1].id = 'fd-st-phone'; }
  if (inputs[2]) { inputs[2].value = st.email || ''; inputs[2].id = 'fd-st-email'; }
  $$('button', root).forEach(b => {
    const tx = b.textContent.trim();
    const map = { 'ম্যানেজার':'manager', 'অর্ডার হ্যান্ডলার':'handler', 'ভিউয়ার':'viewer' };
    if (map[tx]) {
      b.dataset.staffRole = map[tx];
      const on = st.role === map[tx];
      b.style.background = on ? '#FFD500' : '';
      b.style.color = on ? '#000' : '';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  });
  const perms = st.perms || { orders:true, products:st.role !== 'viewer',
    phone:st.role !== 'viewer', billing:false };
  st.perms = perms;
  const boxes = $$('input[type="checkbox"]', root);
  ['orders','products','phone','billing'].forEach((k, i) => {
    if (boxes[i]) { boxes[i].checked = !!perms[k]; boxes[i].dataset.staffPerm = k; }
  });
  boxes.slice(4).forEach(b => { b.disabled = true; });
  if (main && !$('#fd-staff-actions', root)) {
    const sec = document.createElement('section');
    sec.id = 'fd-staff-actions';
    sec.className = 'flex flex-col gap-gutter-sm';
    sec.style.marginTop = '16px';
    sec.innerHTML =
      '<button class="fd-btn-main" data-staff-save="1">' + esc(t('save')) + '</button>' +
      '<button class="fd-btn-dark" data-staff-reset="1">' + esc(t('resetStaffPassword')) + '</button>' +
      '<button class="fd-btn-dark" data-staff-remove="1" style="background:#DC2626;color:#fff">' +
      esc(t('removeStaff')) + '</button>' + demoNoteHtml();
    main.appendChild(sec);
  }
}
function hydrateNotifControl(root) {
  const prefs = c3().notifPrefs;
  const keys = ['newOrder','message','lowStock','automationFail','dailyReport','marketing'];
  const boxes = $$('input[type="checkbox"]', root);
  boxes.forEach((box, i) => {
    if (keys[i]) { box.checked = !!prefs[keys[i]]; box.dataset.notifPref = keys[i]; }
  });
  const saveBtn = $$('button', root).find(b => b.textContent.includes('সেটিংস সংরক্ষণ'));
  if (saveBtn) saveBtn.dataset.notifSave = '1';
}

function hydratePlans(root) {
  hideContaining(root, 'ট্রায়াল অফার');
  $$('a[href*="trial_upgrade_offer"]', root).forEach(a => {
    a.style.display = 'none';
  });
  const cycleBtns = $$('button', root).filter(b =>
    ['মাসিক','৬ মাস','বার্ষিক'].includes(b.textContent.trim()));
  const cycles = ['monthly','six','yearly'];
  cycleBtns.forEach((b, i) => {
    b.dataset.planCycle = cycles[i];
    const on = ui.planCycle === cycles[i];
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.style.background = on ? '#0A0A0A' : 'transparent';
    b.style.setProperty('color', on ? '#FFD500' : (S.theme==='dark'?'#FAFAFA':'#0A0A0A'), 'important');
  });
  const suffix = ui.planCycle === 'monthly' ? L('/মাস', '/month')
    : ui.planCycle === 'six' ? L('/৬ মাস', '/6 months') : L('/বছর', '/year');
  /* price leaves + feature lists per plan card */
  const planNames = ['Free','Basic','Premium','Business'];
  const featKeys = { Free:'freeFeatures', Basic:'basicFeatures',
    Premium:'premiumFeatures', Business:'businessFeatures' };
  const cards = planNames.map(pn => {
    const nameLeaf = leafEls(root).find(l => l.textContent.trim() === pn);
    if (!nameLeaf) return null;
    let node = nameLeaf;
    for (let i = 0; i < 8 && node.parentElement; i++) {
      node = node.parentElement;
      const namesInside = planNames.filter(p2 =>
        leafEls(node).some(l => l.textContent.trim() === p2));
      if (namesInside.length > 1) return node.firstElementChild ? cardsFallback(node, pn) : null;
      if (node.querySelector('a,button') &&
          leafEls(node).some(l => /^৳[0-9,০-৯]+$/.test(l.textContent.trim())))
        return node;
    }
    return null;
  }).filter(Boolean);
  function cardsFallback(node, pn) {
    return [...node.children].find(ch =>
      leafEls(ch).some(l => l.textContent.trim() === pn)) || null;
  }
  planNames.forEach(pn => {
    leafEls(root).forEach(e => {
      const tx = e.textContent.trim();
      if (pn === 'Free' && tx === '৳0') e.textContent = '৳0';
    });
  });
  /* replace each price amount in document order: 0, 299, 699, 1499 */
  const priceEls = leafEls(root).filter(e => /^৳[0-9,০-৯]+$/.test(e.textContent.trim()));
  planNames.forEach((pn, i) => {
    if (priceEls[i]) priceEls[i].textContent = money(PLANS[pn][ui.planCycle]);
  });
  leafEls(root).forEach(e => {
    if (/^\/মাস$/.test(e.textContent.trim())) e.textContent = suffix;
  });
  /* feature lists: rebuild check/cancel rows inside each card */
  const seen = new Set();
  cards.forEach(card => {
    const pn = planNames.find(p2 =>
      leafEls(card).some(l => l.textContent.trim() === p2));
    if (!pn || seen.has(card)) return;
    const rows = $$('li, div', card).filter(e =>
      e.querySelector('.material-symbols-outlined') &&
      /check_circle|cancel/.test(e.textContent) && e.children.length <= 3);
    const inner = rows.filter(r => !rows.some(o => o !== r && o.contains(r)));
    if (!inner.length) return;
    seen.add(card);
    const feats = t(featKeys[pn]).split('|');
    inner.forEach((row, i) => {
      if (feats[i]) {
        row.style.display = '';
        const txt = leafEls(row).find(l => !/check_circle|cancel/.test(l.textContent));
        if (txt) txt.textContent = feats[i];
        const ico = row.querySelector('.material-symbols-outlined');
        if (ico) ico.textContent = 'check_circle';
      } else row.style.display = 'none';
    });
  });
  /* plan buttons: Free / Basic(current?) / Premium / Business all wired */
  $$('a, button', root).forEach(b => {
    const tx = b.textContent.trim();
    const m = tx.match(/^(Free|Basic|Premium|Business)\b/);
    if (m && (tx.includes('নিন') || tx.includes('হোম') || tx.includes('Choose') || tx.includes('দেখুন'))) {
      b.removeAttribute('href');
      b.dataset.planChoose = m[1];
      if (m[1] === curPlan()) {
        b.textContent = t('currentPlanBtn') + ' — ' + m[1] + ' (' + t('renewPlan') + ')';
      }
    }
    if (tx === 'বর্তমান প্ল্যান' || tx === 'Current plan') {
      const card = b.closest('article,section') || b.closest('div');
      const pn = card && planNames.find(p2 =>
        leafEls(card).some(l => l.textContent.trim() === p2));
      if (pn && pn !== curPlan()) b.style.display = 'none';
    }
  });
  /* Basic card may have no button in Stitch: add one */
  leafEls(root).forEach(e => {
    if ((e.textContent.trim() === 'বর্তমান প্ল্যান' ||
         e.textContent.trim() === 'Current plan') && curPlan() !== 'Basic')
      e.style.display = 'none';
  });
  if (!$$('[data-plan-choose="Basic"]', root).length) {
    const card = cards[1] || (priceEls[1] && priceEls[1].closest('article,section'));
    if (card) {
      const btn = document.createElement('button');
      btn.className = 'fd-btn-main';
      btn.style.marginTop = '14px';
      btn.dataset.planChoose = 'Basic';
      btn.textContent = curPlan() === 'Basic'
        ? t('currentPlanBtn') + ' — Basic (' + t('renewPlan') + ')'
        : 'Basic ' + L('নিন', 'Choose');
      card.appendChild(btn);
    }
  }
  const main = $('main', root);
  if (main && S.mode === 'demo') main.insertAdjacentHTML('beforeend', demoNoteHtml());
}
function hydratePayment(root) {
  const plan = ui.payPlan || route.param || 'Premium';
  const valid = PLANS[plan] && plan !== 'Free' ? plan : 'Premium';
  ui.payPlan = valid;
  const amount = PLANS[valid][ui.planCycle] || PLANS[valid].monthly;
  root.dataset.payPlan = valid;
  root.dataset.payAmount = amount;
  leafEls(root).forEach(e => {
    const tx = e.textContent;
    if (tx.includes('Premium প্ল্যান')) e.textContent = valid + L(' প্ল্যান', ' plan') +
      ' (' + (ui.planCycle === 'monthly' ? L('মাসিক', 'Monthly')
        : ui.planCycle === 'six' ? L('৬ মাস', '6 months') : L('বার্ষিক', 'Yearly')) + ')';
    if (tx.trim() === '৳৬৯৯' || tx.trim() === '৳699') e.textContent = money(amount);
  });
  hideContaining(root, 'জমা হয়েছে');
  hideContaining(root, 'কপি হয়েছে');
  /* method tabs */
  $$('button', root).forEach(b => {
    const tx = b.textContent.trim();
    if (['bKash','Nagad','ব্যাংক','Bank'].includes(tx)) {
      b.dataset.payMethod = tx === 'ব্যাংক' || tx === 'Bank' ? 'Bank' : tx;
      const on = ui.payMethod === b.dataset.payMethod;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.style.background = on ? '#FFD500' : '';
      b.style.color = on ? '#000' : '';
    }
    if (tx === 'কপি' || tx === 'Copy') b.dataset.copyNumber = '1';
    if (tx.includes('পেমেন্ট জমা')) b.dataset.paymentSubmit = '1';
  });
  leafEls(root).forEach(e => {
    if (e.textContent.includes('bKash নম্বর'))
      e.textContent = ui.payMethod + ' ' + L('নম্বর', 'number') + ' 017XX-XXXXXX (Send Money)';
  });
  const trx = $$('input[type="text"]', root)[0];
  if (trx) { trx.id = 'fd-trxid'; trx.value = ''; }
  const file = $('input[type="file"]', root);
  if (file) file.id = 'fd-pay-shot';
  /* placeholder warning + pending state + real history */
  const main = $('main', root);
  if (main && !$('#fd-pay-note', root)) {
    const note = document.createElement('div');
    note.id = 'fd-pay-note';
    note.className = 'fd-card';
    note.style.marginTop = '14px';
    const pending = c3().subscription.pending;
    note.innerHTML = '<p class="font-body text-body-md">' + esc(t('recipientPlaceholderNote')) + '</p>' +
      (pending ? '<p class="font-body text-body-md" style="margin-top:8px"><b>' +
        esc(L('যাচাই চলছে', 'Verification pending')) + ':</b> ' + esc(pending.plan) +
        ' • ' + esc(money(pending.amount)) + ' • TrxID ' + esc(pending.trxId) + '</p>' : '') +
      demoNoteHtml();
    main.appendChild(note);
  }
  /* payment history: rebuild from real payments */
  const hist = leafEls(root).find(e => e.textContent.includes('পেমেন্ট ইতিহাস'));
  if (hist && main && !$('#fd-pay-history', root)) {
    const pays = c3().payments || [];
    const box = document.createElement('section');
    box.id = 'fd-pay-history';
    box.className = 'flex flex-col gap-gutter-sm';
    box.style.marginTop = '14px';
    box.innerHTML = '<h2 class="font-title text-title-lg">' + esc(L('পেমেন্ট ইতিহাস', 'Payment history')) + '</h2>' +
      (pays.length ? pays.map(p =>
        '<div class="fd-card flex items-center justify-between"><span>' + esc(p.plan) +
        ' • ' + esc(methodLabel(p.method)) + ' • TrxID ' + esc(p.trxId) + '</span>' +
        '<span class="flex flex-col" style="align-items:flex-end"><b>' + esc(money(p.amount)) + '</b>' +
        '<span class="fd-chip lock">' + esc(p.status === 'pending'
          ? L('যাচাই চলছে', 'Pending') : L('পরিশোধিত', 'Paid')) + '</span></span></div>').join('')
        : emptyHtml(L('এখনো কোনো পেমেন্ট নেই', 'No payments yet')));
    main.appendChild(box);
  }
  hideContaining(root, 'BGH8K2L90P');
  hideContaining(root, 'ফ্রি ট্রায়াল');
}
function hydrateSubscription(root) {
  const sub = c3().subscription;
  const main = $('main', root);
  if (!main) return;
  const pending = sub.pending;
  main.innerHTML =
    '<section class="fd-card flex flex-col gap-gutter-sm">' +
    '<span class="fd-chip" style="align-self:flex-start">' + esc(curPlan()) + '</span>' +
    '<h2 class="font-headline text-headline-md">' + esc(curPlan()) + ' ' + esc(L('প্ল্যান', 'plan')) + '</h2>' +
    '<p class="font-body text-body-lg" style="opacity:.75">' +
    esc(curPlan() === 'Free' ? t('freePlanNote')
      : t('renewIn').replace('{n}', num(sub.renewInDays || 0))) + '</p>' +
    '<p class="font-body text-body-md">' + esc(L('মাসে অর্ডার', 'Orders this month')) + ': <b>' +
    num(curPlan() === 'Free' ? ordersThisMonth() : db().orders.length) +
    (curPlan() === 'Free' ? ' / ' + num(60) : '') + '</b> • ' +
    esc(L('পণ্য', 'Products')) + ': <b>' + num(db().products.length) +
    (curPlan() === 'Free' ? ' / ' + num(15) : '') + '</b></p>' +
    (pending ? '<p class="font-body text-body-md"><b>' + esc(L('যাচাই চলছে', 'Verification pending')) +
      ':</b> ' + esc(pending.plan) + ' • ' + esc(money(pending.amount)) +
      ' • TrxID ' + esc(pending.trxId) + '</p>' : '') +
    '<button class="fd-btn-main" data-go-plans="1">' +
    esc(curPlan() === 'Free' ? t('upgradeNow') : t('renewPlan')) + '</button>' +
    '<a href="#/help" class="fd-btn-dark" style="text-align:center">' +
    esc(L('সাপোর্টে যোগাযোগ করুন', 'Contact support')) + '</a></section>' +
    '<section class="flex flex-col gap-gutter-sm" style="margin-top:16px">' +
    '<h2 class="font-title text-title-lg">' + esc(t('invoices')) + '</h2>' +
    (sub.invoices.length ? sub.invoices.map(inv =>
      '<div class="fd-card flex items-center justify-between"><span>' + esc(inv.id) +
      ' • ' + esc(inv.plan) + ' • ' + esc(ago(inv.daysAgo * 1440)) + '</span>' +
      '<span class="flex flex-col" style="align-items:flex-end"><b>' + esc(money(inv.amount)) + '</b>' +
      '<span class="fd-chip">' + esc(t('invoicePaid')) + '</span></span></div>').join('')
      : emptyHtml(t('noInvoices'))) + '</section>' + demoNoteHtml();
}
function aiReply(q) {
  const orders = db().orders;
  const sales = orders.filter(o => ['confirmed','shipped','delivered'].includes(o.status))
    .reduce((s, o) => s + orderTotal(o).total, 0);
  const low = db().products.filter(p => p.stock <= 5);
  return L('আপনার আসল ডেটা অনুযায়ী: মোট অর্ডার ', 'From your real data: total orders ') +
    num(orders.length) + L('টি, বিক্রি ', ', sales ') + money(sales) +
    L(', কম স্টক পণ্য ', ', low-stock products ') + num(low.length) + L('টি।', '.') +
    (S.mode === 'demo' ? ' ' + t('demoSimulated') : '');
}
function hydrateAiChat(root) {
  const main = $('main', root);
  if (main) {
    main.innerHTML = '<div id="fd-ai-msgs" class="flex flex-col gap-gutter-sm">' +
      c3().aiChat.map(m =>
        '<div style="display:flex;justify-content:' + (m.from === 'me' ? 'flex-end' : 'flex-start') + '">' +
        '<div style="max-width:85%;padding:10px 14px;border-radius:18px;' +
        (m.from === 'me' ? 'background:#0A0A0A;color:#fff' : 'background:#fff;color:#0A0A0A;box-shadow:0 2px 10px rgba(0,0,0,.06)') +
        '"><p class="font-body text-body-md">' +
        esc(m.textKey ? t(m.textKey) : m.text) + '</p></div></div>').join('') +
      '</div>' + demoNoteHtml();
  }
  leafEls(root).forEach(e => {
    if (/প্রশ্ন: ৪২\/২০০|৪২\/২০০/.test(e.textContent))
      e.textContent = L('এই মাসে প্রশ্ন: ', 'Questions this month: ') +
        num(c3().aiChat.filter(m => m.from === 'me').length);
    if (e.textContent.includes('আসল ড্যাশবোর্ড ডেটা'))
      e.textContent = L('আপনার আসল ড্যাশবোর্ড ডেটা থেকে উত্তর দেয়', 'Answers from your real dashboard data');
  });
  const input = $$('input[type="text"]', root).pop();
  if (input) { input.id = 'fd-ai-input'; input.placeholder = t('aiPlaceholder'); }
  const sendBtn = $$('button', root).find(b => b.textContent.includes('send'));
  if (sendBtn) sendBtn.dataset.aiSend = '1';
  $$('button', root).forEach(b => {
    if (/আজকের বিক্রি কেমন|কোন পণ্য|কোনটা প্রমোট/.test(b.textContent))
      b.dataset.aiQuick = b.textContent.trim();
  });
}
function hydrateMcp(root) {
  const main = $('main', root);
  if (!main) return;
  const drafts = c3().mcpDrafts || [];
  main.innerHTML =
    '<section class="fd-card flex flex-col gap-gutter-sm">' +
    '<h2 class="font-title text-title-lg">' + esc(L('AI কানেকশন টোকেন', 'AI connection token')) + '</h2>' +
    '<p class="font-body text-body-md" style="opacity:.7">' +
    esc(L('ব্যাকএন্ড কানেকশন চালু হলে এখান থেকে টোকেন তৈরি হবে। এখনো কোনো টোকেন তৈরি হয়নি।',
          'Tokens are created here once the backend connection is live. No token exists yet.')) + '</p>' +
    '<button class="fd-btn-dark" data-mcp-token="1">' +
    esc(L('টোকেন তৈরি করুন', 'Create token')) + '</button>' +
    '<p class="font-body text-body-md" style="opacity:.7">' +
    esc(L('অনুমোদন না করা পর্যন্ত ড্রাফট থাকবে', 'Drafts stay unpublished until you approve')) + '</p></section>' +
    '<section class="flex flex-col gap-gutter-sm" style="margin-top:16px">' +
    '<h2 class="font-title text-title-lg">' + esc(L('ড্রাফট পণ্য', 'Draft products')) +
    ' (' + num(drafts.length) + ')</h2>' +
    (drafts.length ? drafts.map(dr =>
      '<div class="fd-card flex items-center justify-between"><span class="flex flex-col">' +
      '<b>' + esc(dr.name) + '</b><span style="opacity:.65">' + esc(money(dr.price)) +
      ' • ' + esc(L('স্টক', 'Stock')) + ' ' + num(dr.stock) + '</span></span>' +
      '<span class="flex" style="gap:8px">' +
      '<button class="fd-btn-dark" data-mcp-approve="' + esc(dr.id) + '">' + esc(L('অনুমোদন করুন', 'Approve')) + '</button>' +
      '<button class="fd-btn-dark" data-mcp-reject="' + esc(dr.id) + '">' + esc(L('বাতিল', 'Reject')) + '</button>' +
      '</span></div>').join('')
      : emptyHtml(L('কোনো ড্রাফট পণ্য নেই', 'No draft products'))) + '</section>' + demoNoteHtml();
}
function hydrateSheets(root) {
  const sh = c3().sheets;
  hideContaining(root, 'ডেটা সিঙ্ক সম্পন্ন');
  leafEls(root).forEach(e => {
    const tx = e.textContent;
    if (tx.includes('Arohi_Orders_2026'))
      e.textContent = sh.sheetName || L('কোনো শিট সংযুক্ত নেই', 'No sheet connected');
    if (tx.includes('arohi.fashion@gmail.com'))
      e.textContent = sh.connected ? (identity().email || '') : '';
    if (tx.trim() === 'সংযুক্ত')
      e.textContent = sh.connected ? L('সংযুক্ত', 'Connected') : L('সংযুক্ত নয়', 'Not connected');
    if (tx.includes('সর্বশেষ সিঙ্ক'))
      e.textContent = sh.lastSyncMins === null || sh.lastSyncMins === undefined
        ? L('এখনো সিঙ্ক হয়নি', 'Never synced')
        : L('সর্বশেষ সিঙ্ক: ', 'Last sync: ') + ago(sh.lastSyncMins);
    if (tx.includes('অটো-সিঙ্ক চালু'))
      e.textContent = sh.connected ? L('অটো-সিঙ্ক চালু', 'Auto-sync on')
                                    : L('অটো-সিঙ্ক বন্ধ', 'Auto-sync off');
  });
  const boxes = $$('input[type="checkbox"]', root);
  boxes.forEach((b, i) => {
    b.checked = sh.connected &&
      (Array.isArray(sh.opts) ? !!sh.opts[i] : i < 3);
    b.dataset.sheetsOpt = String(i);
  });
  $$('a, button', root).forEach(b => {
    if (b.textContent.includes('শিট খুলুন')) { b.removeAttribute('href'); b.dataset.sheetsOpen = '1'; }
    if (b.textContent.includes('এখনই সিঙ্ক')) b.dataset.sheetsSync = '1';
  });
  const main = $('main', root);
  if (main && !$('#fd-sheets-log', root)) {
    const sec = document.createElement('section');
    sec.id = 'fd-sheets-log';
    sec.className = 'fd-card flex flex-col gap-gutter-sm';
    sec.innerHTML = '<h2 class="font-title text-title-lg">' + esc(t('syncLog')) + '</h2>' +
      (sh.log.length ? sh.log.map(en =>
        '<p class="font-body text-body-md">' + esc(en.text) + ' • ' + esc(ago(en.minsAgo)) + '</p>').join('')
        : emptyHtml(L('কোনো সিঙ্ক লগ নেই', 'No sync log yet'))) +
      (!sh.connected ? '<button class="fd-btn-main" data-sheets-connect="1">' +
        esc(t('connectSheets')) + '</button>' : '') + demoNoteHtml();
    main.appendChild(sec);
  }
}
function hydrateVisitors(root) {
  const v = c3().visitors;
  const main = $('main', root);
  if (!main) return;
  const rangeCount = { hour:Math.round(v.today/10), day:v.today,
    week:v.week, month:Math.round(v.week*4.3) }[ui.visitorRange || 'day'];
  const rangeLabel = { hour:L('শেষ ঘণ্টা','Last hour'), day:L('আজ','Today'),
    week:L('শেষ ৭ দিন','Last 7 days'), month:L('শেষ ৩০ দিন','Last 30 days') }[ui.visitorRange || 'day'];
  $$('button', root).forEach(b => {
    const map = { 'ঘণ্টা':'hour', 'দিন':'day', 'সপ্তাহ':'week', 'মাস':'month' };
    if (map[b.textContent.trim()]) {
      b.dataset.visitorRange = map[b.textContent.trim()];
      const on = (ui.visitorRange || 'day') === map[b.textContent.trim()];
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.style.background = on ? '#FFD500' : 'transparent';
      b.style.color = on ? '#000' : '';
    }
  });
  main.innerHTML =
    '<div style="display:flex;gap:8px;justify-content:center;margin-bottom:12px">' +
    [['hour',L('ঘণ্টা','Hour')],['day',L('দিন','Day')],['week',L('সপ্তাহ','Week')],['month',L('মাস','Month')]]
      .map(([k,lab]) => '<button data-visitor-range="' + k + '" aria-pressed="' +
        ((ui.visitorRange || 'day') === k) + '" style="padding:8px 16px;border-radius:9999px;font-weight:700;background:' +
        ((ui.visitorRange || 'day') === k ? '#FFD500' : 'transparent') + ';color:' +
        ((ui.visitorRange || 'day') === k ? '#000' : 'inherit') + '">' + esc(lab) + '</button>').join('') +
    '</div>' +
    '<section class="fd-card flex flex-col gap-gutter-sm" style="text-align:center">' +
    '<span class="font-label text-label-lg" style="opacity:.65">' + esc(rangeLabel) +
    (['hour','month'].includes(ui.visitorRange || 'day')
      ? ' (' + esc(L('আনুমানিক','estimated')) + ')' : '') + '</span>' +
    '<p class="font-display text-display-lg-mobile">' + num(rangeCount) + '</p>' +
    '<p class="font-body text-body-md" style="opacity:.7">' +
    esc(t('visitorsWeek')) + ': <b>' + num(v.week) + '</b> • ' +
    esc(t('conversionRate')) + ': <b>' + esc(String(v.conversion)) + '%</b></p></section>' +
    '<section class="fd-card flex flex-col gap-gutter-md" style="margin-top:14px">' +
    '<h2 class="font-title text-title-lg">' + esc(t('trafficSources')) + '</h2>' +
    (v.today && v.sources.length ? v.sources.map(s2 =>
      '<p class="font-body text-body-md">' +
      esc(t({ facebook:'srcFacebook', google:'srcGoogle', direct:'srcDirect', other:'srcOther' }[s2.key] || s2.key)) +
      ': <b>' + num(s2.pct) + '%</b></p>').join('')
      : emptyHtml(t('noVisitorsSub'))) + demoNoteHtml() + '</section>';
}
function hydrateHealth(root) {
  const h = c3().health;
  const main = $('main', root);
  if (!main) return;
  const labels = { ssl:'checkSsl', speed:'checkSpeed', mobile:'checkMobile',
    checkout:'checkCheckout', images:'checkImages', backup:'checkBackup' };
  main.innerHTML =
    '<section class="fd-card flex flex-col gap-gutter-sm" style="text-align:center">' +
    '<span class="font-label text-label-lg" style="opacity:.65">' + esc(t('healthScore')) + '</span>' +
    '<p class="font-display text-display-lg-mobile">' +
    (h.score ? num(h.score) + '/100' : '—') + '</p>' +
    '<p class="font-body text-body-md" style="opacity:.7">' +
    esc(h.checkedMins === null || h.checkedMins === undefined
      ? t('notChecked') : t('lastChecked') + ': ' + ago(h.checkedMins)) + '</p>' +
    '<button class="fd-btn-main" data-health-run="1">' + esc(t('runCheck')) + '</button></section>' +
    '<section class="fd-card flex flex-col gap-gutter-md" style="margin-top:14px">' +
    h.checks.map(ch =>
      '<p class="flex items-center justify-between"><span>' + esc(t(labels[ch.key] || ch.key)) + '</span>' +
      '<span class="fd-chip' + (ch.ok ? '' : ' lock') + '">' +
      esc(h.score ? (ch.ok ? t('checkOk') : t('checkFix')) : t('notChecked')) + '</span></p>').join('') +
    '</section>' + demoNoteHtml();
}
function hydrateHelp(root) {
  $$('button, a', root).forEach(b => {
    if (b.textContent.includes('expand_more'))
      b.dataset.faqToggle = '1';
    if (b.textContent.includes('সাপোর্টে মেসেজ')) { b.removeAttribute('href'); b.dataset.supportMsg = '1'; }
  });
  const main = $('main', root);
  if (main && S.mode === 'demo') main.insertAdjacentHTML('beforeend', demoNoteHtml());
}
function hydrateLegal(root) {
  const titles = { privacy:L('গোপনীয়তা নীতি', 'Privacy Policy'),
                   terms:L('শর্তাবলী', 'Terms & Conditions'),
                   refund:L('রিফান্ড নীতি', 'Refund Policy') };
  const h1 = $('header h1', root);
  if (h1) h1.textContent = titles[route.param] || titles.privacy;
  root.classList.add('fd-legal');
  const main = $('main', root);
  if (!main) return;
  if (S.lang === 'en') {
    const key = { privacy:'privacyBody', terms:'termsBody', refund:'refundBody' }[route.param] || 'privacyBody';
    main.innerHTML = '<section class="fd-card"><p class="font-body text-body-lg" style="line-height:1.8">' +
      esc(t(key)) + '</p></section>';
  }
  /* Bangla: keep the full Stitch legal content inside the shell */
  if (S.session && !$('#fd-legal-back', root))
    main.insertAdjacentHTML('beforeend',
      '<a id="fd-legal-back" href="#/settings" class="fd-btn-main" ' +
      'style="display:block;text-align:center;margin-top:16px">' +
      esc(L('সেটিংসে ফিরুন', 'Back to Settings')) + '</a>');
}
/* ---------- admin ---------- */
function adminClients() { return c3().admin.clients; }
function hydrateAdmin(root) {
  const clients = adminClients();
  const revenue = clients.filter(cl => cl.active)
    .reduce((s, cl) => s + (PLANS[cl.plan] ? PLANS[cl.plan].monthly : 0), 0);
  leafEls(root).forEach(e => {
    const tx = e.textContent.trim();
    if (tx === '১৪৮' || tx === '148') e.textContent = num(clients.length);
    if (/৳1,24,500|124,500/.test(tx)) e.textContent = money(revenue);
  });
  const main = $('main', root);
  if (main && !$('#fd-admin-summary', root)) {
    const sec = document.createElement('section');
    sec.id = 'fd-admin-summary';
    sec.className = 'fd-card flex flex-col gap-gutter-sm';
    sec.innerHTML = '<h2 class="font-title text-title-lg">' + esc(t('adminDashboard')) + '</h2>' +
      '<p class="font-body text-body-md">' + esc(t('totalClients')) + ': <b>' + num(clients.length) +
      '</b> • ' + esc(t('activeClients')) + ': <b>' + num(clients.filter(c2 => c2.active).length) +
      '</b> • ' + esc(t('monthlyRevenue')) + ': <b>' + esc(money(revenue)) + '</b></p>' +
      (clients.length ? clients.slice(0, 4).map(cl =>
        '<a href="#/admin-client/' + encodeURIComponent(cl.id) + '" class="flex items-center justify-between">' +
        '<span>' + esc(cl.shop) + ' • ' + esc(cl.id) + '</span><span class="fd-chip">' + esc(cl.plan) + '</span></a>').join('')
        : emptyHtml(L('এখনো কোনো ক্লায়েন্ট নেই', 'No clients yet'))) +
      '<span class="flex" style="gap:8px;flex-wrap:wrap">' +
      '<a class="fd-btn-dark" href="#/admin-clients">' + esc(t('clients')) + '</a>' +
      '<a class="fd-btn-dark" href="#/admin-create">' + esc(t('createClient')) + '</a>' +
      '<a class="fd-btn-dark" href="#/admin-settings">' + esc(t('systemSettings')) + '</a>' +
      '<button class="fd-btn-dark" data-logout="1">' + esc(t('logout')) + '</button></span>' +
      demoNoteHtml();
    main.insertBefore(sec, main.firstChild);
  }
  /* scrub static sample client rows outside summary */
  $$('a[href="#/admin-client"]', root).forEach(a => {
    if (!a.closest('#fd-admin-summary')) a.remove();
  });
}
function hydrateAdminClients(root) {
  const list = adminClients().filter(cl =>
    !ui.adminQuery || cl.shop.toLowerCase().includes(ui.adminQuery.toLowerCase()) ||
    cl.id.toLowerCase().includes(ui.adminQuery.toLowerCase()));
  setLeafContaining(root, '১৪৮টি ক্লায়েন্ট',
    L('মোট ', 'Total ') + num(adminClients().length) + L('টি ক্লায়েন্ট অ্যাকাউন্ট', ' client accounts'));
  const search = $('input[type="search"]', root);
  if (search && !search.dataset.bound) {
    search.dataset.bound = '1'; search.value = ui.adminQuery;
    search.addEventListener('input', () => {
      ui.adminQuery = search.value;
      const pos = search.selectionStart; render(false);
      const again = $('input[type="search"]');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    });
  }
  const main = $('main', root);
  if (!main) return;
  const holder = document.createElement('div');
  holder.id = 'fd-admin-client-list';
  holder.className = 'flex flex-col gap-gutter-sm';
  holder.innerHTML = list.length ? list.map(cl =>
    '<a href="#/admin-client/' + encodeURIComponent(cl.id) + '" class="fd-menu-item">' +
    '<span class="fd-menu-ico"><span class="material-symbols-outlined">storefront</span></span>' +
    '<span style="flex:1"><span class="font-title text-title-md">' + esc(cl.shop) + '</span><br>' +
    '<span class="font-body text-body-md" style="opacity:.65">' + esc(cl.owner) + ' • ' + esc(cl.id) +
    ' • ' + num(cl.orders) + esc(L('টি অর্ডার', ' orders')) + '</span></span>' +
    '<span class="fd-chip' + (cl.active ? '' : ' lock') + '">' + esc(cl.plan) + '</span></a>').join('')
    : emptyHtml(L('কোনো ক্লায়েন্ট পাওয়া যায়নি', 'No clients found'));
  $$('a[href="#/admin-client"]', main).forEach(a => {
    let node = a;
    for (let i = 0; i < 3 && node.parentElement && node.parentElement !== main; i++)
      node = node.parentElement;
    if (node !== main) node.remove();
  });
  main.appendChild(holder);
  if (S.mode === 'demo') main.insertAdjacentHTML('beforeend', demoNoteHtml());
}
function hydrateAdminCreate(root) {
  $$('input', root).forEach(inp => {
    if (/SHOP-4099|Fluc#8821|fs_wp_live_/.test(inp.value)) inp.value = '';
  });
  const inputs = $$('input', root);
  const texts = inputs.filter(i => ['text','tel','url'].includes(i.type));
  if (texts[0]) texts[0].id = 'fd-ac-shop';
  if (texts[1]) texts[1].id = 'fd-ac-owner';
  if (texts[2]) texts[2].id = 'fd-ac-phone';
  const sels = $$('select', root);
  if (sels[sels.length - 1]) sels[sels.length - 1].id = 'fd-ac-plan';
  const btn = $$('button', root).find(b => b.type === 'submit' ||
    /তৈরি|Create/.test(b.textContent));
  if (btn) { btn.type = 'button'; btn.dataset.adminCreate = '1'; }
  const main = $('main', root);
  if (main && S.mode === 'demo') main.insertAdjacentHTML('beforeend', demoNoteHtml());
}
function hydrateAdminClient(root) {
  const cl = adminClients().find(x => x.id === route.param);
  const main = $('main', root);
  if (!cl) { if (main) main.innerHTML = emptyHtml(L('এই ক্লায়েন্ট পাওয়া যায়নি','Client not found')) +
      '<a href="#/admin-clients" class="fd-btn-main" style="display:block;text-align:center;margin-top:12px">' +
      esc(t('clients')) + '</a>'; return; }
  root.dataset.clientId = cl.id;
  leafEls(root).forEach(e => {
    let tx = e.textContent;
    if (tx.includes('আরোহী ফ্যাশন (SHOP-4021)')) e.textContent = cl.shop + ' (' + cl.id + ')';
    if (tx.includes('তানভীর হাসান')) e.textContent = tx.replace('তানভীর হাসান', cl.owner);
  });
  const sel = $('select', root);
  if (sel) {
    sel.innerHTML = Object.keys(PLANS).map(pn =>
      '<option value="' + pn + '"' + (cl.plan === pn ? ' selected' : '') + '>' + pn + '</option>').join('');
    sel.dataset.adminPlan = '1';
  }
  $$('button', root).forEach(b => {
    if (b.textContent.includes('পাসওয়ার্ড রিসেট') || b.textContent.includes('পাসওয়ার্ড রিসেট'))
      b.dataset.adminReset = '1';
    if (b.textContent.includes('অ্যাকাউন্ট বন্ধ') || b.textContent.includes('অ্যাকাউন্ট চালু'))
      b.dataset.adminToggleActive = '1';
  });
  const ta = $('textarea', root);
  if (ta) { ta.value = cl.note || ''; ta.id = 'fd-ac-note'; }
  if (main && !$('#fd-ac-extra', root)) {
    const sec = document.createElement('section');
    sec.id = 'fd-ac-extra';
    sec.className = 'fd-card flex flex-col gap-gutter-sm';
    sec.innerHTML = '<p class="font-body text-body-md">' + esc(t('ownerName')) + ': <b>' + esc(cl.owner) +
      '</b> • ' + esc(maskPhone(cl.phone)) + '</p>' +
      '<p class="font-body text-body-md">' + esc(t('ordersTotal')) + ': <b>' + num(cl.orders) +
      '</b> • ' + esc(cl.active ? t('clientActive') : t('clientPaused')) + '</p>' +
      '<button class="fd-btn-main" data-admin-save="1">' + esc(t('save')) + '</button>' + demoNoteHtml();
    main.appendChild(sec);
  }
}
function hydrateAdminSettings(root) {
  const sys = c3().admin.system;
  const feats = c3().admin.features;
  $$('input', root).forEach(inp => {
    if (/1711-009988|1811-223344|support@fluctuatestudio/.test(inp.value)) inp.value = '';
  });
  const ta = $('textarea', root);
  if (ta) { ta.value = sys.announcement || ''; ta.id = 'fd-admin-announce'; }
  const boxes = $$('input[type="checkbox"]', root);
  if (boxes[0]) { boxes[0].checked = !!sys.maintenance; boxes[0].dataset.adminSys = 'maintenance'; }
  if (boxes[1]) { boxes[1].checked = !!sys.signups; boxes[1].dataset.adminSys = 'signups'; }
  const langBtns = $$('button', root).filter(b => ['বাংলা','English'].includes(b.textContent.trim()));
  langBtns.forEach(b => b.dataset.lang = b.textContent.trim() === 'English' ? 'en' : 'bn');
  const saveBtn = $$('button', root).find(b => b.textContent.includes('সেভ'));
  if (saveBtn) saveBtn.dataset.adminSettingsSave = '1';
  const main = $('main', root);
  if (main && !$('#fd-admin-features', root)) {
    const sec = document.createElement('section');
    sec.id = 'fd-admin-features';
    sec.className = 'fd-card flex flex-col gap-gutter-md';
    sec.innerHTML = '<h2 class="font-title text-title-lg">' + esc(t('featureToggles')) + '</h2>' +
      Object.keys(feats).map(k =>
        '<label class="flex items-center justify-between"><span class="font-body text-body-md">' +
        esc(k) + '</span><input type="checkbox" data-admin-feature="' + esc(k) + '"' +
        (feats[k] ? ' checked' : '') + ' style="width:22px;height:22px;accent-color:#FFD500"></label>').join('') +
      '<button class="fd-btn-dark" data-logout="1">' + esc(t('logout')) + '</button>' + demoNoteHtml();
    main.appendChild(sec);
  }
}
/* ---------- product / order forms ---------- */
function formFields(root) {
  return $$('input, select, textarea', root);
}
function hydrateProductForm(root, editing) {
  if (editing && !prodById(route.param)) {
    const main = $('main', root) || root.firstElementChild;
    $$('div', root).forEach(dv => { if (getComputedStyle(dv).position === 'fixed') dv.style.display = 'none'; });
    if (main) main.innerHTML = emptyHtml(t('noProducts')) +
      '<a href="#/products" class="fd-btn-main" style="display:block;text-align:center;margin-top:12px">' +
      esc(t('products')) + '</a>';
    return;
  }
  const pub = $$('a, button', root).find(b => /পাবলিশ|Publish|আপডেট সেভ|Update/.test(b.textContent));
  if (pub) {
    pub.classList.add('fd-publish-btn');
    let bar = pub.parentElement;
    while (bar && bar !== root && getComputedStyle(bar).position !== 'fixed')
      bar = bar.parentElement;
    if (bar && bar !== root) bar.classList.add('fd-publish-bar');
    else if (pub.parentElement) pub.parentElement.classList.add('fd-publish-bar-inline');
  }
  const p = editing ? prodById(route.param) : null;
  const fields = formFields(root);
  const byPh = frag => fields.find(f => (f.placeholder || '').includes(frag));
  const nameInp = byPh('পণ্যের নাম') || fields.find(f => f.type === 'text');
  if (nameInp) { nameInp.id = 'fd-p-name'; nameInp.value = p ? p.name : ''; }
  const priceInps = fields.filter(f => f.type === 'number');
  /* price fields are the first two number inputs in Stitch order */
  if (priceInps[0]) { priceInps[0].id = 'fd-p-price'; priceInps[0].value = p ? p.price : ''; }
  if (priceInps[1]) { priceInps[1].id = 'fd-p-sale'; priceInps[1].value = p && p.salePrice ? p.salePrice : ''; }
  const stockInp = priceInps.find(f => /স্টক|stock/i.test(f.placeholder || '')) || priceInps[2];
  if (stockInp) { stockInp.id = 'fd-p-stock'; stockInp.value = p ? p.stock : '';
    stockInp.placeholder = L('যেমন: ২৫', 'e.g. 25'); stockInp.min = '0'; }
  if (priceInps[0]) { priceInps[0].placeholder = L('যেমন: ১,৮৫০', 'e.g. 1,850'); priceInps[0].min = '0'; }
  if (priceInps[1]) { priceInps[1].placeholder = L('যেমন: ১,৪৯০ (ঐচ্ছিক)', 'e.g. 1,490 (optional)'); priceInps[1].min = '0'; }
  if (nameInp) nameInp.setAttribute('autocomplete', 'off');
  const desc = $$('textarea', root)[0];
  if (desc) { desc.id = 'fd-p-desc'; desc.value = p ? (p.desc || '') : ''; }
  $$('button, a', root).forEach(b => {
    const tx = b.textContent.trim();
    if (/পাবলিশ|আপডেট সেভ/.test(tx)) { b.removeAttribute('href'); b.dataset.productPublish = editing ? 'edit' : 'add'; }
    if (tx === 'ড্রাফট' || tx.includes('ড্রাফট সেভ')) { b.removeAttribute('href'); b.dataset.productPublish = 'draft'; }
    if (/মুছে|ডিলিট/.test(tx) && editing) b.dataset.productDelete = '1';
  });
  /* image upload: featured + gallery targets actually preview */
  if (!$('#fd-img-file', root)) {
    const file = document.createElement('input');
    file.type = 'file'; file.accept = 'image/*'; file.id = 'fd-img-file'; file.hidden = true;
    root.appendChild(file);
    const imgs = $$('img', root);
    if (p && p.img && imgs[0]) imgs[0].src = p.img;
    if (ui.productImage && imgs[0]) imgs[0].src = ui.productImage;
    $$('*', root).forEach(el => {
      const tx = el.children.length === 0 ? el.textContent.trim() : '';
      if (['আরো ছবি','প্রধান ছবি আপলোড করুন'].includes(tx)) {
        const target = el.closest('button,a,div') || el;
        target.classList.add('fd-upload-target');
        target.dataset.imgUpload = '1';
      }
    });
    const firstImg = $('img', root);
    if (firstImg && firstImg.parentElement) {
      firstImg.parentElement.classList.add('fd-upload-target');
      firstImg.parentElement.dataset.imgUpload = '1';
    }
    $$('button', root).forEach(b => {
      if (['close','×','✕'].includes(b.textContent.trim()) ||
          b.querySelector('.material-symbols-outlined')?.textContent.trim() === 'close')
        b.dataset.galleryDelete = '1';
    });
    const gdN = (c3().galleryDeletedBy || {})[route.param || 'add'] || 0;
    if (gdN) $$('[data-gallery-delete]', root).slice(0, gdN).forEach(b => {
      const tile = b.closest('div'); if (tile) tile.remove();
    });
    file.addEventListener('change', () => {
      const f = file.files && file.files[0]; if (!f) return;
      if (!f.type.startsWith('image/')) {
        toast(L('ছবির ফাইল দিন','Choose an image file'), 'error'); return;
      }
      if (f.size > 8 * 1024 * 1024) {
        toast(L('ছবি ৮MB-এর বেশি হতে পারবে না','Image must be under 8MB'), 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const applyImage = dataUrl => {
        ui.productImage = dataUrl;
        const first = $('img', root);
        if (first) first.src = ui.productImage;
        else {
          const box = $('[data-img-upload]', root);
          if (box) box.innerHTML = '<img src="' + ui.productImage +
            '" alt="" style="width:100%;height:180px;object-fit:cover;border-radius:16px">';
        }
        toast(t('imageAdded'));
        };
        /* downscale to max 800px JPEG: a raw phone photo as data URL
           would overflow localStorage and silently break all saving */
        const img = new Image();
        img.onload = () => {
          try {
            const scale = Math.min(1, 800 / Math.max(img.width, img.height));
            if (scale >= 1 && String(reader.result).length < 400000) {
              applyImage(String(reader.result)); return;
            }
            const cv = document.createElement('canvas');
            cv.width = Math.round(img.width * scale);
            cv.height = Math.round(img.height * scale);
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
            applyImage(cv.toDataURL('image/jpeg', 0.82));
          } catch (err) { applyImage(String(reader.result)); }
        };
        img.onerror = () => toast(L('ছবি পড়া যায়নি','Could not read image'), 'error');
        img.src = String(reader.result);
      };
      reader.readAsDataURL(f);
    });
  }
  if (curPlan() === 'Free' && !editing) {
    const main = $('main', root);
    if (main && !$('#fd-free-limit', root)) {
      const note = document.createElement('p');
      note.id = 'fd-free-limit';
      note.className = 'font-body text-body-md';
      note.style.opacity = '.7';
      note.textContent = t('usageProducts') + ': ' + num(db().products.length) + ' / ' + num(15);
      main.insertBefore(note, main.firstChild);
    }
  }
}
function hydrateManualOrder(root) {
  const fields = formFields(root);
  const texts = fields.filter(f => f.type === 'text');
  if (texts[0]) { texts[0].id = 'fd-o-name'; texts[0].value = ''; }
  const tel = fields.find(f => f.type === 'tel');
  if (tel) { tel.id = 'fd-o-phone'; tel.value = ''; }
  const addr = $('textarea', root);
  if (addr) { addr.id = 'fd-o-address'; addr.value = ''; }
  const sel = $('select', root);
  if (sel) {
    sel.id = 'fd-o-product';
    sel.innerHTML = '<option value="">' + esc(L('পণ্য নির্বাচন করুন','Select a product')) + '</option>' +
      (db().products.length
      ? db().products.filter(p => p.status !== 'draft')
          .map(p => '<option value="' + esc(p.id) + '"' +
          (numOf(p.stock) <= 0 ? ' disabled' : '') + '>' + esc(p.name) +
          ' — ' + esc(money(effPrice(p))) +
          (numOf(p.stock) <= 0 ? ' (' + esc(t('stockOut','স্টক শেষ')) + ')' : '') +
          '</option>').join('')
      : '<option value="">' + esc(t('noProducts')) + '</option>');
    sel.value = '';
  }
  const nums = fields.filter(f => f.type === 'number');
  if (nums[0]) { nums[0].id = 'fd-o-delivery'; nums[0].value = c3().delivery.inside; }
  /* delivery zone from delivery settings (inside/outside + free-above) */
  let zoneSel = $('#fd-o-zone', root);
  if (!zoneSel && nums[0]) {
    const dv = c3().delivery;
    const wrap = document.createElement('label');
    wrap.className = 'fd-zone-wrap';
    wrap.innerHTML = '<span>' + esc(L('ডেলিভারি এলাকা', 'Delivery zone')) + '</span>' +
      '<select id="fd-o-zone" class="fd-input">' +
      '<option value="inside">' + esc(L('ঢাকার ভেতরে', 'Inside Dhaka')) + ' — ' + esc(money(dv.inside)) + '</option>' +
      '<option value="outside">' + esc(L('ঢাকার বাইরে', 'Outside Dhaka')) + ' — ' + esc(money(dv.outside)) + '</option>' +
      '</select>' +
      (dv.freeAbove ? '<small>' + esc(L('ফ্রি ডেলিভারি: ', 'Free delivery above ')) +
        esc(money(dv.freeAbove)) + esc(L(' এর বেশি অর্ডারে', '')) + '</small>' : '');
    const anchor = nums[0].closest('label') || nums[0];
    anchor.insertAdjacentElement('beforebegin', wrap);
    zoneSel = $('#fd-o-zone', root);
  }
  ui.manualZone = 'inside'; ui.manualDeliveryEdited = false;
  const qtyInp = nums.find(f => f.id !== 'fd-o-delivery');
  if (qtyInp) { qtyInp.id = 'fd-o-qty'; qtyInp.value = qtyInp.value || 1; qtyInp.min = '1'; }
  const btn = $$('button', root).find(b => b.type === 'submit' ||
    /অর্ডার কনফার্ম|অর্ডার তৈরি|Confirm Order|Create Order|সেভ|যোগ/.test(b.textContent));
  if (btn) { btn.type = 'button'; btn.dataset.manualOrderCreate = '1'; }
  if (tel) { tel.setAttribute('inputmode','tel'); tel.setAttribute('autocomplete','tel'); }
  if (texts[0]) texts[0].setAttribute('autocomplete','name');
  if (addr) addr.setAttribute('autocomplete','street-address');
  const clearErr = el => { if (!el) return; el.classList.remove('fd-field-error');
    el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby');
    const hint = el.parentElement && el.parentElement.querySelector('.fd-inline-error');
    if (hint) hint.remove(); };
  const totalEls = leafEls(root).filter(e => e.closest('main') &&
    /^৳[০-৯0-9,]+$/.test(e.textContent.trim()));
  totalEls.forEach(e => e.dataset.manualTotal = '1');
  let breakdown = $('#fd-manual-breakdown', root);
  if (!breakdown && btn) {
    breakdown = document.createElement('p');
    breakdown.id = 'fd-manual-breakdown';
    breakdown.className = 'fd-manual-breakdown';
    breakdown.setAttribute('aria-live', 'polite');
    btn.insertAdjacentElement('beforebegin', breakdown);
  }
  const zoneCharge = sub => {
    const dv = c3().delivery;
    if (dv.freeAbove && sub >= dv.freeAbove) return 0;
    return numOf(ui.manualZone === 'outside' ? dv.outside : dv.inside);
  };
  const updTotal = () => {
    const prod = db().products.find(x => x.id === (sel && sel.value));
    const qty = Math.max(1, Math.min(999, numOf(enDigits((qtyInp && qtyInp.value) || ui.manualQty || 1)) || 1));
    ui.manualQty = qty;
    const sub0 = prod ? effPrice(prod) * qty : 0;
    if (nums[0] && !ui.manualDeliveryEdited) nums[0].value = zoneCharge(sub0);
    const del = Math.max(0, numOf(enDigits((nums[0] && nums[0].value) || 0)));
    const sub = sub0;
    const total = prod ? sub + del : 0;
    totalEls.forEach(e => { e.textContent = money(total); });
    if (breakdown) breakdown.textContent = prod
      ? prod.name + ' × ' + num(qty) + ' = ' + money(sub) + '  +  ' +
        L('ডেলিভারি','Delivery') + ' ' + (del === 0 ? L('ফ্রি','Free') : money(del)) +
        '  =  ' + money(total) +
        (qty > prod.stock ? '  •  ' + L('স্টকে আছে মাত্র ','Only ') + num(prod.stock) +
          L('টি',' in stock') : '')
      : L('পণ্য নির্বাচন করলেই মোট বিল দেখা যাবে','Select a product to see the total');
    if (btn) btn.textContent = L('অর্ডার তৈরি করুন','Create order') +
      (prod ? ' • ' + money(total) : '');
  };
  [sel, qtyInp].forEach(el => { if (el) {
    el.addEventListener('input', () => { clearErr(el); updTotal(); });
    el.addEventListener('change', () => { clearErr(el); updTotal(); });
  }});
  if (nums[0]) nums[0].addEventListener('input', () => {
    ui.manualDeliveryEdited = true; clearErr(nums[0]); updTotal();
  });
  if (zoneSel) zoneSel.addEventListener('change', () => {
    ui.manualZone = zoneSel.value; ui.manualDeliveryEdited = false; updTotal();
  });
  [texts[0], tel, addr].forEach(el => { if (el) {
    el.addEventListener('input', () => clearErr(el));
    el.addEventListener('change', () => clearErr(el));
  }});
  if (tel) tel.addEventListener('blur', () => {
    const v = normalizeBdPhone(tel.value);
    if (v) { tel.value = v; clearErr(tel); }
  });
  ui.manualQty = 1;
  $$('button', root).forEach(b => {
    const ic = b.querySelector('.material-symbols-outlined');
    const name = ic ? ic.textContent.trim() : b.textContent.trim();
    if (name === 'add' || name === 'remove') {
      b.type = 'button';
      b.addEventListener('click', () => {
        ui.manualQty = Math.max(1, (ui.manualQty || 1) + (name === 'add' ? 1 : -1));
        if (qtyInp) qtyInp.value = ui.manualQty;
        leafEls(root).forEach(e => {
          if (/^[০-৯0-9]+$/.test(e.textContent.trim()) && e.closest('main') &&
              !e.dataset.manualTotal && e.textContent.trim().length <= 3 &&
              e.closest('div') && /add|remove/.test(e.closest('div').textContent))
            e.textContent = num(ui.manualQty);
        });
        updTotal();
      });
    }
  });
  updTotal();
  if (curPlan() === 'Free') {
    const main = $('main', root);
    if (main && !$('#fd-free-limit', root)) {
      const note = document.createElement('p');
      note.id = 'fd-free-limit';
      note.className = 'font-body text-body-md';
      note.style.opacity = '.7';
      note.textContent = t('usageOrders') + ': ' + num(ordersThisMonth()) + ' / ' + num(60);
      main.insertBefore(note, main.firstChild);
    }
  }
}
function hydrateStock(root) {
  const main = $('main', root);
  if (!main) return;
  setLeafContaining(root, '২টি কম স্টক',
    num(db().products.filter(p => p.stock <= 5).length) + L('টি কম স্টক', ' low stock'));
  main.innerHTML = db().products.length ? db().products.map(p =>
    '<div class="fd-card flex items-center justify-between" style="margin-bottom:10px">' +
    '<span class="flex flex-col"><b>' + esc(p.name) + '</b>' +
    '<span style="opacity:.65">' + esc(money(effPrice(p))) + ' • ' +
    '<span data-stock-label="' + esc(p.id) + '">' + esc(((ui.stockDraft||{})[p.id] ?? p.stock) === 0 ? t('outOfStock') : ((ui.stockDraft||{})[p.id] ?? p.stock) <= 5 ? t('lowStock') : t('inStock')) + '</span></span></span>' +
    '<span class="flex items-center" style="gap:10px">' +
    '<button class="fd-btn-dark" data-stock-delta="-1" data-stock-id="' + esc(p.id) + '" aria-label="-">−</button>' +
    '<b data-stock-num="' + esc(p.id) + '" style="min-width:28px;text-align:center">' + num((ui.stockDraft&&ui.stockDraft[p.id]!==undefined)?ui.stockDraft[p.id]:p.stock) + '</b>' +
    '<button class="fd-btn-dark" data-stock-delta="1" data-stock-id="' + esc(p.id) + '" aria-label="+">+</button>' +
    '</span></div>').join('')
    : emptyHtml(t('noProductsSub'));
  if (db().products.length) main.insertAdjacentHTML('beforeend',
    '<button class="fd-btn-main" data-stock-save="1" style="margin-top:6px">' +
    esc(t('saveStock')) + '</button>');
  if (S.mode === 'demo') main.insertAdjacentHTML('beforeend', demoNoteHtml());
}
function hydrateCourierAdd(root) {
  hideContaining(root, 'Paperfly');
  $$('input', root).forEach(inp => { inp.value = ''; });
  const texts = $$('input', root).filter(i => ['text','tel','url'].includes(i.type));
  if (texts[0]) texts[0].id = 'fd-ca-name';
  const nums = $$('input[type="number"]', root);
  if (nums[0]) nums[0].id = 'fd-ca-inside';
  if (nums[1]) nums[1].id = 'fd-ca-outside';
  const btn = $$('button', root).find(b => /সেভ|যোগ|Save|Add/.test(b.textContent));
  if (btn) { btn.type = 'button'; btn.dataset.courierAddSave = '1'; }
}


/* ---------- desktop shell for mobile Stitch screens ---------- */
function desktopSidebarHtml() {
  if (window.innerWidth < 1024 || !S.session ||
      ['login','admin-login'].includes(route.name) || role() === 'admin') return '';
  const items = [
    ['home','home',t('home')],['orders','receipt_long',t('orders')],['products','inventory_2',t('products')],
    ['menu','grid_view',t('menu')],['automation','bolt',L('অটোমেশন','Automation')],
    ['reports','monitoring',L('রিপোর্ট','Reports')],['settings','settings',t('settings')],
    ['notifications','notifications',L('নোটিফিকেশন','Notifications')]];
  const acts = [['product-add','add_box',t('addProduct','পণ্য যোগ')],['order-add','add_shopping_cart',t('addOrder','অর্ডার যোগ')],['stock','inventory',t('updateStock','স্টক আপডেট')]];
  return '<aside class="fd-sidebar"><div class="fd-side-brand"><span class="fd-side-logo"><img src="assets/img/fs-logo.png" alt="Fluctuate Dashboard"></span><span><b>Fluctuate Dashboard</b><small>' + esc(db().shop.name) + '</small></span></div>' +
    '<nav>' + items.map(i => '<a href="#/' + i[0] + '" class="fd-side-item' + (route.name === i[0] ? ' active' : '') + '"><span class="material-symbols-outlined">' + i[1] + '</span>' + esc(i[2]) + '</a>').join('') + '</nav>' +
    '<div class="fd-side-acts"><p>' + esc(L('নতুন যোগ করুন','Add new')) + '</p>' +
    acts.map(i => '<a href="#/' + i[0] + '" class="fd-side-act"><span class="material-symbols-outlined">' + i[1] + '</span>' + esc(i[2]) + '</a>').join('') + '</div>' +
    '<a href="#/menu" class="fd-side-profile"><span class="fd-hdr-profile">' + esc((identity().name || 'A')[0]) + '</span><span><b>' + esc(identity().name) + '</b><small>' + esc(db().shop.id || db().shop.plan) + '</small></span></a></aside>';
}
function realDateText() {
  const now = new Date();
  if (S.lang === 'en') return now.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
  const days=['রবিবার','সোমবার','মঙ্গলবার','বুধবার','বৃহস্পতিবার','শুক্রবার','শনিবার'];
  const months=['জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর'];
  return days[now.getDay()] + ', ' + bnDigits(now.getDate()) + ' ' + months[now.getMonth()];
}
function postFix(root) {
  const wide = window.innerWidth >= 1024;
  document.body.classList.toggle('fd-wide', wide);
  document.body.classList.toggle('fd-has-sidebar', wide && !!S.session && !['login','admin-login'].includes(route.name) && role() !== 'admin');
  /* real date, avatar alt, stray sync ghost, numerals */
  $$('*', root).forEach(e => {
    const tx = e.textContent;
    if (e.children.length === 0 && /শনিবার|১৯ ডিসেম্বর|Saturday|19 December/.test(tx) && tx.length < 60)
      e.textContent = (S.lang === 'en' ? 'Today ' : 'আজ ') + realDateText();
    if (e.children.length===0 && /সিঙ্ক হচ্ছে|Syncing|sync হচ্ছে/.test(tx) && tx.length < 60) e.style.display = 'none';
    if (e.children.length===0 && S.lang === 'bn' && /^৳[0-9,]+$/.test(tx.trim())) e.textContent = bnDigits(tx.trim());
    if (e.children.length===0 && S.lang === 'bn' && /^[0-9][0-9,]*$/.test(tx.trim())) e.textContent = bnDigits(tx.trim());
    if (e.children.length===0 && S.lang === 'bn' && /\+[0-9]+%/.test(tx)) e.textContent = bnDigits(tx);
    /* pure-digit / digit+punctuation leaves carry no Bangla letters, so
       translateDom's letter check would miss them in English mode */
    if (e.children.length===0 && S.lang === 'en' && /^[০-৯][০-৯,.:/%+\- ]*$/.test(tx.trim()))
      e.textContent = enDigits(tx);
  });
  if (S.lang === 'en') $$('[placeholder],[aria-label],[title]', root).forEach(el => {
    for (const a of ['placeholder','aria-label','title']) {
      const v = el.getAttribute(a);
      if (v && /[০-৯]/.test(v) && !/[\u0980-\u09E5\u09F0-\u09FF]/.test(v))
        el.setAttribute(a, enDigits(v));
    }
  });
  $$('img', root).forEach(img => {
    if (/তানভীর|Tanvir|avatar/i.test(img.alt || '')) img.alt = identity().name;
    if ((img.getAttribute('src') || '').includes('fs-logo') && !img.alt)
      img.alt = 'Fluctuate Dashboard';
    img.loading = 'lazy'; img.decoding = 'async';
  });
  $$('input[data-theme-toggle]', root).forEach(inp => {
    inp.setAttribute('aria-label', L('ডার্ক মোড', 'Dark mode'));
    inp.setAttribute('role', 'switch');
    inp.setAttribute('aria-checked', S.theme === 'dark' ? 'true' : 'false');
  });
  /* desktop tables: header match, clickable order rows, status pills */
  $$('table', root).forEach(tbl => {
    const rows = $$('tbody tr', tbl);
    const head = $('thead tr', tbl);
    if (head && rows.length && rows[0].children.length !== head.children.length) {
      const labels = rows[0].children.length === 7
        ? [L('অর্ডার আইডি','Order ID'),L('ক্রেতা','Customer'),L('ফোন','Phone'),L('পণ্য','Product'),L('মোট টাকা','Total'),L('সময়','Time'),L('অবস্থা','Status')]
        : null;
      if (labels) head.innerHTML = labels.map(x => '<th class="py-3 px-4 text-left">' + esc(x) + '</th>').join('');
    }
    rows.forEach(tr => {
      const idCell = tr.children[0] ? tr.children[0].textContent.trim() : '';
      const m = idCell.match(/FD-\d+/);
      if (m) { tr.dataset.orderRow = m[0]; tr.style.cursor = 'pointer'; tr.title = L('অর্ডার দেখুন','View order'); }
      const last = tr.children[tr.children.length - 1];
      if (last && /পেন্ডিং|কনফার্মড|শিপড|ডেলিভার্ড|বাতিল|Pending|Confirmed|Shipped|Delivered|Cancelled/.test(last.textContent) && !last.querySelector('.fd-status-pill'))
        last.innerHTML = '<span class="fd-status-pill st-' + esc(last.textContent.trim()) + '">' + esc(last.textContent.trim()) + '</span>';
    });
  });
  /* order detail flow: ship only after confirm, deliver after ship */
  if (route.name === 'order-detail') {
    const o = db().orders.find(x => x.id === route.param);
    if (o) $$('[data-order-action]', root).forEach(b => {
      const a = b.dataset.orderAction;
      const allowed = ORDER_FLOW[a];
      if (allowed && !allowed.includes(o.status)) b.style.display = 'none';
      if (a === 'call') b.style.flex = '1';
    });
  }
  /* product form: preview, gallery +, section order, variation consistency */
  if (route.name === 'product-edit' || route.name === 'product-add') {
    $$('a,button', root).forEach(b => {
      const tx = b.textContent.trim();
      if (/প্রিভিউ|Preview/.test(tx)) { b.removeAttribute('href'); b.dataset.productPreview = '1'; }
      if (tx === '+' || tx === 'add' || tx === 'add_photo_alternate' || tx.includes('আরো ছবি') || tx.includes('Add image') || b.querySelector('.material-symbols-outlined')?.textContent.trim() === 'add_photo_alternate') { b.removeAttribute('href'); b.dataset.imgUpload = '1'; b.classList.add('fd-upload-target'); }
    });
    const heads = leafEls(root).filter(e => /^[০-৯0-9]+[).]/.test(e.textContent.trim()) && e.textContent.trim().length < 60);
    heads.forEach((h, i) => { h.textContent = h.textContent.replace(/^[০-৯0-9]+/, S.lang === 'en' ? String(i + 1) : bnDigits(i + 1)); });
    const p = prodById(route.param);
    if (p) {
      leafEls(root).forEach(e => {
        if (/^৳[০-৯0-9,]+$/.test(e.textContent.trim()) && e.closest('section,div') &&
            /ভ্যারিয়েশন|Variation|PNJ-/.test((e.closest('section')||e.parentElement||{}).textContent||''))
          e.textContent = money(effPrice(p));
      });
      const imgs = $$('img', root);
      const mainImg = (S.mode === 'demo' && canonImg(p.id)) || p.img;
      if (mainImg && imgs[0]) { imgs[0].src = mainImg; imgs[0].alt = p.name; }
      imgs.slice(1).forEach((im, i) => {
        const g = p.gallery && p.gallery[i];
        im.src = g || mainImg || im.src; im.alt = p.name;
      });
    }
  }
  /* manual order: no preselected contradiction */
  if (route.name === 'order-add') {
    const sel = $('#fd-o-product', root);
    if (sel && !sel.querySelector('option[value=""]')) {
      sel.insertAdjacentHTML('afterbegin', '<option value="">' + esc(L('পণ্য নির্বাচন করুন','Select a product')) + '</option>');
      sel.value = '';
    }
  }
  /* stock: badge nowrap, minus disabled at 0, save sticky */
  if (route.name === 'stock') {
    $$('[data-stock-delta="-1"]', root).forEach(b => {
      const numEl = $('[data-stock-num="' + b.dataset.stockId + '"]', root);
      const v = numEl ? Number(enDigits(numEl.textContent)) : 0;
      b.disabled = v <= 0; b.style.opacity = v <= 0 ? '.35' : '1';
    });
    const saveBtn = $('[data-stock-save]', root);
    if (saveBtn) saveBtn.classList.add('fd-sticky-save');
  }
  /* menu: title no wrap handled CSS; logout readable */
  $$('a,button', root).forEach(b => {
    if (/লগআউট|Log ?out/.test(b.textContent)) b.classList.add('fd-logout-btn');
  });
  if (wide && route.name === 'orders' && !$('#fd-desk-order-tools', root)) {
    const tbl = $('table', root);
    if (tbl) {
      const tools = document.createElement('div');
      tools.id = 'fd-desk-order-tools'; tools.className = 'fd-desk-tools';
      tools.innerHTML = '<input id="fd-desk-order-search" type="search" placeholder="' + esc(t('searchOrders')) + '" value="' + esc(ui.desktopOrderQuery || '') + '">' +
        '<a href="#/order-add" class="fd-btn-yellow fd-desk-add">+ ' + esc(t('addOrder','অর্ডার যোগ')) + '</a>';
      tbl.parentElement.insertBefore(tools, tbl);
      tools.insertAdjacentHTML('afterend', ordersToolsHtml());
      const inp = $('#fd-desk-order-search', tools);
      const applyDeskQuery = () => {
        const q = (ui.desktopOrderQuery || '').toLowerCase();
        const qd = enDigits(q).replace(/[^0-9]/g, '');
        let visible = 0, totalRows = 0;
        const tab = ui.desktopOrderTab || 'all';
        $$('tbody tr', tbl).forEach(tr => {
          if (tr.id === 'fd-desk-empty') return;
          totalRows++;
          const tx = tr.textContent.toLowerCase();
          const match = !q || tx.includes(q) ||
            (qd && tx.replace(/[^0-9]/g, '').includes(qd));
          const show = q ? match
            : (tab === 'all' || tr.dataset.status === tab);
          tr.style.display = show ? '' : 'none';
          if (show) visible++;
        });
        const tbody = $('tbody', tbl);
        let emptyRow = $('#fd-desk-empty', tbl);
        if (!visible && tbody) {
          if (!emptyRow) {
            emptyRow = document.createElement('tr');
            emptyRow.id = 'fd-desk-empty';
            emptyRow.innerHTML = '<td colspan="7" class="px-4 text-center" style="padding:32px 16px">' +
              esc(t('noResults')) + '<br><button type="button" class="fd-btn-dark" ' +
              'data-search-reset="desktop" style="margin-top:12px">' +
              esc(t('resetFilters')) + '</button></td>';
            tbody.appendChild(emptyRow);
          }
          emptyRow.style.display = '';
        } else if (emptyRow) emptyRow.style.display = 'none';
        const sub = leafEls(root).find(e => /আজ মোট|orders today|দেখানো হচ্ছে|Showing|টি অর্ডার$|orders$/.test(e.textContent.trim()));
        const unfiltered = !q && (ui.desktopOrderTab || 'all') === 'all';
        if (sub) sub.textContent = S.lang === 'en'
          ? (unfiltered ? visible + ' orders today'
             : 'Showing ' + visible + (visible === 1 ? ' order' : ' orders'))
          : (unfiltered ? 'আজ মোট ' + bnDigits(visible) + 'টি অর্ডার'
             : 'দেখানো হচ্ছে ' + bnDigits(visible) + 'টি অর্ডার');
      };
      inp.addEventListener('input', () => {
        ui.desktopOrderQuery = inp.value; applyDeskQuery();
      });
      applyDeskQuery();
      $$('button', root).forEach(b => {
        if (b.textContent.trim() === 'চালু হয়েছে') {
          b.textContent = statusLabel('shipped');
          b.dataset.desktopTab = 'shipped';
          const on = (ui.desktopOrderTab || 'all') === 'shipped';
          b.style.background = on ? '#FFD500' : 'transparent';
          b.style.color = on ? '#0A0A0A' : '';
        }
      });
      const tabBar = $$('button[data-desktop-tab]', root)[0];
      if (tabBar && tabBar.parentElement) {
        ['shipped','delivered','cancelled'].filter(st =>
          !tabBar.parentElement.querySelector('[data-desktop-tab="' + st + '"]'))
        .forEach(st => {
          const c = tabBar.cloneNode(true);
          c.dataset.desktopTab = st; c.textContent = statusLabel(st);
          c.style.background = (ui.desktopOrderTab || 'all') === st ? '#FFD500' : 'transparent';
          tabBar.parentElement.appendChild(c);
        });
      }
      const head = leafEls(root).find(e => /সব অর্ডার|All orders/.test(e.textContent.trim()));
      const tab = ui.desktopOrderTab || 'all';
      if (head) head.textContent = tab === 'all' ? L('সব অর্ডার','All orders') : statusLabel(tab) + L(' অর্ডার',' orders');
    }
  }
  if (wide && route.name === 'products') {
    const add = $$('a,button', root).find(b => /নতুন পণ্য|New product|Add product/.test(b.textContent));
    if (add) { add.setAttribute('href', '#/product-add'); add.classList.add('fd-desk-add'); }
  }
  $$('button,a', root).forEach(b => {
    if (!b.getAttribute('aria-label') && b.textContent.trim().length <= 2)
      b.setAttribute('aria-label', b.textContent.trim() || L('বাটন','Button'));
  });
  if (route.name === 'products' && window.innerWidth < 1024) {
    $$('article', root).forEach(c => {
      const pr = prodById(c.dataset.productId);
      if (!pr || c.querySelector('.fd-sku')) return;
      const h = c.querySelector('h2');
      if (h) h.insertAdjacentHTML('afterend', '<span class="fd-sku">' + esc(pr.sku || '—') + '</span>');
    });
  }
  if (route.name === 'orders' && window.innerWidth < 1024 && !$('#fd-mobile-order-add', root)) {
    const main = $('main', root);
    if (main) main.insertAdjacentHTML('afterbegin', '<a id="fd-mobile-order-add" href="#/order-add" class="fd-btn-main" style="display:block;text-align:center;margin-bottom:12px">+ ' + esc(t('addOrder','অর্ডার যোগ')) + '</a>');
  }
  if (route.name === 'home' && window.innerWidth < 1024 && !$('#fd-mobile-date', root)) {
    const main = $('main', root) || root.firstElementChild;
    if (main) main.insertAdjacentHTML('afterbegin', '<p id="fd-mobile-date" class="fd-mobile-date">' + esc((S.lang==='en'?'Today ':'আজ ') + realDateText()) + '</p>');
  }
  /* home chart day labels: 7 bars ending today, no skipped day */
  if (route.name === 'home') {
    const dayNames = S.lang === 'en'
      ? ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
      : ['রবি','সোম','মঙ্গল','বুধ','বৃহ','শুক্র','শনি'];
    const labels = leafEls(root).filter(e =>
      /^(শনি|রবি|সোম|মঙ্গল|বুধ|বৃহ|বৃহঃ|শুক্র|আজ|Sat|Sun|Mon|Tue|Wed|Thu|Fri|Today)$/
        .test(e.textContent.trim()));
    if (labels.length >= 7) {
      const last7 = labels.slice(-7);
      last7.forEach((e, i) => {
        e.textContent = i === 6 ? L('আজ','Today')
          : dayNames[(new Date().getDay() - (6 - i) + 70) % 7];
      });
    }
  }
  /* chart values/axis labels */
  if (route.name === 'reports' || route.name === 'home') {
    const vals = c3().sales7 || [];
    $$('[data-chart-val]', root).forEach((e, i) => { if (vals[i] !== undefined) e.textContent = money(vals[i]); });
  }
}

/* ---------- global search: orders, products, customers, menu ---------- */
function openGlobalSearch() {
  if ($('#fd-search-overlay')) return;
  const o = document.createElement('div');
  o.id = 'fd-search-overlay'; o.className = 'fd-search-overlay';
  o.innerHTML = '<div class="fd-search-box" role="dialog" aria-modal="true" aria-label="' +
    esc(L('খুঁজুন', 'Search')) + '">' +
    '<div class="fd-search-head"><span class="material-symbols-outlined">search</span>' +
    '<input id="fd-global-search" type="search" autocomplete="off" placeholder="' +
    esc(L('অর্ডার, পণ্য, ক্রেতা খুঁজুন…', 'Search orders, products, customers…')) + '">' +
    '<button type="button" id="fd-search-close" aria-label="' + esc(L('বন্ধ করুন', 'Close')) +
    '"><span class="material-symbols-outlined">close</span></button></div>' +
    '<div id="fd-search-results" class="fd-search-results"></div></div>';
  document.body.appendChild(o);
  const inp = $('#fd-global-search', o), results = $('#fd-search-results', o);
  const close = () => o.remove();
  $('#fd-search-close', o).onclick = close;
  o.onclick = e => { if (e.target === o) close(); };
  inp.addEventListener('keydown', e => {
    if (e.key === 'Escape') close();
    if (['ArrowDown','ArrowUp','Enter'].includes(e.key)) {
      const hits = $$('.fd-search-hit', results);
      if (!hits.length) return;
      e.preventDefault();
      let idx = hits.findIndex(h => h.classList.contains('active'));
      if (e.key === 'Enter') { (hits[idx] || hits[0]).click(); return; }
      idx = e.key === 'ArrowDown'
        ? Math.min(hits.length - 1, idx + 1) : Math.max(0, idx - 1);
      hits.forEach(h => h.classList.remove('active'));
      hits[idx].classList.add('active');
      hits[idx].scrollIntoView({ block:'nearest' });
    }
  });
  const renderResults = () => {
    const q = inp.value.trim().toLowerCase();
    const qd = enDigits(q).replace(/[^0-9]/g, '');
    if (!q) { results.innerHTML = '<p class="fd-empty">' +
      esc(L('নাম, নম্বর বা অর্ডার আইডি লিখুন', 'Type a name, number or order ID')) + '</p>'; return; }
    const hits = [];
    scopedOrders().filter(x => x.customer.toLowerCase().includes(q) ||
        x.id.toLowerCase().includes(q) ||
        (qd && role() !== 'viewer' && x.phone.replace(/[^0-9]/g, '').includes(qd)))
      .slice(0, 5).forEach(x => hits.push(['receipt_long',
        '#' + x.id + ' • ' + x.customer, statusLabel(x.status) + ' • ' + money(orderTotal(x).total),
        '#/order-detail/' + encodeURIComponent(x.id)]));
    db().products.filter(pr => pr.name.toLowerCase().includes(q) ||
        (pr.sku || '').toLowerCase().includes(q))
      .slice(0, 5).forEach(pr => hits.push(['inventory_2', pr.name,
        (pr.sku || '') + ' • ' + money(effPrice(pr)),
        canManageProducts() ? '#/product-edit/' + encodeURIComponent(pr.id) : '#/products']));
    (c3().customers || []).filter(cu => cu.name.toLowerCase().includes(q) ||
        (qd && role() !== 'viewer' && cu.phone.replace(/[^0-9]/g, '').includes(qd)))
      .slice(0, 4).forEach(cu => hits.push(['person', cu.name,
        maskPhone(cu.phone) + ' • ' + cu.district, '#/customers', cu.name]));
    MENU_GROUPS.forEach(([, items]) => items.forEach(([r, icon, key]) => {
      const bn = (window.I18N.bn[key] || '').toLowerCase();
      const en = (window.I18N.en[key] || '').toLowerCase();
      if (routeAllowed(r) && (bn.includes(q) || en.includes(q)))
        hits.push([icon, t(key), L('মেনু', 'Menu'), '#/' + r]);
    }));
    results.innerHTML = hits.length ? hits.map(h =>
      '<a class="fd-search-hit" href="' + h[3] + '">' +
      '<span class="fd-menu-ico"><span class="material-symbols-outlined">' + h[0] + '</span></span>' +
      '<span style="flex:1;min-width:0"><b>' + esc(h[1]) + '</b><br><small>' + esc(h[2]) +
      '</small></span></a>').join('')
      : '<p class="fd-empty">' + esc(t('noResults')) + '</p>' + searchResetHtml('global');
    $$('.fd-search-hit', results).forEach((a, i) =>
      a.addEventListener('click', () => {
        const hit = hits[i];
        if (hit && hit[4]) ui.customerQuery = hit[4];
        close();
      }));
  };
  inp.addEventListener('input', renderResults);
  renderResults();
  inp.focus();
}

/* ---------- render ---------- */
const scrollPos = {};
function render(animate = true) {
  document.documentElement.dataset.theme = S.theme;
  document.documentElement.lang = S.lang;
  const screen = screenFor();
  const tpl = window.STITCH_SCREENS[screen] || window.STITCH_SCREENS.home_dashboard;
  const app = $('#app');
  const prevKey = app.dataset.routeKey;
  if (prevKey) scrollPos[prevKey] = window.scrollY;
  app.innerHTML = desktopSidebarHtml() + '<div class="fd-page' + (animate && !firstRender
    ? ' page-enter-' + navDir : '') + '">' + tpl + '</div>' + navHtml();
  const root = $('.fd-page', app);
  root.dataset.screen = screen;
  if (route.name === 'not-found') {
    root.innerHTML = '<main style="max-width:560px;margin:12vh auto;padding:24px">' +
      '<section class="fd-card" role="alert" style="text-align:center;padding:40px 24px">' +
      '<span class="material-symbols-outlined" style="font-size:52px;opacity:.5">search_off</span>' +
      '<h1 class="font-title text-title-lg" style="margin:12px 0 8px">' +
      esc(notFoundMsg()) + '</h1>' +
      '<p class="font-body text-body-md" style="opacity:.75;margin-bottom:20px">' +
      esc(L('লিংকটি ঠিক আছে কিনা দেখুন, অথবা হোমে ফিরে যান।',
            'Check the link, or go back home.')) + '</p>' +
      '<a href="#/' + (S.session ? 'home' : 'login') + '" class="fd-btn-main" ' +
      'style="display:inline-block;padding:12px 26px">' +
      esc(S.session ? t('home') : t('loginBtn')) + '</a></section></main>';
    document.title = notFoundMsg() + ' — Fluctuate Dashboard';
    app.dataset.routeKey = 'not-found/' + (route.param || '');
    firstRender = false; save(); return;
  }
  /* hydrate by route */
  const needPlan = lockedFor(route.name);
  try {
    reconcileShipments();
    db().products.forEach(pr => syncStockNotification(pr));
    if (S.session && !['login','admin-login'].includes(route.name)) ensureMain(root);
    if (needPlan) {
      /* scrub sample identity from locked header, then lock card */
      leafEls(root).forEach(e => {
        if (!e.closest('header')) return;
        if (e.textContent.includes('আরোহী')) e.textContent = db().shop.name;
        else if (/সাবিনা|তানভীর|১৮৪|184|১২টি|৩৬টি/.test(e.textContent))
          e.textContent = '';
      });
      renderLock(root, needPlan);
    }
    else if (route.name === 'login' || route.name === 'admin-login') hydrateLogin(root);
    else if (route.name === 'home') {
      if (S.session && S.session.type === 'staff') hydrateStaffHome(root);
      else if (curPlan() === 'Free') hydrateFreeHome(root);
      else hydrateHome(root);
      insertActionQueue(root);
      insertHomeCards(root);
    }
    else if (route.name === 'orders') hydrateOrders(root);
    else if (route.name === 'order-detail') hydrateOrderDetail(root);
    else if (route.name === 'order-add') hydrateManualOrder(root);
    else if (route.name === 'products') hydrateProducts(root);
    else if (route.name === 'product-add') hydrateProductForm(root, false);
    else if (route.name === 'product-edit') hydrateProductForm(root, true);
    else if (route.name === 'stock') hydrateStock(root);
    else if (route.name === 'notifications') hydrateNotifications(root);
    else if (route.name === 'settings') hydrateSettingsFull(root);
    else if (route.name === 'menu') { hydrateProfile(root); hydrateMenu(root); }
    else if (route.name === 'profile-edit') hydrateProfileEdit(root);
    else if (route.name === 'customers') hydrateCustomers(root);
    else if (route.name === 'reports') hydrateReports(root);
    else if (route.name === 'automation') hydrateAutomation(root);
    else if (route.name === 'automation-log') hydrateAutomationLog(root);
    else if (route.name === 'courier') hydrateCourier(root);
    else if (route.name === 'courier-add') hydrateCourierAdd(root);
    else if (route.name === 'shipments') hydrateShipments(root);
    else if (route.name === 'inbox') hydrateInbox(root);
    else if (route.name === 'chat') hydrateChat(root);
    else if (route.name === 'coupons') hydrateCoupons(root);
    else if (route.name === 'incomplete') hydrateIncomplete(root);
    else if (route.name === 'delivery-settings') hydrateDelivery(root);
    else if (route.name === 'staff') hydrateStaff(root);
    else if (route.name === 'staff-detail') hydrateStaffDetail(root);
    else if (route.name === 'plans') hydratePlans(root);
    else if (route.name === 'payment') hydratePayment(root);
    else if (route.name === 'subscription') hydrateSubscription(root);
    else if (route.name === 'ai-chat') hydrateAiChat(root);
    else if (route.name === 'mcp-add') hydrateMcp(root);
    else if (route.name === 'sheets') hydrateSheets(root);
    else if (route.name === 'visitors') hydrateVisitors(root);
    else if (route.name === 'site-health') hydrateHealth(root);
    else if (route.name === 'notif-control') hydrateNotifControl(root);
    else if (route.name === 'help') hydrateHelp(root);
    else if (route.name === 'legal') hydrateLegal(root);
    else if (route.name === 'admin') hydrateAdmin(root);
    else if (route.name === 'admin-clients') hydrateAdminClients(root);
    else if (route.name === 'admin-create') hydrateAdminCreate(root);
    else if (route.name === 'admin-client') hydrateAdminClient(root);
    else if (route.name === 'admin-settings') hydrateAdminSettings(root);
  } catch (e) {
    if (window.console) console.error('hydrate', route.name, e);
    /* Never leave Stitch sample data on screen as if it were real. */
    const main = $('main', root);
    const errHtml = '<section class="fd-card" role="alert" ' +
      'style="text-align:center;padding:32px 20px">' +
      '<h2 class="font-title text-title-lg">' +
      esc(L('পেজটি লোড হয়নি', 'This page could not load')) + '</h2>' +
      '<p class="font-body text-body-md" style="opacity:.75;margin:10px 0 18px">' +
      esc(L('আবার চেষ্টা করুন। আপনার ডেটা ঠিক আছে।',
            'Please try again. Your data is safe.')) + '</p>' +
      '<button type="button" class="fd-btn-main" data-hydrate-retry="1" ' +
      'style="width:auto;padding:12px 26px">' +
      esc(L('আবার চেষ্টা করুন', 'Try again')) + '</button></section>';
    if (main) main.innerHTML = errHtml;
    else root.innerHTML = errHtml;
  }
  headerChrome(root);
  hydrateDesktop(root);
  hydrateGeneric(root);
  postFix(root);
  translateDom(app);
  const TITLES_EN = {home:'Home',orders:'Orders',products:'Products',settings:'Settings',menu:'Menu',notifications:'Notifications',login:'Login','admin-login':'Admin Login','order-detail':'Order details',stock:'Stock update','order-add':'Add order','product-add':'Add product','product-edit':'Edit product',reports:'Reports',customers:'Customers',automation:'Automation','automation-log':'Automation log',courier:'Courier settings','courier-add':'Add courier',shipments:'Shipments',inbox:'Inbox',chat:'Chat',coupons:'Coupons','delivery-settings':'Delivery settings',incomplete:'Incomplete orders',staff:'Staff','staff-detail':'Staff detail',plans:'Plans',payment:'Payment',subscription:'Subscription','notif-control':'Notification settings','profile-edit':'Edit profile','ai-chat':'AI chat','mcp-add':'AI product add',sheets:'Google Sheets',visitors:'Visitors','site-health':'Site health',help:'Help',legal:'Legal',admin:'Admin','admin-clients':'Clients','admin-create':'Create client','admin-client':'Client detail','admin-settings':'Admin settings'};
  document.title = (S.lang === 'en' ? (TITLES_EN[route.name] || 'Dashboard')
    : (route.name === 'menu' ? 'মেনু' : window.STITCH_TITLES[screen] || 'Fluctuate')) +
    ' — Fluctuate Dashboard';
  app.dataset.routeKey = route.name + '/' + (route.param || '');
  /* scroll preservation: back to a list restores position */
  const saved = scrollPos[app.dataset.routeKey];
  if (animate && saved && DEPTH[route.name] !== undefined && navDir === 'back')
    requestAnimationFrame(() => window.scrollTo(0, saved));
  placeIndicator(animate && !firstRender);
  firstRender = false;
  save();
}

/* ---------- auth / session ---------- */
async function doAdminLogin(root) {
  const inputs = $$('input', root);
  const idVal = (inputs[0] ? inputs[0].value : '').trim();
  const pass = inputs[1] ? inputs[1].value : '';
  if (!idVal || !pass) { toast(t('loginError'), 'error'); return; }
  try {
    const user = await window.FluctuateAuth.signIn(idVal, pass);
    const prof = await window.FluctuateAuth.profile(user.id);
    if (!prof || prof.role !== 'admin') {
      window.FluctuateAuth.signOut(); toast(t('loginError'), 'error'); return;
    }
    S.mode = 'live';
    S.session = { type:'admin', name:prof.full_name || 'Admin' };
    save(); showSkeleton(() => go('admin'));
  } catch (e) {
    const msg = String(e && e.message || '');
    if (/config unavailable|backend not configured|Failed to fetch|NetworkError/i.test(msg)) {
      /* no backend: clearly-labelled demo admin with demo data */
      S.mode = 'demo'; S.dbs.demo = clone(window.DEMO); ui.courierSel = undefined; ui.courierSelMode = null;
      ui.stockDraft = {}; ui.selectedOrders = {}; ui.bulkMode = false; ui.orderView = null;
      S.session = { type:'admin', name:L('ডেমো অ্যাডমিন', 'Demo Admin') };
      save(); showSkeleton(() => go('admin'));
      toast(L('ডেমো অ্যাডমিন মোড', 'Demo admin mode'));
    } else toast(t('loginError'), 'error');
  }
}
async function doLogin(root) {
  if (route.name === 'admin-login') return doAdminLogin(root);
  const inputs = $$('input', root);
  const idVal = (inputs[0] ? inputs[0].value : '').trim();
  const pass = inputs[1] ? inputs[1].value : '';
  if (ui.loginTab === 'staff') {
    const staff = db().staff.find(s => s.id === idVal || s.phone === idVal) ||
      (S.mode === 'demo' ? null : window.DEMO.staff.find(s => s.id === idVal || s.phone === idVal));
    if (!staff || !pass) { toast(t('loginError'), 'error'); return; }
    /* Demo staff accounts have a real (labelled) demo password; any
       password must not work. Reset changes it in the demo db. */
    const saved = (S.dbs.demo.staff || []).find(s => s.id === staff.id);
    const expected = (saved && saved.demoPassword) || staff.demoPassword || 'demo1234';
    if (pass !== expected) {
      toast(L('স্টাফ পাসওয়ার্ড ভুল (ডেমো পাসওয়ার্ড: demo1234)',
              'Wrong staff password (demo password: demo1234)'), 'error');
      return;
    }
    if (S.mode !== 'demo') { S.mode = 'demo'; S.dbs.demo = clone(window.DEMO); ui.courierSel = undefined; ui.courierSelMode = null;
      ui.stockDraft = {}; ui.selectedOrders = {}; ui.bulkMode = false; ui.orderView = null; }
    S.session = { type:'staff', name:staff.name, role:staff.role, staffId:staff.id };
    save(); startRealtime(); showSkeleton(() => go('home'));
    return;
  }
  if (!idVal || !pass) { toast(t('loginError'), 'error'); return; }
  /* owner: real Supabase auth when backend configured */
  try {
    const user = await window.FluctuateAuth.signIn(idVal, pass);
    const prof = await window.FluctuateAuth.profile(user.id);
    if (!prof) { window.FluctuateAuth.signOut(); toast(t('loginError'), 'error'); return; }
    if (!['admin','owner','staff'].includes(prof.role)) {
      window.FluctuateAuth.signOut(); toast(t('loginError'), 'error'); return;
    }
    S.mode = 'live';
    /* A staff profile must never become an owner session. The staff
       sub-role lives in the staff table; until that lookup is wired,
       live staff get the least-privilege viewer role. */
    S.session = prof.role === 'admin'
      ? { type:'admin', name:prof.full_name || 'Admin' }
      : prof.role === 'staff'
        ? { type:'staff', name:prof.full_name || 'Staff', role:'viewer',
            staffId:null }
        : { type:'owner', name:prof.full_name || db().shop.owner };
    save(); startRealtime();
    showSkeleton(() => go(prof.role === 'admin' ? 'admin' : 'home'));
  } catch (e) {
    toast(S.lang === 'en' ? 'Login failed. Check ID and password, or use Demo Mode.'
                           : 'লগইন হয়নি। আইডি ও পাসওয়ার্ড দেখুন, অথবা ডেমো মোডে ঢুকুন।', 'error');
  }
}
async function doLogout() {
  if (!(await askConfirm(t('logoutConfirm', 'লগআউট করবেন?'), true))) return;
  if (window.FluctuateAuth) window.FluctuateAuth.signOut();
  stopRealtime(); S.session = null; ui.stockDraft = {};
  ui.selectedOrders = {}; ui.bulkMode = false; ui.orderView = null;
  if (S.mode === 'demo') S.mode = 'live';
  save(); go('login');
}

/* Chunk-3 actions, extracted so every create/submit runs under the
   double-submit guard (guarded) until its confirm window settles. */
async function handleChunk3(ds, page, e) {
    const d = ds.dataset;
    if (d.adminLoginSubmit) { e.preventDefault(); doAdminLogin(page); return; }
    if (d.goPlans) { go('plans'); return; }
    if (d.planCycle) { ui.planCycle = d.planCycle; render(false); return; }
    if (d.planChoose) {
      if (d.planChoose === 'Free') { go('home'); return; }
      ui.payPlan = d.planChoose; go('payment', d.planChoose); return;
    }
    if (d.payMethod) { ui.payMethod = d.payMethod; render(false); return; }
    if (d.copyNumber) {
      toast(L('এটি ডেমো নম্বর — আসল নম্বর সেট করা হয়নি',
              'Demo placeholder number — no real number set yet')); return;
    }
    if (d.paymentSubmit) {
      const trx = ($('#fd-trxid', page) || {}).value || '';
      if (!/^[A-Za-z0-9]{6,}$/.test(trx.trim())) { toast(t('paymentInvalid')); return; }
      if ((c3().payments || []).some(x =>
          x.trxId.toLowerCase() === trx.trim().toLowerCase())) {
        toast(L('এই TrxID আগেই জমা হয়েছে','This TrxID was already submitted'), 'error');
        return;
      }
      const pay = { id:'pay' + Date.now(), plan:ui.payPlan, cycle:ui.planCycle,
        amount:Number(page.dataset.payAmount) || PLANS[ui.payPlan].monthly,
        method:ui.payMethod, trxId:trx.trim(), status:'pending', at:Date.now() };
      c3().payments = c3().payments || [];
      c3().payments.unshift(pay);
      c3().subscription.pending = pay;
      save(); render(false); toast(t('paymentPending')); return;
    }
    if (d.reportRange) { ui.reportRange = d.reportRange; render(false); return; }
    if (d.chatSend || d.chatQuick) {
      const th = currentThread(); if (!th) return;
      const inp = $('#fd-chat-input', page);
      const text = d.chatQuick || (inp ? inp.value.trim() : '');
      if (!text) return;
      th.messages.push({ from:'me', text:text.slice(0, 2000), minsAgo:0 });
      if (th.messages.length > 200) th.messages = th.messages.slice(-200);
      th.minsAgo = 0; th.unread = 0; save(); render(false);
      toast(t('saved')); return;
    }
    if (d.aiSend || d.aiQuick) {
      const inp = $('#fd-ai-input', page);
      const text = d.aiQuick || (inp ? inp.value.trim() : '');
      if (!text) return;
      c3().aiChat.push({ from:'me', text:text.slice(0, 2000) });
      c3().aiChat.push({ from:'ai', text:aiReply(text) });
      if (c3().aiChat.length > 100) c3().aiChat = c3().aiChat.slice(-100);
      save(); render(false); return;
    }
    if (d.productPublish) {
      const nameEl = $('#fd-p-name', page), priceEl = $('#fd-p-price', page),
            saleEl = $('#fd-p-sale', page), stockEl = $('#fd-p-stock', page);
      const name = ((nameEl || {}).value || '').trim();
      const priceRaw = ((priceEl || {}).value || '').trim();
      const price = numOf(enDigits(priceRaw));
      const sale = numOf(enDigits((saleEl || {}).value));
      const stockRaw = ((stockEl || {}).value || '').trim();
      const stock = numOf(enDigits(stockRaw));
      const desc = (($('#fd-p-desc', page) || {}).value || '').trim();
      [nameEl, priceEl, saleEl, stockEl].forEach(clearFieldError);
      let firstBad = null;
      const bad = (el, msg) => { fieldError(el, msg); if (!firstBad) firstBad = el; };
      if (!name) bad(nameEl, t('nameRequired'));
      if (!priceRaw || price <= 0) bad(priceEl, t('priceRequired'));
      if (sale && price && sale >= price) bad(saleEl, t('salePriceError'));
      if (stockRaw && stock < 0) bad(stockEl, L('স্টক ঋণাত্মক হতে পারে না', 'Stock cannot be negative'));
      if (firstBad) {
        firstBad.focus();
        firstBad.scrollIntoView({ block:'center', behavior:'smooth' });
        toast(L('লাল ঘরগুলো ঠিক করুন', 'Fix the highlighted fields'), 'error');
        return;
      }
      if (!stockRaw) {
        fieldWarn(stockEl, L('স্টক খালি — ০ ধরে পাবলিশ হবে', 'Stock is empty — will publish as 0'));
        if (!(await askConfirm(L('স্টক ০ দিয়ে পাবলিশ করবেন?', 'Publish with 0 stock?')))) {
          if (stockEl) stockEl.focus();
          return;
        }
      }
      if (d.productPublish === 'edit') {
        const p = prodById(route.param);
        if (p) { const oldName = p.name; Object.assign(p, { name, price, salePrice:sale, stock, desc, img:ui.productImage || p.img }); syncStockNotification(p, oldName); } ui.productImage = null;
        save(); toast(t('productUpdated')); go('products'); return;
      }
      if (curPlan() === 'Free' && db().products.length >= 15) {
        toast(t('planLimitProducts')); go('plans'); return;
      }
      const newProd = { id:'p' + Date.now(), sku:nextSku(), name, price, salePrice:sale,
        stock, category:'', color:'#FFE45C', desc, img:ui.productImage || '',
        status:d.productPublish === 'draft' ? 'draft' : 'published' };
      db().products.unshift(newProd); syncStockNotification(newProd);
      ui.productImage = null;
      save(); toast(t('productAdded')); go('products'); return;
    }
    if (d.productDelete) {
      if (await askConfirm(t('confirmDelete'), true)) {
        db().products = db().products.filter(p => p.id !== route.param);
        db().notifications = db().notifications.filter(n =>
          !(n.type === 'stock' && n.productId === route.param));
        save(); toast(t('productDeleted')); go('products');
      } return;
    }
    if (d.manualOrderCreate) {
      const name = (($('#fd-o-name', page) || {}).value || '').trim();
      const phone = (($('#fd-o-phone', page) || {}).value || '').trim();
      const address = (($('#fd-o-address', page) || {}).value || '').trim();
      const pid = ($('#fd-o-product', page) || {}).value;
      const p = prodById(pid);
      const qty = Math.max(1, Math.min(999, numOf(enDigits(($('#fd-o-qty', page) || {}).value)) || ui.manualQty || 1));
      [['#fd-o-name',name,L('ক্রেতার নাম দিন','Enter customer name')],['#fd-o-phone',phone,L('মোবাইল নম্বর দিন','Enter mobile number')],['#fd-o-address',address,L('ডেলিভারি ঠিকানা দিন','Enter delivery address')],['#fd-o-product',pid,L('পণ্য নির্বাচন করুন','Select a product')]].forEach(([sel,v,msg]) => {
        const el = $(sel, page); if (!el) return;
        el.classList.toggle('fd-field-error', !v);
        let hint = el.parentElement && el.parentElement.querySelector('.fd-inline-error');
        if (!v) {
          if (!hint) { hint = document.createElement('p'); hint.className = 'fd-inline-error'; hint.id = el.id + '-error'; el.setAttribute('aria-describedby', hint.id); el.setAttribute('aria-invalid','true'); el.insertAdjacentElement('afterend', hint); }
          hint.textContent = msg;
        } else if (hint) hint.remove();
      });
      if (!name || !phone || !address || !p) { toast(t('fillRequired'), 'error'); return; }
      const phoneDigits = normalizeBdPhone(phone) || '';
      const deliveryVal = numOf(($('#fd-o-delivery', page) || {}).value);
      if (deliveryVal < 0) { const el=$('#fd-o-delivery',page); if(el){el.classList.add('fd-field-error');el.focus();} toast(t('fillRequired'),'error'); return; }
      if (!phoneDigits) {
        const el = $('#fd-o-phone', page); if (el) { el.classList.add('fd-field-error');
          el.setAttribute('aria-invalid','true');
          let hint = el.parentElement && el.parentElement.querySelector('.fd-inline-error');
          if (!hint) { hint = document.createElement('p'); hint.className='fd-inline-error'; hint.id = el.id + '-error'; el.setAttribute('aria-describedby', hint.id); el.insertAdjacentElement('afterend', hint); }
          hint.textContent = L('সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)','Enter a valid mobile number (01XXXXXXXXX)');
          el.focus(); }
        toast(t('validPhone'), 'error'); return;
      }
      if (numOf(p.stock) <= 0 || p.stock < qty) {
        const el = $('#fd-o-product', page);
        if (el) { el.classList.add('fd-field-error'); el.focus(); }
        toast(numOf(p.stock) <= 0 ? t('outOfStock') : t('notEnoughStock'), 'error');
        return;
      }
      if (!(await askConfirm(t('confirmManualOrder') + ' ' + name + ' — ' +
          money(effPrice(p) * qty + numOf(($('#fd-o-delivery', page) || {}).value))))) return;
      if (curPlan() === 'Free' && ordersThisMonth() >= 60) {
        toast(t('planLimitOrders')); go('plans'); return;
      }
      if (p.stock < qty) { toast(t('notEnoughStock'), 'error'); return; }
      p.stock -= qty; syncStockNotification(p);
      const id = nextOrderId();
      const newOrder = { id, customer:name, phone:phoneDigits, address,
        district: ui.manualZone === 'outside' ? '' : 'ঢাকা', zone: ui.manualZone || 'inside',
        status:'confirmed', minsAgo:0, createdAt:Date.now(),
        items:[{ pid:p.id, name:p.name, price:effPrice(p), qty }],
        delivery:numOf(($('#fd-o-delivery', page) || {}).value), assignedTo:null,
        stockTaken:true };
      db().orders.unshift(newOrder);
      const cu = ensureCustomer(newOrder);
      bumpSales(newOrder, 1);
      if (cu) { cu.orders = numOf(cu.orders) + 1; cu.lastDays = 0;
        if (!cu.district) cu.district = newOrder.district; }
      ui.orderTab = 'confirmed'; ui.desktopOrderTab = 'all';
      ui.orderQuery = ''; ui.desktopOrderQuery = ''; ui.orderView = null;
      save(); toast(t('orderCreated')); go('orders'); return;
    }
    if (d.stockDelta) {
      const p = prodById(d.stockId);
      if (p) {
        ui.stockDraft = ui.stockDraft || {};
        const cur = ui.stockDraft[p.id] !== undefined ? ui.stockDraft[p.id] : p.stock;
        const next = Math.max(0, cur + Number(d.stockDelta));
        if (next === cur) return;
        ui.stockDraft[p.id] = next;
        const numEl = document.querySelector('[data-stock-num="' + p.id + '"]');
        if (numEl) numEl.textContent = num(next);
        const minusBtn = document.querySelector('[data-stock-delta="-1"][data-stock-id="' + p.id + '"]');
        if (minusBtn) { minusBtn.disabled = next <= 0; minusBtn.style.opacity = next <= 0 ? '.35' : '1'; }
        const labEl = document.querySelector('[data-stock-label="' + p.id + '"]');
        if (labEl) labEl.textContent = next === 0 ? t('outOfStock')
          : next <= 5 ? t('lowStock') : t('inStock');
      }
      return;
    }
    if (d.stockSave) {
      const draft = ui.stockDraft || {};
      const changed = Object.keys(draft).filter(id => { const p=prodById(id); return p && draft[id] !== p.stock; });
      if (!changed.length) { toast(t('noStockChange')); return; }
      if (await askConfirm(t('saveConfirm'))) {
        changed.forEach(id => { const pr = prodById(id); pr.stock = draft[id]; syncStockNotification(pr); });
        ui.stockDraft = {}; save(); render(false); toast(t('stockSaved'));
      } else {
        ui.stockDraft = {}; render(false);
      }
      return;
    }
    if (d.couponCreate) {
      const code = (($('#fd-coupon-code', page) || {}).value || '').trim().toUpperCase();
      const value = numOf(($('#fd-coupon-value', page) || {}).value);
      const expiry = ($('#fd-coupon-expiry', page) || {}).value;
      if (!code || !value || value < 1 || value > 100) {
        toast(L('কোড ও ১–১০০% ছাড় দিন','Enter a code and 1-100% discount'), 'error'); return;
      }
      if (expiry && new Date(expiry).getTime() < Date.now() - 86400000) {
        toast(L('মেয়াদের তারিখ পেরিয়ে গেছে','Expiry date is in the past'), 'error'); return;
      }
      if (c3().coupons.some(cp => cp.code === code)) {
        toast(L('এই কোডটি আগেই আছে', 'This code already exists')); return;
      }
      c3().coupons.unshift({ id:'cp' + Date.now(), code, type:'percent', value,
        minOrder:0, used:0, limit:100, active:true,
        expiryDays:expiry ? Math.max(0, Math.round((new Date(expiry) - Date.now()) / 86400000)) : 30 });
      save(); render(false); toast(t('couponAdded')); return;
    }
    if (d.couponToggle) {
      const cp = c3().coupons.find(x => x.id === d.couponToggle);
      if (cp && !cp.active && numOf(cp.expiryDays) < 0) {
        toast(L('মেয়াদ শেষ কুপন চালু করা যাবে না','An expired coupon cannot be reactivated'), 'error');
        return;
      }
      if (cp) { cp.active = !cp.active; save(); render(false); }
      return;
    }
    if (d.couponDelete) {
      if (await askConfirm(t('confirmDeleteCoupon'), true)) {
        c3().coupons = c3().coupons.filter(x => x.id !== d.couponDelete);
        save(); render(false); toast(t('couponDeleted'));
      } return;
    }
    if (d.customerId) {
      const cu = c3().customers.find(x => x.id === d.customerId);
      if (cu) showCustomerDetail(page, cu);
      return;
    }
    if (d.inboxFilter) { ui.inboxFilter = d.inboxFilter; render(false); return; }
    if (d.incompleteConvert) {
      const x = c3().incomplete.find(v => v.id === d.incompleteConvert);
      if (x) {
        if (curPlan() === 'Free' && ordersThisMonth() >= 60) {
          toast(t('planLimitOrders')); go('plans'); return;
        }
        const ip = prodById(x.pid);
        if (!ip || ip.stock < 1) { toast(t('outOfStock'), 'error'); return; }
        const took = true;
        ip.stock -= 1; syncStockNotification(ip);
        const convOrder = { id:nextOrderId(), createdAt:Date.now(), stockTaken:took,
          customer:x.name, phone:x.phone, address:'', district:'',
          status:'pending', minsAgo:0, createdAt:Date.now(),
          items:[{ pid:x.pid, name:x.product, price:x.amount, qty:1 }],
          delivery:(c3().delivery.freeAbove && x.amount >= c3().delivery.freeAbove) ? 0 : c3().delivery.inside, assignedTo:null };
        db().orders.unshift(convOrder);
        const cu2 = ensureCustomer(convOrder);
        if (cu2) { cu2.orders = numOf(cu2.orders) + 1; cu2.lastDays = 0; }
        c3().incomplete = c3().incomplete.filter(v => v.id !== x.id);
        save(); render(false); toast(t('incompleteConverted'));
      } return;
    }
    if (d.incompleteDismiss) {
      c3().incomplete = c3().incomplete.filter(v => v.id !== d.incompleteDismiss);
      save(); render(false); toast(t('incompleteDismissed')); return;
    }
    if (d.deliverySave) {
      const dv = c3().delivery;
      const inside = numOf(($('#fd-del-inside', page) || {}).value);
      const outside = numOf(($('#fd-del-outside', page) || {}).value);
      const freeOn = ($('#fd-del-free-on', page) || {}).checked;
      const freeAbove = freeOn ? numOf(($('#fd-del-free', page) || {}).value) : 0;
      const rawVals = ['#fd-del-inside','#fd-del-outside','#fd-del-free']
        .map(sel => numOf(($(sel, page) || {}).value));
      if (rawVals.some(v => v < 0) || (freeOn && freeAbove <= 0)) {
        toast(L('চার্জ ঋণাত্মক হতে পারে না','Charges cannot be negative'), 'error'); return;
      }
      dv.inside = inside; dv.outside = outside; dv.freeAbove = freeAbove;
      dv.setByUser = true;
      save(); toast(t('deliverySaved')); return;
    }
    if (d.courierSave) {
      $$('input[type="password"]', page).forEach(i => { i.value = ''; });
      save(); toast(S.mode === 'demo' ? t('demoSimulated') : t('saved')); return;
    }
    if (d.courierAddSave) {
      const name = (($('#fd-ca-name', page) || {}).value || '').trim();
      if (!name) { toast(L('কুরিয়ারের নাম দিন','Enter courier name'), 'error'); return; }
      if (c3().couriers.some(cu => cu.name.toLowerCase() === name.toLowerCase())) {
        toast(L('এই কুরিয়ার আগেই আছে','This courier already exists'), 'error'); return;
      }
      c3().couriers.push({ id:'cu' + Date.now(), name, on:true,
        inside:Math.max(0, numOf(($('#fd-ca-inside', page) || {}).value)),
        outside:Math.max(0, numOf(($('#fd-ca-outside', page) || {}).value)),
        days:'1-3' });
      save(); toast(t('courierAdded')); go('courier'); return;
    }
    if (d.staffAddToggle) {
      const box = $('#fd-staff-add', page);
      if (box) { box.hidden = !box.hidden; if (!box.hidden) $('#fd-staff-name', box).focus(); }
      return;
    }
    if (d.staffAdd) {
      const name = (($('#fd-staff-name', page) || {}).value || '').trim();
      const phone = (($('#fd-staff-phone', page) || {}).value || '').trim();
      const srole = ($('#fd-staff-role', page) || {}).value || 'handler';
      if (!name || !phone) { toast(t('loginError'), 'error'); return; }
      const staffPhone = normalizeBdPhone(phone);
      if (!staffPhone) { toast(t('validPhone'), 'error'); return; }
      if (db().staff.some(x => normalizeBdPhone(x.phone) === staffPhone)) {
        toast(L('এই নম্বরে স্টাফ আগেই আছে','Staff with this number already exists'), 'error');
        return;
      }
      if (curPlan() === 'Premium' && db().staff.length >= 5) {
        toast(L('Premium প্ল্যানে সর্বোচ্চ ৫ জন স্টাফ', 'Premium allows up to 5 staff')); return;
      }
      db().staff.push({ id:nextStaffId(),
        name, phone:staffPhone, role:srole, demoPassword:'demo1234' });
      save(); render(false); toast(t('staffAdded')); return;
    }
    if (d.staffRole) {
      const st = db().staff.find(x => x.id === page.dataset.staffId);
      if (st) { st.role = d.staffRole; save(); render(false); }
      return;
    }
    if (d.staffSave) {
      const st = db().staff.find(x => x.id === page.dataset.staffId);
      if (st) {
        st.name = (($('#fd-st-name', page) || {}).value || st.name).trim();
        st.phone = (($('#fd-st-phone', page) || {}).value || st.phone).trim();
        st.email = (($('#fd-st-email', page) || {}).value || '').trim();
        save(); toast(t('staffUpdated'));
      } return;
    }
    if (d.staffReset) {
      const st = db().staff.find(x => x.id === page.dataset.staffId);
      const pw = 'demo' + Math.floor(1000 + Math.random() * 9000);
      if (st) { st.demoPassword = pw; save(); }
      toast(t('staffPasswordReset').replace('{p}', pw)); return;
    }
    if (d.staffRemove) {
      if (await askConfirm(t('confirmRemoveStaff'), true)) {
        db().staff = db().staff.filter(x => x.id !== page.dataset.staffId);
        save(); toast(t('staffRemoved')); go('staff');
      } return;
    }
    if (d.profileSave) {
      const fields = $$('[data-profile-field]', page);
      if (fields[0] && S.session) S.session.name = fields[0].value.trim() || S.session.name;
      if (fields[0]) db().shop.owner = fields[0].value.trim() || db().shop.owner;
      if (fields[1]) db().shop.name = fields[1].value.trim() || db().shop.name;
      if (fields[2]) c3().profile.phone = fields[2].value.trim();
      if (fields[3]) c3().profile.email = fields[3].value.trim();
      save(); render(false); toast(t('profileSaved')); return;
    }
    if (d.passwordChange) {
      const cur = ($('#fd-pw-cur', page) || {}).value || '';
      const nw = ($('#fd-pw-new', page) || {}).value || '';
      const cf = ($('#fd-pw-confirm', page) || {}).value || '';
      if (!cur) { toast(t('loginError'), 'error'); return; }
      if (nw.length < 6) { toast(t('passwordShort')); return; }
      if (nw !== cf) { toast(t('passwordMismatch')); return; }
      toast(S.mode === 'demo' ? t('demoSimulated') : t('passwordChanged')); return;
    }
    if (d.notifSave) { save(); toast(t('saved')); return; }
    if (d.sheetsOpen) {
      toast(c3().sheets.connected ? t('demoSimulated') : t('sheetsNotConnected')); return;
    }
    if (d.sheetsSync) {
      if (!c3().sheets.connected) { toast(t('sheetsNotConnected')); return; }
      c3().sheets.lastSyncMins = 0; save(); render(false); toast(t('syncDone')); return;
    }
    if (d.sheetsConnect) { toast(t('demoSimulated')); return; }
    if (d.mcpToken) { toast(t('demoSimulated')); return; }
    if (d.mcpApprove || d.mcpReject) {
      const id = d.mcpApprove || d.mcpReject;
      const dr = (c3().mcpDrafts || []).find(x => x.id === id);
      if (dr && d.mcpApprove) { const np = { id:'p' + Date.now(), sku:nextSku(),
        name:dr.name, price:dr.price, salePrice:0, stock:dr.stock,
        category:'', color:'#FFE45C', desc:'' };
        db().products.unshift(np); syncStockNotification(np); }
      c3().mcpDrafts = (c3().mcpDrafts || []).filter(x => x.id !== id);
      save(); render(false); toast(t('saved')); return;
    }
    if (d.healthRun) { toast(t('demoSimulated')); return; }
    if (d.visitorRange) { ui.visitorRange = d.visitorRange; render(false); return; }
    if (d.adminCreate) {
      const shop = (($('#fd-ac-shop', page) || {}).value || '').trim();
      const owner = (($('#fd-ac-owner', page) || {}).value || '').trim();
      const phone = (($('#fd-ac-phone', page) || {}).value || '').trim();
      const plan = ($('#fd-ac-plan', page) || {}).value || 'Free';
      if (!shop || !owner) { toast(t('loginError'), 'error'); return; }
      const id = nextShopId();
      adminClients().unshift({ id, shop, owner, phone,
        plan:PLANS[plan] ? plan : 'Free', orders:0, active:true, joinedDays:0 });
      save(); toast(t('clientCreated')); go('admin-clients'); return;
    }
    if (d.adminReset) {
      const pw = 'demo' + Math.floor(1000 + Math.random() * 9000);
      toast(t('staffPasswordReset').replace('{p}', pw)); return;
    }
    if (d.adminToggleActive) {
      const cl = adminClients().find(x => x.id === page.dataset.clientId);
      if (cl) { cl.active = !cl.active; save(); render(false);
        toast(cl.active ? t('clientActive') : t('clientPaused')); }
      return;
    }
    if (d.adminSave) {
      const cl = adminClients().find(x => x.id === page.dataset.clientId);
      if (cl) cl.note = (($('#fd-ac-note', page) || {}).value || '').trim();
      save(); toast(t('saved')); return;
    }
    if (d.adminSettingsSave) {
      c3().admin.system.announcement = (($('#fd-admin-announce', page) || {}).value || '').trim();
      save(); toast(t('saved')); return;
    }
    if (d.faqToggle) {
      const box = ds.closest('div,section,article');
      if (box) box.classList.toggle('fd-faq-open');
      return;
    }
    if (d.supportMsg) { toast(t('demoSimulated')); return; }
}

/* ---------- global events ---------- */
document.addEventListener('click', async e => {
  const bulkCheck = e.target.closest('[data-bulk-check]');
  if (bulkCheck) {
    e.preventDefault();
    const oid = bulkCheck.dataset.bulkCheck;
    if (bulkCheck.checked) ui.selectedOrders[oid] = true;
    else delete ui.selectedOrders[oid];
    render(false); return;
  }
  const orow = e.target.closest('[data-order-row]');
  if (orow && !e.target.closest('a,button')) { go('order-detail', orow.dataset.orderRow); return; }
  if (e.target.closest('[data-product-preview]')) {
    e.preventDefault();
    const nm = $('#fd-p-name'); const pr = $('#fd-p-price');
    toast(L('প্রিভিউ: ','Preview: ') + ((nm && nm.value) || L('পণ্য','Product')) + ' • ' + money(Number(pr && pr.value) || 0));
    return;
  }
  const gdel = e.target.closest('[data-gallery-delete]');
  if (gdel) { e.preventDefault(); const tile = gdel.closest('div'); if (tile) tile.remove(); const gd = c3(); gd.galleryDeletedBy = gd.galleryDeletedBy || {}; const gpid = route.param || 'add'; gd.galleryDeletedBy[gpid] = (gd.galleryDeletedBy[gpid] || 0) + 1; save(); return; }
  const up = e.target.closest('[data-img-upload]');
  if (up) { e.preventDefault(); const f = $('#fd-img-file'); if (f) f.click(); return; }
  const dtab = e.target.closest('[data-desktop-tab]');
  if (dtab) { ui.desktopOrderTab = dtab.dataset.desktopTab; if (dtab.dataset.desktopTab !== 'all') ui.orderTab = dtab.dataset.desktopTab;
    ui.selectedOrders = {}; render(false); return; }
  const arcBtn = e.target.closest('[data-arc]');
  if (arcBtn) { ui.arcOpen = false; go(arcBtn.dataset.arc); return; }
  if (e.target.id === 'fd-arc-backdrop') { ui.arcOpen = false; render(false); return; }
  if (e.target.closest('#fd-plus-btn')) {
    if (role() === 'viewer') { toast(t('noPermission', 'অনুমতি নেই')); return; }
    buzz(6); ui.arcOpen = !ui.arcOpen; render(false); return;
  }
  if (e.target.closest('#fd-demo-btn')) {
    S.mode = 'demo'; S.dbs.demo = clone(window.DEMO); ui.courierSel = undefined; ui.courierSelMode = null;
      ui.stockDraft = {}; ui.selectedOrders = {}; ui.bulkMode = false; ui.orderView = null;
    S.session = { type:'owner', name:window.DEMO.shop.owner };
    save(); startRealtime(); showSkeleton(() => go('home')); return;
  }
  if (e.target.closest('#fd-exit-demo')) {
    if (await askConfirm(t('exitDemo') + '?')) {
      S.session = null; S.mode = 'live'; ui.courierSel = undefined; ui.courierSelMode = null;
      ui.stockDraft = {}; ui.selectedOrders = {}; ui.bulkMode = false; ui.orderView = null; save(); go('login');
    } return;
  }
  const tab = e.target.closest('[data-login-tab]');
  if (tab) { ui.loginTab = tab.dataset.loginTab; render(false); return; }
  const loginSubmit = e.target.closest('[data-login-submit]');
  if (loginSubmit) {
    e.preventDefault();
    await guarded('login', loginSubmit, () => doLogin($('.fd-page'))); return;
  }
  const logoutBtn = e.target.closest('[data-logout]');
  if (logoutBtn) { e.preventDefault();
    await guarded('logout', logoutBtn, () => doLogout()); return; }
  const langBtn = e.target.closest('[data-lang]');
  if (langBtn) {
    if (S.lang !== langBtn.dataset.lang) {
      S.lang = langBtn.dataset.lang; save();
      if (S.lang === 'en') ensureEnDict().then(() => render(false));
      render(false);
    } return;
  }
  const queueLink = e.target.closest('[data-queue-tab]');
  if (queueLink) {
    e.preventDefault();
    ui.orderTab = queueLink.dataset.queueTab;
    ui.desktopOrderTab = queueLink.dataset.queueTab;
    ui.orderQuery = ''; ui.desktopOrderQuery = '';
    ui.orderView = null; ui.selectedOrders = {};
    if (route.name === 'orders') render(false); else go('orders');
    return;
  }
  const searchReset = e.target.closest('[data-search-reset]');
  if (searchReset) {
    const kind = searchReset.dataset.searchReset;
    if (kind === 'orders') { ui.orderQuery = ''; ui.orderView = null; }
    if (kind === 'desktop') { ui.desktopOrderQuery = ''; ui.desktopOrderTab = 'all'; }
    if (kind === 'products') ui.productQuery = '';
    if (kind === 'customers') ui.customerQuery = '';
    if (kind === 'global') {
      const inp2 = $('#fd-global-search');
      if (inp2) { inp2.value = ''; inp2.dispatchEvent(new Event('input')); inp2.focus(); }
      return;
    }
    render(false); return;
  }
  const orderTab = e.target.closest('[data-order-tab]');
  if (orderTab) { ui.orderTab = orderTab.dataset.orderTab; ui.desktopOrderTab = orderTab.dataset.orderTab;
    ui.selectedOrders = {}; render(false); return; }
  const notifChip = e.target.closest('[data-notif-filter]');
  if (notifChip) { ui.notifFilter = notifChip.dataset.notifFilter; render(false); return; }
  if (e.target.closest('[data-mark-all]')) {
    db().notifications.forEach(n => n.read = true); save(); render(false);
    toast(t('allRead', 'সব পঠিত হয়েছে')); return;
  }
  const notif = e.target.closest('[data-notif-id]');
  if (notif) {
    const n = db().notifications.find(x => x.id === notif.dataset.notifId);
    if (n) { n.read = true; save();
      if (n.orderId) go('order-detail', n.orderId); else render(false); }
    return;
  }
  const viewBtn = e.target.closest('[data-order-view]');
  if (viewBtn) { applyOrderView(viewBtn.dataset.orderView); return; }
  const viewDel = e.target.closest('[data-view-delete]');
  if (viewDel) {
    db().savedViews = savedViews().filter(v => v.id !== viewDel.dataset.viewDelete);
    if (ui.orderView === viewDel.dataset.viewDelete) ui.orderView = null;
    save(); render(false); toast(t('deleted')); return;
  }
  if (e.target.closest('[data-view-save-toggle]')) {
    const row = $('#fd-view-save-row');
    if (row) { row.hidden = !row.hidden;
      if (!row.hidden) { const inp = $('#fd-view-name', row); if (inp) inp.focus(); } }
    return;
  }
  if (e.target.closest('[data-view-save]')) {
    const inp = $('#fd-view-name');
    const name = ((inp && inp.value) || '').trim() ||
      statusLabel(ui.orderTab) + (ui.orderQuery ? ' • ' + ui.orderQuery : '');
    if (savedViews().some(v => v.name === name)) {
      toast(L('এই নামে ভিউ আগেই আছে','A view with this name exists'), 'error'); return;
    }
    const v = { id:'view' + Date.now(), name:name.slice(0, 40),
                tab:ui.orderTab, query:ui.orderQuery };
    savedViews().push(v); ui.orderView = v.id;
    save(); render(false);
    toast(L('ভিউ সেভ হয়েছে','View saved')); return;
  }
  if (e.target.closest('[data-bulk-toggle]')) {
    ui.bulkMode = !ui.bulkMode;
    if (!ui.bulkMode) ui.selectedOrders = {};
    render(false); return;
  }
  const bulkAct = e.target.closest('[data-bulk-action]');
  if (bulkAct) { guarded('bulk:' + bulkAct.dataset.bulkAction, bulkAct,
    () => bulkOrderAction(bulkAct.dataset.bulkAction)); return; }
  if (e.target.closest('[data-bulk-clear]')) {
    ui.selectedOrders = {}; render(false); return;
  }
  if (e.target.closest('[data-checklist-dismiss]')) {
    db().checklistDismissed = true; save(); render(false); return;
  }
  if (e.target.closest('[data-hydrate-retry]')) { render(false); return; }
  if (e.target.closest('[data-print-invoice]')) { printInvoice(); return; }
  if (e.target.closest('[data-global-search]')) { openGlobalSearch(); return; }
  const copyPhone = e.target.closest('[data-copy-phone]');
  if (copyPhone) {
    try { await navigator.clipboard.writeText(copyPhone.dataset.copyPhone); }
    catch (err) { /* clipboard unavailable: still show the number */ }
    toast(L('নম্বর কপি হয়েছে: ', 'Number copied: ') + copyPhone.dataset.copyPhone);
    return;
  }
  if (e.target.closest('[data-no-permission]')) {
    toast(t('noPermission', 'অনুমতি নেই'), 'error'); return;
  }
  const prod = e.target.closest('[data-product-id]');
  if (prod) {
    if (canManageProducts()) go('product-edit', prod.dataset.productId);
    else toast(t('noPermission', 'অনুমতি নেই'));
    return;
  }
  const act = e.target.closest('[data-order-action]');
  if (act) {
    const page = $('.fd-page');
    const o = db().orders.find(x => x.id === page.dataset.orderId);
    if (!o) return;
    const a = act.dataset.orderAction;
    if (a === 'call') {
      if (role() === 'viewer') { toast(t('noPermission', 'অনুমতি নেই'), 'error'); return; }
      location.href = 'tel:' + o.phone.replace(/[^0-9+]/g, ''); return;
    }
    if (a === 'sms') {
      if (await askConfirm(t('sendSmsConfirm', 'ক্রেতাকে SMS পাঠাবেন?')))
        toast(t('smsSent', 'SMS পাঠানো হয়েছে'));
      return;
    }
    if (role() === 'viewer') { toast(t('noPermission', 'অনুমতি নেই'), 'error'); return; }
    if (ORDER_FLOW[a] && !ORDER_FLOW[a].includes(o.status)) {
      toast(L('আগে আগের ধাপ শেষ করুন','Complete the previous step first'), 'error'); return;
    }
    const label = statusLabel(a);
    await guarded('order:' + o.id + ':' + a, act, async () => {
      if (a === 'cancelled') {
        /* destructive: keep the confirmation window */
        if (!(await askConfirm(o.customer + ' — ' + label + '?', true))) return;
        setOrderStatus(o, a); save(); render(false); toast(label);
        return;
      }
      /* reversible steps apply at once with an undo toast */
      const prev = setOrderStatus(o, a); save(); render(false);
      toast(label, { actionLabel: L('ফিরিয়ে নিন', 'Undo'), onAction: () => {
        setOrderStatus(o, prev); save(); render(false);
        toast(L('আগের অবস্থায় ফেরানো হয়েছে', 'Reverted'));
      } });
    });
    return;
  }
  /* ---------- chunk3 actions ---------- */
  const page = $('.fd-page');
  const ds = e.target.closest('[data-go-plans],[data-plan-choose],[data-plan-cycle],' +
    '[data-pay-method],[data-copy-number],[data-payment-submit],[data-report-range],' +
    '[data-chat-send],[data-chat-quick],[data-ai-send],[data-ai-quick],' +
    '[data-product-publish],[data-product-delete],[data-manual-order-create],' +
    '[data-stock-delta],[data-stock-save],[data-coupon-create],[data-coupon-toggle],[data-coupon-delete],' +
    '[data-customer-id],[data-inbox-filter],[data-incomplete-convert],' +
    '[data-incomplete-dismiss],[data-delivery-save],[data-courier-save],' +
    '[data-courier-add-save],[data-staff-add-toggle],[data-staff-add],' +
    '[data-staff-role],[data-staff-save],[data-staff-reset],[data-staff-remove],' +
    '[data-profile-save],[data-password-change],[data-notif-save],' +
    '[data-sheets-open],[data-sheets-sync],[data-sheets-connect],[data-mcp-token],' +
    '[data-mcp-approve],[data-mcp-reject],[data-health-run],[data-visitor-range],' +
    '[data-admin-create],[data-admin-reset],[data-admin-toggle-active],' +
    '[data-admin-save],[data-admin-settings-save],[data-faq-toggle],' +
    '[data-support-msg],[data-admin-login-submit]');
  if (ds) {
    const CREATE_KEYS = ['paymentSubmit','chatSend','aiSend','productPublish',
      'manualOrderCreate','stockSave','couponCreate','incompleteConvert',
      'courierAddSave','staffAdd','adminCreate','mcpApprove','adminLoginSubmit',
      'productDelete','couponDelete','staffRemove','deliverySave','courierSave',
      'profileSave','passwordChange','notifSave','staffSave','adminSave',
      'adminSettingsSave'];
    const ck = CREATE_KEYS.find(k => ds.dataset[k] !== undefined);
    if (ck) await guarded('create:' + ck, ds,
      () => handleChunk3(ds, page, e));
    else await handleChunk3(ds, page, e);
    return;
  }
  /* generic Stitch buttons: save/delete/confirm words get confirmation,
     other dead buttons give feedback instead of silence */
  const btn = e.target.closest('button');
  if (btn && !btn.closest('.fd-confirm-card') && !btn.classList.contains('pw-eye')) {
    const tx = btn.textContent.trim();
    if (/মুছে|ডিলিট|Delete|Remove/.test(tx)) {
      if (await askConfirm(L('মুছে ফেলবেন?', 'Delete this?'), true)) toast(t('deleted'));
      return;
    }
    if (/সেভ|Save|সংরক্ষণ|আপডেট করুন/.test(tx) && tx.length < 40) {
      if (await askConfirm(t('saveConfirm'))) toast(t('saved'));
      return;
    }
  }
});
document.addEventListener('change', async e => {
  if (e.target.dataset && e.target.dataset.themeToggle) {
    setTimeout(() => render(false), 0);
    buzz(10); S.theme = e.target.checked ? 'dark' : 'light';
    document.documentElement.dataset.theme = S.theme; save();
    return;
  }
  const cd = e.target.dataset || {};
  if (cd.autoTracking) {
    c3().autoTracking = e.target.checked; save();
    toast(e.target.checked ? t('ruleOn') : t('ruleOff')); return;
  }
  if (cd.smsFallback) {
    c3().smsFallback = e.target.checked; save();
    toast(e.target.checked ? t('ruleOn') : t('ruleOff')); return;
  }
  if (cd.channelToggle) {
    c3().channels[cd.channelToggle] = e.target.checked; save(); render(false);
    toast(e.target.checked ? t('ruleOn') : t('ruleOff')); return;
  }
  if (cd.autoRule) {
    const rule = c3().autoRules.find(r => r.id === cd.autoRule);
    if (rule) { rule.on = e.target.checked; save(); }
    toast(e.target.checked ? t('ruleOn') : t('ruleOff')); return;
  }
  if (cd.courierToggle) {
    const cu = c3().couriers.find(x => x.id === cd.courierToggle);
    if (cu) { cu.on = e.target.checked; save(); }
    toast(e.target.checked ? t('ruleOn') : t('ruleOff')); return;
  }
  if (cd.sheetsOpt !== undefined) {
    const sh = c3().sheets;
    sh.opts = Array.isArray(sh.opts) ? sh.opts : [true, true, true];
    sh.opts[Number(cd.sheetsOpt)] = e.target.checked;
    save(); toast(t('saved')); return;
  }
  if (cd.notifPref) {
    c3().notifPrefs[cd.notifPref] = e.target.checked; save();
    toast(t('saved')); return;
  }
  if (cd.staffPerm) {
    const st = db().staff.find(x => x.id === $('.fd-page').dataset.staffId);
    if (st) { st.perms = st.perms || {}; st.perms[cd.staffPerm] = e.target.checked; save(); }
    toast(t('saved')); return;
  }
  if (cd.adminFeature) {
    c3().admin.features[cd.adminFeature] = e.target.checked; save();
    toast(t('saved')); return;
  }
  if (cd.adminSys) {
    c3().admin.system[cd.adminSys] = e.target.checked; save();
    toast(t('saved')); return;
  }
  if (cd.chatAssign !== undefined && e.target.tagName === 'SELECT') {
    const th = currentThread();
    if (th) { th.assignedTo = e.target.value || null; save(); toast(t('saved')); }
    return;
  }
  if (cd.adminPlan !== undefined && e.target.tagName === 'SELECT') {
    const cl = adminClients().find(x => x.id === $('.fd-page').dataset.clientId);
    if (cl && PLANS[e.target.value]) { cl.plan = e.target.value; save(); toast(t('saved')); }
    return;
  }
  if (e.target.type === 'checkbox' && e.target.closest('.fd-page')) {
    toast(e.target.checked ? (t('on', 'চালু হয়েছে')) : (t('off', 'বন্ধ হয়েছে')));
  }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target;
  if (route.name === 'admin-login') {
    guarded('login', form, () => doAdminLogin($('.fd-page'))); return; }
  if (form.dataset.loginForm) {
    guarded('login', form, () => doLogin($('.fd-page'))); return; }
  const btn = form.querySelector('[data-manual-order-create],[data-product-publish]');
  if (btn) btn.click();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && ui.arcOpen) { ui.arcOpen = false; render(false); }
  if (e.key === 'Enter' && e.target.id === 'fd-chat-input') {
    const b = $('[data-chat-send]'); if (b) b.click();
  }
  if (e.key === 'Enter' && e.target.id === 'fd-ai-input') {
    const b = $('[data-ai-send]'); if (b) b.click();
  }
});
let ticking=false;
window.addEventListener('scroll',()=>{ if(ticking)return; ticking=true;
  requestAnimationFrame(()=>{ document.body.classList.toggle('fd-scrolled',window.scrollY>24); ticking=false; }); },{passive:true});
let resizeTimer, lastW = window.innerWidth;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastW) return;
  lastW = window.innerWidth;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { render(false); }, 220);
});
document.addEventListener('focusin', e => {
  const el = e.target;
  const textLike = el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' ||
    (el.tagName === 'INPUT' && ['text','search','tel','email','number','password','date',''].includes(el.type));
  if (textLike) document.body.classList.add('fd-kb');
});
document.addEventListener('focusout', () => {
  setTimeout(() => { const a=document.activeElement; const tl=a&&(a.tagName==='TEXTAREA'||a.tagName==='SELECT'||(a.tagName==='INPUT'&&['text','search','tel','email','number','password','date',''].includes(a.type))); if (!tl)
    document.body.classList.remove('fd-kb'); }, 60);
});
document.addEventListener('dragstart', e => {
  if (e.target.tagName === 'IMG') e.preventDefault();
});


/* ---------- pull-to-refresh (brand spinner) ---------- */
(function ptr(){
  const el=document.createElement('div'); el.className='fd-ptr';
  el.setAttribute('aria-hidden','true');
  el.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  document.body.appendChild(el);
  let startY=null,pull=0,refreshing=false;
  document.addEventListener('touchstart',e=>{
    if(window.scrollY<=0&&!refreshing) startY=e.touches[0].clientY; },{passive:true});
  document.addEventListener('touchmove',e=>{
    if(startY===null||refreshing) return;
    pull=Math.max(0,(e.touches[0].clientY-startY)*0.45);
    if(pull>4){ el.style.visibility='visible'; el.style.opacity=Math.min(1,pull/60);
      el.style.transform=`translate(-50%,${Math.min(pull,84)-70}px) rotate(${pull*2.4}deg)`; }
  },{passive:true});
  document.addEventListener('touchend',()=>{
    if(startY===null) return; startY=null;
    if(pull>90&&!refreshing){ refreshing=true; buzz(6);
      el.classList.add('spinning'); el.style.visibility='visible'; el.style.opacity='1';
      el.style.transform='translate(-50%,14px)';
      setTimeout(()=>{ render(false);
        el.classList.remove('spinning'); el.style.opacity='0'; el.style.visibility='hidden';
        el.style.transform='translate(-50%,-70px)'; refreshing=false; },750);
    } else { el.style.opacity='0'; el.style.visibility='hidden'; el.style.transform='translate(-50%,-70px)'; }
    pull=0;
  },{passive:true});
})();

/* ---------- realtime sync: Supabase Realtime (live) / simulated (demo) ---------- */
let rtSocket=null, rtTimer=null;
async function startRealtime(){
  stopRealtime();
  if(!S.session) return;
  if(S.mode==='demo') return; /* demo: no fabricated sync notifications */
  try{
    const r=await fetch('/api/config',{headers:{accept:'application/json'}});
    if(!r.ok) return;
    const cfg=await r.json();
    if(!cfg.supabaseUrl||!cfg.supabaseAnonKey) return;
    const token=sessionStorage.getItem('fluctuate-access-token');
    const wsUrl=cfg.supabaseUrl.replace('https://','wss://')+
      '/realtime/v1/websocket?apikey='+encodeURIComponent(cfg.supabaseAnonKey)+'&vsn=1.0.0';
    rtSocket=new WebSocket(wsUrl);
    let ref=0;
    const send=(topic,event,payload)=>rtSocket.readyState===1&&
      rtSocket.send(JSON.stringify({topic,event,payload,ref:String(++ref)}));
    rtSocket.onopen=()=>{
      ['orders','products','notifications'].forEach(table=>{
        send('realtime:public:'+table,'phx_join',{config:{broadcast:{self:false},
          presence:{key:''},postgres_changes:[{event:'*',schema:'public',table}]},
          access_token:token||cfg.supabaseAnonKey});
      });
      rtTimer=setInterval(()=>send('phoenix','heartbeat',{}),25000);
    };
    rtSocket.onmessage=ev=>{
      try{ const m=JSON.parse(ev.data);
        if(m.event==='postgres_changes'){
          toast(S.lang==='en'?'Live update received':'লাইভ আপডেট এসেছে');
          render(false);
        } }catch(e){}
    };
    rtSocket.onclose=()=>{ rtSocket=null; };
  }catch(e){ /* backend not configured yet: app keeps working locally */ }
}
function stopRealtime(){
  if(rtTimer){ clearTimeout(rtTimer); clearInterval(rtTimer); rtTimer=null; }
  if(rtSocket){ try{rtSocket.close();}catch(e){} rtSocket=null; }
}

/* ---------- boot: restore route from hash (refresh keeps page) ---------- */
(function boot() {
  const bootEl=document.createElement('div'); bootEl.className='fd-boot';
  bootEl.innerHTML='<div class="fd-boot-logo"><img src="assets/img/fs-logo.png" alt="FS"></div>'+
    '<div class="fd-boot-name">Fluctuate Dashboard</div><div class="fd-boot-bar"><i></i></div>';
  document.body.appendChild(bootEl);
  const bootStart=Date.now();
  const r = parseHash();
  if (r && routeAllowed(r.name)) route = r;
  else if (r && !ROUTE_SCREEN[r.name]) {
    route = { name:'not-found', param: r.name };
  } else if (!r && location.hash.startsWith('#/') && location.hash.length > 2) {
    route = { name:'not-found', param: location.hash.slice(2) };
  } else {
    route = { name: S.session ? 'home' : 'login', param: null };
    history.replaceState(null, '', '#/' + route.name);
  }
  render(false);
  if (S.lang === 'en') ensureEnDict().then(() => render(false));
  if (S.mode === 'live' && S.session && window.FluctuateAuth)
    window.FluctuateAuth.refresh().then(ok => { if (ok) startRealtime(); });
  startRealtime();
  const wait=Math.max(0,350-(Date.now()-bootStart));
  setTimeout(()=>{ bootEl.classList.add('done');
    setTimeout(()=>bootEl.remove(),480); },wait);
/* premium: keyboard shortcuts (desktop power users) */
document.addEventListener('keydown', e => {
  if (e.target.matches('input,textarea,select,[contenteditable]')) return;
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const map = { h:'home', o:'orders', p:'products', m:'menu', s:'settings', n:'notifications' };
  if (e.key === '/') {
    e.preventDefault();
    const inp = document.querySelector('.fd-page input[type="search"]');
    if (inp) inp.focus(); else if (S.session) openGlobalSearch();
  } else if (map[e.key.toLowerCase()] && S.session) go(map[e.key.toLowerCase()]);
  else if (e.key === '?') toast(L('শর্টকাট: H হোম • O অর্ডার • P পণ্য • M মেনু • / খুঁজুন','Shortcuts: H Home • O Orders • P Products • M Menu • / Search'));
});
})();
})();
