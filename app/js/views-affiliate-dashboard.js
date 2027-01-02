import { $, el, money, esc, toast } from './ui.js';
import { state, myAffCode, affiliateLink, referralsOf, commissionsOf, commissionSummary } from './store.js';
import { cloudSession } from './auth.js';
import { affiliateLibraryView } from './views-affiliate-library.js';
import { AFF_REF, affRequest, personalLink, projection } from './affiliate-program.js';

export function affiliatesView() {
  const root=el("<div id=\"aff-root\" class=\"az-root\">\n<style>\n.az-root{min-width:0;max-width:100%;display:grid;gap:14px;overflow-wrap:anywhere}.az-root *{min-width:0;box-sizing:border-box}.az-root .panel{margin:0;max-width:100%}.az-root [hidden]{display:none!important}.az-root .aff-hero{margin:0}.az-root .az-body{padding:14px 16px}.az-root .az-body p{margin:0 0 10px}.az-root .az-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.az-root .az-actions .btn{max-width:100%;white-space:normal;text-decoration:none;line-height:1.2}.az-root .az-link{width:100%;min-width:0;margin:8px 0;padding:10px;border:1px solid var(--line);border-radius:10px;background:var(--surface-2,#f5f7fa);color:var(--text,#172338);font-size:13px}.az-root .az-muted,.az-root .az-empty{color:var(--muted);font-size:13px;line-height:1.5}.az-root .az-empty{padding:14px 10px;text-align:center;margin:0}.az-root .az-list{display:grid;gap:8px}.az-root .az-row{display:grid;gap:5px;border:1px solid var(--line);border-radius:12px;padding:12px;background:var(--surface-2,#f7f9fc);overflow-wrap:anywhere}.az-root .az-row .badge{justify-self:start;max-width:100%;white-space:normal}.az-root .az-row-meta{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}.az-root .az-sim{background:linear-gradient(150deg,#fff3e5,#fff 55%);border:1px solid #fed2ac;color:#172338}.az-root .az-sim .panel-head{border-color:#f1dfcc}.az-root .az-labels{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;margin:0 0 12px}.az-root .az-labels label{font-size:12px;font-weight:750;color:#475569;display:grid;gap:5px}.az-root .az-labels input,.az-root .az-labels select{width:100%;min-width:0;min-height:42px;border:1px solid #d7dfe8;border-radius:10px;padding:8px;font:inherit;color:#172338;background:white}.az-root .az-metrics{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;margin:12px 0}.az-root .az-metric{padding:12px 10px;border-radius:12px;background:#fff;border:1px solid #e4e8ed}.az-root .az-metric span{display:block;font-size:11px;font-weight:800;color:#52647b}.az-root .az-metric strong{display:block;font-size:clamp(18px,5vw,25px);color:#172338;line-height:1.18;margin-top:4px;overflow-wrap:anywhere}.az-root .az-metric.highlight{background:#e8f8ef;border-color:#bce6ca}.az-root .az-metric.highlight strong{color:#087b58}.az-root .az-month-nav{display:flex;gap:6px;align-items:center;justify-content:space-between;margin:10px 0}.az-root .az-month-nav input{flex:1;width:0;accent-color:#f97316}.az-root .az-month-nav button{border:1px solid #dce3ea;background:white;color:#172338;border-radius:9px;width:34px;height:34px;font-weight:900}.az-root .az-month-nav button:disabled{opacity:.45}.az-root .az-bars{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:3px;height:90px;margin:12px 0}.az-root .az-bar{padding:0;border:0;background:transparent;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:2px;color:#475569;min-width:0;height:90px;cursor:pointer}.az-root .az-bar span{display:block;width:80%;background:#fdba74;border-radius:4px 4px 0 0;max-height:72px}.az-root .az-bar.selected span{background:#c64e08}.az-root .az-bar.selected small{color:#9a3412;font-weight:900}.az-root .az-bar small{font-size:10px}.az-root .az-panel-details summary{padding:14px 16px;cursor:pointer;font-weight:800;list-style-position:inside}.az-root .az-panel-details[open] summary{border-bottom:1px solid var(--line)}.az-root .az-panel-details h3{margin:15px 0 7px;font-size:14px}.az-root .panel-head{flex-wrap:wrap;gap:8px}.az-root .panel-head h2{white-space:normal}.az-root .az-flag{font-size:11px;font-weight:800;color:#9a3412;letter-spacing:.05em}.az-root .az-section-title{font-weight:800;color:var(--text,#172338)}@media(min-width:780px){.az-root .az-metrics{grid-template-columns:repeat(4,minmax(0,1fr))}.az-root .az-metric strong{font-size:23px}.az-root .az-list{grid-template-columns:repeat(2,minmax(0,1fr))}}\n</style>\n<div class=\"aff-hero\"><div><div class=\"aff-title\">Afiliados ZoCo</div><div class=\"aff-sub\">Comparte tu landing, suma negocios a tu cartera y proyecta tus ingresos.</div></div><div class=\"aff-badge\">Registro gratuito</div></div>\n<section class=\"panel\" aria-label=\"Mi enlace personal\"><div class=\"panel-head\"><h2>Mi enlace de ventas</h2><span class=\"badge info\">BETA</span></div><div class=\"az-body\"><p id=\"aff-profile-msg\" role=\"status\" class=\"az-muted\"></p><button id=\"aff-create\" class=\"btn\" hidden>Crear mi enlace gratis</button><div id=\"aff-personal-box\" hidden><input class=\"az-link\" id=\"aff-personal-link\" readonly aria-label=\"Mi enlace personal\"><div class=\"az-actions\"><button class=\"btn sm\" id=\"aff-copy\">Copiar</button><button class=\"btn sm\" id=\"aff-wa\" style=\"background:#128a48;color:white\">WhatsApp</button><button class=\"btn ghost sm\" id=\"aff-share\">Compartir</button><a id=\"aff-preview\" class=\"btn ghost sm\" target=\"_blank\" rel=\"noopener\">Ver mi landing ↗</a></div></div><div class=\"az-actions\" style=\"margin-top:12px\"><a class=\"btn ghost sm\" href=\"/mi-afiliacion\">Mi cuenta de afiliado</a><a class=\"btn ghost sm\" href=\"/afiliados\">Conoce el programa</a><button class=\"btn ghost sm\" id=\"aff-refresh\">Actualizar</button></div></div></section>\n<section class=\"panel az-sim\" aria-label=\"Simulador de ingresos\"><div class=\"panel-head\"><h2>¿Cuánto podrías ganar?</h2><span class=\"az-flag\">SIMULADOR</span></div><div class=\"az-body\"><p class=\"az-muted\">Proyecta una cartera de clientes activos que pagan cada mes.</p><div class=\"az-labels\"><label>Clientes nuevos / mes<input id=\"az-clients\" type=\"number\" min=\"0\" max=\"1000\" step=\"1\" value=\"5\" inputmode=\"numeric\"></label><label>Plan de tus clientes<select id=\"az-plan\"><option value=\"esencial\">Esencial · $150</option><option value=\"inteligente\" selected>Inteligente · $250</option></select></label></div><div class=\"az-month-nav\"><button id=\"az-prev\" type=\"button\" aria-label=\"Mes anterior\">‹</button><input id=\"az-month\" aria-label=\"Mes de la proyección\" type=\"range\" min=\"1\" max=\"12\" value=\"1\"><button id=\"az-next\" type=\"button\" aria-label=\"Mes siguiente\">›</button><b id=\"az-month-label\">Mes 1 de 12</b></div><div class=\"az-metrics\" aria-live=\"polite\"><div class=\"az-metric\"><span>Negocios activos</span><strong id=\"az-active\">—</strong></div><div class=\"az-metric highlight\"><span>Ingreso de ese mes</span><strong id=\"az-monthly\">—</strong></div><div class=\"az-metric\"><span>Acumulado hasta ese mes</span><strong id=\"az-accumulated\">—</strong></div><div class=\"az-metric highlight\"><span>Total del primer año</span><strong id=\"az-yearly\">—</strong></div></div><small id=\"az-rate\" class=\"az-muted\"></small><div id=\"az-bars\" class=\"az-bars\" aria-label=\"Seleccionar mes\"></div><p class=\"az-muted\">Estimación en MXN sin bajas ni meses impagados. Comisión propuesta: Esencial $50; Inteligente $50 hasta alcanzar 5 negocios activos, después $100. No son ganancias garantizadas; durante la beta no hay cobros ni comisiones.</p></div></section>\n<section class=\"panel\"><div class=\"panel-head\"><h2>Personas que invitaste</h2><span class=\"badge info\" id=\"aff-new-count\">—</span></div><div id=\"aff-new-list\" class=\"az-body az-list\"></div><div class=\"az-body az-muted\">Cada registro confirmado cuenta como una referencia, no como un cliente que ya pagó.</div></section>\n<section class=\"panel\"><div class=\"panel-head\"><h2>Comisiones por mensualidad</h2></div><div class=\"az-body\"><div class=\"az-metric highlight\"><span>Comisión del programa beta</span><strong>$0</strong></div><p class=\"az-empty\">La propuesta es que Mercado Pago reparta cada cobro entre ZoCo y el afiliado. Pendiente de habilitación; no hay pagos reales.</p><div class=\"az-actions\"><a class=\"btn ghost sm\" href=\"/pago-afiliado-demo\">Ver ejemplo de reparto directo ↗</a></div></div></section>\n<section aria-label=\"Material de ventas\"><div id=\"aff-pages-panel\"></div></section>\n<details class=\"panel az-panel-details\"><summary>Enlace de registro directo y registros guardados</summary><div class=\"az-body\"><p class=\"az-muted\">Este enlace de registro sigue disponible para conservar las invitaciones que ya compartiste. Para el programa de residuales usa tu landing personal de arriba.</p><input id=\"aff-direct-link\" readonly class=\"az-link\" aria-label=\"Enlace directo\"><div class=\"az-actions\"><button class=\"btn sm\" id=\"aff-direct-copy\">Copiar</button><button class=\"btn ghost sm\" id=\"aff-direct-share\">Compartir</button></div><h3 id=\"aff-direct-count\"></h3><p id=\"aff-direct-summary\" class=\"az-muted\"></p><div id=\"aff-rows\" class=\"az-list\"></div><h3>Historial de comisiones</h3><div id=\"aff-coms\" class=\"az-list\"></div></div></details>\n</div>");
  const q=id=>$('#'+id,root);
  let destroyed=false, request=0, currentLink='', accountKey='';
  const code=myAffCode(), direct=affiliateLink();
  const gallery=affiliateLibraryView({referralCode:code});
  q('aff-pages-panel').append(gallery.root);
  q('aff-direct-link').value=direct;
  const fmt=v=>Number(v||0).toLocaleString('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0});
  const fmtDate=v=>{const d=new Date(v);return Number.isFinite(d.getTime())?d.toLocaleDateString('es-MX'):'—';};
  const display=(id,t)=>{q(id).textContent=t;};
  const sess=()=>{
    if(window.__ZOCO_DEMO__)return null;
    const s=cloudSession(),e=String(state.user?.email||'').trim().toLowerCase();
    return s?.access_token&&s?.user?.id&&e&&e===String(s.user.email||'').trim().toLowerCase()?s:null;
  };
  const still=(ticket,s)=>!destroyed&&request===ticket&&sess()?.user?.id===s?.user?.id;
  function clearPersonal(){
    currentLink='';q('aff-personal-box').hidden=true;q('aff-personal-link').value='';
    q('aff-create').hidden=true;q('aff-new-list').innerHTML='';display('aff-new-count','—');
  }
  async function loadProfile(){
    const s=sess(),ticket=++request;
    clearPersonal();accountKey=s?.user?.id||'';
    if(!s){display('aff-profile-msg','Inicia sesión en ZoCo para tener tu propio enlace.');return;}
    display('aff-profile-msg','Consultando tu enlace personal…');
    try{
      const {data}=await affRequest('/rest/v1/zoco_affiliate_profiles?select=code,public_label,created_at',{session:s});
      if(!still(ticket,s))return;
      if(!data?.length){display('aff-profile-msg','Crea tu enlace gratis para recomendar ZoCo. No necesitas contratar un plan.');q('aff-create').hidden=false;display('aff-new-count','0');q('aff-new-list').innerHTML='<p class="az-empty">Aún no tienes registros con tu landing personal.</p>';return;}
      if(!AFF_REF.test(data[0].code||''))throw Error('Código no válido');
      currentLink=personalLink(data[0].code);q('aff-personal-link').value=currentLink;q('aff-preview').href=currentLink;q('aff-personal-box').hidden=false;
      display('aff-profile-msg','Tu enlace es único y se conserva al volver a entrar.');
      const result=await affRequest('/rest/v1/zoco_affiliate_referrals?select=created_at&order=created_at.desc&limit=15',{session:s,prefer:'count=exact'});
      if(!still(ticket,s))return;
      const list=Array.isArray(result.data)?result.data:[];
      display('aff-new-count',/^\d+$/.test(result.count||'')?result.count:String(list.length));
      q('aff-new-list').innerHTML=list.length?list.map(r=>'<article class="az-row"><b>Registro confirmado</b><span class="az-muted">'+esc(fmtDate(r.created_at))+'</span><span class="badge grey">Registrado</span></article>').join(''):'<p class="az-empty">Todavía nadie se ha registrado con tu landing. Comparte tu enlace.</p>';
    }catch(e){if(!still(ticket,s))return;display('aff-profile-msg','No pudimos consultar tu perfil. Abre Mi cuenta de afiliado o reintenta.');}
  }
  q('aff-create').onclick=async()=>{
    const s=sess();if(!s||q('aff-create').disabled)return;
    q('aff-create').disabled=true;display('aff-profile-msg','Creando tu enlace…');
    try{
      await affRequest('/rest/v1/zoco_affiliate_profiles',{method:'POST',session:s,body:{public_label:''},prefer:'return=minimal'});
      if(!destroyed&&sess()?.user?.id===s.user.id)await loadProfile();
    }catch(e){if(!destroyed&&sess()?.user?.id===s.user.id){if(e.status===409)await loadProfile();else display('aff-profile-msg','No se pudo crear tu enlace. Intenta nuevamente.');}}
    finally{q('aff-create').disabled=false;}
  };
  q('aff-refresh').onclick=()=>loadProfile();
  const copy=async input=>{if(!input.value)return;try{await navigator.clipboard.writeText(input.value);toast('Enlace copiado ✓');}catch{input.select();document.execCommand('copy');toast('Enlace copiado');}};
  const wa=u=>{if(u)window.open('https://wa.me/?text='+encodeURIComponent('Te invito a probar ZoCo POS: '+u),'_blank','noopener');};
  const share=async u=>{if(!u)return;if(navigator.share){try{await navigator.share({title:'ZoCo POS',text:'Prueba ZoCo para tu negocio',url:u});}catch{}}else wa(u);};
  q('aff-copy').onclick=()=>copy(q('aff-personal-link'));q('aff-share').onclick=()=>share(currentLink);q('aff-wa').onclick=()=>wa(currentLink);
  q('aff-direct-copy').onclick=()=>copy(q('aff-direct-link'));q('aff-direct-share').onclick=()=>share(direct);
  const clients=q('az-clients'),month=q('az-month'),plan=q('az-plan');
  const simulate=()=>{
    const result=projection({newClients:clients.value,month:12,pro:plan.value==='inteligente'});
    const r=result[Math.max(0,Math.min(11,Number(month.value)-1))]||result[0],year=result[11];
    display('az-month-label','Mes '+r.month+' de 12');display('az-active',String(r.active));display('az-monthly',fmt(r.income));display('az-yearly',fmt(year.total));display('az-accumulated',fmt(r.total));display('az-rate',fmt(r.rate)+' por pago elegible · '+(r.active>=5?'Impulso':'Inicial'));
    q('az-prev').disabled=r.month===1;q('az-next').disabled=r.month===12;
    q('az-bars').innerHTML=result.map(x=>'<button type="button" class="az-bar '+(x.month===r.month?'selected':'')+'" data-month="'+x.month+'" aria-pressed="'+(x.month===r.month)+'" aria-label="Mes '+x.month+': '+fmt(x.income)+'"><span style="height:'+Math.max(3,year.income?x.income/year.income*100:3)+'%"></span><small>'+x.month+'</small></button>').join('');
  };
  for(const field of [clients,month,plan])field.addEventListener('input',simulate);
  plan.addEventListener('change',simulate);
  q('az-prev').onclick=()=>{month.value=String(Math.max(1,Number(month.value)-1));simulate();};
  q('az-next').onclick=()=>{month.value=String(Math.min(12,Number(month.value)+1));simulate();};
  q('az-bars').onclick=e=>{const b=e.target.closest('[data-month]');if(b){month.value=b.dataset.month;simulate();}};
  simulate();
  function paintHistory(){
    const list=referralsOf(code),coms=commissionsOf(code),r=commissionSummary(code);
    const money2=v=>Number(v||0).toLocaleString('es-MX',{style:'currency',currency:'MXN'});
    display('aff-direct-count',list.length+' registros');display('aff-direct-summary','Por pagar '+money2(r.pending)+' · Aprobadas '+money2(r.approved)+' · Pagadas '+money2(r.paid)+' · Devueltas '+money2(r.refunded));
    q('aff-rows').innerHTML=list.length?list.map(x=>{
      const total=coms.filter(c=>(c.companyId===x.companyId||(x.email&&c.companyId===x.email))&&c.status!=='refunded').reduce((a,c)=>a+(Number(c.amount)||0),0);
      return '<article class="az-row"><b>'+esc(x.name||'—')+'</b><span class="az-muted">'+esc(x.email||'—')+'</span><div class="az-row-meta"><span>'+esc(fmtDate(x.date))+'</span><span class="badge '+(x.status==='activo'?'ok':'grey')+'">'+esc(x.status||'registrado')+'</span></div><small>Comisiones: '+money2(total)+'</small></article>';
    }).join(''):'<p class="az-empty">Todavía no hay registros por enlace directo.</p>';
    q('aff-coms').innerHTML=coms.length?coms.slice(0,15).map(c=>'<article class="az-row"><div class="az-row-meta"><b>'+esc(c.period||'—')+'</b><b>'+money2(c.amount)+'</b></div><span class="az-muted">'+esc(c.companyId||'—')+' · '+esc(c.planName||'')+'</span><span class="badge '+(c.status==='paid'?'ok':c.status==='refunded'?'warn':c.status==='approved'?'info':'grey')+'">'+esc(c.status||'—')+'</span></article>').join(''):'<p class="az-empty">Sin comisiones registradas todavía.</p>';
  }
  const refresh=()=>{paintHistory();if((sess()?.user?.id||'')!==accountKey)void loadProfile();};
  paintHistory();void loadProfile();
  return{root,refresh,destroy:()=>{destroyed=true;++request;gallery.destroy?.();}};
}
