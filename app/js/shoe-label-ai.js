// A single explicitly requested image read; no conversation, tools, inventory or automatic retries.
import {normalize,exactSize} from './shoe-label-parser.js';
import {isCloudSessionExpiring,refreshAiSession} from './ai-session.js';
const DEFAULTS={gemini:'gemini-3.5-flash-lite',openai:'gpt-6-luna',anthropic:'claude-haiku-5-5'};
const NAMES={gemini:'Gemini',openai:'OpenAI',anthropic:'Claude'};
const session=()=>{try{return JSON.parse(localStorage.getItem('zoco.cloud.session')||'null');}catch{return null;}};
const auth=s=>s?.access_token?{Authorization:'Bearer '+s.access_token}:{};
export function parseAiLabel(text){
 let raw=String(text??'').trim();
 if(/^\x60\x60\x60(?:json)?\s*/i.test(raw))raw=raw.replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,'');
 let data;try{data=JSON.parse(raw);}catch{throw Error('La IA no devolvió datos claros. Confirma manualmente la etiqueta.');}
 if(!data||Array.isArray(data)||typeof data!=='object')throw Error('La IA no devolvió una etiqueta válida.');
 const c=typeof data.code==='string'?normalize(data.code):'',co=typeof data.color==='string'?normalize(data.color):'',s=typeof data.size==='string'||typeof data.size==='number'?exactSize(data.size):'';
 const code=/^[A-Z0-9][A-Z0-9-]{0,31}$/.test(c)&&/\d/.test(c)?c:'';
 const color=/^[A-Z][A-Z \-/]{0,63}$/.test(co)&&!['NULL','NULO','DESCONOCIDO','NO LEGIBLE','NO SE LEE','ILEGIBLE','SIN LEER'].includes(co)?co:'';
 if(!code&&!color&&!s)throw Error('La IA no distinguió los datos de una sola caja. Intenta con una etiqueta más clara o escríbelos.');
 return {code,color,size:s,format:'Lectura con IA',warnings:(!code||!color||!s)?['Completa los datos que faltan.']:[]};
}
export function encodeLabelFrame(frame){
 if(!frame?.width||!frame?.height)throw Error('No hay una etiqueta encuadrada.');
 const c=document.createElement('canvas'),k=Math.min(1,1152/Math.max(frame.width,frame.height));
 c.width=Math.max(1,Math.round(frame.width*k));c.height=Math.max(1,Math.round(frame.height*k));c.getContext('2d').drawImage(frame,0,0,c.width,c.height);
 const data=c.toDataURL('image/jpeg',.82);
 if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(data)||data.length>1200000)throw Error('No pude preparar una sola etiqueta para la IA.');
 return data;
}
export async function readShoeWithAi({frame,settings,company,isCurrent=()=>true,signal,fetchFn=fetch,getSession=session,renew=refreshAiSession,expiring=isCloudSessionExpiring,onProvider=()=>{}}){
 const data=encodeLabelFrame(frame),tenant=company,initial=getSession(),actor=initial?.user?.id;
 const assertCurrent=()=>{if(signal?.aborted||!isCurrent()||getSession()?.user?.id!==actor)throw Error('La lectura se canceló o cambió la sesión.');};
 assertCurrent();
 const localKey=String(settings?.aiKey||'').trim();
 let provider=String(settings?.aiProvider||'').toLowerCase(),key=localKey;
 if(!localKey){
  if(!initial?.access_token||!actor)throw Error('Inicia sesión y configura tu proveedor en Asistente IA.');
  if(expiring()){const refreshed=await renew(initial.access_token);if(refreshed!=='ready')throw Error('Renueva tu sesión de ZoCo para usar la llave guardada.');assertCurrent();}
  const metadata=()=>fetchFn('/api/secret?c='+encodeURIComponent(tenant),{headers:auth(getSession()),cache:'no-store',signal});
  let res=await metadata();assertCurrent();
  if(res.status===401){const token=getSession()?.access_token;const refreshed=await renew(token);if(refreshed!=='ready')throw Error('Renueva tu sesión de ZoCo para usar la llave guardada.');assertCurrent();res=await metadata();assertCurrent();}
  if(!res.ok)throw Error('No pude verificar la conexión de IA de este negocio. Revisa Asistente IA.');
  const j=await res.json();assertCurrent();
  if(!j.ok||!j.hasKey)throw Error('No hay una API key guardada. Configúrala en Asistente IA.');
  provider=String(j.provider||'').toLowerCase();key='';
 }
 if(!Object.hasOwn(DEFAULTS,provider))throw Error('La conexión elegida no admite fotos en ZoCo. Elige Gemini, OpenAI o Claude en Asistente IA.');
 const model=String(settings?.aiProvider===provider&&settings?.aiModel?settings.aiModel:DEFAULTS[provider]);
 if(!/^[a-zA-Z0-9_.:/-]{1,120}$/.test(model)||model.includes('..'))throw Error('Selecciona un modelo de IA válido en Asistente IA.');
 assertCurrent();onProvider(NAMES[provider]);
 // Never retry this paid/provider request automatically, even on timeout.
 const response=await fetchFn('/api/ai',{method:'POST',headers:{'Content-Type':'application/json',...auth(getSession())},cache:'no-store',signal,body:JSON.stringify({purpose:'shoe-label',provider,key,model,company:tenant,images:[data]})});
 const j=await response.json().catch(()=>({}));assertCurrent();if(!response.ok||j.error)throw Error(j.error||'La IA no pudo responder. Revisa tu conexión o captura los datos.');
 return {...parseAiLabel(j.text),provider:NAMES[provider]};
}
