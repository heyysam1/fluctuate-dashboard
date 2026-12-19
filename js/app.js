/* Fluctuate Dashboard — app logic.
   Static single-page application. Data layer: js/data.js (DEMO / EMPTY),
   persisted to localStorage. Later: replace loadDb/saveDb with Supabase,
   views become Next.js routes — shapes stay the same. */
(function () {
'use strict';
const $ = (s, el) => (el || document).querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const money = n => '৳' + (Number.isFinite(Number(n)) ? Number(n) : 0).toLocaleString('en-IN');
const numOf = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
/* B7: only plain hex colours may reach a style attribute. */
const safeColor = c => /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(String(c || '')) ? String(c) : '#FFE45C';

/* ---------- filled icons (no thin-stroke) ---------- */
const I = {
  home: '<svg viewBox="0 0 24 24"><path d="M12 3l9 8h-3v9a1 1 0 0 1-1 1h-4v-6H11v6H7a1 1 0 0 1-1-1v-9H3z"/></svg>',
  orders: '<svg viewBox="0 0 24 24"><path d="M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm8 1.5V8h4.5zM8 12h8v2H8zm0 4h5v2H8z"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path d="M12 2l9 4.5v11L12 22l-9-4.5v-11zm0 2.3L5.2 7.7 12 11l6.8-3.3zM5 9.6v6.2l6 3v-6.2zm14 0l-6 3v6.2l6-3z"/></svg>',
  grid: '<svg viewBox="0 0 24 24"><path d="M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M12 22a2.5 2.5 0 0 0 2.5-2.5h-5A2.5 2.5 0 0 0 12 22zm7-6v1H5v-1l2-2v-5a5 5 0 0 1 4-4.9V4a1 1 0 0 1 2 0v.1a5 5 0 0 1 4 4.9v5z"/></svg>',
  search: '<svg viewBox="0 0 24 24"><path d="M15.5 14h-.8l-.3-.3a6.5 6.5 0 1 0-.7.7l.3.3v.8L20 21.5 21.5 20zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7-1.4-1.4L13.2 12 7.6 6.4z"/></svg>',
  bag: '<svg viewBox="0 0 24 24"><path d="M6 7V6a6 6 0 1 1 12 0v1h3l-1.2 13.1A2 2 0 0 1 17.8 22H6.2a2 2 0 0 1-2-1.9L3 7zm2 0h8V6a4 4 0 1 0-8 0z"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14z"/><path d="M13 7h-2v6l5 3 1-1.7-4-2.4z"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><path d="M6.6 10.8a15.9 15.9 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.24 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z"/></svg>',
  sms: '<svg viewBox="0 0 24 24"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2zM7 11H5V9h2zm4 0H9V9h2zm4 0h-2V9h2zm4 0h-2V9h2z"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M20 2H4a2 2 0 0 0-2 2v18l4-4h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2z"/></svg>',
  chart: '<svg viewBox="0 0 24 24"><path d="M4 20V10h3v10zm6.5 0V4h3v16zM17 20v-7h3v7z"/></svg>',
  users: '<svg viewBox="0 0 24 24"><path d="M16 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4zm-8 1a3.5 3.5 0 1 0-3.4-4A5.5 5.5 0 0 1 8 12zM16 13c-2.7 0-8 1.3-8 4v3h16v-3c0-2.7-5.3-4-8-4zM6.2 13.2C3.9 13.7 0 15 0 17.5V20h6v-3c0-1.5.1-2.8.2-3.8z" transform="scale(.92)"/></svg>',
  store: '<svg viewBox="0 0 24 24"><path d="M20 4H4v2h16zm1 10v-2l-1.5-6.5A1 1 0 0 0 18.5 5h-13A1 1 0 0 0 4.5 5.5L3 12v2a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0zM5 20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.1a5 5 0 0 1-4-1.9 5 5 0 0 1-6 0 5 5 0 0 1-4 1.9z"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><path d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 8V7a3 3 0 1 1 6 0v3zm3 4a2 2 0 0 1 1 3.7V20h-2v-2.3A2 2 0 0 1 12 14z"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/></svg>',
  wallet: '<svg viewBox="0 0 24 24"><path d="M21 7H5a1 1 0 0 1 0-2h14V3H5a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h16a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1zm-4 7a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/></svg>',
  truck: '<svg viewBox="0 0 24 24"><path d="M20 8h-3V4H3a1 1 0 0 0-1 1v11h2a3 3 0 0 0 6 0h4a3 3 0 0 0 6 0h2v-5l-2-3zM7 18.5A1.5 1.5 0 1 1 8.5 17 1.5 1.5 0 0 1 7 18.5zm10 0A1.5 1.5 0 1 1 18.5 17 1.5 1.5 0 0 1 17 18.5zM17 12V9.5h2.5L21 12z"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13 2L4 14h6l-1 8 9-12h-6z"/></svg>',
  ticket: '<svg viewBox="0 0 24 24"><path d="M22 10V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v4a2 2 0 0 1 0 4v4a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-4a2 2 0 0 1 0-4zm-9 7.5h-2v-2h2zm0-4.5h-2V11h2zm0-4.5h-2v-2h2z"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><path d="M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-1.7-1L14.9 3h-4l-.4 2.6a7.6 7.6 0 0 0-1.7 1l-2.4-1-2 3.4L6.4 11a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.6 7.6 0 0 0 1.7-1l2.4 1 2-3.4zM12 15.5A3.5 3.5 0 1 1 15.5 12 3.5 3.5 0 0 1 12 15.5z"/></svg>',
  help: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 17h-2v-2h2zm2.1-7.7c-.6.5-1.1.8-1.1 1.7h-2v-.5c0-1.7 1.3-2.4 2-3a1.8 1.8 0 1 0-3.1-1.2H8.8A3.8 3.8 0 1 1 15.1 11.3z"/></svg>',
  crown: '<svg viewBox="0 0 24 24"><path d="M3 18h18l-1.5-9L14 13l-2-6-2 6-5.5-4zM4 20h16v2H4z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M12 4.5C7 4.5 2.7 7.6 1 12c1.7 4.4 6 7.5 11 7.5s9.3-3.1 11-7.5c-1.7-4.4-6-7.5-11-7.5zm0 12.5a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24"><path d="M3.3 2.3L2 3.6l3.1 3.1C3.9 8.3 2.5 10 1 12c1.7 4.4 6 7.5 11 7.5 1.9 0 3.7-.4 5.3-1.2l2.7 2.7 1.3-1.3zM12 17a5 5 0 0 1-4.9-4L9.4 10.7A3 3 0 0 0 12 15c.4 0 .8-.1 1.2-.2l2 2A7.6 7.6 0 0 1 12 17zm7.6-5c-.3.9-.8 1.7-1.4 2.5l-2-2A3 3 0 0 0 12 9c-.4 0-.8.1-1.2.2l-2-2C9.3 6.8 10.6 6.5 12 6.5c3.5 0 6.4 2.2 7.6 5.5zM12 4.5c-1.4 0-2.8.3-4.1.8l-2-2C7.6 2.5 9.7 2 12 2c5 0 9.3 3.1 11 7.5-.5 1.3-1.2 2.5-2.1 3.6l-2.4-2.4c.2-.4.3-.9.4-1.3C17.7 6.6 15 4.5 12 4.5z" transform="scale(.96)"/></svg>',
  user: '<svg viewBox="0 0 24 24"><path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5zm0 2c-3.3 0-10 1.7-10 5v3h20v-3c0-3.3-6.7-5-10-5z"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5zm-1.2 13.6l6-6-1.4-1.4-4.6 4.6-2.2-2.2-1.4 1.4z"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><path d="M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm8 1.5V8h4.5zM8 12h8v2H8zm0 4h8v2H8z"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm7 6h-3a15.6 15.6 0 0 0-1.3-3.3A8 8 0 0 1 19 8zM12 4a14 14 0 0 1 1.9 4h-3.8A14 14 0 0 1 12 4zM4.3 14a8.2 8.2 0 0 1 0-4h3.4a16.5 16.5 0 0 0 0 4zm.7 2h3c.3 1.2.7 2.3 1.3 3.3A8 8 0 0 1 5 16zm3-8H5a8 8 0 0 1 4.3-3.3A15.6 15.6 0 0 0 8 8zm4 12a14 14 0 0 1-1.9-4h3.8A14 14 0 0 1 12 20zm2.3-6H9.7a14.5 14.5 0 0 1 0-4h4.6a14.5 14.5 0 0 1 0 4zm.4 5.3c.6-1 1-2.1 1.3-3.3h3a8 8 0 0 1-4.3 3.3zm1.3-5.3a16.5 16.5 0 0 0 0-4h3.4a8.2 8.2 0 0 1 0 4z"/></svg>',
  sync: '<svg viewBox="0 0 24 24"><path d="M12 5V1L6 7l6 6V9a5 5 0 1 1-5 5H5a7 7 0 1 0 7-9z"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8zm7 11l.9 3.1L23 17l-3.1.9L19 21l-.9-3.1L15 17l3.1-.9zM5 15l.7 2.3L8 18l-2.3.7L5 21l-.7-2.3L2 18l2.3-.7z"/></svg>',
  sheet: '<svg viewBox="0 0 24 24"><path d="M5 2h14a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zm2 4v4h4V6zm6 0v4h4V6zM7 12v4h4v-4zm6 0v4h4v-4zM7 18v2h10v-2z"/></svg>',
  send: '<svg viewBox="0 0 24 24"><path d="M2 21l21-9L2 3v7l15 2-15 2z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M9 3h6l1 2h5v2H3V5h5zm-3 6h12l-1 13H7zM9 11v8h2v-8zm4 0v8h2v-8z"/></svg>',
  pencil: '<svg viewBox="0 0 24 24"><path d="M3 17.3V21h3.7L17.9 9.8l-3.7-3.7zM20.7 7a2.1 2.1 0 0 0 0-3l-.7-.7a2.1 2.1 0 0 0-3 0l-1.4 1.4 3.7 3.7z"/></svg>',
  tag: '<svg viewBox="0 0 24 24"><path d="M21.4 11.6l-9-9A2 2 0 0 0 11 2H4a2 2 0 0 0-2 2v7a2 2 0 0 0 .6 1.4l9 9a2 2 0 0 0 2.8 0l7-7a2 2 0 0 0 0-2.8zM6.5 8A1.5 1.5 0 1 1 8 6.5 1.5 1.5 0 0 1 6.5 8z"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.7-10-9.3C.4 8.6 2.3 5 5.7 5c2 0 3.4 1.1 4.3 2.4h4C15 6.1 16.3 5 18.3 5c3.4 0 5.3 3.6 3.7 6.7C19.5 16.3 12 21 12 21z" transform="scale(.95) translate(.6,.4)"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/></svg>',
  exit: '<svg viewBox="0 0 24 24"><path d="M17 7l-1.4 1.4L18.2 11H8v2h10.2l-2.6 2.6L17 17l5-5zM4 5h8V3H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8v-2H4z"/></svg>'
};

/* ---------- state ---------- */
const LS = 'fluctuate_dashboard_v1';
let S = load() || { lang: 'bn', theme: 'light', session: null, mode: 'live', dbs: { demo: clone(window.DEMO), live: clone(window.EMPTY) } };
function load() { try { const v = JSON.parse(localStorage.getItem(LS));
    const okDb = d => d && d.shop && typeof d.shop.name === 'string' && typeof d.shop.owner === 'string'
      && typeof d.shop.plan === 'string' && typeof d.shop.websiteUsers === 'number'
      && typeof d.shop.newUsersToday === 'number' && typeof d.shop.salesGrowth === 'number'
      && Array.isArray(d.orders) && Array.isArray(d.products) && Array.isArray(d.notifications)
      && d.orders.every(o => o && o.id && typeof o.customer === 'string' && typeof o.phone === 'string'
        && ['pending','confirmed','shipped','delivered','cancelled'].includes(o.status)
        && Array.isArray(o.items) && o.items.every(it => it && typeof it.qty === 'number'))
      && d.products.every(p => p && p.id && typeof p.name === 'string' && typeof p.category === 'string'
        && typeof p.price === 'number' && typeof p.stock === 'number'
        && (p.salePrice === undefined || (typeof p.salePrice === 'number' && Number.isFinite(p.salePrice))))
      && d.notifications.every(n => n && n.id && typeof n.title === 'string');
    const okC3 = d => !d.c3 || (typeof d.c3 === 'object'
      && ['customers','coupons','autoRules','autoLog','couriers','shipments','threads','incomplete','sales7','sales30','aiChat']
           .every(k => Array.isArray(d.c3[k]) && d.c3[k].every(x => x === null || typeof x !== 'object' || !Array.isArray(x)))
      && d.c3.threads.every(th => th && Array.isArray(th.messages))
      && d.c3.autoLog.every(l => l && typeof l.status === 'string')
      && d.c3.autoRules.every(r => r && typeof r.on === 'boolean')
      && d.c3.couriers.every(cr => cr && typeof cr.on === 'boolean')
      && d.c3.coupons.every(cp => cp && typeof cp.active === 'boolean')
      && ['delivery','notifPrefs','subscription','visitors','sheets','health','profile','admin']
           .every(k => d.c3[k] && typeof d.c3[k] === 'object' && !Array.isArray(d.c3[k]))
      && Array.isArray(d.c3.subscription.invoices) && Array.isArray(d.c3.admin.clients)
      && d.c3.admin.features && typeof d.c3.admin.features === 'object'
      && d.c3.admin.system && typeof d.c3.admin.system === 'object'
      && Array.isArray(d.c3.visitors.sources) && Array.isArray(d.c3.visitors.daily)
      && Array.isArray(d.c3.sheets.log) && Array.isArray(d.c3.health.checks));
    const ok = v && v.dbs && okDb(v.dbs.demo) && okDb(v.dbs.live) && okC3(v.dbs.demo) && okC3(v.dbs.live)
      && Array.isArray(v.dbs.demo.staff) && Array.isArray(v.dbs.live.staff)
      && ['bn','en'].includes(v.lang) && ['light','dark'].includes(v.theme)
      && ['demo','live'].includes(v.mode)
      && (!v.session || (v.session.type === 'owner' && v.session.name)
        || (v.session.type === 'admin' && v.session.name)
        || (v.session.type === 'staff' && v.session.name && ['handler','manager','viewer'].includes(v.session.role)));
    if (ok) { /* neutral live identity: older builds seeded demo names into EMPTY */
              if (v.dbs.live.shop.name === 'আরোহী ফ্যাশন') v.dbs.live.shop.name = 'আপনার দোকান';
              if (v.dbs.live.shop.owner === 'আরিফুল ইসলাম') v.dbs.live.shop.owner = 'মালিক';
              if (!v.dbs.demo.c3) v.dbs.demo.c3 = clone(window.DEMO.c3);
              if (!v.dbs.live.c3) v.dbs.live.c3 = clone(window.EMPTY.c3); }
    return ok ? v : null; } catch (e) { return null; } }
function save() { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} }
const db = () => S.dbs[S.mode];
const t = k => (window.I18N[S.lang] && window.I18N[S.lang][k]) || window.I18N.bn[k] || k;
if (S.mode === 'live' && S.session && !sessionStorage.getItem('fluctuate-access-token')) S.session = null;
let route = { name: S.session ? 'home' : 'login', param: null };
let navDir='fwd'; const DEPTH={home:0,orders:1,products:1,menu:1,notifications:2,settings:2,'order-detail':2,'product-edit':2,'order-add':2,'product-add':2,stock:2};
const defaultUi = () => ({ loginTab: 'owner', orderTab: 'pending', orderQuery: '', productQuery: '', notifFilter: 'all', arcOpen: false,
  custQuery: '', inboxFilter: 'all', reportRange: '7d', planCycle: 'monthly', payMethod: 'bkash', payPlan: null, faqOpen: -1, catQuery: '' });
let ui = defaultUi();

function applyPrefs() {
  document.documentElement.dataset.theme = S.theme;
  document.documentElement.lang = S.lang;
  document.title = 'Fluctuate Dashboard';
}
function toast(msg) {
  const old = $('.toast'); if (old) old.remove();
  const el = document.createElement('div');
  el.className = 'toast'; el.innerHTML = I.check + '<span>' + esc(msg) + '</span>';
  document.body.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 320); }, 2600);
}
function go(name, param) {
  if (!routeAllowed(name)) { toast(routeDenyMsg(name)); return; }
  navDir = (DEPTH[name]??2) < (DEPTH[route.name]??2) ? 'back' : 'fwd';
  route = { name, param: param || null }; ui.arcOpen = false; render(); window.scrollTo(0, 0);
  const bar=document.createElement('div'); bar.className='route-progress'; document.body.appendChild(bar);
  setTimeout(()=>bar.remove(),650);
}
function showSkeleton(done){
  const o=document.createElement('div'); o.className='skeleton-overlay';
  o.innerHTML='<div class="sk-hero"></div><div class="sk-row"><div class="sk-card"></div><div class="sk-card"></div></div><div class="sk-line"></div><div class="sk-line short"></div>';
  document.body.appendChild(o);
  setTimeout(()=>{o.classList.add('done'); setTimeout(()=>{o.remove(); done&&done();},220);},520);
}

/* ---------- derived data ---------- */
const prodById = id => db().products.find(p => p.id === id);
const effPrice = p => { const sp = Number(p.salePrice); return (Number.isFinite(sp) && sp > 0 && sp < numOf(p.price)) ? sp : p.price; };
function orderTotal(o) {
  const sub = o.items.reduce((s, it) => { const p = prodById(it.pid); const price = it.price != null ? it.price : (p ? effPrice(p) : 0); return s + price * it.qty; }, 0);
  return { sub, total: sub + (o.delivery || 0) };
}
function ago(mins) { mins = numOf(mins);
  if (mins < 2) return t('justNow');
  if (mins < 60) return mins + ' ' + t('minutesAgo');
  if (mins < 1440) return Math.round(mins / 60) + ' ' + t('hoursAgo');
  return Math.round(mins / 1440) + ' ' + t('daysAgo');
}
const unread = () => db().notifications.filter(n => !n.read).length;
const isStaff = () => S.session && S.session.type === 'staff';
const role = () => !S.session ? null : S.session.type === 'admin' ? 'admin'
  : S.session.type === 'staff' ? S.session.role : 'owner';
const canAct = () => ['owner', 'manager', 'handler'].includes(role());
/* Viewer PII mask: hide any phone-like digit run in free text (automation
   log targets, notification bodies) before it reaches the DOM. */
const maskPhones = v => String(v ?? '').replace(/\+?[0-9][0-9\- ]{6,}[0-9]/g, '01•••-••••••');
const viewerText = v => role() === 'viewer' ? maskPhones(v) : String(v ?? '');
const canManageProducts = () => role() === 'owner' || role() === 'manager';
const isOwner = () => !!(S.session && S.session.type === 'owner');

/* ---------- shared chrome ---------- */
function bellBtn() {
  if (!S.session) return '';
  const u = unread();
  return `<button class="icon-btn hdr-bell" data-act="go" data-to="notifications" aria-label="${t('notifications')}">${I.bell}${u ? `<span class="badge-dot">${u}</span>` : ''}</button>`;
}
function avatarBtn() {
  if (!S.session) return '';
  const name = isStaff() || S.session.type === 'admin' ? S.session.name : db().shop.owner;
  const to = S.session.type === 'admin' ? 'admin-settings' : 'settings';
  return `<button class="avatar hdr-avatar" data-act="go" data-to="${to}" aria-label="${t('settings')}">${esc((name || 'F').trim()[0])}</button>`;
}
/* Fixed header action slots: demo slot always reserved (same width with/without
   the badge) so bell + profile never shift. */
function headerActions() {
  const demo = (S.mode === 'demo' && S.session && S.session.type !== 'admin')
    ? `<button class="demo-badge" data-act="go" data-to="settings" title="${t('demoMode')}">${t('demoMode')}</button>`
    : (S.session && S.session.type === 'admin')
      ? `<button class="demo-badge" data-act="go" data-to="admin-settings" title="${t('liveMode')}">${t('liveMode')}</button>`
      : `<span class="demo-badge demo-badge-empty" aria-hidden="true"></span>`;
  return `<div class="hdr-actions"><span class="demo-slot">${demo}</span>${bellBtn()}${avatarBtn()}</div>`;
}
function homeTopbar() {
  return `<div class="topbar">
    <div class="fs-badge"><img src="assets/img/fs-logo.png" alt="FS"></div>
    <div class="topbar-title"><div class="brand-small">Fluctuate Dashboard</div><div class="shop-name">${esc(db().shop.name)}</div></div>
    ${headerActions()}
  </div>`;
}
function pageTopbar(title, sub, backTo) {
  return `<div class="topbar">
    ${backTo ? `<button class="back-btn" data-act="go" data-to="${backTo}" aria-label="${t('back')}">${I.back}</button>` : ''}
    <div class="topbar-title"><div class="page-title">${esc(title)}</div>${sub ? `<div class="page-sub">${esc(sub)}</div>` : ''}</div>
    ${headerActions()}
  </div>`;
}
/* Password field with in-field eye toggle (all password fields use this). */
function pwField(label, name, value, autocomplete) {
  return `<div class="field"><label>${esc(label)}</label>
    <div class="input-wrap pw-wrap">${I.lock}<input name="${name}" type="password" value="${esc(value || '')}" autocomplete="${autocomplete || 'current-password'}">
    <button type="button" class="pw-eye" data-act="pw-toggle" aria-label="${t('showPassword')}" aria-pressed="false">${I.eye}</button></div></div>`;
}
function bottomNav(active) {
  const r = role();
  let items;
  if (S.session && S.session.type === 'admin')
    items = [['admin', I.home, t('adminDashboardShort')], ['admin-clients', I.users, t('clients')], null, ['admin-settings', I.gear, t('settings')], ['logout-nav', I.exit, t('logout')]];
  else if (r === 'handler')
    items = [['home', I.home, t('home')], ['orders', I.orders, t('orders')], null, ['inbox', I.chat, t('messages')], ['settings', I.users, t('profile')]];
  else if (r === 'viewer')
    items = [['home', I.home, t('home')], ['orders', I.orders, t('orders')], null, ['products', I.box, t('products')], ['settings', I.users, t('profile')]];
  else
    items = [['home', I.home, t('home')], ['orders', I.orders, t('orders')], null, ['products', I.box, t('products')], ['menu', I.grid, t('menu')]];
  const html = items.map(it => {
    if (!it) {
      if (S.session && S.session.type === 'admin')
        return `<button class="nav-plus" data-act="go" data-to="admin-create" aria-label="${t('createClient')}">${I.plus}</button>`;
      return canAct() ? `<button class="nav-plus ${ui.arcOpen ? 'open' : ''}" data-act="arc" aria-label="${t('addProduct')}">${I.plus}</button>`
        : `<button class="nav-plus" style="opacity:.45;box-shadow:none" aria-label="${t('readOnly')}">${I.plus}</button>`;
    }
    const [to, icon, label] = it;
    const isActive = active === to || (to === 'menu' && !['home','orders','products'].includes(active));
    if (to === 'logout-nav') return `<button class="nav-item" data-act="logout">${icon}<span>${label}</span></button>`;
    return `<button class="nav-item ${isActive ? 'active' : ''}" data-act="go" data-to="${to}">${icon}<span>${label}</span></button>`;
  }).join('');
  let arc = '';
  if (ui.arcOpen) {
    arc = `<div class="arc-backdrop" data-act="arc-close"></div>
    <div class="arc-wrap">
      ${canManageProducts() ? `<button class="arc-item pos-1" data-act="go" data-to="product-add"><span class="arc-circle" style="background:var(--yellow)">${I.box}</span><span class="arc-label">${t('addProduct')}</span></button>` : ''}
      <button class="arc-item pos-2" data-act="go" data-to="order-add"><span class="arc-circle" style="background:var(--black);color:var(--yellow)">${I.orders}</span><span class="arc-label">${t('addOrder')}</span></button>
      ${canManageProducts() ? `<button class="arc-item pos-3" data-act="go" data-to="stock"><span class="arc-circle" style="background:var(--surface);color:var(--text)">${I.chart}</span><span class="arc-label">${t('updateStock')}</span></button>` : ''}
    </div>`;
  }
  return arc + `<nav class="bottom-nav"><span class="nav-indicator" aria-hidden="true"></span>${html}</nav>`;
}
function emptyState(icon, title, sub) {
  return `<div class="empty"><div class="e-ico">${icon}</div><h3>${esc(title)}</h3><p>${esc(sub)}</p></div>`;
}
function statusChip(st) { return `<span class="status ${st}">${t(st)}</span>`; }
function orderCard(o, showStatus) {
  const { total } = orderTotal(o);
  const first = o.items[0] ? (o.items[0].name || (prodById(o.items[0].pid) || {}).name) : null;
  return `<button class="list-card" data-act="order" data-id="${esc(o.id)}">
    <div class="list-top">
      <div><div class="list-name">${esc(o.customer)}</div>
      <div class="list-sub">${esc(first || '')}${o.items.length > 1 ? ' +' + (o.items.length - 1) : ''} • ${ago(o.minsAgo)}</div>
      <div class="list-sub">${role() === 'viewer' ? t('phoneHidden') : esc(o.phone)} • ${esc(o.id)}</div></div>
      <div style="text-align:right"><div class="list-amount">${money(total)}</div>
      ${showStatus ? '<div style="margin-top:6px">' + statusChip(o.status) + '</div>' : `<div class="list-sub">${ago(o.minsAgo)}</div>`}</div>
    </div></button>`;
}

/* ---------- views: login ---------- */
function viewLogin() {
  const staff = ui.loginTab === 'staff';
  return `<div class="login-wrap">
    <div class="login-head">
      <div class="fs-badge lg"><img src="assets/img/fs-logo.png" alt="FS"></div>
      <h1>Fluctuate Dashboard</h1><p>${t('tagline')}</p>
    </div>
    <div class="login-card">
      <div class="seg">
        <button class="${!staff ? 'active' : ''}" data-act="login-tab" data-tab="owner">${t('ownerLogin')}</button>
        <button class="${staff ? 'active' : ''}" data-act="login-tab" data-tab="staff">${t('staffLogin')}</button>
      </div>
      <h2>${staff ? t('staffLoginTitle') : t('shopLogin')}</h2>
      <p class="sub">${staff ? t('staffLoginSub') : t('shopLoginSub')}</p>
      <form id="login-form">
        <div class="field"><label>${t('shopId')}</label>
          <div class="input-wrap">${I.store}<input name="shop" type="email" placeholder="you@shop.com" autocomplete="username" required></div></div>
        ${staff ? `<div class="field"><label>${t('staffId')}</label>
          <div class="input-wrap">${I.users}<input name="staff" placeholder="STF-01" autocomplete="username"></div></div>` : ''}
        ${pwField(t('password'), 'pass', '')}
        <button type="button" class="forgot" data-act="go" data-to="forgot">${t('forgot')}</button>
        <button class="btn btn-black" type="submit">${t('loginBtn')} ${I.back.replace('<svg', '<svg style="transform:rotate(180deg)"')}</button>
      </form>
      <div style="display:flex;align-items:center;gap:14px;margin:20px 0 16px;color:var(--muted);font-size:13px;font-weight:600">
        <span style="flex:1;height:1px;background:var(--outline)"></span>${t('or')}<span style="flex:1;height:1px;background:var(--outline)"></span>
      </div>
      <button class="btn btn-yellow" data-act="enter-demo">${I.play} ${t('enterDemo')}</button>
      <p class="demo-eyebrow">${t('demoNote')}${staff ? ' ' + t('staffNote') : ''}<br>${t('demoAuthNote')}</p>
    </div>
    <div class="login-foot">${t('support')}: <b>09612-880044</b><br>
      <button data-act="legal" data-k="privacy">${t('privacy')}</button> •
      <button data-act="legal" data-k="terms">${t('terms')}</button> •
      <button data-act="legal" data-k="refund">${t('refund')}</button> •
      <button data-act="go" data-to="admin-login">${t('adminPanel')}</button>
    </div>
  </div>`;
}

/* ---------- views: home ---------- */
function viewHome() {
  if (isAdmin()) return viewAdmin();
  if (isStaff()) return viewStaffHome();
  const d = db();
  const pending = d.orders.filter(o => o.status === 'pending');
  const sales = d.orders.filter(o => ['confirmed','shipped','delivered'].includes(o.status)).reduce((s, o) => s + orderTotal(o).total, 0);
  const low = d.products.filter(p => p.stock <= 5);
  const recent = [...d.orders].sort((a, b) => a.minsAgo - b.minsAgo).slice(0, 3);
  return `<div class="page home-page">${homeTopbar()}<div class="home-top"><div class="hero">
      <div class="hero-label">${t('todaySales')}</div>
      <div class="hero-num">${money(sales)}</div>
      <div class="hero-note">↗ ${t('vsYesterday')} +${d.shop.salesGrowth}% ${t('more')}</div>
      <div class="hero-ico">${I.wallet}</div>
    </div>
    <div class="stat-row">
      <button class="stat-card" data-act="go" data-to="orders"><div class="s-label">${t('todayOrders')}<span class="s-ico" style="background:var(--surface-c)">${I.bag}</span></div><div class="s-num">${d.orders.length}</div></button>
      <button class="stat-card" data-act="orders-tab" data-tab="pending"><div class="s-label">${t('pendingOrders')}<span class="s-ico" style="background:var(--warning-bg);color:var(--warning)">${I.clock}</span></div><div class="s-num">${pending.length}</div></button>
    </div>
    <div class="grid-2"><button class="row-card" data-act="orders-tab" data-tab="pending">
      <span class="row-ico" style="background:var(--warning-bg);color:var(--warning)">${I.phone}</span>
      <span><span class="r-title">${t('confirmPending')}</span><br><span class="r-sub">${t('confirmPendingSub')}</span></span>
      <span class="r-end r-big">${pending.length}</span>
    </button>
    <button class="row-card" data-act="go" data-to="visitors">
      <span class="row-ico" style="background:var(--yellow);color:#000">${I.users}</span>
      <span><span class="r-title">${t('websiteUsers')}</span><br><span class="r-sub">${t('newToday')}: ${d.shop.newUsersToday}</span></span>
      <span class="r-end r-big">${d.shop.websiteUsers.toLocaleString('en-IN')} <span style="color:var(--muted);font-size:16px">›</span></span>
    </button>
    ${low.length ? `<button class="row-card" data-act="go" data-to="stock">
      <span class="row-ico" style="background:var(--error-bg);color:var(--error)">${I.box}</span>
      <span><span class="r-title">${t('lowStock')}</span><br><span class="r-sub">${t('lowStockSub').replace('{n}', low.length)}</span></span>
      <span class="r-end r-big" style="color:var(--error)">${low.length}</span>
    </button>` : ''}
    </div></div><div class="section-head"><h2>${t('recentOrders')}</h2><button data-act="go" data-to="orders">${t('seeAll')}</button></div>
    <div class="grid-2">${recent.length ? recent.map(o => orderCard(o, true)).join('') : emptyState(I.orders, t('noOrders'), t('noOrdersSub'))}</div>
  </div>${bottomNav('home')}`;
}
function viewStaffHome() {
  const d = db(); const r = role();
  const roleName = r === 'manager' ? t('roleManager') : r === 'viewer' ? t('roleViewer') : t('roleHandler');
  let list = d.orders.filter(o => o.status === 'pending' || o.status === 'confirmed');
  if (r === 'handler') list = list.filter(o => o.assignedTo === S.session.id || o.status === 'pending');
  list = [...list].sort((a, b) => a.minsAgo - b.minsAgo);
  return `<div class="page">${homeTopbar()}
    <div style="margin-bottom:16px"><span class="plan-band">${roleName}</span>
      <div class="page-title" style="margin-top:10px">${esc(S.session.name)}</div>
      <div class="page-sub">${t('staffHomeSub')}${r === 'viewer' ? ' • ' + t('readOnly') : ''}</div></div>
    <div class="stat-row">
      <div class="stat-card"><div class="s-label">${t('assignedOrders')}</div><div class="s-num">${list.length}</div></div>
      <div class="stat-card"><div class="s-label">${t('pendingOrders')}</div><div class="s-num">${list.filter(o => o.status === 'pending').length}</div></div>
    </div>
    <div class="section-head"><h2>${t('newOrders')}</h2><button data-act="go" data-to="orders">${t('seeAll')}</button></div>
    ${list.length ? list.slice(0, 5).map(o => orderCard(o, true)).join('') : emptyState(I.orders, t('noOrders'), t('noOrdersSub'))}
  </div>${bottomNav('home')}`;
}

/* ---------- views: orders ---------- */
function scopedOrders() {
  let list = [...db().orders].sort((a, b) => a.minsAgo - b.minsAgo);
  if (role() === 'handler') list = list.filter(o => o.assignedTo === S.session.id || o.status === 'pending');
  return list;
}
function filteredOrders() {
  let list = scopedOrders();
  const q = ui.orderQuery.trim().toLowerCase();
  if (q) {
    const digits = q.replace(/\D/g, '');
    list = list.filter(o => o.customer.toLowerCase().includes(q) || o.id.toLowerCase().includes(q) ||
      (digits && role() !== 'viewer' && o.phone.replace(/\D/g, '').includes(digits)));
  } else if (ui.orderTab !== 'all') list = list.filter(o => o.status === ui.orderTab);
  return list;
}
function viewOrders() {
  const tabs = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'all'];
  const list = filteredOrders();
  return `<div class="page">${pageTopbar(t('ordersTitle'), t('ordersSub').replace('{n}', scopedOrders().length))}
    <div class="search-box">${I.search}<input id="order-search" placeholder="${t('searchOrders')}" value="${esc(ui.orderQuery)}"></div>
    <div class="chip-row">${tabs.map(tb => `<button class="chip ${ui.orderTab === tb ? 'active' : ''}" data-act="orders-tab" data-tab="${tb}">${t(tb)}</button>`).join('')}</div>
    <div id="order-list">${list.length ? list.map(o => orderCard(o, false)).join('')
      : (ui.orderQuery ? emptyState(I.search, t('noResults'), t('noResultsSub')) : emptyState(I.orders, t('noOrders'), t('noOrdersSub')))}</div>
  </div>${bottomNav('orders')}`;
}
function viewOrderDetail(id) {
  const o = db().orders.find(x => x.id === id);
  if (!o) return viewOrders();
  const { sub, total } = orderTotal(o);
  const steps = [['statusPlaced', true], ['statusConfirmed', ['confirmed', 'shipped', 'delivered'].includes(o.status)],
    ['statusShipped', ['shipped', 'delivered'].includes(o.status)], ['statusDelivered', o.status === 'delivered']];
  const phoneHidden = role() === 'viewer';
  let actions = '';
  if (canAct() && o.status === 'pending') actions = `<button class="btn btn-yellow" data-act="order-status" data-id="${esc(o.id)}" data-st="confirmed">${I.check} ${t('confirmOrder')}</button>`;
  else if (canAct() && o.status === 'confirmed') actions = `<button class="btn btn-yellow" data-act="order-status" data-id="${esc(o.id)}" data-st="shipped">${I.truck} ${t('shipOrder')}</button>`;
  else if (canAct() && o.status === 'shipped') actions = `<button class="btn btn-yellow" data-act="order-status" data-id="${esc(o.id)}" data-st="delivered">${I.check} ${t('deliverOrder')}</button>`;
  return `<div class="page">${pageTopbar(t('orderDetail'), o.id, 'orders')}
    <div class="form-card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
        <div class="list-name" style="font-size:19px">${esc(o.customer)}</div>${statusChip(o.status)}</div>
      <div class="kv"><span class="k">${t('phone')}</span><span class="v">${phoneHidden ? t('phoneHidden') : esc(o.phone)}</span></div>
      <div class="kv"><span class="k">${t('address')}</span><span class="v">${phoneHidden ? t('phoneHidden') : esc(o.address)}</span></div>
      <div class="kv"><span class="k">${t('district')}</span><span class="v">${esc(o.district)}</span></div>
      <div class="kv"><span class="k">${t('placedAt')}</span><span class="v">${ago(o.minsAgo)}</span></div>
      <div class="kv"><span class="k">${t('paymentMethod')}</span><span class="v">${t('cashOnDelivery')}</span></div>
      ${!phoneHidden ? `<div class="btn-row" style="margin-top:16px">
        <button class="btn btn-ghost" data-act="call" data-phone="${esc(o.phone)}">${I.phone} ${t('call')}</button>
        <button class="btn btn-ghost" data-act="sms" data-phone="${esc(o.phone)}">${I.sms} ${t('sms')}</button></div>` : ''}
    </div>
    <div class="form-card"><h3>${t('items')}</h3>
      ${o.items.map(it => { const p = prodById(it.pid); const nm = it.name || (p && p.name) || '—';
        const pr = it.price != null ? it.price : (p ? effPrice(p) : 0);
        return `<div class="kv"><span class="k" style="color:var(--text);font-weight:700">${esc(nm)} × ${numOf(it.qty)}</span><span class="v">${money(pr * it.qty)}</span></div>`; }).join('')}
      <div class="kv"><span class="k">${t('subtotal')}</span><span class="v">${money(sub)}</span></div>
      <div class="kv"><span class="k">${t('deliveryCharge')}</span><span class="v">${money(o.delivery)}</span></div>
      <div class="kv" style="font-size:17px"><span class="k" style="color:var(--text)">${t('total')}</span><span class="v">${money(total)}</span></div>
    </div>
    <div class="form-card"><h3>${t('orderStatus')}</h3>
      <div class="timeline">${o.status === 'cancelled'
        ? `<div class="tl-item done"><div class="tl-t">${t('cancelled')}</div><div class="tl-s">${ago(o.minsAgo)}</div></div>`
        : steps.map(([k, done]) => `<div class="tl-item ${done ? 'done' : 'dim'}"><div class="tl-t">${t(k)}</div><div class="tl-s">${done ? ago(o.minsAgo) : t('waiting')}</div></div>`).join('')}
      </div></div>
    ${actions}
    ${canAct() && ['pending', 'confirmed'].includes(o.status) ? `<button class="btn btn-danger" style="margin-top:12px" data-act="order-status" data-id="${esc(o.id)}" data-st="cancelled">${t('cancelOrder')}</button>` : ''}
  </div>${bottomNav('orders')}`;
}
function viewOrderAdd() {
  const prods = db().products;
  return `<div class="page">${pageTopbar(t('manualOrder'), '', 'orders')}
    ${prods.length ? `<form id="order-add-form" class="form-card">
      <div class="field"><label>${t('customerName')}</label><div class="input-wrap"><input name="customer" required></div></div>
      <div class="field"><label>${t('phone')}</label><div class="input-wrap"><input name="phone" required placeholder="01XXXXXXXXX"></div></div>
      <div class="field"><label>${t('address')}</label><div class="input-wrap"><input name="address"></div></div>
      <div class="field"><label>${t('district')}</label><div class="input-wrap"><input name="district" value="${S.lang === 'en' ? 'Dhaka' : 'ঢাকা'}"></div></div>
      <div class="field"><label>${t('selectProduct')}</label><div class="input-wrap"><select name="pid">
        ${prods.map(p => `<option value="${esc(p.id)}">${esc(p.name)} — ${money(effPrice(p))}</option>`).join('')}</select></div></div>
      <div class="field"><label>${t('quantity')}</label>
        <div class="stepper"><button type="button" data-act="step" data-d="-1">−</button>
        <span class="step-val" id="qty-val">1</span>
        <button type="button" data-act="step" data-d="1">+</button></div></div>
      <button class="btn btn-black" type="submit">${t('createOrder')}</button>
    </form>` : emptyState(I.box, t('noProducts'), t('noProductsSub'))}
  </div>${bottomNav('orders')}`;
}

/* ---------- views: products ---------- */
function productCard(p) {
  const stockHtml = p.stock === 0 ? `<span class="stock-low">${t('outOfStock')}</span>`
    : p.stock <= 5 ? `<span class="stock-low">${t('inStock')} ${numOf(p.stock)} ${t('stockLeft')}</span>`
    : `<span class="stock-ok">${t('inStock')} ${numOf(p.stock)}</span>`;
  return `<button class="list-card" data-act="product" data-id="${esc(p.id)}">
    <div style="display:flex;gap:14px;align-items:center">
      <span class="prod-thumb" style="background:${safeColor(p.color)}">${esc(p.name.trim()[0] || 'P')}</span>
      <span style="flex:1;min-width:0"><span class="list-name">${esc(p.name)}</span>
      <span class="list-sub" style="display:block">${esc(p.category)} • ${stockHtml}</span></span>
      <span style="text-align:right"><span class="list-amount">${money(effPrice(p))}</span>
      ${effPrice(p) < numOf(p.price) ? `<span class="list-sub old-price" style="display:block">${money(p.price)}</span>` : ''}</span>
    </div></button>`;
}
function viewProducts() {
  const q = ui.productQuery.trim().toLowerCase();
  let list = db().products;
  if (q) list = list.filter(p => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
  return `<div class="page">${pageTopbar(t('productsTitle'), t('productsSub').replace('{n}', db().products.length))}
    <div class="search-box">${I.search}<input id="product-search" placeholder="${t('searchProducts')}" value="${esc(ui.productQuery)}"></div>
    <div id="product-list">${list.length ? list.map(productCard).join('')
      : (q ? emptyState(I.search, t('noResults'), t('noResultsSub')) : emptyState(I.box, t('noProducts'), t('noProductsSub')))}</div>
  </div>${bottomNav('products')}`;
}
function productForm(p) {
  const isNew = !p;
  p = p || { name: '', price: '', salePrice: '', stock: 10, category: S.lang === 'en' ? 'Clothing' : 'পোশাক', desc: '' };
  return `<form id="product-form" class="form-card" data-id="${esc(isNew ? '' : p.id)}"><fieldset ${canManageProducts() ? '' : 'disabled'} style="border:none">
    <div class="field"><label>${t('productName')}</label><div class="input-wrap"><input name="name" value="${esc(p.name)}" required></div></div>
    <div class="btn-row">
      <div class="field"><label>${t('price')}</label><div class="input-wrap"><input name="price" type="number" min="1" value="${numOf(p.price)}" required></div></div>
      <div class="field"><label>${t('salePrice')}</label><div class="input-wrap"><input name="salePrice" type="number" min="0" value="${Number(p.salePrice) > 0 ? numOf(p.salePrice) : ''}"></div></div>
    </div>
    <div class="btn-row">
      <div class="field"><label>${t('stockQty')}</label><div class="input-wrap"><input name="stock" type="number" min="0" value="${numOf(p.stock)}"></div></div>
      <div class="field"><label>${t('category')}</label><div class="input-wrap"><input name="category" value="${esc(p.category)}"></div></div>
    </div>
    <div class="field"><label>${t('description')}</label><textarea class="input-area" name="desc">${esc(p.desc || '')}</textarea></div>
    ${canManageProducts() ? `<button class="btn btn-black" type="submit">${isNew ? t('addProduct') : t('save')}</button>` : `<div class="demo-note">${t('readOnly')}</div>`}</fieldset>
    ${!isNew && canManageProducts() ? `<button class="btn btn-danger" type="button" style="margin-top:12px" data-act="product-delete" data-id="${esc(p.id)}">${t('deleteProduct')}</button>` : ''}
  </form>`;
}
function viewProductAdd() {
  return `<div class="page">${pageTopbar(t('addProduct'), '', 'products')}${productForm(null)}</div>${bottomNav('products')}`;
}
function viewProductEdit(id) {
  const p = prodById(id);
  if (!p) return viewProducts();
  return `<div class="page">${pageTopbar(t('editProduct'), p.name, 'products')}${productForm(p)}</div>${bottomNav('products')}`;
}
function viewStock() {
  if (!ui.stockOrder) ui.stockOrder = [...db().products].sort((a, b) => a.stock - b.stock).map(p => p.id);
  const byId = Object.fromEntries(db().products.map(p => [p.id, p]));
  const list = ui.stockOrder.map(id => byId[id]).filter(Boolean)
    .concat(db().products.filter(p => !ui.stockOrder.includes(p.id)));
  return `<div class="page">${pageTopbar(t('stockTitle'), '', 'products')}
    ${list.length ? list.map(p => `<div class="list-card"><div style="display:flex;gap:14px;align-items:center">
      <span class="prod-thumb" style="background:${safeColor(p.color)}">${esc(p.name.trim()[0])}</span>
      <span style="flex:1"><span class="list-name">${esc(p.name)}</span>
      <span class="list-sub" style="display:block">${p.stock <= 5 ? `<span class="stock-low">${t('lowStock')}</span>` : t('inStock')}</span></span>
      ${canManageProducts() ? `<span class="stepper"><button data-act="stock-step" data-id="${esc(p.id)}" data-d="-1">−</button>
      <span class="step-val">${numOf(p.stock)}</span>
      <button data-act="stock-step" data-id="${esc(p.id)}" data-d="1">+</button></span>` : `<span class="step-val">${p.stock}</span>`}
    </div></div>`).join('') : emptyState(I.box, t('noProducts'), t('noProductsSub'))}
  </div>${bottomNav('products')}`;
}

/* ---------- views: notifications / menu / settings / soon ---------- */
function viewNotifications() {
  const filters = ['all', 'order', 'message', 'system'];
  const typeLabel = { order: t('notifOrder'), confirm: t('notifConfirm'), stock: t('notifStock'), message: t('notifMessage'), system: t('notifSystem') };
  const typeIcon = { order: [I.bag, 'var(--yellow)', '#000'], confirm: [I.phone, 'var(--warning-bg)', 'var(--warning)'],
    stock: [I.box, 'var(--error-bg)', 'var(--error)'], message: [I.chat, 'var(--success-bg)', 'var(--success)'],
    system: [I.bolt, 'var(--surface-c)', 'var(--text)'] };
  let list = [...db().notifications].sort((a, b) => a.minsAgo - b.minsAgo);
  if (ui.notifFilter === 'order') list = list.filter(n => ['order', 'confirm'].includes(n.type));
  else if (ui.notifFilter !== 'all') list = list.filter(n => n.type === ui.notifFilter);
  const group = (title, items) => items.length ? `<div class="section-head"><h2>${title}</h2></div>` + items.map(n => {
    const [icon, bg, fg] = typeIcon[n.type] || typeIcon.system;
    return `<button class="list-card" data-act="notif" data-id="${esc(n.id)}">
      <div style="display:flex;gap:14px;align-items:flex-start">
        <span class="notif-ico" style="background:${bg};color:${fg}">${icon}</span>
        <span style="flex:1"><span class="list-name">${typeLabel[n.type]} • ${esc(n.title)}</span>
        <span class="list-sub" style="display:block">${esc(viewerText(n.body))}</span>
        <span class="list-sub">${ago(n.minsAgo)}</span></span>
        ${n.read ? '' : '<span class="unread-dot"></span>'}
      </div></button>`;
  }).join('') : '';
  return `<div class="page">${pageTopbar(t('notifications'), '', isAdmin() ? 'admin' : 'home')}
    <div class="chip-row">${filters.map(f => `<button class="chip ${ui.notifFilter === f ? 'active' : ''}" data-act="notif-filter" data-f="${f}">${f === 'all' ? t('all') : f === 'order' ? t('orders') : f === 'message' ? t('messages') : t('notifSystem')}</button>`).join('')}
      ${!canAct() ? '' : `<button class="chip" data-act="notif-read-all" style="margin-left:auto">${t('markAllRead')}</button>`}</div>
    ${list.length ? group(t('today'), list.filter(n => n.minsAgo < 1440)) + group(t('earlier'), list.filter(n => n.minsAgo >= 1440))
      : emptyState(I.bell, t('noNotif'), t('noNotifSub'))}
  </div>${bottomNav('menu')}`;
}
function viewMenu() {
  const items = [
    ['customers', I.users, t('customers'), '#FFE45C'], ['reports', I.chart, t('reports'), '#BFDBFE'],
    ['automation', I.bolt, t('automation'), '#FDE68A'], ['courier', I.truck, t('courier'), '#BBF7D0'],
    ['inbox', I.chat, t('inbox'), '#FECDD3'], ['coupons', I.ticket, t('coupons'), '#DDD6FE'],
    ['incomplete', I.clock, t('incompleteOrders'), '#FED7AA'], ['categories', I.tag, t('categories'), '#FFE45C'],
    ['staff', I.users, t('staff'), '#FED7AA'], ['subscription', I.crown, t('subscription'), '#FFE45C'],
    ['delivery-settings', I.truck, t('deliverySettings'), '#BBF7D0'], ['visitors', I.globe, t('visitorAnalytics'), '#BFDBFE'],
    ['ai-chat', I.spark, t('aiChat'), '#FDE68A'], ['mcp-add', I.spark, t('mcpAdd'), '#DDD6FE'],
    ['sheets', I.sheet, t('sheetsSync'), '#BBF7D0'], ['site-health', I.shield, t('siteHealth'), '#FECDD3'],
    ['settings', I.gear, t('settings'), '#E4E4E7'], ['help', I.help, t('help'), '#BFDBFE']
  ];
  return `<div class="page">${pageTopbar(t('menuTitle'), db().shop.name)}
    <div class="form-card"><div class="menu-grid">
      ${items.filter(([key]) => routeAllowed(key) && (key !== 'staff' || isOwner()) && (key !== 'inbox' || role() !== 'viewer')
        && (key !== 'subscription' || isOwner())
        && (key !== 'delivery-settings' || ['owner', 'manager'].includes(role())))
        .map(([key, icon, label, bg]) => `<button class="menu-item" data-act="go" data-to="${key}">
        <span class="row-ico" style="background:${bg};color:#000">${icon}</span>${label}</button>`).join('')}
    </div></div>
    ${isOwner() ? `<button class="row-card" data-act="go" data-to="plans">
      <span class="row-ico" style="background:var(--yellow);color:#000">${I.crown}</span>
      <span><span class="r-title">${t('currentPlan')}: ${esc(db().shop.plan)}</span><br>
      <span class="r-sub">${t('seePlans')}</span></span>
      <span class="r-end">${I.chev}</span>
    </button>` : ''}
  </div>${bottomNav('menu')}`;
}
function viewSettings() {
  const name = isStaff() ? S.session.name : db().shop.owner;
  const roleName = role() === 'owner' ? t('owner') : role() === 'manager' ? t('roleManager') : role() === 'viewer' ? t('roleViewer') : role() === 'admin' ? t('adminPanel') : t('roleHandler');
  return `<div class="page settings-page">${pageTopbar(t('settings'), '', isStaff() ? 'home' : 'menu')}<div class="settings-grid">
    <div class="form-card">
      <div style="display:flex;gap:14px;align-items:center;margin-bottom:8px">
        <span class="avatar" style="width:56px;height:56px;font-size:22px">${esc(name.trim()[0])}</span>
        <span><span class="list-name" style="font-size:18px">${esc(name)}</span>
        <span class="list-sub" style="display:block">${esc(db().shop.name)} • ${roleName} • ${t('currentPlan')}: ${esc(db().shop.plan)}</span></span>
        ${S.mode === 'demo' ? `<span style="margin-left:auto" class="demo-badge">${t('demoMode')}</span>` : ''}
      </div>
    </div>
    <div class="form-card">
      <div class="set-row"><span><span class="r-title">${t('language')}</span></span>
        <span class="r-end"><span class="seg" style="min-width:170px">
          <button class="${S.lang === 'bn' ? 'active' : ''}" data-act="lang" data-lang="bn">${t('bangla')}</button>
          <button class="${S.lang === 'en' ? 'active' : ''}" data-act="lang" data-lang="en">${t('english')}</button>
        </span></span></div>
      <div class="set-row"><span><span class="r-title">${t('theme')}</span></span>
        <span class="r-end"><span class="seg" style="min-width:170px">
          <button class="${S.theme === 'light' ? 'active' : ''}" data-act="theme" data-theme="light">${t('light')}</button>
          <button class="${S.theme === 'dark' ? 'active' : ''}" data-act="theme" data-theme="dark">${t('dark')}</button>
        </span></span></div>
      ${!isStaff() ? `<div class="set-row"><span><span class="r-title">${t('demoData')}</span><br><span class="r-sub">${t('demoDataSub')}</span></span>
        <span class="r-end"><button class="toggle ${S.mode === 'demo' ? 'on' : ''}" data-act="demo-toggle" aria-label="${t('demoData')}"></button></span></div>` : ''}
      <button class="set-row" data-act="go" data-to="notifications"><span class="r-title">${t('notifications')}</span>
        <span class="r-end">${unread() || ''} ${I.chev}</span></button>
    </div>
    <div class="form-card">
      <button class="set-row" data-act="go" data-to="profile-edit"><span class="r-title">${t('profileEdit')}</span><span class="r-end">${I.chev}</span></button>
      ${role() !== 'viewer' ? `<button class="set-row" data-act="go" data-to="password-change"><span class="r-title">${t('changePassword')}</span><span class="r-end">${I.chev}</span></button>` : ''}
      <button class="set-row" data-act="go" data-to="notif-control"><span class="r-title">${t('notifControl')}</span><span class="r-end">${I.chev}</span></button>
      ${['owner', 'manager'].includes(role()) ? `<button class="set-row" data-act="go" data-to="delivery-settings"><span class="r-title">${t('deliverySettings')}</span><span class="r-end">${I.chev}</span></button>` : ''}
      ${isOwner() ? `<button class="set-row" data-act="go" data-to="subscription"><span class="r-title">${t('subscription')}</span><span class="r-end">${esc(db().shop.plan)} ${I.chev}</span></button>` : ''}
      <button class="set-row" data-act="go" data-to="help"><span class="r-title">${t('helpFaq')}</span><span class="r-end">${I.chev}</span></button>
      <button class="set-row" data-act="legal" data-k="privacy"><span class="r-title">${t('privacy')}</span><span class="r-end">${I.chev}</span></button>
      <button class="set-row" data-act="legal" data-k="terms"><span class="r-title">${t('terms')}</span><span class="r-end">${I.chev}</span></button>
      <button class="set-row" data-act="legal" data-k="refund"><span class="r-title">${t('refund')}</span><span class="r-end">${I.chev}</span></button>
    </div>
    </div>${S.mode === 'demo' ? `<button class="btn btn-yellow" data-act="exit-demo" style="margin-bottom:12px">${I.exit} ${t('exitDemo')}</button>` : ''}
    <button class="btn btn-danger" data-act="logout">${I.exit} ${t('logout')}</button>
  </div>${bottomNav('menu')}`;
}
function viewSoon(name) {
  return `<div class="page">${pageTopbar(name || t('comingSoon'), '', S.session ? (isStaff() ? 'home' : 'menu') : 'login')}
    <div class="coming-soon empty"><div class="e-ico" style="background:var(--yellow)">${I.bolt}</div>
    <h3>${t('comingSoon')}</h3><p>${t('comingSoonSub')}</p></div>
  </div>${S.session ? bottomNav('menu') : ''}`;
}


/* ================= Chunk 3 =================
   Customers, reports, automation, courier, inbox, coupons, delivery,
   incomplete, staff, plans/payment/subscription, legal/help, profile,
   admin, categories, AI/MCP/Sheets/visitors/health (demo-simulated).
   No real backend: localStorage only, shapes in js/data.js (c3). */
const PLANS = [
  { name: 'Free', rank: 0, price: { monthly: 0, six: 0, yearly: 0 }, featKey: 'freeFeatures' },
  { name: 'Basic', rank: 1, price: { monthly: 299, six: 1499, yearly: 2499 }, featKey: 'basicFeatures' },
  { name: 'Premium', rank: 2, price: { monthly: 699, six: 3499, yearly: 5999 }, featKey: 'premiumFeatures', bandKey: 'bestChoice' },
  { name: 'Business', rank: 3, price: { monthly: 1499, six: 7499, yearly: 12999 }, featKey: 'businessFeatures', bandKey: 'everythingIncluded' }
];
const planByName = n => PLANS.find(p => p.name === n) || PLANS[0];
const currentPlan = () => planByName(db().shop.plan);
const FEATURE_PLAN = { customers: 'Basic', reports: 'Basic', coupons: 'Basic', courier: 'Basic',
  incomplete: 'Basic', automation: 'Premium', inbox: 'Premium', staff: 'Premium',
  visitors: 'Premium', sheets: 'Premium', ai: 'Business', mcp: 'Business', health: 'Business' };
const lockedFor = f => currentPlan().rank < planByName(FEATURE_PLAN[f]).rank ? FEATURE_PLAN[f] : null;
function planLimitHit(kind) {
  if (currentPlan().name !== 'Free') return false;
  return kind === 'products' ? db().products.length >= 15 : db().orders.length >= 60;
}
const c3 = () => db().c3;
const isAdmin = () => S.session && S.session.type === 'admin';
function page3(title, sub, back, body, nav) {
  return `<div class="page">${pageTopbar(title, sub || '', back)}${body}</div>${S.session ? bottomNav(nav || 'menu') : ''}`;
}
function lockPage(feature, title, back) {
  const need = FEATURE_PLAN[feature];
  return page3(title, '', back || 'menu', `<div class="form-card lock-card">
    <div class="e-ico lock-ico">${I.lock}</div>
    <h3>${t('lockedTitle')}</h3>
    <p>${t('lockedSub').replace('{plan}', need)}</p>
    <span class="plan-band">${need}</span>
    <button class="btn btn-yellow" style="margin-top:18px" data-act="go" data-to="plans">${I.crown} ${t('seePlans')}</button>
    <p class="demo-eyebrow">${t('demoSimulated')}</p></div>`);
}
function staffBillingPage(title) {
  return page3(title, '', 'settings', `<div class="form-card lock-card">
    <div class="e-ico lock-ico">${I.lock}</div><h3>${t('staffNoBilling')}</h3>
    <p>${t('handlerLimited')}</p></div>`, 'menu');
}
function field3(label, name, value, type, attrs) {
  return `<div class="field"><label>${esc(label)}</label>
    <div class="input-wrap"><input name="${name}" type="${type || 'text'}" value="${esc(value ?? '')}" ${attrs || ''}></div></div>`;
}
function toggleRow(title, sub, on, act, data, disabled) {
  return `<div class="set-row"><span><span class="r-title">${esc(title)}</span>${sub ? `<br><span class="r-sub">${esc(sub)}</span>` : ''}</span>
    <span class="r-end"><button class="toggle ${on ? 'on' : ''}" data-act="${act}" ${data || ''} ${disabled ? 'disabled' : ''} aria-label="${esc(title)}" aria-pressed="${!!on}"></button></span></div>`;
}
function navRow(icon, bg, title, sub, to, end) {
  return `<button class="row-card" data-act="go" data-to="${to}">
    <span class="row-ico" style="background:${bg};color:#000">${icon}</span>
    <span><span class="r-title">${esc(title)}</span>${sub ? `<br><span class="r-sub">${esc(sub)}</span>` : ''}</span>
    <span class="r-end">${end || I.chev}</span></button>`;
}
function barChart(data, fmt) {
  data = data.map(numOf);
  const max = Math.max(...data, 1);
  return `<div class="chart">${data.map((v, i) => `<div class="chart-col">
    <div class="chart-val">${v ? (fmt ? fmt(v) : v) : ''}</div>
    <div class="chart-bar ${i === data.length - 1 ? 'today' : ''}" style="height:${Math.max(3, Math.round(v / max * 100))}%"></div>
    <div class="chart-lab">${t('dayShort')} ${i + 1}</div></div>`).join('')}</div>`;
}
function pctBar(label, pct, val) {
  return `<div class="pct-row"><div class="pct-head"><span>${esc(label)}</span><b>${val}</b></div>
    <div class="pct-track"><div class="pct-fill" style="width:${Math.min(100, Math.max(0, numOf(pct)))}%"></div></div></div>`;
}
const roleLabel = r => r === 'owner' ? t('owner') : r === 'manager' ? t('roleManager') : r === 'viewer' ? t('roleViewer') : t('roleHandler');

/* ----- customers ----- */
function customerCard(c) {
  return `<button class="list-card" data-act="c3-customer" data-id="${esc(c.id)}">
    <div class="list-top"><div><div class="list-name">${esc(c.name)} ${c.orders >= 5 ? `<span class="status shipped">${t('vip')}</span>` : ''}</div>
    <div class="list-sub">${role() === 'viewer' ? t('phoneHidden') : esc(c.phone)} • ${esc(c.district)}</div>
    <div class="list-sub">${t('orderCount')}: ${numOf(c.orders)} • ${t('lastOrder')}: ${numOf(c.lastDays) === 0 ? t('today') : t('daysAgo').replace(/^/, numOf(c.lastDays) + ' ')}</div></div>
    <div class="list-amount">${money(c.spent)}</div></div></button>`;
}
function viewCustomers() {
  if (lockedFor('customers')) return lockPage('customers', t('customersTitle'));
  const q = ui.custQuery.trim().toLowerCase();
  let list = c3().customers;
  if (q) list = list.filter(c => c.name.toLowerCase().includes(q) || (role() !== 'viewer' && c.phone.includes(q)));
  return page3(t('customersTitle'), t('customersSub').replace('{n}', c3().customers.length), 'menu',
    `<div class="search-box">${I.search}<input id="cust-search" placeholder="${t('searchCustomers')}" value="${esc(ui.custQuery)}"></div>
     <div id="cust-list">${list.length ? list.map(customerCard).join('')
       : (q ? emptyState(I.search, t('noResults'), t('noResultsSub')) : emptyState(I.users, t('noCustomers'), t('noCustomersSub')))}</div>`);
}
function viewCustomerDetail(id) {
  if (lockedFor('customers')) return lockPage('customers', t('customerDetail'), 'customers');
  const c = c3().customers.find(x => x.id === id);
  if (!c) return viewCustomers();
  const hist = db().orders.filter(o => o.phone === c.phone || o.customer === c.name);
  const hidden = role() === 'viewer';
  return page3(t('customerDetail'), c.name, 'customers', `
    <div class="form-card">
      <div class="kv"><span class="k">${t('phone')}</span><span class="v">${hidden ? t('phoneHidden') : esc(c.phone)}</span></div>
      <div class="kv"><span class="k">${t('district')}</span><span class="v">${esc(c.district)}</span></div>
      <div class="kv"><span class="k">${t('orderCount')}</span><span class="v">${numOf(c.orders)}</span></div>
      <div class="kv"><span class="k">${t('totalSpent')}</span><span class="v">${money(c.spent)}</span></div>
      ${!hidden ? `<div class="btn-row" style="margin-top:16px">
        <button class="btn btn-ghost" data-act="call" data-phone="${esc(c.phone)}">${I.phone} ${t('call')}</button>
        <button class="btn btn-ghost" data-act="sms" data-phone="${esc(c.phone)}">${I.sms} ${t('sms')}</button></div>` : ''}
    </div>
    ${hidden ? '' : `<form data-form="customer-note" data-id="${esc(c.id)}" class="form-card"><h3>${t('customerNote')}</h3>
      <textarea class="input-area" name="note">${esc(c.note || '')}</textarea>
      <button class="btn btn-black" type="submit" style="margin-top:12px">${t('saveNote')}</button></form>`}
    <div class="section-head"><h2>${t('orderHistory')}</h2></div>
    ${hist.length ? hist.map(o => orderCard(o, true)).join('') : emptyState(I.orders, t('noOrders'), t('noOrdersSub'))}`);
}

/* ----- reports ----- */
function viewReports() {
  if (lockedFor('reports')) return lockPage('reports', t('reportsTitle'));
  const range = ui.reportRange === '30d' ? '30d' : '7d';
  const data = range === '30d' ? c3().sales30 : c3().sales7;
  const total = data.reduce((s, v) => s + numOf(v), 0);
  const done = db().orders.filter(o => ['confirmed', 'shipped', 'delivered'].includes(o.status));
  const avg = done.length ? Math.round(done.reduce((s, o) => s + orderTotal(o).total, 0) / done.length) : 0;
  const byProd = Object.create(null);
  db().orders.filter(o => o.status !== 'cancelled').forEach(o => o.items.forEach(it => {
    byProd[it.name || it.pid] = byProd[it.name || it.pid] || { qty: 0, rev: 0 };
    byProd[it.name || it.pid].qty += it.qty;
    byProd[it.name || it.pid].rev += (it.price || 0) * it.qty;
  }));
  const top = Object.entries(byProd).sort((a, b) => b[1].rev - a[1].rev).slice(0, 4);
  const statuses = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];
  const maxSt = Math.max(...statuses.map(s => db().orders.filter(o => o.status === s).length), 1);
  return page3(t('reportsTitle'), '', 'menu', `
    <div class="chip-row">
      <button class="chip ${range === '7d' ? 'active' : ''}" data-act="c3-report-range" data-r="7d">${t('last7days')}</button>
      <button class="chip ${range === '30d' ? 'active' : ''}" data-act="c3-report-range" data-r="30d">${t('last30days')}</button></div>
    <div class="stat-row">
      <div class="stat-card"><div class="s-label">${t('totalSales')}</div><div class="s-num">${money(total)}</div></div>
      <div class="stat-card"><div class="s-label">${t('avgOrder')}</div><div class="s-num">${money(avg)}</div></div>
    </div>
    <div class="form-card"><h3>${t('salesChart')}</h3>
      ${total ? barChart(range === '30d' ? data.filter((_, i) => i % 3 === 2 || i === 29) : data, v => Math.round(v / 100) / 10 + 'k')
        : emptyState(I.chart, t('noSales'), t('noSalesSub'))}</div>
    <div class="form-card"><h3>${t('topProducts')}</h3>
      ${top.length ? top.map(([name, v]) => `<div class="kv"><span class="k" style="color:var(--text);font-weight:700">${esc(name)}<br>
        <span style="color:var(--muted);font-weight:600;font-size:12.5px">${t('soldQty').replace('{n}', v.qty)}</span></span>
        <span class="v">${money(v.rev)}</span></div>`).join('') : `<p class="list-sub">${t('noSales')}</p>`}</div>
    <div class="form-card"><h3>${t('orderBreakdown')}</h3>
      ${statuses.map(s => { const n = db().orders.filter(o => o.status === s).length;
        return pctBar(t(s), n / maxSt * 100, n); }).join('')}</div>`);
}

/* ----- automation ----- */
const ruleLabel = k => t({ confirmWa: 'ruleConfirmWa', shipSms: 'ruleShipSms', deliveredWa: 'ruleDeliveredWa',
  abandoned: 'ruleAbandoned', lowStock: 'ruleLowStock', reviewReq: 'ruleReviewReq' }[k] || k);
function autoLogRows(list) {
  return list.length ? list.map(l => `<div class="list-card"><div class="list-top">
    <div><div class="list-name">${esc(ruleLabel(l.ruleKey))}</div>
    <div class="list-sub">${esc(viewerText(l.target))} • ${ago(l.minsAgo)}</div></div>
    <span class="status ${l.status === 'sent' ? 'confirmed' : 'cancelled'}">${esc(t(l.status))}</span></div></div>`).join('')
    : emptyState(I.bolt, t('noAutoLog'), t('noAutoLogSub'));
}
function viewAutomation() {
  if (lockedFor('automation')) return lockPage('automation', t('automationTitle'));
  return page3(t('automationTitle'), t('automationSub'), 'menu', `
    <div class="form-card">${c3().autoRules.map(r => `
      <div class="set-row"><span><span class="r-title">${esc(ruleLabel(r.key))}</span><br>
        <span class="r-sub">${esc(r.channel)}</span></span>
        <span class="r-end">${['owner', 'manager'].includes(role()) ? `<button class="chip" data-act="c3-auto-test" data-id="${esc(r.id)}">${t('testRun')}</button>` : ''}
        <button class="toggle ${r.on ? 'on' : ''}" data-act="c3-auto-toggle" data-id="${esc(r.id)}" ${['owner', 'manager'].includes(role()) ? '' : 'disabled'} aria-label="${esc(ruleLabel(r.key))}" aria-pressed="${!!r.on}"></button></span></div>`).join('')}
    </div>
    <div class="section-head"><h2>${t('autoLog')}</h2><button data-act="go" data-to="automation-log">${t('seeAll')}</button></div>
    ${autoLogRows(c3().autoLog.slice(0, 3))}`);
}
function viewAutomationLog() {
  if (lockedFor('automation')) return lockPage('automation', t('autoLog'), 'automation');
  return page3(t('autoLog'), t('autoLogSub'), 'automation', autoLogRows(c3().autoLog));
}

/* ----- courier ----- */
function viewCourier() {
  if (lockedFor('courier')) return lockPage('courier', t('courierTitle'));
  return page3(t('courierTitle'), '', 'menu', `
    <div class="section-head" style="margin-top:0"><h2>${t('courierSettings')}</h2></div>
    <div class="form-card">${c3().couriers.map(cr => toggleRow(cr.name,
      `${t('insideDhaka').replace(' (৳)', '')}: ${money(cr.inside)} • ${t('outsideDhaka').replace(' (৳)', '')}: ${money(cr.outside)} • ${cr.days} ${t('daysUnit')}`,
      cr.on, 'c3-courier-toggle', `data-id="${esc(cr.id)}"`, !['owner', 'manager'].includes(role()))).join('')}
      ${['owner', 'manager'].includes(role()) ? `<button class="btn btn-ghost" data-act="go" data-to="courier-add" style="margin-top:14px">${I.plus} ${t('customCourier')}</button>` : ''}
    </div>
    <div class="section-head"><h2>${t('shipments')}</h2></div>
    ${c3().shipments.length ? c3().shipments.map(s => `<button class="list-card" data-act="c3-shipment" data-id="${esc(s.id)}">
      <div class="list-top"><div><div class="list-name">${esc(s.customer)} • ${esc(s.orderId)}</div>
      <div class="list-sub">${esc(s.courier)} • ${esc(s.tracking)} • ${esc(s.district)}</div></div>
      <div style="text-align:right"><div class="list-amount">${money(s.cod)}</div>
      <span class="status shipped">${t(['stagePickup', 'stageTransit', 'stageOut', 'stageDone'][Math.min(3, Math.max(0, numOf(s.stage)))])}</span></div></div></button>`).join('')
      : emptyState(I.truck, t('noShipments'), t('noShipmentsSub'))}`);
}
function viewCourierAdd() {
  if (lockedFor('courier')) return lockPage('courier', t('customCourier'), 'courier');
  return page3(t('customCourier'), '', 'courier', `
    <form data-form="courier-add" class="form-card">
      ${field3(t('courierName'), 'name', '', 'text', 'required')}
      <div class="btn-row">${field3(t('insideDhaka'), 'inside', 60, 'number', 'min="0"')}
      ${field3(t('outsideDhaka'), 'outside', 120, 'number', 'min="0"')}</div>
      ${field3(t('deliveryTime') + ' (' + t('daysUnit') + ')', 'days', '2-3')}
      <button class="btn btn-black" type="submit">${t('addCourier')}</button></form>`);
}
function viewShipmentDetail(id) {
  if (lockedFor('courier')) return lockPage('courier', t('shipmentDetail'), 'courier');
  const s = c3().shipments.find(x => x.id === id);
  if (!s) return viewCourier();
  const stages = ['stagePickup', 'stageTransit', 'stageOut', 'stageDone'];
  return page3(t('shipmentDetail'), s.orderId, 'courier', `
    <div class="form-card">
      <div class="kv"><span class="k">${t('customer')}</span><span class="v">${esc(s.customer)}</span></div>
      <div class="kv"><span class="k">${t('courier')}</span><span class="v">${esc(s.courier)}</span></div>
      <div class="kv"><span class="k">${t('trackingNo')}</span><span class="v">${esc(s.tracking)}</span></div>
      <div class="kv"><span class="k">${t('district')}</span><span class="v">${esc(s.district)}</span></div>
      <div class="kv"><span class="k">${t('codAmount')}</span><span class="v">${money(s.cod)}</span></div>
    </div>
    <div class="form-card"><h3>${t('shipments')}</h3><div class="timeline">
      ${stages.map((k, i) => `<div class="tl-item ${i <= s.stage ? 'done' : 'dim'}">
        <div class="tl-t">${t(k)}</div><div class="tl-s">${i <= s.stage ? t('checkOk') : t('waiting')}</div></div>`).join('')}
    </div></div>
    ${['owner', 'manager'].includes(role()) ? `<button class="btn btn-yellow" data-act="c3-shipment-refresh" data-id="${esc(s.id)}">${I.sync} ${t('refreshTracking')}</button>` : ''}`);
}

/* ----- inbox / chat ----- */
function viewInbox() {
  if (role() === 'viewer') return page3(t('inboxTitle'), '', 'menu',
    `<div class="form-card lock-card"><div class="e-ico lock-ico">${I.lock}</div>
     <h3>${t('readOnly')}</h3><p>${t('handlerLimited')}</p></div>`);
  if (lockedFor('inbox')) return lockPage('inbox', t('inboxTitle'));
  const f = ui.inboxFilter;
  let list = [...c3().threads].sort((a, b) => a.minsAgo - b.minsAgo);
  if (f !== 'all') list = list.filter(th => th.channel === f);
  const chips = [['all', t('allChannels')], ['WhatsApp', 'WhatsApp'], ['Messenger', 'Messenger'], ['Website', t('websiteMessages')]];
  return page3(t('inboxTitle'), t('inboxSub'), 'menu', `
    <div class="chip-row">${chips.map(([k, label]) => `<button class="chip ${f === k ? 'active' : ''}" data-act="c3-inbox-filter" data-f="${k}">${label}</button>`).join('')}</div>
    ${list.length ? list.map(th => { const last = th.messages[th.messages.length - 1];
      return `<button class="list-card" data-act="c3-thread" data-id="${esc(th.id)}">
      <div style="display:flex;gap:14px;align-items:flex-start">
        <span class="notif-ico" style="background:${th.channel === 'WhatsApp' ? 'var(--success-bg)' : th.channel === 'Messenger' ? '#BFDBFE' : 'var(--yellow)'};color:#000">${I.chat}</span>
        <span style="flex:1;min-width:0"><span class="list-name">${esc(th.name)}</span>
        <span class="status shipped" style="margin-left:6px">${th.channel === 'Website' ? t('websiteMessages') : esc(th.channel)}</span>
        <span class="list-sub" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(last ? last.text : '')}</span>
        <span class="list-sub">${ago(th.minsAgo)}</span></span>
        ${numOf(th.unread) ? `<span class="badge-dot" style="position:static">${numOf(th.unread)}</span>` : ''}
      </div></button>`; }).join('') : emptyState(I.chat, t('noThreads'), t('noThreadsSub'))}`);
}
function viewChat(id) {
  if (role() === 'viewer') return viewInbox();
  if (lockedFor('inbox')) return lockPage('inbox', t('inboxTitle'), 'inbox');
  const th = c3().threads.find(x => x.id === id);
  if (!th) return viewInbox();
  th.unread = 0;
  return page3(th.name, th.channel === 'Website' ? t('websiteMessages') : th.channel, 'inbox', `
    <div class="chat-box">${th.messages.map(m => `<div class="bubble ${m.from === 'me' ? 'me' : 'them'}">
      ${esc(m.text)}<span class="bubble-time">${ago(m.minsAgo)}</span></div>`).join('')}</div>
    <form data-form="chat" data-id="${esc(th.id)}" class="chat-form">
      <div class="input-wrap" style="flex:1"><input name="text" placeholder="${t('typeMessage')}" autocomplete="off"></div>
      <button class="chat-send" type="submit" aria-label="${t('send')}">${I.send}</button></form>`);
}

/* ----- coupons / delivery / incomplete ----- */
function viewCoupons() {
  if (lockedFor('coupons')) return lockPage('coupons', t('couponsTitle'));
  return page3(t('couponsTitle'), '', 'menu', `
    ${['owner', 'manager'].includes(role()) ? `<button class="btn btn-yellow" data-act="go" data-to="coupon-add" style="margin-bottom:14px">${I.plus} ${t('addCoupon')}</button>` : ''}
    ${c3().coupons.length ? c3().coupons.map(cp => `<div class="list-card">
      <div class="list-top"><div><div class="list-name">${esc(cp.code)}
        <span class="status ${cp.active && cp.expiryDays >= 0 ? 'confirmed' : 'cancelled'}">${cp.expiryDays < 0 ? t('expired') : cp.active ? t('clientActive') : t('clientPaused')}</span></div>
      <div class="list-sub">${cp.type === 'percent' ? numOf(cp.value) + '% ' + t('percentOff').replace(' (%)', '')
        : cp.type === 'flat' ? money(cp.value) + ' ' + t('flatOff').replace(' (৳)', '') : t('freeDelivery')}
        • ${t('minOrder').replace(' (৳)', '')}: ${money(cp.minOrder)}</div>
      <div class="list-sub">${t('usedTimes').replace('{a}', numOf(cp.used)).replace('{b}', numOf(cp.limit))}
        • ${t('expiry')}: ${numOf(cp.expiryDays) < 0 ? t('expired') : t('daysLeft').replace('{n}', numOf(cp.expiryDays))}</div></div>
      ${['owner', 'manager'].includes(role()) ? `<span style="display:flex;gap:8px;align-items:center">
        <button class="toggle ${cp.active ? 'on' : ''}" data-act="c3-coupon-toggle" data-id="${esc(cp.id)}" aria-label="${esc(cp.code)}" aria-pressed="${!!cp.active}"></button>
        <button class="icon-btn" data-act="c3-coupon-delete" data-id="${esc(cp.id)}" aria-label="${t('deleteProduct')}">${I.trash}</button>
      </span>` : ''}</div></div>`).join('') : emptyState(I.ticket, t('noCoupons'), t('noCouponsSub'))}`);
}
function viewCouponAdd() {
  if (lockedFor('coupons')) return lockPage('coupons', t('addCoupon'), 'coupons');
  return page3(t('addCoupon'), '', 'coupons', `
    <form data-form="coupon-add" class="form-card">
      ${field3(t('couponCode'), 'code', '', 'text', 'required style="text-transform:uppercase"')}
      <div class="field"><label>${t('discountType')}</label><div class="input-wrap"><select name="type">
        <option value="percent">${t('percentOff')}</option><option value="flat">${t('flatOff')}</option>
        <option value="delivery">${t('freeDelivery')}</option></select></div></div>
      <div class="btn-row">${field3(t('discountValue'), 'value', 10, 'number', 'min="0"')}
      ${field3(t('minOrder'), 'minOrder', 1000, 'number', 'min="0"')}</div>
      <div class="btn-row">${field3(t('usageLimit'), 'limit', 100, 'number', 'min="1"')}
      ${field3(t('expiry') + ' (' + t('daysUnit') + ')', 'expiryDays', 30, 'number', 'min="1"')}</div>
      <button class="btn btn-black" type="submit">${t('addCoupon')}</button></form>`);
}
function viewDeliverySettings() {
  const d = c3().delivery;
  return page3(t('deliverySettings'), '', 'settings', `
    <form data-form="delivery" class="form-card">
      <div class="btn-row">${field3(t('insideDhaka'), 'inside', d.inside, 'number', 'min="0"')}
      ${field3(t('outsideDhaka'), 'outside', d.outside, 'number', 'min="0"')}</div>
      <div class="btn-row">${field3(t('freeAbove'), 'freeAbove', d.freeAbove, 'number', 'min="0"')}
      ${field3(t('codFee'), 'codFee', d.codFee, 'number', 'min="0"')}</div>
      <div class="btn-row">${field3(t('insideDaysLabel'), 'insideDays', d.insideDays)}
      ${field3(t('outsideDaysLabel'), 'outsideDays', d.outsideDays)}</div>
      <button class="btn btn-black" type="submit">${t('save')}</button></form>`);
}
function viewIncomplete() {
  if (lockedFor('incomplete')) return lockPage('incomplete', t('incompleteOrders'));
  return page3(t('incompleteOrders'), t('incompleteSub'), 'menu',
    c3().incomplete.length ? c3().incomplete.map(x => `<div class="list-card">
      <div class="list-top"><div><div class="list-name">${esc(x.name)}</div>
      <div class="list-sub">${role() === 'viewer' ? t('phoneHidden') : esc(x.phone)} • ${esc(x.product)}</div>
      <div class="list-sub">${t(x.step === 'payment' ? 'stepPayment' : x.step === 'address' ? 'stepAddress' : 'stepCheckout')} • ${ago(x.minsAgo)}</div></div>
      <div class="list-amount">${money(x.amount)}</div></div>
      ${role() === 'viewer' ? '' : `<div class="btn-row" style="margin-top:14px">
        <button class="btn btn-ghost" data-act="call" data-phone="${esc(x.phone)}">${I.phone} ${t('call')}</button>
        <button class="btn btn-yellow" data-act="c3-incomplete-convert" data-id="${esc(x.id)}">${I.check} ${t('convertOrder')}</button>
      </div>
      <button class="btn btn-danger" style="margin-top:10px;height:46px" data-act="c3-incomplete-dismiss" data-id="${esc(x.id)}">${t('dismiss')}</button>`}
    </div>`).join('') : emptyState(I.clock, t('noIncomplete'), t('noIncompleteSub')));
}

/* ----- staff ----- */
function staffCard(s) {
  return `<button class="list-card" data-act="c3-staff" data-id="${esc(s.id)}">
    <div style="display:flex;gap:14px;align-items:center">
      <span class="avatar">${esc(s.name.trim()[0])}</span>
      <span style="flex:1"><span class="list-name">${esc(s.name)}</span>
      <span class="list-sub" style="display:block">${esc(s.id)} • ${esc(s.phone)}</span></span>
      <span class="plan-band">${roleLabel(s.role)}</span></div></button>`;
}
function viewStaff() {
  if (!isOwner()) return page3(t('staffTitle'), '', 'menu',
    `<div class="form-card lock-card"><div class="e-ico lock-ico">${I.lock}</div>
     <h3>${t('staffOwnerOnly')}</h3><p>${t('handlerLimited')}</p></div>`);
  if (lockedFor('staff')) return lockPage('staff', t('staffTitle'));
  return page3(t('staffTitle'), '', 'menu', `
    <button class="btn btn-yellow" data-act="go" data-to="staff-add" style="margin-bottom:14px">${I.plus} ${t('addStaff')}</button>
    ${db().staff.length ? db().staff.map(staffCard).join('') : emptyState(I.users, t('noStaff'), t('noStaffSub'))}`);
}
function roleSelect(current) {
  return `<div class="field"><label>${t('role')}</label><div class="input-wrap"><select name="role">
    ${['handler', 'manager', 'viewer'].map(r => `<option value="${r}" ${r === current ? 'selected' : ''}>${roleLabel(r)}</option>`).join('')}
    </select></div></div>`;
}
function viewStaffAdd() {
  if (!isOwner()) return page3(t('addStaff'), '', 'menu',
    `<div class="form-card lock-card"><div class="e-ico lock-ico">${I.lock}</div>
     <h3>${t('staffOwnerOnly')}</h3><p>${t('handlerLimited')}</p></div>`);
  if (lockedFor('staff')) return lockPage('staff', t('addStaff'), 'staff');
  return page3(t('addStaff'), '', 'staff', `
    <form data-form="staff-add" class="form-card">
      ${field3(t('staffName'), 'name', '', 'text', 'required')}
      ${field3(t('phone'), 'phone', '', 'tel', 'required placeholder="01XXXXXXXXX"')}
      ${roleSelect('handler')}
      ${pwField(t('initialPassword'), 'pass', '', 'new-password')}
      <button class="btn btn-black" type="submit">${t('addStaff')}</button></form>`);
}
function viewStaffDetail(id) {
  if (!isOwner()) return page3(t('staffDetail'), '', 'menu',
    `<div class="form-card lock-card"><div class="e-ico lock-ico">${I.lock}</div>
     <h3>${t('staffOwnerOnly')}</h3><p>${t('handlerLimited')}</p></div>`);
  if (lockedFor('staff')) return lockPage('staff', t('staffDetail'), 'staff');
  const s = db().staff.find(x => x.id === id);
  if (!s) return viewStaff();
  const perms = [['permOrders', s.role !== 'viewer'], ['permProducts', s.role === 'manager'],
    ['permPhone', s.role !== 'viewer'], ['permBilling', false]];
  return page3(t('staffDetail'), s.id, 'staff', `
    <form data-form="staff-edit" data-id="${esc(s.id)}" class="form-card">
      ${field3(t('staffName'), 'name', s.name, 'text', 'required')}
      ${field3(t('phone'), 'phone', s.phone, 'tel', 'required')}
      ${roleSelect(s.role)}
      <button class="btn btn-black" type="submit">${t('save')}</button></form>
    <div class="form-card"><h3>${t('permNote')}</h3>
      ${perms.map(([k, ok]) => `<div class="kv"><span class="k">${t(k)}</span>
        <span class="v" style="color:${ok ? 'var(--success)' : 'var(--error)'}">${ok ? t('checkOk') : '—'}</span></div>`).join('')}
    </div>
    <button class="btn btn-ghost" data-act="c3-staff-reset" data-id="${esc(s.id)}" style="margin-bottom:12px">${I.lock} ${t('resetStaffPassword')}</button>
    <button class="btn btn-danger" data-act="c3-staff-remove" data-id="${esc(s.id)}">${t('removeStaff')}</button>`);
}


/* ----- plans / payment / subscription ----- */
const cycleLabel = c => c === 'six' ? t('per6mo') : c === 'yearly' ? t('perYear') : t('perMonth');
function cycleSeg() {
  return `<div class="seg" style="margin-bottom:16px">
    ${[['monthly', t('monthly')], ['six', t('sixMonths')], ['yearly', t('yearly')]].map(([c, l]) =>
      `<button class="${ui.planCycle === c ? 'active' : ''}" data-act="c3-plan-cycle" data-c="${c}">${l}</button>`).join('')}</div>`;
}
function planCard(p, detail) {
  const cur = currentPlan().name === p.name;
  const price = p.price[ui.planCycle];
  return `<div class="form-card plan-card ${p.name === 'Premium' ? 'plan-best' : ''}">
    ${p.bandKey ? `<span class="plan-band plan-band-top">${t(p.bandKey)}</span>` : ''}
    <div class="list-top"><div><div class="list-name" style="font-size:20px">${p.name}</div>
    <div class="list-sub">${cur ? t('currentPlan') : ''}</div></div>
    <div style="text-align:right"><span class="plan-price">${price ? money(price) : money(0)}</span>
    <span class="list-sub">${price ? cycleLabel(ui.planCycle) : ''}</span></div></div>
    <ul class="feat-list">${t(p.featKey).split('|').map(f => `<li>${I.check}<span>${esc(f)}</span></li>`).join('')}</ul>
    <div class="btn-row">
      ${detail ? '' : `<button class="btn btn-ghost" data-act="c3-plan-detail" data-plan="${esc(p.name)}">${t('planDetail')}</button>`}
      ${cur ? `<button class="btn btn-ghost" data-act="go" data-to="subscription">${t('currentPlanBtn')}</button>`
        : `<button class="btn btn-yellow" data-act="c3-plan-choose" data-plan="${esc(p.name)}">${t('choosePlan')}</button>`}
    </div></div>`;
}
function viewPlans() {
  if (isStaff()) return staffBillingPage(t('plansTitle'));
  return page3(t('plansTitle'), t('plansSub'), 'menu', cycleSeg() + PLANS.map(p => planCard(p)).join(''));
}
function viewPlanDetail(name) {
  if (isStaff()) return staffBillingPage(t('planDetail'));
  const p = planByName(name);
  return page3(p.name + ' ' + t('plan'), t('planDetail'), 'plans', cycleSeg() + planCard(p, true) +
    `<button class="btn btn-ghost" data-act="go" data-to="plans">${t('seePlans')}</button>`);
}
/* PLACEHOLDER recipient numbers — MUST be replaced with the real Fluctuate
   bKash/Nagad numbers before launch. Deliberately not a real-looking number
   so nobody sends money to a stranger from a demo build. */
const PAYMENT_RECIPIENTS = { bkash: '01XXX-XXXXXX', nagad: '01XXX-XXXXXX' };
function viewPayment(name) {
  if (isStaff()) return staffBillingPage(t('paymentTitle'));
  const p = planByName(name || ui.payPlan || 'Premium');
  const amount = p.price[ui.planCycle] || p.price.monthly;
  const m = ui.payMethod === 'nagad' ? 'nagad' : 'bkash';
  return page3(t('paymentTitle'), t('paymentSub').replace('{plan}', p.name).replace('{amount}', money(amount)), 'plans', `
    <div class="form-card"><h3>${t('payWith')}</h3>
      <div class="seg" style="margin-bottom:18px">
        ${[['bkash', t('bkash')], ['nagad', t('nagad')]].map(([k, l]) =>
          `<button class="${m === k ? 'active' : ''}" data-act="c3-pay-method" data-m="${k}">${l}</button>`).join('')}</div>
      <div class="kv"><span class="k">${t('recipientNumber')} (${m === 'nagad' ? t('nagad') : t('bkash')})</span>
        <span class="v">${esc(PAYMENT_RECIPIENTS[m])}
        <button type="button" class="chip" data-act="copy-number" data-number="${esc(PAYMENT_RECIPIENTS[m])}">${t('copyNumber')}</button></span></div>
      <p class="demo-eyebrow" style="margin:4px 0 14px">${t('recipientPlaceholderNote')}</p>
      <form data-form="payment" data-plan="${esc(p.name)}">
        ${field3(t('senderNumber'), 'sender', '', 'tel', 'required placeholder="01XXXXXXXXX" autocomplete="tel"')}
        ${field3(t('trxId'), 'trxid', '', 'text', 'required placeholder="9HX7K2LMNP" autocomplete="off"')}
        <div class="kv"><span class="k">${p.name} • ${ui.planCycle === 'six' ? t('sixMonths') : ui.planCycle === 'yearly' ? t('yearly') : t('monthly')}</span>
          <span class="v">${money(amount)}</span></div>
        <button class="btn btn-yellow" type="submit" style="margin-top:14px">${I.lock} ${t('submitPayment')} • ${money(amount)}</button>
        <p class="demo-eyebrow">${t('manualActivationNote')}${S.mode === 'demo' ? ' ' + t('demoPaymentNote') : ''}</p>
      </form></div>`);
}
function viewSubscription() {
  if (isStaff()) return staffBillingPage(t('subscriptionTitle'));
  const p = currentPlan(); const sub = c3().subscription;
  const ordLimit = p.name === 'Free' ? 60 : null, prodLimit = p.name === 'Free' ? 15 : null;
  return page3(t('subscriptionTitle'), '', 'menu', `
    <div class="hero"><div class="hero-label">${t('currentPlan')}</div>
      <div class="hero-num" style="font-size:32px">${p.name}</div>
      <div class="hero-note">${p.name === 'Free' ? t('freePlanNote') : t('renewIn').replace('{n}', numOf(sub.renewInDays))}</div>
      <div class="hero-ico">${I.crown}</div></div>
    <div class="form-card">
      ${pctBar(t('usageOrders'), ordLimit ? db().orders.length / ordLimit * 100 : 12,
        db().orders.length + ' / ' + (ordLimit || t('unlimited')))}
      ${pctBar(t('usageProducts'), prodLimit ? db().products.length / prodLimit * 100 : 12,
        db().products.length + ' / ' + (prodLimit || t('unlimited')))}
      <div class="btn-row" style="margin-top:16px">
        ${p.name !== 'Free' ? `<button class="btn btn-yellow" data-act="c3-plan-choose" data-plan="${esc(p.name)}">${t('renewPlan')}</button>` : ''}
        <button class="btn ${p.name === 'Free' ? 'btn-yellow' : 'btn-ghost'}" data-act="go" data-to="plans">${p.name === 'Free' ? t('upgradeNow') : t('changePlan')}</button>
      </div></div>
    ${sub.pendingPayment ? `<div class="form-card"><div class="list-top">
      <div><div class="list-name">${esc(sub.pendingPayment.plan)} • ${esc(t('trxId'))} ${esc(sub.pendingPayment.trxid)}</div>
      <div class="list-sub">${t('manualActivationNote')}</div></div>
      <div style="text-align:right"><div class="list-amount">${money(sub.pendingPayment.amount)}</div>
      <span class="status pending">${t('pending')}</span></div></div></div>` : ''}
    <div class="section-head"><h2>${t('invoices')}</h2></div>
    ${sub.invoices.length ? sub.invoices.map(inv => `<div class="list-card"><div class="list-top">
      <div><div class="list-name">${esc(inv.id)} • ${esc(inv.plan)}</div>
      <div class="list-sub">${numOf(inv.daysAgo)} ${t('daysAgo')}</div></div>
      <div style="text-align:right"><div class="list-amount">${money(inv.amount)}</div>
      <span class="status confirmed">${t('invoicePaid')}</span></div></div></div>`).join('')
      : emptyState(I.doc, t('noInvoices'), t('freePlanNote'))}`);
}

/* ----- legal / help / forgot / profile / notif control ----- */
function viewLegal(k) {
  const key = ['privacy', 'terms', 'refund'].includes(k) ? k : 'privacy';
  const back = S.session ? (isAdmin() ? 'admin-settings' : 'settings') : 'login';
  return page3(t(key), t('legalUpdated'), back,
    `<div class="form-card"><p class="legal-body">${esc(t(key + 'Body'))}</p></div>
     <div class="form-card">
       ${['privacy', 'terms', 'refund'].filter(x => x !== key).map(x =>
         `<button class="set-row" data-act="legal" data-k="${x}"><span class="r-title">${t(x)}</span><span class="r-end">${I.chev}</span></button>`).join('')}
     </div>`, S.session ? 'menu' : undefined);
}
function viewHelp() {
  const faqs = [1, 2, 3, 4];
  const back = S.session ? (isStaff() ? 'settings' : 'menu') : 'login';
  return page3(t('helpTitle'), t('helpFaq'), back, `
    <div class="form-card">${faqs.map(i => `
      <div class="faq-item"><button class="set-row" data-act="c3-faq" data-i="${i}">
        <span class="r-title">${t('faq' + i + 'q')}</span><span class="r-end">${ui.faqOpen === i ? '−' : '+'}</span></button>
      ${ui.faqOpen === i ? `<p class="legal-body" style="padding:4px 2px 14px">${esc(t('faq' + i + 'a'))}</p>` : ''}</div>`).join('')}
    </div>
    <div class="btn-row">
      <button class="btn btn-yellow" data-act="call" data-phone="09612-880044">${I.phone} ${t('callSupport')}</button>
      <button class="btn btn-ghost" data-act="sms" data-phone="09612-880044">${I.chat} ${t('whatsappSupport')}</button>
    </div>
    <div class="form-card" style="margin-top:14px">
      ${['privacy', 'terms', 'refund'].map(x =>
        `<button class="set-row" data-act="legal" data-k="${x}"><span class="r-title">${t(x)}</span><span class="r-end">${I.chev}</span></button>`).join('')}
    </div>`);
}
function viewForgot() {
  return `<div class="login-wrap"><div class="login-card">
    <button class="back-btn" data-act="go" data-to="login" aria-label="${t('back')}">${I.back}</button>
    <h2>${t('forgotTitle')}</h2><p class="sub">${t('forgotSub')}</p>
    <form data-form="forgot">${field3(t('shopId'), 'shop', 'SHOP-4021', 'text', 'required')}
      <button class="btn btn-black" type="submit">${t('sendReset')}</button></form>
    <p class="demo-eyebrow"><button data-act="go" data-to="login">${t('backToLogin')}</button></p>
  </div></div>`;
}
function viewProfileEdit() {
  const p = c3().profile;
  const name = isStaff() || isAdmin() ? S.session.name : db().shop.owner;
  const ro = role() === 'viewer';
  return page3(t('profileEdit'), '', isAdmin() ? 'admin-settings' : 'settings', `
    <form data-form="profile" class="form-card"><fieldset ${ro ? 'disabled' : ''} style="border:none">
      ${field3(t('ownerName'), 'name', name, 'text', 'required')}
      ${!isStaff() && !isAdmin() ? field3(t('shopName'), 'shop', db().shop.name, 'text', 'required') : ''}
      ${field3(t('email'), 'email', isStaff() ? '' : p.email, 'email')}
      ${field3(t('phone'), 'phone', isStaff() ? '' : p.phone, 'tel')}
      ${!isStaff() && !isAdmin() ? field3(t('shopAddress'), 'address', p.address) : ''}
      ${ro ? `<div class="demo-note">${t('readOnly')}</div>` : `<button class="btn btn-black" type="submit">${t('save')}</button>`}</fieldset></form>`);
}
function viewPasswordChange() {
  return page3(t('changePassword'), '', isAdmin() ? 'admin-settings' : 'settings', `
    <form data-form="password" class="form-card">
      ${pwField(t('currentPassword'), 'current', '')}
      ${pwField(t('newPassword'), 'next', '', 'new-password')}
      ${pwField(t('confirmPassword'), 'confirm', '', 'new-password')}
      <button class="btn btn-black" type="submit">${t('changePassword')}</button></form>`);
}
function viewNotifControl() {
  const prefs = c3().notifPrefs;
  const rows = [['newOrder', 'prefNewOrder'], ['message', 'prefMessage'], ['lowStock', 'prefLowStock'],
    ['automationFail', 'prefAutomationFail'], ['dailyReport', 'prefDailyReport'], ['marketing', 'prefMarketing']];
  return page3(t('notifControl'), '', 'settings',
    `<div class="form-card">${rows.map(([k, lk]) =>
      toggleRow(t(lk), '', prefs[k], 'c3-notif-pref', `data-k="${k}"`, role() === 'viewer')).join('')}</div>`);
}

/* ----- categories ----- */
function viewCategories() {
  const cats = Object.create(null);
  db().products.forEach(p => { cats[p.category] = cats[p.category] || { n: 0, color: p.color }; cats[p.category].n++; });
  const list = Object.entries(cats);
  return page3(t('categoriesTitle'), '', 'menu',
    list.length ? `<div class="grid-2">${list.map(([name, v]) => `
      <button class="row-card" data-act="c3-category" data-cat="${esc(name)}">
        <span class="row-ico" style="background:${safeColor(v.color)};color:#000">${I.tag}</span>
        <span><span class="r-title">${esc(name)}</span><br>
        <span class="r-sub">${t('categoryProducts').replace('{n}', v.n)}</span></span>
        <span class="r-end">${I.chev}</span></button>`).join('')}</div>`
      : emptyState(I.tag, t('noCategories'), t('noCategoriesSub')));
}
function viewCategoryDetail(cat) {
  const list = db().products.filter(p => p.category === cat);
  return page3(cat, t('categoryProducts').replace('{n}', list.length), 'categories',
    list.length ? list.map(productCard).join('') : emptyState(I.box, t('noProducts'), t('noProductsSub')));
}

/* ----- AI / MCP / Sheets / visitors / health (demo-simulated) ----- */
function viewAiChat() {
  if (lockedFor('ai')) return lockPage('ai', t('aiChatTitle'));
  return page3(t('aiChatTitle'), t('demoSimulated'), 'menu', `
    <div class="chat-box">${c3().aiChat.map(m => `<div class="bubble ${m.from === 'me' ? 'me' : 'them'}">
      ${esc(m.textKey ? t(m.textKey) : m.text)}</div>`).join('')}</div>
    <div class="chip-row">
      ${['aiAskSales', 'aiAskStock', 'aiAskTip'].map(k =>
        `<button class="chip" data-act="c3-ai-ask" data-k="${k}">${t(k)}</button>`).join('')}</div>
    <form data-form="ai-chat" class="chat-form">
      <div class="input-wrap" style="flex:1"><input name="text" placeholder="${t('aiPlaceholder')}" autocomplete="off"></div>
      <button class="chat-send" type="submit" aria-label="${t('send')}">${I.send}</button></form>`);
}
function aiReply(q) {
  const bn = S.lang === 'bn';
  const sales = db().orders.filter(o => ['confirmed', 'shipped', 'delivered'].includes(o.status))
    .reduce((s, o) => s + orderTotal(o).total, 0);
  const low = db().products.filter(p => p.stock <= 5);
  if (/বিক্রি|sales|sell/i.test(q))
    return bn ? `আজকের নিশ্চিত বিক্রি ${money(sales)}, মোট অর্ডার ${db().orders.length}টি। পেন্ডিং অর্ডারগুলো কনফার্ম করলেই বিক্রি আরো বাড়বে।`
      : `Confirmed sales today: ${money(sales)} from ${db().orders.length} orders. Confirming pending orders will push it higher.`;
  if (/স্টক|stock/i.test(q))
    return low.length
      ? (bn ? `স্টক কম: ${low.map(p => p.name + ' (' + p.stock + ')').join(', ')}। শীঘ্রই রিস্টক করুন।`
            : `Low stock: ${low.map(p => p.name + ' (' + p.stock + ')').join(', ')}. Restock soon.`)
      : (bn ? 'সব পণ্যের স্টক ঠিক আছে।' : 'All products are well stocked.');
  if (/টিপস|tip|বাড়া|grow/i.test(q))
    return bn ? 'টিপস: অসম্পূর্ণ অর্ডারে WhatsApp রিমাইন্ডার চালু করুন, সেরা পণ্যে ছোট কুপন দিন, আর সন্ধ্যা ৭-৯টায় Facebook পোস্ট দিন, তখন ভিজিটর সবচেয়ে বেশি।'
      : 'Tip: enable WhatsApp reminders for incomplete orders, add a small coupon on your best product, and post on Facebook between 7-9pm when visitors peak.';
  return bn ? 'বুঝেছি। ডেমো মোডে আমি বিক্রি, স্টক আর টিপস নিয়ে উত্তর দিতে পারি। আসল ব্যাকএন্ড এলে পুরো শপের ডেটা দেখে উত্তর দেবো।'
    : 'Got it. In demo mode I can answer about sales, stock and tips. With the real backend I will answer from your full shop data.';
}
function viewMcpAdd() {
  if (lockedFor('mcp')) return lockPage('mcp', t('mcpTitle'));
  return page3(t('mcpTitle'), t('mcpSub'), 'menu', `
    <form data-form="mcp" class="form-card">
      <div class="field"><label>${t('mcpInputLabel')}</label>
      <textarea class="input-area" name="text" placeholder="${t('mcpPlaceholder')}"></textarea></div>
      <button class="btn btn-yellow" type="submit">${I.spark} ${t('mcpParse')}</button>
      <p class="demo-eyebrow">${t('demoSimulated')}</p></form>`);
}
function viewSheets() {
  if (lockedFor('sheets')) return lockPage('sheets', t('sheetsTitle'));
  const sh = c3().sheets;
  return page3(t('sheetsTitle'), t('sheetsSub'), 'menu', `
    <div class="form-card">
      <div class="kv"><span class="k">${t('sheetsTitle')}</span>
        <span class="v"><span class="status ${sh.connected ? 'confirmed' : 'cancelled'}">${sh.connected ? t('sheetsConnected') : t('sheetsNotConnected')}</span></span></div>
      ${sh.connected ? `<div class="kv"><span class="k">${esc(sh.sheetName)}</span>
        <span class="v">${t('lastSync')}: ${sh.lastSyncMins == null ? '—' : ago(sh.lastSyncMins)}</span></div>` : ''}
    </div>
    ${sh.connected
      ? `<div class="btn-row"><button class="btn btn-yellow" data-act="c3-sheets-sync">${I.sync} ${t('syncNow')}</button>
         <button class="btn btn-danger" data-act="c3-sheets-toggle">${t('disconnectSheets')}</button></div>
         <div class="section-head"><h2>${t('syncLog')}</h2></div>
         ${sh.log.length ? sh.log.map(l => `<div class="list-card"><div class="list-top">
           <div class="list-name">${esc(l.text)}</div><div class="list-sub">${ago(l.minsAgo)}</div></div></div>`).join('')
           : emptyState(I.sheet, t('noAutoLog'), t('noAutoLogSub'))}`
      : `<form data-form="sheets-connect" class="form-card">
           ${field3(t('shopName'), 'sheetName', db().shop.name + ' — ' + t('orders'))}
           <button class="btn btn-yellow" type="submit">${I.sheet} ${t('connectSheets')}</button>
           <p class="demo-eyebrow">${t('demoSimulated')}</p></form>`}`);
}
function viewVisitors() {
  if (lockedFor('visitors')) return lockPage('visitors', t('visitorAnalytics'));
  const v = c3().visitors;
  if (!v.today && !v.week) return page3(t('visitorAnalytics'), '', 'menu',
    emptyState(I.globe, t('noVisitors'), t('noVisitorsSub')));
  const srcLabel = { facebook: t('srcFacebook'), google: t('srcGoogle'), direct: t('srcDirect'), other: t('srcOther') };
  return page3(t('visitorAnalytics'), t('demoSimulated'), 'menu', `
    <div class="stat-row">
      <div class="stat-card"><div class="s-label">${t('visitorsToday')}</div><div class="s-num">${numOf(v.today)}</div></div>
      <div class="stat-card"><div class="s-label">${t('visitorsWeek')}</div><div class="s-num">${numOf(v.week).toLocaleString('en-IN')}</div></div>
      <div class="stat-card"><div class="s-label">${t('conversionRate')}</div><div class="s-num">${numOf(v.conversion)}%</div></div>
      <div class="stat-card"><div class="s-label">${t('websiteUsers')}</div><div class="s-num">${db().shop.websiteUsers.toLocaleString('en-IN')}</div></div>
    </div>
    <div class="form-card"><h3>${t('visitorsWeek')}</h3>${barChart(v.daily)}</div>
    <div class="form-card"><h3>${t('trafficSources')}</h3>
      ${v.sources.map(s => pctBar(srcLabel[s.key] || s.key, numOf(s.pct), numOf(s.pct) + '%')).join('')}</div>`);
}
function viewSiteHealth() {
  if (lockedFor('health')) return lockPage('health', t('siteHealth'));
  const h = c3().health;
  const label = { ssl: 'checkSsl', speed: 'checkSpeed', mobile: 'checkMobile', checkout: 'checkCheckout', images: 'checkImages', backup: 'checkBackup' };
  return page3(t('siteHealth'), t('demoSimulated'), 'menu', `
    <div class="hero"><div class="hero-label">${t('healthScore')}</div>
      <div class="hero-num">${h.checkedMins == null ? '—' : numOf(h.score) + '/100'}</div>
      <div class="hero-note">${t('lastChecked')}: ${h.checkedMins == null ? t('notChecked') : ago(h.checkedMins)}</div>
      <div class="hero-ico">${I.shield}</div></div>
    <div class="form-card">${h.checks.map(ch => `<div class="kv">
      <span class="k" style="color:var(--text)">${t(label[ch.key])}</span>
      <span class="status ${ch.ok ? 'confirmed' : 'cancelled'}">${ch.ok ? t('checkOk') : t('checkFix')}</span></div>`).join('')}
    </div>
    <button class="btn btn-yellow" data-act="c3-health-run">${I.sync} ${t('runCheck')}</button>`);
}

/* ----- admin ----- */
function viewAdminLogin() {
  return `<div class="login-wrap">
    <div class="login-head"><div class="fs-badge lg"><img src="assets/img/fs-logo.png" alt="FS"></div>
      <h1>${t('adminPanel')}</h1><p>${t('adminLoginSub')}</p></div>
    <div class="login-card"><h2 style="margin-top:0">${t('adminLogin')}</h2>
      <form data-form="admin-login">
        <div class="field"><label>${t('adminId')}</label>
          <div class="input-wrap">${I.shield}<input name="admin" type="email" placeholder="admin@fluctuate.app" autocomplete="username" required></div></div>
        ${pwField(t('password'), 'pass', '')}
        <button class="btn btn-black" type="submit">${t('loginBtn')}</button>
      </form>
      <p class="demo-eyebrow">${t('demoAuthNote')}<br><button data-act="go" data-to="login">${t('backToLogin')}</button></p>
    </div></div>`;
}
function adminRevenue() {
  return c3().admin.clients.filter(cl => cl.active)
    .reduce((s, cl) => s + planByName(cl.plan).price.monthly, 0);
}
function clientCard(cl) {
  return `<button class="list-card" data-act="c3-admin-client" data-id="${esc(cl.id)}">
    <div class="list-top"><div><div class="list-name">${esc(cl.shop)}</div>
    <div class="list-sub">${esc(cl.owner)} • ${esc(cl.id)}</div>
    <div class="list-sub">${t('ordersTotal')}: ${numOf(cl.orders)}</div></div>
    <div style="text-align:right"><span class="plan-band">${esc(cl.plan)}</span>
    <div style="margin-top:6px"><span class="status ${cl.active ? 'confirmed' : 'cancelled'}">${cl.active ? t('clientActive') : t('clientPaused')}</span></div>
    </div></div></button>`;
}
function viewAdmin() {
  const a = c3().admin;
  return page3(t('adminDashboard'), 'Fluctuate', '', `
    <div class="stat-row">
      <div class="stat-card"><div class="s-label">${t('totalClients')}</div><div class="s-num">${a.clients.length}</div></div>
      <div class="stat-card"><div class="s-label">${t('activeClients')}</div><div class="s-num">${a.clients.filter(c => c.active).length}</div></div>
      <div class="stat-card"><div class="s-label">${t('monthlyRevenue')}</div><div class="s-num">${money(adminRevenue())}</div></div>
    </div>
    ${navRow(I.users, '#FFE45C', t('clients'), '', 'admin-clients')}
    ${navRow(I.plus, '#BBF7D0', t('createClient'), '', 'admin-create')}
    ${navRow(I.gear, '#E4E4E7', t('systemSettings'), t('featureToggles'), 'admin-settings')}
    <div class="section-head"><h2>${t('clients')}</h2><button data-act="go" data-to="admin-clients">${t('seeAll')}</button></div>
    ${a.clients.slice(0, 3).map(clientCard).join('')}`, 'admin');
}
function viewAdminClients() {
  return page3(t('clients'), t('customersSub').replace('{n}', c3().admin.clients.length), 'admin',
    `<button class="btn btn-yellow" data-act="go" data-to="admin-create" style="margin-bottom:14px">${I.plus} ${t('createClient')}</button>`
    + c3().admin.clients.map(clientCard).join(''), 'admin-clients');
}
function viewAdminCreate() {
  return page3(t('createClient'), '', 'admin-clients', `
    <form data-form="admin-create" class="form-card">
      ${field3(t('shopName'), 'shop', '', 'text', 'required')}
      ${field3(t('ownerName'), 'owner', '', 'text', 'required')}
      ${field3(t('phone'), 'phone', '', 'tel', 'required placeholder="01XXXXXXXXX"')}
      <div class="field"><label>${t('plan')}</label><div class="input-wrap"><select name="plan">
        ${PLANS.map(p => `<option value="${p.name}">${p.name}</option>`).join('')}</select></div></div>
      ${pwField(t('initialPassword'), 'pass', '', 'new-password')}
      <button class="btn btn-black" type="submit">${t('createClient')}</button></form>`, 'admin-clients');
}
function viewAdminClient(id) {
  const cl = c3().admin.clients.find(x => x.id === id);
  if (!cl) return viewAdminClients();
  return page3(t('clientDetail'), cl.id, 'admin-clients', `
    <div class="form-card">
      <div class="kv"><span class="k">${t('shopName')}</span><span class="v">${esc(cl.shop)}</span></div>
      <div class="kv"><span class="k">${t('ownerName')}</span><span class="v">${esc(cl.owner)}</span></div>
      <div class="kv"><span class="k">${t('phone')}</span><span class="v">${esc(cl.phone)}</span></div>
      <div class="kv"><span class="k">${t('currentPlan')}</span><span class="v">${esc(cl.plan)}</span></div>
      <div class="kv"><span class="k">${t('ordersTotal')}</span><span class="v">${numOf(cl.orders)}</span></div>
      <div class="kv"><span class="k">${t('joinedAgo').replace('{n}', numOf(cl.joinedDays))}</span>
        <span class="status ${cl.active ? 'confirmed' : 'cancelled'}">${cl.active ? t('clientActive') : t('clientPaused')}</span></div>
    </div>
    <div class="form-card"><h3>${t('plan')}</h3>
      <div class="chip-row" style="padding-bottom:4px">${PLANS.map(p =>
        `<button class="chip ${cl.plan === p.name ? 'active' : ''}" data-act="c3-admin-client-plan" data-id="${esc(cl.id)}" data-plan="${esc(p.name)}">${p.name}</button>`).join('')}</div>
    </div>
    <button class="btn ${cl.active ? 'btn-danger' : 'btn-yellow'}" data-act="c3-admin-client-toggle" data-id="${esc(cl.id)}">
      ${cl.active ? t('pauseClient') : t('resumeClient')}</button>`, 'admin-clients');
}
function viewAdminSettings() {
  const a = c3().admin;
  const featRows = [['automation', 'automation'], ['inbox', 'inbox'], ['aiChat', 'aiChat'],
    ['mcp', 'mcpAdd'], ['sheets', 'sheetsSync'], ['coupons', 'coupons']];
  return page3(t('systemSettings'), '', 'admin', `
    <div class="section-head" style="margin-top:0"><h2>${t('featureToggles')}</h2></div>
    <div class="form-card">${featRows.map(([k, lk]) =>
      toggleRow(t(lk), '', a.features[k], 'c3-admin-feature', `data-k="${k}"`)).join('')}</div>
    <div class="form-card">
      ${toggleRow(t('maintenanceMode'), t('maintenanceSub'), a.system.maintenance, 'c3-admin-system', 'data-k="maintenance"')}
      ${toggleRow(t('newSignups'), '', a.system.signups, 'c3-admin-system', 'data-k="signups"')}
    </div>
    <form data-form="admin-announce" class="form-card"><h3>${t('announcement')}</h3>
      <textarea class="input-area" name="text">${esc(a.system.announcement)}</textarea>
      <p class="list-sub" style="margin:8px 0 12px">${t('announcementSub')}</p>
      <button class="btn btn-black" type="submit">${t('save')}</button></form>
    <div class="form-card">
      <button class="set-row" data-act="go" data-to="profile-edit"><span class="r-title">${t('profileEdit')}</span><span class="r-end">${I.chev}</span></button>
      <button class="set-row" data-act="go" data-to="password-change"><span class="r-title">${t('changePassword')}</span><span class="r-end">${I.chev}</span></button>
      <button class="set-row" data-act="legal" data-k="privacy"><span class="r-title">${t('privacy')}</span><span class="r-end">${I.chev}</span></button>
    </div>
    <button class="btn btn-danger" data-act="logout">${I.exit} ${t('logout')}</button>`, 'admin-settings');
}

/* ----- router ----- */
function view3(r, param) {
  const adminRoutes = ['admin', 'admin-clients', 'admin-create', 'admin-client', 'admin-settings'];
  if (adminRoutes.includes(r) && !isAdmin()) return viewAdminLogin();
  switch (r) {
    case 'customers': return viewCustomers();
    case 'customer-detail': return viewCustomerDetail(param);
    case 'reports': return viewReports();
    case 'automation': return viewAutomation();
    case 'automation-log': return viewAutomationLog();
    case 'courier': return viewCourier();
    case 'courier-add': return viewCourierAdd();
    case 'shipment-detail': return viewShipmentDetail(param);
    case 'inbox': return viewInbox();
    case 'chat': return viewChat(param);
    case 'coupons': return viewCoupons();
    case 'coupon-add': return viewCouponAdd();
    case 'delivery-settings': return viewDeliverySettings();
    case 'incomplete': return viewIncomplete();
    case 'staff': return viewStaff();
    case 'staff-add': return viewStaffAdd();
    case 'staff-detail': return viewStaffDetail(param);
    case 'plans': return viewPlans();
    case 'plan-detail': return viewPlanDetail(param);
    case 'payment': return viewPayment(param);
    case 'subscription': return viewSubscription();
    case 'legal': return viewLegal(param);
    case 'help': return viewHelp();
    case 'notif-control': return viewNotifControl();
    case 'profile-edit': return viewProfileEdit();
    case 'password-change': return viewPasswordChange();
    case 'categories': return viewCategories();
    case 'category-detail': return viewCategoryDetail(param);
    case 'ai-chat': return viewAiChat();
    case 'mcp-add': return viewMcpAdd();
    case 'sheets': return viewSheets();
    case 'visitors': return viewVisitors();
    case 'site-health': return viewSiteHealth();
    case 'admin': return viewAdmin();
    case 'admin-clients': return viewAdminClients();
    case 'admin-create': return viewAdminCreate();
    case 'admin-client': return viewAdminClient(param);
    case 'admin-settings': return viewAdminSettings();
    default: return null;
  }
}

/* ----- actions ----- */
/* Action-level authorization (round-2): hiding a button is not a guard.
   Every mutating click/form handler re-checks session type + role here, so
   an injected element (data-act / data-form) cannot act above its role.
   Matrix: viewer = read-only (navigation + own lang/theme only);
   handler = orders/inbox/incomplete/customer-note only;
   manager = shop operations, never staff or billing;
   owner = whole shop, never admin; admin = admin panel only;
   no session = login/legal/help/forgot only. */
const ADMIN_ACTS = ['c3-admin-client', 'c3-admin-client-toggle', 'c3-admin-client-plan',
  'c3-admin-feature', 'c3-admin-system'];
const OWNER_ACTS = ['c3-staff', 'c3-staff-reset', 'c3-staff-remove',
  'c3-plan-cycle', 'c3-plan-detail', 'c3-plan-choose', 'c3-pay-method', 'copy-number'];
const MANAGER_ACTS = ['c3-auto-toggle', 'c3-auto-test', 'c3-courier-toggle',
  'c3-coupon-toggle', 'c3-coupon-delete', 'c3-shipment-refresh',
  'c3-sheets-toggle', 'c3-sheets-sync', 'c3-health-run', 'c3-ai-ask',
  'product-delete', 'stock-step'];
const HANDLER_ACTS = ['order-status', 'c3-incomplete-convert', 'c3-incomplete-dismiss'];
const VIEW_ACTS = ['go', 'soon', 'legal', 'c3-faq', 'orders-tab', 'order', 'product',
  'notif-filter', 'notif', 'c3-customer', 'c3-report-range', 'c3-shipment',
  'c3-category', 'lang', 'theme', 'pw-toggle', 'arc-close', 'logout', 'exit-demo'];
function denyToast(act) {
  toast(OWNER_ACTS.includes(act) && isStaff() ? t('staffNoBilling')
    : role() === 'viewer' ? t('readOnly') : t('handlerLimited'));
  return false;
}
function guardAction(el) {
  const act = el.dataset.act, r = role();
  if (act === 'call' || act === 'sms') {
    /* Support number is public (help page); customer numbers need a
       non-viewer shop session. */
    if (el.dataset.phone === '09612-880044') return true;
    return ['owner', 'manager', 'handler'].includes(r) ? true : denyToast(act);
  }
  if (!S.session)
    return ['go', 'soon', 'legal', 'c3-faq', 'pw-toggle', 'login-tab', 'enter-demo',
      'lang', 'theme'].includes(act) ? true : denyToast(act);
  if (act === 'enter-demo' || act === 'login-tab') return denyToast(act);
  if (r === 'admin')
    return ADMIN_ACTS.includes(act) || VIEW_ACTS.includes(act) ? true : denyToast(act);
  if (ADMIN_ACTS.includes(act)) return denyToast(act);
  if (OWNER_ACTS.includes(act)) return r === 'owner' ? true : denyToast(act);
  if (MANAGER_ACTS.includes(act))
    return ['owner', 'manager'].includes(r) ? true : denyToast(act);
  if (HANDLER_ACTS.includes(act))
    return ['owner', 'manager', 'handler'].includes(r) ? true : denyToast(act);
  if (act === 'demo-toggle') return r === 'owner' ? true : denyToast(act);
  if (act === 'arc' || act === 'step' || act === 'notif-read-all' || act === 'c3-notif-pref'
      || act === 'c3-thread' || act === 'c3-inbox-filter')
    return r !== 'viewer' ? true : denyToast(act);
  return VIEW_ACTS.includes(act) ? true : denyToast(act);
}
function routeAllowed(name) {
  if (name.startsWith('soon:')) return true;
  const r = role();
  if (!S.session) return ['login', 'legal', 'forgot', 'admin-login', 'help'].includes(name);
  if (r === 'admin')
    return name.startsWith('admin') || ['profile-edit', 'password-change', 'legal',
      'help', 'notifications', 'login'].includes(name);
  if (name.startsWith('admin')) return false;
  if (['staff', 'staff-add', 'staff-detail'].includes(name)) return r === 'owner';
  if (['plans', 'plan-detail', 'payment', 'subscription'].includes(name)) return r === 'owner';
  if (['inbox', 'chat'].includes(name)) return r !== 'viewer';
  if (name === 'order-add') return r !== 'viewer';
  if (['product-add', 'delivery-settings', 'coupon-add', 'courier-add',
       'ai-chat', 'mcp-add', 'sheets', 'site-health', 'visitors'].includes(name))
    return ['owner', 'manager'].includes(r);
  if (name === 'password-change') return r !== 'viewer';
  return true;
}
function routeDenyMsg(name) {
  if (['staff', 'staff-add', 'staff-detail'].includes(name)) return t('staffOwnerOnly');
  if (['plans', 'plan-detail', 'payment', 'subscription'].includes(name)) return t('staffNoBilling');
  return role() === 'viewer' ? t('readOnly') : t('handlerLimited');
}
function guardForm(kind) {
  const r = role();
  if (kind === 'forgot' || kind === 'admin-login') return !S.session;
  if (kind === 'admin-create' || kind === 'admin-announce') return r === 'admin';
  if (kind === 'profile' || kind === 'password')
    return !!S.session && r !== 'viewer';
  if (!S.session || r === 'admin' || r === 'viewer') return false;
  if (kind === 'staff-add' || kind === 'staff-edit' || kind === 'payment') return r === 'owner';
  if (['coupon-add', 'courier-add', 'delivery', 'ai-chat', 'mcp', 'sheets-connect'].includes(kind))
    return ['owner', 'manager'].includes(r);
  return ['customer-note', 'chat'].includes(kind);
}
function handleAct3(el) {
  const act = el.dataset.act;
  if (act === 'legal') { go('legal', el.dataset.k); return true; }
  if (!act.startsWith('c3-')) return false;
  const id = el.dataset.id;
  switch (act) {
    case 'c3-customer': go('customer-detail', id); break;
    case 'c3-report-range': ui.reportRange = el.dataset.r; render(); break;
    case 'c3-auto-toggle': { const r = c3().autoRules.find(x => x.id === id);
      if (r) { r.on = !r.on; save(); render(); toast(t(r.on ? 'ruleOn' : 'ruleOff')); } break; }
    case 'c3-auto-test': { const r = c3().autoRules.find(x => x.id === id);
      if (r) { c3().autoLog.unshift({ id: 'al' + Date.now(), ruleKey: r.key,
        target: db().shop.owner + ' • ' + t('testRun'), status: 'sent', minsAgo: 0 });
        save(); render(); toast(t('testSent')); } break; }
    case 'c3-courier-toggle': { const cr = c3().couriers.find(x => x.id === id);
      if (cr) { cr.on = !cr.on; save(); render(); toast(cr.name + ' — ' + t(cr.on ? 'clientActive' : 'clientPaused')); } break; }
    case 'c3-shipment': go('shipment-detail', id); break;
    case 'c3-shipment-refresh': { const s = c3().shipments.find(x => x.id === id);
      if (s) { s.stage = Math.min(3, s.stage + 1); save(); render(); toast(t('trackingUpdated')); } break; }
    case 'c3-inbox-filter': ui.inboxFilter = el.dataset.f; render(); break;
    case 'c3-thread': go('chat', id); break;
    case 'c3-coupon-toggle': { const cp = c3().coupons.find(x => x.id === id);
      if (cp) { cp.active = !cp.active; save(); render(); toast(cp.code + ' — ' + t(cp.active ? 'clientActive' : 'clientPaused')); } break; }
    case 'c3-coupon-delete':
      if (confirm(t('confirmDeleteCoupon'))) { c3().coupons = c3().coupons.filter(x => x.id !== id);
        save(); render(); toast(t('couponDeleted')); } break;
    case 'c3-incomplete-convert': { const x = c3().incomplete.find(v => v.id === id);
      if (x) { const prod = prodById(x.pid);
        const maxId = db().orders.reduce((m, o) => Math.max(m, parseInt(String(o.id).replace(/\D/g, '')) || 0), 1042);
        const oid = 'FD-' + (maxId + 1);
        db().orders.unshift({ id: oid, customer: x.name, phone: x.phone, address: '', district: 'ঢাকা',
          status: 'pending', minsAgo: 0,
          items: [{ pid: x.pid, name: x.product, price: prod ? effPrice(prod) : x.amount, qty: 1 }],
          delivery: c3().delivery.inside, assignedTo: null });
        c3().incomplete = c3().incomplete.filter(v => v.id !== id);
        save(); toast(t('incompleteConverted')); go('order-detail', oid); } break; }
    case 'c3-incomplete-dismiss':
      c3().incomplete = c3().incomplete.filter(v => v.id !== id);
      save(); render(); toast(t('incompleteDismissed')); break;
    case 'c3-staff': go('staff-detail', id); break;
    case 'c3-staff-reset': toast(t('staffPasswordReset').replace('{p}', 'staff' + Math.floor(1000 + Math.random() * 9000))); break;
    case 'c3-staff-remove':
      if (confirm(t('confirmRemoveStaff'))) { db().staff = db().staff.filter(x => x.id !== id);
        save(); toast(t('staffRemoved')); go('staff'); } break;
    case 'c3-plan-cycle': ui.planCycle = el.dataset.c; render(); break;
    case 'c3-plan-detail': go('plan-detail', el.dataset.plan); break;
    case 'c3-plan-choose': ui.payPlan = el.dataset.plan; go('payment', el.dataset.plan); break;
    case 'c3-pay-method': ui.payMethod = el.dataset.m; render(); break;
    case 'c3-faq': ui.faqOpen = ui.faqOpen === Number(el.dataset.i) ? -1 : Number(el.dataset.i); render(); break;
    case 'c3-notif-pref': c3().notifPrefs[el.dataset.k] = !c3().notifPrefs[el.dataset.k];
      save(); render(); toast(t('saved')); break;
    case 'c3-category': go('category-detail', el.dataset.cat); break;
    case 'c3-ai-ask': { const q = t(el.dataset.k);
      c3().aiChat.push({ from: 'me', text: q }, { from: 'ai', text: aiReply(q) });
      save(); render(); break; }
    case 'c3-sheets-toggle': c3().sheets.connected = false; save(); render(); toast(t('sheetsNotConnected')); break;
    case 'c3-sheets-sync': { const sh = c3().sheets; sh.lastSyncMins = 0;
      const latest = db().orders[0];
      if (latest) sh.log.unshift({ text: latest.id, minsAgo: 0 });
      save(); render(); toast(t('syncDone')); } break;
    case 'c3-health-run': { const h = c3().health; h.checkedMins = 0;
      h.score = Math.round(h.checks.filter(ch => ch.ok).length / h.checks.length * 100);
      save(); render(); toast(t('healthChecked')); } break;
    case 'c3-admin-client': go('admin-client', id); break;
    case 'c3-admin-client-toggle': { const cl = c3().admin.clients.find(x => x.id === id);
      if (cl) { cl.active = !cl.active; save(); render(); toast(cl.shop + ' — ' + t(cl.active ? 'clientActive' : 'clientPaused')); } break; }
    case 'c3-admin-client-plan': { const cl = c3().admin.clients.find(x => x.id === id);
      if (cl) { cl.plan = el.dataset.plan; save(); render(); toast(cl.shop + ' — ' + cl.plan); } break; }
    case 'c3-admin-feature': c3().admin.features[el.dataset.k] = !c3().admin.features[el.dataset.k];
      save(); render(); toast(t('saved')); break;
    case 'c3-admin-system': c3().admin.system[el.dataset.k] = !c3().admin.system[el.dataset.k];
      save(); render(); toast(t('saved')); break;
    default: return false;
  }
  return true;
}

/* ----- forms ----- */
function handleForm3(form) {
  const kind = form.dataset.form;
  const fd = new FormData(form);
  const val = k => String(fd.get(k) || '').trim();
  const num = k => Number(fd.get(k)) || 0;
  if (!guardForm(kind)) {
    toast(['staff-add', 'staff-edit'].includes(kind) ? t('staffOwnerOnly')
      : kind === 'payment' ? t('staffNoBilling')
      : role() === 'viewer' ? t('readOnly') : t('handlerLimited'));
    return;
  }
  switch (kind) {
    case 'forgot':
      if (!val('shop')) { toast(t('loginError')); return; }
      toast(t('resetSent')); go('login'); break;
    case 'admin-login': {
      const email = val('admin'), pass = form.querySelector('[name=pass]') ? form.querySelector('[name=pass]').value : '';
      if (!email.includes('@') || !pass) { toast(t('loginError')); return; }
      window.FluctuateAuth.signIn(email, pass)
        .then(user => window.FluctuateAuth.profile(user.id))
        .then(prof => {
          if (!prof || prof.role !== 'admin') throw new Error('not admin');
          S.mode = 'live';
          S.session = { type: 'admin', name: prof.full_name || 'Fluctuate Admin' };
          save(); go('admin');
        })
        .catch(() => { window.FluctuateAuth.signOut(); toast(t('loginError')); });
      break; }
    case 'admin-create': {
      const maxN = c3().admin.clients.reduce((m, c) => Math.max(m, parseInt(c.id.replace(/\D/g, '')) || 4020), 4020);
      c3().admin.clients.unshift({ id: 'SHOP-' + (maxN + 1), shop: val('shop'), owner: val('owner'),
        phone: val('phone'), plan: val('plan') || 'Free', orders: 0, active: true, joinedDays: 0 });
      save(); toast(t('clientCreated')); go('admin-clients'); break; }
    case 'admin-announce':
      c3().admin.system.announcement = val('text'); save(); render(); toast(t('saved')); break;
    case 'customer-note': { const c = c3().customers.find(x => x.id === form.dataset.id);
      if (c) { c.note = val('note'); save(); toast(t('noteSaved')); render(); } break; }
    case 'courier-add':
      c3().couriers.push({ id: 'cr' + Date.now(), name: val('name'), on: true,
        inside: num('inside'), outside: num('outside'), days: val('days') || '2-3' });
      save(); toast(t('courierAdded')); go('courier'); break;
    case 'coupon-add':
      c3().coupons.unshift({ id: 'cp' + Date.now(), code: val('code').toUpperCase(), type: val('type'),
        value: num('value'), minOrder: num('minOrder'), used: 0, limit: num('limit') || 100,
        active: true, expiryDays: num('expiryDays') || 30 });
      save(); toast(t('couponAdded')); go('coupons'); break;
    case 'delivery':
      Object.assign(c3().delivery, { inside: num('inside'), outside: num('outside'),
        freeAbove: num('freeAbove'), codFee: num('codFee'),
        insideDays: val('insideDays'), outsideDays: val('outsideDays') });
      save(); toast(t('deliverySaved')); render(); break;
    case 'staff-add': {
      const maxN = db().staff.reduce((m, s) => Math.max(m, parseInt(s.id.replace(/\D/g, '')) || 0), 0);
      db().staff.push({ id: 'STF-' + String(maxN + 1).padStart(2, '0'), name: val('name'),
        phone: val('phone'), role: val('role') || 'handler' });
      save(); toast(t('staffAdded')); go('staff'); break; }
    case 'staff-edit': { const s = db().staff.find(x => x.id === form.dataset.id);
      if (s) { s.name = val('name'); s.phone = val('phone'); s.role = val('role'); }
      save(); toast(t('staffUpdated')); go('staff'); break; }
    case 'payment': {
      const p = planByName(form.dataset.plan);
      const amount = p.price[ui.planCycle] || p.price.monthly;
      const sender = val('sender'), trxid = val('trxid').toUpperCase();
      if (!/^01\d{9}$/.test(sender.replace(/[\s-]/g, ''))
          || !/^[A-Z0-9]{6,20}$/.test(trxid)) { toast(t('paymentInvalid')); return; }
      /* Manual activation only: submitting a TrxID never upgrades the plan
         by itself, in live or demo. Admin verifies, then activates. */
      c3().subscription.pendingPayment = { plan: p.name, amount, cycle: ui.planCycle,
        method: ui.payMethod === 'nagad' ? 'nagad' : 'bkash', sender, trxid, daysAgo: 0 };
      save(); toast(t('paymentPending')); go('subscription'); break; }
    case 'chat': { const th = c3().threads.find(x => x.id === form.dataset.id);
      const text = val('text'); if (!th || !text) return;
      th.messages.push({ from: 'me', text, minsAgo: 0 },
        { from: 'them', text: t('autoReply'), minsAgo: 0 });
      th.minsAgo = 0; save(); render(); break; }
    case 'ai-chat': { const text = val('text'); if (!text) return;
      c3().aiChat.push({ from: 'me', text }, { from: 'ai', text: aiReply(text) });
      save(); render(); break; }
    case 'mcp': {
      const raw = val('text');
      const bnDigits = raw.replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d));
      const priceM = bnDigits.match(/(?:দাম|price|৳|tk)?\s*(\d{2,6})/i);
      const stockM = bnDigits.match(/(?:স্টক|stock)\s*(\d{1,4})/i);
      const name = raw.split(/[,।\n]/)[0].replace(/(দাম|price|স্টক|stock).*/i, '').trim();
      if (!name) { toast(t('nameRequired')); return; }
      if (!priceM) { toast(t('priceRequired')); return; }
      if (planLimitHit('products')) { toast(t('planLimitProducts')); if (isOwner()) go('plans'); return; }
      db().products.unshift({ id: 'p' + Date.now(), name, price: Number(priceM[1]), salePrice: 0,
        stock: stockM ? Number(stockM[1]) : 10, category: S.lang === 'en' ? 'Clothing' : 'পোশাক',
        color: '#FFE45C', desc: raw });
      save(); toast(t('mcpAdded')); go('products'); break; }
    case 'sheets-connect':
      c3().sheets.connected = true;
      c3().sheets.sheetName = val('sheetName') || db().shop.name;
      c3().sheets.lastSyncMins = 0; save(); render(); toast(t('syncDone')); break;
    case 'profile': {
      c3().profile.email = val('email'); c3().profile.phone = val('phone');
      if (val('address')) c3().profile.address = val('address');
      if (isStaff() || isAdmin()) S.session.name = val('name');
      else { db().shop.owner = val('name'); if (val('shop')) db().shop.name = val('shop');
        if (S.session) S.session.name = val('name'); }
      save(); toast(t('profileSaved')); render(); break; }
    case 'password': {
      if (!val('current')) { toast(t('loginError')); return; }
      if (val('next').length < 6) { toast(t('passwordShort')); return; }
      if (val('next') !== val('confirm')) { toast(t('passwordMismatch')); return; }
      toast(t('passwordChanged')); go(isAdmin() ? 'admin-settings' : 'settings'); break; }
  }
}
document.addEventListener('input', e => {
  if (e.target.id !== 'cust-search') return;
  ui.custQuery = e.target.value;
  const q = ui.custQuery.trim().toLowerCase();
  let list = c3().customers;
  if (q) list = list.filter(c => c.name.toLowerCase().includes(q) || (role() !== 'viewer' && c.phone.includes(q)));
  const box = $('#cust-list');
  if (box) box.innerHTML = list.length ? list.map(customerCard).join('')
    : emptyState(I.search, t('noResults'), t('noResultsSub'));
});

/* ---------- render + events ---------- */
function render() {
  try { renderInner(); } catch (e) {
    localStorage.removeItem(LS);
    S = { lang: 'bn', theme: 'light', session: null, mode: 'live', dbs: { demo: clone(window.DEMO), live: clone(window.EMPTY) } };
    route = { name: 'login', param: null };
    renderInner();
  }
}
function renderInner() {
  applyPrefs();
  const app = $('#app');
  if (!S.session) {
    app.innerHTML = route.name.startsWith('soon:') ? viewSoon(route.param)
      : route.name === 'legal' ? viewLegal(route.param)
      : route.name === 'forgot' ? viewForgot()
      : route.name === 'admin-login' ? viewAdminLogin()
      : route.name === 'help' ? viewHelp()
      : viewLogin();
    bind(); return; }
  const r = route.name;
  app.innerHTML =
    r === 'home' ? viewHome() :
    r === 'orders' ? viewOrders() :
    r === 'order-detail' ? viewOrderDetail(route.param) :
    r === 'order-add' ? viewOrderAdd() :
    r === 'products' ? viewProducts() :
    r === 'product-add' ? viewProductAdd() :
    r === 'product-edit' ? viewProductEdit(route.param) :
    r === 'stock' ? viewStock() :
    r === 'notifications' ? viewNotifications() :
    r === 'menu' ? viewMenu() :
    r === 'settings' ? viewSettings() :
    r.startsWith('soon:') ? viewSoon(route.param) :
    (view3(r, route.param) || viewHome());
  bind();
  const pg=$('#app .page, #app .login-wrap'); if(pg) pg.classList.add(navDir==='back'?'enter-back':'enter-fwd');
  requestAnimationFrame(()=>{ const nav=$('.bottom-nav'), ind=$('.nav-indicator'), act=$('.nav-item.active');
    if(nav&&ind&&act){ const nr=nav.getBoundingClientRect(), ar=act.getBoundingClientRect();
      ind.style.width=(ar.width-8)+'px'; ind.style.transform=`translateX(${ar.left-nr.left+4}px)`; ind.style.opacity='1'; }});
}
function bind() {
  /* data-form submits are handled by document delegation below, so an
     injected form cannot bypass guardForm via a native submit/reload. */
  const lf = $('#login-form');
  if (lf) lf.addEventListener('submit', async e => {
    e.preventDefault();
    if (S.session) return;
    const fd = new FormData(lf);
    const email = (fd.get('shop') || '').trim(), pass = fd.get('pass') || '';
    if (!email.includes('@') || !pass) { toast(t('loginError')); return; }
    try {
      const user = await window.FluctuateAuth.signIn(email, pass);
      const prof = await window.FluctuateAuth.profile(user.id);
      if (!prof) throw new Error('no profile');
      S.mode = 'live';
      S.session = prof && prof.role === 'admin'
        ? { type: 'admin', name: prof.full_name || user.email }
        : prof && prof.role === 'staff'
          ? { type: 'staff', id: prof.id, name: prof.full_name || user.email, role: 'viewer' }
          : { type: 'owner', name: (prof && prof.full_name) || user.email };
      save(); go('home');
    } catch (err) { window.FluctuateAuth.signOut(); toast(t('loginError')); }
  });
  const pf = $('#product-form');
  if (pf) pf.addEventListener('submit', e => {
    e.preventDefault();
    if (!canManageProducts()) { toast(role() === 'viewer' ? t('readOnly') : t('handlerLimited')); return; }
    const fd = new FormData(pf);
    const name = (fd.get('name') || '').trim();
    const price = Number(fd.get('price'));
    if (!name) { toast(t('nameRequired')); return; }
    if (!price || price <= 0) { toast(t('priceRequired')); return; }
    const sale = Number(fd.get('salePrice')) || 0;
    if (sale && sale >= price) { toast(t('salePriceError')); return; }
    const data = { name, price, salePrice: sale,
      stock: Math.max(0, Number(fd.get('stock')) || 0),
      category: (fd.get('category') || '').trim() || '—', desc: (fd.get('desc') || '').trim() };
    if (pf.dataset.id) {
      Object.assign(prodById(pf.dataset.id), data); save(); toast(t('productUpdated')); go('products');
    } else {
      if (planLimitHit('products')) { toast(t('planLimitProducts')); if (isOwner()) go('plans'); return; }
      const colors = ['#FFE45C', '#BFDBFE', '#FECDD3', '#BBF7D0', '#FDE68A', '#DDD6FE'];
      db().products.unshift({ id: 'p' + Date.now(), color: colors[db().products.length % colors.length], ...data });
      save(); toast(t('productAdded')); go('products');
    }
  });
  const of = $('#order-add-form');
  if (of) of.addEventListener('submit', e => {
    e.preventDefault();
    if (!canAct()) { toast(t('readOnly')); return; }
    const fd = new FormData(of);
    const qty = Number($('#qty-val').textContent) || 1;
    const prod = prodById(fd.get('pid'));
    if (planLimitHit('orders')) { toast(t('planLimitOrders')); if (isOwner()) go('plans'); return; }
    if (!prod || prod.stock < qty) { toast(t('notEnoughStock')); return; }
    const maxId = db().orders.reduce((m, o) => Math.max(m, parseInt(String(o.id).replace(/\D/g, '')) || 0), 1042);
    const id = 'FD-' + (maxId + 1);
    db().orders.unshift({ id, customer: (fd.get('customer') || '').trim(), phone: (fd.get('phone') || '').trim(),
      address: (fd.get('address') || '').trim(), district: (fd.get('district') || 'ঢাকা').trim(),
      status: 'pending', minsAgo: 0, items: [{ pid: prod.id, name: prod.name, price: effPrice(prod), qty }], delivery: /ঢাকা|dhaka/i.test(fd.get('district') || '') ? 60 : 120, assignedTo: null });
    prod.stock -= qty;
    db().notifications.unshift({ id: 'n' + Date.now(), type: 'order', title: id, body: (fd.get('customer') || '').trim(), minsAgo: 0, read: false, orderId: id });
    save(); toast(t('orderCreated')); go('order-detail', id);
  });
  const os = $('#order-search');
  if (os) os.addEventListener('input', () => {
    ui.orderQuery = os.value;
    const list = filteredOrders();
    $('#order-list').innerHTML = list.length ? list.map(o => orderCard(o, false)).join('')
      : emptyState(I.search, t('noResults'), t('noResultsSub'));
  });
  const ps = $('#product-search');
  if (ps) ps.addEventListener('input', () => {
    ui.productQuery = ps.value;
    const q = ps.value.trim().toLowerCase();
    let list = db().products;
    if (q) list = list.filter(p => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
    $('#product-list').innerHTML = list.length ? list.map(productCard).join('')
      : emptyState(I.search, t('noResults'), t('noResultsSub'));
  });
}
document.addEventListener('submit', e => {
  const f = e.target.closest && e.target.closest('form[data-form]');
  if (!f) return;
  e.preventDefault();
  handleForm3(f);
});
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (!guardAction(el)) return;
  if (act === 'copy-number') {
    const num = el.dataset.number || '';
    const done = () => toast(t('numberCopied'));
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(num).then(done, done);
    else {
      const ta = document.createElement('textarea');
      ta.value = num; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (err) {}
      ta.remove(); done();
    }
    return;
  }
  if (act === 'pw-toggle') {
    const input = el.parentElement.querySelector('input');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    el.innerHTML = show ? I.eyeOff : I.eye;
    el.setAttribute('aria-label', t(show ? 'hidePassword' : 'showPassword'));
    el.setAttribute('aria-pressed', String(show));
    input.focus();
  }
  else if (handleAct3(el)) { /* extended feature actions */ }
  else if (act === 'go') {
    const to = el.dataset.to;
    if (to.startsWith('soon:')) go('soon:', el.dataset.name || t('comingSoon'));
    else go(to);
  }
  else if (act === 'soon') go('soon:', el.dataset.name || t('comingSoon'));
  else if (act === 'arc') { ui.arcOpen = !ui.arcOpen; render(); }
  else if (act === 'arc-close') { ui.arcOpen = false; render(); }
  else if (act === 'login-tab') { ui.loginTab = el.dataset.tab; render(); }
  else if (act === 'enter-demo') {
    S.dbs.demo = clone(window.DEMO); ui.stockOrder = null;
    S.mode = 'demo';
    if (ui.loginTab === 'staff') {
      const m = window.DEMO.staff[0];
      S.session = { type: 'staff', id: m.id, name: m.name, role: m.role };
    } else S.session = { type: 'owner', name: window.DEMO.shop.owner };
    save(); showSkeleton(()=>{ go('home'); toast(t('demoMode')); });
  }
  else if (act === 'exit-demo') {
    if (window.FluctuateAuth) window.FluctuateAuth.signOut(); S.mode = 'live'; S.session = null; save(); route = { name: 'login', param: null }; render();
  }
  else if (act === 'logout') {
    /* Wipe live-layer data on logout so the next person on this device
       cannot see it; demo seed is reset on next demo entry as before. */
    S.dbs.live = clone(window.EMPTY); S.mode = 'live';
    if (window.FluctuateAuth) window.FluctuateAuth.signOut(); S.session = null; ui = defaultUi(); save(); route = { name: 'login', param: null }; render(); toast(t('loggedOut')); }
  else if (act === 'orders-tab') { ui.orderTab = el.dataset.tab; go('orders'); }
  else if (act === 'order') go('order-detail', el.dataset.id);
  else if (act === 'order-status') {
    const o = db().orders.find(x => x.id === el.dataset.id);
    if (o && el.dataset.st === 'cancelled' && !confirm(t('confirmCancel'))) return;
    if (o) { if (el.dataset.st === 'cancelled' && o.status !== 'cancelled')
        o.items.forEach(it => { const p = prodById(it.pid); if (p) p.stock += it.qty; });
      o.status = el.dataset.st; save(); render();
      toast(t({ confirmed: 'orderConfirmed', shipped: 'orderShipped', delivered: 'orderDelivered', cancelled: 'orderCancelled' }[o.status])); }
  }
  else if (act === 'call') { if (role() === 'viewer') { toast(t('readOnly')); return; } toast(t('calling') + ' ' + el.dataset.phone); }
  else if (act === 'sms') { if (role() === 'viewer') { toast(t('readOnly')); return; } toast(t('smsSent')); }
  else if (act === 'product') go('product-edit', el.dataset.id);
  else if (act === 'product-delete') {
    if (!confirm(t('confirmDelete'))) return;
    const d = db(); d.products = d.products.filter(p => p.id !== el.dataset.id);
    save(); toast(t('productDeleted')); go('products');
  }
  else if (act === 'stock-step') {
    const p = prodById(el.dataset.id);
    if (p) { p.stock = Math.max(0, p.stock + Number(el.dataset.d)); save(); render(); }
  }
  else if (act === 'step') {
    const v = $('#qty-val'); v.textContent = Math.max(1, Number(v.textContent) + Number(el.dataset.d));
  }
  else if (act === 'notif-filter') { ui.notifFilter = el.dataset.f; render(); }
  else if (act === 'notif-read-all') {
    if (role() === 'viewer') { toast(t('readOnly')); return; }
    db().notifications.forEach(n => n.read = true); save(); render(); }
  else if (act === 'notif') {
    const n = db().notifications.find(x => x.id === el.dataset.id);
    if (n) { if (canAct()) { n.read = true; save(); }
      if (n.orderId) go('order-detail', n.orderId);
      else if (n.type === 'message' && canAct()) go('inbox'); else render(); }
  }
  else if (act === 'lang') { S.lang = el.dataset.lang; save(); render(); }
  else if (act === 'theme') { document.documentElement.classList.add('theme-anim'); S.theme = el.dataset.theme; save(); render(); setTimeout(()=>document.documentElement.classList.remove('theme-anim'),420); }
  else if (act === 'demo-toggle') {
    if (S.mode !== 'demo') { S.dbs.demo = clone(window.DEMO); ui.stockOrder = null; }
    S.mode = S.mode === 'demo' ? 'live' : 'demo';
    if (S.session && S.session.type === 'owner') S.session.name = db().shop.owner;
    save(); render();
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && ui.arcOpen) { ui.arcOpen = false; render(); }
});
try { render(); } catch (e) {
  localStorage.removeItem(LS);
  S = { lang: 'bn', theme: 'light', session: null, mode: 'live', dbs: { demo: clone(window.DEMO), live: clone(window.EMPTY) } };
  render();
}
})();
