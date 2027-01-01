import {AFF_SESSION,affRequest,getAffiliateSession,personalLink} from './affiliate-program.js';
const $=id=>document.getElementById(id),auth=$('auth-block'),profile=$('profile-block'),status=$('portal-status');let session=null;
const say=t=>{status.textContent=t;};
const save=s=>{session=s;localStorage.setItem(AFF_SESSION,JSON.stringify(s));};
function existingApp(){try{return JSON.parse(localStorage.getItem('zoco.cloud.session')||'null')}catch{return null}}
async function load(){
 if(!session?.access_token)return;
 try{
  let {data}=await affRequest('/rest/v1/zoco_affiliate_profiles?select=code,public_label,created_at',{session});
  if(!data?.length){auth.hidden=true;profile.hidden=false;$('enroll-block').hidden=false;$('link-block').hidden=true;say('Crea tu perfil gratuito de afiliado. No se necesita registrar una empresa.');return;}
  const p=data[0];auth.hidden=true;profile.hidden=false;$('enroll-block').hidden=true;$('link-block').hidden=false;
  $('public-name').value=p.public_label||'';$('ref-code').textContent=p.code;
  $('personal-link').value=personalLink(p.code);$('preview-link').href=personalLink(p.code);
  const result=await affRequest('/rest/v1/zoco_affiliate_referrals?select=created_at&limit=1',{session,prefer:'count=exact'});
  $('registered-count').textContent=/^\d+$/.test(result.count||'')?result.count:'0';
  say('Tu enlace personal está listo. Durante la beta no se generan comisiones.');
 }catch(e){if(e.status===401){localStorage.removeItem(AFF_SESSION);session=null;auth.hidden=false;profile.hidden=true;say('Tu sesión venció. Inicia sesión nuevamente.');}else say('No pudimos cargar tu perfil: '+e.message);}
}
$('sign-in').onclick=()=>{$('auth-mode').value='login';$('auth-form').requestSubmit();};
$('sign-up').onclick=()=>{$('auth-mode').value='signup';$('auth-form').requestSubmit();};
$('auth-form').onsubmit=async e=>{
 e.preventDefault();const email=$('email').value.trim(),password=$('password').value,mode=$('auth-mode').value;
 $('sign-in').disabled=$('sign-up').disabled=true;say(mode==='signup'?'Creando cuenta de afiliado…':'Iniciando sesión…');
 try{
  const path=mode==='signup'?'/auth/v1/signup?redirect_to='+encodeURIComponent(location.origin+'/mi-afiliacion'):'/auth/v1/token?grant_type=password';
  const {data}=await affRequest(path,{method:'POST',body:{email,password,...(mode==='signup'?{data:{zoco_affiliate_only:true}}:{})}});
  if(!data?.access_token){say('Revisa tu correo para confirmar tu cuenta. Después vuelve aquí e inicia sesión.');return;}
  save(data);$('password').value='';await load();
 }catch(e){say(e.message);}finally{$('sign-in').disabled=$('sign-up').disabled=false;}
};
$('use-existing').onclick=async()=>{const s=existingApp();if(!s?.access_token){say('No hay una sesión de ZoCo disponible en este navegador. Inicia sesión.');return;}save(s);await load();};
$('enroll').onclick=async()=>{
 $('enroll').disabled=true;
 try{const public_label=$('enroll-name').value.trim();await affRequest('/rest/v1/zoco_affiliate_profiles',{method:'POST',session,body:{public_label},prefer:'return=minimal'});await load();}catch(e){if(e.status===409)await load();else say(e.message);}finally{$('enroll').disabled=false;}
};
$('save-name').onclick=async()=>{try{await affRequest('/rest/v1/zoco_affiliate_profiles?code=eq.'+encodeURIComponent($('ref-code').textContent),{method:'PATCH',session,body:{public_label:$('public-name').value.trim()},prefer:'return=minimal'});say('Nombre público actualizado. Tu enlace sigue siendo el mismo.');}catch(e){say(e.message);}};
$('copy-link').onclick=async()=>{const i=$('personal-link');try{await navigator.clipboard.writeText(i.value);say('✓ Enlace copiado.');}catch{i.select();say('Selecciona y copia el enlace.');}};
$('share-link').onclick=()=>{const u=$('personal-link').value;if(navigator.share)navigator.share({title:'ZoCo POS',text:'Prueba ZoCo para tu negocio',url:u}).catch(()=>{});else window.open('https://wa.me/?text='+encodeURIComponent('Prueba ZoCo POS: '+u),'_blank','noopener');};
$('logout-aff').onclick=()=>{localStorage.removeItem(AFF_SESSION);session=null;profile.hidden=true;auth.hidden=false;$('personal-link').value='';say('Sesión del portal cerrada.');};
(async()=>{
 const params=new URLSearchParams(location.hash.slice(1));const token=params.get('access_token');
 if(token){
  // Only a provider-validated session is stored after following an email confirmation.
  history.replaceState(null,'',location.pathname+location.search);
  try{const candidate={access_token:token,refresh_token:params.get('refresh_token')||null};const {data:user}=await affRequest('/auth/v1/user',{session:candidate});if(user?.id){save({...candidate,user});await load();return;}}catch{say('Correo confirmado. Inicia sesión para continuar.');}
 }
 session=getAffiliateSession();if(session?.access_token)await load();else if(existingApp()?.access_token)$('use-existing').hidden=false;
})();
