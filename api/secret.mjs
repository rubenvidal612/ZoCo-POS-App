// /api/secret — guarda la llave de IA de cada empresa CIFRADA en Supabase.
// Requiere variables de entorno en Vercel:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ZOCO_KEK (32 bytes en base64)
// La llave nunca se devuelve al navegador.
import { PROVIDER_HOSTS } from './ai-hosts.mjs';
export const config = { runtime: 'edge' };

const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const env = (k) => {
  if (typeof process === 'undefined') return '';
  const v = process.env?.[k];
  if (v) return v;
  // respaldo: nombres estilo Next.js para la URL pública
  if (k === 'SUPABASE_URL') return process.env?.NEXT_PUBLIC_SUPABASE_URL || '';
  return '';
};

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function bytesToB64(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

async function kek() {
  const raw = env('ZOCO_KEK');
  if (!raw) throw new Error('Falta ZOCO_KEK');
  const bytes = b64ToBytes(raw);
  if (bytes.length !== 32) throw new Error('ZOCO_KEK debe ser de 32 bytes en base64');
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

// formato: iv(12) | tag(16) | cipher  (compatible con el servidor local)
export async function encryptKey(txt) {
  const key = await kek();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = new TextEncoder().encode(String(txt));
  const buf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc);
  const all = new Uint8Array(buf);
  const cipher = all.slice(0, all.length - 16);
  const tag = all.slice(all.length - 16);
  const out = new Uint8Array(12 + 16 + cipher.length);
  out.set(iv, 0); out.set(tag, 12); out.set(cipher, 28);
  return bytesToB64(out);
}

export async function decryptKey(b64) {
  const key = await kek();
  const raw = b64ToBytes(b64);
  const iv = raw.slice(0, 12);
  const tag = raw.slice(12, 28);
  const cipher = raw.slice(28);
  const joined = new Uint8Array(cipher.length + tag.length);
  joined.set(cipher, 0); joined.set(tag, cipher.length);
  const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, joined);
  return new TextDecoder().decode(buf);
}

async function whoAmI(req) {
  const auth = req.headers.get('authorization') || '';
  const token = auth.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const r = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, {
    headers: { apikey: env('SUPABASE_SERVICE_ROLE_KEY'), Authorization: 'Bearer ' + token },
  });
  if (!r.ok) { console.warn('[zoco-secret] sesión rechazada',r.status); return null; }
  const u = await r.json();
  return u?.id ? u : null;
}

async function membership(userId, companyId) {
  const r = await fetch(
    `${env('SUPABASE_URL')}/rest/v1/members?user_id=eq.${encodeURIComponent(userId)}&company_id=eq.${encodeURIComponent(companyId)}&select=role`,
    { headers: { apikey: env('SUPABASE_SERVICE_ROLE_KEY'), Authorization: 'Bearer ' + env('SUPABASE_SERVICE_ROLE_KEY') } },
  );
  if (!r.ok) { console.warn('[zoco-secret] membresía no verificable',r.status); return false; }
  const rows = await r.json();
  return Array.isArray(rows) ? String(rows[0]?.role || '').toLowerCase() : '';
}

export default async function handler(req) {
  if (!env('SUPABASE_URL') || !env('SUPABASE_SERVICE_ROLE_KEY')) {
    return json({ ok: false, error: 'Falta configurar SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en Vercel' }, 500);
  }
  const url = new URL(req.url);
  const company = String(url.searchParams.get('c') || url.searchParams.get('company') || 'default');

  const user = await whoAmI(req);
  if (!user) return json({ ok: false, error: 'Sesión no válida' }, 401);
  const role = await membership(user.id, company);
  if (!role) return json({ ok: false, error: 'Sin acceso a esta empresa' }, 403);

  if (req.method === 'GET') {
    const r = await fetch(
      `${env('SUPABASE_URL')}/rest/v1/company_secrets?company_id=eq.${encodeURIComponent(company)}&select=provider,updated_at`,
      { headers: { apikey: env('SUPABASE_SERVICE_ROLE_KEY'), Authorization: 'Bearer ' + env('SUPABASE_SERVICE_ROLE_KEY') } },
    );
    if (!r.ok) return json({ ok: false, error: 'No se pudo consultar la conexión' }, 502);
    const rows = await r.json();
    return json({ ok: true, hasKey: Array.isArray(rows) && rows.length > 0, provider: rows?.[0]?.provider || null, updatedAt: rows?.[0]?.updated_at || null, canEdit: role === 'owner' });
  }

  if (req.method === 'POST') {
    if (role !== 'owner') return json({ ok: false, error: 'Solo el dueño puede cambiar la llave del negocio.' }, 403);
    let body = {};
    try { body = await req.json(); } catch {}
    const key = String(body.key || '').trim();
    const provider = String(body.provider || '').trim();
    const svc = { apikey: env('SUPABASE_SERVICE_ROLE_KEY'), Authorization: 'Bearer ' + env('SUPABASE_SERVICE_ROLE_KEY'), 'Content-Type': 'application/json' };

    if (!key || key.length > 2048 || !Object.hasOwn(PROVIDER_HOSTS, provider)) {
      return json({ ok: false, error: 'API key o proveedor no válido.' }, 400);
    }
    let encrypted;
    try { encrypted = await encryptKey(key); } catch { console.error('[zoco-secret] cifrado no disponible');return json({ok:false,error:'No se pudo cifrar la llave. No se guardó la conexión.'},500); }
    const savedAt = new Date().toISOString();
    const r = await fetch(`${env('SUPABASE_URL')}/rest/v1/company_secrets`, {
      method: 'POST',
      headers: { ...svc, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ company_id: company, encrypted, provider, updated_at: savedAt }]),
    });
    if (!r.ok) { console.error('[zoco-secret] escritura rechazada',r.status);return json({ ok: false, error: 'No se pudo guardar la llave cifrada en el negocio.' }, 502); }
    // Confirm that this write actually persisted, without ever reading its ciphertext.
    try {
      const check = await fetch(`${env('SUPABASE_URL')}/rest/v1/company_secrets?company_id=eq.${encodeURIComponent(company)}&select=provider,updated_at`, {headers:svc});
      const rows = check.ok ? await check.json() : [];
      const record = Array.isArray(rows) ? rows[0] : null;
      if (record?.provider !== provider || Date.parse(record.updated_at)!==Date.parse(savedAt)) {
        console.warn('[zoco-secret] escritura sin confirmación',check.status);
        return json({ok:false,saved:true,error:'El guardado fue aceptado, pero no se pudo confirmar. Revisa la conexión antes de cerrar.'},503);
      }
      return json({ok:true,hasKey:true,provider,updatedAt:record.updated_at,verified:true});
    } catch { console.warn('[zoco-secret] confirmación no disponible');return json({ok:false,saved:true,error:'El guardado fue aceptado, pero no se pudo confirmar. Revisa la conexión.'},503); }
  }

  return json({ ok: false, error: 'Método no permitido' }, 405);
}
