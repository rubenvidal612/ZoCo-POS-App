// Affiliate portal shares only the public Supabase configuration, never commercial state.
export const AFF_REF=/^ZC-[A-F0-9]{16}$/i;
export const AFF_SESSION='zoco.affiliate.session.v1';
export const affiliatePlan=(pro=false,qualified=false)=>pro?{price:250,commission:qualified?100:50}:{price:150,commission:50};
export function projection({newClients=5,month=1,pro=false}={}){
 const n=Math.min(1000,Math.max(0,Math.floor(Number(newClients)||0))),m=Math.min(12,Math.max(1,Math.floor(Number(month)||1)));
 let total=0;return Array.from({length:m},(_,i)=>{const active=n*(i+1),rate=affiliatePlan(pro,active>=5).commission,income=active*rate;total+=income;return{month:i+1,active,rate,income,total};});
}
const conf=()=>globalThis.ZOCO_CONFIG||{};
export function getAffiliateSession(){try{return JSON.parse(localStorage.getItem(AFF_SESSION)||'null')}catch{return null}}
export async function affRequest(path,{session=null,method='GET',body,prefer,headers:over={}}={}){
 const {supabaseUrl:url,supabaseKey:key}=conf();if(!url||!key)throw Error('No se pudo conectar con ZoCo.');
 const r=await fetch(url.replace(/\/$/,'')+path,{method,headers:{apikey:key,Authorization:'Bearer '+(session?.access_token||key),'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{}),...over},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(12000)});
 if(!r.ok){const d=await r.json().catch(()=>({}));const e=new Error(d.msg||d.message||d.error_description||'No se pudo completar la solicitud.');e.status=r.status;throw e;}
 return{data:await r.json().catch(()=>null),count:r.headers.get('content-range')?.split('/')[1]};
}
export async function claimAffiliateRef(code,session){
 if(!AFF_REF.test(code||'')||!session?.access_token)return null;
 const {data}=await affRequest('/rest/v1/rpc/zoco_affiliate_claim',{method:'POST',session,body:{p_code:code.toUpperCase()}});return data;
}
export function personalLink(code,origin=location.origin){if(!AFF_REF.test(code||''))throw Error('Código inválido');return origin+'/presenta-zoco?ref='+encodeURIComponent(code.toUpperCase());}
