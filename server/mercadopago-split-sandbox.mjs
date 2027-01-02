// Sandbox only. No public HTTP route and no production credentials accepted here.
// Await Mercado Pago commercial approval before wiring any actual checkout.
import {splitQuote} from '../app/js/affiliate-split.js';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const TEST_EMAIL=/^[a-z0-9._+-]+@testuser\.com$/i;
const TEST_SELLER=/^TEST\d+@testuser\.com$/i;
const referenceOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{8,64}$/.test(v);
const amount=n=>n.toFixed(2);

export function buildTestConsent(sellerEmail){
 if(!TEST_SELLER.test(sellerEmail||''))throw Error('Solo vendedor de prueba');
 return {invites:[{seller_email:sellerEmail}]};
}

export function buildTestSplitOrder({plan,activeClients,referred,ownerId,partner,reference,payerEmail,method}={}){
 const q=splitQuote({plan,activeClients,referred});
 if(!referenceOk(reference)||!/^\d{3,20}$/.test(String(ownerId||'')))throw Error('Referencia o vendedor de prueba inválido');
 if(!TEST_EMAIL.test(payerEmail||''))throw Error('Solo comprador de prueba');
 if(q.referred&&(!UUID.test(partner?.receiverId||'')||partner?.status!=='ACTIVE'))throw Error('Afiliado sin consentimiento activo');
 if(!method||!method.token||typeof method.token!=='string'||!['credit_card','debit_card'].includes(method.type)||!/^[a-z0-9_-]{2,24}$/i.test(method.id||''))throw Error('Método tokenizado de prueba requerido');
 const splits=[{receiver_id:String(ownerId),receiver_type:'owner',amount:amount(q.zoco)}];
 if(q.referred)splits.push({receiver_id:partner.receiverId,receiver_type:'partner',amount:amount(q.affiliate)});
 const body={type:'online',processing_mode:'automatic',external_reference:reference,total_amount:amount(q.total),payer:{email:payerEmail},transactions:{payments:[{amount:amount(q.total),payment_method:{id:method.id,type:method.type,token:method.token,installments:1}}]}};
 // A non-referred customer is not routed to any partner.
 if(q.referred){body.splits=splits;body.config={split_rules:{amount_type:'fixed'}};}
 return body;
}

export function createSandboxClient({token,enabled=false,transport=globalThis.fetch}={}){
 if(enabled!==true||typeof token!=='string'||!token.trim()||typeof transport!=='function')throw Error('Sandbox de ZoCo no habilitado');
 const request=async(path,{method='GET',reference,body,extra={}}={})=>{
  if(method==='POST'&&!referenceOk(reference))throw Error('Se requiere clave de idempotencia estable');
  const response=await transport('https://api.mercadopago.com'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','x-test-token':'true',...(reference?{'X-Idempotency-Key':reference}:{}),...extra},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Sandbox Mercado Pago HTTP '+response.status);
  return response.json();
 };
 return Object.freeze({
  invite:(sellerEmail,reference)=>request('/v1/split-consent',{method:'POST',reference,body:buildTestConsent(sellerEmail),extra:{'x-test-status':'ACTIVE'}}),
  order:(data)=>request('/v1/orders',{method:'POST',reference:data.reference,body:buildTestSplitOrder(data)}),
  getOrder:(id)=>{if(!/^ORD[A-Z0-9]{8,64}$/i.test(id||''))throw Error('ID de orden inválido');return request('/v1/orders/'+encodeURIComponent(id));}
 });
}
