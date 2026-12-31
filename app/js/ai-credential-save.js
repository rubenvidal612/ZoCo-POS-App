// Persist official providers only after the server confirms its encrypted record.
// Test calls never store credentials; no silent local-only fallback.
export async function saveVerifiedAiCredential({company,provider,key,session,refresh,expiring=()=>false,valid=()=>true,request=fetch}){
 const initial=session(),actor=initial?.user?.id;
 if(!initial?.access_token||!actor)throw Error('Tu sesión de ZoCo no está activa. No se guardó la llave; vuelve a iniciar sesión y guárdala.');
 const assertSession=()=>{if(!valid()||session()?.user?.id!==actor)throw Error('Cambió la sesión o el negocio. No se confirmó el guardado.');};
 async function renew(token){const result=await refresh(token);assertSession();if(result!=='ready'&&!(result==='changed'&&session()?.access_token!==token))throw Error('Tu sesión venció. No se guardó la llave; vuelve a iniciar sesión.');}
 const send=()=>request('/api/secret?c='+encodeURIComponent(company),{method:'POST',headers:{Authorization:'Bearer '+session().access_token,'Content-Type':'application/json'},body:JSON.stringify({provider,key}),cache:'no-store'});
 assertSession();if(expiring())await renew(initial.access_token);
 let res=await send();assertSession();
 // A 401 occurs before the secret endpoint writes. Refresh exactly once.
 if(res.status===401){await renew(session().access_token);res=await send();assertSession();}
 let j;try{j=await res.json();}catch{throw Error('No se pudo confirmar el guardado en el servidor. Conserva la llave en el formulario y reintenta.');}
 if(!res.ok||!j.ok||!j.verified||!j.hasKey||j.provider!==provider)throw Error(j.error||'El servidor no confirmó el guardado. Conserva la llave y vuelve a intentar.');
 return j;
}
