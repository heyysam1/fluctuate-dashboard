/* Fluctuate Dashboard — demo/seed data layer.
   ALL sample data lives here, clearly separable: state.demo=false gives the clean
   empty app. Later this module is replaced by Supabase queries (same shapes). */
window.DEMO = {
  shop: { id: 'SHOP-4021', name: 'আরোহী ফ্যাশন', owner: 'আরিফুল ইসলাম', plan: 'Premium', websiteUsers: 1284, newUsersToday: 68, salesGrowth: 18 },
  staff: [
    { id: 'STF-01', name: 'রাকিব হাসান', role: 'handler', phone: '01711-445566', demoPassword: 'demo1234' },
    { id: 'STF-02', name: 'তানিয়া আক্তার', role: 'manager', phone: '01819-223344', demoPassword: 'demo1234' },
    { id: 'STF-03', name: 'সাকিব রহমান', role: 'viewer', phone: '01912-778899', demoPassword: 'demo1234' }
  ],
  products: [
    { id: 'p1', sku: 'SKU-001', name: 'কটন পাঞ্জাবি', price: 1450, salePrice: 1250, stock: 42, category: 'পোশাক', color: '#FFE45C', desc: 'প্রিমিয়াম কটন, ঈদ কালেকশন', img: 'assets/img/stitch/32bf5973513e.jpg' },
    { id: 'p2', sku: 'SKU-002', name: 'মিনিমাল ঘড়ি', price: 2200, salePrice: 0, stock: 18, category: 'অ্যাক্সেসরিজ', color: '#E4E4E7', desc: 'মেশ স্ট্র্যাপ, ওয়াটার রেজিস্ট্যান্ট', img: 'assets/img/products/minimal-watch.jpg' },
    { id: 'p3', sku: 'SKU-003', name: 'জামদানি শাড়ি', price: 4800, salePrice: 4200, stock: 6, category: 'পোশাক', color: '#FECDD3', desc: 'হাতে বোনা ঢাকাই জামদানি', img: 'assets/img/products/jamdani-saree.jpg' },
    { id: 'p4', sku: 'SKU-004', name: 'লেদার ওয়ালেট', price: 980, salePrice: 0, stock: 3, category: 'অ্যাক্সেসরিজ', color: '#FDE68A', desc: 'জেনুইন লেদার, RFID প্রোটেকশন', img: 'assets/img/products/leather-wallet.jpg' },
    { id: 'p5', sku: 'SKU-005', name: 'স্নিকার্স — রানার', price: 3100, salePrice: 2650, stock: 27, category: 'জুতা', color: '#BFDBFE', desc: 'হালকা মেশ, দৈনন্দিন ব্যবহারের জন্য', img: 'assets/img/products/runner-sneakers.jpg' },
    { id: 'p6', sku: 'SKU-006', name: 'সিল্ক হিজাব', price: 650, salePrice: 0, stock: 0, category: 'পোশাক', color: '#DDD6FE', desc: 'নরম সিল্ক, ১২টি রঙ', img: 'assets/img/products/silk-hijab.jpg' },
    { id: 'p7', sku: 'SKU-007', name: 'ওয়্যারলেস ইয়ারবাড', price: 2650, salePrice: 1990, stock: 54, category: 'গ্যাজেট', color: '#BBF7D0', desc: 'ENC কল, ৩০ ঘণ্টা ব্যাটারি', img: 'assets/img/products/wireless-earbuds.jpg' },
    { id: 'p8', sku: 'SKU-008', name: 'লেদার সাইড ব্যাগ', price: 1750, salePrice: 0, stock: 12, category: 'ব্যাগ', color: '#FED7AA', desc: 'জেনুইন লেদার, অ্যাডজাস্টেবল স্ট্র্যাপ', img: 'assets/img/stitch/56bc1261f316.jpg' }
  ],
  orders: [
    { id: 'FD-1042', customer: 'সাবিনা ইয়াসমিন', phone: '01711-234567', address: 'বাসা ১২, রোড ৫, ধানমন্ডি', district: 'ঢাকা', status: 'pending', minsAgo: 10, items: [{ pid: 'p1', name: 'কটন পাঞ্জাবি', price: 1250, qty: 1 }], delivery: 60, assignedTo: 'STF-01' },
    { id: 'FD-1041', customer: 'মাহমুদুল হক', phone: '01819-884412', address: 'হোল্ডিং ৪৫, মিরপুর ১০', district: 'ঢাকা', status: 'pending', minsAgo: 18, items: [{ pid: 'p5', name: 'স্নিকার্স — রানার', price: 2650, qty: 1 }], delivery: 60, assignedTo: 'STF-01' },
    { id: 'FD-1040', customer: 'ফারহানা আক্তার', phone: '01912-554321', address: 'জিইসি মোড়, খুলশী', district: 'চট্টগ্রাম', status: 'pending', minsAgo: 32, items: [{ pid: 'p7', name: 'ওয়্যারলেস ইয়ারবাড', price: 1990, qty: 1 }], delivery: 120, assignedTo: null },
    { id: 'FD-1039', customer: 'কামরুল ইসলাম', phone: '01675-981234', address: 'সোনাডাঙ্গা আবাসিক এলাকা', district: 'খুলনা', status: 'pending', minsAgo: 45, items: [{ pid: 'p4', name: 'লেদার ওয়ালেট', price: 980, qty: 1 }], delivery: 120, assignedTo: 'STF-01' },
    { id: 'FD-1038', customer: 'রাফিউজ্জামান', phone: '01755-667788', address: 'উত্তরা সেক্টর ৭, রোড ৩', district: 'ঢাকা', status: 'confirmed', minsAgo: 58, items: [{ pid: 'p2', name: 'মিনিমাল ঘড়ি', price: 2200, qty: 1 }], delivery: 60, assignedTo: 'STF-01' },
    { id: 'FD-1037', customer: 'নুসরাত জাহান', phone: '01303-112233', address: 'বনানী, রোড ১১, বাসা ৮', district: 'ঢাকা', status: 'shipped', minsAgo: 76, items: [{ pid: 'p3', name: 'জামদানি শাড়ি', price: 4200, qty: 1 }], delivery: 60, assignedTo: null },
    { id: 'FD-1036', customer: 'তৌহিদুল ইসলাম', phone: '01521-998877', address: 'জিন্দাবাজার, সিলেট সদর', district: 'সিলেট', status: 'confirmed', minsAgo: 92, items: [{ pid: 'p8', name: 'লেদার সাইড ব্যাগ', price: 1750, qty: 2 }], delivery: 120, assignedTo: null },
    { id: 'FD-1035', customer: 'শারমিন সুলতানা', phone: '01988-445566', address: 'শাহ মখদুম এভিনিউ', district: 'রাজশাহী', status: 'delivered', minsAgo: 180, items: [{ pid: 'p6', name: 'সিল্ক হিজাব', price: 650, qty: 2 }], delivery: 120, assignedTo: null },
    { id: 'FD-1034', customer: 'ইমরান হোসেন', phone: '01777-334455', address: 'নারায়ণগঞ্জ সদর, চাষাড়া', district: 'নারায়ণগঞ্জ', status: 'cancelled', minsAgo: 240, items: [{ pid: 'p7', name: 'ওয়্যারলেস ইয়ারবাড', price: 1990, qty: 1 }], delivery: 100, assignedTo: null }
  ],
  notifications: [
    { id: 'n1', type: 'order', title: 'FD-1042', body: 'সাবিনা ইয়াসমিন — কটন পাঞ্জাবি', minsAgo: 10, read: false, orderId: 'FD-1042' },
    { id: 'n2', type: 'confirm', title: 'FD-1041', body: 'মাহমুদুল হক — কনফার্ম বাকি', minsAgo: 18, read: false, orderId: 'FD-1041' },
    { id: 'n3', type: 'stock', productId: 'p4', title: 'লেদার ওয়ালেট', body: 'স্টক মাত্র ৩টি বাকি', minsAgo: 55, read: false, orderId: null },
    { id: 'n4', type: 'message', title: 'WhatsApp', body: 'ফারহানা আক্তার মেসেজ পাঠিয়েছেন', minsAgo: 130, read: true, orderId: null },
    { id: 'n5', type: 'system', title: 'Fluctuate', body: 'Premium প্ল্যানের মেয়াদ আরো ৬৮ দিন', minsAgo: 1500, read: true, orderId: null }
  ]
};
window.EMPTY = {
  shop: { id: '', name: 'আপনার দোকান', owner: 'মালিক', plan: 'Free', websiteUsers: 0, newUsersToday: 0, salesGrowth: 0 },
  staff: [], products: [], orders: [], notifications: []
};

/* ---------- Extended feature data (demo vs clean) ----------
   Same contract idea: DEMO.c3 = realistic sample, EMPTY.c3 = clean defaults.
   Later replaced by Supabase tables with these shapes. */
window.DEMO.c3 = {
  customers: [
    { id: 'c1', name: 'সাবিনা ইয়াসমিন', phone: '01711-234567', district: 'ঢাকা', orders: 6, spent: 8450, lastDays: 0, note: 'ক্যাশ অন ডেলিভারি পছন্দ করেন' },
    { id: 'c2', name: 'মাহমুদুল হক', phone: '01819-884412', district: 'ঢাকা', orders: 4, spent: 11230, lastDays: 0, note: '' },
    { id: 'c3', name: 'ফারহানা আক্তার', phone: '01912-554321', district: 'চট্টগ্রাম', orders: 3, spent: 5980, lastDays: 1, note: 'সন্ধ্যায় কল দিতে বলেছেন' },
    { id: 'c4', name: 'নুসরাত জাহান', phone: '01303-112233', district: 'ঢাকা', orders: 5, spent: 16900, lastDays: 2, note: 'ভিআইপি ক্রেতা' },
    { id: 'c5', name: 'শারমিন সুলতানা', phone: '01988-445566', district: 'রাজশাহী', orders: 2, spent: 2340, lastDays: 4, note: '' },
    { id: 'c6', name: 'তৌহিদুল ইসলাম', phone: '01521-998877', district: 'সিলেট', orders: 2, spent: 3500, lastDays: 6, note: '' }
  ],
  coupons: [
    { id: 'cp1', code: 'EID10', type: 'percent', value: 10, minOrder: 1000, used: 34, limit: 100, active: true, expiryDays: 12 },
    { id: 'cp2', code: 'FREEDEL', type: 'delivery', value: 0, minOrder: 2000, used: 12, limit: 50, active: true, expiryDays: 5 },
    { id: 'cp3', code: 'NEW200', type: 'flat', value: 200, minOrder: 1500, used: 50, limit: 50, active: false, expiryDays: -2 }
  ],
  autoRules: [
    { id: 'a1', key: 'confirmWa', channel: 'WhatsApp', on: true },
    { id: 'a2', key: 'shipSms', channel: 'SMS', on: true },
    { id: 'a3', key: 'deliveredWa', channel: 'WhatsApp', on: false },
    { id: 'a4', key: 'abandoned', channel: 'WhatsApp', on: true },
    { id: 'a5', key: 'lowStock', channel: 'App', on: true },
    { id: 'a6', key: 'reviewReq', channel: 'SMS', on: false }
  ],
  autoLog: [
    { id: 'al1', ruleKey: 'confirmWa', target: 'সাবিনা ইয়াসমিন • FD-1042', status: 'sent', minsAgo: 9 },
    { id: 'al2', ruleKey: 'shipSms', target: 'নুসরাত জাহান • FD-1037', status: 'sent', minsAgo: 75 },
    { id: 'al3', ruleKey: 'abandoned', target: 'রিয়াজ উদ্দিন • 01611-778899', status: 'sent', minsAgo: 140 },
    { id: 'al4', ruleKey: 'lowStock', target: 'লেদার ওয়ালেট • স্টক ৩', status: 'sent', minsAgo: 55 },
    { id: 'al5', ruleKey: 'confirmWa', target: 'কামরুল ইসলাম • FD-1039', status: 'failed', minsAgo: 44 }
  ],
  couriers: [
    { id: 'steadfast', name: 'Steadfast', on: true, inside: 60, outside: 120, days: '1-2' },
    { id: 'pathao', name: 'Pathao', on: true, inside: 70, outside: 130, days: '1-3' },
    { id: 'redx', name: 'RedX', on: false, inside: 65, outside: 125, days: '2-3' }
  ],
  shipments: [
    { id: 's1', orderId: 'FD-1037', courier: 'Steadfast', tracking: 'STF88412037', customer: 'নুসরাত জাহান', district: 'ঢাকা', stage: 2, cod: 4260 },
    { id: 's3', orderId: 'FD-1035', courier: 'Steadfast', tracking: 'STF88401035', customer: 'শারমিন সুলতানা', district: 'রাজশাহী', stage: 3, cod: 1420 }
  ],
  threads: [
    { id: 'th1', channel: 'WhatsApp', name: 'ফারহানা আক্তার', phone: '01912-554321', unread: 2, minsAgo: 22, messages: [
      { from: 'them', text: 'আসসালামু আলাইকুম, ইয়ারবাডটার ব্যাটারি কতক্ষণ যাবে?', minsAgo: 30 },
      { from: 'me', text: 'ওয়ালাইকুম আসসালাম! কেসসহ প্রায় ৩০ ঘণ্টা ব্যাকআপ পাবেন।', minsAgo: 28 },
      { from: 'them', text: 'ঠিক আছে, আমি অর্ডার করে দিয়েছি। ডেলিভারি কবে পাবো?', minsAgo: 22 } ] },
    { id: 'th2', channel: 'Messenger', name: 'রিয়াজ উদ্দিন', phone: '01611-778899', unread: 1, minsAgo: 75, messages: [
      { from: 'them', text: 'পাঞ্জাবিটার M সাইজ আছে?', minsAgo: 75 } ] },
    { id: 'th3', channel: 'Website', name: 'তানভীর হাসান', phone: '01799-112244', unread: 0, minsAgo: 200, messages: [
      { from: 'them', text: 'ওয়েবসাইট থেকে অর্ডার করেছি, কনফার্মেশন পাইনি এখনো।', minsAgo: 210 },
      { from: 'me', text: 'দুঃখিত! এখনই কনফার্ম করে দিচ্ছি, ধন্যবাদ।', minsAgo: 200 } ] },
    { id: 'th4', channel: 'WhatsApp', name: 'সাবিনা ইয়াসমিন', phone: '01711-234567', unread: 0, minsAgo: 400, messages: [
      { from: 'them', text: 'আগের পাঞ্জাবিটা খুব ভালো ছিল, আবার অর্ডার করলাম।', minsAgo: 400 } ] }
  ],
  incomplete: [
    { id: 'inc1', name: 'রিয়াজ উদ্দিন', phone: '01611-778899', product: 'কটন পাঞ্জাবি', pid: 'p1', amount: 1250, minsAgo: 38, step: 'checkout' },
    { id: 'inc2', name: 'মেহজাবিন চৌধুরী', phone: '01822-334455', product: 'জামদানি শাড়ি', pid: 'p3', amount: 4200, minsAgo: 125, step: 'payment' },
    { id: 'inc3', name: 'আসিফ মাহমুদ', phone: '01555-667788', product: 'ওয়্যারলেস ইয়ারবাড', pid: 'p7', amount: 1990, minsAgo: 320, step: 'address' }
  ],
  delivery: { inside: 60, outside: 120, freeAbove: 2000, codFee: 0, insideDays: '1-2', outsideDays: '2-4', setByUser: true },
  notifPrefs: { newOrder: true, message: true, lowStock: true, automationFail: true, dailyReport: false, marketing: false },
  subscription: { renewInDays: 68, cycle: 'monthly', invoices: [
    { id: 'INV-2041', plan: 'Premium', amount: 699, daysAgo: 22, paid: true },
    { id: 'INV-1987', plan: 'Premium', amount: 699, daysAgo: 52, paid: true } ] },
  sales7: [4200, 6800, 5100, 8900, 7400, 11200, 11560],
  sales30: [3800, 4200, 5100, 4600, 6200, 5800, 7100, 6800, 5900, 7400, 8100, 7600, 8900, 8400, 9200, 8700, 9800, 9100, 10400, 11200, 10600, 11800, 10900, 12100, 11500, 10800, 12400, 11900, 11200, 11560],
  visitors: { today: 342, week: 2184, conversion: 3.8, sources: [
    { key: 'facebook', pct: 46 }, { key: 'google', pct: 27 }, { key: 'direct', pct: 17 }, { key: 'other', pct: 10 } ],
    daily: [210, 245, 198, 280, 315, 390, 342] },
  sheets: { connected: true, sheetName: 'আরোহী ফ্যাশন — অর্ডার', lastSyncMins: 14, log: [
    { text: 'FD-1042', minsAgo: 14 }, { text: 'FD-1041', minsAgo: 22 }, { text: 'FD-1040', minsAgo: 36 } ] },
  health: { score: 92, checkedMins: 180, checks: [
    { key: 'ssl', ok: true }, { key: 'speed', ok: true }, { key: 'mobile', ok: true },
    { key: 'checkout', ok: true }, { key: 'images', ok: false }, { key: 'backup', ok: true } ] },
  aiChat: [ { from: 'ai', textKey: 'aiGreeting' } ],
  channels: { whatsapp: true, telegram: true, messenger: false },
  mcpDrafts: [], payments: [],
  profile: { email: 'ariful@arohee-fashion.com.bd', phone: '01711-009988', address: 'দোকান ৪, নিউ মার্কেট, ঢাকা' },
  admin: {
    clients: [
      { id: 'SHOP-4021', shop: 'আরোহী ফ্যাশন', owner: 'আরিফুল ইসলাম', phone: '01711-445500', plan: 'Premium', orders: 412, active: true, joinedDays: 96 },
      { id: 'SHOP-4022', shop: 'ঢাকা গ্যাজেট হাউস', owner: 'সুমন আহমেদ', phone: '01819-990011', plan: 'Business', orders: 1280, active: true, joinedDays: 210 },
      { id: 'SHOP-4023', shop: 'রঙিন বুটিক', owner: 'শারমিন আক্তার', phone: '01912-334455', plan: 'Basic', orders: 87, active: true, joinedDays: 41 },
      { id: 'SHOP-4024', shop: 'খুলনা অর্গানিক', owner: 'হাসান মাহমুদ', phone: '01675-112233', plan: 'Free', orders: 23, active: false, joinedDays: 18 }
    ],
    features: { automation: true, inbox: true, aiChat: true, mcp: true, sheets: true, coupons: true },
    system: { maintenance: false, signups: true, announcement: 'ঈদ অফার: Premium প্ল্যানে ২০% ছাড়!' }
  }
};
window.EMPTY.c3 = {
  customers: [], coupons: [],
  autoRules: [
    { id: 'a1', key: 'confirmWa', channel: 'WhatsApp', on: false },
    { id: 'a2', key: 'shipSms', channel: 'SMS', on: false },
    { id: 'a3', key: 'deliveredWa', channel: 'WhatsApp', on: false },
    { id: 'a4', key: 'abandoned', channel: 'WhatsApp', on: false },
    { id: 'a5', key: 'lowStock', channel: 'App', on: true },
    { id: 'a6', key: 'reviewReq', channel: 'SMS', on: false }
  ],
  autoLog: [],
  couriers: [
    { id: 'steadfast', name: 'Steadfast', on: false, inside: 60, outside: 120, days: '1-2' },
    { id: 'pathao', name: 'Pathao', on: false, inside: 70, outside: 130, days: '1-3' },
    { id: 'redx', name: 'RedX', on: false, inside: 65, outside: 125, days: '2-3' }
  ],
  shipments: [], threads: [], incomplete: [],
  delivery: { inside: 60, outside: 120, freeAbove: 0, codFee: 0, insideDays: '1-2', outsideDays: '2-4' },
  notifPrefs: { newOrder: true, message: true, lowStock: true, automationFail: true, dailyReport: false, marketing: false },
  subscription: { renewInDays: 0, cycle: 'monthly', invoices: [] },
  sales7: [0, 0, 0, 0, 0, 0, 0], sales30: Array(30).fill(0),
  visitors: { today: 0, week: 0, conversion: 0, sources: [], daily: [0, 0, 0, 0, 0, 0, 0] },
  sheets: { connected: false, sheetName: '', lastSyncMins: null, log: [] },
  health: { score: 0, checkedMins: null, checks: [
    { key: 'ssl', ok: true }, { key: 'speed', ok: false }, { key: 'mobile', ok: true },
    { key: 'checkout', ok: false }, { key: 'images', ok: false }, { key: 'backup', ok: false } ] },
  aiChat: [ { from: 'ai', textKey: 'aiGreeting' } ],
  channels: { whatsapp: false, telegram: false, messenger: false },
  mcpDrafts: [], payments: [],
  profile: { email: '', phone: '', address: '' },
  admin: { clients: [],
    features: { automation: true, inbox: true, aiChat: true, mcp: true, sheets: true, coupons: true },
    system: { maintenance: false, signups: true, announcement: '' } }
};
