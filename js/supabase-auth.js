/* Real Supabase Auth (owner/admin). Demo mode never touches this.
   Anon/publishable key is fetched from /api/config (Cloudflare env);
   service-role key is never sent to the browser. */
window.FluctuateAuth = (() => {
  let cfg = null;
  async function config() {
    if (cfg) return cfg;
    const r = await fetch('/api/config', { headers: { accept: 'application/json' } });
    if (!r.ok) throw new Error('config unavailable');
    cfg = await r.json();
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) throw new Error('backend not configured');
    return cfg;
  }
  async function signIn(email, password) {
    const c = await config();
    const r = await fetch(c.supabaseUrl + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { apikey: c.supabaseAnonKey, 'content-type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.access_token) throw new Error(data.error_description || data.msg || 'login failed');
    sessionStorage.setItem('fluctuate-access-token', data.access_token);
    if (data.refresh_token) sessionStorage.setItem('fluctuate-refresh-token', data.refresh_token);
    return data.user;
  }
  async function profile(uid) {
    const c = await config();
    const token = sessionStorage.getItem('fluctuate-access-token');
    if (!token) return null;
    const r = await fetch(c.supabaseUrl + '/rest/v1/profiles?id=eq.' + encodeURIComponent(uid) + '&select=id,role,full_name', {
      headers: { apikey: c.supabaseAnonKey, authorization: 'Bearer ' + token }
    });
    if (!r.ok) return null;
    const rows = await r.json();
    return Array.isArray(rows) ? rows[0] || null : null;
  }
  function signOut() {
    sessionStorage.removeItem('fluctuate-access-token');
    sessionStorage.removeItem('fluctuate-refresh-token');
  }
  return { signIn, profile, signOut };
})();
