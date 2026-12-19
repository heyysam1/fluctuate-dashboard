#!/usr/bin/env python3
"""Extract Stitch export screens into js/screens.js (literal markup base).
Strips scripts/CDN, dedupes images to assets/img/stitch/, rewrites the
727 broken ../x/Y.html links to hash routes, strips per-screen bottom
nav (shared nav is rendered by app.js from the same Stitch markup)."""
import os, re, json, hashlib, base64, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STITCH = os.path.join(os.path.dirname(ROOT), 'fluctuate-dashboard-stitch',
                      'stitch_fluctuate_bangla_commerce_dashboard')
IMGDIR = os.path.join(ROOT, 'assets', 'img', 'stitch')
os.makedirs(IMGDIR, exist_ok=True)
for f in os.listdir(IMGDIR):
    os.remove(os.path.join(IMGDIR, f))

folders = sorted(d for d in os.listdir(STITCH)
                 if os.path.isfile(os.path.join(STITCH, d, 'code.html')))
assert len(folders) == 125, len(folders)

# link target file -> screen folder (manual exceptions + camel->snake)
EXC = {
 'HomeDashboard':'home_dashboard','HomeDark':'home_dashboard_dark',
 'OrdersList':'orders_list','ProductsList':'products_list',
 'ReportsSales':'reports_sales','PlusPopup':'plus_popup_state',
 'AiProductAdd':'ai_product_add_mcp','CustomersList':'customers',
 'DesktopHome':'desktop_home_dashboard','GoogleSheetsSyncLocked':'google_sheets_sync_locked_basic',
 'GymAdmissionInquiries':'gym_admission_inquiries','MonthlyAnalysisLocked':'monthly_analysis_locked_basic',
 'ShipmentsList':'shipments_tracking','SiteHealth':'site_health_hosting',
 'VisitorLocation':'visitor_location_premium','VisitorLocationLocked':'visitor_location_locked_basic',
 'FAQ':'faq','SaaSHome':'saas_home','SaaSUsers':'saas_users',
 'AdminClientList':'admin_client_list','EducationSchedule':'education_class_schedule',
 'StaffHomeHandler':'staff_home_order_handler',
}
def camel_snake(s):
    s = re.sub(r'(.)([A-Z][a-z]+)', r'\1_\2', s)
    return re.sub(r'([a-z0-9])([A-Z])', r'\1_\2', s).lower()

# screen folder -> app route (core wired screens); others screen/<folder>
ROUTE = {
 'login':'login','staff_login':'login','admin_login':'admin-login',
 'home_dashboard':'home','home_dashboard_dark':'home','free_plan_home':'home',
 'orders_list':'orders','order_detail':'order-detail','manual_order_add':'order-add',
 'products_list':'products','add_product':'product-add','product_edit':'product-edit',
 'stock_update':'stock','notifications':'notifications','settings':'settings',
 'profile_account':'menu','edit_profile':'profile-edit','customers':'customers',
 'reports_sales':'reports','automation':'automation','automation_log':'automation-log',
 'courier_settings':'courier','custom_courier_setup':'courier-add',
 'shipments_tracking':'shipments','unified_inbox':'inbox','inbox_chat':'chat',
 'coupons_discounts':'coupons','delivery_charge_settings':'delivery-settings',
 'incomplete_orders':'incomplete','staff_control':'staff','staff_detail':'staff-detail',
 'plan_comparison':'plans','payment':'payment','subscription':'subscription',
 'privacy_policy':'legal/privacy','terms_conditions':'legal/terms',
 'refund_policy':'legal/refund','faq':'help','help_support':'help',
 'notification_control':'notif-control','ai_business_chat':'ai-chat',
 'ai_product_add_mcp':'mcp-add','google_sheets_sync':'sheets',
 'visitor_analytics':'visitors','site_health_hosting':'site-health',
 'admin_dashboard':'admin','admin_client_list':'admin-clients',
 'admin_create_client':'admin-create','admin_client_detail':'admin-client',
 'admin_system_settings':'admin-settings','admin_feature_toggles':'admin-settings',
 'desktop_home_dashboard':'home','desktop_orders':'orders','desktop_products':'products',
 'desktop_product_edit_woocommerce':'product-edit','desktop_refund_policy':'legal/refund',
 'plus_popup_state':'plus','staff_home_order_handler':'home',
 'staff_home_manager':'home','staff_home_viewer':'home','staff_profile':'menu',
}
def href_for(folder):
    r = ROUTE.get(folder)
    return '#/' + r if r else '#/screen/' + folder

imgmap = {}
def save_img(data, ext):
    h = hashlib.sha1(data).hexdigest()[:12]
    if h not in imgmap:
        # compress: cap 720px, jpeg q80 (avatars/product shots in cards)
        try:
            from PIL import Image
            import io
            im = Image.open(io.BytesIO(data))
            im.thumbnail((720, 720))
            if im.mode in ('RGBA','LA') and im.getchannel('A').getextrema()[0] < 250:
                name = h + '.png'; im.save(os.path.join(IMGDIR, name), 'PNG', optimize=True)
            else:
                name = h + '.jpg'; im.convert('RGB').save(os.path.join(IMGDIR, name), 'JPEG', quality=80)
        except Exception:
            name = h + ext
            with open(os.path.join(IMGDIR, name), 'wb') as f:
                f.write(data)
        imgmap[h] = 'assets/img/stitch/' + name
    return imgmap[h]

screens, titles, broken = {}, {}, []
for folder in folders:
    s = open(os.path.join(STITCH, folder, 'code.html'), encoding='utf8').read()
    m = re.search(r'<title>(.*?)</title>', s, re.S)
    titles[folder] = re.sub(r'\s*[—-]\s*Fluctuate Dashboard\s*$', '', m.group(1)).strip() if m else folder
    body = re.search(r'<body[^>]*>(.*)</body>', s, re.S).group(1)
    body = re.sub(r'<script.*?</script>', '', body, flags=re.S)
    body = re.sub(r'<style.*?</style>', '', body, flags=re.S)
    # images: data URI
    def data_img(m):
        mime, b64 = m.group(1), m.group(2)
        ext = '.' + ('jpg' if 'jpeg' in mime else mime.split('/')[-1].split('+')[0])
        try:
            return save_img(base64.b64decode(b64), ext)
        except Exception:
            return 'assets/img/fs-logo.png'
    body = re.sub(r'data:(image/[^;]+);base64,([A-Za-z0-9+/=]+)', data_img, body)
    # images: relative file
    def rel_img(m):
        p = os.path.join(STITCH, folder, m.group(1))
        if os.path.isfile(p):
            ext = os.path.splitext(p)[1] or '.png'
            return save_img(open(p, 'rb').read(), ext)
        return 'assets/img/fs-logo.png'
    body = re.sub(r'(?:src=")(images/[^"]+)(?=")', lambda m: 'src="' + rel_img(m), body)
    # exact FS logo swap: any img alt FS -> real logo file
    body = re.sub(r'(<img[^>]*alt="[^"]*FS[^"]*"[^>]*src=")[^"]*(")', r'\g<1>assets/img/fs-logo.png\g<2>', body)
    body = re.sub(r'(<img[^>]*src=")[^"]*("[^>]*alt="[^"]*FS[^"]*")', r'\g<1>assets/img/fs-logo.png\g<2>', body)
    # strip per-screen bottom nav (shared nav rendered by app)
    body = re.sub(r'<!--[^>]*[Nn]avigation[^>]*-->\s*<nav.*?</nav>', '', body, flags=re.S)
    body = re.sub(r'<nav[^>]*aria-label="মূল নেভিগেশন".*?</nav>', '', body, flags=re.S)
    # rewrite broken links
    def link(m):
        target = m.group(1)
        stem = os.path.splitext(os.path.basename(target.split('#')[0]))[0]
        f = EXC.get(stem) or camel_snake(stem)
        if f not in folders:
            broken.append((folder, target))
            return 'href="#/home"'
        return 'href="' + href_for(f) + '" data-screen="' + f + '"'
    body = re.sub(r'href="(\.\./[^"]+)"', link, body)
    body = re.sub(r'href="#"', 'href="#/home"', body)
    body = body.replace('href="#forgot"', 'href="#/help"')
    body = re.sub(r'\son\w+="[^"]*"', '', body)  # inline handlers blocked by CSP
    body = re.sub(r'\sdata-design-text-token="[^"]*"', '', body)
    body = re.sub(r'\sdata-stitch-vh="[^"]*"', '', body)
    body = body.strip()
    screens[folder] = body

print('screens', len(screens), 'images', len(imgmap), 'broken-unmapped', broken)
total = sum(len(v) for v in screens.values())
print('template bytes', total)

out = ('/* Generated by verify/build-stitch.py from the Stitch export.\n'
       '   Literal Stitch screen markup; do not hand-edit. Regenerate instead. */\n'
       'window.STITCH_TITLES=' + json.dumps(titles, ensure_ascii=False) + ';\n'
       'window.STITCH_SCREENS=' + json.dumps(screens, ensure_ascii=False) + ';\n')
with open(os.path.join(ROOT, 'js', 'screens.js'), 'w', encoding='utf8') as f:
    f.write(out)
# tailwind content source (all templates + app js for dynamic classes)
with open(os.path.join(ROOT, 'verify', 'tw-content.html'), 'w', encoding='utf8') as f:
    f.write('\n'.join(screens.values()))
print('wrote js/screens.js', os.path.getsize(os.path.join(ROOT, 'js', 'screens.js')))
