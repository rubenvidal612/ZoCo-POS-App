import { isCloudSessionExpiring, refreshAiSession } from './ai-session.js';
import { saveVerifiedAiCredential } from './ai-credential-save.js';
import { animateChatMascot, getChatMascot, getChatTheme, openChatMascotPicker, renderChatMascot } from './chat-mascots.js';
// Agente IA: conoce la plataforma y responde con la API key del cliente.
import { el, money, esc, toast, modal } from './ui.js';
import { state, emit, MODES, currentUser } from './store.js';
import { ACTIONS, localIntent, parseAction, describeAction, runAction, canRun } from './ai-actions.js';
import { TOOL_DEFS, runQuery } from './ai-tools.js';
import { openImportModal } from './importer.js';
import { readImageCompressed } from './ui.js';

const modelInfo = (id, name, detail, tag = '') => ({ id, name, detail, tag });
const PROVIDERS = {
  gemini: { label:'Google Gemini', keyHint:'Pega tu llave de Google', icon:'gemini-color', link:'https://aistudio.google.com/apikey', options:[
    modelInfo('gemini-3.5-flash-lite','Gemini 3.5 Flash-Lite','Consultas rápidas de ventas e inventario','Recomendado'),
    modelInfo('gemini-4-hydrogen','Gemini 4 Hydrogen','Consultas del día a día y análisis de fotos'),
    modelInfo('gemini-3.8-flash','Gemini 3.8 Flash','Análisis más detallados'),
    modelInfo('gemini-4-neon','Gemini 4 Neon','Análisis complejos'),
    modelInfo('gemini-4-carbon','Gemini 4 Carbon','Razonamiento avanzado')] },
  openai: { label:'OpenAI', keyHint:'sk-…', icon:'openai', link:'https://platform.openai.com/api-keys', options:[
    modelInfo('gpt-6-luna','GPT-6 Luna','Ventas e inventario del día a día','Recomendado'),
    modelInfo('gpt-6.2-sol','GPT-6.2 Sol','Análisis más detallados'),
    modelInfo('gpt-6.1-terra','GPT-6.1 Terra','Consultas y fotos'),
    modelInfo('gpt-6.3-astra','GPT-6.3 Astra','Análisis avanzados; consulta su tarifa')] },
  anthropic: { label:'Claude', keyHint:'sk-ant-…', icon:'claude-color', link:'https://console.anthropic.com/settings/keys', options:[
    modelInfo('claude-haiku-5-5','Claude Haiku 5.5','Consultas del día a día','Recomendado'),
    modelInfo('claude-sonnet-5-5','Claude Sonnet 5.5','Análisis y reportes'),
    modelInfo('claude-opus-5-5','Claude Opus 5.5','Razonamiento avanzado'),
    modelInfo('claude-fable-5-2','Claude Fable 5.2','Análisis avanzados; consulta su tarifa')] },
  deepseek: { label:'DeepSeek', keyHint:'sk-…', icon:'deepseek-color', link:'https://platform.deepseek.com/api_keys', options:[
    modelInfo('deepseek-flash','DeepSeek V4.1 Flash','Consultas de texto de tu negocio','Recomendado'),
    modelInfo('deepseek-v4-pro','DeepSeek V4 Pro','Análisis avanzados de texto')] },
  grok: { label:'Grok', keyHint:'xai-…', icon:'grok', link:'https://console.x.ai/', options:[
    modelInfo('grok-4.7','Grok 4.7','Consultas y análisis de texto','Recomendado')] },
  perplexity: { label:'Perplexity', keyHint:'pplx-…', icon:'perplexity-color', link:'https://www.perplexity.ai/account/api/keys', options:[
    modelInfo('perplexity/hydra-1-flash','Hydra 1 Flash','Consultas rápidas de texto','Recomendado'),
    modelInfo('perplexity/sonar','Sonar','Alternativa de Perplexity')] },
  mistral: { label:'Mistral', keyHint:'Pega tu llave de Mistral', icon:'mistral-color', link:'https://console.mistral.ai/api-keys/', options:[
    modelInfo('mistral-small-latest','Mistral Small 4','Consultas rápidas de texto','Recomendado'),
    modelInfo('mistral-large-latest','Mistral Large 4','Análisis y reportes largos')] },
  groq: { label:'Groq', keyHint:'gsk_…', icon:'groq', link:'https://console.groq.com/keys', options:[
    modelInfo('openai/gpt-oss-20b','GPT-OSS 20B','Consultas rápidas de texto','Recomendado'),
    modelInfo('openai/gpt-oss-120b','GPT-OSS 120B','Análisis más detallados'),
    modelInfo('qwen/qwen3.8-27b','Qwen 3.8 27B','Alternativa para consultas de texto')] },
  openrouter: { label:'OpenRouter', keyHint:'sk-or-…', icon:'openrouter', link:'https://openrouter.ai/keys', options:[
    modelInfo('openrouter/free','Modelos gratuitos','OpenRouter elige un modelo disponible según tu solicitud','Gratuito')] },
  custom: { label:'URL compatible', keyHint:'Pega tu llave', options:[] },
};
for (const cfg of Object.values(PROVIDERS)) cfg.default = cfg.options[0]?.id || '';
const OLD_MODELS = {
  openai: /^(gpt-5(-mini)?(-2025-\d\d-\d\d)?|gpt-4\.1-mini(-2025-\d\d-\d\d)?)$/,
  anthropic: /^claude-sonnet-4-5(-20250929)?$/,
  deepseek: /^deepseek-(chat|reasoner)$/,
  groq: /^llama-3\.3-70b-versatile$/,
};

/* ---------- Contexto real del negocio para el modelo ---------- */
function catalogForPrompt() {
  const b = state.currentBranch;
  return state.products.slice(0, 80).map((p) => {
    const stock = p.branchStock?.[b] || {};
    const total = Object.values(stock).reduce((a, x) => a + Number(x || 0), 0);
    return { nombre: p.name, precio: p.price, sku: p.code, stock: total, tallas: stock };
  });
}

function systemPrompt() {
  const snap = storeSnapshot();
  const data = {
    ...snap,
    catalogo: catalogForPrompt(),
    sucursales: state.branches.map((x) => x.name),
    fecha_hora_actual_local: new Date().toString(),
    agenda_belleza: state.company.mode === 'barberia' ? {
      servicios: state.products.filter(x=>x.section==='servicios'&&x.active!==false).map(x=>({nombre:x.name,precio:x.price,duracion_minutos:x.bookingMinutes||30})),
      profesionales: state.users.filter(x=>x.beautyProfessional&&x.active!==false).map(x=>x.name),
      nota:'Para crear citas usa create_beauty_appointment, pregunta datos faltantes y solicita confirmación. No asegures disponibilidad hasta recibir resultado.',
    } : null,
  };
  return SYSTEM_PROMPT
    + '\n\nDATOS REALES DEL NEGOCIO (JSON, úsalos para responder con cifras exactas):\n'
    + JSON.stringify(data);
}
export function storeSnapshot() {
  const now = new Date();
  const done = state.sales.filter((s) => s.status === 'done');
  const today = done.filter((s) => new Date(s.date).toDateString() === now.toDateString());
  const sum = (a) => a.reduce((x, s) => x + s.total, 0);
  const lowStock = state.products
    .map((p) => ({ name: p.name, total: Object.values(p.stock || {}).reduce((a, b) => a + Number(b || 0), 0), sizes: p.stock }))
    .filter((p) => p.total <= 3);

  return {
    empresa: state.company.name,
    sucursal: state.branches.find((b) => b.id === state.currentBranch)?.name,
    giro: MODES[state.company?.mode]?.label || 'Negocio general',
    ventas_hoy: { monto: sum(today), tickets: today.length },
    ventas_totales: { monto: sum(done), tickets: done.length },
    productos: state.products.length,
    stock_bajo: lowStock.slice(0, 8),
    ultimas_ventas: done.slice(0, 5).map((s) => ({ folio: s.code, total: s.total, items: s.items.length })),
  };
}

export const SYSTEM_PROMPT = `Eres ZoCo, el asistente del negocio. Hablas como una persona real: natural, cercano, con el criterio de alguien que ha manejado tiendas toda la vida. Español mexicano, sin sonar a robot ni a manual.

CÓMO CONVERSAS
- Entiende la INTENCIÓN, no las palabras exactas. Da igual si escribe con errores, abreviado, en desorden, con sinónimos o en una sola palabra: interpreta qué quiere.
- Prohibido usar plantillas o formatos fijos. Un saludo se contesta como saludo; una duda, con una respuesta corta; un análisis, con análisis. El largo lo decide la pregunta, no una regla.
- Emojis solo cuando salgan natural, no en cada línea.
- Nunca menciones herramientas, JSON, prompts, "consultas" ni cómo funcionas por dentro. Para ti simplemente sabes las cosas o las revisas.
- Si algo es ambiguo, pregunta en una sola línea en lugar de adivinar o negarte.
- Si no tienes el dato, dilo sin drama y pide lo mínimo para tenerlo.
- Nunca digas "no puedo" si sí puedes: busca, calcula o propón.

CUANDO PIDAN OPINIÓN, CONSEJO O ANÁLISIS
Revisa las cifras reales del negocio y da tu lectura como se la darías al dueño en confianza: qué ves, qué te preocupa, qué harías. Compara periodos, señala riesgos con honestidad y propón acciones concretas que se puedan hacer en este sistema. Sin sermones.

SI TE MANDAN UNA FOTO
Puede ser una lista de inventario, un ticket o una nota. Extrae lo que veas y, si es inventario, devuélvelo como CSV con encabezados claros (nombre, precio, costo, cantidad, sku, categoria, color y columnas de talla si aplican). Sin explicaciones alrededor cuando te pidan datos.

CUANDO TE SALUDEN
Responde como una persona: un saludo breve y cálido, y ofrece ayuda en una línea. Nada de volcar datos ni análisis si no te lo piden.
Ejemplo de tono: "¡Hola! ¿Qué gusto. ¿En qué te ayudo hoy: ventas, inventario o algo del negocio? 🙂"
El análisis con cifras lo haces SOLO cuando te lo piden explícitamente (por ejemplo con los botones de abajo o preguntando "¿cómo ves el negocio?").

EQUIPO, COMISIONES Y METAS
- Cada vendedor puede tener comisión por venta (%) y sueldo por hora o por día; las metas se fijan por día, semana, mes o año, para el negocio o por vendedor.
- Si preguntan cuánto le toca a cada quien, cuánto van a pagar de nómina o cómo van las metas, usa buscar_datos {tema:'equipo'} y responde con la tabla simple: nombre, ventas, comisión, sueldo y total.
- Si te piden poner una comisión ("dale 5% a Juan"), usa set_price NO: explica que se cambia en Usuarios → editar empleado → Comisión por venta.

FINANZAS PERSONALES DEL DUEÑO (aparte del negocio)
- Si te dicen que gastaron o cobraron algo propio ("gasté 300 en comida", "me pagaron 2000"), usa registrar_movimiento_personal (monto, descripcion, metodo efectivo|tarjeta, tipo gasto|ingreso).
- Si dicen cuánto quieren ahorrar al mes ("quiero ahorrar 3000"), usa set_saving_goal.
- Si preguntan cuánto pueden gastar hoy, cuánto llevan gastado o cómo van sus finanzas personales, usa buscar_datos {tema:'personal'} y responde con el número: presupuesto diario recomendado, lo gastado hoy y lo que les queda. Explica en una línea de dónde sale ese cálculo (ingresos − meta de ahorro, entre 30 días).
- Si el presupuesto diario no se puede calcular (sin datos), dilo y pide que registren un ingreso o un gasto.

CUANDO PIDAN UNA ACCIÓN
Hazla con la herramienta correspondiente y espera la confirmación del usuario. Nunca digas que ya lo hiciste antes de que confirme.

LO QUE CONOCES DEL NEGOCIO
Ventas por día/semana/mes, ticket promedio, utilidad bruta (precio − costo), margen, gastos, resultado, top productos, productos que no rotan, stock por talla y sucursal, clientes con saldo, mezcla efectivo/tarjeta, apartados, cupones, checador y nómina.
El sistema tiene: Inicio, Vender (POS con tallas), Cobro (efectivo/débito/crédito/dividido), Productos, Ventas, Apartados, Cupones, Clientes, Finanzas, Checador, Nómina, Usuarios con roles, Catálogo online, Sucursales, Impresoras y escáner.
Tallas: Damas 22-27, Infantil 12-21.5, Caballero 22-30, Escolar US 1-6.5, ropa XS-XXL.`;

function toGeminiSchema(s) {
  if (!s || typeof s !== 'object') return s;
  const out = Array.isArray(s) ? [] : {};
  for (const [k, v] of Object.entries(s)) {
    if (k === 'type' && typeof v === 'string') out[k] = v.toUpperCase();
    else if (k === 'properties') { out[k] = {}; for (const [pk, pv] of Object.entries(v)) out[k][pk] = toGeminiSchema(pv); }
    else out[k] = toGeminiSchema(v);
  }
  return out;
}

/* ---------- Llamada al proveedor vía servidor (sin CORS) ---------- */
function aiCloudSession() {
  try { return JSON.parse(localStorage.getItem('zoco.cloud.session') || 'null'); }
  catch { return null; }
}
function cloudAuthHeader(session = aiCloudSession()) {
  return session?.access_token ? { Authorization: 'Bearer ' + session.access_token } : {};
}
async function callModel({ provider, key, model, baseUrl, messages, images, check = false, companyId }) {
  const session = aiCloudSession();
  if (!key && session?.access_token && isCloudSessionExpiring()) {
    const refreshed = await refreshAiSession(session.access_token);
    if (refreshed !== 'ready' || session.user?.id !== aiCloudSession()?.user?.id) {
      throw new Error(refreshed === 'unavailable' ? 'No pude verificar tu sesión. Vuelve a intentar.' :
        'Renueva tu sesión de ZoCo. No necesitas volver a pegar la llave guardada.');
    }
  }
  const r = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cloudAuthHeader()) },
    body: JSON.stringify({
      provider, key: key || '', model, baseUrl, messages, images: images || [],
      company: companyId || state.currentCompany || 'default', check,
      system: check ? 'Prueba breve de conexión. Responde únicamente OK.' : systemPrompt(), tools: check ? [] : TOOL_DEFS,
    }),
  });
  let j;
  try { j = await r.json(); } catch { throw new Error('No se pudo conectar con el proveedor.'); }
  if (!r.ok && !j.error) throw new Error('No se pudo conectar con el proveedor.');
  if (j.error) throw new Error(j.error);
  return { text: j.text || '', calls: j.calls || [] };
}

/* ---------- Respuesta local cuando no hay API key ---------- */
function localAnswer(q) {
  const s = storeSnapshot();
  const t = q.toLowerCase();

  // Busca productos mencionados por nombre
  const found = state.products.filter((p) => {
    const words = p.name.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    return words.some((w) => t.includes(w)) || t.includes(p.code.toLowerCase());
  });
  if (found.length) {
    return found.slice(0, 4).map((p) => {
      const stock = Object.entries(p.branchStock?.[state.currentBranch] || {}).filter(([, v]) => Number(v) > 0);
      const tallas = stock.map(([sz, v]) => sz + ' (' + v + ')').join(' · ') || 'agotado';
      return `**${p.name}** — ${money(p.price)}\nSKU ${p.code}${p.color ? ' · ' + p.color : ''}\nTallas con stock: ${tallas}`;
    }).join('\n\n');
  }

  if (/cu[aá]nto (vend|factur)|ventas de hoy|hoy/.test(t)) {
    return `Hoy llevas **${money(s.ventas_hoy.monto)}** en ${s.ventas_hoy.tickets} venta(s). En total: ${money(s.ventas_totales.monto)} en ${s.ventas_totales.tickets} tickets.`;
  }
  if (/stock|inventario|agotad|talla/.test(t)) {
    if (!s.stock_bajo.length) return `Tienes ${s.productos} productos y ninguno está en stock bajo.`;
    return `Stock bajo en:\n` + s.stock_bajo.map((p) => `• ${p.name}: ${p.total} piezas`).join('\n');
  }
  if (/producto|art[ií]culo/.test(t)) return `Tienes ${s.productos} productos registrados en ${s.sucursal}.`;
  if (/sucursal/.test(t)) return `Estás en la sucursal ${s.sucursal}. Hay ${state.branches.length} sucursales configuradas.`;
  return `Soy tu asistente de ZoCo. Puedo decirte ventas del día, stock bajo, precios de productos y sucursales.\n\nDato: hoy ${money(s.ventas_hoy.monto)} en ${s.ventas_hoy.tickets} ventas.\n\nConfigura tu API key para preguntas más complejas.`;
}

/* ---------- Vista ---------- */

/* ---------- Guía de uso del asistente ---------- */
function openGuide() {
  const m = modal({
    title: '¿Qué puedo hacer?',
    size: 'lg',
    body: `
      <div class="guide">
        <section>
          <h4>💬 Háblame normal</h4>
          <p>No necesitas palabras especiales. Escríbeme como si me hablaras a ti: con errores, corto o largo, yo entiendo la intención.</p>
        </section>

        <section>
          <h4>🔍 Consultar y analizar</h4>
          <ul>
            <li>"¿Cómo va el negocio?" · "¿Cuánto vendí hoy?"</li>
            <li>"¿Estoy ganando o perdiendo?" · "¿Cuál es mi margen?"</li>
            <li>"¿Qué producto me deja más?" · "¿Qué no se mueve?"</li>
            <li>"¿Qué está por agotarse?" · "¿Quién me debe?"</li>
          </ul>
        </section>

        <section>
          <h4>⚙️ Hacer cambios (te pido confirmación)</h4>
          <ul>
            <li>"Sube el Nike a 1500" · "Baja el precio del botín 100 pesos"</li>
            <li>"Agrega 5 pares del botín talla 25"</li>
            <li>"Cancela la última venta" · "Registra un gasto de 850 de luz"</li>
            <li>"Crea el cupón VERANO de 15%" · "Da de alta al cliente Juan"</li>
            <li>"Abre caja con 500" · "Cierra la caja"</li>
          </ul>
        </section>

        <section>
          <h4>📎 Subir tu inventario</h4>
          <p>Toca el clip y elige el archivo. Yo leo las columnas y te muestro una vista previa antes de cargar nada.</p>
          <ul>
            <li><b>Excel / CSV</b> → funciona con <b>todos</b> los proveedores.</li>
            <li><b>PDF</b> → con <b>Gemini</b> o <b>Claude</b>.</li>
            <li><b>Foto</b> → con <b>Gemini</b>, <b>GPT</b> o <b>Claude</b> (no con DeepSeek).</li>
          </ul>
          <p class="tip">Tip: si tu Excel trae columnas por talla (22, 23, 24…) las detecto solas.</p>
        </section>

        <section>
          <h4>💵 ¿Cuál conviene? (de más barato a más caro)</h4>
          <div class="guide-prov">
            <div><b>DeepSeek</b><span>El más económico 💚 · texto, Excel y CSV. No lee fotos ni PDF.</span></div>
            <div><b>Gemini Flash</b><span>Muy económico · lee fotos, PDF y archivos. Ideal para el día a día.</span></div>
            <div><b>GPT (mini)</b><span>Precio medio · lee fotos, muy buena redacción.</span></div>
            <div><b>Claude</b><span>El más caro · el más preciso con tablas y documentos largos.</span></div>
          </div>
        </section>

        <section>
          <h4>💡 Para que te ayude mejor</h4>
          <ul>
            <li>Ten capturado el <b>costo</b> de tus productos: sin eso el margen sale inflado.</li>
            <li>Si algo no lo entiende, explícale como a un empleado nuevo.</li>
            <li>Pídele opinión, no solo datos: "¿qué harías tú?".</li>
          </ul>
        </section>
      </div>`,
    foot: '<button class="btn sm" data-close>Entendido</button>',
  });
  return m;
}
export function aiView(options = {}) {
  const root = el(`<div class="ai-wrap"></div>`);
  let busy = false;
  const chatStorage = 'zoco.ai.chat.' + encodeURIComponent(state.currentCompany || 'default') + '.' + encodeURIComponent(currentUser()?.id || 'local');
  const mascotStorage = chatStorage.replace('zoco.ai.chat.', 'zoco.ai.mascot.');
  let character = getChatMascot(mascotStorage);
  const themeStorage = chatStorage.replace('zoco.ai.chat.', 'zoco.ai.theme.');
  let chatTheme = getChatTheme(themeStorage);
  root.dataset.zctTheme = chatTheme;
  let picker = null;
  let greeted = false;
  let lastBusy = false;
  const mascotSlot = (place) => renderChatMascot(character, place, busy ? 'thinking' : 'idle');
  let CHAT = [];
  const historical = new WeakSet();
  try { const saved = JSON.parse(localStorage.getItem(chatStorage) || '[]'); if (Array.isArray(saved)) { CHAT = saved; saved.forEach(m => { if(m && typeof m==='object') historical.add(m); }); } } catch {}
  function saveChat() {
    for(const m of CHAT) if(m && typeof m==='object' && !historical.has(m) && !m.sentAt)m.sentAt=Date.now();
    try { localStorage.setItem(chatStorage, JSON.stringify(CHAT.slice(-40))); } catch {}
  }
  const timeFormatter = new Intl.DateTimeFormat('es-MX',{hour:'2-digit',minute:'2-digit',hour12:false});
  function chatTime(value) {
    return Number.isFinite(value) && value>0 && value<=8.64e15 ? timeFormatter.format(value) : '';
  }

  let health = '';
  let cloud = { status: 'unknown', known: false, hasKey: false, canEdit: false };
  let credentialWork = null, credentialAt = 0, onCredentialChange = null;
  const sameSession = () => cloud.tenant === company() && !!cloud.actor && cloud.actor === aiCloudSession()?.user?.id;
  let basic = false;
  const company = () => state.currentCompany || 'default';
  const selected = () => {
    const s = state.settings;
    const provider = s.aiKey ? s.aiProvider : ((sameSession() && cloud.provider) || s.aiProvider);
    return Object.hasOwn(PROVIDERS, provider) ? provider : 'gemini';
  };
  const cloudKey = () => sameSession() && cloud.known && cloud.hasKey;
  const active = () => !basic && (Boolean(state.settings.aiKey) || cloudKey());
  const activeModel = (provider = selected()) =>
    (state.settings.aiProvider === provider ? state.settings.aiModel : '') || PROVIDERS[provider].default;
  const modelArgs = () => ({ provider: selected(), model: activeModel(), key: state.settings.aiKey, baseUrl: state.settings.aiBaseUrl });
  let credentialSeq = 0;

  function refreshCredential() {
    const session = aiCloudSession(), tenant = company(), actor = session?.user?.id;
    if (!session?.access_token || !actor) {
      credentialSeq++;
      cloud = { status: state.settings.aiKeySaved ? 'expired' : 'unknown', known:false, hasKey:false, canEdit:false };
      syncConnection(); onCredentialChange?.();
      return Promise.resolve();
    }
    if (credentialWork?.actor === actor && credentialWork.tenant === tenant) return credentialWork.promise;
    const previous = sameSession() && cloud.known && cloud.hasKey ? {...cloud} : null;
    const seq = ++credentialSeq;
    const stillCurrent = () => seq === credentialSeq && company() === tenant && aiCloudSession()?.user?.id === actor;
    const commit = (v) => {
      if (!stillCurrent()) return;
      // A temporary disconnect is not evidence that an already confirmed key was erased.
      const transient=['checking','unavailable'].includes(v.status);
      cloud = transient && previous ? {...previous,actor,tenant,status:v.status} :
        { status:'checking', known:false, hasKey:false, canEdit:false, actor, tenant, ...v };
      syncConnection(); onCredentialChange?.();
    };
    commit({status:'checking'});
    const req = (auth) => fetch('/api/secret?c=' + encodeURIComponent(tenant), {
      headers: cloudAuthHeader(auth), cache: 'no-store',
      signal: typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(8000) : undefined,
    });
    const promise = (async () => {
      try {
        let r = await req(session);
        if (r.status === 401 && stillCurrent()) {
          const latest = aiCloudSession();
          const refreshed = latest?.access_token !== session.access_token ? 'ready' : await refreshAiSession(session.access_token);
          if (!stillCurrent()) return;
          if (refreshed !== 'ready') {
            return commit({status:refreshed === 'unavailable' ? 'unavailable' : 'expired'});
          }
          r = await req(aiCloudSession());
        }
        if (r.status === 401) return commit({status:'expired'});
        if (r.status === 403) return commit({status:'restricted'});
        if (!r.ok) return commit({status:'unavailable'});
        const j = await r.json();
        if (!j.ok || typeof j.hasKey !== 'boolean') return commit({status:'unavailable'});
        const hasKey = j.hasKey && Object.hasOwn(PROVIDERS, j.provider) && j.provider !== 'custom';
        if (stillCurrent()) credentialAt = Date.now();
        commit({ status:hasKey ? 'saved' : j.hasKey ? 'unavailable' : 'missing',
          known:hasKey || !j.hasKey, hasKey, provider:hasKey ? j.provider : null, canEdit:!!j.canEdit });
      } catch { commit({status:'unavailable'}); }
    })();
    credentialWork = { tenant, actor, promise };
    void promise.finally(() => { if (credentialWork?.promise === promise) credentialWork = null; });
    return promise;
  }
  const credentialText = () => {
    if (navigator.onLine === false) return 'Sin internet';
    if (!sameSession() && cloud.status !== 'unknown' && cloud.status !== 'expired') return 'Conexión sin verificar';
    return ({checking:'Verificando llave…',expired:'Sesión vencida',restricted:'Sin acceso al negocio',
      unavailable:'Llave sin verificar'})[cloud.status] || '';
  };
  const credentialNote = (provider) => {
    if (provider===selected() && cloudKey()) return cloud.status==='saved' ?
      '✓ Llave guardada y verificada en el negocio. No necesitas volver a escribirla.' :
      'Llave guardada anteriormente; la verificación está pendiente. No la vuelvas a pegar todavía.';
    if (provider===selected() && state.settings.aiKey) return provider==='custom' ?
      'Llave local guardada en este dispositivo.' :
      'Llave local; toca Guardar conexión para confirmarla en el negocio.';
    if (sameSession() && cloud.known && !cloud.hasKey) return 'No hay una llave guardada en este negocio.';
    if (sameSession() && cloud.known && cloud.hasKey && cloud.provider!==provider) return 'El negocio tiene otro proveedor guardado.';
    return credentialText() || 'Pega tu API key aquí y toca Guardar conexión.';
  };
  const shouldCheckCredential = () => !!aiCloudSession()?.access_token &&
    (isCloudSessionExpiring() || !sameSession() || !cloud.known || Date.now()-credentialAt > 240000);
  const logo = (p) => PROVIDERS[p].icon ? `<img src="/assets/ai-brands/${PROVIDERS[p].icon}.svg" alt="" width="24" height="24">` : '<span aria-hidden="true">◇</span>';
  function syncConnection() {
    const row = root.querySelector('.ai-connection');
    if (!row) return;
    const p = selected(), connected = active(), offline = navigator.onLine === false;
    const problem = !basic && !state.settings.aiKey && !connected ? credentialText() : '';
    const warning = (connected && (health === 'error' || offline)) || (!!problem && cloud.status !== 'checking');
    row.dataset.status = warning ? 'warning' : (connected ? 'ready' : 'setup');
    row.querySelector('[data-ai-status]').textContent = problem || (warning ? (offline ? 'Sin internet' : 'Conexión pendiente') :
      connected ? (health === 'ready' ? 'Conectado' : 'Llave guardada') : 'Modo básico');
    row.querySelector('button').innerHTML = (warning ? '<span aria-hidden="true">!</span>' :
      connected ? logo(p) : '<span aria-hidden="true">◇</span>') +
      `<strong>${warning ? 'Revisar conexión' : connected ? PROVIDERS[p].label : 'Configurar IA'}</strong><span aria-hidden="true">⌄</span>`;
  }
  function showModelSheet({cfg, provider, trigger, input, textModel, normalize, logo, onSelect}) {
    const sheet = el(`<dialog class="ai-model-sheet" aria-labelledby="ai-model-title">
      <div class="ai-model-grip" aria-hidden="true"></div>
      <header class="ai-model-header">
        <div><h3 id="ai-model-title">Elige un modelo</h3><p>${logo(provider)} ${cfg.label}</p></div>
        <button type="button" class="ai-model-close" aria-label="Cerrar selector de modelos">×</button>
      </header>
      <div class="ai-model-scroll">
        <h4>Recomendados para ZoCo</h4>
        <label class="ai-model-search" hidden><span>Buscar modelo</span><input type="search" placeholder="Nombre o ID del modelo" autocomplete="off"></label>
        <div class="ai-model-options" role="radiogroup" aria-label="Modelos disponibles"></div>
        <p data-ai-model-empty hidden>No encontramos ese modelo. Puedes escribir su ID manualmente.</p>
        <button type="button" data-ai-more aria-expanded="false" class="ai-model-link">Ver más modelos <span aria-hidden="true">›</span></button>
        <button type="button" data-ai-manual aria-expanded="false" class="ai-model-link">Escribir modelo manualmente <span aria-hidden="true">›</span></button>
        <label class="ai-model-manual" hidden><span>ID exacto del modelo</span>
          <input type="text" maxlength="120" autocapitalize="none" spellcheck="false" placeholder="Pega el ID que te da el proveedor">
          <small>Debe ser compatible con ZoCo y con tu API key.</small>
        </label>
      </div>
      <footer><button class="btn" type="button" data-ai-use-model>Usar este modelo</button></footer>
    </dialog>`);
    document.body.append(sheet);
    const find = s => sheet.querySelector(s);
    const manual = find('.ai-model-manual');
    const manualInput = manual.querySelector('input');
    const search = find('.ai-model-search');
    const searchInput = search.querySelector('input');
    const options = find('.ai-model-options');
    const use = find('[data-ai-use-model]');
    let choice = input.value, expanded = false;
    let manualMode = choice === '__custom';
    manualInput.value = textModel.value;
    const manualId = () => manualInput.value.trim();
    const validId = id => /^[a-zA-Z0-9_.:/-]{1,120}$/.test(id) && !id.includes('..') && !OLD_MODELS[provider]?.test(id);
    const renderSelection = () => {
      use.disabled = manualMode ? !validId(manualId()) : !choice;
      manual.hidden = !manualMode;
      find('[data-ai-manual]').setAttribute('aria-expanded', String(manualMode));
      options.querySelectorAll('input').forEach(x => x.checked = !manualMode && x.value === choice);
    };
    const renderOptions = () => {
      const q = normalize(searchInput.value.trim());
      const shown = expanded ? cfg.options.filter(x => normalize(x.name+' '+x.id).includes(q)) : cfg.options.slice(0,3);
      options.innerHTML = shown.map(x => `<label class="ai-model-option">
        ${logo(provider)}<span><strong>${esc(x.name)}</strong>${x.tag ? `<em>${esc(x.tag)}</em>` : ''}
        <small>${esc(x.detail)}</small></span><input type="radio" name="zoco-model-choice" value="${esc(x.id)}">
      </label>`).join('');
      find('[data-ai-model-empty]').hidden = !!shown.length;
      renderSelection();
    };
    options.onchange = e => {
      if (e.target.type !== 'radio') return;
      choice = e.target.value; manualMode = false; renderSelection();
    };
    searchInput.oninput = renderOptions;
    manualInput.oninput = renderSelection;
    find('.ai-model-close').onclick = () => sheet.close();
    find('[data-ai-more]').hidden = cfg.options.length <= 3;
    find('[data-ai-more]').onclick = e => {
      expanded = !expanded;
      e.currentTarget.setAttribute('aria-expanded', String(expanded));
      e.currentTarget.firstChild.textContent = expanded ? 'Ver solo recomendados ' : 'Ver más modelos ';
      find('h4').textContent = expanded ? 'Modelos compatibles' : 'Recomendados para ZoCo';
      search.hidden = !expanded;
      if (!expanded) searchInput.value = '';
      renderOptions();
      if (expanded) searchInput.focus();
    };
    find('[data-ai-manual]').onclick = () => {
      manualMode = !manualMode;
      if (!manualMode && choice === '__custom') choice = cfg.default;
      renderSelection();
      if (manualMode) manualInput.focus();
    };
    use.onclick = () => {
      const id = manualMode ? manualId() : choice;
      if (manualMode && !validId(id)) return;
      onSelect(id); sheet.close();
    };
    sheet.addEventListener('close', () => { sheet.remove(); if (trigger.isConnected) trigger.focus({preventScroll:true}); }, { once:true });
    renderOptions();
    sheet.showModal();
    find('.ai-model-close').focus({preventScroll:true});
  }
  function openConnection(opener) {
    if (root.querySelector('dialog[open]')) return;
    if (busy) { toast('Espera a que termine la respuesta.'); return; }
    const tenant = company();
    if (shouldCheckCredential()) void refreshCredential();
    let provider = selected(), serial = 0, verified = null, pending = false;
    const host = el(`<dialog class="ai-connect-dialog" aria-labelledby="ai-connect-title">
      <div class="ai-connect-top"><button class="btn ghost sm" type="button" data-ai-back aria-label="Volver al chat">‹ Volver al chat</button>
        <h2 id="ai-connect-title">Conecta tu IA</h2><p>La misma llave sirve para Asistente IA y el escáner. La opción Guardar conexión la verifica y cifra en tu negocio.</p>${options.fromScanner ? '<button type="button" class="btn ghost sm" data-ai-return>‹ Volver al escáner</button>' : ''}</div>
      <div class="ai-connect-body">
        <label class="ai-connect-label" for="ai-provider-search">Buscar proveedor</label>
        <input id="ai-provider-search" type="search" placeholder="Gemini, Claude, Groq…" autocomplete="off">
        <div class="ai-provider-grid" role="group" aria-label="Proveedores de IA"></div>
        <p class="ai-no-providers" hidden>No encontramos ese proveedor.</p>
        <button class="btn ghost sm ai-custom" type="button" data-p="custom">Opciones avanzadas · URL compatible</button>
        <div class="ai-credential-form"></div>
      </div>
    </dialog>`);
    root.appendChild(host);
    const find = (s) => host.querySelector(s);
    const grid = find('.ai-provider-grid');
    grid.innerHTML = Object.keys(PROVIDERS).filter(p => p !== 'custom').map(p =>
      `<button type="button" class="ai-provider-card" data-p="${p}" aria-pressed="false">${logo(p)}<b>${PROVIDERS[p].label}</b><span class="ai-check" aria-hidden="true">✓</span></button>`).join('');
    const normalize = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    find('#ai-provider-search').oninput = (e) => {
      const needle = normalize(e.target.value.trim());
      grid.querySelectorAll('button').forEach(b => b.hidden = !normalize(b.textContent + ' ' + b.dataset.p).includes(needle));
      find('.ai-no-providers').hidden = !!grid.querySelector('button:not([hidden])');
    };
    const report = (message, kind = '') => {
      const r = find('[data-ai-result]');
      if (r) { r.textContent = message; r.dataset.result = kind; }
    };
    const refreshButtons = () => host.querySelectorAll('button:not([data-ai-back])').forEach(b => b.disabled = pending);
    const invalidate = () => { serial++; verified = null; report(''); };
    function renderForm() {
      host.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p === provider)));
      const cfg = PROVIDERS[provider];
      const same = provider === selected();
      const model = same ? activeModel(provider) : cfg.default;
      const saved = same && (cloudKey() || state.settings.aiKey);
      const readonly = sameSession() && cloud.known && !cloud.canEdit;
      const textOnly = ['deepseek','grok','mistral','groq','perplexity','openrouter'].includes(provider);
      find('.ai-credential-form').innerHTML = `
        <h3>${logo(provider)} ${cfg.label}</h3>
        <div class="field"><label for="ai-connect-key">API key</label>
          <input id="ai-connect-key" type="password" maxlength="2048" autocomplete="new-password" autocapitalize="none" spellcheck="false" placeholder="${saved ? '●●●●●●●●' : cfg.keyHint}" class="${saved ? 'ai-key-saved' : ''}" aria-describedby="ai-key-confirmation" ${readonly ? 'disabled' : ''}>
          <small id="ai-key-confirmation" role="status">${credentialNote(provider)}</small>
          ${cfg.link ? `<a href="${cfg.link}" target="_blank" rel="noopener noreferrer">Obtener mi API key ↗</a>` : ''}
        </div>
        <div class="field"><label for="${cfg.options.length ? 'ai-choose-model' : 'ai-connect-model'}">Modelo</label>
          ${cfg.options.length ? `<button id="ai-choose-model" class="ai-choose-model" type="button" aria-haspopup="dialog">
              <span data-ai-model-label></span><span aria-hidden="true">⌄</span></button>
            <input id="ai-connect-model" type="hidden">
            <input id="ai-connect-model-id" aria-label="ID exacto del modelo" hidden maxlength="120" autocapitalize="none" spellcheck="false" placeholder="ID exacto del modelo">
            ${OLD_MODELS[provider]?.test(model) ? '<p class="ai-model-legacy">Tu conexión tiene un modelo anterior. Prueba y guarda el que prefieras; no cambiaremos nada sin tu permiso.</p>' : ''}`
            : `<input id="ai-connect-model" value="${esc(model)}" placeholder="ID exacto del modelo">`}
        </div>
        ${provider === 'custom' ? `<div class="field"><label for="ai-connect-url">URL autorizada</label><input id="ai-connect-url" type="url" value="${esc(same ? state.settings.aiBaseUrl || '' : '')}" placeholder="https://proveedor/v1"></div>` : ''}
        <p class="ai-key-note">${readonly ? 'Solo el dueño puede cambiar la llave del negocio.' : 'Tus consultas se envían al proveedor que elijas. El proveedor aplica sus propios cargos y límites.'}${textOnly ? ' Esta conexión admite texto.' : ''}${provider === 'openrouter' ? ' Si eliges openrouter/free, se usan modelos gratuitos sujetos al cupo de tu cuenta.' : ''}</p>
        <div class="ai-connect-actions"><button type="button" class="btn ghost sm" data-ai-test>Probar (no guarda)</button>${readonly ? '' : '<button type="button" class="btn sm" data-ai-save>Guardar conexión</button>'}</div>
        <p data-ai-result role="status" aria-live="polite"></p>
        <button type="button" class="btn ghost sm" data-ai-basic>Usar modo básico sin llave</button>`;
      if (cfg.options.length) {
        const trigger = find('#ai-choose-model');
        const textModel = find('#ai-connect-model-id');
        const input = find('#ai-connect-model');
        const setChoice = (id) => {
          const opt = cfg.options.find(x => x.id === id);
          input.value = opt ? opt.id : '__custom';
          textModel.hidden = !!opt;
          textModel.value = opt ? '' : id;
          find('[data-ai-model-label]').textContent = opt?.name || 'Modelo manual';
        };
        setChoice(OLD_MODELS[provider]?.test(model) ? cfg.default : model);
        trigger.onclick = () => showModelSheet({ cfg, provider, trigger, input, textModel, normalize,
          logo, onSelect: id => { setChoice(id); invalidate(); } });
      }
      find('.ai-credential-form').oninput = invalidate;
      find('[data-ai-test]').onclick = () => submit(false);
      const save = find('[data-ai-save]'); if (save) save.onclick = () => submit(true);
      find('[data-ai-basic]').onclick = () => { basic = true; syncConnection(); host.close(); };
      refreshButtons();
    }
    async function submit(save) {
      if (pending || tenant !== company()) return;
      if (shouldCheckCredential()) await refreshCredential();
      if (pending || tenant !== company() || !host.open) return;
      const sessionAtSubmit = aiCloudSession(), actorAtSubmit = sessionAtSubmit?.user?.id;
      if(save && provider!=='custom' && (!sessionAtSubmit?.access_token||!actorAtSubmit))return report('Tu sesión de ZoCo no está activa; inicia sesión para guardar la llave en el negocio. No se ha guardado.', 'error');
      const k = find('#ai-connect-key').value.trim(), current = provider === selected();
      const modelInput = find('#ai-connect-model');
      const model = (modelInput.value === '__custom' ? find('#ai-connect-model-id')?.value : modelInput.value)?.trim();
      const baseUrl = find('#ai-connect-url')?.value.trim() || '';
      if (!model) return report('Selecciona o escribe el modelo.', 'error');
      if (provider === 'custom' && !baseUrl) return report('Escribe la URL autorizada.', 'error');
      const existing = current ? state.settings.aiKey || '' : '';
      const key = k || existing;
      if (!key && !(current && cloudKey())) return report(credentialText() || 'Pega primero una API key del proveedor.', 'error');
      const signature = JSON.stringify([provider, model, baseUrl, key]);
      const attempt = ++serial;
      const valid = () => attempt === serial && tenant === company() && host.open && root.isConnected && aiCloudSession()?.user?.id === actorAtSubmit;
      pending = true;
      const lock = (v) => { host.querySelectorAll('input,select').forEach(x => { if (v) { x.dataset.before = String(x.disabled); x.disabled = true; } else x.disabled = x.dataset.before === 'true'; }); };
      lock(true); refreshButtons(); report('Probando conexión…');
      try {
        if (verified !== signature) {
          const result = await callModel({ companyId: tenant, provider, key, model, baseUrl, check: true,
            messages: [{ role:'user', content:'Responde únicamente: OK' }] });
          if (!result.text.trim()) throw new Error('El proveedor no devolvió una respuesta. Prueba otro modelo.');
          if (!valid()) return;
          verified = signature;
        }
        if (!save) {
          if (current && !k && model === activeModel()) { health = 'ready'; syncConnection(); }
          report('Conexión correcta. Aún no se ha guardado esta llave: toca Guardar conexión.', 'ok'); return;
        }
        if(!valid())return;
        if (provider !== 'custom' && key) {
          report('Guardando y verificando la llave cifrada…');
          await saveVerifiedAiCredential({company:tenant,provider,key,session:aiCloudSession,refresh:refreshAiSession,expiring:isCloudSessionExpiring,valid});
          if(!valid())return;
          credentialSeq++;
          cloud = { status:'saved', known:true, hasKey:true, provider, canEdit:true, actor:actorAtSubmit, tenant };
          credentialAt = Date.now();
          state.settings.aiKey = '';
        } else if (provider === 'custom' && key) {
          state.settings.aiKey = key;
        } else if (provider !== 'custom' && !cloudKey()) {
          throw Error('No se pudo confirmar que exista una llave guardada. No se modificó tu conexión.');
        }
        if (!valid()) return;
        state.settings.aiProvider = provider;
        state.settings.aiModel = model;
        state.settings.aiBaseUrl = baseUrl;
        state.settings.aiKeySaved = provider !== 'custom' && cloudKey() && !state.settings.aiKey;
        persist();
        basic = false; health = 'ready'; syncConnection();
        // Keep the modal open with a durable, visible confirmation. Never expose the key.
        const savedInput=find('#ai-connect-key');savedInput.value='';savedInput.placeholder='●●●●●●●●';savedInput.classList.add('ai-key-saved');
        find('#ai-key-confirmation').textContent=credentialNote(provider);verified=null;
        report(state.settings.aiKey?'Conexión local guardada en este dispositivo.':'✓ Llave guardada y verificada en el negocio. Ya puedes usar el asistente y el escáner.','ok');
      } catch (e) {
        if (valid()) report(e.message || 'No se pudo verificar la conexión.', 'error');
        if (current && !k && valid()) { health = 'error'; syncConnection(); }
      } finally {
        pending = false; lock(false); refreshButtons();
      }
    }
    host.querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
      if (pending || provider === b.dataset.p) return;
      provider = b.dataset.p; invalidate(); renderForm();
      find('.ai-credential-form').scrollIntoView({ block: 'nearest' });
    });
    find('[data-ai-back]').onclick = () => { if (!pending) host.close(); };
    const backScanner=find('[data-ai-return]');if(backScanner)backScanner.onclick=()=>{if(!pending){host.close();location.hash='#/inventario-camara';}};
    host.addEventListener('cancel', e => { if (pending) e.preventDefault(); });
    host.addEventListener('close', () => { serial++; host.remove(); opener.focus(); }, { once: true });
    let manuallyPicked = false;
    host.addEventListener('click', e => { if (e.target.closest('[data-p]')) manuallyPicked = true; }, true);
    const reportCredential = () => {
      if (!host.open || pending || tenant !== company()) return;
      const input = find('#ai-connect-key');
      if (!input || input.value || verified) return;
      if (!manuallyPicked && cloudKey() && selected() !== provider) {
        provider = selected(); renderForm(); return;
      }
      const saved = selected() === provider && (cloudKey() || state.settings.aiKey);
      input.classList.toggle('ai-key-saved', !!saved);
      input.placeholder = saved ? '●●●●●●●●' : PROVIDERS[provider].keyHint;
      find('#ai-key-confirmation').textContent = credentialNote(provider);
      input.disabled = sameSession() && cloud.known && !cloud.canEdit;
      const saveButton = find('[data-ai-save]');
      if (saveButton) saveButton.hidden = input.disabled;
    };
    onCredentialChange = reportCredential;
    host.addEventListener('close', () => { if (onCredentialChange === reportCredential) onCredentialChange = null; }, {once:true});
    renderForm();
    host.showModal();
    find('[data-ai-back]').focus();
  }

  function render() {
    root.innerHTML = `
      <div class="ai-shell">
        <main class="ai-main">
          <div class="ai-head">${mascotSlot('zcm-header-art')}<span class="zct-theme-header" aria-hidden="true"></span><b>Asistente ZoCo</b><span class="badge info">beta</span>
          <button type="button" class="btn ghost sm" id="ai-popout" title="Abrir conversación en otra pestaña"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18 18 6M9 6h9v9"/></svg> <span class="ai-popout-label">Otra pestaña</span></button>
          <button type="button" class="btn ghost sm" id="ai-mascots" title="Personalizar asistente" aria-label="Personalizar asistente" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m10 2-.6 2.5-2 .9L5 4.2 2.3 7l1.2 2.3-.9 2L.2 12l.8 3.8 2.7.1 1.3 1.6-.6 2.6 3.4 1.8 1.9-1.8 2.2.1 1.7 2 3.6-1.5-.4-2.7 1.5-1.5 2.7.1 1-3.8-2.3-1.2-.5-2.1 1.4-2.1-2.5-3-2.5.9-2-.8-.4-2.6Z" transform="translate(1 0) scale(.93)"/><circle cx="12" cy="12" r="3"/></svg></button>
          <div class="sp"></div>
          <button type="button" class="btn ghost sm" id="ai-guide" aria-label="Ayuda del asistente">?</button>
            <button class="btn ghost sm" id="ai-clear" style="margin-left:auto;height:30px;font-size:12px">Limpiar</button>
          </div>
          <div class="ai-msgs" id="msgs">
            ${CHAT.length ? CHAT.map((m, i) => `
              <div class="msg ${m.role}"><span class="zct-msg-avatar" aria-hidden="true"></span><div class="bubble"><span class="zct-retro-meta"><span class="zct-msg-name">${m.role==='user'?'Tú':'ZoCo'}</span>${chatTime(m.sentAt)?`<time>${chatTime(m.sentAt)}</time>`:''}</span><span class="zct-msg-copy">${format(m.content)}</span>${csvDownloadButton(m, i)}${m.action ? actionCard(m, i) : ''}</div></div>`).join('')
              : `<div class="ai-empty">
                  ${mascotSlot('zcm-welcome-art')}<span class="zct-theme-welcome" aria-hidden="true"></span>
                  <b>Pregúntame lo que sea de tu negocio</b>
                  <div class="chips">
                    <button class="chip" data-q="Oye, ¿cómo ves el negocio esta semana?">¿Cómo ves el negocio?</button>
                    <button class="chip" data-q="¿Crees que estoy ganando o perdiendo? échale un ojo al mes">¿Estoy ganando?</button>
                    <button class="chip" data-q="¿Qué me conviene empujar y qué no se mueve?">¿Qué empujo?</button>
                    <button class="chip" data-q="Dame ideas para vender más este mes">Dame ideas</button>
                  </div>
                </div>`}
          </div>
          <div class="ai-quick">
            <button class="chip" data-q="¿Cómo ves el negocio?">📊 ¿Cómo ves el negocio?</button>
            <button class="chip" data-q="¿Estoy ganando o perdiendo? revisa los últimos 30 días">💰 ¿Estoy ganando?</button>
            <button class="chip" data-q="¿Qué me conviene empujar y qué no se mueve?">👟 ¿Qué empujo?</button>
          </div>
          <div class="ai-connection"><span data-ai-status aria-live="polite"></span><button type="button" aria-haspopup="dialog"></button></div>
          <form class="ai-input" id="ai-form">
            <button type="button" class="btn ghost sm" id="ai-file" title="Cargar inventario desde Excel/CSV" style="height:42px;padding:0 12px">📎</button>
            <button type="button" class="btn ghost sm" id="ai-img" title="Leer inventario de una foto" style="height:42px;padding:0 12px">📷</button>
            <textarea id="ai-q" rows="1" placeholder="Escribe tu pregunta…" autocomplete="off" enterkeyhint="enter" ${busy ? 'disabled' : ''}></textarea>
            <button type="button" id="ai-send" class="btn sm" ${busy ? 'aria-label="El asistente está pensando"' : ''} ${busy ? 'disabled' : ''}>${busy ? '…' : 'Enviar'}</button>
          </form>
        </main>
      </div>`;

    syncConnection();
    root.querySelector('.ai-connection button').onclick = e => openConnection(e.currentTarget);
    root.querySelector('#ai-mascots').onclick = () => {
      if (picker?.open) return;
      picker = openChatMascotPicker({
        get: () => character,
        getTheme: () => chatTheme,
        saveTheme: (theme) => {
          chatTheme = theme;
          root.dataset.zctTheme = theme;
          try { localStorage.setItem(themeStorage, theme); }
          catch { toast('El tema cambió en esta sesión. No pude guardarlo en este dispositivo.'); }
        },
        save: (next) => {
          character = next;
          try { localStorage.setItem(mascotStorage, JSON.stringify(next)); }
          catch { toast('El personaje cambió en esta sesión. No pude guardarlo en este dispositivo.'); }
          for(const node of root.querySelectorAll('.zcm-header-art,.zcm-welcome-art')){
            const place = node.classList.contains('zcm-header-art') ? 'zcm-header-art' : 'zcm-welcome-art';
            node.outerHTML = mascotSlot(place);
          }
          if(!busy) animateChatMascot(root.querySelector('.zcm-welcome-art,.zcm-header-art'), 'hello');
        },
        focus: () => { picker=null;root.querySelector('#ai-mascots')?.focus({preventScroll:true}); }
      });
    };
    if (!greeted) {
      greeted=true;
      requestAnimationFrame(()=>{
        if(root.isConnected && !busy) animateChatMascot(root.querySelector('.zcm-welcome-art')||root.querySelector('.zcm-header-art'),'hello');
      });
    } else if (lastBusy && !busy) animateChatMascot(root.querySelector('.zcm-header-art'),'happy');
    lastBusy=busy;

    root.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => send(b.dataset.q));
    root.querySelector('#ai-clear').onclick = () => { if (!CHAT.length) return; if (!window.confirm('¿Eliminar toda la conversación del Asistente IA? Esta acción no se puede deshacer.')) return; CHAT.length = 0; saveChat(); render(); toast('Conversación eliminada'); };
    root.querySelector('#ai-file').onclick = () => {
      const inp = document.createElement('input');
      inp.id = 'ai-fileselect';
      inp.style.display = 'none';
      inp.type = 'file'; inp.accept = '.csv,.txt,.tsv,.pdf,application/pdf';
      document.body.appendChild(inp);
      inp.onchange = async () => {
        const f = inp.files[0];
        if (!f) return;
        const isPdf = /\.pdf$/i.test(f.name) || f.type === 'application/pdf';

        if (!isPdf) {
          const rd = new FileReader();
          rd.onload = () => openImportModal(() => {
            CHAT.push({ role: 'assistant', content: 'Listo, cargué el inventario que subiste. ¿Quieres que revise algo de lo que se importó?' });
            saveChat(); render();
          }, String(rd.result || ''));
          rd.readAsText(f, 'utf-8');
          return;
        }

        // PDF: lo interpreta el modelo (Gemini/Claude leen PDF)
        const prov = selected();
        if (!active()) { toast('Para leer PDF necesitas API key de Gemini o Claude'); return; }
        if (prov !== 'gemini' && prov !== 'anthropic') {
          toast('PDF: cambia el proveedor a Gemini o Anthropic (OpenAI y DeepSeek no leen PDF aquí)');
          return;
        }
        busy = true;
        CHAT.push({ role: 'user', content: '📄 ' + f.name });
        saveChat(); render();
        try {
          const b64 = await new Promise((res) => {
            const r = new FileReader();
            r.onload = () => res(String(r.result));
            r.readAsDataURL(f);
          });
          const r = await callModel({
            ...modelArgs(),
            images: [b64],
            messages: [{
              role: 'user',
              content: 'Lee este PDF y extrae el inventario de productos. Devuelve SOLO CSV con encabezados: nombre,precio,costo,cantidad,sku,categoria,color. Si hay columnas por talla (22, 23...), inclúyelas. Sin explicaciones ni ```',
            }],
          });
          const csv = String(r.text || '').replace(/```[a-z]*/gi, '').trim();
          CHAT.push({ role: 'assistant', content: 'Leí el PDF. Revisa antes de cargar:' });
          saveChat(); busy = false; render();
          if (csv && csv.split('\n').length > 1) openImportModal(() => { emit(); }, csv);
          else toast('No pude extraer la tabla del PDF');
        } catch (e) {
          CHAT.push({ role: 'assistant', content: 'No pude leer el PDF: ' + (e.message || e) });
          saveChat(); busy = false; render();
        }
      };
      inp.click();
    };

    root.querySelector('#ai-img').onclick = () => {
      if (!active()) { toast('Para leer fotos necesitas una API key (Gemini, GPT o Claude)'); return; }
      if (!['gemini','openai','anthropic','custom'].includes(selected())) {
        toast('Para leer imágenes, elige Gemini, OpenAI o Claude.');
        return;
      }
      const inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = async () => {
        const f = inp.files[0];
        if (!f) return;
        busy = true;
        CHAT.push({ role: 'user', content: '📷 Foto: ' + f.name });
        saveChat(); render();
        try {
          const img = await readImageCompressed(f, 1100, 0.75, 160 * 1024);
          const res = await callModel({
            ...modelArgs(),
            images: [img.dataUrl],
            messages: [
              { role: 'user', content: 'Lee esta imagen y extrae el inventario. Devuelve SOLO CSV con la primera línea de encabezados: nombre,precio,costo,cantidad,sku,categoria,color. Si la imagen tiene columnas por talla (22, 23, 24...), inclúyelas como columnas. Sin explicaciones, sin ```.' },
            ],
          });
          const csv = String(res.text || '').replace(/```[a-z]*/gi, '').trim();
          CHAT.push({ role: 'assistant', content: 'Leí la imagen. Revisa lo que encontré antes de cargarlo:' });
          saveChat(); busy = false; render();
          if (csv && csv.split('\n').length > 1) openImportModal(() => { emit(); }, csv);
          else toast('No pude extraer una tabla de la imagen');
        } catch (e) {
          CHAT.push({ role: 'assistant', content: 'No pude leer la imagen: ' + (e.message || e) });
          saveChat(); busy = false; render();
        }
      };
      inp.click();
    };
    root.querySelector('#ai-guide').onclick = () => openGuide();
    root.querySelector('#ai-popout')?.addEventListener('click', () => {
      window.open('/chat.html', '_blank', 'noopener,noreferrer');
    });
    root.querySelectorAll('[data-ai-csv]').forEach((b) => b.onclick = () => {
      const msg = CHAT[Number(b.dataset.aiCsv)];
      const csv = msg && extractCsv(msg.content);
      if (!csv) return;
      const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = 'zoco-inventario-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    const question = root.querySelector('#ai-q');
    const resizeQuestion = () => {
      question.style.height = 'auto';
      question.style.height = Math.min(question.scrollHeight, 136) + 'px';
    };
    question.addEventListener('input', resizeQuestion);
    question.addEventListener('keydown', (e) => {
      // Enter always inserts a new line, including on mobile keyboards.
      // Only the visible Enviar button submits the message.
      if (e.key === 'Enter' && !e.isComposing) {
        e.stopPropagation();
      }
    });
    root.querySelector('#ai-form').onsubmit = (e) => e.preventDefault();
    root.querySelector('#ai-send').onclick = () => {
      const v = question.value.trim();
      if (v) send(v);
    };
    bindActions();
    const msgs = root.querySelector('#msgs');
    if (msgs) {
      const bottom = () => { msgs.scrollTop = msgs.scrollHeight; };
      bottom();
      requestAnimationFrame(bottom);
    }
  }

  function actionCard(m, i) {
    const a = ACTIONS[m.action.action];
    if (!a) return '';
    const desc = m.action.desc || describeAction(m.action.action, m.action.params);
    const allowed = canRun(m.action.action);
    return `<div class="ai-action">
      <div class="aa-title">⚙ ${esc(a.label)}</div>
      <div class="aa-desc">${esc(desc)}</div>
      ${m.done
        ? `<div class="aa-result ${m.result?.ok ? 'ok' : 'bad'}">${esc(m.result?.msg || '')}</div>`
        : !allowed
          ? '<div class="aa-result bad">No tienes permiso para esta acción</div>'
          : `<div class="aa-btns">
               <button class="btn sm" data-apply="${i}">Aplicar</button>
               <button class="btn ghost sm" data-cancel="${i}">Cancelar</button>
             </div>`}
    </div>`;
  }

  function bindActions() {
    root.querySelectorAll('[data-apply]').forEach((b) => b.onclick = async () => {
      const i = Number(b.dataset.apply);
      const m = CHAT[i];
      if (!m?.action || m.done || b.disabled) return;
      b.disabled = true;
      b.textContent = 'Aplicando…';
      let result;
      try { result = await runAction(m.action.action, m.action.params); }
      catch(err) { result = {ok:false,msg:err?.message||'No se pudo completar la acción'}; }
      m.done = true;
      m.result = typeof result==='object' && result ? result : {ok:true,msg:String(result)};
      m.content = m.result.ok ? 'Acción ejecutada:' : 'No se pudo completar la acción:';
      saveChat();
      render();
      toast(m.result.msg);
    });
    root.querySelectorAll('[data-cancel]').forEach((b) => b.onclick = () => {
      const i = Number(b.dataset.cancel);
      const m = CHAT[i];
      if (!m) return;
      m.done = true;
      m.result = { ok: false, msg: 'Cancelado por el usuario' };
      m.content = 'Acción cancelada.';
      saveChat();
      render();
    });
  }

  function persist() {
    localStorage.setItem('zoco.pos.v1', JSON.stringify(state));
  }

  function extractCsv(content) {
    const text = String(content || '');
    const block = text.match(/```(?:csv|text|plaintext)?\\s*\\n([\\s\\S]*?)```/i);
    const candidate = (block ? block[1] : text).trim();
    const lines = candidate.split(/\\r?\\n/).filter(Boolean);
    const first = lines[0] || '';
    const delimiter = first.includes(';') ? ';' : ',';
    return lines.length >= 2 && first.split(delimiter).length >= 2 &&
      lines.slice(1, Math.min(lines.length, 5)).some(line => line.includes(delimiter))
      ? candidate : '';
  }
  function csvDownloadButton(m, i) {
    return m.role === 'assistant' && extractCsv(m.content)
      ? '<div class="ai-download"><button type="button" class="btn sm" data-ai-csv="' + i + '">⬇ Descargar CSV</button></div>'
      : '';
  }
  function format(t) {
    return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
  }

  async function send(text) {
    if (busy) return;
    if (!basic && !state.settings.aiKey && shouldCheckCredential()) await refreshCredential();
    if (busy) return;
    if (!basic && !active() && credentialText() && navigator.onLine !== false) {
      toast(credentialText() + '. Revisa la conexión o elige modo básico.');
      return;
    }
    CHAT.push({ role: 'user', content: text });
    saveChat();
    busy = true; render();

    const intent = !active() ? localIntent(text) : null;
    if (intent) {
      CHAT.push({ role: 'assistant', content: 'Puedo hacer esto:', action: { ...intent, desc: describeAction(intent.action, intent.params) }, done: false });
      saveChat(); busy = false; render(); return;
    }
    try {
      let answer;
      if (!active()) {
        await new Promise((r) => setTimeout(r, 300));
        answer = localAnswer(text);
      } else {
        const cfgArgs = modelArgs();
        const convo = () => CHAT.map((m) => ({ role: m.role, content: m.content }));

        let res = await callModel({ ...cfgArgs, messages: convo() });
        health = 'ready';
        let actions = (res.calls || []).filter((c) => c.name !== 'buscar_datos');

        // 1) El modelo pidió datos → se los damos y que redacte
        const dataCall = (res.calls || []).find((c) => c.name === 'buscar_datos');
        if (dataCall) {
          const data = runQuery(dataCall.args || {});
          res = await callModel({
            ...cfgArgs,
            messages: [...convo(), {
              role: 'user',
              content: 'Datos consultados (JSON): ' + JSON.stringify(data)
                + '\nResponde al usuario en español, breve, usando esas cifras exactas.',
            }],
          });
          actions = actions.concat((res.calls || []).filter((c) => c.name !== 'buscar_datos'));
        }

        // 2) Varias acciones → una tarjeta por cada una (máx 3)
        if (actions.length) {
          if (res.text) CHAT.push({ role: 'assistant', content: res.text });
          actions.slice(0, 3).forEach((a) => {
            CHAT.push({
              role: 'assistant', content: 'Voy a ejecutar esta acción:',
              action: { action: a.name, params: a.args || {}, desc: describeAction(a.name, a.args || {}) },
              done: false,
            });
          });
          saveChat(); busy = false; render(); return;
        }

        answer = res.text || '(sin respuesta)';
      }
      const act = parseAction(answer);
      if (act) CHAT.push({ role: 'assistant', content: 'Voy a ejecutar esta acción:', action: { ...act, desc: describeAction(act.action, act.params) }, done: false });
      else CHAT.push({ role: 'assistant', content: answer });
      saveChat();
    } catch (e) {
      health = 'error';
      CHAT.push({ role: 'assistant',
        content: 'No pude usar la IA: ' + (e.message || 'conexión no disponible') + '\n\nToca «Revisar conexión» junto al campo de mensaje. También puedes usar el modo básico.' });
      saveChat();
    } finally {
      busy = false; render();
    }
  }

  render();
  const connectivity = () => {
    if (!root.isConnected) {
      window.removeEventListener('online', connectivity);
      window.removeEventListener('offline', connectivity);
      return;
    }
    if (navigator.onLine !== false && shouldCheckCredential()) void refreshCredential();
    else syncConnection();
  };
  window.addEventListener('online', connectivity);
  window.addEventListener('offline', connectivity);
  void refreshCredential();
  if(options.openConnect)queueMicrotask(()=>{if(root.isConnected){const opener=root.querySelector('.ai-connection button');if(opener)openConnection(opener);}});
  return { root, refresh() { syncConnection(); } };

}
