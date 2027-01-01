import {$,esc,money} from './ui.js';
import {compareIva2027,moneyRound} from './accounting-core.js';
import {ANEXO8,LIF2027,LISR2027,IVA5D,businessTax,rentalTax,corporateTax,platformRetention,ordinaryVat} from './fiscal-2027.js';
const info={
 business_pf:{title:'ISR provisional acumulado',detail:'Artículo 106 LISR · tarifa del mes seleccionado',desc:'Captura montos fiscales acumulados desde enero hasta el último día del mes, no solo las ventas del POS. Incluye únicamente deducciones autorizadas, PTU y pérdidas cuya aplicación hayas validado.',source:'https://wwwmatnp.sat.gob.mx/articulo/36658/articulo-106',fields:[['income','Ingresos efectivamente cobrados sin IVA, acumulados'],['deductions','Deducciones autorizadas acumuladas'],['other','PTU pagada y pérdidas aplicables acumuladas'],['previous','Pagos provisionales ISR anteriores del ejercicio'],['withheld','ISR retenido acreditable acumulado']],sample:[80000,50000,0,0,0]},
 rent_pf:{title:'ISR de arrendamiento',detail:'Artículos 115–116 LISR · mensual o trimestral si procede',desc:'Compara las deducciones efectivamente autorizadas con la opción del 35% más predial. No decide cuál puedes elegir ni modifica la opción del ejercicio. Para subarrendamiento y otros supuestos especiales no uses este comparador.',source:'https://wwwmat.sat.gob.mx/articulo/07893/articulo-115',fields:[['income','Rentas cobradas del periodo, sin IVA'],['deductions','Deducciones reales autorizadas, incluido predial'],['predial','Predial aplicable para opción del 35%'],['withheld','ISR retenido acreditable del periodo']],sample:[25000,4000,1000,0]},
 general_pm:{title:'ISR provisional · régimen general',detail:'Artículos 9 y 14 LISR · tasa 30%',desc:'Parte de los ingresos nominales acumulados y el coeficiente de utilidad aplicable, ya validado por el contador. Captura las disminuciones procedentes; no calculamos por nuestra cuenta coeficientes, pérdidas fiscales ni estímulos. En 2027 hay reglas especiales sobre coeficientes y pérdidas para ciertas empresas con ingresos superiores a $50 millones.',source:'https://wwwmat.sat.gob.mx/articulo/36326/articulo-14',fields:[['income','Ingresos nominales acumulados, sin IVA'],['coefficient','Coeficiente de utilidad aplicable (ej. 0.1500)'],['deductions','Disminuciones fiscales acumuladas procedentes'],['previous','Pagos provisionales ISR anteriores del ejercicio'],['credits','ISR retenido y créditos aplicables validados']],sample:[150000,0.15,2500,0,0]},
 resico_pm:{title:'ISR provisional · RESICO persona moral',detail:'Artículos 9 y 211 LISR · tasa 30%',desc:'No se utilizan las tasas de RESICO de personas físicas. Captura ingresos efectivamente cobrados y deducciones autorizadas efectivamente pagadas acumuladas desde enero. Valida PTU, pérdidas y deducciones especiales antes de calcular.',source:'https://wwwmatnp.sat.gob.mx/declaracion/46610/simulador-de-declaraciones-de-pagos-provisionales-y-definitivos',fields:[['income','Ingresos cobrados sin IVA, acumulados'],['deductions','Deducciones pagadas, autorizadas y acumuladas'],['other','PTU pagada y pérdidas aplicables acumuladas'],['previous','Pagos provisionales ISR anteriores del ejercicio'],['credits','ISR retenido y otros acreditamientos procedentes']],sample:[80000,50000,0,0,0]},
 platform:{title:'Revisión de retenciones de ISR',detail:'Artículo 113-A LISR y LIF 2027 art. 25 VI',desc:'Aplica a ingresos de intermediación a través de plataformas, no a cualquier tienda en Internet. Calcula retención estimada por actividad de persona física con RFC válido (ventas/servicios 2.5%, transporte/entrega 2.1%, hospedaje 4%). Para personas morales, la LIF 2027 también prevé retención de ventas/servicios del 2.5% con RFC. No determina el impuesto final ni elegibilidad de pagos definitivos.',source:LIF2027,fields:[['sales','Ventas y otros servicios sin IVA'],['transport','Transporte y entregas sin IVA (solo PF)'],['lodging','Hospedaje sin IVA (solo PF)'],['withheld','ISR retenido que aparece en comprobantes']],sample:[20000,10000,5000,0]}
};
function field(prefix,[key,label]){return '<label class="zc-field"><span>'+esc(label)+'</span><input id="'+prefix+'-'+key+'" inputmode="decimal" autocomplete="off" placeholder="0.00"></label>';}
const row=(label,value)=>'<div class="zc-row"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong></div>';
function amount(target,prefix,key){
 const input=$('#'+prefix+'-'+key,target);const s=input.value.trim().replace(',','.');
 const re=key==='coefficient'?/^\d+(?:\.\d{1,4})?$/:/^\d+(?:\.\d{1,2})?$/;
 if(!re.test(s)||+s>1e10)throw Error('Completa todos los importes válidos, incluso si son 0.');
 if(key==='coefficient'&&+s>10)throw Error('Captura el coeficiente en decimal (ej. 0.1500), no porcentaje.');
 return +s;
}
function show(el,rows){el.classList.remove('zc-alert');el.classList.add('zc-result');el.hidden=false;el.innerHTML=rows.map(([a,b])=>row(a,typeof b==='number'?money(b):b)).join('');}
function error(el,e){el.hidden=false;el.classList.add('zc-alert');el.textContent=e.message;}
const incl=['income','deductions'];
export function renderOtherFiscal(target,{regime,month,demo=false,factor=1}){
 const d=info[regime],resico=regime==='resico_pm';
 const vatFields=[...(resico?[['base','Base gravada elegible para opción 7%, sin IVA']]:[]),['transferred','IVA causado efectivamente cobrado'],['creditable','IVA acreditable validado'],['withheld','IVA retenido acreditable']];
 const extra=regime==='rent_pf'?'<div class="zc-fields"><label class="zc-field"><span>Periodo fiscal autorizado</span><select id="zf-rent-period"><option value="monthly">Mes seleccionado</option><option value="quarterly">Trimestre (solo si procede)</option></select></label></div>':'';
 target.innerHTML=(demo?'<section class="zc-panel"><span class="zc-pill">Ejemplo ficticio</span><p>Prueba calculando con datos de ejemplo y modifica cualquier importe.</p><button id="zf-example" class="zc-light">Cargar y calcular ejemplo</button></section>':'')+
 (d?'<section class="zc-panel"><h2>'+esc(d.title)+'</h2><span class="zc-pill">'+esc(d.detail)+'</span><p>'+esc(d.desc)+'</p>'+extra+'<div class="zc-fields">'+d.fields.map(f=>field('zf-isr',f)).join('')+'</div><button id="zf-calc" class="zc-primary">Calcular estimación ISR</button><div id="zf-result" class="zc-result" role="status" hidden></div><p class="zc-muted">No incluye actualización, recargos, compensaciones ni casos especiales. <a href="'+esc(d.source)+'" target="_blank" rel="noopener">Consultar disposición oficial</a></p></section>':'<section class="zc-panel"><h2>ISR por confirmar</h2><p>No se calcula ISR sin identificar el régimen y las obligaciones vigentes. Solicita la Constancia de Situación Fiscal.</p></section>')+
 '<section class="zc-panel"><h2>'+(resico?'IVA normal o pago al 7%':'IVA ordinario del periodo')+'</h2><p>'+(resico?'Compara ambos esquemas solo si el negocio cumple los requisitos. La opción del 7% es anual y sin acreditamiento de IVA; el impuesto al cliente mantiene su tasa legal. Se presenta aviso dentro de los 30 días del primer cobro.':'Captura las cifras fiscales validadas del periodo aplicable. No supongas que toda venta tiene IVA al 16%; hay actividades exentas y a tasa cero. La simulación ordinaria no aplica a pagos definitivos especiales de plataformas ni a actos exentos.')+'</p><div class="zc-fields">'+vatFields.map(f=>field('zf-iva',f)).join('')+'</div><button id="zf-iva-calc" class="zc-primary">Calcular IVA</button><div id="zf-iva-result" class="zc-result" role="status" hidden></div><p class="zc-muted"><a href="'+IVA5D+'" target="_blank" rel="noopener">Ley del IVA · artículo 5-D</a>'+(resico?' · <a href="'+LIF2027+'" target="_blank" rel="noopener">LIF 2027 art. 25 XVIII</a>':'')+'</p></section>'+
 '<section class="zc-panel"><h2>Qué preparar para el cierre</h2><div class="zc-sub"><span>✓ Constancia fiscal y obligaciones vigentes</span><span>✓ CFDI emitidos, recibidos y complementos de pago</span><span>✓ Conciliación bancaria y bases gravables confirmadas</span><span>✓ Retenciones, pagos anteriores y acreditamientos</span></div><p class="zc-muted">Los datos de ZoCo son apoyo operativo. No se presentan declaraciones al SAT.</p><p><a href="'+ANEXO8+'" target="_blank" rel="noopener">Tarifas oficiales Anexo 8 · 2027</a> · <a href="'+LISR2027+'" target="_blank" rel="noopener">Reforma LISR 2027</a></p></section>';
 function calc(){
  const out=$('#zf-result',target);try{
   const v=Object.fromEntries(d.fields.map(([k])=>[k,amount(target,'zf-isr',k)]));let rows;
   if(regime==='business_pf'){
    const t=businessTax({month:Number(month.slice(5)),base:Math.max(0,moneyRound(v.income-v.deductions-v.other)),previous:v.previous,withheld:v.withheld});
    rows=[['Base acumulada',t.base],['Tasa marginal',t.rate+'%'],['ISR causado acumulado',t.tax],['Pago provisional estimado del mes',t.due]];
   }else if(regime==='rent_pf'){
    const t=rentalTax({...v,period:$('#zf-rent-period',target).value});
    rows=[['Base con deducciones comprobadas',t.realBase],['Base con deducción opcional 35% + predial',t.blindBase],['ISR estimado con deducciones reales',t.realDue],['ISR estimado con opción 35%',t.blindDue]];
   }else if(regime==='platform'){
    const t=platformRetention(v);
    rows=[['Retención ventas/servicios',t.salesTax],['Retención transporte/entrega',t.transportTax],['Retención hospedaje',t.lodgingTax],['Retención ISR esperada',t.expected],['Diferencia contra retención reportada',t.difference]];
   }else{
    const base=regime==='general_pm'?Math.max(0,moneyRound(v.income*v.coefficient-v.deductions)):Math.max(0,moneyRound(v.income-v.deductions-v.other));
    const t=corporateTax({base,previous:v.previous,credits:v.credits});
    rows=[['Utilidad fiscal provisional acumulada',t.base],['ISR causado acumulado al 30%',t.tax],['Pago provisional estimado del mes',t.due]];
   }show(out,rows);
  }catch(e){error(out,e);}
 }
 function vat(){
  const out=$('#zf-iva-result',target);try{
   const v=Object.fromEntries(vatFields.map(([k])=>[k,amount(target,'zf-iva',k)]));
   if(resico){const t=compareIva2027(v);show(out,[['IVA normal a cargo estimado',t.normalDue],['IVA normal a favor estimado',t.normalFavor],['IVA opción 7% a cargo estimado',t.simpleDue],['IVA opción 7% a favor estimado',t.simpleFavor],['Diferencia neta normal − 7%',t.difference]]);}
   else{const t=ordinaryVat(v);show(out,[['IVA a cargo estimado',t.due],['IVA a favor estimado',t.favor]]);}
  }catch(e){error(out,e);}
 }
 $('#zf-calc',target)?.addEventListener('click',calc);$('#zf-iva-calc',target).onclick=vat;
 target.querySelectorAll('input,select').forEach(input=>input.addEventListener('input',()=>{const out=input.id.startsWith('zf-iva')?$('#zf-iva-result',target):$('#zf-result',target);if(out)out.hidden=true;}));
 $('#zf-example',target)?.addEventListener('click',()=>{
  if(d){d.fields.forEach(([k],i)=>{$('#zf-isr-'+k,target).value=String(k==='coefficient'?d.sample[i]:d.sample[i]*factor);});calc();}
  const v={base:25000,transferred:4000,creditable:1500,withheld:0};vatFields.forEach(([k])=>{$('#zf-iva-'+k,target).value=String(v[k]*factor);});vat();
 });
}
