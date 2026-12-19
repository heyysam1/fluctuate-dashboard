import { json } from './_lib.js';
/* Public frontend config: anon/publishable key only. If a service-role
   key is ever pasted into SUPABASE_ANON_KEY by mistake, refuse to serve
   it: that key bypasses RLS and must never reach a browser. The key is
   trimmed BEFORE the secret check (a pasted key often carries stray
   whitespace/newlines, which would otherwise dodge the sb_secret_
   prefix check) and the trimmed value is what gets served. */
function isServiceRoleKey(key) {
  if (typeof key !== 'string') return true;
  if (key.startsWith('sb_secret_')) return true;
  const parts = key.split('.');
  if (parts.length !== 3) return false; // publishable key format, not a JWT
  try {
    const payload = JSON.parse(
      atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload && payload.role === 'service_role';
  } catch {
    return true; // unparseable JWT-shaped value: do not serve it
  }
}
export async function onRequestGet({ env }) {
  const anonKey = typeof env.SUPABASE_ANON_KEY === 'string'
    ? env.SUPABASE_ANON_KEY.trim()
    : '';
  if (!env.SUPABASE_URL || !anonKey)
    return json({ error: 'backend not configured' }, 503);
  if (isServiceRoleKey(anonKey)) {
    console.error('config: SUPABASE_ANON_KEY holds a service-role key; refusing');
    return json({ error: 'backend not configured' }, 503);
  }
  return json({ supabaseUrl: env.SUPABASE_URL, supabaseAnonKey: anonKey });
}
