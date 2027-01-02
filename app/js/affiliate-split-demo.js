import {splitQuote} from './affiliate-split.js';
const $=id=>document.getElementById(id);
const plan=$('split-plan'),clients=$('split-clients'),ref=$('split-ref');
const fmt=n=>n.toLocaleString('es-MX',{style:'currency',currency:'MXN',maximumFractionDigits:0});
function render(){
 try{const n=Math.min(10000,Math.max(0,Math.floor(Number(clients.value)||0))),q=splitQuote({plan:plan.value,activeClients:n,referred:ref.checked});
 $('split-total').textContent=fmt(q.total);$('split-zoco').textContent=fmt(q.zoco);$('split-aff').textContent=fmt(q.affiliate);
 $('split-result').textContent=q.referred?(n>=5?'Categoría Impulso':'Categoría Inicial')+' · reparto de ejemplo por cada pago confirmado.':'Venta directa · sin comisión de afiliación.';
 }catch{$('split-result').textContent='Revisa los datos de ejemplo.';}
}
for(const e of [plan,clients,ref])e.addEventListener('input',render);
render();
