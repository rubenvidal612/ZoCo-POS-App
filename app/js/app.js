import { openVisualGiroSelector } from './giro-selector.js';
import { mascotMarkup, setupMascotMotion, reactMascot } from './mascot.js';
import { showZoCoRobotHelp } from './tour.js';
// Shell + router + login de ZoCo POS
import { OPEN_BETA, isBetaFree, MODES, state, emit, makeCart, subscribe, hydrate, currentUser, login, logout, can, readSession, setBranch, shoeScanSections } from './store.js';
import { posView } from './views-pos.js';
import { simpleView } from './views-simple.js?v=5';
import { accountingView } from './views-accounting.js';
import { foodView } from './views-food.js';
import { beautyView } from './views-beauty.js';
import { laundryView } from './views-laundry.js';
import { integrationsView } from './views-integrations.js';
import { homeView } from './views-home.js';
import { productsView, salesView, reportsView, settingsView, customersView, usersView, layawaysView, couponsView, financeView, timeClockView, affiliatesView, payrollView, plansView } from './views-catalog.js';
import { purchasesView } from './views-purchases.js';
import { landingView } from './views-landing.js';
import { mercadoDigitalView } from './views-mercado-digital.js';

/* ============================================================
   Giros con apartado propio (módulos verticales)

   REGLA: cada giro tiene SU pestaña y solo aparece en SU giro.
   Nunca se muestran dos juntos.

   Para agregar un giro nuevo:
     1. store.js  -> MODES y SECTIONS (secciones del catálogo)
     2. views-*.js -> la vista del módulo
     3. aquí      -> una línea en VERTICALES y una en el mapa de rutas
   ============================================================ */
export const VERTICALES = {
  food: { mode: 'restaurante', label: 'ZoCo Food' },
  beauty: { mode: 'barberia', label: 'ZoCo Belleza' },
  laundry: { mode: 'lavanderia', label: 'ZoCo Lavandería' },
  digital: { mode: 'digitales', label: 'ZoCo Digital' },
};
const esVertical = (id) => Object.prototype.hasOwnProperty.call(VERTICALES, id);
const verticalPermitido = (id) => !!VERTICALES[id] && state.company?.mode === VERTICALES[id].mode;
import { aiView } from './views-ai.js';
import { installScanner } from './scanner.js';
import { initInstallPrompt, showInstallCard, mountInstallButtons } from './install.js';
import { subscribePush } from './notify.js';
import { stopAllCams } from './camera.js';
import { startSync, sbReady, pullCloud, saveShoeScanCloud } from './sync.js';
import { captureRef, pendingRef, registerReferral } from './store.js';
import { AFF_REF, claimAffiliateRef } from './affiliate-program.js';
async function registerCloudAffiliate(){
 if(window.__ZOCO_DEMO__)return;
 const sess=cloudSession(),user=state.user,local=pendingRef(),code=AFF_REF.test(local)?local:sess?.user?.user_metadata?.zoco_ref;
 if(!sess?.access_token||!user||String(user.email||'').toLowerCase()!==String(sess.user?.email||'').toLowerCase()||!AFF_REF.test(code||''))return;
 try{const result=await claimAffiliateRef(code,sess);if(['registered','already','invalid','self','not_new'].includes(result)&&local===code&&pendingRef()===code)localStorage.removeItem('zoco.ref');}catch{}
}
import { loadDemoForMode, syncBranchesForMode } from './store.js';
import { cloudSignIn, cloudSignUp, cloudSignOut, amISuperadmin, signInWithGoogle, handleOAuthReturn, alignCompany, cloudSession, googleSignIn, ensureCompany, sendMagicLink, sendRecovery, logOauth, claimInvites, oauthErrorEs } from './auth.js';
import { adminView } from './views-admin.js';
import { partnersPreviewView } from './views-partners-preview.js';
import { whiteBackgroundView } from './views-white-background.js';
import { shoeScannerView } from './views-shoe-scanner.js';
import { checkUpdate, initNotifPill, watchServiceWorker, startUpdateWatcher } from './update.js';
import { toast, $, el, money, esc, modal } from './ui.js';

// Aviso persistente del último intento de Google (se pinta en el login)
let oauthNotice = '';


const ZOCO_WHATSAPP_GROUP='https://chat.whatsapp.com/I6IK9I8L9hb9U6vev8bwSJ?s=cl&p=a&iam=2';
const ZOCO_WHATSAPP_DIRECT='https://wa.me/529931520202';
const ZOCO_WHATSAPP_ICON='<svg viewBox="0 0 32 32" width="24" height="24" fill="none" aria-hidden="true"><path d="M16 3.5A12.4 12.4 0 0 0 5.3 22.2L3.5 28l6-1.6A12.4 12.4 0 1 0 16 3.5Z" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><path fill="currentColor" d="M11.1 9.2c-.7 0-1.9 1-1.9 2.8 0 3.6 5.3 8.8 8.8 9.1 1.8.2 3.7-1.2 3.7-2.2 0-.6-3.5-2.2-3.9-2-.4.2-.7 1.2-1.3 1.2-1.2-.1-4.4-3.3-4.5-4.5 0-.5 1-.9 1.2-1.3.2-.4-1.4-3.1-2.1-3.1Z"/></svg>';
function zocoSupportLinks(){
  return `<div class="zoco-wa-links" aria-label="Soporte y comunidad"><div class="zoco-wa-heading">SOPORTE Y COMUNIDAD</div><a class="zoco-wa-link" href="${esc(ZOCO_WHATSAPP_GROUP)}" target="_blank" rel="noopener noreferrer"><span class="zoco-wa-icon">${ZOCO_WHATSAPP_ICON}</span><span>Grupo de WhatsApp<small>Comunidad ZoCo</small></span><span aria-hidden="true">↗</span></a><a class="zoco-wa-link" href="${ZOCO_WHATSAPP_DIRECT}" target="_blank" rel="noopener noreferrer"><span class="zoco-wa-icon">${ZOCO_WHATSAPP_ICON}</span><span>Habla directo por WhatsApp<small>Soporte ZoCo</small></span><span aria-hidden="true">↗</span></a></div>`;
}
const betaStrip=()=>isBetaFree()?'<div class="zoco-beta-strip" role="status"><b>Versión beta gratuita</b> · Por tiempo limitado</div>':'';

const NAV_GROUPS = [
 {label:'PRINCIPAL',items:[
  {id:'inicio',label:'Inicio',icon:'⌂',mobile:true},
  {id:'vender',label:'Vender',icon:'✓',mobile:true,perm:'sales.sell'},
  {id:'productos',label:'Productos',icon:'▦',mobile:true,perm:'products.edit'},
  {id:'inventario-camara',label:'Inventario por cámara',icon:'📦',super:true,perm:'products.edit'},
  {id:'clientes',label:'Clientes',icon:'👤',perm:'customers.manage'},
  {id:'giros',label:'Giros comerciales',icon:'▣',perm:'settings.edit'},
  {id:'ia',label:'Asistente IA',icon:'✦',perm:'ai.use'},
  {id:'contador',label:'ZoCo Contador',icon:'🧮'}
 ]},
 {label:'VENTAS Y OPERACIONES',icon:'▤',items:[
  {id:'ventas',label:'Transacciones',icon:'$',mobile:true},
  {id:'apartados',label:'Apartados',icon:'⏱'},
  {id:'cupones',label:'Cupones',icon:'🎟',perm:'products.edit'},
  {id:'catalogo',label:'Catálogo Online',icon:'🛍',perm:'settings.edit'}
 ]},
 {label:'ADMINISTRAR NEGOCIO',icon:'▣',items:[
  {id:'compras',label:'Compras',icon:'📦',perm:'products.edit'},
  {id:'gastos',label:'Gastos',icon:'🧾'},
  {id:'mifin',label:'Mis Finanzas',icon:'💵'},
  {id:'finanzas',label:'Finanzas',icon:'▤',perm:'finance.view'},
  {id:'reportes',label:'Reportes',icon:'📊',perm:'reports.view'},
  {id:'food',label:'ZoCo Food',icon:'🍽'},
  {id:'beauty',label:'ZoCo Belleza',icon:'✂',perm:'products.edit'},
  {id:'laundry',label:'ZoCo Lavandería',icon:'🧺',perm:'products.edit'},
  {id:'digital',label:'ZoCo Digital',icon:'💻',perm:'products.edit'}
 ]},
 {label:'PERSONAL',icon:'♙',items:[
  {id:'usuarios',label:'Usuarios',icon:'👥',perm:'users.manage'},
  {id:'checador',label:'Reloj Checador',icon:'⏱'},
  {id:'nomina',label:'Nómina',icon:'💵',perm:'finance.view'}
 ]},
 {label:'HERRAMIENTAS Y SERVICIOS',icon:'◇',items:[
  {id:'chat',label:'ZoCo Chat',icon:'💬'},
  {id:'afiliados',label:'Afiliados y Landings',icon:'🔗'},
  {id:'mercado-digital',label:'¿No sabes qué vender?',icon:'💡'},
  {id:'guia',label:'Ayuda de ZoCo',icon:'🤖'},
  {id:'instalar',label:'Instalar App',icon:'⬇'},
  {id:'fondos-blancos',label:'Fondos blancos',icon:'📷',super:true},
  {id:'partners',label:'Marca Blanca',icon:'◈',super:true}
 ]},
 {label:'CONFIGURACIÓN',icon:'⚙',items:[
  {id:'plan',label:'Mi plan',icon:'💳',perm:'settings.edit'},
  {id:'integraciones',label:'Integraciones',icon:'🔌',perm:'settings.edit'},
  {id:'config',label:'Configuración general',icon:'⚙',mobile:true,perm:'settings.edit'},
  {id:'admin',label:'Panel maestro',icon:'🛡',super:true}
 ]}
];

const cart = makeCart();
const ctx = {
  cart,
  customer: '',
  customerId: null,
  go(route, params) { if (params?.create) pendingCreate = params.productDraft || {}; location.hash = '#/' + route; },
  persist: () => emit(),
  refreshShell: () => paintShell(),
  switchBranch,
  setSimple,
};

let route = (location.hash.replace('#/', '') || 'inicio');
let pendingCreate = false;
let current = null;

const titles = {
  'fondos-blancos': 'Fondos blancos',
  'inventario-camara': 'Inventario por cámara',
  'ia-conectar': 'Conecta tu IA',
  contador: 'ZoCo Contador',
  partners: 'ZoCo Partners',
  inicio: 'Resumen', vender: 'Vender', productos: 'Productos', compras: 'Compras', ventas: 'Transacciones',
  reportes: 'Reportes', food: 'ZoCo Food', beauty: 'ZoCo Belleza', laundry: 'ZoCo Lavandería', digital: 'ZoCo Digital', integraciones: 'Integraciones', config: 'Configuración', ia: 'Asistente IA', clientes: 'Clientes',
  usuarios: 'Usuarios', checador: 'Reloj Checador', nomina: 'Nómina', finanzas: 'Finanzas', afiliados: 'Afiliados', 'mercado-digital': 'Mercado Digital', landing: 'Afiliados', plan: 'Mi plan', apartados: 'Apartados', cupones: 'Cupones',
};

function applyTheme() {
  document.documentElement.dataset.theme = state.company.theme === 'classic' ? '' : state.company.theme;
}

/* ================= LOGIN ================= */
function paintLogin() {
  const app = $('#app');
  app.innerHTML = `
    <div class="login-wrap">
      <form class="login-card" id="login-form">
        <div class="login-logo">Z</div>
        <h1 id="lg-title">Bienvenido a ZoCo</h1>
        <p id="lg-sub">Entra con tu cuenta para usar tu punto de venta.</p>
        ${OPEN_BETA?'<div class="zoco-beta-login"><b>¡ZoCo gratis por tiempo limitado!</b><span>Usa la versión beta sin tarjeta ni cobros. Te avisaremos antes de que termine.</span></div>':''}
        <pre class="login-diag" id="lg-diag" style="display:none"></pre>
        <div class="field"><label>Correo</label>
          <input id="lg-email" type="email" placeholder="tu@correo.com" autocomplete="username"></div>
        <div class="field"><label>Contraseña</label>
          <input id="lg-pass" type="password" placeholder="••••••" autocomplete="current-password"></div>
        <div class="field" id="lg-name-wrap" style="display:none"><label>Nombre de tu negocio</label>
          <input id="lg-name" placeholder="Mi tienda"></div>
        <div class="login-err" id="lg-err"></div>
        <div class="login-oauth" id="lg-oauth" style="display:none"></div>
        <button class="btn orange" type="submit" id="lg-main">Entrar</button>
        <button class="btn ghost" type="button" id="lg-register" style="margin-top:8px;width:100%">Crear cuenta nueva</button>
        <button class="btn ghost" type="button" id="lg-google" style="margin-top:10px;width:100%;display:flex;align-items:center;justify-content:center;gap:10px" aria-label="Continuar con Google"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48" style="flex-shrink:0"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.25 5.48-4.76 7.18l7.73 6C44.42 38.03 46.98 31.88 46.98 24.55z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.2A23.88 23.88 0 0 0 0 24c0 3.87.93 7.52 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.92-2.13 15.9-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.17 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg> Continuar con Google</button>
        <div class="login-links">
          <button type="button" id="lg-forgot">¿Olvidaste tu contraseña?</button>
          <button type="button" id="lg-magic">Entrar sin contraseña</button>
        </div>
        <div id="lg-alt" class="login-alt"></div>
        <a href="/contador" class="btn ghost" style="display:flex;align-items:center;justify-content:center;gap:8px;width:100%;margin-top:14px;border-color:#bcdce4;color:#116c75;background:#e9f8f9;text-decoration:none">🧮 Soy contador · acceso gratis</a>
        <div class="login-ver"><span id="lg-ver">v…</span> · <button type="button" id="lg-hard">Forzar actualización</button></div>
      </form>
    </div>`;

  $('#lg-google').onclick = () => {
    if (!sbReady()) { $('#lg-err').textContent = 'Falta configurar Supabase'; return; }
    signInWithGoogle();
  };

  let mode = 'login';
  // /?registro=1 abre directo en "Crear cuenta" (viene desde el demo)
  try {
    const q = new URLSearchParams(location.search || '');
    if (q.get('registro') === '1' || q.get('modo') === 'registro') mode = 'register';
  } catch {}
  /** Muestra el error que devuelva Google/Supabase al volver del OAuth. */
  function mostrarErrorOAuth() {
    try {
      const q = new URLSearchParams(location.search || "");
      const h = new URLSearchParams(String(location.hash || "").replace(/^#/, ""));
      const crudo = q.get("error_description") || h.get("error_description")
        || q.get("error") || h.get("error") || q.get("error_code") || h.get("error_code") || "";
      if (!crudo) return false;
      const texto = decodeURIComponent(String(crudo)).replace(/\+/g, " ");
      const box = $("#lg-err");
      if (box) {
        box.textContent = oauthErrorEs(texto);
      }
      // Limpia la URL para que el mensaje no se repita al recargar.
      try { history.replaceState(null, "", location.origin + location.pathname); } catch {}
      return true;
    } catch { return false; }
  }

  const paintMode = () => {
    $('#lg-name-wrap').style.display = mode === 'register' ? 'block' : 'none';
    $('#lg-register').textContent = mode === 'register' ? '← Ya tengo cuenta' : 'Crear cuenta nueva';
    $('#lg-main').textContent = mode === 'register' ? 'Crear mi cuenta' : 'Entrar';
    $('#lg-title').textContent = mode === 'register' ? 'Crea tu cuenta' : 'Bienvenido a ZoCo';
    $('#lg-sub').textContent = mode === 'register'
      ? 'Con tu correo o con Google. Toma 30 segundos.'
      : 'Entra con tu cuenta para usar tu punto de venta.';
    const g = $('#lg-google');
    if (g) {
      g.lastChild.textContent = mode === 'register' ? ' Crear cuenta con Google' : ' Continuar con Google';
      // En registro, Google va primero: es la vía más rápida para empezar.
      const principal = $('#lg-main');
      if (principal && principal.parentNode) {
        if (mode === 'register') principal.parentNode.insertBefore(g, principal);
        else principal.parentNode.insertBefore(g, principal.nextSibling);
      }
    }
    $('#lg-err').textContent = '';
    const alt = $('#lg-alt');
    if (alt) alt.innerHTML = '';
  };
  $('#lg-register').onclick = () => {
    mode = mode === 'login' ? 'register' : 'login';
    paintMode();
  };
  paintMode();
  mostrarErrorOAuth();

  /** Acciones de ayuda cuando el acceso por correo no procede (cuenta de Google). */
  const offerGoogle = (msg) => {
    $('#lg-err').textContent = msg;
    const alt = $('#lg-alt');
    if (!alt) return;
    alt.innerHTML = `<button type="button" class="btn ghost sm" id="lg-alt-p" style="width:100%;margin-top:6px">Crear / cambiar mi contraseña</button>`;
    $('#lg-alt-p').onclick = async () => {
      const email = $('#lg-email').value.trim();
      if (!email) { $('#lg-err').textContent = 'Escribe tu correo arriba'; return; }
      $('#lg-err').textContent = 'Enviando enlace…';
      const r = await sendRecovery(email);
      $('#lg-err').textContent = r.ok ? '📬 Revisa tu correo para crear tu contraseña.' : 'No se pudo enviar: ' + (r.error || '');
    };
  };

  fetch('./version.json?t=' + Date.now()).then((r) => r.json()).then((v) => {
    const el = document.querySelector('#lg-ver');
    if (el && v?.version) el.textContent = 'v' + v.version;
  }).catch(() => {});

  const oauthBox = document.querySelector('#lg-oauth');
  if (oauthNotice) {
    if (oauthBox) { oauthBox.style.display = 'block'; oauthBox.textContent = oauthNotice; }
    const errBox = document.querySelector('#lg-err');
    if (errBox) errBox.textContent = oauthNotice;
  }

  // Registro del último intento de Google: solo se muestra con ?diag=1
  try {
    const withDiag = (location.search || '').includes('diag=1');
    if (withDiag) {
      const raw = localStorage.getItem('zoco.oauth.log');
      const log = raw ? JSON.parse(raw) : [];
      if (log.length) {
        const box = document.querySelector('#lg-diag');
        if (box) {
          box.style.display = 'block';
          box.innerHTML = '<b>Último intento con Google</b><br>' +
            log.slice(-6).map((x) => `${esc(x.t)} · ${esc(x.step)}: ${esc(x.detail)}`).join('<br>');
        }
      }
    }
  } catch {}

  const hardBtn = document.querySelector('#lg-hard');
  if (hardBtn) {
    hardBtn.onclick = async () => {
      hardBtn.textContent = 'Actualizando…';
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
        if (window.caches) {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch {}
      location.reload();
    };
  }

  if (!sbReady()) {
    const r = $('#lg-register'); if (r) r.style.display = 'none';
    const f = $('#lg-forgot'); if (f) f.style.display = 'none';
    const m = $('#lg-magic'); if (m) m.style.display = 'none';
  }

  $('#lg-forgot').onclick = async () => {
    const email = $('#lg-email').value.trim();
    if (!email) { $('#lg-err').textContent = 'Escribe tu correo arriba'; return; }
    $('#lg-err').textContent = 'Enviando…';
    const r = await sendRecovery(email);
    $('#lg-err').textContent = r.ok
      ? '📬 Te enviamos un enlace para crear una nueva contraseña.'
      : 'No se pudo enviar: ' + (r.error || '');
  };

  $('#login-form').onsubmit = async (e) => {
    e.preventDefault();
    const email = $('#lg-email').value.trim();
    const pass = $('#lg-pass').value;

    // 1) Registro: siempre en la nube
    if (mode === 'register') {
      if (!sbReady()) { $('#lg-err').textContent = 'Falta configurar Supabase'; return; }
      if (pass.length < 6) { $('#lg-err').textContent = 'La contraseña debe tener 6 caracteres o más'; return; }
      $('#lg-err').textContent = 'Creando tu cuenta…';
      const r = await cloudSignUp(email, pass, $('#lg-name').value.trim() || email.split('@')[0], AFF_REF.test(pendingRef())?pendingRef():'');
      if (!r.ok) { $('#lg-err').textContent = r.error; return; }
      if (r.needConfirm) { $('#lg-err').textContent = '📬 Revisa tu correo para confirmar la cuenta'; return; }

      // La cuenta nueva entra con SU correo, no con el dueño que ya estaba en el equipo.
      let u = state.users.find((x) => String(x.email || '').toLowerCase() === email.toLowerCase());
      if (!u) {
        const res = await googleSignIn({ email, user_metadata: { name: $('#lg-name').value.trim() || email.split('@')[0] } });
        if (res.ok) { state.users.push(res.user); u = res.user; }
      }
      if (!u) { $('#lg-err').textContent = 'No se pudo preparar tu usuario. Intenta de nuevo.'; return; }

      localStorage.setItem('zoco.session', JSON.stringify({ userId: u.id, at: Date.now() }));
      state.user = u;
      state.superadmin = await amISuperadmin();
      // El asistente de bienvenida permite elegir el giro y sus ejemplos.
      const refCode = pendingRef();
      if (AFF_REF.test(refCode)) registerCloudAffiliate();
      else if (refCode) { try { registerReferral({ code: refCode, email, name: $('#lg-name').value.trim() || email.split('@')[0] }); } catch {} }
      toast('Cuenta creada. ¡Bienvenido!');
      setTimeout(openFirstBusinessSetup, 180);
      route = 'inicio'; location.hash = '#/inicio'; paintShell();
      return;
    }

    // 2) Login local primero (instantáneo, sin esperar a la nube)
    const local = login(email, pass);
    if (local.ok) {
      toast('Bienvenido, ' + local.user.name);
      route = 'inicio'; location.hash = '#/inicio'; paintShell();
      // en segundo plano se valida contra la nube
      if (sbReady()) {
        cloudSignIn(email, pass).then(async (r) => {
          if (r.ok) { state.superadmin = await amISuperadmin(); registerCloudAffiliate(); paintShell(); }
        }).catch(() => {});
      }
      return;
    }

    // 3) Si no es usuario local, se intenta en la nube
    if (sbReady()) {
      $('#lg-err').textContent = 'Conectando…';
      const r = await cloudSignIn(email, pass);
      if (!r.ok) {
        const low = String(r.error || '').toLowerCase();
        let msg = r.error || 'Correo o contraseña incorrectos';
        if (low.includes('invalid') || low.includes('credentials')) {
          msg = 'Correo o contraseña incorrectos. Si tu cuenta la creaste con Google, usa “Continuar con Google”.';
        } else if (low.includes('not confirmed') || low.includes('email not confirmed')) {
          msg = '📬 Falta confirmar tu correo. Revisa tu bandeja (y spam) y vuelve a intentar.';
        }
        offerGoogle(msg);
        return;
      }

      // El usuario de la nube debe entrar con SU cuenta, no con la del equipo.
      let u = state.users.find((x) => String(x.email || '').toLowerCase() === email.toLowerCase());
      if (!u) {
        const res = await googleSignIn({ email, user_metadata: { name: r.user?.user_metadata?.name } });
        if (res.ok) {
          state.users.push(res.user);
          u = res.user;
          emit();
        }
      }
      if (!u) { $('#lg-err').textContent = 'No se pudo preparar tu usuario. Intenta de nuevo.'; return; }

      localStorage.setItem('zoco.session', JSON.stringify({ userId: u.id, at: Date.now() }));
      state.user = u;
      try { alignCompany(await ensureCompany(u.name || email.split('@')[0])); } catch {}
      registerCloudAffiliate();
      state.superadmin = await amISuperadmin();
      toast('Bienvenido, ' + (u.name || email));
      route = 'inicio'; location.hash = '#/inicio'; paintShell();
      return;
    }

    $('#lg-err').textContent = local.msg || 'Correo o contraseña incorrectos';
  };
  setTimeout(() => $('#lg-pass')?.focus(), 80);
}

// Galería de bienvenida: distintas escenas de negocios, sin descargar imágenes externas.
const ZOCO_INTRO_SCENES = [
  { icon:'🛍️', name:'Comercio', bg:'linear-gradient(135deg,#fff0dc,#ffd3a3)', hint:'Organiza tus productos y vende fácilmente' },
  { icon:'🍽️', name:'Restaurante', bg:'linear-gradient(135deg,#e4f9ef,#b1edcb)', hint:'Controla pedidos, mesas y cocina' },
  { icon:'✂️', name:'Belleza', bg:'linear-gradient(135deg,#fce7f3,#eac5ff)', hint:'Gestiona citas y servicios' },
  { icon:'👟', name:'Calzado', bg:'linear-gradient(135deg,#dceeff,#b8d5ff)', hint:'Maneja tallas, colores e inventario' },
  { icon:'💊', name:'Farmacia', bg:'linear-gradient(135deg,#e2f7f8,#a9e4e6)', hint:'Ten tu catálogo siempre a la mano' }
];
let zocoIntroSceneCounter = 0;
function introSceneMarkup() {
  const scene = ZOCO_INTRO_SCENES[zocoIntroSceneCounter++ % ZOCO_INTRO_SCENES.length];
  return '<div class="zoco-intro-scene" style="background:'+scene.bg+';border-radius:22px;min-height:132px;display:grid;place-items:center;overflow:hidden;margin-bottom:14px;position:relative">'+
    '<span style="font-size:76px;line-height:1;display:block;animation:zocoIntroZoom 6s ease-in-out infinite alternate" role="img" aria-label="'+scene.name+'">'+scene.icon+'</span>'+
    '<span style="position:absolute;bottom:7px;right:12px;font-size:11px;font-weight:800;color:#243047;background:#ffffffc9;padding:4px 9px;border-radius:20px">'+scene.name+'</span></div>'+
    '<p style="font-size:12px;margin:-4px 0 12px;opacity:.7">'+scene.hint+'</p>';
}
function previewFirstBusinessSetup() {
 const overlay=document.createElement('div');
 overlay.className='zoco-intro-preview';
 overlay.style.cssText='position:fixed;inset:0;z-index:99998;background:rgba(6,17,37,.83);display:grid;place-items:center;padding:18px;backdrop-filter:blur(6px)';
 const card=document.createElement('section');
 card.style.cssText='width:min(460px,100%);background:var(--surface,#fff);color:var(--text,#142033);border-radius:26px;padding:clamp(22px,5vw,34px);box-shadow:0 28px 90px #0006;position:relative;text-align:center';
 card.innerHTML='<button type="button" data-intro-close aria-label="Cerrar" style="position:absolute;right:16px;top:14px;border:0;background:transparent;color:inherit;font-size:26px;cursor:pointer">×</button><div data-intro-mascot style="display:flex;justify-content:center;min-height:92px;align-items:center"></div><div style="font-size:12px;font-weight:800;letter-spacing:2px;color:#f97316;margin:6px 0">BIENVENIDO A ZOCO</div><h2 style="margin:7px 0 9px;font-size:26px">¡Vamos a preparar tu negocio!</h2><p style="opacity:.75;margin:0 0 22px">Solo dos pasos y estarás listo para empezar.</p><label for="zoco-intro-name" style="display:block;text-align:left;font-weight:700;margin-bottom:8px">¿Cómo se llama tu negocio?</label><input id="zoco-intro-name" type="text" maxlength="80" placeholder="Ej. Zapatería Ramber" autocomplete="organization" style="width:100%;box-sizing:border-box;padding:15px 14px;border:1px solid #cbd5e1;border-radius:13px;font-size:16px;background:var(--surface,#fff);color:inherit"><button type="button" data-intro-next class="btn orange" style="width:100%;margin-top:20px;min-height:48px;font-size:16px">Continuar · Elegir giro →</button><button type="button" data-intro-skip class="btn ghost" style="margin-top:10px">Salir de la prueba</button><small style="display:block;margin-top:17px;opacity:.65">Vista de prueba · No modifica tus datos reales</small>';
 card.querySelector('[data-intro-mascot]').innerHTML=introSceneMarkup();
 // El estilo global del robot es grande; limitarlo dentro del intro móvil.
 const introStyle=document.createElement('style');
 introStyle.textContent='@keyframes zocoIntroZoom{from{transform:scale(.92)}to{transform:scale(1.12)}} .zoco-intro-preview [data-intro-mascot]{height:auto!important;min-height:150px!important;max-height:none!important;overflow:visible!important;margin:0 auto 10px!important;position:relative!important}.zoco-intro-preview .zoco-intro-mascot{display:flex!important;align-items:center!important;justify-content:center!important;position:static!important;transform:none!important;width:112px!important;height:112px!important;max-width:112px!important;max-height:112px!important;margin:auto!important;overflow:hidden!important}.zoco-intro-preview .zoco-intro-mascot img{position:static!important;display:block!important;width:108px!important;height:108px!important;max-width:108px!important;max-height:108px!important;object-fit:contain!important;transform:none!important;filter:none!important}.zoco-intro-preview section{max-height:calc(100dvh - 36px);overflow-y:auto;box-sizing:border-box}';
 overlay.appendChild(introStyle);
 overlay.appendChild(card);document.body.appendChild(overlay);
 const close=()=>overlay.remove();
 card.querySelector('[data-intro-close]').onclick=close;
 card.querySelector('[data-intro-skip]').onclick=close;
 const next=()=>{
  const name=card.querySelector('#zoco-intro-name').value.trim()||'Mi negocio';
  close();
  openVisualGiroSelector({selected:'general',onSelect:mode=>{
   const done=document.createElement('div');
   done.style.cssText='position:fixed;inset:0;z-index:99998;background:#071224d9;display:grid;place-items:center;padding:18px';
   const section=document.createElement('section');
   section.style.cssText='background:var(--surface,#fff);color:var(--text,#142033);border-radius:24px;padding:30px;width:min(420px,100%);text-align:center;box-shadow:0 25px 80px #0006';
   section.innerHTML='<div style="font-size:44px">🎉</div><h2>¡Todo listo!</h2><p data-intro-result></p><button class="btn orange" type="button" style="width:100%;min-height:46px">Entrar a ZoCo</button><small style="display:block;margin-top:16px;opacity:.7">Esta prueba no guarda cambios.</small>';
   section.querySelector('[data-intro-result]').textContent=name+' · '+(MODES[mode]?.label||mode);
   section.querySelector('button').onclick=()=>done.remove();
   done.appendChild(section);document.body.appendChild(done);
  }});
 };
 card.querySelector('[data-intro-next]').onclick=next;
 card.querySelector('#zoco-intro-name').addEventListener('keydown',e=>{if(e.key==='Enter')next()});
 setTimeout(()=>card.querySelector('#zoco-intro-name')?.focus(),100);
}

/* Primer negocio: selector visual, solo para cuentas nuevas. */
function openFirstBusinessSetup(opts = {}) {
  if (!currentUser()) return;
  const giroSolicitado = new URLSearchParams(location.search).get('giro');
  const elegirGiro = () => openVisualGiroSelector({
    selected: MODES[giroSolicitado] ? giroSolicitado : (state.company?.mode || 'general'),
    onSelect: mode => {
      if (!state.company) state.company = {};
      state.company.mode = mode;
      state.settings = state.settings || {};
      state.settings.extraCategoryModes = [];
      syncBranchesForMode();
      emit();
      paintShell();
      toast('ZoCo configurado para ' + mode + '. Puedes personalizarlo en Ajustes.');
    }
  });
  // Nombre del negocio primero (en cuentas de Google el nombre de la empresa
  // salía igual al nombre de la persona).
  if (opts.pedirNombre) pedirNombreNegocio(elegirGiro);
  else elegirGiro();
}

/** Pregunta cómo se llama el negocio y luego sigue con el giro. */
function pedirNombreNegocio(seguir) {
  const actual = String((state.company && state.company.name) || '').trim();
  const sugerido = actual && !/^[a-z]+$/i.test(actual) && actual !== currentUser()?.name ? actual : '';
  const m = modal({
    title: '¿Cómo se llama tu negocio?',
    body: '<div class="field"><label>Nombre del negocio</label>'
      + '<input id="bn-name" maxlength="60" placeholder="Ej. Ramber, Abarrotes Lupita" value="' + esc(sugerido) + '"></div>'
      + '<div class="hint">Así aparecerá en tus tickets, en tu catálogo y para tus clientes.</div>',
    foot: '<button class="btn orange" id="bn-ok">Continuar</button>',
    onClose: () => { try { seguir(); } catch {} },
  });
  const guardar = () => {
    const valor = String(m.root.querySelector('#bn-name').value || '').trim();
    if (!valor) { toast('Escribe el nombre de tu negocio'); return; }
    state.company = state.company || {};
    state.company.name = valor.slice(0, 60);
    if (state.settings && state.settings.ticket) state.settings.ticket.name = state.company.name;
    try { emit(); } catch {}
    m.close();
    toast('Negocio guardado: ' + state.company.name);
  };
  m.root.querySelector('#bn-ok').onclick = guardar;
  m.root.querySelector('#bn-name').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') guardar(); });
}

/* ================= MODO SENCILLO (preferencia de interfaz por cuenta/negocio) ================= */
const SIMPLE_ROUTES = new Set(['inicio','vender','caja','ventas','config']);
function simpleModeKey() {
  const u=currentUser();
  return 'zoco.simple.v1:' + [window.__ZOCO_DEMO__?'demo':'real',state.currentCompany||'default',u?.id||'',u?.email||''].map(encodeURIComponent).join(':');
}
function simpleMode() {
  if (!currentUser() || !can('sales.sell')) return false;
  try {return localStorage.getItem(simpleModeKey())==='1';}catch{return false;}
}
function setSimple(enabled) {
  if(!can('sales.sell'))return;
  if(enabled && cart.lines.length){toast('Termina la venta que tienes en el carrito antes de cambiar de modalidad');return;}
  try {localStorage.setItem(simpleModeKey(),enabled?'1':'0');}catch{toast('No se pudo guardar la modalidad en este dispositivo');return;}
  route='inicio';
  history.replaceState(null,'','#/inicio');
  paintShell();
}
function paintSimpleShell(u) {
  // Nunca permitir que un hash directo abra un módulo que está fuera del modo simple.
  if (!SIMPLE_ROUTES.has(route) || (route==='config'&&!can('settings.edit'))) {
    route='inicio';history.replaceState(null,'','#/inicio');
  }
  const app=$('#app');
  const br=state.branches.find(b=>b.id===state.currentBranch)||state.branches[0];
  const tabs=[['inicio','⌂','Inicio'],['vender','✓','Vender'],['caja','▣','Caja'],['ventas','▤','Ventas']];
  if(can('settings.edit'))tabs.push(['config','⚙','Ajustes']);
  app.innerHTML=`<div class="zs-shell">
    <header class="zs-header"><div class="zs-header-inner">
      <button type="button" id="zs-menu-btn" class="zs-menu-btn" aria-label="Menú" aria-controls="zs-menu" aria-expanded="false">☰</button>
      <div class="zs-logo"><img src="/assets/landing-3/zoco-z.svg" alt="" width="33" height="33"><span>ZoCo <em>POS</em><small>Modo sencillo</small></span></div>
      <button type="button" id="zs-full" class="zs-switch">Modo completo ↗</button>
    </div><div class="zs-business"><strong>${esc(state.company.name||'Mi negocio')}</strong>
      ${u.role==='OWNER'?'<button class="zs-small" id="zs-branch">'+esc(br?.name||'Sucursal')+' ▾</button>':'<span>'+esc(br?.name||'Sucursal')+'</span>'}
      </div>${route==='inicio'?betaStrip():''}</header>
    <button type="button" id="zs-menu-backdrop" class="zs-menu-backdrop" aria-label="Cerrar menú" tabindex="-1" hidden></button>
    <div class="zs-menu" id="zs-menu" hidden>${tabs.map(([id,icon,label])=>`<button type="button" data-zs-route="${id}"><span>${icon}</span>${label}</button>`).join('')}<button type="button" id="zs-menu-full">↗ Modo completo</button>${zocoSupportLinks()}<button type="button" id="zs-logout">⏻ Cerrar sesión</button></div>
    <main class="zs-main" id="content"></main>
    <nav class="zs-nav" aria-label="Navegación sencilla">${tabs.map(([id,icon,label])=>`<button type="button" data-zs-route="${id}" class="${route===id?'on':''}" ${route===id?'aria-current="page"':''}><span>${icon}</span>${label}</button>`).join('')}</nav>
    </div>`;
  const simpleMenu=$('#zs-menu'), menuTrigger=$('#zs-menu-btn'), menuBackdrop=$('#zs-menu-backdrop');
  const setMenuOpen=(open, restoreFocus=false)=>{
    simpleMenu.hidden=!open;
    menuBackdrop.hidden=!open;
    menuTrigger.setAttribute('aria-expanded',String(open));
    if(!open&&restoreFocus)menuTrigger.focus({preventScroll:true});
  };
  menuTrigger.onclick=()=>setMenuOpen(simpleMenu.hidden);
  menuBackdrop.onclick=()=>setMenuOpen(false,true);
  simpleMenu.querySelectorAll('.zoco-wa-link').forEach(link=>link.addEventListener('click',()=>setMenuOpen(false)));
  app.querySelector('.zs-shell').addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!simpleMenu.hidden){e.preventDefault();e.stopPropagation();setMenuOpen(false,true);}
  });
  $('#zs-full').onclick=()=>setSimple(false);
  $('#zs-menu-full').onclick=()=>setSimple(false);
  $('#zs-branch')?.addEventListener('click',switchBranch);
  $('#zs-logout').onclick=()=>{if(confirm('¿Cerrar sesión?')){try{cloudSignOut();}catch{}logout();state.user=null;ctx.simpleDrafts={};paintLogin();}};
  app.querySelectorAll('[data-zs-route]').forEach(b=>b.onclick=()=>{const dest=b.dataset.zsRoute;if(SIMPLE_ROUTES.has(dest)){if(dest===route){setMenuOpen(false,true);}else {setMenuOpen(false);location.hash='#/'+dest;}}});
  stopAllCams();try{current?.destroy?.();}catch{};ctx.posApi=null;
  current=simpleView(ctx,route);$('#content').appendChild(current.root);
}

/* ================= SHELL ================= */
function paintShell() {
  if (!currentUser()) { paintLogin(); return; }
  applyTheme();
  const app = $('#app');
  const u = currentUser();
  // Las cuentas de mesero y cocina nunca exponen páginas financieras mediante URL ni menú.
  if (['WAITER','KITCHEN'].includes(String(u.role || '').toUpperCase()) && route !== 'food') {
    route = 'food';
    if (location.hash !== '#/food') history.replaceState(null, '', '#/food');
  }
  // Estado incompleto (sesión vieja, restauración a medias): se completa para
  // que la app nunca quede en blanco.
  if (!state.company || typeof state.company !== 'object') state.company = { name: 'Mi negocio', mode: 'general' };
  if (!Array.isArray(state.branches) || !state.branches.length) state.branches = [{ id: 'b1', name: 'Sucursal Principal' }];
  if (!state.branches.some((b) => b.id === state.currentBranch)) state.currentBranch = state.branches[0].id;
  if(simpleMode()){paintSimpleShell(u);return;}
  if(route==='caja'){route='inicio';history.replaceState(null,'','#/inicio');}
  const br = state.branches.find((b) => b.id === state.currentBranch) || state.branches[0];
  const initials = (u.name || 'Z').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const isHome = route === 'inicio';
  const roleLabel = { OWNER: 'OWNER', ADMIN: 'ADMIN', CASHIER: 'CAJERO', STOCK: 'ALMACÉN', ACCOUNT: 'CONTADOR', WAITER: 'MESERO', KITCHEN: 'COCINA' }[u.role] || u.role;

  app.innerHTML = `
    <div class="shell">
      <aside class="sidebar">
        <div class="user-card">
          <div class="uc-avatar">${mascotMarkup('zoco-mascot-cycle')}<span class="uc-star">★</span></div>
          <div class="uc-info">
            <div class="uc-name">${u.name} <span class="crown">♛</span></div>
            <div class="uc-tags"><span class="uc-role">${state.superadmin ? "SUPERADMIN" : roleLabel}</span><span class="uc-plan">PRO</span></div>
            <div class="uc-email" style="font-size:11px;overflow-wrap:anywhere;opacity:.85;margin-top:5px">${esc(u.email || "Correo no disponible")}</div>
          </div>
        </div>

        ${(() => {
          // El módulo del giro actual (ZoCo Food, Belleza, Lavandería, Digital…)
          // va arriba, a la vista: no escondido hasta el final del menú.
          const modulos = Object.entries(VERTICALES)
            .filter(([id]) => verticalPermitido(id))
            .filter(([id]) => (id !== 'food' || (can('food.order') || can('food.kitchen') || can('products.edit'))))
            .filter(([id, info]) => (!info.perm || can(info.perm)));
          const giro = MODES[state.company?.mode]?.label || state.company?.mode || 'General';
          const filas = modulos.map(([id, info]) => `<button class="nav nav-vertical ${route === id ? 'on' : ''}" data-r="${id}">
            <span class="ic">${info.icon || '▣'}</span><span class="lbl">${info.label}</span></button>`).join('');
          const cabecera = `<div class="nav-group-label nav-giro-label">TU NEGOCIO · ${esc(giro)}</div>`;
          return `<div class="nav-group nav-vertical-group">${cabecera}${can('sales.sell')?'<button class="nav zs-enable-side" type="button" id="zs-enable-side"><span class="ic">⚡</span><span class="lbl">Modo sencillo</span></button>':''}${filas}</div>`;
        })()}

        ${NAV_GROUPS.map((g,groupIndex) => {
          const items = g.items.filter((n) => !esVertical(n.id)
            && (!['WAITER','KITCHEN'].includes(String(u.role || '').toUpperCase()) || n.id === 'food')
            && (n.id !== 'food' || (can('food.order') || can('food.kitchen') || can('products.edit')))
            && (!n.perm || can(n.perm)) && (!n.super || state.superadmin));
          if (!items.length) return '';
          const nested = groupIndex > 0;
          const active = items.some(n => n.id === route);
          const entries = items.map(n => `<button class="nav ${route === n.id ? 'on' : ''} ${n.mobile ? 'mo' : ''}" data-r="${n.id}" ${['giros','ia'].includes(n.id)?'style="border:1px solid #f9731666;border-radius:14px;background:linear-gradient(100deg,#f973161c,transparent)"':''}>
            <span class="ic" ${['giros','ia'].includes(n.id)?'style="color:#fb923c"':''}>${n.icon}</span><span class="lbl">${n.label}</span>
            ${n.soon ? '<span class="soon">PRONTO</span>' : ''}
          </button>`).join('');
          if (!nested) return `<div class="nav-group nav-primary"><div class="nav-group-label">ACCESOS DIRECTOS</div>${entries}</div>`;
          return `<details class="nav-accordion" data-nav-group="${groupIndex}" ${active ? 'open' : ''}>
            <summary class="nav-accordion-head"><span class="ic">${g.icon}</span><span class="lbl">${g.label.charAt(0)+g.label.slice(1).toLocaleLowerCase('es-MX')}</span><span class="nav-chevron">⌄</span></summary>
            <div class="nav-accordion-items">${entries}</div>
          </details>`;
        }).join('')}

        ${zocoSupportLinks()}
        <button class="nav" type="button" id="explore-demos-side"><span class="ic">🧪</span><span class="lbl">Modo DEMO · Explorar giros</span></button>
        <button class="nav logout" data-r="salir"><span class="ic">⏻</span><span class="lbl">Cerrar sesión</span></button>
        <div class="side-ver"><span id="app-ver">v…</span></div>
      </aside>

      <div class="main">
        <header class="topbar">
          <button class="tb-burger" id="burger" title="Mostrar/ocultar menú">☰</button>
          <div class="tb-title">
            <h1 id="ttl">${titles[route] || 'Resumen'}</h1>
            <div class="tb-sub tb-giro">
              <span class="tb-giro-nombre">${esc(MODES[state.company?.mode]?.label || state.company?.mode || "General")}</span>
              ${isHome ? `<span class="tb-hola">· Hola, ${esc(u.name.split(' ')[0])} 👋</span>` : ''}
            </div>
          </div>
          <div class="spacer"></div>
          ${can('sales.sell')?'<button type="button" class="zs-enable-top" id="zs-enable-top">⚡ Sencillo</button>':''}
          <span style="font-size:13px;font-weight:800;white-space:nowrap">${esc(MODES[state.company?.mode]?.label || 'Mi giro')}</span>

          ${u.role === 'OWNER' ? `<button type="button" class="chip-branch" id="brnch"><span class="dot"></span>${esc(br.name)} ▾</button>` : `<div class="chip-branch"><span class="dot"></span>${esc(br.name)}</div>`}
          <div class="avatar">${initials}<span class="av-dot"></span></div>
        </header>
        ${isHome?betaStrip():''}
        <main class="content" id="content"></main>
        <nav class="tabbar">
          <button data-r="inicio" class="${route === 'inicio' ? 'on' : ''}"><span>⌂</span>Inicio</button>
          <button data-r="vender" class="${route === 'vender' ? 'on' : ''}"><span>✓</span>Vender</button>
          <button data-r="productos" class="${route === 'productos' ? 'on' : ''}"><span>▦</span>Productos</button>
          <button data-r="ventas" class="${route === 'ventas' ? 'on' : ''}"><span>$</span>Ventas</button>
          <button data-r="config" class="${route === 'config' ? 'on' : ''}"><span>⚙</span>Ajustes</button>
        </nav>
      </div>
    </div>`;

  mountInstallButtons();
  setupMascotMotion();
  // La ayuda se abre a petición del usuario; no hay tutorial automático.
  app.querySelector('.sidebar .uc-avatar')?.addEventListener('click',()=>showZoCoRobotHelp(u));
  app.querySelectorAll('[data-r]').forEach((b) => b.onclick = () => {
    if (b.dataset.r === 'salir') {
      if (confirm('¿Cerrar sesión?')) { try { cloudSignOut(); } catch {} logout(); state.user = null; paintLogin(); }
      return;
    }
    if (b.dataset.r === 'catalogo') {
      const cid = state.currentCompany || 'default';
      window.open('/catalogo?c=' + encodeURIComponent(cid), '_blank');
      return;
    }
    if (b.dataset.r === 'giros') {
      if (!can('settings.edit')) return;
      shellEl.classList.remove('mob-open');
      openVisualGiroSelector({selected:state.company?.mode||'general',onSelect:mode=>{
        if (mode === state.company?.mode) { toast('Este es tu giro actual'); return; }
        const name = MODES[mode]?.label || mode;
        const demo = window.__ZOCO_DEMO__ === true;
        // Confirmación visual propia de ZoCo: evita el diálogo nativo del navegador.
        const backdrop = document.createElement('div');
        backdrop.setAttribute('role','presentation');
        backdrop.style.cssText='position:fixed;inset:0;z-index:100005;background:rgba(8,19,36,.65);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box';
        const modal = document.createElement('section');
        modal.setAttribute('role','dialog');
        modal.setAttribute('aria-modal','true');
        modal.setAttribute('aria-labelledby','zoco-giro-confirm-title');
        modal.style.cssText='width:min(410px,100%);background:var(--surface,#fff);color:var(--text,#142033);border-radius:24px;padding:26px 22px 22px;box-sizing:border-box;box-shadow:0 24px 70px #0004;text-align:center;position:relative';
        modal.innerHTML='<div style="width:60px;height:60px;border-radius:19px;background:#fff0e4;display:grid;place-items:center;margin:0 auto 16px;font-size:29px" aria-hidden="true">🏪</div><div style="font-size:12px;font-weight:800;letter-spacing:1.2px;color:#ea580c;margin-bottom:8px">CAMBIAR DE GIRO</div><h2 id="zoco-giro-confirm-title" style="font-size:23px;line-height:1.2;margin:0 0 12px">¿Quieres cambiar de giro?</h2><p data-giro-name style="font-size:19px;font-weight:800;margin:0 0 13px"></p><p style="font-size:15px;line-height:1.5;opacity:.8;margin:0 0 18px">' + (demo ? 'Aquí se cargarán los ejemplos de este giro.' : 'Se cambiarán las secciones disponibles. Si quieres ver productos de ejemplo, abre el apartado Demo.') + '</p><div style="background:#f1f5f9;color:#334155;border-radius:12px;padding:12px;text-align:left;font-size:13px;line-height:1.5;margin-bottom:20px">🔒 Tus productos reales, clientes y ventas se conservarán.</div><div style="display:grid;gap:10px"><button type="button" data-confirm-giro style="background:#f97316;color:white;border:0;border-radius:13px;min-height:50px;font-size:16px;font-weight:800;cursor:pointer">Sí, cambiar de giro</button><button type="button" data-cancel-giro style="background:transparent;color:inherit;border:1px solid #cbd5e1;border-radius:13px;min-height:46px;font-size:15px;font-weight:700;cursor:pointer">Cancelar</button></div>';
        modal.querySelector('[data-giro-name]').textContent=name;
        backdrop.appendChild(modal);
        document.body.appendChild(backdrop);
        const dismiss=()=>{document.removeEventListener('keydown',onEscape);backdrop.remove();};
        const onEscape=e=>{if(e.key==='Escape')dismiss();};
        document.addEventListener('keydown',onEscape);
        backdrop.addEventListener('click',e=>{if(e.target===backdrop)dismiss();});
        modal.querySelector('[data-cancel-giro]').onclick=dismiss;
        modal.querySelector('[data-confirm-giro]').onclick=()=>{
          dismiss();
          state.company = state.company || {};
          state.company.mode = mode;
          state.settings = state.settings || {};
          state.settings.extraCategoryModes = [];
          syncBranchesForMode();
          if (demo) loadDemoForMode(mode, { replace: true });
          else emit();
          paintShell();
          toast('Ahora estás viendo '+name+(demo ? ' con sus productos de ejemplo.' : '. Tu inventario se conservó.'));
        };
        modal.querySelector('[data-confirm-giro]').focus();
      }});
      return;
    }
    if (b.dataset.r === 'instalar') { showInstallCard(true); return; }
    if (b.dataset.r === 'guia') { shellEl.classList.remove('mob-open'); showZoCoRobotHelp(u); return; }
    if (b.dataset.r === 'gastos') { window.open('/gastos.html', '_blank'); return; }
    if (b.dataset.r === 'mifin') { window.open('/finanzas.html', '_blank'); return; }
    if (b.dataset.r === 'chat') { window.open('/chat.html', '_blank'); return; }
    shellEl.classList.remove('mob-open');
    reactMascot('curious');
    location.hash = '#/' + b.dataset.r;
  });
  app.querySelectorAll('.nav-accordion').forEach(group => {
    group.addEventListener('toggle', () => {
      if (group.open) app.querySelectorAll('.nav-accordion').forEach(other => { if (other !== group) other.open = false; });
    });
  });
  const exploreDemos = () => {
    // El demo tiene su propio link y se abre aparte: tu negocio queda intacto
    // en esta pestaña y puedes comparar los dos.
    const giro = encodeURIComponent(state.company?.mode || 'general');
    const url = new URL('/demo.html?giro=' + giro, location.origin).href;
    let ventana = null;
    try { ventana = window.open(url, 'zoco_demo_explorador'); } catch { ventana = null; }
    if (ventana) { ventana.focus?.(); }
    else location.href = url; // el navegador bloqueó la pestaña nueva
  };
  $('#explore-demos-side')?.addEventListener('click', exploreDemos);
  $('#zs-enable-top')?.addEventListener('click',()=>setSimple(true));
  $('#zs-enable-side')?.addEventListener('click',()=>setSimple(true));
  $('#intro-preview')?.addEventListener('click', previewFirstBusinessSetup);
  $('#intro-preview-side')?.addEventListener('click', previewFirstBusinessSetup);
  $('#brnch')?.addEventListener('click', switchBranch);
  // Versión discreta dentro de la app
  (() => {
    const badge = app.querySelector('#app-ver');
    if (!badge) return;
    fetch('./version.json?t=' + Date.now()).then((r) => r.json()).then((v) => {
      if (v?.version) badge.textContent = 'v' + v.version;
    }).catch(() => { badge.textContent = ''; });
    badge.title = 'Versión de ZoCo POS';
    badge.style.cursor = 'pointer';
    badge.onclick = () => toast('ZoCo POS ' + badge.textContent);
  })();
  const shellEl = app.querySelector('.shell');
  const isMob = () => window.matchMedia('(max-width: 900px)').matches;
  if (localStorage.getItem('zoco.sidebar') === 'closed' && !isMob()) shellEl.classList.add('collapsed');
  $('#burger').onclick = () => {
    if (isMob()) { shellEl.classList.toggle('mob-open'); return; }
    shellEl.classList.toggle('collapsed');
    localStorage.setItem('zoco.sidebar', shellEl.classList.contains('collapsed') ? 'closed' : 'open');
  };
  const closeMob = () => shellEl.classList.remove('mob-open');
  app.querySelectorAll('.tabbar [data-r]').forEach((b) => b.onclick = () => {
    location.hash = '#/' + b.dataset.r;
  });
  shellEl.addEventListener('click', (e) => {
    if (shellEl.classList.contains('mob-open') && !e.target.closest('.sidebar') && !e.target.closest('#burger')) closeMob();
  });
  mount();
  if (route === 'vender') setTimeout(() => $('#pos-q')?.focus(), 60);
}

function switchBranch() {
  if (currentUser()?.role !== 'OWNER') return;
  if (cart.lines.length) {
    toast('Termina o vacía la venta en curso antes de cambiar de sucursal');
    return;
  }

  const branches = state.branches.filter((branch) => branch.id !== state.currentBranch);
  const picker = modal({
    title: 'Cambiar sucursal',
    body: branches.length
      ? `<div class="branch-picker">${branches.map((branch, index) =>
        `<button type="button" class="btn ghost" data-branch-index="${index}">${esc(branch.name)}</button>`).join('')}</div>`
      : '<p>No hay otras sucursales disponibles.</p>',
  });

  picker.root.classList.add('branch-picker-overlay');
  picker.body.querySelectorAll('[data-branch-index]').forEach((button) => {
    button.onclick = () => {
      const selected = branches[Number(button.dataset.branchIndex)];
      if (currentUser()?.role !== 'OWNER' || !state.branches.some((branch) => branch.id === selected.id)) {
        picker.close();
        return;
      }
      picker.close();
      setBranch(selected.id);
      paintShell();
      toast('Sucursal: ' + selected.name);
    };
  });
}

function soonView(name) {
  const d = document.createElement('div');
  d.innerHTML = `<div class="panel"><div class="cart-empty" style="padding:60px 20px">
      <div class="big">🚧</div>
      <div style="font-size:16px;font-weight:800;color:var(--text);margin:8px 0">${name} — en construcción</div>
      <div>Ya está en el mapa de la app. Lo construimos en la siguiente fase.</div>
    </div></div>`;
  return { root: d, refresh() {} };
}

function mount() {
  // Un apartado de giro no puede quedar abierto cuando cambia el giro.
  if (esVertical(route) && !verticalPermitido(route)) {
    route = 'inicio';
    try { history.replaceState(null, '', '#/inicio'); } catch {}
  }
  const content = $('#content');
  const ttl = $('#ttl');
  stopAllCams();
  // Limpieza de la vista anterior (apaga cámara, intervalos, etc.)
  try { current?.destroy?.(); } catch {}
  current?.root?.remove?.();
  content.innerHTML = '';
  if (ttl) ttl.textContent = titles[route] || 'Resumen';

  const guard = (perm, fn) => () => (can(perm) ? fn() : soonView('Sin permiso'));

  const map = {
    inicio: () => homeView(ctx),
    contador: () => accountingView(),
    vender: guard('sales.sell', () => posView(ctx)),
    productos: guard('products.edit', () => {
      const v = productsView(ctx);
      if (pendingCreate) {
        const draft = pendingCreate;
        pendingCreate = false;
        setTimeout(() => v.openCreate(draft), 60);
      }
      return v;
    }),
    ventas: () => salesView(ctx),
    compras: guard('products.edit', () => purchasesView(ctx)),
    food: () => (state.company?.mode === 'restaurante' && (can('food.order') || can('food.kitchen') || can('products.edit')) ? foodView(ctx) : soonView('Sin acceso a ZoCo Food')),
    beauty: guard('products.edit', () => state.company?.mode === 'barberia' ? beautyView(ctx) : soonView('No disponible para este giro')),
    laundry: guard('products.edit', () => state.company?.mode === 'lavanderia' ? laundryView(ctx) : soonView('No disponible para este giro')),
    integraciones: guard('settings.edit', () => integrationsView()),
    clientes: guard('customers.manage', () => customersView(ctx)),
    usuarios: guard('users.manage', () => usersView(ctx)),
    checador: () => timeClockView(ctx),
    nomina: guard('finance.view', () => payrollView(ctx)),
    reportes: guard('reports.view', () => reportsView(ctx)),
    config: guard('settings.edit', () => settingsView(ctx)),
    ia: guard('ai.use', () => aiView(ctx)),
    'ia-conectar': guard('ai.use', () => aiView({openConnect:true,fromScanner:true})),
    admin: () => adminView(ctx),
    partners: () => state.superadmin ? partnersPreviewView() : soonView('Sin permiso'),
    'fondos-blancos': () => state.superadmin ? whiteBackgroundView() : soonView('Sin permiso'),
    'inventario-camara': guard('products.edit', () => state.superadmin ? shoeScannerView(state,{receive:saveShoeScanCloud,sections:shoeScanSections,canSave:()=>can('products.edit')&&can('stock.manage')}) : soonView('Sin permiso')),
    finanzas: guard('finance.view', () => financeView(ctx)),
    apartados: () => layawaysView(ctx),
    cupones: guard('products.edit', () => couponsView(ctx)),
    afiliados: () => affiliatesView(ctx),
    digital: guard('products.edit', () => state.company?.mode === 'digitales' ? mercadoDigitalView(ctx, 'owner') : soonView('No disponible para este giro')),
    'mercado-digital': () => mercadoDigitalView(ctx, 'market'),
    landing: () => affiliatesView(ctx),
  plan: guard('settings.edit', () => plansView(ctx)),
  };

  const build = map[route] || map.inicio;
  try {
    current = build();
    content.appendChild(current.root);
  } catch (err) {
    console.error(err);
    content.innerHTML = '<div class="panel"><div class="cart-empty" style="padding:30px">'
      + '<div class="big">⚠️</div>'
      + '<div style="font-weight:800;color:var(--danger)">Error al montar ' + route + '</div>'
      + '<pre style="white-space:pre-wrap;font-size:11px;color:var(--muted);text-align:left;margin-top:10px">'
      + String((err && (err.stack || err.message)) || err).replace(/[<>&]/g, '')
      + '</pre></div></div>';
  }
}

window.addEventListener('hashchange', () => {
  route = location.hash.replace('#/', '') || 'inicio';
  paintShell();
});

subscribe(() => { current?.refresh?.(); });

window.addEventListener('keydown', (e) => {
  if (!currentUser()) return;
  if (e.key === 'F2') { e.preventDefault(); if (route !== 'vender') location.hash = '#/vender'; setTimeout(() => $('#pos-q')?.focus(), 80); }
  if (e.key === 'F3' && !simpleMode()) { e.preventDefault(); location.hash = '#/productos'; }
});

installScanner((code) => {
  if (!currentUser() || !can('sales.sell') || simpleMode()) return;
  if (route !== 'vender') location.hash = '#/vender';
  setTimeout(() => current?.scanCode?.(code), 120);
});

applyTheme();

/* Vuelta de Google (OAuth): guarda sesión, crea empresa si es nueva y entra */
async function bootOAuth() {
  try {
    const r = await handleOAuthReturn();
    // Si falló, el motivo se conserva para poder mostrarlo en el login.
    if (r.redirected) return {redirected:true};
    if (!r.ok) return r.error ? { ok: false, error: r.error } : false;
    // La sesión de Supabase ya está validada; la sesión local se establece
    // después de hydrate(), que puede reemplazar los usuarios locales.
    return { user: r.user };
  } catch { return false; }
}

captureRef();

  // Migración P6: si hay una llave de IA vieja en el estado, moverla cifrada al servidor
  async function migrateLegacyAIKey() {
  if (state.settings?.aiKey) {
    try {
      const r = await fetch('/api/secret', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ company: state.currentCompany || 'default', key: state.settings.aiKey, provider: state.settings.aiProvider }),
      });
      const j = await r.json();
      if (j.ok) { state.settings.aiKey = ''; state.settings.aiKeySaved = true; emit(); }
    } catch {}
  }
  }
bootOAuth().then(async (oauth) => {
  if(oauth?.redirected)return;
  await hydrate();
  void migrateLegacyAIKey();
  // ¿Se intentó Google y volvimos SIN tokens? Casi siempre es la URL de Supabase.
  try {
    const pend = sessionStorage.getItem('zoco.oauth.pending');
    if (pend && !(location.hash || '').includes('access_token') && !(location.hash || '').includes('error') && !(location.search || '').includes('code=') && !(location.search || '').includes('error')) {
      sessionStorage.removeItem('zoco.oauth.pending');
      oauthNotice = 'Google no regresó a esta dirección. En Supabase → Authentication → URL Configuration pon: Site URL = ' + location.origin + ' y Redirect URLs = ' + location.origin + '/**';
    } else if (pend) {
      sessionStorage.removeItem('zoco.oauth.pending');
    }
  } catch {}
  if (oauth && oauth.ok === false && oauth.error) {
    // Se guarda como aviso: paintLogin() limpia #lg-err, así que el mensaje
    // se vuelve a pintar desde oauthNotice.
    oauthNotice = oauthErrorEs(oauth.error);
    try { const el = document.querySelector('#lg-err'); if (el) el.textContent = oauthNotice; } catch {}
  }
  if (oauth?.user && sbReady()) {
    try {
      const email = (oauth.user.email || '').toLowerCase();
      const gname = oauth.user.user_metadata?.name || oauth.user.user_metadata?.full_name || email.split('@')[0];
      logOauth('usuario', email + ' | ' + oauth.user.id);
      const res = await googleSignIn(oauth.user);
      logOauth('resultado', 'ok=' + res.ok + ' | creado=' + res.created + ' | rol=' + (res.user?.role || '-') + ' | err=' + (res.error || '-'));
      if (!res.ok) {
        toast(res.error || 'No se pudo entrar con Google');
        const errEl = document.querySelector('#lg-err');
        if (errEl) errEl.textContent = res.error || 'No se pudo entrar con Google';
      } else {
        const user = res.user;

        // El usuario SIEMPRE debe estar en memoria; si el arranque lo descartó
        // (cuentas de Google sin contraseña local), se vuelve a agregar.
        if (!Array.isArray(state.users)) state.users = [];
        if (!state.users.some((u) => u.id === user.id)) state.users.push(user);
        if (!user.active) user.active = true;
        try { emit(); } catch {}

        // 1) Sesión local PRIMERO: si algo de la nube falla, ya quedaste dentro.
        try { localStorage.setItem('zoco.session', JSON.stringify({ userId: user.id, at: Date.now(), user: { id: user.id, name: user.name, email: user.email, role: user.role } })); } catch {}
        state.user = user;
        logOauth('sesion', 'guardada para ' + user.id + ' | usuarios en memoria: ' + state.users.length);
        route = 'inicio';

        // 2) Enriquecimiento (no bloquea el acceso si falla)
        // Primero acepta invitaciones pendientes a mi correo: si me invitaron
        // como empleado, debo entrar a ESA empresa y no crear una nueva.
        try {
          const inv = await claimInvites();
          if (inv?.claimed) {
            toast('Te uniste a la empresa de tu invitación');
            // Entrar directo a la empresa que me invitó (no a otra)
            if (inv.companyId) alignCompany({ ok: true, company: inv.companyId });
          }
        } catch (e) { logOauth('invitacion', 'error: ' + e.message); }
        try { alignCompany(await ensureCompany(gname)); } catch (e) { logOauth('empresa', 'no se pudo: ' + e.message); }
        // Cuenta que ya existía en otro dispositivo: hay que traer su estado.
        try {
          if (!state.products?.length) {
            logOauth('pull', 'estado local vacío: bajando de la nube');
            await pullCloud(true);
          }
        } catch (e) { logOauth('pull', 'no se pudo: ' + e.message); }
        try {
          if (res.created && res.cloudCompany && !state.products.length) {
            alignCompany({ ok: true, company: res.cloudCompany });
            await pullCloud(true);
          }
        } catch (e) { logOauth('pull', 'no se pudo: ' + e.message); }
        try { state.superadmin = await amISuperadmin(); } catch {}
        try { location.hash = '#/inicio'; } catch {}
        toast('Bienvenido, ' + (user.name || email));
        if (res.created && !inv?.claimed) setTimeout(() => openFirstBusinessSetup({ pedirNombre: true }), 300);
      }
    } catch (e) {
      logOauth('error', e.message);
      toast('No se pudo completar el acceso con Google: ' + e.message);
    }
  }
  paintShell();
  registerCloudAffiliate();
  logOauth('shell', currentUser() ? 'con usuario ' + currentUser().email : 'sin usuario');
    setTimeout(() => { if (!window.__ZOCO_DEMO__) initInstallPrompt(); }, 1200);
    setTimeout(() => maybeDailyNotice(), 2500);
    window.addEventListener('zoco:cloud-bootstrapped', () => { try { toast('Tus datos se subieron a la nube ✓'); } catch {} });
    setTimeout(() => { if (!window.__ZOCO_DEMO__) { startUpdateWatcher(); initNotifPill(); } watchServiceWorker(); startSync(); }, 2000);
    // Refresca la suscripción push si el usuario ya dio permiso
    if ('Notification' in window && Notification.permission === 'granted') {
      setTimeout(() => subscribePush(), 3000);
    }
});

// Avisos de solicitudes nuevas de ZoCo Belleza mientras el POS esté abierto.
let beautyAlertBusy=false;
async function pollBeautyBookings(){
  if(beautyAlertBusy||window.__ZOCO_DEMO__)return;
  const user=currentUser();
  if(!user||!['OWNER','ADMIN'].includes(String(user.role).toUpperCase())||state.company?.mode!=='barberia')return;
  const access=cloudSession()?.access_token;if(!access)return;
  const company=state.currentCompany||'default';
  beautyAlertBusy=true;
  try{
    const from=new Date(Date.now()-86400000).toISOString(),to=new Date(Date.now()+90*86400000).toISOString();
    const r=await fetch('/api/beauty-appointments?c='+encodeURIComponent(company)+'&from='+encodeURIComponent(from)+'&to='+encodeURIComponent(to),{
      headers:{Authorization:'Bearer '+access},cache:'no-store',
    });
    if(!r.ok)return;
    const data=await r.json();if(!data.ok)return;
    const requests=(data.appointments||[]).filter(a=>a.status==='requested').map(a=>String(a.id));
    const key='zoco.beauty.bookings.seen.'+company;
    let seen=[];try{seen=JSON.parse(localStorage.getItem(key)||'[]')}catch{}
    const fresh=requests.filter(id=>!seen.includes(id));
    // La primera apertura también informa si existen solicitudes sin revisar.
    if(fresh.length){
      const message='🔔 '+fresh.length+' nueva(s) solicitud(es) de cita. Abre ZoCo Belleza para confirmarlas.';
      toast(message);
      if('Notification'in window&&Notification.permission==='granted')
        new Notification('ZoCo Belleza: nuevas citas',{body:message});
    }
    localStorage.setItem(key,JSON.stringify([...new Set([...seen,...requests])].slice(-500)));
  }catch{}finally{beautyAlertBusy=false}
}
if(!window.__ZOCO_DEMO__){
  setTimeout(pollBeautyBookings,7000);
  setInterval(pollBeautyBookings,60000);
}

/* Aviso diario de presupuesto personal (opcional) */
async function maybeDailyNotice() {
  try {
    if (!state.settings?.dailyBudgetNotice) return;
    const dayKey = 'zoco.notice.' + new Date().toDateString();
    if (localStorage.getItem(dayKey)) return;
    const { runQuery } = await import('./ai-tools.js');
    const p = runQuery({ tema: 'personal' });
    if (p.presupuesto_diario_recomendado == null) return;
    localStorage.setItem(dayKey, '1');
    toast('💰 Hoy puedes gastar ' + money(p.disponible_hoy ?? p.presupuesto_diario_recomendado));
  } catch {}
}
/* Nota: el gesto de recargar (pull-to-refresh) se evita solo con CSS
   (overscroll-behavior-y: contain). NO se interceptan eventos táctiles:
   hacerlo rompía el scroll en algunos teléfonos. */

