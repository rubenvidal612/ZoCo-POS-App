// Sincronización híbrida: local-first + Supabase (opcional)
import { state, emit, can, shoeScanSections } from './store.js';
import {shoeBatchPlan} from './shoe-inventory-batch.js';
import {uid} from './ui.js';

const CFG = 'zoco.supabase';
const DIRTY = 'zoco.sync.dirty';
const LAST = 'zoco.sync.last';
let localChangeVersion = 0;
let applyingRemote = false;
let pushInFlight = null;
let shoeBatchInFlight = false;

export function sbConfig() {
  let local = {};
  try { local = JSON.parse(localStorage.getItem(CFG) || '{}'); } catch {}
  const def = window.ZOCO_CONFIG || {};
  return {
    url: local.url || def.supabaseUrl || '',
    key: local.key || def.supabaseKey || '',
  };
}
export function setSbConfig(url, key) {
  localStorage.setItem(CFG, JSON.stringify({ url: String(url || '').replace(/\/$/, ''), key: key || '' }));
}
export function sbReady() {
  const c = sbConfig();
  return !!(c.url && c.key);
}

const T = (ms = 9000) => { try { return { signal: AbortSignal.timeout(ms) }; } catch { return {}; } };

// usa el token del usuario logueado (RLS lo necesita); si no hay sesión, cae a la anon key
const authToken = () => {
  try {
    const s = JSON.parse(localStorage.getItem('zoco.cloud.session') || 'null');
    if (s && s.access_token) return s.access_token;
  } catch {}
  return '';
};

const headers = () => ({
  'Content-Type': 'application/json',
  apikey: sbConfig().key,
  Authorization: 'Bearer ' + (authToken() || sbConfig().key),
});

export const hasCloudSession = () => !!authToken();

const company = () => state.currentCompany || 'default';
const markDirty = (v) => { try { localStorage.setItem(DIRTY, v ? '1' : '0'); } catch {} };
export const isDirty = () => { try { return localStorage.getItem(DIRTY) === '1'; } catch { return false; } };

/** Sube el estado local a la nube (incrementa rev). */
export async function pushCloud() {
  if(shoeBatchInFlight)return {ok:false,error:"Guardando lote de inventario"};
  if (pushInFlight) return pushInFlight;
  pushInFlight = pushCloudOnce();
  try { return await pushInFlight; } finally { pushInFlight = null; }
}
async function pushCloudOnce() {
  if (!sbReady()) return { ok: false, error: 'Sin configurar' };
  const c = company();
  const versionAtStart = localChangeVersion;
  try {
    const cur = await fetch(`${sbConfig().url}/rest/v1/company_state?company_id=eq.${encodeURIComponent(c)}&select=rev`, { headers: headers() });
    const rows = await cur.json();
    const rev = Array.isArray(rows) && rows[0] ? Number(rows[0].rev) + 1 : 1;
    // nunca subir la llave de IA al estado sincronizado
    const clean = { ...state, settings: { ...(state.settings || {}) } };
    if (clean.settings) { delete clean.settings.aiKey; }
    const body = { company_id: c, data: clean, rev, updated_at: new Date().toISOString() };
    const r = await fetch(`${sbConfig().url}/rest/v1/company_state`, {
      method: 'POST', ...T(12000),
      headers: { ...headers(), Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw new Error((await r.text()).slice(0, 200));
    if (versionAtStart === localChangeVersion) markDirty(false);
    else markDirty(true);
    localStorage.setItem(LAST, new Date().toISOString());
    return { ok: true, rev };
  } catch (e) {
    markDirty(true);
    return { ok: false, error: e.message };
  }
}

// Read the authoritative business snapshot, apply an additive batch to a copy,
// and conditionally update the exact new revision. RLS is still enforced.
// Retrying the same batch after an uncertain response cannot add it again.
export async function saveShoeScanCloud(args) {
  if(shoeBatchInFlight)return {ok:false,msg:'Ya se está guardando un lote.'};
  if(!state.superadmin||state.company?.mode!=='shoe'||!can('products.edit')||!can('stock.manage')||
     args.company!==company()||window.__ZOCO_DEMO__||!sbReady()||!hasCloudSession())
    return {ok:false,msg:'Abre tu negocio con sesión en la nube y permiso de inventario.'};
  if(pushInFlight)await pushInFlight;
  if(isDirty())return {ok:false,msg:'Hay otros cambios del negocio por sincronizar. Espera unos segundos y vuelve a guardar.'};
  shoeBatchInFlight=true;
  const versionAtStart=localChangeVersion,c=company(),session=authToken(),cfg=sbConfig();
  const stillCurrent=()=>company()===c&&authToken()===session&&versionAtStart===localChangeVersion&&!isDirty();
  try {
    const base=cfg.url+'/rest/v1/company_state?company_id=eq.'+encodeURIComponent(c);
    const get=await fetch(base+'&select=data,rev',{headers:headers(),...T(15000)});
    if(!get.ok)throw Error('No pude comprobar el inventario en la nube. Intenta de nuevo.');
    const records=await get.json(),row=Array.isArray(records)&&records.length===1?records[0]:null;
    if(!row||!row.data||!Array.isArray(row.data.products)||row.data.company?.mode!=='shoe')throw Error('No hay un inventario de zapatería sincronizado para esta empresa.');
    if(!stillCurrent())throw Error('Cambió la sesión o el inventario local. Vuelve a revisar el lote.');
    const remote=row.data,rev=Number(row.rev);
    if(!Number.isSafeInteger(rev))throw Error('Revisión de inventario inválida.');
    // Only update the inventory arrays; preserve all other remote state fields.
    const plan=shoeBatchPlan({state:{...remote,user:state.user},rows:args.rows,meta:args.meta,branchId:args.branchId,batchId:args.batchId,sections:shoeScanSections(),makeId:uid});
    let data=remote,newRev=rev;
    if(!plan.already){
      data={...remote,products:plan.products,adjustments:[...plan.adjustments,...(remote.adjustments||[])],settings:{...(remote.settings||{})}};
      delete data.settings.aiKey;
      // PostgREST CAS: zero returned rows means a concurrent update won. No retry
      // without explicit re-review. The original draft and batch ID are retained.
      if(!stillCurrent())throw Error('El inventario cambió durante la revisión.');
      const resp=await fetch(base+'&rev=eq.'+rev+'&select=rev',{method:'PATCH',...T(20000),headers:{...headers(),Prefer:'return=representation'},body:JSON.stringify({data,rev:rev+1,updated_at:new Date().toISOString()})});
      if(!resp.ok)throw Error('No se pudo confirmar la entrada en la nube. Conserva el lote y reintenta.');
      const committed=await resp.json();
      if(!Array.isArray(committed)||committed.length!==1||Number(committed[0].rev)!==rev+1)
        throw Error('Hubo otro movimiento de inventario. Revisa y vuelve a guardar.');
      newRev=rev+1;
    }
    // The cloud is authoritative. Keep this device's credentials and selected
    // branch; apply the new snapshot without triggering another cloud write.
    if(stillCurrent()){
      const local=state.settings||{},settings={...(data.settings||{})};
      delete settings.aiKey;
      if(local.aiKey)for(const k of ['aiKey','aiProvider','aiModel','aiBaseUrl','aiKeySaved'])if(Object.hasOwn(local,k))settings[k]=local[k];
      const branch=state.currentBranch,user=state.user,superadmin=state.superadmin;
      Object.assign(state,data,{settings,currentCompany:c,currentBranch:branch,user,superadmin,rev:newRev});
      applyingRemote=true;try{emit();}finally{applyingRemote=false;}
      localStorage.setItem(LAST,new Date().toISOString());
    }
    return {ok:true,already:!!plan.already,total:args.rows.length,created:plan.created||0,updated:plan.updated||0};
  }catch(e){return {ok:false,msg:e.message||'No se pudo confirmar la entrada. El lote sigue guardado.'};}
  finally{shoeBatchInFlight=false;}
}

/** Cuenta registros "reales" de un estado (para saber si tiene negocio dentro). */
function peso(d) {
  if (!d || typeof d !== 'object') return 0;
  return (d.products || []).filter(p => p?.isDemo !== true).length + (d.sales || []).length + (d.customers || []).length
    + (d.purchases || []).length + (d.expenses || []).length + (d.layaways || []).length;
}

/** Baja el estado de la nube si es más nuevo que el local. */
export async function pullCloud(force = false) {
  if(shoeBatchInFlight)return {ok:true,skipped:true,reason:"lote-en-proceso"};
  if (!sbReady()) return { ok: false, error: 'Sin configurar' };
  const c = company();
  try {
    const r = await fetch(`${sbConfig().url}/rest/v1/company_state?company_id=eq.${encodeURIComponent(c)}&select=data,rev,updated_at`, { headers: headers() });
    const rows = await r.json();
    if (!Array.isArray(rows) || !rows.length) return { ok: true, empty: true };
    const row = rows[0];
    const remoteRev = Number(row.rev || 0);
    const localRev = Number(state.rev || 0);
    if (isDirty()) return { ok: true, skipped: true, reason: 'cambios-locales-pendientes' };
    if (!force && remoteRev <= localRev) return { ok: true, skipped: true, rev: remoteRev };

    // PROTECCIÓN: nunca reemplazar un negocio con datos por una nube vacía.
    const pRemote = peso(row.data);
    const pLocal = peso(state);
    if (pLocal > 0 && pRemote === 0) {
      return { ok: true, skipped: true, rev: remoteRev, reason: 'cloud-vacia' };
    }
    // Y si lo local es más nuevo, no se pisa con una revisión vieja.
    if (pLocal > 0 && remoteRev < localRev) {
      return { ok: true, skipped: true, rev: remoteRev, reason: 'local-mas-nuevo' };
    }

    if (row.data && typeof row.data === 'object' && Object.keys(row.data).length) {
      // La sincronización no contiene llaves de dispositivo. Conserva la configuración local
      // solo si la respuesta y el estado corresponden a la misma empresa solicitada.
      if (company() !== c) return { ok: true, skipped: true, reason: 'empresa-cambio' };
      const local = state.settings || {};
      const { settings, ...remote } = row.data;
      const allowed = { ...(settings && typeof settings === 'object' ? settings : local) };
      delete allowed.aiKey;
      if (local.aiKey && (!row.data.currentCompany || row.data.currentCompany === c)) {
        for (const k of ['aiKey','aiProvider','aiModel','aiBaseUrl','aiKeySaved']) {
          if (Object.hasOwn(local,k)) allowed[k] = local[k];
        }
      }
      Object.assign(state, remote, { settings: allowed });
      state.rev = remoteRev;
      try { localStorage.setItem('zoco.pos.v1', JSON.stringify(state)); } catch {}
      applyingRemote = true;
      try { emit(); } finally { applyingRemote = false; }
    }
    return { ok: true, rev: remoteRev, updated_at: row.updated_at };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/** Sincroniza: sube si hay cambios locales pendientes; si no, baja. */
export async function syncNow() {
  if (!sbReady()) return { ok: false, error: 'Sin configurar' };
  if (isDirty()) {
    const up = await pushCloud();
    if (!up.ok) return up;
  }
  if (isDirty()) return {ok:false,error:'Cambios pendientes de subir'};
  return pullCloud(true);
}

export async function testConnection() {
  if (!sbReady()) return { ok: false, error: 'Falta URL o key' };
  try {
    const r = await fetch(`${sbConfig().url}/rest/v1/companies?select=id&limit=1`, { headers: headers() });
    if (!r.ok) return { ok: false, error: 'HTTP ' + r.status + ' ' + (await r.text()).slice(0, 120) };
    return { ok: true };
  } catch (e) { return { ok: false, error: e.message }; }
}

let readyToPush = false;
let pushTimer = null;

function schedulePush() {
  if (!readyToPush) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    pushTimer = null;
    if (navigator.onLine) pushCloud();
  }, 1500);
}

/** Arranca: sube cambios, escucha online/offline y sincroniza cada 45 s. */
export function startSync() {
  if (window.__ZOCO_DEMO__) return;   // el demo no sincroniza con la nube
  if (!sbReady()) return;

  // cualquier cambio local marca pendiente y programa subida
  window.addEventListener('zoco:save', () => { if (applyingRemote) return; localChangeVersion++; markDirty(true); schedulePush(); });
  window.addEventListener('online', () => { if (isDirty()) pushCloud(); else pullCloud(); });

  // primera bajada: trae lo que haya en la nube antes de permitir subir
  setTimeout(async () => {
    let pulled = null;
    try { if (isDirty()) { pulled = await pushCloud(); } else { pulled = await pullCloud(); } } catch {}
    readyToPush = true;
    // Si la nube está vacía y este equipo ya tiene negocio, se sube solo.
    try {
      const hasLocal = ((state.products || []).length + (state.sales || []).length + (state.customers || []).length) > 0;
      const revLocal = Number(state.rev || 0);
      if (hasLocal && revLocal === 0 && (pulled?.empty || pulled?.rev === 0)) {
        const up = await pushCloud();
        if (up.ok) {
          window.dispatchEvent(new CustomEvent('zoco:cloud-bootstrapped', { detail: { rev: up.rev } }));
        }
      }
    } catch {}
    if (isDirty()) schedulePush();
  }, 2500);

  // red de seguridad: cada 45 s sube pendientes o baja cambios
  setInterval(() => {
    if (!navigator.onLine) return;
    if (isDirty()) pushCloud(); else pullCloud();
  }, 45000);
}

