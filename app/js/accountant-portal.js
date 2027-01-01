import {createAccountingWorkspace} from './accounting-workspace.js';
import {affRequest,projection,personalLink} from './affiliate-program.js';
import {money} from './ui.js';
const SESSION='zoco.accountant.session.v1';
const $=id=>document.getElementById(id);
let session=null,workspace=null,busy=false,refreshing=null;
const say=t=>{$('zcp-status').textContent=t;};
const actor=()=>session?.user?.id||'';
const config=()=>({url:globalThis.ZOCO_CONFIG?.supabaseUrl||'',key:globalThis.ZOCO_CONFIG?.supabaseKey||''});
function saved(){try{return JSON.parse(sessionStorage.getItem(SESSION)||'null');}catch{return null;}}
function existing(){try{return JSON.parse(localStorage.getItem('zoco.cloud.session')||'null');}catch{return null;}}
function save(s){session=s;try{sessionStorage.setItem(SESSION,JSON.stringify(s));}catch{}}
function clear(){
 session=null;try{sessionStorage.removeItem(SESSION);}catch{}
 workspace?.destroy();workspace=null;$('zcp-workspace').replaceChildren();$('zcp-account-email').textContent='';
 $('zcp-aff-auth').hidden=true;$('zcp-aff-details').hidden=true;$('zcp-aff-activate').hidden=true;$('zcp-aff-link').value='';$('zcp-aff-preview').removeAttribute('href');$('zcp-aff-count').textContent='—';
 $('zcp-account').hidden=true;$('zcp-auth').hidden=false;$('zcp-welcome').hidden=false;$('zcp-pass').value='';
 $('zcp-use-existing').hidden=!existing()?.access_token;
}
async function verified(candidate){
 if(!candidate?.access_token)throw Error('Inicia sesión.');
 const {data:user}=await affRequest('/auth/v1/user',{session:candidate});
 if(!user?.id||!user.email||!(user.email_confirmed_at||user.confirmed_at))throw Error('Confirma tu correo antes de entrar.');
 return {...candidate,user};
}
async function refresh(force=false){
 if(!session?.access_token)throw Error('Inicia sesión de nuevo.');
 if(!force&&(!session.expires_at||Number(session.expires_at)>Date.now()/1000+90))return;
 if(!session.refresh_token){clear();say('La sesión de ZoCo venció. Vuelve a iniciar sesión.');throw Error('Sesión vencida.');}
 if(refreshing)return refreshing;
 const previous=session;const pending=(async()=>{
  try{
   const {data}=await affRequest('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:previous.refresh_token}});
   if(!data?.access_token||data.user?.id!==previous.user.id)throw Error('Sesión vencida.');
   if(session!==previous)throw Error('La sesión cambió.');
   save({...data,expires_at:data.expires_at||Math.floor(Date.now()/1000)+(data.expires_in||3600)});
  }catch(e){if(session===previous){clear();say('Tu sesión venció o no se pudo renovar. Inicia sesión nuevamente.');}throw e;}
 })();refreshing=pending;try{await pending;}finally{if(refreshing===pending)refreshing=null;}
}
function openWorkspace(){
 $('zcp-account-header').hidden=false;$('zcp-auth').hidden=true;$('zcp-welcome').hidden=true;$('zcp-account').hidden=false;$('zcp-account-email').textContent=session.user.email;
 say('Sesión confirmada. Consulta tus negocios autorizados.');
 workspace?.destroy();
 workspace=createAccountingWorkspace({getSession:()=>session,getActor:actor,config,refreshSession:refresh,allowOwnerActions:false});
 $('zcp-workspace').replaceChildren(workspace.root);
 $('zcp-aff-auth').hidden=false;void loadAffiliate();
}
async function enter(candidate,{shared=false}={}){
 if(shared)candidate={access_token:candidate?.access_token,expires_at:candidate?.expires_at||0,shared:true};
 const checked=await verified(candidate);
 if(!shared&&!checked.expires_at)checked.expires_at=Math.floor(Date.now()/1000)+(checked.expires_in||3600);
 save(checked);$('zcp-pass').value='';openWorkspace();
}
function setBusy(v){busy=v;for(const id of ['zcp-login','zcp-signup','zcp-use-existing'])$(id).disabled=v;}
$('zcp-form').onsubmit=async e=>{
 e.preventDefault();if(busy)return;const signup=e.submitter?.value==='signup',email=$('zcp-email').value.trim(),password=$('zcp-pass').value;
 setBusy(true);say(signup?'Creando acceso gratuito…':'Iniciando sesión…');
 try{
  const path=signup?'/auth/v1/signup?redirect_to='+encodeURIComponent(location.origin+'/contador'):'/auth/v1/token?grant_type=password';
  const {data}=await affRequest(path,{method:'POST',body:{email,password,...(signup?{data:{zoco_accountant_only:true}}:{})}});
  $('zcp-pass').value='';
  if(!data?.access_token){say('Revisa tu correo para confirmar la cuenta. Luego vuelve al acceso de contador.');return;}
  await enter(data);
 }catch(e){say(signup?'No se pudo crear la cuenta. Si ya tienes una, inicia sesión con ese correo.': 'No se pudo acceder. Verifica tu correo, contraseña y conexión.');}finally{setBusy(false);}
};
$('zcp-use-existing').onclick=async()=>{
 if(busy)return;setBusy(true);
 try{await enter(existing(),{shared:true});}catch{say('No se pudo verificar la sesión de ZoCo. Inicia sesión con tu correo y contraseña.');}finally{setBusy(false);}
};
$('zcp-copy').onclick=async()=>{try{await navigator.clipboard.writeText(session.user.email);say('✓ Correo copiado. Envíalo a tus clientes para que te autoricen.');}catch{say('Copia el correo que aparece arriba.');}};
$('zcp-logout').onclick=async()=>{
 const current=session;clear();say('Sesión de contador cerrada.');
 if(current?.access_token&&!current.shared)try{await affRequest('/auth/v1/logout?scope=local',{method:'POST',session:current});}catch{}
};
async function loadAffiliate(){
 const id=actor();if(!id)return;
 $('zcp-aff-status').textContent='Consultando perfil…';$('zcp-aff-activate').hidden=true;$('zcp-aff-details').hidden=true;
 try{
  await refresh();if(id!==actor())return;
  const {data}=await affRequest('/rest/v1/zoco_affiliate_profiles?select=code&limit=1',{session});
  if(id!==actor())return;
  if(!data?.length){$('zcp-aff-status').textContent='Actívalo gratis para obtener tu enlace único. No se publicará tu correo.';$('zcp-aff-activate').hidden=false;return;}
  const link=personalLink(data[0].code);
  $('zcp-aff-link').value=link;$('zcp-aff-preview').href=link;$('zcp-aff-details').hidden=false;
  $('zcp-aff-status').textContent='Tu enlace está listo. Solo los registros atribuidos a tu enlace cuentan como referidos.';
  const result=await affRequest('/rest/v1/zoco_affiliate_referrals?select=created_at&limit=1',{session,prefer:'count=exact'});
  if(id===actor())$('zcp-aff-count').textContent=/^\d+$/.test(result.count||'')?result.count:'0';
 }catch{if(id===actor())$('zcp-aff-status').textContent='No pudimos consultar tu afiliación. Actualiza la página para reintentar.';}
}
$('zcp-aff-activate').onclick=async()=>{
 const id=actor();if(!id)return;
 $('zcp-aff-activate').disabled=true;
 try{await refresh();if(id!==actor())return;await affRequest('/rest/v1/zoco_affiliate_profiles',{method:'POST',session,body:{public_label:''},prefer:'return=minimal'});if(id===actor())await loadAffiliate();}
 catch(e){if(id===actor()){if(e.status===409)await loadAffiliate();else $('zcp-aff-status').textContent='No se pudo activar el perfil. Reintenta.';}}
 finally{$('zcp-aff-activate').disabled=false;}
};
$('zcp-aff-copy').onclick=async()=>{const input=$('zcp-aff-link');try{await navigator.clipboard.writeText(input.value);$('zcp-aff-status').textContent='✓ Enlace copiado.';}catch{input.select();$('zcp-aff-status').textContent='Selecciona y copia el enlace.';}};
function calc(){
 const n=Math.min(1000,Math.max(0,Math.floor(Number($('zcp-new').value)||0))),pro=$('zcp-plan').value==='pro',m=Number($('zcp-month').value);
 const plan=projection({newClients:n,month:12,pro}),row=plan[m-1];
 $('zcp-active').textContent=String(row.active);$('zcp-monthly').textContent=money(row.income);$('zcp-year').textContent=money(plan[11].total);
 $('zcp-assumption').textContent=pro?'Ejemplo: $50 por cliente activo al mes; desde 5 activos, se simulan $100 por cada cliente activo.':'Ejemplo: $50 por cada cliente activo que paga su mensualidad.';
}
for(const id of ['zcp-plan','zcp-new','zcp-month'])$(id).addEventListener('input',calc);calc();
(async()=>{
 if(new URLSearchParams(location.search||'').get('demo')==='1'){
  // Pure fixture mode: no saved sessions, real auth calls or account mutation.
  $('zcp-welcome').hidden=true;$('zcp-auth').hidden=true;$('zcp-account').hidden=false;$('zcp-account-header').hidden=true;$('zcp-aff-auth').hidden=true;$('zcp-status').hidden=true;$('zcp-demo').hidden=false;
  workspace=createAccountingWorkspace({getSession:()=>null,getActor:()=>'',config:()=>({}),demo:()=>true,allowOwnerActions:false});
  $('zcp-workspace').replaceChildren(workspace.root);return;
 }
 const previous=saved();clear();setBusy(true);
 const params=new URLSearchParams(location.hash.slice(1));
 // Read confirmation once; do not store unverified URL credentials or pass them to the POS.
 if(params.has('access_token')||params.has('error')){
  history.replaceState(null,'',location.pathname);
  try{
   if(!params.get('access_token'))throw Error('Enlace de confirmación vencido.');
   await enter({access_token:params.get('access_token'),refresh_token:params.get('refresh_token')||null,expires_in:Number(params.get('expires_in'))||3600});return;
  }catch{say('Confirma tu correo e inicia sesión. Si el enlace venció, vuelve a registrarte.');}
 }else{
  const candidate=previous;
  if(candidate?.access_token){
   try{if(candidate.expires_at&&candidate.expires_at<Date.now()/1000+90&&candidate.refresh_token){session=candidate;await refresh();await enter(session,{shared:!!session.shared});}
   else await enter(candidate,{shared:!!candidate.shared});return;}catch{clear();say('Inicia sesión para consultar tus clientes.');}
  }
 }
})().finally(()=>setBusy(false));
