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
const numOf = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const money = n => '৳' + numOf(n).toLocaleString('en-IN');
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
    }
    if (v.session && !['owner','admin','staff'].includes(v.session.type)) v.session = null;
    return v;
  } catch (e) { return null; }
}
let S = load() || freshState();
if (S.mode === 'live' && S.session && S.session.type !== 'staff' &&
    !sessionStorage.getItem('fluctuate-access-token')) S.session = null;
const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} };
const db = () => S.dbs[S.mode];
const t = (k, fb) => (window.I18N[S.lang] && window.I18N[S.lang][k]) || window.I18N.bn[k] || fb || k;
const role = () => !S.session ? null : S.session.type === 'admin' ? 'admin'
  : S.session.type === 'staff' ? S.session.role : 'owner';
const isOwner = () => !!(S.session && S.session.type === 'owner');
const canManageProducts = () => ['owner','manager'].includes(role());
const prodById = id => db().products.find(p => p.id === id);
const effPrice = p => { const sp = Number(p.salePrice);
  return (Number.isFinite(sp) && sp > 0 && sp < numOf(p.price)) ? sp : numOf(p.price); };
function orderTotal(o) {
  const sub = o.items.reduce((s, it) => s + numOf(it.price) * numOf(it.qty), 0);
  return { sub, total: sub + numOf(o.delivery) };
}
function ago(mins) {
  mins = numOf(mins);
  if (S.lang === 'en') {
    if (mins < 2) return 'just now';
    if (mins < 60) return mins + ' min ago';
    if (mins < 1440) return Math.round(mins / 60) + ' hr ago';
    return Math.round(mins / 1440) + ' days ago';
  }
  if (mins < 2) return 'এইমাত্র';
  if (mins < 60) return bnDigits(mins) + ' মিনিট আগে';
  if (mins < 1440) return bnDigits(Math.round(mins / 60)) + ' ঘণ্টা আগে';
  return bnDigits(Math.round(mins / 1440)) + ' দিন আগে';
}
const unread = () => db().notifications.filter(n => !n.read).length;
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
           notifFilter:'all', arcOpen:false, planCycle:'monthly' };

function parseHash() {
  const m = location.hash.match(/^#\/([a-z0-9-]+)(?:\/(.+))?$/i);
  if (!m) return null;
  let param = null;
  try { param = m[2] ? decodeURIComponent(m[2]) : null; } catch (e) { param = m[2]; }
  return { name: m[1], param };
}
function routeAllowed(name) {
  if (name === 'screen') return !!S.session;
  if (!ROUTE_SCREEN[name]) return false;
  if (!S.session) return PREAUTH.includes(name);
  if (name.startsWith('admin') && name !== 'admin-login') return role() === 'admin';
  return true;
}
function go(name, param) {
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
  if (!r) return;
  navDir = (DEPTH[r.name] ?? 2) < (DEPTH[route.name] ?? 2) ? 'back' : 'fwd';
  route = r; ui.arcOpen = false;
  if (!routeAllowed(route.name)) {
    route = { name: S.session ? 'home' : 'login', param: null };
    history.replaceState(null, '', '#/' + route.name);
  }
  render(); window.scrollTo(0, 0);
  const bar = document.createElement('div');
  bar.className = 'route-progress'; document.body.appendChild(bar);
  setTimeout(() => bar.remove(), 600);
});

/* ---------- toast + confirmation window ---------- */
const buzz = ms => { try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {} };
function toast(msg) {
  const old = $('.fd-toast'); if (old) old.remove();
  const el = document.createElement('div');
  el.className = 'fd-toast';
  el.innerHTML = '<span class="material-symbols-outlined">check_circle</span><span>' + esc(msg) + '</span>';
  document.body.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, 2400);
}
function askConfirm(msg, danger) {
  return new Promise(resolve => {
    const o = document.createElement('div');
    o.className = 'fd-confirm-overlay';
    o.innerHTML = '<div class="fd-confirm-card" role="alertdialog" aria-modal="true">' +
      '<div class="fd-confirm-ico"><span class="material-symbols-outlined">help</span></div>' +
      '<h3>' + esc(t('areYouSure', 'আপনি কি নিশ্চিত?')) + '</h3><p>' + esc(msg) + '</p>' +
      '<div class="fd-confirm-row"><button class="fd-btn-ghost fd-no">' + esc(t('noCancel', 'না, বাতিল')) +
      '</button><button class="' + (danger ? 'fd-btn-danger' : 'fd-btn-yellow') + ' fd-yes">' +
      esc(t('yesConfirm', 'হ্যাঁ, নিশ্চিত')) + '</button></div></div>';
    document.body.appendChild(o);
    let settled = false;
    const done = v => { if (settled) return; settled = true; if (v) buzz([12,40,18]);
      document.removeEventListener('keydown', onKey);
      o.classList.add('closing'); setTimeout(() => o.remove(), 170); resolve(v); };
    const onKey = e => { if (e.key === 'Escape') done(false); if (e.key === 'Enter') done(true); };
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
    setTimeout(() => { o.remove(); if (done) done(); }, 230); }, 520);
}

/* ---------- English: Stitch dictionary + i18n pairs ---------- */
const EN_KEYS = Object.keys(window.EN_DICT || {}).sort((a, b) => b.length - a.length);
function toEn(s) {
  let out = s;
  for (const k of EN_KEYS) if (out.includes(k)) out = out.split(k).join(window.EN_DICT[k]);
  return enDigits(out);
}
function translateDom(root) {
  if (S.lang !== 'en') return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    if (/[\u0980-\u09FF]/.test(n.nodeValue) &&
        !(n.parentElement && n.parentElement.classList.contains('material-symbols-outlined')))
      n.nodeValue = toEn(n.nodeValue);
  }
  $$('[placeholder],[aria-label],[title]', root).forEach(el => {
    for (const a of ['placeholder','aria-label','title']) {
      const v = el.getAttribute(a);
      if (v && /[\u0980-\u09FF]/.test(v)) el.setAttribute(a, toEn(v));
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
  if (!S.session || PREAUTH.includes(route.name)) return '';
  if (window.innerWidth >= 1024 && ['home','orders','products','product-edit'].includes(route.name)) return '';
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
    if (S.theme === 'dark') return 'home_dashboard_dark';
    if (db().shop.plan === 'Free' && S.mode === 'live') return 'free_plan_home';
    return 'home_dashboard';
  }
  if (wide && route.name === 'orders') return 'desktop_orders';
  if (wide && route.name === 'products') return 'desktop_products';
  if (wide && route.name === 'product-edit') return 'desktop_product_edit_woocommerce';
  return ROUTE_SCREEN[route.name] || 'home_dashboard';
}

/* ---------- hydration: wire db data onto Stitch markup ---------- */
function setText(el, v) { if (el) el.textContent = v; }
function findByText(root, txt) {
  return $$('*', root).find(e => e.children.length === 0 && e.textContent.trim() === txt);
}
function replaceText(root, from, to) {
  const el = findByText(root, from); if (el) el.textContent = to; return el;
}
function headerBadge(root) {
  /* small demo badge in fixed slot before bell; bell/profile never shift */
  const bell = $$('a', root).find(a => a.getAttribute('href') === '#/notifications');
  if (!bell || !bell.parentElement) return;
  const slot = document.createElement('span');
  slot.className = 'fd-demo-slot';
  if (S.mode === 'demo') slot.innerHTML = '<span class="fd-demo-badge">' +
    esc(S.lang === 'en' ? 'DEMO' : 'ডেমো') + '</span>';
  bell.parentElement.insertBefore(slot, bell);
  const badge = bell.querySelector('span.absolute, span[class*="absolute"]');
  if (badge) {
    const n = unread();
    badge.textContent = S.lang === 'en' ? String(n) : bnDigits(n);
    badge.style.display = n ? '' : 'none';
  }
}
function scopedOrders() {
  let list = db().orders.slice();
  if (role() === 'handler') list = list.filter(o => o.assignedTo === S.session.staffId || !o.assignedTo);
  return list;
}
const STATUS_BN = { pending:'পেন্ডিং', confirmed:'কনফার্মড', shipped:'শিপড',
                    delivered:'ডেলিভার্ড', cancelled:'বাতিল' };
const statusLabel = st => S.lang === 'en'
  ? st[0].toUpperCase() + st.slice(1) : STATUS_BN[st];

function hydrateHome(root) {
  const d = db(), orders = scopedOrders();
  const sales = orders.filter(o => ['confirmed','shipped','delivered'].includes(o.status))
    .reduce((s, o) => s + orderTotal(o).total, 0);
  replaceText(root, 'আরোহী ফ্যাশন', d.shop.name);
  replaceText(root, '৳48,250', money(sales));
  replaceText(root, '36', String(orders.length));
  replaceText(root, '12', String(orders.filter(o => o.status === 'pending').length));
  replaceText(root, '8', String(orders.filter(o => o.status === 'pending').length));
  replaceText(root, '1,284', numOf(d.shop.websiteUsers).toLocaleString('en-IN'));
  const growth = $$('*', root).find(e => e.children.length === 0 &&
    e.textContent.includes('গতকালের'));
  if (growth) growth.textContent = S.lang === 'en'
    ? '+' + numOf(d.shop.salesGrowth) + '% vs yesterday'
    : 'গতকালের চেয়ে +' + bnDigits(numOf(d.shop.salesGrowth)) + '% বেশি';
  const newUsers = $$('*', root).find(e => e.children.length === 0 &&
    e.textContent.includes('আজ নতুন'));
  if (newUsers) newUsers.textContent = S.lang === 'en'
    ? 'New today: ' + numOf(d.shop.newUsersToday)
    : 'আজ নতুন: ' + bnDigits(numOf(d.shop.newUsersToday)) + ' জন';
  /* recent orders: clone Stitch cards */
  const cards = $$('a[href="#/order-detail"]', root);
  if (cards.length && cards[0].parentElement) {
    const wrap = cards[0].parentElement, proto = cards[0].cloneNode(true);
    cards.forEach(c => c.remove());
    const recent = orders.slice(0, 3);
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
      if (spans[1]) spans[1].textContent = (o.items[0] ? o.items[0].name : '') + ' • ' + ago(o.minsAgo);
      if (spans[2]) spans[2].textContent = money(orderTotal(o).total);
      if (spans[3]) spans[3].textContent = statusLabel(o.status);
      wrap.appendChild(c);
    });
  }
}
function hydrateOrders(root) {
  const d = db();
  const sub = $$('*', root).find(e => e.children.length === 0 &&
    e.textContent.includes('আজ মোট'));
  if (sub) sub.textContent = S.lang === 'en'
    ? scopedOrders().length + ' orders today'
    : 'আজ মোট ' + bnDigits(scopedOrders().length) + 'টি অর্ডার';
  /* search box (Stitch orders_search_filter pattern) above tabs */
  const tabs = $$('button', root).filter(b => ['পেন্ডিং','কনফার্মড','শিপড']
    .includes(b.textContent.trim()));
  tabs.forEach(b => {
    const st = { 'পেন্ডিং':'pending', 'কনফার্মড':'confirmed', 'শিপড':'shipped' }[b.textContent.trim()];
    b.dataset.orderTab = st;
    const on = ui.orderTab === st;
    b.className = b.className.replace(/bg-light-primary text-light-on-primary|text-light-on-surface-variant/g, '').trim() +
      (on ? ' bg-light-primary text-light-on-primary' : ' text-light-on-surface-variant');
  });
  const panel = $('#panel-pending', root) || $$('a[href="#/order-detail"]', root)[0]?.parentElement;
  if (!panel) return;
  const proto = ($$('a[href="#/order-detail"]', root)[0] || panel.firstElementChild);
  if (!proto) return;
  const protoClone = proto.cloneNode(true);
  let list = scopedOrders().filter(o => o.status === ui.orderTab ||
    (ui.orderTab === 'shipped' && o.status === 'delivered'));
  if (ui.orderQuery) {
    const q = ui.orderQuery.toLowerCase(), qd = q.replace(/[^0-9]/g, '');
    list = scopedOrders().filter(o => o.customer.toLowerCase().includes(q) ||
      o.id.toLowerCase().includes(q) ||
      (qd && o.phone.replace(/[^0-9]/g, '').includes(qd)));
  }
  panel.innerHTML = '';
  if (!list.length) {
    panel.innerHTML = '<p class="font-body text-body-md text-light-on-surface-variant text-center py-gutter-xl">' +
      esc(ui.orderQuery ? t('noResults') : t('noOrders')) + '</p>';
  }
  list.forEach(o => {
    const c = protoClone.cloneNode(true);
    c.href = '#/order-detail/' + encodeURIComponent(o.id);
    const spans = $$('span', c).filter(e => e.children.length === 0);
    if (spans[0]) spans[0].textContent = o.customer;
    if (spans[1]) spans[1].textContent = money(orderTotal(o).total);
    if (spans[2]) spans[2].textContent = maskPhone(o.phone);
    if (spans[3]) spans[3].textContent = ago(o.minsAgo);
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
    inp.addEventListener('input', () => {
      ui.orderQuery = inp.value;
      const pos = inp.selectionStart;
      render(false);
      const again = $('#fd-order-search');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    });
  }
}
function hydrateOrderDetail(root) {
  const o = db().orders.find(x => x.id === route.param) || scopedOrders()[0];
  if (!o) return;
  const tot = orderTotal(o);
  replaceText(root, 'সাবিনা ইয়াসমিন', o.customer);
  replaceText(root, 'সাবিনা ইয়াসমিন', o.customer);
  $$('*', root).forEach(e => {
    if (e.children.length) return;
    const tx = e.textContent.trim();
    if (/^01711-234567$/.test(tx)) e.textContent = maskPhone(o.phone);
    if ((tx.includes('উত্তরা') || tx.includes('ধানমন্ডি')) && tx.length < 80) e.textContent = maskPhone(o.address + ', ' + o.district);
    if (tx.includes('প্রিমিয়াম কটন পাঞ্জাবি') && o.items[0]) e.textContent = o.items[0].name;
    if (tx === '৳1,350' && o.items[0]) e.textContent = money(o.items[0].price);
    if (tx === '৳100') e.textContent = money(o.delivery);
    if (/^#?FL-2048$/.test(tx) || tx === 'FD-1042') e.textContent = '#' + o.id;
  });
  /* action buttons by label */
  $$('button, a', root).forEach(b => {
    const tx = b.textContent.trim();
    if (tx.includes('কনফার্ম করুন')) b.dataset.orderAction = 'confirmed';
    else if (tx.includes('শিপ করুন')) b.dataset.orderAction = 'shipped';
    else if (tx.includes('SMS')) b.dataset.orderAction = 'sms';
    else if (tx.includes('কল')) b.dataset.orderAction = 'call';
    else if (tx.includes('বাতিল')) b.dataset.orderAction = 'cancelled';
  });
  const statusEl = $$('*', root).find(e => e.children.length === 0 &&
    ['পেন্ডিং','কনফার্মড','শিপড'].includes(e.textContent.trim()));
  if (statusEl) statusEl.textContent = statusLabel(o.status);
  root.dataset.orderId = o.id;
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
  if (!list.length) wrap.insertAdjacentHTML('beforeend',
    '<p class="font-body text-body-md text-light-on-surface-variant text-center py-gutter-xl">' +
    esc(t('noProducts')) + '</p>');
  list.forEach(p => {
    const c = proto.cloneNode(true);
    c.style.cursor = 'pointer';
    c.dataset.productId = p.id;
    const h = $('h2', c); if (h) h.textContent = p.name;
    const img = $('img', c); if (img) img.alt = p.name;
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
    inp.addEventListener('input', () => {
      ui.productQuery = inp.value;
      const pos = inp.selectionStart;
      render(false);
      const again = $('#fd-product-search');
      if (again) { again.focus(); again.setSelectionRange(pos, pos); }
    });
  }
}
function hydrateNotifications(root) {
  const chips = $$('button', root).filter(b =>
    ['সব','অর্ডার','মেসেজ','সিস্টেম'].includes(b.textContent.trim()));
  chips.forEach(b => b.dataset.notifFilter =
    { 'সব':'all','অর্ডার':'order','মেসেজ':'message','সিস্টেম':'system' }[b.textContent.trim()]);
  const markAll = $$('button, a', root).find(b => b.textContent.includes('সব পঠিত'));
  if (markAll) markAll.dataset.markAll = '1';
  const unreadEl = $$('*', root).find(e => e.children.length === 0 &&
    e.textContent.includes('অপঠিত'));
  if (unreadEl) unreadEl.textContent = S.lang === 'en'
    ? unread() + ' unread' : bnDigits(unread()) + 'টি অপঠিত';
  const main = $('main', root);
  if (!main) return;
  const sections = $$('section', main);
  const protoItem = sections[0] && $$(':scope > *', sections[0])
    .find(e => e.textContent.includes('নতুন অর্ডার'));
  if (!protoItem) return;
  const proto = protoItem.cloneNode(true);
  sections.forEach(s => s.remove());
  let list = db().notifications.slice();
  if (ui.notifFilter !== 'all') list = list.filter(n =>
    ui.notifFilter === 'order' ? ['order','confirm'].includes(n.type)
    : n.type === ui.notifFilter);
  const sec = document.createElement('section');
  sec.className = 'flex flex-col gap-gutter-sm';
  if (!list.length) sec.innerHTML =
    '<p class="font-body text-body-md text-light-on-surface-variant text-center py-gutter-xl">' +
    esc(t('noNotifications', 'কোনো নোটিফিকেশন নেই')) + '</p>';
  const ICONS = { order:'shopping_bag', confirm:'phone_callback', stock:'inventory_2',
                  message:'chat', system:'campaign' };
  list.forEach(n => {
    const c = proto.cloneNode(true);
    c.style.cursor = 'pointer'; c.dataset.notifId = n.id;
    if (n.read) c.style.opacity = '.55';
    const ico = $('.material-symbols-outlined', c);
    if (ico) ico.textContent = ICONS[n.type] || 'notifications';
    const texts = $$('*', c).filter(e => e.children.length === 0 &&
      !e.classList.contains('material-symbols-outlined'));
    if (texts[0]) texts[0].textContent = n.title;
    if (texts[1]) texts[1].textContent = maskPhone(n.body);
    if (texts[2]) texts[2].textContent = ago(n.minsAgo);
    sec.appendChild(c);
  });
  main.appendChild(sec);
}
function hydrateLogin(root) {
  /* clear Stitch sample credentials */
  $$('input', root).forEach(inp => { inp.value = ''; });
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
  replaceText(root, 'তানভীর হাসান', S.session ? S.session.name : db().shop.owner);
  replaceText(root, 'আরোহী ফ্যাশন', db().shop.name);
  $$('*', root).forEach(e => {
    if (e.children.length === 0 && e.textContent.includes('SHOP-4021'))
      e.textContent = e.textContent.replace('SHOP-4021', db().shop.id);
    if (e.children.length === 0 && e.textContent.trim() === 'Basic Hub')
      e.textContent = db().shop.plan + ' Hub';
  });
  const langBtns = $$('button', root).filter(b =>
    ['বাংলা','English'].includes(b.textContent.trim()));
  langBtns.forEach(b => b.dataset.lang = b.textContent.trim() === 'English' ? 'en' : 'bn');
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
  replaceText(root, 'তানভীর হাসান', S.session ? S.session.name : db().shop.owner);
  $$('*', root).forEach(e => {
    if (e.children.length) return;
    if (e.textContent.includes('আরোহী ফ্যাশন'))
      e.textContent = e.textContent.replace('আরোহী ফ্যাশন', db().shop.name);
    if (e.textContent.includes('SHOP-4021'))
      e.textContent = e.textContent.replace('SHOP-4021', db().shop.id);
    if (e.textContent.includes('Premium প্ল্যান'))
      e.textContent = db().shop.plan + ' প্ল্যান • সক্রিয়';
  });
  const logout = $$('button, a', root).find(b => b.textContent.includes('লগআউট'));
  if (logout) { logout.dataset.logout = '1'; logout.removeAttribute('href'); }
}
function hydrateGeneric(root) {
  /* password eye toggle on every password field */
  $$('input[type="password"]', root).forEach(inp => {
    if (inp.dataset.eye) return; inp.dataset.eye = '1';
    inp.style.paddingRight = '52px';
    const wrap = inp.parentElement;
    if (getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
    const eye = document.createElement('button');
    eye.type = 'button'; eye.className = 'pw-eye';
    eye.setAttribute('aria-label', 'Show password');
    eye.innerHTML = '<span class="material-symbols-outlined">visibility</span>';
    eye.onclick = e => {
      e.preventDefault();
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      eye.firstChild.textContent = show ? 'visibility_off' : 'visibility';
    };
    wrap.appendChild(eye);
  });
  /* viewer: mask phones everywhere */
  if (role() === 'viewer') {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (/01[0-9]{3}-[0-9]{6}/.test(n.nodeValue)) n.nodeValue = maskPhone(n.nodeValue);
    }
  }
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
  app.innerHTML = '<div class="fd-page' + (animate && !firstRender
    ? ' page-enter-' + navDir : '') + '">' + tpl + '</div>' + navHtml();
  const root = $('.fd-page', app);
  root.dataset.screen = screen;
  /* hydrate by route */
  try {
    if (route.name === 'login' || route.name === 'admin-login') hydrateLogin(root);
    else if (route.name === 'home') hydrateHome(root);
    else if (route.name === 'orders') hydrateOrders(root);
    else if (route.name === 'order-detail') hydrateOrderDetail(root);
    else if (route.name === 'products') hydrateProducts(root);
    else if (route.name === 'notifications') hydrateNotifications(root);
    else if (route.name === 'settings') hydrateSettings(root);
    else if (route.name === 'menu') hydrateProfile(root);
  } catch (e) { /* Stitch markup stays usable even if a binder misses */ }
  headerBadge(root);
  hydrateGeneric(root);
  translateDom(app);
  document.title = (window.STITCH_TITLES[screen] || 'Fluctuate') + ' — Fluctuate Dashboard';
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
async function doLogin(root) {
  const inputs = $$('input', root);
  const idVal = (inputs[0] ? inputs[0].value : '').trim();
  const pass = inputs[1] ? inputs[1].value : '';
  if (ui.loginTab === 'staff') {
    const staff = db().staff.find(s => s.id === idVal || s.phone === idVal) ||
      (S.mode === 'demo' ? null : window.DEMO.staff.find(s => s.id === idVal || s.phone === idVal));
    if (!staff || !pass) { toast(t('loginError')); return; }
    if (S.mode !== 'demo') { S.mode = 'demo'; S.dbs.demo = clone(window.DEMO); }
    S.session = { type:'staff', name:staff.name, role:staff.role, staffId:staff.id };
    save(); startRealtime(); showSkeleton(() => go('home'));
    return;
  }
  if (!idVal || !pass) { toast(t('loginError')); return; }
  /* owner: real Supabase auth when backend configured */
  try {
    const user = await window.FluctuateAuth.signIn(idVal, pass);
    const prof = await window.FluctuateAuth.profile(user.id);
    if (!prof) { window.FluctuateAuth.signOut(); toast(t('loginError')); return; }
    S.mode = 'live';
    S.session = prof.role === 'admin'
      ? { type:'admin', name:prof.full_name || 'Admin' }
      : { type:'owner', name:prof.full_name || db().shop.owner };
    save(); showSkeleton(() => go(prof.role === 'admin' ? 'admin' : 'home'));
  } catch (e) {
    toast(S.lang === 'en' ? 'Login failed. Check ID and password, or use Demo Mode.'
                           : 'লগইন হয়নি। আইডি ও পাসওয়ার্ড দেখুন, অথবা ডেমো মোডে ঢুকুন।');
  }
}
async function doLogout() {
  if (!(await askConfirm(t('logoutConfirm', 'লগআউট করবেন?'), true))) return;
  if (window.FluctuateAuth) window.FluctuateAuth.signOut();
  stopRealtime(); S.session = null;
  if (S.mode === 'demo') S.mode = 'live';
  save(); go('login');
}

/* ---------- global events ---------- */
document.addEventListener('click', async e => {
  const arcBtn = e.target.closest('[data-arc]');
  if (arcBtn) { ui.arcOpen = false; go(arcBtn.dataset.arc); return; }
  if (e.target.id === 'fd-arc-backdrop') { ui.arcOpen = false; render(false); return; }
  if (e.target.closest('#fd-plus-btn')) {
    if (role() === 'viewer') { toast(t('noPermission', 'অনুমতি নেই')); return; }
    buzz(6); ui.arcOpen = !ui.arcOpen; render(false); return;
  }
  if (e.target.closest('#fd-demo-btn')) {
    S.mode = 'demo'; S.dbs.demo = clone(window.DEMO);
    S.session = { type:'owner', name:window.DEMO.shop.owner };
    save(); startRealtime(); showSkeleton(() => go('home')); return;
  }
  if (e.target.closest('#fd-exit-demo')) {
    if (await askConfirm(t('exitDemo') + '?')) {
      S.session = null; S.mode = 'live'; save(); go('login');
    } return;
  }
  const tab = e.target.closest('[data-login-tab]');
  if (tab) { ui.loginTab = tab.dataset.loginTab; render(false); return; }
  if (e.target.closest('[data-login-submit]')) {
    e.preventDefault(); doLogin($('.fd-page')); return;
  }
  if (e.target.closest('[data-logout]')) { e.preventDefault(); doLogout(); return; }
  const langBtn = e.target.closest('[data-lang]');
  if (langBtn) {
    if (S.lang !== langBtn.dataset.lang) {
      S.lang = langBtn.dataset.lang; save(); render(false);
      toast(S.lang === 'en' ? 'Language: English' : 'ভাষা: বাংলা');
    } return;
  }
  const orderTab = e.target.closest('[data-order-tab]');
  if (orderTab) { ui.orderTab = orderTab.dataset.orderTab; render(false); return; }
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
    if (a === 'call') { toast((t('calling', 'কল করা হচ্ছে')) + ' ' + maskPhone(o.phone)); return; }
    if (a === 'sms') {
      if (await askConfirm(t('sendSmsConfirm', 'ক্রেতাকে SMS পাঠাবেন?')))
        toast(t('smsSent', 'SMS পাঠানো হয়েছে'));
      return;
    }
    const label = statusLabel(a);
    if (!(await askConfirm(o.customer + ' — ' + label + '?', a === 'cancelled'))) return;
    if (a === 'cancelled' && o.status !== 'cancelled')
      o.items.forEach(it => { const p = prodById(it.pid); if (p) p.stock += numOf(it.qty); });
    o.status = a; save(); render(false);
    toast(label + ' ✓'.replace(' ✓',''));
    return;
  }
  /* generic Stitch buttons: save/delete/confirm words get confirmation,
     other dead buttons give feedback instead of silence */
  const btn = e.target.closest('button');
  if (btn && !btn.closest('.fd-confirm-card') && !btn.classList.contains('pw-eye')) {
    const tx = btn.textContent.trim();
    if (/মুছে|ডিলিট|Delete|Remove/.test(tx)) {
      if (await askConfirm(tx + '?', true)) toast(t('deleted', 'মুছে ফেলা হয়েছে'));
      return;
    }
    if (/সেভ|Save|সংরক্ষণ|আপডেট করুন|যোগ করুন|Add|তৈরি/.test(tx) && tx.length < 40) {
      if (await askConfirm(tx + '?')) toast(t('saved', 'সেভ হয়েছে'));
      return;
    }
  }
});
document.addEventListener('change', async e => {
  if (e.target.dataset && e.target.dataset.themeToggle) {
    buzz(10); S.theme = e.target.checked ? 'dark' : 'light';
    save(); render(false);
    toast(S.theme === 'dark' ? (t('darkMode', 'ডার্ক মোড')) : (t('lightMode', 'লাইট মোড')));
    return;
  }
  if (e.target.type === 'checkbox' && e.target.closest('.fd-page')) {
    toast(e.target.checked ? (t('on', 'চালু হয়েছে')) : (t('off', 'বন্ধ হয়েছে')));
  }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const form = e.target;
  if (form.dataset.loginForm) { doLogin($('.fd-page')); return; }
  askConfirm(t('saveConfirm', 'পরিবর্তন সেভ করবেন?')).then(ok => {
    if (ok) toast(t('saved', 'সেভ হয়েছে'));
  });
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && ui.arcOpen) { ui.arcOpen = false; render(false); }
});
let ticking=false;
window.addEventListener('scroll',()=>{ if(ticking)return; ticking=true;
  requestAnimationFrame(()=>{ document.body.classList.toggle('fd-scrolled',window.scrollY>24); ticking=false; }); },{passive:true});
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { render(false); }, 220);
});


/* ---------- pull-to-refresh (brand spinner) ---------- */
(function ptr(){
  const el=document.createElement('div'); el.className='fd-ptr';
  el.innerHTML='<span class="material-symbols-outlined">sync</span>';
  document.body.appendChild(el);
  let startY=null,pull=0,refreshing=false;
  document.addEventListener('touchstart',e=>{
    if(window.scrollY<=0&&!refreshing) startY=e.touches[0].clientY; },{passive:true});
  document.addEventListener('touchmove',e=>{
    if(startY===null||refreshing) return;
    pull=Math.max(0,(e.touches[0].clientY-startY)*0.45);
    if(pull>4){ el.style.opacity=Math.min(1,pull/60);
      el.style.transform=`translate(-50%,${Math.min(pull,84)-70}px) rotate(${pull*2.4}deg)`; }
  },{passive:true});
  document.addEventListener('touchend',()=>{
    if(startY===null) return; startY=null;
    if(pull>64&&!refreshing){ refreshing=true; buzz(6);
      el.classList.add('spinning'); el.style.opacity='1';
      el.style.transform='translate(-50%,14px)';
      setTimeout(()=>{ render(false); toast(t('refreshed','রিফ্রেশ হয়েছে'));
        el.classList.remove('spinning'); el.style.opacity='0';
        el.style.transform='translate(-50%,-70px)'; refreshing=false; },750);
    } else { el.style.opacity='0'; el.style.transform='translate(-50%,-70px)'; }
    pull=0;
  },{passive:true});
})();

/* ---------- realtime sync: Supabase Realtime (live) / simulated (demo) ---------- */
let rtSocket=null, rtTimer=null;
async function startRealtime(){
  stopRealtime();
  if(!S.session) return;
  if(S.mode==='demo'){
    /* simulated live sync so demo feels alive */
    rtTimer=setTimeout(function tick(){
      if(S.mode!=='demo'||!S.session) return;
      const n={id:'rt'+Date.now(),type:'order',title:'FD-'+(1043+Math.floor(Math.random()*40)),
        body:S.lang==='en'?'New order received (demo sync)':'নতুন অর্ডার এসেছে (ডেমো সিঙ্ক)',
        minsAgo:0,read:false,orderId:null};
      db().notifications.unshift(n); save();
      toast(n.body); if(route.name==='notifications'||route.name==='home') render(false);
      rtTimer=setTimeout(tick,120000);
    },90000);
    return;
  }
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
  else {
    route = { name: S.session ? 'home' : 'login', param: null };
    history.replaceState(null, '', '#/' + route.name);
  }
  render(false);
  startRealtime();
  const wait=Math.max(0,650-(Date.now()-bootStart));
  setTimeout(()=>{ bootEl.classList.add('done');
    setTimeout(()=>bootEl.remove(),480); },wait);
})();
})();
