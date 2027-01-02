// Modo sencillo: la interfaz cambia, las ventas y la caja siguen siendo las mismas.
import { state, currentUser, can, makeCart, commitSale, openRegister, cashBreakdown, closeRegisterZ, emit, cancelSale } from './store.js';
import { $, esc, el, money, modal as baseModal, toast, uid } from './ui.js';
import { printTicket, ticketText } from './printer.js';

/** Ventanas del modo sencillo centradas en la zona visible, incluso con teclado. */
function modal(options){
  let detachViewport=()=>{};
  const m=baseModal({...options,onClose:()=>{detachViewport();options.onClose?.();}});
  m.root.classList.add('zs-centered-dialog');
  const viewport=window.visualViewport;
  if(viewport){
    const fit=()=>{
      m.root.style.setProperty('--zs-visible-top',viewport.offsetTop+'px');
      m.root.style.setProperty('--zs-visible-height',viewport.height+'px');
    };
    fit();
    viewport.addEventListener('resize',fit);
    viewport.addEventListener('scroll',fit);
    detachViewport=()=>{viewport.removeEventListener('resize',fit);viewport.removeEventListener('scroll',fit);};
  }
  return m;
}

const METHODS = {cash:'Efectivo', debit:'Débito', credit:'Crédito', transfer:'Transferencia', other:'Otro', split:'Pago dividido', credit_sale:'A crédito'};
const payGroups = {cash:'Efectivo', card:'Tarjeta', transfer:'Transferencia'};
const round = n => Math.round(n * 100) / 100;
export function amountOf(v, {zero=false}={}) {
  const raw = String(v ?? '').trim().replace(',', '.');
  if (!/^\d{1,8}(?:\.\d{0,2})?$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isFinite(n) && (zero ? n>=0 : n>0) ? round(n) : null;
}
export function simpleKeypad(value, key) {
  const old = String(value || '0');
  if (key === 'C') return '0';
  if (key === '⌫') return old.slice(0,-1) || '0';
  if (key === '.') return old.includes('.') ? old : old + '.';
  if (!/^\d$/.test(key)) return old;
  const next = old === '0' ? key : old+key;
  return amountOf(next,{zero:true}) === null ? old : next;
}
export function dayKey(value = new Date()) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
export function simpleSales(st, date=dayKey()) {
  return (st.sales || []).filter(s => s.branchId===st.currentBranch && (!date || dayKey(s.date)===date));
}
function summary(rows) {
  const active = rows.filter(s=>s.status==='done'||(!s.status&&s.total>0));
  // Las devoluciones parciales reducen el importe neto; canceladas/devueltas no cuentan.
  return {count:active.length,total:round(active.reduce((n,s)=>n+Math.max(0,Number(s.total||0)-Number(s.refunded||0)),0))};
}
export function registerOwnerBranch(st) {
  if (!st.register?.open) return null;
  const direct=st.register.branchId;
  if (direct) return direct;
  const opened=Date.parse(st.register.openedAt||'');
  const opens=(st.cashMovements||[]).filter(m=>m.type==='open');
  const match=opens.filter(m=>Number.isFinite(opened)&&Math.abs(Date.parse(m.date)-opened)<=5000).sort((a,b)=>Math.abs(Date.parse(a.date)-opened)-Math.abs(Date.parse(b.date)-opened))[0];
  return match?.branchId || (st.branches?.length===1?st.branches[0].id:null);
}
function registerStatus() {
  return !state.register?.open?'closed':registerOwnerBranch(state)===state.currentBranch?'open':'other';
}
function requiredRegister() {
  if (!currentUser() || !can('sales.sell')) {toast('No tienes permiso para cobrar');return false;}
  if (registerStatus()!=='open') {toast(registerStatus()==='other'?'Hay una caja abierta en otra sucursal. Revísala antes de continuar.':'Primero abre tu caja (puede ser con $0).');return false;}
  return true;
}
function methodGroups() {
  const saved=state.settings?.simplePaymentMethods;
  return Array.isArray(saved)&&saved.some(m=>Object.hasOwn(payGroups,m))?Object.keys(payGroups).filter(k=>saved.includes(k)):Object.keys(payGroups);
}
function safeDraft(ctx) {
  const scope=[currentUser()?.id,state.currentCompany,state.currentBranch,window.__ZOCO_DEMO__?'demo':'real'].join('|');
  ctx.simpleDrafts ||= {};
  return ctx.simpleDrafts[scope] ||= {amount:'0',note:'',method:methodGroups()[0]};
}
function headline(rows) {
  const a=summary(rows);
  return `<div class="zs-today"><span>Ventas de hoy</span><strong>${money(a.total)}</strong><small>${a.count} ${a.count===1?'venta':'ventas'}</small></div>`;
}
/** Los cuatro periodos comparten la misma sucursal y el mismo criterio de venta neta. */
export function simplePeriodSummary(st, now=new Date()) {
  const today=dayKey(now);
  const previous=new Date(now);
  previous.setDate(previous.getDate()-1);
  const yesterday=dayKey(previous);
  const sets={today:[],yesterday:[],month:[],year:[]};
  if(!today)return Object.fromEntries(Object.keys(sets).map(k=>[k,summary([])]));
  for(const sale of simpleSales(st,null)){
    const d=dayKey(sale.date);
    if(!d||d>today)continue;
    if(d===today)sets.today.push(sale);
    if(d===yesterday)sets.yesterday.push(sale);
    if(d.slice(0,7)===today.slice(0,7))sets.month.push(sale);
    if(d.slice(0,4)===today.slice(0,4))sets.year.push(sale);
  }
  return Object.fromEntries(Object.entries(sets).map(([k,rows])=>[k,summary(rows)]));
}
function homeHeadline(st){
  const a=simplePeriodSummary(st);
  return `<section class="zs-home-summary" aria-label="Resumen de ventas de la sucursal">
    <h2 class="zs-summary-title"><span class="zs-summary-wallet" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="7" width="18" height="14" rx="3"/><path d="M6 7V4h12v3M3 12h18M15 16h3"/></svg></span>Ventas de hoy</h2>
    <strong class="zs-summary-total">${money(a.today.total)}</strong>
    <small class="zs-summary-count">${a.today.count} ${a.today.count===1?'venta':'ventas'}</small>
    <dl class="zs-summary-periods">
      <div><dt>Ayer</dt><dd>${money(a.yesterday.total)}</dd></div>
      <div><dt>Este mes</dt><dd>${money(a.month.total)}</dd></div>
      <div><dt>Este año</dt><dd>${money(a.year.total)}</dd></div>
    </dl>
  </section>`;
}
const statusName=s=>s.status==='cancelled'?'Cancelada':s.status==='returned'?'Devuelta':Number(s.refunded)>0?'Dev. parcial':'Registrada';
function rowsHTML(rows,limit=Infinity) {
  return rows.length?rows.slice(0,limit).map(s=>`<button type="button" class="zs-sale-row" data-ticket="${esc(s.id)}"><span><b><span class="zs-note-number">${s.code!=null&&String(s.code).trim()?`Nota #${esc(s.code)}`:"Nota sin folio"}</span> · ${esc(METHODS[s.method]||s.method||'Otro')}</b><small>${esc(s.items?.[0]?.name||'Venta rápida')} · ${new Date(s.date).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'})} · ${esc(statusName(s))}</small></span><strong>${money(s.total)} <span aria-hidden="true">›</span></strong></button>`).join(''):'<p class="zs-empty">Aún no hay ventas en esta fecha.</p>';
}
function canVoid(s){return can('sales.cancel') && s.status==='done' && !s.refunded && registerStatus()==='open' && Date.parse(s.date)>=Date.parse(state.register?.openedAt||'');}
function shareTicket(s){if(s?.branchId===state.currentBranch&&can('sales.sell'))window.open('https://wa.me/?text='+encodeURIComponent(ticketText(s)),'_blank','noopener,noreferrer');}
function ticket(s,refresh) {
  if (!s||s.branchId!==state.currentBranch||!can('sales.sell')) return;
  const m=modal({title:'Venta #'+s.code,body:`<pre class="zs-ticket">${esc(ticketText(s))}</pre><p class="zs-muted">${esc(statusName(s))}</p>`,foot:`<button class="btn ghost sm" data-close>Cerrar</button>${canVoid(s)?'<button class="btn ghost sm" id="zs-void">Cancelar venta</button>':''}<button class="btn ghost sm" id="zs-wa">WhatsApp</button><button class="btn sm" id="zs-print">Imprimir</button>`});
  $('#zs-wa',m.root).onclick=()=>shareTicket(s);
  $('#zs-print',m.root).onclick=async()=>{const b=$('#zs-print',m.root);b.disabled=true;try{const result=await printTicket(s);toast(result.message||'Ticket enviado a impresión');}catch{toast('No se pudo imprimir.');}finally{b.disabled=false;}};
  const vb=$('#zs-void',m.root);
  if(vb)vb.onclick=()=>{m.close();const c=modal({title:'¿Cancelar esta venta?',body:`<p>Se conservará en el historial como cancelada. Si cobraste, devuelve el importe al cliente por separado.</p><div class="field"><label>Motivo</label><input id="zs-reason" maxlength="120" value="Error de captura"></div>`,foot:'<button class="btn ghost sm" data-close>No</button><button class="btn danger sm" id="zs-confirm">Sí, cancelar</button>'});$('#zs-confirm',c.root).onclick=()=>{if(!canVoid(s)||s.branchId!==state.currentBranch){toast('Esta venta ya no pertenece al turno abierto');return;}const reason=$('#zs-reason',c.root).value.trim();if(!reason){toast('Escribe un motivo');return;}const result=cancelSale(s.id,reason);if(result?.ok===false){toast(result.msg);return;}c.close();toast('Venta cancelada');refresh();};};
}
function bindTickets(root,refresh) {
  root.querySelectorAll('[data-ticket]').forEach(b=>b.onclick=()=>ticket(state.sales.find(s=>s.id===b.dataset.ticket),refresh));
}

export function simpleView(ctx, page) {
  const root=el('<section class="zs-view"></section>');
  const draft=safeDraft(ctx);
  let date=dayKey(), last=null, busy=false, destroyed=false, modalOpen=false;
  const go=ctx.go.bind(ctx);
  function render() {
    if(destroyed)return;
    if(page==='inicio') {
      const rows=simpleSales(state);
      root.innerHTML=`${homeHeadline(state)}<button type="button" class="zs-new" data-go="vender"><b>＋ Nueva venta</b><small>Cobra sin registrar productos</small></button><div class="zs-duo"><button type="button" class="zs-tile" data-go="caja"><span aria-hidden="true">▣</span><b>Caja</b><small>${registerStatus()==='open'?'Caja abierta':'Abrir o cerrar caja'}</small></button><button type="button" class="zs-tile" data-go="ventas"><span aria-hidden="true">▤</span><b>Ventas</b><small>Ver movimientos</small></button></div>${rows.length?`<p class="zs-last">Última venta · ${money(rows[0].total)} · ${esc(METHODS[rows[0].method]||rows[0].method)}</p>`:''}`;
    } else if(page==='vender') {
      if(last) {
        root.innerHTML=`<div class="zs-success"><span aria-hidden="true">✓</span><h2>Venta registrada</h2><strong>${money(last.total)}</strong><p>${last.method==='cash'?'Cambio: '+money(last.change):esc(METHODS[last.method]||last.method)}</p></div><button class="zs-primary" id="zs-again">＋ Nueva venta</button><div class="zs-duo"><button class="zs-secondary" data-ticket="${esc(last.id)}">Ver / imprimir ticket</button><button class="zs-secondary zs-whatsapp" id="zs-share-ticket">WhatsApp</button></div><button class="zs-secondary" data-go="inicio">Volver a inicio</button>`;
        $('#zs-again',root).onclick=()=>{last=null;render();};
        $('#zs-share-ticket',root).onclick=()=>shareTicket(last);
      }else{
        const allowed=methodGroups();
        if(!allowed.includes(draft.method))draft.method=allowed[0];
        root.innerHTML=`<div class="zs-register-status"><span class="zs-dot ${registerStatus()==='open'?'on':''}"></span><b>${registerStatus()==='open'?'Caja abierta':registerStatus()==='other'?'Caja en otra sucursal':'Caja cerrada'}</b><button class="zs-small" data-go="caja">${registerStatus()==='open'?'Ver caja':'Abrir caja'}</button></div><div class="zs-amount"><label for="zs-amount">Importe de la venta</label><strong id="zs-amount-text">${money(Number(draft.amount)||0)}</strong><input class="zs-amount-input" id="zs-amount" value="${esc(draft.amount)}" inputmode="decimal" aria-label="Importe de la venta"></div><div class="zs-keypad" aria-label="Teclado numérico">${['1','2','3','4','5','6','7','8','9','.','0','⌫'].map(k=>`<button type="button" data-key="${k}" ${k==='⌫'?'aria-label="Borrar último dígito"':''}>${k}</button>`).join('')}</div><label class="zs-field"><span>Descripción (opcional)</span><input id="zs-note" maxlength="160" placeholder="Ej. 3 aguas frescas" value="${esc(draft.note)}"></label><div class="zs-methods" aria-label="Método de pago">${allowed.map(k=>`<button type="button" data-method="${k}" aria-pressed="${draft.method===k}">${payGroups[k]}</button>`).join('')}</div><button type="button" class="zs-primary" id="zs-charge" ${amountOf(draft.amount)===null?'disabled':''}>Cobrar</button><p class="zs-muted">No necesitas registrar productos. El cobro queda en tus ventas.</p>`;
        const inp=$('#zs-amount',root);
        const update=()=>{inp.value=draft.amount;$('#zs-amount-text',root).textContent=money(Number(draft.amount)||0);$('#zs-charge',root).disabled=amountOf(draft.amount)===null;};
        inp.oninput=()=>{const v=inp.value.replace(',','.');if(!v||amountOf(v,{zero:true})!==null)draft.amount=v||'0';update();};
        root.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>{draft.amount=simpleKeypad(draft.amount,b.dataset.key);update();});
        $('#zs-note',root).oninput=e=>draft.note=e.target.value;
        root.querySelectorAll('[data-method]').forEach(b=>b.onclick=()=>{draft.method=b.dataset.method;root.querySelectorAll('[data-method]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));});
        $('#zs-charge',root).onclick=()=>checkout();
      }
    } else if(page==='caja') {
      const s=registerStatus(), open=s==='open', d=open?cashBreakdown():null;
      root.innerHTML=`<div class="zs-register-status"><span class="zs-dot ${open?'on':''}"></span><b>${open?'Caja abierta':s==='other'?'Caja abierta en otra sucursal':'Caja cerrada'}</b></div>${headline(simpleSales(state))}${open?`<div class="zs-card"><h2>Efectivo esperado</h2><strong class="zs-cash-total">${money(d.expected)}</strong><dl class="zs-breakdown"><div><dt>Fondo inicial</dt><dd>${money(d.opening)}</dd></div><div><dt>Ventas en efectivo</dt><dd>${money(d.cashSales)}</dd></div><div><dt>Tarjeta</dt><dd>${money(d.cardSales)}</dd></div><div><dt>Transferencias</dt><dd>${money(d.methods.transfer)}</dd></div><div><dt>Entradas de efectivo</dt><dd>${money(d.cashIn)}</dd></div><div><dt>Gastos y retiros</dt><dd>${money(d.expenseCash+d.cashOut)}</dd></div><div><dt>Devoluciones en efectivo</dt><dd>${money(d.returns.cash)}</dd></div></dl></div><div class="zs-duo"><button class="zs-secondary" id="zs-in">＋ Entrada</button><button class="zs-secondary" id="zs-expense">− Gasto / retiro</button></div><button class="zs-primary" id="zs-close">Hacer corte y cerrar caja</button>`:s==='closed'?'<button class="zs-primary" id="zs-open">Abrir caja</button><p class="zs-muted">Puedes comenzar con $0 o con tu fondo de cambio.</p>':'<p class="zs-alert">Cierra o cambia a la sucursal de la caja abierta antes de registrar movimientos.</p>'}<div class="zs-section-title"><h2>Últimas ventas</h2><button data-go="ventas" class="zs-link">Ver todas ›</button></div><div class="zs-list">${rowsHTML(simpleSales(state),3)}</div><details class="zs-card"><summary>Historial de cortes</summary>${(state.cuts||[]).filter(c=>c.branchId===state.currentBranch).slice(0,20).map(c=>`<div class="zs-cut-row"><b>${esc(c.folio)} · ${new Date(c.date).toLocaleDateString('es-MX')}</b><span>Contado ${money(c.counted)} · Diferencia ${money(c.difference)}</span></div>`).join('')||'<p class="zs-empty">Sin cortes registrados.</p>'}</details>`;
      $('#zs-open',root)?.addEventListener('click',()=>openCash());
      $('#zs-in',root)?.addEventListener('click',()=>cashMovement('in'));
      $('#zs-expense',root)?.addEventListener('click',()=>cashMovement('out'));
      $('#zs-close',root)?.addEventListener('click',()=>cutCash());
    }else if(page==='ventas'){
      const rows=simpleSales(state,date), a=summary(rows);
      root.innerHTML=`<h2>Ventas</h2><label class="zs-field"><span>Fecha</span><input id="zs-date" type="date" value="${esc(date)}"></label><div class="zs-today"><span>Total de la fecha</span><strong>${money(a.total)}</strong><small>${a.count} ${a.count===1?'venta':'ventas'}</small></div><div class="zs-list">${rowsHTML(rows)}</div>`;
      $('#zs-date',root).onchange=e=>{date=e.target.value||dayKey();render();};
    }else if(page==='config'){
      const t=state.settings?.ticket||{};
      root.innerHTML=`<h2>Ajustes sencillos</h2>${can('settings.edit')?`<div class="zs-card"><h3>Negocio y ticket</h3><label class="zs-field"><span>Nombre del negocio</span><input id="zs-company" maxlength="60" value="${esc(state.company?.name||'')}"></label><label class="zs-field"><span>Nombre en el ticket</span><input id="zs-tk-name" maxlength="80" value="${esc(t.name||state.company?.name||'')}"></label><label class="zs-field"><span>Teléfono (opcional)</span><input id="zs-phone" maxlength="30" value="${esc(t.phone||'')}"></label><label class="zs-field"><span>Mensaje en el ticket</span><input id="zs-footer" maxlength="140" value="${esc(t.footer||'¡Gracias por su compra!')}"></label><h3>Métodos de pago</h3><div class="zs-checks">${Object.keys(payGroups).map(k=>`<label><input type="checkbox" value="${k}" data-payment ${methodGroups().includes(k)?'checked':''}> ${payGroups[k]}</label>`).join('')}</div><button class="zs-primary" id="zs-save">Guardar ajustes</button></div>`:'<p class="zs-muted">Los ajustes del negocio los administra el propietario.</p>'}<p class="zs-muted">El modo sencillo no cambia tu giro ni borra productos. Los cobros se registran en ZoCo.</p><button class="zs-secondary" id="zs-full-settings">Cambiar a modo completo</button>`;
      $('#zs-full-settings',root).onclick=()=>ctx.setSimple(false);
      $('#zs-save',root)?.addEventListener('click',()=>{if(!can('settings.edit'))return;const name=$('#zs-company',root).value.trim(),methods=[...root.querySelectorAll('[data-payment]:checked')].map(x=>x.value);if(!name||!methods.length){toast('Escribe el nombre y elige al menos un método de pago');return;}state.company.name=name;state.settings||={};state.settings.ticket={...t,name:$('#zs-tk-name',root).value.trim()||name,phone:$('#zs-phone',root).value.trim(),footer:$('#zs-footer',root).value.trim()};state.settings.simplePaymentMethods=methods;emit();toast('Ajustes guardados');});
    }
    root.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
    bindTickets(root,render);
  }
  function checkout() {
    if(busy||modalOpen||last||destroyed)return;
    if(!requiredRegister()){go('caja');return;}
    const amount=amountOf(draft.amount);
    if(amount===null||!methodGroups().includes(draft.method)){toast('Captura un importe válido');return;}
    const scope=state.currentBranch, actor=currentUser()?.id, company=state.currentCompany;
    const pay=draft.method;const note=draft.note.trim();
    modalOpen=true;
    const m=modal({title:'Confirmar cobro',body:`<div class="zs-confirm-total">${money(amount)}</div>${pay==='cash'?`<label class="zs-field"><span>Efectivo recibido</span><input id="zs-received" inputmode="decimal" value="${amount.toFixed(2)}"></label><div class="zs-change"><span>Cambio</span><b id="zs-change">${money(0)}</b></div>`:pay==='card'?'<label class="zs-field"><span>Tipo de tarjeta</span><select id="zs-card-type"><option value="debit">Débito</option><option value="credit">Crédito</option></select></label><p class="zs-muted">Confirma que el pago ya fue recibido en tu terminal.</p>':'<p>Confirma que la transferencia ya fue recibida.</p>'}`,foot:'<button class="btn ghost sm" data-close>Cancelar</button><button class="btn orange sm" id="zs-confirm-sale">Registrar venta</button>',onClose:()=>{modalOpen=false;}});
    const received=$('#zs-received',m.root);
    if(received){received.onfocus=()=>received.select();received.oninput=()=>{const n=amountOf(received.value,{zero:true});$('#zs-change',m.root).textContent=n===null?'—':money(Math.max(0,round(n-amount)));};}
    $('#zs-confirm-sale',m.root).onclick=()=>{
      if(busy||destroyed||state.currentBranch!==scope||state.currentCompany!==company||currentUser()?.id!==actor||!requiredRegister()){m.close();return;}
      const recv=received?amountOf(received.value,{zero:true}):amount;
      if(recv===null||recv<amount){toast('El efectivo recibido debe cubrir el total');return;}
      const method=pay==='card'?$('#zs-card-type',m.root).value:pay;
      if(!['cash','debit','credit','transfer'].includes(method))return;
      busy=true;$('#zs-confirm-sale',m.root).disabled=true;
      const cart=makeCart();cart.lines.push({key:uid('free'),productId:null,name:note||'Venta rápida',size:'Único',price:amount,qty:1,unit:'pza'});
      try{last=commitSale({cart,method,received:recv,note:'',customerName:'',fiscalMode:'interno'});draft.amount='0';draft.note='';m.close();render();toast('Venta registrada');}
      catch(e){toast(e.message||'No se pudo registrar la venta');$('#zs-confirm-sale',m.root).disabled=false;}
      finally{busy=false;}
    };
  }
  function openCash(){
    if(registerStatus()!=='closed'||!can('sales.sell'))return;
    const scope=state.currentBranch;
    const m=modal({title:'Abrir caja',body:'<label class="zs-field"><span>Fondo inicial en efectivo</span><input id="zs-fund" inputmode="decimal" value="0"></label><p>El fondo es el dinero para dar cambio.</p>',foot:'<button class="btn ghost sm" data-close>Cancelar</button><button id="zs-open-ok" class="btn orange sm">Abrir caja</button>'});
    $('#zs-open-ok',m.root).onclick=()=>{if(!can('sales.sell')||state.currentBranch!==scope||registerStatus()!=='closed')return;const n=amountOf($('#zs-fund',m.root).value,{zero:true});if(n===null){toast('Fondo inválido');return;}openRegister(n);m.close();render();toast('Caja abierta');};
  }
  function cashMovement(type){
    if(!requiredRegister())return;
    const scope=state.currentBranch;const m=modal({title:type==='in'?'Entrada de efectivo':'Gasto o retiro',body:`<label class="zs-field"><span>Monto</span><input id="zs-move-value" inputmode="decimal" placeholder="0.00"></label><label class="zs-field"><span>Motivo</span><input id="zs-move-note" maxlength="120" placeholder="Ej. compra de hielo"></label>${type==='out'?'<label class="zs-field"><span>Tipo</span><select id="zs-move-kind"><option value="expense">Gasto del negocio</option><option value="manual">Retiro de efectivo</option></select></label>':''}`,foot:'<button class="btn ghost sm" data-close>Cancelar</button><button class="btn orange sm" id="zs-move-ok">Registrar</button>'});
    $('#zs-move-ok',m.root).onclick=()=>{if(!requiredRegister()||state.currentBranch!==scope)return;const n=amountOf($('#zs-move-value',m.root).value),note=$('#zs-move-note',m.root).value.trim();if(n===null||!note){toast('Captura monto y motivo');return;}if(type==='out'&&n>cashBreakdown().expected){toast('El monto supera el efectivo esperado');return;}$('#zs-move-ok',m.root).disabled=true;const isExpense=type==='out'&&$('#zs-move-kind',m.root)?.value==='expense';const date=new Date().toISOString();if(isExpense)state.expenses.unshift({id:uid('x'),name:note,amount:n,paid:true,date,paidAt:date,branchId:scope});state.cashMovements.push({id:uid('cm'),type,amount:n,note:isExpense?'Gasto: '+note:note,origin:isExpense?'expense':'manual',date,branchId:scope,user:currentUser()?.name||'Caja'});emit();m.close();render();toast('Movimiento registrado');};
  }
  function cutCash(){
    if(!requiredRegister())return;
    const scope=state.currentBranch,d=cashBreakdown();const m=modal({title:'Corte de caja',body:`<p>Efectivo esperado: <b>${money(d.expected)}</b></p><label class="zs-field"><span>Efectivo contado</span><input id="zs-count" inputmode="decimal" value="${Math.max(0,d.expected).toFixed(2)}"></label><label class="zs-field"><span>Nota (opcional)</span><input id="zs-cut-note" maxlength="120"></label><p>El corte quedará guardado y cerrará la caja.</p>`,foot:'<button class="btn ghost sm" data-close>Cancelar</button><button class="btn orange sm" id="zs-cut-ok">Confirmar corte</button>'});
    $('#zs-cut-ok',m.root).onclick=()=>{if(!requiredRegister()||state.currentBranch!==scope)return;const counted=amountOf($('#zs-count',m.root).value,{zero:true});if(counted===null){toast('Captura el efectivo contado');return;}$('#zs-cut-ok',m.root).disabled=true;const result=closeRegisterZ({counted,note:$('#zs-cut-note',m.root).value,branchId:scope});if(!result.ok){toast(result.msg);return;}m.close();render();toast('Corte guardado · diferencia '+money(result.cut.difference));};
  }
  render();
  return {root,refresh(){if(!busy&&page!=='vender'&&page!=='config')render();},destroy(){destroyed=true;}};
}
