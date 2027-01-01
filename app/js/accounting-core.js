// Accounting support, not filing. Operational POS totals never stand in for validated tax bases.
export const moneyRound = n => Math.round((Number(n)||0)*100)/100;
export const n = x => {const v=Number(x);return Number.isFinite(v)?v:0;};
export function monthBounds(month) {
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error('Mes inválido');
  const [y,m]=month.split('-').map(Number); if(y<2000||y>2100)throw Error('Año inválido');
  return {start:new Date(y,m-1,1).toISOString(),end:new Date(y,m,1).toISOString()};
}
export const currentMonth = () => {const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
const range=(d,b)=>typeof d==='string'&&d>=b.start&&d<b.end;
export function operationalTotals(s,b){
  const methods={cash:0,debit:0,credit:0,transfer:0,credit_sale:0,other:0};
  let sales=0,count=0,cancelled=0,returned=0;
  for(const v of s.sales||[]){
    if(v.status==='cancelled'){cancelled+=n(v.total);continue;}
    sales+=n(v.total);count++;
    const payments=Array.isArray(v.payments)&&v.payments.length?v.payments:[{method:v.method,amount:v.total}];
    for(const p of payments) {const k=Object.hasOwn(methods,p.method)?p.method:'other';methods[k]+=n(p.amount);}
  }
  returned=(s.returns||[]).reduce((v,a)=>v+n(a.total),0);
  const expenses=(s.expenses||[]).filter(x=>x.paid===true&&range(x.paidAt||x.date,b)).reduce((v,a)=>v+n(a.amount),0);
  const purchases=(s.purchases||[]).filter(x=>x.status!=='cancelled').reduce((v,a)=>v+(a.payments||[]).reduce((sum,p)=>sum+(range(p.date,b)?n(p.amount):0),0),0);
  const electronic=methods.debit+methods.credit+methods.transfer;
  return {sales:moneyRound(sales),count,cancelled:moneyRound(cancelled),returned:moneyRound(returned),expenses:moneyRound(expenses),purchases:moneyRound(purchases),electronic:moneyRound(electronic),cash:moneyRound(methods.cash),creditPending:moneyRound(methods.credit_sale),other:moneyRound(methods.other),methods:Object.fromEntries(Object.entries(methods).map(([k,v])=>[k,moneyRound(v)]))};
}
const monthly=[[25000,.01],[50000,.011],[83333.33,.015],[208333.33,.02],[5000000,.025]];
const quarterly=[[75000,.01],[150000,.011],[249999.99,.015],[624999.99,.02],[5000000,.025]];
function validAmount(v){return typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e10;}
function isr(amount,table){const tier=table.find(t=>amount<=t[0]);if(!tier)throw Error('Importe rebasa el límite de la tabla RESICO');return moneyRound(amount*tier[1]);}
// Art.113-E LISR reformado y regla 3.13.35 RMF 2027; tasa sobre toda la base, no marginal.
export function compareIsr2027(incomes,retentions=[0,0,0]){
 if(incomes.length!==3||retentions.length!==3||![...incomes,...retentions].every(validAmount))throw Error('Completa los tres meses y las retenciones.');
 const total=moneyRound(incomes.reduce((a,b)=>a+b,0));if(total>5000000)throw Error('El trimestre rebasa $5 millones: revisa elegibilidad.');
 const gross=incomes.map(x=>isr(x,monthly));
 const monthlyDue=gross.map((x,i)=>moneyRound(Math.max(0,x-retentions[i])));
 const quarterGross=isr(total,quarterly),quarterDue=moneyRound(Math.max(0,quarterGross-retentions.reduce((a,b)=>a+b,0)));
 return {gross,monthlyDue,monthlyTotal:moneyRound(monthlyDue.reduce((a,b)=>a+b,0)),quarterGross,quarterDue};
}
// LIF 2027 art.25 XVIII: tasa ordinaria al cliente; opción de pago mensual 7% sin acreditamiento.
export function compareIva2027({base,transferred,creditable,withheld}){
 if(![base,transferred,creditable,withheld].every(validAmount))throw Error('Completa los cuatro importes sin IVA incluido en la base.');
 const normalNet=moneyRound(transferred-creditable-withheld);
 const simplifiedNet=moneyRound(base*.07-withheld);
 return {normalDue:Math.max(0,normalNet),normalFavor:Math.max(0,-normalNet),simpleDue:Math.max(0,simplifiedNet),simpleFavor:Math.max(0,-simplifiedNet),difference:moneyRound(normalNet-simplifiedNet)};
}
export function csvCell(value) {
  let v=String(value??'');
  if(typeof value!=='number'&&/^[\s\uFEFF]*[=+\-@]/.test(v))v="'"+v;
  return '"'+v.replaceAll('"','""')+'"';
}
export function exportCsv(rows){return '\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n');}

export function readCfdi(xml,rfc,month) {
 if(!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfc))throw Error('Captura el RFC del negocio primero.');
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('XML no admitido');
 const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
 if(doc.getElementsByTagName('parsererror').length||root.localName!=='Comprobante'||!['http://www.sat.gob.mx/cfd/4','http://www.sat.gob.mx/cfd/3'].includes(root.namespaceURI))throw Error('No es un XML CFDI válido');
 const by=(local,ns=root.namespaceURI)=>Array.from(root.getElementsByTagNameNS(ns,local));
 const emit=by('Emisor')[0]?.getAttribute('Rfc')?.toUpperCase(),recv=by('Receptor')[0]?.getAttribute('Rfc')?.toUpperCase();
 if(emit!==rfc&&recv!==rfc)throw Error('El RFC no pertenece al negocio seleccionado');
 const uuid=by('TimbreFiscalDigital','http://www.sat.gob.mx/TimbreFiscalDigital')[0]?.getAttribute('UUID')?.toUpperCase();
 if(!/^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/.test(uuid||''))throw Error('Sin UUID de timbrado');
 const date=root.getAttribute('Fecha')||'';
 if(!date.startsWith(month+'-'))throw Error('El CFDI no fue emitido en el mes seleccionado');
 const type=root.getAttribute('TipoDeComprobante'),currency=root.getAttribute('Moneda')||'';
 if(!['I','E','P','N','T'].includes(type))throw Error('Tipo de comprobante no válido');
 const taxes=Array.from(root.children).find(v=>v.localName==='Impuestos'&&v.namespaceURI===root.namespaceURI);
 const tax=(name,id)=>taxes?Array.from(taxes.getElementsByTagNameNS(root.namespaceURI,name)).filter(t=>t.getAttribute('Impuesto')===id).reduce((s,x)=>s+n(x.getAttribute('Importe')),0):0;
 return {uuid,date,type,currency,direction:emit===rfc?'Emitido':'Recibido',method:root.getAttribute('MetodoPago')||'',subtotal:n(root.getAttribute('SubTotal')),total:n(root.getAttribute('Total')),iva:moneyRound(tax('Traslado','002')),ivaRet:moneyRound(tax('Retencion','002')),isrRet:moneyRound(tax('Retencion','001'))};
}
