// Solo renueva sesiones emitidas por el proyecto oficial de ZoCo. Nunca usa URL personalizada.
const SESSION = 'zoco.cloud.session';
const ORIGIN = 'https://ecaqkluvelojdofcokik.supabase.co';
const lockId = 'zoco.supabase.refresh.v1';
let inFlight = null;

function current() {
  try { return JSON.parse(localStorage.getItem(SESSION) || 'null'); } catch { return null; }
}
function claims(token) {
  try { return JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); }
  catch { return null; }
}
export function isCloudSessionExpiring(now = Date.now()) {
  const token = current()?.access_token;
  const t = token && claims(token);
  return !!(t?.exp && t.exp * 1000 <= now + 30_000);
}
export async function refreshAiSession(rejectedToken) {
  const initial = current();
  if (!initial?.user?.id || !initial.refresh_token || !rejectedToken) return 'expired';
  if (initial.access_token !== rejectedToken) return 'changed';
  async function renew() {
    const s = current();
    if (!s || s.user?.id !== initial.user.id) return 'changed';
    if (s.access_token !== rejectedToken) return 'ready';
    const cfg = globalThis.ZOCO_CONFIG;
    const issuer = claims(s.access_token);
    if (!s.refresh_token || cfg?.supabaseUrl !== ORIGIN || !cfg.supabaseKey ||
        issuer?.iss !== ORIGIN + '/auth/v1' || issuer.sub !== s.user.id) return 'expired';
    try {
      const response = await fetch(ORIGIN + '/auth/v1/token?grant_type=refresh_token', {
        method:'POST', redirect:'error', cache:'no-store',
        headers:{'Content-Type':'application/json', apikey:cfg.supabaseKey},
        body:JSON.stringify({refresh_token:s.refresh_token}),
        signal: typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(8000) : undefined,
      });
      if (!response.ok) return response.status === 400 || response.status === 401 || response.status === 403 ? 'expired' : 'unavailable';
      const next = await response.json();
      const issued = claims(next.access_token);
      const latest = current();
      // No sobrescribimos otro inicio de sesión, una renovación posterior ni un cierre de sesión.
      if (latest?.access_token !== s.access_token || latest?.refresh_token !== s.refresh_token ||
          latest?.user?.id !== s.user.id) return 'changed';
      if (typeof next.refresh_token !== 'string' || !next.refresh_token || next.user?.id !== s.user.id ||
          issued?.sub !== s.user.id || issued?.iss !== ORIGIN + '/auth/v1') return 'expired';
      localStorage.setItem(SESSION, JSON.stringify(next));
      return 'ready';
    } catch { return 'unavailable'; }
  }
  if (inFlight?.token === rejectedToken) return inFlight.promise;
  const promise = (async () => {
    try { return await (globalThis.navigator?.locks ? navigator.locks.request(lockId, renew) : renew()); }
    catch { return 'unavailable'; }
  })();
  inFlight = { token: rejectedToken, promise };
  try { return await promise; } finally { if (inFlight?.promise === promise) inFlight = null; }
}
