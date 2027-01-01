import { $, el, esc, money, modal, toast } from './ui.js';
import { REGIMES, demoRegimes } from './fiscal-2027.js';
import { renderOtherFiscal } from './fiscal-ui.js';
import { currentMonth, monthBounds, operationalTotals, compareIsr2027, compareIva2027, readCfdi, exportCsv, moneyRound, n } from './accounting-core.js';

const RMF='https://wwwnp.sat.gob.mx/minisitio/NormatividadRMFyRGCE/documentos2027/rmf/rmf/RMF_2027-DOF-29122026.pdf#page=443';
const LIF='https://dof.gob.mx/nota_detalle_popup.php?codigo=5803757';
const LISR='https://dof.gob.mx/nota_detalle_popup.php?codigo=5803758';
export const demoClients=[
 {company_id:'demo1',name:'Aguas frescas La Esquina',owner:true,giro:'Puesto de bebidas',icon:'🥤',factor:1},
 {company_id:'demo2',name:'Zapatería del Centro',owner:false,giro:'Calzado',icon:'👟',factor:4},
 {company_id:'demo3',name:'Cafetería Luna',owner:false,giro:'Cafetería',icon:'☕',factor:2},
 {company_id:'demo4',name:'Boutique Aurora',owner:false,giro:'Ropa y accesorios',icon:'👗',factor:3},
 {company_id:'demo5',name:'Ferretería El Tornillo',owner:false,giro:'Ferretería',icon:'🛠',factor:5}
];
export function fakeSnapshot(id,month){
 const c=demoClients.find(x=>x.company_id===id);if(!c)throw Error('Negocio de demostración inválido');
 const dt=d=>month+'-'+String(d).padStart(2,'0')+'T18:00:00.000Z',factor=c.factor;
 const amounts=[1250,960,1450,2300,875,1900,640,2750,985,1600,450,3100];
 const methods=['cash','debit','transfer','cash','credit','cash','debit','transfer','cash','credit_sale','cash','debit'];
 const sales=amounts.map((a,i)=>({id:id+'-s'+i,code:'D-'+String(i+1).padStart(4,'0'),date:dt(2+i*2),branch:i%4===0?'Sucursal 2':'Principal',total:a*factor,status:i===10?'cancelled':'done',method:methods[i]}));
 return {company_id:id,name:c.name,rfc:'XAXX010101000',updated_at:dt(25),sales,
 returns:[{date:dt(12),total:250*factor,method:'cash',saleId:sales[1].id,branchId:'Principal'}],
 expenses:[{name:'Renta del local',date:dt(2),paidAt:dt(2),amount:2500*factor,paid:true},{name:'Servicios',date:dt(9),paidAt:dt(9),amount:600*factor,paid:true},{name:'Materiales y empaques',date:dt(15),paidAt:dt(15),amount:380*factor,paid:true},{name:'Mantenimiento pendiente',date:dt(22),amount:900*factor,paid:false}],
 purchases:[{folio:'P-001',date:dt(4),supplier:'Proveedor de muestra',status:'received',total:4200*factor,payments:[{date:dt(4),amount:4200*factor}]},{folio:'P-002',date:dt(18),supplier:'Distribuidor de ejemplo',status:'received',total:2100*factor,payments:[{date:dt(19),amount:1000*factor}]}],
 cash:[{date:dt(2),amount:1000*factor,origin:'register',type:'in',note:'Fondo de caja',branchId:'Principal'}],truncated:false};
}
const fmtDate=x=>{const d=new Date(x);return Number.isFinite(+d)?d.toLocaleDateString('es-MX'):'—'};
const methodLabel={cash:'Efectivo',debit:'Débito',credit:'Crédito',transfer:'Transferencia',credit_sale:'A crédito',split:'Dividido',other:'Otro'};
function safeNumber(inp){const raw=inp.value.trim().replace(',','.');if(!/^\d+(?:\.\d{1,2})?$/.test(raw))throw Error('Completa los importes (usa 0 cuando no aplique).');const value=Number(raw);if(!Number.isFinite(value)||value<0)throw Error('Importe inválido');return value}
const field=(id,label,placeholder='0.00')=>`<label class="zc-field"><span>${label}</span><input id="${id}" inputmode="decimal" placeholder="${placeholder}" autocomplete="off"></label>`;
const metric=(label,value,detail='')=>`<div class="zc-metric"><span>${esc(label)}</span><strong>${esc(value)}</strong>${detail?`<small>${esc(detail)}</small>`:''}</div>`;
function cardRow(label,value,sub=''){return `<div class="zc-row"><span><b>${esc(label)}</b>${sub?`<small>${esc(sub)}</small>`:''}</span><strong>${esc(value)}</strong></div>`;}
function download(rows,name){const blob=new Blob([exportCsv(rows)],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);}

export function createAccountingWorkspace({getSession,getActor,config,preferredCompany=()=>'',demo=()=>false,allowOwnerActions=true,refreshSession=async()=>{}}){
 function sessionKey(){return getActor()||'';}
 async function rpc(name,body,signal){
  const actor=sessionKey();if(!actor)throw Error('Inicia sesión con una cuenta ZoCo confirmada.');
  await refreshSession(false);
  const cfg=config();
  const call=async()=>{
   const s=getSession();if(signal?.aborted||actor!==sessionKey()||!s?.access_token||!cfg.url||!cfg.key)throw Error('Sesión no disponible. Vuelve a entrar.');
   const r=await fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/rpc/zoco_accounting_'+name,{method:'POST',signal,cache:'no-store',headers:{apikey:cfg.key,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},body:JSON.stringify(body||{})});
   if(actor!==sessionKey())throw Error('La sesión cambió.');
   return r;
  };
  let response=await call();
  if(response.status===401&&!signal?.aborted){await refreshSession(true);response=await call();}
  if(!response.ok){
   if(response.status===401)throw Error('Tu sesión de ZoCo venció. Cierra sesión y vuelve a entrar.');
   if(response.status===403)throw Error('Tu cuenta no tiene acceso contable o necesita confirmar su correo. Revisa tu acceso.');
   throw Error('No se pudo consultar el servicio contable. Reintenta.');
  }
  return response.json();
 }
 const root=el('<div class="zc-root"></div>');
 let clients=[],selected='',month=demo()&&!currentMonth().startsWith('2027-')?'2027-01':currentMonth(),snap=null,grants=[],tab='resumen',filter='',showAll=false,loading=true,error='',actionMsg='',destroyed=false,epoch=0,abort=new AbortController(),files=new Map(),fileMsg='',localRfc='',grantBusy=false;
 let authActor=sessionKey(),lastAccessCheck=0,refreshTimer;
 const memo={isr:{},iva:{},recon:{},isrResult:null,ivaResult:null,reconResult:null};
 const regimeByClient=new Map();
 const regimeKey=()=>authActor+'|'+selected;
 const fiscalRegime=()=>regimeByClient.get(regimeKey())||(demo()?demoRegimes[selected]||'':'');
 function selectRegime(id){
  if(!selected||!REGIMES.some(r=>r.id===id))return;
  regimeByClient.set(regimeKey(),id);
  memo.isr={};memo.iva={};memo.isrResult=null;memo.ivaResult=null;
  render();
 }
 function resetLocal(){files.clear();fileMsg='';localRfc='';memo.isr={};memo.iva={};memo.recon={};memo.isrResult=null;memo.ivaResult=null;memo.reconResult=null;}
 const selectedClient=()=>clients.find(c=>c.company_id===selected);
 function renderClientList(){
  const listEl=$('#zc-client-list',root);if(!listEl)return;
  const query=filter.trim().toLowerCase();
  const matches=clients.filter(c=>!query||[c.name,c.giro,c.owner?'propio':'autorizado'].filter(Boolean).join(' ').toLowerCase().includes(query));
  const activeIndex=matches.findIndex(c=>c.company_id===selected);
  const rows=(showAll||query)?matches:activeIndex>=4?[...matches.slice(0,3),matches[activeIndex]]:matches.slice(0,4);
  listEl.innerHTML=rows.map(c=>{
    const active=c.company_id===selected,initials=String(c.name||'N').trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
    return '<button type="button" class="zc-client-card" data-zc-client="'+esc(c.company_id)+'" aria-pressed="'+active+'" '+(loading?'disabled':'')+'><span class="zc-client-avatar" aria-hidden="true">'+esc(c.icon||initials)+'</span><span class="zc-client-meta"><strong>'+esc(c.name)+'</strong><small>'+esc(c.giro?c.giro+' · ':'')+(c.owner?'Propio':'Autorizado')+'</small></span><span class="zc-client-indicator">'+(active?'✓':'›')+'</span></button>';
  }).join('')+(!rows.length&&query?'<p class="zc-muted">No se encontró ese negocio.</p>':'')+(!query&&matches.length>4?'<button id="zc-client-expand" class="zc-light zc-client-expand" type="button">'+(showAll?'Mostrar menos':'Ver todos los '+matches.length+' negocios')+'</button>':'');
  listEl.querySelectorAll('[data-zc-client]').forEach(b=>b.onclick=()=>{if(loading||b.dataset.zcClient===selected)return;selected=b.dataset.zcClient;tab='resumen';clearSnapshot();void loadSelected();});
  $('#zc-client-expand',listEl)?.addEventListener('click',()=>{showAll=!showAll;renderClientList();});
 }
 function clearSnapshot(){snap=null;grants=[];resetLocal();}
 function authorizedSession(){return demo()||!!sessionKey()&&sessionKey()===authActor;}
 function render(){
  if(destroyed)return;
  const chosen=selectedClient(),own=chosen?.owner===true,ownerActions=allowOwnerActions&&own,readText=demo()?'Datos ficticios · sin cambios reales':'Solo datos contables · lectura';
  root.innerHTML=`<header class="zc-hero"><div class="zc-eyebrow"><img src="/assets/landing-3/zoco-z.svg" alt="" width="29" height="29"> ZoCo Contador</div><h1>Tu despacho, en un solo lugar.</h1><p>Organiza ventas, gastos y obligaciones de cada negocio autorizado.</p><div class="zc-badges"><span>${esc(readText)}</span><span>Fiscal 2027</span></div></header>
    ${error?`<div class="zc-alert" role="alert">${esc(error)} <button id="zc-retry">Reintentar</button> ${!demo()?'<a class="zc-demo-link" href="/contador?demo=1">Explorar demo sin cuenta ↗</a>':''}</div>`:''}
    <section class="zc-panel"><div class="zc-heading"><h2>Mis negocios y clientes</h2><button id="zc-refresh" class="zc-light" ${loading?'disabled':''}>↻ Actualizar</button></div>
      <p class="zc-muted">${demo()?'Elige un negocio de muestra para explorar sus datos. Ninguno es real.':'Toca un negocio para consultar sus reportes. No cambia tu negocio ni tu sesión.'}</p>
      <div class="zc-search"><input type="search" id="zc-search" placeholder="Buscar negocio" value="${esc(filter)}" aria-label="Buscar negocio" ${loading||!clients.length?'disabled':''}><span>${clients.length} negocios</span></div>
      <div id="zc-client-list" class="zc-client-list" aria-label="Negocios disponibles"></div>
      ${!clients.length&&!loading&&!error?'<div class="zc-empty"><strong>Aún no hay negocios autorizados</strong><p>Comparte tu correo confirmado con el propietario. Debe autorizarlo desde ZoCo Contador → Accesos.</p><a class="zc-demo-link" href="/contador?demo=1">Explorar demo con negocios ficticios ↗</a></div>':''}
      ${!demo()&&clients.length?'<a class="zc-demo-link" href="/contador?demo=1" target="_blank" rel="noopener">Probar el panel con datos de muestra ↗</a>':''}
    </section>
    ${loading?'<div class="zc-panel zc-muted" role="status">Consultando…</div>':''}
    ${chosen&&!loading?`<section class="zc-panel"><div class="zc-heading"><h2>${esc(chosen.name)}</h2><input id="zc-month" type="month" value="${esc(month)}" aria-label="Mes de consulta"></div><p class="zc-muted">${snap?.updated_at?(demo()?'Corte de ejemplo: ':'Último estado sincronizado: ')+esc(new Date(snap.updated_at).toLocaleString('es-MX')):'Los datos aparecen cuando el negocio sincroniza ZoCo.'}</p>${snap?.truncated?'<p class="zc-alert">El volumen supera el límite de consulta. No uses estos totales para declarar ni exportar un cierre completo.</p>':''}</section>
      <nav class="zc-tabs" aria-label="Áreas del contador">${[['resumen','Resumen'],['movimientos','Movimientos'],['cfdi','CFDI XML'],['resico','Fiscal 2027'],['calendario','Calendario'],...(ownerActions?[['accesos','Accesos']]:[])].map(([k,label])=>`<button data-zc-tab="${k}" aria-pressed="${tab===k}">${label}</button>`).join('')}</nav><div id="zc-content"></div>`:''}`;
   $('#zc-retry',root)?.addEventListener('click',()=>loadClients());
   $('#zc-refresh',root).onclick=()=>loadClients();
   renderClientList();$('#zc-search',root).oninput=e=>{filter=e.target.value;renderClientList();};
   $('#zc-month',root)?.addEventListener('change',e=>{if(!e.target.value)return;month=e.target.value;clearSnapshot();void loadSelected()});
   root.querySelectorAll('[data-zc-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.zcTab;render();});
   if(chosen&&!loading)renderContent();
 }
 function renderContent(){
  const target=$('#zc-content',root),chosen=selectedClient();if(!target||!chosen)return;
  if(tab==='accesos'&&allowOwnerActions&&chosen.owner){renderGrants(target);return;}
  if(!snap){target.innerHTML='<section class="zc-panel"><p class="zc-muted">No hay información disponible del periodo.</p></section>';return;}
  const bounds=monthBounds(month),t=operationalTotals(snap,bounds);
  if(tab==='resumen'){
   target.innerHTML=`<div class="zc-grid">${metric('Ventas registradas',money(t.sales),t.count+' operaciones sin canceladas')}${metric('Efectivo',money(t.cash),'Cobros registrados')}${metric('Tarjetas y transferencias',money(t.electronic),'Antes de comisiones')}${metric('Ventas a crédito',money(t.creditPending),'Registradas como crédito')}${metric('Gastos pagados',money(t.expenses),'En el periodo')}${metric('Pagos a proveedores',money(t.purchases),'En el periodo')}</div><section class="zc-panel"><h2>Conciliación del mes</h2><p class="zc-muted">Compara las ventas registradas contra CFDI y depósitos que identifiques como ventas. Los movimientos de caja no son necesariamente ingresos fiscales.</p>
      ${cardRow('Ventas brutas del POS',money(t.sales))}${cardRow('Devoluciones del periodo',money(t.returned))}${cardRow('Cancelaciones en registros',money(t.cancelled))}${cardRow('Cobros electrónicos del POS',money(t.electronic))}
      <div class="zc-fields">${field('zc-bank','Depósitos de ventas identificados')}${field('zc-fees','Comisiones descontadas')}</div><button class="zc-primary" id="zc-reconcile">Comparar depósitos</button><div id="zc-recon-result" class="zc-result" ${memo.reconResult==null?'hidden':''}>${memo.reconResult!=null?'Diferencia por revisar: '+money(memo.reconResult):''}</div><p class="zc-muted">No sustituye la conciliación por fecha, referencia y CFDI. Pueden existir depósitos fuera del periodo, reembolsos y otros ajustes.</p></section>
      <section class="zc-panel"><h2>Cierre para el contador</h2><p>Descarga los movimientos del mes en CSV compatible con Excel, con sus cobros, devoluciones, gastos, compras y movimientos de caja.</p><button id="zc-export" class="zc-primary" ${snap.truncated?'disabled':''}>⬇ Descargar cierre mensual</button><p class="zc-muted">Reporte operativo, no declaración ni CFDI.</p></section>`;
   for(const k of ['bank','fees']){const v=$('#zc-'+k,target);v.value=memo.recon[k]||'';v.oninput=()=>{memo.recon[k]=v.value;memo.reconResult=null;$('#zc-recon-result',target).hidden=true;};}
   $('#zc-reconcile',target).onclick=()=>{try{memo.reconResult=moneyRound(safeNumber($('#zc-bank',target))+safeNumber($('#zc-fees',target))-t.electronic);const out=$('#zc-recon-result',target);out.hidden=false;out.textContent='Diferencia por revisar: '+money(memo.reconResult);}catch(e){toast(e.message);}};
   $('#zc-export',target).onclick=()=>exportMonthly();
  }else if(tab==='movimientos'){
   const sales=(snap.sales||[]).slice(0,100);
   target.innerHTML=`<section class="zc-panel"><h2>Ventas del mes</h2><div class="zc-list">${sales.map(s=>cardRow('#'+(s.code||'—')+' · '+(methodLabel[s.method]||s.method||'Otro'),money(s.total),fmtDate(s.date)+' · '+(s.branch||'Sucursal')+' · '+(s.status==='cancelled'?'Cancelada':s.status==='returned'?'Devuelta':'Registrada'))).join('')||'<p class="zc-muted">Sin ventas en el mes.</p>'}</div>${(snap.sales||[]).length>100?'<p class="zc-muted">Mostrando 100; descarga el cierre para consultar los demás.</p>':''}</section><section class="zc-panel"><h2>Gastos</h2>${(snap.expenses||[]).slice(0,100).map(s=>cardRow(s.name||'Gasto',money(s.amount),fmtDate(s.paidAt||s.date)+(s.paid?' · Pagado':' · Pendiente'))).join('')||'<p class="zc-muted">Sin gastos registrados.</p>'}</section><section class="zc-panel"><h2>Compras y proveedores</h2>${(snap.purchases||[]).slice(0,100).map(s=>cardRow((s.folio||'Compra')+' · '+(s.supplier||'Proveedor'),money(s.total),fmtDate(s.date)+' · '+(s.status||'Registrada'))).join('')||'<p class="zc-muted">Sin compras registradas.</p>'}</section><button id="zc-export" class="zc-primary" ${snap.truncated?'disabled':''}>⬇ Exportar movimientos</button>`;
   $('#zc-export',target).onclick=()=>exportMonthly();
  }else if(tab==='cfdi'){renderCfdi(target,t);}
  else if(tab==='resico'){renderFiscal(target);}
  else if(tab==='calendario'){renderCalendar(target);}
 }
 function renderGrants(target){
  const chosen=selectedClient();
  target.innerHTML=`<section class="zc-panel"><h2>Autorizar contador</h2><p>Otorga acceso de lectura a los movimientos contables de <b>${esc(chosen.name)}</b>. No podrá vender, modificar inventario, cambiar datos ni ver tus contraseñas mediante esta autorización.</p><p class="zc-muted">El contador puede <a href="/contador" target="_blank" rel="noopener">crear su cuenta gratuita en Soy contador</a> y confirmar su correo, sin tener un negocio. Puedes revocar acceso cuando quieras; los archivos que ya descargó no pueden retirarse.</p><label class="zc-field"><span>Correo registrado del contador</span><input id="zc-email" type="email" placeholder="contador@ejemplo.com" maxlength="254" autocomplete="off"></label><button id="zc-authorize" class="zc-primary" ${demo()||grantBusy?'disabled':''}>Autorizar acceso de lectura</button>${demo()?'<p class="zc-muted">Demo: las autorizaciones reales están desactivadas.</p>':''}<p id="zc-action" role="status" class="zc-muted">${esc(actionMsg)}</p></section><section class="zc-panel"><h2>Contadores autorizados</h2>${grants.length?grants.map(g=>`<div class="zc-row"><span><b>${esc(g.email)}</b><small>${g.revoked_at?'Revocado':'Activo'} · ${fmtDate(g.granted_at)}</small></span>${g.revoked_at?'':`<button class="zc-danger" data-revoke="${esc(g.id)}">Revocar</button>`}</div>`).join(''):'<p class="zc-muted">Sin accesos otorgados.</p>'}</section>`;
  $('#zc-authorize',target).onclick=()=>{
   const email=$('#zc-email',target).value.trim().toLowerCase();if(!/^\S+@\S+\.\S+$/.test(email)){toast('Escribe el correo del contador');return;}
   const company=selected,m=modal({title:'Confirmar autorización',body:`<p><b>${esc(email)}</b> podrá consultar y descargar los datos contables de <b>${esc(chosen.name)}</b>, incluidos movimientos de otros meses. ¿Autorizar?</p>`,foot:'<button class="btn ghost sm" data-close>Cancelar</button><button class="btn sm" id="zc-yes">Autorizar</button>'});
   $('#zc-yes',m.root).onclick=async()=>{if(destroyed||selected!==company||grantBusy||demo())return;grantBusy=true;$('#zc-yes',m.root).disabled=true;try{const res=await rpc('authorize',{p_company:company,p_email:email});if(!res.ok){toast(res.error||'No autorizado');return;}actionMsg='Acceso autorizado.';m.close();await loadGrants(company);}catch(e){toast(e.message);}finally{grantBusy=false;if(m.root.isConnected)$('#zc-yes',m.root).disabled=false;else if(!destroyed&&selected===company)render();}};
  };
  target.querySelectorAll('[data-revoke]').forEach(b=>b.onclick=()=>{const id=b.dataset.revoke,g=grants.find(x=>x.id===id),company=selected,m=modal({title:'Revocar acceso',body:`<p>${esc(g?.email||'El contador')} dejará de tener acceso contable a este negocio. No se eliminarán tus registros.</p>`,foot:'<button class="btn ghost sm" data-close>Cancelar</button><button class="btn danger sm" id="zc-revoke-ok">Revocar acceso</button>'});$('#zc-revoke-ok',m.root).onclick=async()=>{if(destroyed||selected!==company||grantBusy||demo())return;grantBusy=true;try{const res=await rpc('revoke',{p_company:company,p_id:id});if(!res.ok){toast('El acceso ya no está activo');return;}m.close();actionMsg='Acceso revocado.';await loadGrants(company);}catch(e){toast(e.message);}finally{grantBusy=false;if(!destroyed&&selected===company)render();}};});
 }
 async function loadGrants(company){if(destroyed||company!==selected)return;try{const g=demo()?[]:await rpc('grants',{p_company:company});if(!destroyed&&company===selected){grants=g;render();}}catch(e){if(!destroyed&&company===selected){actionMsg=e.message;render();}}}
 function renderCfdi(target,t){
  const docs=[...files.values()],issued=docs.filter(d=>d.direction==='Emitido'&&d.type==='I'&&d.currency==='MXN'),received=docs.filter(d=>d.direction==='Recibido'&&d.type==='I'&&d.currency==='MXN');
  const gross=issued.reduce((a,d)=>a+d.total,0);
  target.innerHTML=`<section class="zc-panel"><h2>Revisar XML de CFDI</h2><p>Importa XML descargados del SAT o de tu proveedor. Se leen en este dispositivo, se validan formato, RFC y UUID, y se descartan duplicados. No consultamos la vigencia ni enviamos tus archivos al SAT.</p>
      <label class="zc-field"><span>RFC del negocio</span><input id="zc-rfc" maxlength="13" value="${esc(localRfc||snap.rfc||'')}" placeholder="RFC del contribuyente" ${snap.rfc?'readonly':''}></label><label class="zc-upload">＋ Seleccionar CFDI XML<input id="zc-files" type="file" accept=".xml,application/xml,text/xml" multiple></label>${demo()?'<button id="zc-cfdi-demo" class="zc-light">Cargar 2 comprobantes ficticios</button>':''}<p class="zc-muted" id="zc-file-msg" role="status">${esc(fileMsg||'Se borran al cambiar de negocio o periodo; descarga tu revisión antes de salir.')}</p>${docs.length?'<button class="zc-light" id="zc-clear-files">Limpiar revisión XML</button>':''}</section>
      <div class="zc-grid">${metric('CFDI leídos',String(docs.length),'Emitidos y recibidos')}${metric('Ingreso emitido MXN',money(gross),'Sin confirmar cobro')}${metric('Gasto recibido MXN',money(received.reduce((a,d)=>a+d.total,0)),'Sin confirmar pago')}${metric('Diferencia POS / XML',money(t.sales-gross),'Importes brutos a revisar')}</div>
      <section class="zc-panel"><h2>Comprobantes del periodo</h2>${docs.map(d=>cardRow(d.direction+' · '+d.type+' · '+d.currency,money(d.total),d.uuid+' · '+(d.method||'Sin método')+' · '+d.date.slice(0,10))).join('')||'<p class="zc-muted">Aún no importas XML.</p>'}<p class="zc-muted">Los CFDI PPD, pagos, notas de crédito, cancelaciones, monedas distintas y retenciones requieren revisión. Los totales nunca se usan automáticamente como base tributaria.</p><button class="zc-primary" id="zc-export-xml" ${docs.length?'':'disabled'}>⬇ Descargar revisión XML</button></section>`;
  const input=$('#zc-rfc',target);input.oninput=()=>{localRfc=input.value.toUpperCase().trim();if(files.size){files.clear();fileMsg='RFC cambiado; carga los XML de nuevo.';render();}};
  $('#zc-files',target).onchange=async e=>{const company=selected,period=month,dest=new Map(files),rfc=input.value.trim().toUpperCase();let added=0,rejected=0,duplicates=0;const errors=[];for(const f of Array.from(e.target.files||[]).slice(0,100)){if(destroyed||company!==selected||period!==month)return;try{if(f.size>3*1024*1024)throw Error('Archivo supera 3 MB');const data=readCfdi(await f.text(),rfc,period);if(dest.has(data.uuid)){duplicates++;continue;}dest.set(data.uuid,data);added++;}catch(err){rejected++;if(errors.length<3)errors.push(err.message)}}if(destroyed||company!==selected||period!==month)return;files=dest;localRfc=rfc;fileMsg=`${added} agregados · ${duplicates} duplicados · ${rejected} rechazados. ${errors.join(' · ')}`;render();};
  $('#zc-cfdi-demo',target)?.addEventListener('click',()=>{
   if(!demo())return;
   const rfc=snap.rfc,other='XEXX010101000',factor=demoClients.find(c=>c.company_id===selected)?.factor||1;
   const make=(out,i,subtotal)=>'<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" xmlns:tfd="http://www.sat.gob.mx/TimbreFiscalDigital" Fecha="'+month+'-10T12:00:00" TipoDeComprobante="I" Moneda="MXN" MetodoPago="PUE" SubTotal="'+subtotal+'" Total="'+(subtotal*1.16).toFixed(2)+'"><cfdi:Emisor Rfc="'+(out?rfc:other)+'"/><cfdi:Receptor Rfc="'+(out?other:rfc)+'"/><cfdi:Impuestos><cfdi:Traslados><cfdi:Traslado Impuesto="002" Importe="'+(subtotal*.16).toFixed(2)+'"/></cfdi:Traslados></cfdi:Impuestos><cfdi:Complemento><tfd:TimbreFiscalDigital UUID="00000000-0000-4000-8000-00000000000'+i+'"/></cfdi:Complemento></cfdi:Comprobante>';
   for(const [out,i,base] of [[true,1,16000],[false,2,4200]]){const d=readCfdi(make(out,i,base*factor),rfc,month);files.set(d.uuid,d);}
   fileMsg='2 comprobantes ficticios cargados. No son facturas timbradas ni documentos fiscales reales.';render();
  });
  $('#zc-clear-files',target)?.addEventListener('click',()=>{files.clear();fileMsg='Revisión limpia.';render();});
  $('#zc-export-xml',target).onclick=async()=>{const company=selected,period=month;if(!await confirmRead()||company!==selected||period!==month)return;download([['UUID','Fecha de emisión','Dirección','Tipo','Moneda','Método','Subtotal','IVA trasladado','IVA retenido','ISR retenido','Total'],...docs.map(d=>[d.uuid,d.date,d.direction,d.type,d.currency,d.method,d.subtotal,d.iva,d.ivaRet,d.isrRet,d.total])],'zoco-cfdi-'+month);};
 }
 function renderFiscal(target){
   const regime=fiscalRegime();
   target.innerHTML='<section class="zc-panel"><h2>Fiscal 2027 · '+esc(selectedClient()?.name||'')+'</h2><p>Elige el régimen que consta en la situación fiscal del contribuyente. La selección es solo para simular; no modifica el régimen ni los datos del SAT.</p><div class="zc-regimes">'+REGIMES.map(r=>'<button type="button" class="zc-regime" data-zc-regime="'+esc(r.id)+'" aria-pressed="'+(r.id===regime)+'"><span class="zc-regime-icon" aria-hidden="true">'+esc(r.icon)+'</span><span><b>'+esc(r.label)+'</b><small>'+esc(r.type)+' · '+esc(r.detail)+'</small></span><span aria-hidden="true">'+(r.id===regime?'✓':'›')+'</span></button>').join('')+'</div><p class="zc-muted">'+(demo()?'Régimen asignado solo como ejemplo; puedes cambiarlo libremente.':'La selección se mantiene por cliente durante esta sesión del panel. Si el mismo RFC tiene varios negocios, usa bases del contribuyente completo.')+'</p></section><div id="zc-regime-content" class="zc-fiscal-body"></div>';
   target.querySelectorAll('[data-zc-regime]').forEach(b=>b.onclick=()=>selectRegime(b.dataset.zcRegime));
   const area=$('#zc-regime-content',target);
   if(!regime){area.innerHTML='<section class="zc-panel"><p>Selecciona un régimen para mostrar sus herramientas y cálculos. No aplicaremos RESICO automáticamente.</p></section>';return;}
   if(!month.startsWith('2027-')){area.innerHTML='<section class="zc-panel"><p>Elige un periodo de 2027 para usar los cálculos de este ejercicio. No se aplican a otros años.</p></section>';return;}
   if(regime==='resico_pf')renderResicoPF(area);
   else renderOtherFiscal(area,{regime,month,demo:demo(),factor:demoClients.find(c=>c.company_id===selected)?.factor||1});
 }
 function renderResicoPF(target){
   if(!month.startsWith('2027-')){target.innerHTML='<section class="zc-panel"><h2>RESICO 2027</h2><p>Selecciona un mes de 2027 para usar las reglas verificadas del ejercicio. No se aplican a otros años.</p></section>';return;}
   const quarter=Math.floor((Number(month.slice(5))-1)/3),names=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'].slice(quarter*3,quarter*3+3);
   target.innerHTML=`${demo()?'<section class="zc-panel"><span class="zc-pill">Simulación fiscal ficticia</span><p>Prueba la comparación con importes de muestra, independientes del POS. También puedes cambiarlos.</p><button id="zc-fiscal-demo" class="zc-light">Cargar y calcular ejemplo</button></section>':''}<section class="zc-panel"><h2>ISR mensual o trimestral</h2><span class="zc-pill">Persona física RESICO · 2027</span><p>Ingresa las bases de ISR efectivamente cobradas, comprobadas y sin IVA, y las retenciones de cada mes del trimestre. Es una comparación orientativa de pagos: no confirma que el contribuyente cumpla los requisitos.</p>
     ${names.map((name,i)=>`<div class="zc-sub"><h3>${name}</h3><div class="zc-fields">${field('zc-isr-'+i,'Ingresos sujetos a ISR, sin IVA')}${field('zc-isr-r'+i,'ISR retenido')}</div></div>`).join('')}
     <button class="zc-primary" id="zc-isr-calc">Comparar ISR</button><div id="zc-isr-result" class="zc-result" ${memo.isrResult?'':'hidden'}></div><p class="zc-muted">Tasas verificadas de 1% a 2.5% sobre la base total. Revisa otras actividades, límite anual, retenciones, saldos y elegibilidad con tu contador. Personas morales usan un cálculo diferente.</p></section>
     <section class="zc-panel"><h2>IVA normal o pago al 7%</h2><span class="zc-pill">Opción 2027 · RESICO</span><p>El IVA al cliente conserva su tasa legal. Solo se compara la determinación mensual de quienes pueden elegir la opción; la base del 7% excluye el IVA y las actividades exentas o no objeto.</p><div class="zc-fields">${field('zc-iva-base','Base gravada elegible para el 7%')}${field('zc-iva-transferred','IVA trasladado efectivamente cobrado')}${field('zc-iva-creditable','IVA acreditable validado')}${field('zc-iva-withheld','IVA retenido del mes')}</div><button class="zc-primary" id="zc-iva-calc">Comparar IVA</button><div id="zc-iva-result" class="zc-result" ${memo.ivaResult?'':'hidden'}></div><p class="zc-muted">Si optas por el 7%, no puedes acreditar IVA de compras/importaciones. La opción es anual, con pagos mensuales, y la LIF prevé aviso a los 30 días del primer cobro. Importaciones, tasas cero, saldos anteriores y otros casos requieren análisis específico. Confirma las reglas vigentes antes de elegir.</p></section><section class="zc-panel"><h2>Fuentes oficiales</h2><p><a href="${RMF}" target="_blank" rel="noopener">RMF 2027, reglas 3.13.35–3.13.39</a> · <a href="${LISR}" target="_blank" rel="noopener">LISR art. 113-E</a> · <a href="${LIF}" target="_blank" rel="noopener">LIF art. 25 XVIII</a></p><p class="zc-muted">ZoCo no presenta declaraciones ni decide tu régimen. El contador debe validar bases y cálculos.</p></section>`;
   const isrIds=['0','1','2','r0','r1','r2'],ivaIds=['base','transferred','creditable','withheld'];
   const output=(kind,r)=>{const out=$('#zc-'+kind+'-result',target);out.hidden=false;if(kind==='isr')out.innerHTML=cardRow('Total de pagos mensuales estimados',money(r.monthlyTotal))+cardRow('Pago trimestral estimado',money(r.quarterDue))+cardRow('Diferencia mensual − trimestral',money(r.monthlyTotal-r.quarterDue));else out.innerHTML=cardRow('IVA normal estimado a cargo',money(r.normalDue))+cardRow('IVA simplificado estimado a cargo',money(r.simpleDue))+(r.normalFavor?cardRow('Resultado normal a favor (estimado)',money(r.normalFavor)):'')+(r.simpleFavor?cardRow('Resultado 7% a favor (estimado)',money(r.simpleFavor)):'')+cardRow('Diferencia neta normal − 7%',money(r.difference));};
   function bind(ids,kind){ids.forEach(k=>{const input=$('#zc-'+kind+'-'+k,target);input.value=memo[kind][k]||'';input.oninput=()=>{memo[kind][k]=input.value;memo[kind+'Result']=null;$('#zc-'+kind+'-result',target).hidden=true;};});}
   bind(isrIds,'isr');bind(ivaIds,'iva');if(memo.isrResult)output('isr',memo.isrResult);if(memo.ivaResult)output('iva',memo.ivaResult);
   $('#zc-isr-calc',target).onclick=()=>{try{const vals=isrIds.map(k=>safeNumber($('#zc-isr-'+k,target)));memo.isrResult=compareIsr2027(vals.slice(0,3),vals.slice(3));output('isr',memo.isrResult);}catch(e){toast(e.message);}};
   $('#zc-iva-calc',target).onclick=()=>{try{const vals=Object.fromEntries(ivaIds.map(k=>[k,safeNumber($('#zc-iva-'+k,target))]));memo.ivaResult=compareIva2027(vals);output('iva',memo.ivaResult);}catch(e){toast(e.message);}};
   $('#zc-fiscal-demo',target)?.addEventListener('click',()=>{
    if(!demo())return;
    const factor=demoClients.find(c=>c.company_id===selected)?.factor||1;
    const iv=[30000*factor,42000*factor,35000*factor,0,0,0],vv=[25000*factor,4000*factor,1500*factor,0];
    isrIds.forEach((k,i)=>{$('#zc-isr-'+k,target).value=String(iv[i]);memo.isr[k]=String(iv[i]);});
    ivaIds.forEach((k,i)=>{$('#zc-iva-'+k,target).value=String(vv[i]);memo.iva[k]=String(vv[i]);});
    $('#zc-isr-calc',target).click();$('#zc-iva-calc',target).click();
   });
 }
 function renderCalendar(target){
  const [y,m]=month.split('-').map(Number),date=new Date(y,m,17),day=date.toLocaleDateString('es-MX',{day:'numeric',month:'long',year:'numeric'});
  const q=Math.floor((m-1)/3),quarterDate=new Date(y,(q+1)*3,17).toLocaleDateString('es-MX',{day:'numeric',month:'long',year:'numeric'});
  const regime=fiscalRegime(),r=REGIMES.find(x=>x.id===regime);
  const reminder=(label,value,note)=>'<div class="zc-due"><strong>'+esc(label)+'</strong>'+(value?'<b>'+esc(value)+'</b>':'')+'<small>'+esc(note)+'</small></div>';
  let details='';
  if(y!==2027)details='<p>Selecciona 2027 para revisar las fechas de este ejercicio.</p>';
  else if(!r)details='<p>Selecciona el régimen en la pestaña Fiscal 2027 para consultar plazos orientativos. No todos tienen las mismas obligaciones.</p>';
  else if(regime==='other')details=reminder('Obligaciones por confirmar','','Consulta la constancia fiscal del contribuyente y verifica los plazos aplicables.');
  else{
   details=reminder('IVA / ISR del periodo mensual',day,'Fecha nominal del mes siguiente, si corresponde a sus obligaciones.');
   if(regime==='resico_pf'||regime==='resico_pm')details+=reminder('ISR trimestral RESICO (opcional)',quarterDate,'Solo si el contribuyente cumple requisitos y eligió la opción.');
   if(regime==='rent_pf')details+=reminder('Arrendamiento trimestral (si procede)',quarterDate,'Confirma elegibilidad conforme a las obligaciones registradas y las reglas para IVA e ISR.');
   if(regime==='resico_pf'||regime==='resico_pm')details+=reminder('Aviso opción IVA al 7%','','Dentro de los 30 días posteriores al primer cobro gravado del año, si ejerce la opción.');
   if(regime==='platform')details+=reminder('Retenciones de plataforma','','Verifica comprobantes y si son provisionales o definitivas conforme a la opción aplicable.');
  }
  target.innerHTML='<section class="zc-panel"><h2>Calendario fiscal 2027</h2>'+(r?'<span class="zc-pill">'+esc(r.label+' · '+r.type)+'</span>':'')+details+'<p class="zc-muted">Días inhábiles, extensiones, opciones y otros plazos pueden modificar el vencimiento real. Confirma en el SAT. Este calendario no presenta declaraciones ni envía avisos externos.</p><a href="'+RMF+'" target="_blank" rel="noopener">Consultar RMF 2027</a></section>';
 }

 async function confirmRead(){
   const company=selected,period=month;
   if(!authorizedSession()||!company||!snap){clearSnapshot();error='Sesión o acceso no disponible.';render();return false;}
   if(demo())return true;
   try{const list=await rpc('clients',{});if(destroyed||company!==selected||period!==month)return false;if(!list.some(c=>c.company_id===company)){clients=list;selected='';clearSnapshot();error='El acceso al negocio fue retirado.';render();return false;}return true;}catch(e){if(!destroyed&&company===selected){clearSnapshot();error=e.message;render();}return false;}
 }
 async function exportMonthly(){
   const company=selected,period=month,source=snap;
   if(source?.truncated||!await confirmRead()||company!==selected||period!==month||source!==snap)return;
   const rows=[['ZoCo Contador','Reporte operativo',source.name,period,'No es declaración fiscal'],['Tipo','Fecha','Referencia','Sucursal','Estado / método','Importe MXN']];
   for(const s of source.sales||[])rows.push(['Venta',s.date,s.code,s.branch,s.status+' / '+(methodLabel[s.method]||s.method),n(s.total)]);
   for(const s of source.sales||[])for(const p of s.payments||[])rows.push(['Desglose de pago',s.date,s.code,s.branch,methodLabel[p.method]||p.method,n(p.amount)]);
   for(const x of source.returns||[])rows.push(['Devolución',x.date,x.saleId,x.branchId,x.method,n(x.total)]);
   for(const x of source.expenses||[])rows.push(['Gasto',x.paidAt||x.date,x.name,x.branchId,x.paid?'Pagado':'Pendiente',n(x.amount)]);
   for(const x of source.purchases||[]){rows.push(['Compra',x.date,x.folio+' · '+x.supplier,x.branchId,x.status,n(x.total)]);for(const p of x.payments||[])rows.push(['Pago proveedor',p.date,x.folio,x.branchId,'Pagado',n(p.amount)]);}
   for(const x of source.cash||[])rows.push(['Movimiento caja (no sumar nuevamente a ventas/gastos)',x.date,x.note,x.branchId,x.type+' / '+(x.origin||''),n(x.amount)]);
   download(rows,'zoco-cierre-'+period+'-'+source.company_id.replace(/[^A-Za-z0-9_-]/g,''));
 }
 async function loadClients(){
   const token=++epoch;abort.abort();abort=new AbortController();loading=true;error='';snap=null;grants=[];authActor=sessionKey();render();
   try{
     const list=demo()?demoClients:await rpc('clients',{},abort.signal);
     if(destroyed||token!==epoch)return;
     if(!Array.isArray(list))throw Error('Respuesta contable inválida');
     clients=list;const chosen=list.find(c=>c.company_id===selected);
     if(!chosen){resetLocal();selected=(list.find(c=>c.company_id===preferredCompany())||list[0])?.company_id||'';tab='resumen';}
     loading=false;lastAccessCheck=Date.now();if(selected)await loadSelected();else render();
   }catch(e){if(destroyed||token!==epoch)return;clients=[];selected='';clearSnapshot();loading=false;error=e.message;render();}
 }
 async function loadSelected(){
   const token=++epoch,company=selected,period=month;abort.abort();abort=new AbortController();loading=true;error='';snap=null;grants=[];render();
   try{
     const b=monthBounds(period);
     const result=demo()?fakeSnapshot(company,period):await rpc('snapshot',{p_company:company,p_start:b.start,p_end:b.end},abort.signal);
     if(destroyed||token!==epoch||company!==selected||period!==month)return;
     if(result.company_id!==company)throw Error('Negocio no coincide.');
     snap=result;
     if(allowOwnerActions&&selectedClient()?.owner&&!demo()){try{const g=await rpc('grants',{p_company:company},abort.signal);if(token!==epoch||destroyed)return;grants=g;}catch(e){actionMsg=e.message;}}
     loading=false;lastAccessCheck=Date.now();render();
   }catch(e){if(destroyed||token!==epoch)return;clearSnapshot();loading=false;error=e.message;render();}
 }
 // Recheck authorizations while viewing; no cache of private records across clients/sessions.
 async function recheck(){
   if(destroyed||demo()||loading||!selected||!root.isConnected)return;
   if(!authorizedSession()){clients=[];selected='';clearSnapshot();error='La sesión cambió. Vuelve a entrar.';render();return;}
   if(Date.now()-lastAccessCheck<25000)return;lastAccessCheck=Date.now();const company=selected;
   try{const list=await rpc('clients',{});if(destroyed||company!==selected)return;if(!list.some(c=>c.company_id===company)){clients=list;selected='';clearSnapshot();error='El acceso al negocio fue retirado.';render();}}
   catch{if(!destroyed&&company===selected){clearSnapshot();error='No se pudo verificar el acceso vigente. Actualiza para seguir.';render();}}
 }
 render();void loadClients();refreshTimer=setInterval(()=>{if(!root.isConnected){clearInterval(refreshTimer);return;}void recheck();},30000);
 return {root,refresh(){if(!authorizedSession()&&!demo()){clients=[];selected='';clearSnapshot();error='Sesión no disponible.';render();}},destroy(){destroyed=true;abort.abort();clearInterval(refreshTimer);clearSnapshot();clients=[];regimeByClient.clear();}};
}
