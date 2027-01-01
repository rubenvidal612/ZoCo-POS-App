import {AFF_REF,affRequest,projection} from './affiliate-program.js';
const $=id=>document.getElementById(id),code=new URLSearchParams(location.search).get('ref');
if(AFF_REF.test(code||'')){
 const ref=code.toUpperCase();
 document.querySelectorAll('[data-ref-link]').forEach(a=>{const u=new URL(a.href,location.origin);if(u.origin===location.origin){u.searchParams.set('ref',ref);a.href=u.href;}});
 const by=$('personal-ref');if(by){affRequest('/rest/v1/rpc/zoco_affiliate_public_label',{method:'POST',body:{p_code:ref}}).then(({data})=>{if(typeof data==='string'){by.textContent=data?'Te presenta '+data:'Presentación de un afiliado de ZoCo';by.hidden=false;}}).catch(()=>{});}
}
const clients=$('clients'),month=$('months'),plan=$('plan-select');
if(clients&&month&&plan){
 const fmt=n=>n.toLocaleString('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0});
 const update=()=>{const result=projection({newClients:clients.value,month:month.value,pro:plan.value==='inteligente'}),r=result.at(-1);
 $('month-value').textContent=r.month;$('active').textContent=r.active;$('income').textContent=fmt(r.income);$('total').textContent=fmt(r.total);$('rate').textContent=fmt(r.rate)+' por pago elegible';$('category').textContent=r.active>=5?'Categoría Impulso':'Categoría Inicial';
 $('forecast').replaceChildren(...result.map(x=>{const li=document.createElement('div');li.className='forecast-row';const label=document.createElement('span'),bar=document.createElement('i'),value=document.createElement('b');label.textContent='Mes '+x.month;bar.style.width=(r.income?x.income/r.income*100:0)+'%';value.textContent=fmt(x.income);li.append(label,bar,value);return li;}));};
 for(const el of [clients,month,plan])el.addEventListener('input',update);update();
}
