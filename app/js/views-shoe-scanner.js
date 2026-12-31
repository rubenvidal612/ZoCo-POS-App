// Private, read-only pilot. OCR runs in the browser; no stock writes or network image transfers.
import {registerCam,dropCam} from './camera.js';
import {findSizeOval} from './shoe-label-vision.js';
import {readShoeWithAi} from './shoe-label-ai.js';
import {normalize,validSize,exactSize,parseShoeLabel,groupScans,reconcilePrintedReadings} from './shoe-label-parser.js';
const CDN='https://cdn.jsdelivr.net/npm/';
let enginePromise;
const loadEngine=()=>enginePromise??=new Promise((resolve,reject)=>{
 const script=document.createElement('script');script.src=CDN+'tesseract.js@6.0.1/dist/tesseract.min.js';
 script.integrity='sha384-r1ru3tcf6FhnCFR4B7pIFG+BhFF9LlFtz/P1y4pblWn3AGs9y3lBx5SKLNf4+rED';script.crossOrigin='anonymous';
 const fail=()=>{clearTimeout(timer);script.remove();enginePromise=null;reject(Error('No se pudo descargar el lector. Revisa la conexión o captura los campos manualmente.'));};
 const timer=setTimeout(fail,30000);script.onerror=fail;script.onload=()=>{clearTimeout(timer);if(window.Tesseract?.createWorker)resolve(window.Tesseract);else fail();};document.head.append(script);
});
function imageFromFile(file){return new Promise((resolve,reject)=>{const img=new Image(),url=URL.createObjectURL(file);img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('No pude abrir la foto. Usa JPG, PNG o WebP.'));};img.src=url;});}
const field=(id,label,placeholder,extra='')=>'<label class="zs-field">'+label+'<input id="'+id+'" placeholder="'+placeholder+'" '+extra+'></label>';
export function shoeScannerView(appState={}){
 const root=document.createElement('section');
 root.style.cssText='max-width:850px;margin:auto;display:grid;gap:14px;padding-bottom:24px';
 root.innerHTML=`
 <style>
 .zs-buttons{display:flex;flex-wrap:wrap;gap:10px}.zs-buttons .btn{flex:1 1 130px;min-height:48px;justify-content:center;text-align:center}.zs-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.zs-field{display:grid;gap:5px;font-size:13px;font-weight:700;min-width:0}.zs-field input,.zs-select{height:48px;box-sizing:border-box;padding:10px;border:1px solid #94a3b888;border-radius:9px;background:var(--surface,#fff);color:var(--text,#111827);width:100%;font:inherit}
 [hidden]{display:none!important}.zs-video-box{position:relative;overflow:hidden;border-radius:14px;background:#101827;isolation:isolate}.zs-video-box video{display:block;width:100%;height:min(32vh,300px);min-height:190px;object-fit:cover}.zs-guide{position:absolute;inset:22% 6%;border:3px solid #19e3a4;border-radius:10px;box-shadow:0 0 0 1000px #0005;pointer-events:none}.zs-guide[data-paused="true"]{border-color:#f59e0b}.zs-video-label{position:absolute;top:7px;left:50%;transform:translateX(-50%);max-width:95%;white-space:nowrap;background:#111827da;color:white;border-radius:8px;padding:5px 9px;font-size:12px;font-weight:700;pointer-events:none}
 .zs-canvas[hidden]{display:none!important}.zs-canvas{width:100%;max-height:420px;object-fit:contain;touch-action:none;border-radius:10px;display:block;background:#111827;cursor:crosshair}.zs-result{display:grid;gap:6px}.zs-item{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;padding:12px;border:1px solid #94a3b844;border-radius:9px;align-items:center}.zs-detail{font-size:13px;color:var(--muted)}
 </style>
 <div class="panel" style="display:grid;gap:12px;padding:16px">
 <div><h2 style="margin:0">📦 Agregar inventario por cámara</h2><small class="zs-detail">Piloto privado · sin códigos de barras · sin modificar existencias</small></div>
 <p style="margin:0">Enciende la cámara y apunta a una sola etiqueta dentro del recuadro. La lectura comienza sola, sin tomar fotos.</p>
 <button type="button" class="btn orange" id="zs-live-start" style="min-height:54px">📷 Abrir cámara y escanear</button>
 <div id="zs-live-panel" hidden>
  <div class="zs-video-box"><video id="zs-video" playsinline autoplay muted></video><div id="zs-guide" class="zs-guide" aria-hidden="true"></div><span class="zs-video-label" id="zs-video-label">Encuadra una etiqueta</span></div>
  <div class="zs-buttons" style="margin-top:10px"><button type="button" class="btn ghost" id="zs-review">Pausar y revisar</button><button type="button" class="btn ghost" id="zs-next" hidden>Escanear otra caja</button><button type="button" class="btn ghost" id="zs-stop">Cerrar cámara</button></div>
 </div>
 <div id="zs-confirm" style="display:grid;gap:9px;padding:12px 0 6px;border-top:1px solid #94a3b844">
 <h3 style="margin:0;font-size:18px">Confirma los datos de esta caja</h3>
 <div class="zs-fields">${field('zs-code','Clave / estilo','Sin leer','maxlength="32" autocomplete="off"')}${field('zs-color','Color','Sin leer','maxlength="64" autocomplete="off"')}${field('zs-size','Talla MX','Sin leer','inputmode="decimal" maxlength="4" autocomplete="off"')}</div>
 <small id="zs-warning" class="zs-detail">Revisa clave, color completo y talla MX.</small>
 <button type="button" class="btn orange" id="zs-add" style="min-height:48px">✓ Confirmar y sumar 1 par</button>
 <button type="button" id="zs-ai" class="btn ghost" disabled style="min-height:44px">✨ Leer con IA</button>
 <small class="zs-detail">IA opcional: consulta solo el recuadro y puede consumir saldo.</small>
 <div id="zs-status" role="status" aria-live="polite" style="line-height:1.4;color:var(--muted);font-size:13px">La primera lectura descarga el lector local.</div>
 <div id="zs-ai-preview" hidden style="display:grid;gap:5px"><small class="zs-detail">Recuadro consultado con IA</small><canvas id="zs-ai-crop" style="width:100%;max-height:130px;object-fit:contain;border-radius:9px;background:#111827"></canvas></div>
 </div>
 <details id="zs-photo-fallback"><summary>Otras opciones: foto o galería</summary><div style="display:grid;gap:10px;margin-top:10px">
 <div class="zs-buttons"><button type="button" class="btn ghost" id="zs-camera">📸 Tomar foto</button><button type="button" class="btn ghost" id="zs-gallery">Elegir foto</button></div>
 <input type="file" id="zs-camera-input" accept="image/*" capture="environment" hidden><input type="file" id="zs-gallery-input" accept="image/*" hidden>
 <canvas id="zs-preview" class="zs-canvas" hidden aria-label="Arrastra para seleccionar la etiqueta"></canvas>
 <div class="zs-buttons"><button type="button" class="btn ghost" id="zs-reset" disabled>Foto completa</button><button type="button" class="btn ghost" id="zs-rotate" disabled>↻ Girar foto</button></div>
 <label class="zs-field">Qué leer <select id="zs-mode" class="zs-select"><option value="label">Etiqueta completa</option><option value="code">Solo clave (recorta clave)</option><option value="color">Solo color (recorta color)</option><option value="size">Solo talla (recorta número)</option><option value="short">Talla abreviada de chancla (4 = 24)</option></select></label>
 <button type="button" id="zs-run" class="btn orange" disabled>🔎 Leer selección</button>
 </div></details>
 <details id="zs-settings"><summary>Configuración de IA y lectura</summary><div style="display:grid;gap:8px;margin-top:10px">
 <button type="button" id="zs-config-ai" class="btn ghost" style="min-height:44px">⚙ Configurar IA del negocio</button>
 <small class="zs-detail">Usa la misma conexión que Asistente IA. Descarga el lote antes de salir.</small>
 <details><summary>Ver texto detectado</summary><pre id="zs-raw" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:200px;overflow:auto">Sin lectura todavía</pre></details>
 </div></details>
 </div>
 <div class="panel" style="display:grid;gap:12px;padding:16px">
 <h3 style="margin:0">Lote de prueba · <span id="zs-count">0 pares</span></h3>
 <div id="zs-list" class="zs-result"><small class="zs-detail">No hay cajas confirmadas todavía.</small></div>
 <div class="zs-buttons"><button type="button" id="zs-undo" class="btn ghost" disabled>Deshacer último</button><button type="button" id="zs-export" class="btn ghost" disabled>Descargar CSV</button></div>
 <small class="zs-detail">La prueba solo cuenta cajas en esta pantalla. No guarda ni altera tu inventario. Descarga el lote antes de salir.</small>
 </div>`;
 const q=id=>root.querySelector('#'+id),canvas=q('zs-preview'),status=q('zs-status'),raw=q('zs-raw'),warning=q('zs-warning');
 const code=q('zs-code'),color=q('zs-color'),size=q('zs-size'),rows=[],video=q('zs-video');
 let image=null,selection=null,drag=null,worker=null,busy=false,active=true,seq=0,rotation=0;
 let stream=null,opening=false,live=false,paused=false,liveTimer=null,pauseRequested=false,lastReading=null,lastKey='',same=0,passes=0;
 let aiBusy=false,aiFrame=null,aiController=null;
 const say=t=>{if(active)status.textContent=t;};
 const controls=()=>{
  const scanning=live&&!paused;for(const id of ['zs-camera','zs-gallery','zs-mode'])q(id).disabled=busy||aiBusy||live||opening;
  q('zs-add').disabled=busy||aiBusy||opening||scanning;for(const f of [code,color,size])f.disabled=scanning||opening||aiBusy;
  for(const id of ['zs-reset','zs-rotate','zs-run'])q(id).disabled=busy||aiBusy||!image||live;
  q('zs-live-start').hidden=live;q('zs-live-start').disabled=opening||busy||aiBusy;q('zs-live-panel').hidden=!live;
  q('zs-review').hidden=paused;q('zs-review').disabled=pauseRequested||aiBusy;q('zs-next').hidden=!paused;q('zs-next').disabled=busy||aiBusy;
  q('zs-ai').disabled=aiBusy||opening||(!image&&!aiFrame&&!(live&&!paused));q('zs-ai').textContent=aiBusy?'Consultando IA…':'✨ Leer con IA';
  q('zs-guide').dataset.paused=String(paused);q('zs-video-label').textContent=paused?'En pausa · confirma los datos':'Encuadra una etiqueta';
 };
 function clearFields(){aiFrame=null;q('zs-ai-preview').hidden=true;code.value=color.value=size.value='';raw.textContent='Sin lectura todavía';warning.textContent='Confirma clave, color completo y talla antes de sumar un par.';}
 function draw(){if(!image)return;const r=rotation%2,iw=r?image.height:image.width,ih=r?image.width:image.height,k=Math.min(1,960/Math.max(iw,ih));canvas.width=Math.round(iw*k);canvas.height=Math.round(ih*k);canvas.hidden=false;const c=canvas.getContext('2d');c.save();c.translate(canvas.width/2,canvas.height/2);c.rotate(rotation*Math.PI/2);c.drawImage(image,-image.width*k/2,-image.height*k/2,image.width*k,image.height*k);c.restore();if(selection){const {x,y,w,h}=selection;c.fillStyle='rgba(0,0,0,.45)';c.beginPath();c.rect(0,0,canvas.width,canvas.height);c.rect(x*canvas.width,y*canvas.height,w*canvas.width,h*canvas.height);c.fill('evenodd');c.strokeStyle='#12dba1';c.lineWidth=4;c.strokeRect(x*canvas.width,y*canvas.height,w*canvas.width,h*canvas.height);}}
 function point(e){const rect=canvas.getBoundingClientRect(); // object-fit is unnecessary at intrinsic size; compensate for letterbox on tall photos.
 const k=Math.min(rect.width/canvas.width,rect.height/canvas.height),w=canvas.width*k,h=canvas.height*k;
 return {x:Math.max(0,Math.min(1,(e.clientX-rect.left-(rect.width-w)/2)/w)),y:Math.max(0,Math.min(1,(e.clientY-rect.top-(rect.height-h)/2)/h))};}
 canvas.onpointerdown=e=>{if(!image||busy)return;drag=point(e);canvas.setPointerCapture(e.pointerId);};
 canvas.onpointermove=e=>{if(!drag)return;const p=point(e);selection={x:Math.min(p.x,drag.x),y:Math.min(p.y,drag.y),w:Math.abs(p.x-drag.x),h:Math.abs(p.y-drag.y)};draw();};
 canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;if(selection&&(selection.w<.025||selection.h<.025))selection=null;draw();};
 q('zs-reset').onclick=()=>{selection=null;draw();};q('zs-rotate').onclick=()=>{rotation=(rotation+1)%4;selection=null;draw();};
 async function choose(file){if(!file||busy||aiBusy)return;if(file.size>20*1024*1024){say('La foto supera 20 MB. Toma una más pequeña.');return;}const token=++seq;try{const img=await imageFromFile(file);if(!active||token!==seq)return;image=img;rotation=0;selection=null;clearFields();q('zs-mode').value='label';draw();say('Selecciona solamente una etiqueta arrastrando el dedo; después toca Leer selección.');controls();}catch(e){say(e.message);}}
 for(const id of ['camera','gallery']){const input=q('zs-'+id+'-input');q('zs-'+id).onclick=()=>{if(!live)input.click();};input.onchange=()=>{const file=input.files?.[0];input.value='';if(!live)choose(file);};}
 function crop(){
  const r=rotation%2,iw=r?image.height:image.width,ih=r?image.width:image.height,a=selection||{x:0,y:0,w:1,h:1};
  // Retain detail from source rather than the downscaled preview.
  const sw=iw*a.w,sh=ih*a.h,k=Math.min(3,1600/Math.max(sw,sh));const out=document.createElement('canvas');out.width=Math.max(1,Math.round(sw*k));out.height=Math.max(1,Math.round(sh*k));const c=out.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,out.width,out.height);c.translate(-a.x*iw*k,-a.y*ih*k);c.translate(iw*k/2,ih*k/2);c.rotate(rotation*Math.PI/2);c.drawImage(image,-image.width*k/2,-image.height*k/2,image.width*k,image.height*k);return out;
 }
 async function getWorker(token){if(worker)return worker;const T=await loadEngine();if(!active||token!==seq)throw Error('Lectura cancelada.');const w=await T.createWorker('eng',1,{workerPath:CDN+'tesseract.js@6.0.1/dist/worker.min.js',corePath:CDN+'tesseract.js-core@6.1.2',logger:m=>{if(active&&busy&&m.status==='recognizing text')say('Leyendo texto… '+Math.round(m.progress*100)+'%');}});if(!active||token!==seq){w.terminate();throw Error('Lectura cancelada.');}worker=w;return w;}
 // Camera scanning uses one asynchronous OCR job at a time. A detected label is
 // a suggestion, never an inventory transaction. After confirmation wait for a
 // deliberate next-box action even if the next physical box has an identical label.
 function stopLive(message='Cámara cerrada.'){
  clearTimeout(liveTimer);liveTimer=null;++seq;opening=false;live=false;paused=false;pauseRequested=false;busy=false;aiController?.abort();aiController=null;aiBusy=false;aiFrame=null;q('zs-ai-preview').hidden=true;
  if(stream)dropCam(stream);stream=null;video.srcObject=null;
  if(worker){worker.terminate();worker=null;}lastReading=null;lastKey='';same=0;passes=0;
  if(active){controls();say(message);}
 }
 function scheduleLive(ms=850){clearTimeout(liveTimer);if(active&&live&&!paused)liveTimer=setTimeout(liveTick,ms);}
 function liveFrame(){
  const vw=video.videoWidth,vh=video.videoHeight,cw=video.clientWidth,ch=video.clientHeight;
  if(!vw||!vh||!cw||!ch)throw Error('Esperando imagen de cámara…');
  // Same central ROI as the guide, translated from object-fit:cover back to source pixels.
  const scale=Math.max(cw/vw,ch/vh),sw=cw*.88/scale,sh=ch*.56/scale,sx=(vw-sw)/2,sy=(vh-sh)/2;
  const k=Math.min(2,1400/Math.max(sw,sh));const out=document.createElement('canvas');out.width=Math.max(1,Math.round(sw*k));out.height=Math.max(1,Math.round(sh*k));
  out.getContext('2d').drawImage(video,sx,sy,sw,sh,0,0,out.width,out.height);return out;
 }
 function showCandidate(reading){
  paused=true;pauseRequested=false;clearTimeout(liveTimer);liveTimer=null;aiFrame=reading?.frame||null;
  const p=reading?.parsed||{code:'',color:'',size:'',format:'Sin lectura clara',warnings:['Completa los datos manualmente.']};
  code.value=p.code;color.value=p.color;size.value=p.size;raw.textContent=reading?.text||'No se detectó texto';
  warning.textContent=p.format+'. '+p.warnings.join(' ');
  say(p.code&&p.color&&p.size?'Etiqueta detectada. Confirma que los tres datos sean correctos.':'Lectura parcial. Corrige o completa los datos, o vuelve a escanear.');
  controls();try{navigator.vibrate?.(70);}catch{}
 }
 // Re-read the same frame, never a later box. The printed numeral often lies
 // inside a circle that Tesseract ignores, so locate the oval and remove its rim.
 function cropFrame(frame,a,pad=0){
  const sx=a.x*frame.width,sy=a.y*frame.height,sw=a.w*frame.width,sh=a.h*frame.height,k=Math.min(3,1100/Math.max(sw,sh));
  const out=document.createElement('canvas');out.width=Math.max(1,Math.round(sw*k)+pad*2);out.height=Math.max(1,Math.round(sh*k)+pad*2);
  const c=out.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,out.width,out.height);c.drawImage(frame,sx,sy,sw,sh,pad,pad,sw*k,sh*k);return out;
 }
 function sizeInterior(frame){
  try{
   const scaled=document.createElement('canvas'),k=Math.min(1,600/Math.max(frame.width,frame.height));scaled.width=Math.round(frame.width*k);scaled.height=Math.round(frame.height*k);
   const c=scaled.getContext('2d',{willReadFrequently:true});c.drawImage(frame,0,0,scaled.width,scaled.height);
   const bbox=findSizeOval(c.getImageData(0,0,scaled.width,scaled.height).data,scaled.width,scaled.height);
   if(!bbox)return null;
   return cropFrame(frame,{x:bbox.x+.09*bbox.w,y:bbox.y+.16*bbox.h,w:.82*bbox.w,h:.68*bbox.h},16);
  }catch{return null;}
 }
 async function readLabel(w,frame,psm){
  const settings={tessedit_pageseg_mode:psm,tessedit_char_whitelist:'',preserve_interword_spaces:'1'};
  await w.setParameters(settings);const {data}=await w.recognize(frame);let parsed=parseShoeLabel(data.text),extra='';
  // Only use the oval/left-label method on this known printed template, not
  // international size tables, labels with multiple boxes, or handwritten text.
  const printed=parsed.format==='Estilo impreso'&&/\bBASE\b/i.test(data.text)&&! /\b(?:MEX|USA|EURO)\b/i.test(data.text);
  if(printed){
   // Read the left-hand label independently even when OCR found all three fields.
   // The full-frame reading sometimes duplicates a printed digit (07 -> 077).
   const leftFrame=cropFrame(frame,{x:0,y:0,w:.65,h:1},8);
   await w.setParameters({...settings,tessedit_pageseg_mode:'6'});
   const {data:left}=await w.recognize(leftFrame);const l=parseShoeLabel(left.text);
   extra+='\nLectura izquierda: '+left.text;
   let third=null;
   if(l.format==='Estilo impreso'&&((parsed.code&&l.code&&parsed.code!==l.code)||(parsed.color&&l.color&&parsed.color!==l.color))){
    await w.setParameters({...settings,tessedit_pageseg_mode:'11'});
    const {data:check}=await w.recognize(leftFrame);third=parseShoeLabel(check.text);extra+='\nVerificación izquierda: '+check.text;
   }
   parsed=reconcilePrintedReadings(parsed,l,third);
   const interior=sizeInterior(frame);
   if(interior){
    await w.setParameters({...settings,tessedit_pageseg_mode:'7',tessedit_char_whitelist:'0123456789.'});
    let second=(await w.recognize(interior)).data,v=exactSize(second.text);
    if(!v){await w.setParameters({...settings,tessedit_pageseg_mode:'11',tessedit_char_whitelist:'0123456789.'});second=(await w.recognize(interior)).data;v=exactSize(second.text);}
    extra+='\nNúmero en círculo: '+second.text;
    if(v){if(parsed.size&&parsed.size!==v){parsed.size='';parsed.warnings.push('Las dos lecturas de talla no coinciden. Confirma el número del círculo.');}else parsed.size=v;}
   }
  }
  if(parsed.code&&parsed.color&&parsed.size)parsed.warnings=parsed.warnings.filter(t=>!t.startsWith('Completa o corrige los campos'));
  return {data:{...data,text:data.text+extra},parsed};
 }
 async function liveTick(){
  if(!active||!live||paused||busy||aiBusy)return;
  if(!stream?.getTracks().some(t=>t.readyState==='live')){stopLive('La cámara se detuvo. Puedes abrirla de nuevo.');return;}
  if(video.readyState<2||!video.videoWidth){scheduleLive(500);return;}
  busy=true;controls();const token=++seq;let timer,reading=null,err=null;
  try{
   const frame=liveFrame();say('Leyendo la etiqueta… Mantén la cámara quieta.');
   const task=(async()=>{const w=await getWorker(token);return readLabel(w,frame,passes%2===0?'11':'6');})();
   const {data,parsed}=await Promise.race([task,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('La lectura tardó demasiado. Cierra y vuelve a abrir la cámara.')),110000);})]);
   if(!active||token!==seq||!live)return;
   const p=parsed;reading={parsed:p,text:data.text,confidence:data.confidence,frame};
   const score=Number(!!p.code)+Number(!!p.color)+Number(!!p.size);
   if(!lastReading || score>=lastReading.score){lastReading={...reading,score};}
   const key=JSON.stringify([p.code,p.color,p.size]);same=key===lastKey?same+1:1;lastKey=key;passes++;
   // Always review; accept complete candidate immediately, or stable partial after repeated readings.
   if(pauseRequested||score===3||(score>=2&&same>=2)||(passes>=5&&lastReading.score>=1)){showCandidate(pauseRequested?lastReading:score===3?reading:lastReading);}
   else say('Mantén una sola etiqueta centrada. Buscando clave, color y talla…');
  }catch(e){if(active&&token===seq&&live){err=e;++seq;worker?.terminate();worker=null;busy=false;paused=true;pauseRequested=false;controls();say(e.message||'No se pudo leer. Revisa manualmente o vuelve a escanear.');}}
  finally{clearTimeout(timer);if(active&&token===seq){busy=false;controls();if(live&&!paused&&!err)scheduleLive();}}
 }
 async function startLive(){
  if(!active||live||opening||busy||aiBusy)return;
  if(!navigator.mediaDevices?.getUserMedia){say('Este navegador no permite cámara en vivo. Abre ZoCo en Chrome o usa foto/galería.');return;}
  opening=true;clearFields();image=null;canvas.hidden=true;selection=null;q('zs-photo-fallback').open=false;controls();say('Permite el acceso a la cámara trasera.');
  const token=++seq;
  try{
   const candidate=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
   if(!active||token!==seq){dropCam(candidate);return;}
   stream=registerCam(candidate);live=true;paused=false;opening=false;video.srcObject=stream;controls();
   await video.play();if(!active||token!==seq||!live)return;
   say('Cámara abierta. Coloca una sola etiqueta dentro del recuadro.');scheduleLive(300);
  }catch(e){if(active&&token===seq)stopLive(e?.name==='NotAllowedError'?'Permiso de cámara denegado. Actívalo en el navegador y vuelve a intentar.':'No pude abrir la cámara. Intenta nuevamente o usa la galería.');}
 }
 function nextLive(){if(!live||busy||aiBusy)return;clearFields();paused=false;pauseRequested=false;lastReading=null;lastKey='';same=0;passes=0;controls();say('Apunta a la siguiente caja dentro del recuadro.');scheduleLive(400);}
 q('zs-live-start').onclick=startLive;
 q('zs-stop').onclick=()=>stopLive();
 q('zs-next').onclick=nextLive;
 q('zs-review').onclick=()=>{if(!live||paused)return;if(busy){pauseRequested=true;controls();say('Terminando lectura para revisar…');}else showCandidate(lastReading);};
 const onHidden=()=>{if(document.visibilityState==='hidden'&&(live||opening))stopLive('Cámara cerrada al salir de la pantalla.');};
 document.addEventListener('visibilitychange',onHidden);
 async function recognize(){
  if(!image||busy||aiBusy||live)return;const token=++seq;busy=true;controls();say('Preparando lector local…');let timer;
  const task=async()=>{const w=await getWorker(token),mode=q('zs-mode').value;if(mode==='label')return {...await readLabel(w,crop(),'11'),mode};await w.setParameters({tessedit_pageseg_mode:mode==='label'?'11':'7',tessedit_char_whitelist:mode==='size'||mode==='short'?'0123456789.':mode==='code'?'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-':'',preserve_interword_spaces:'1'});const {data}=await w.recognize(crop());return {data,mode};};
  try{const {data,mode,parsed}=await Promise.race([task(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('La lectura tardó demasiado. Recorta una etiqueta más pequeña o escribe los datos.')),110000);})]);if(!active||token!==seq)return;raw.textContent=data.text||'No se detectó texto';
   if(mode==='label'){const p=parsed||parseShoeLabel(data.text);code.value=p.code;color.value=p.color;size.value=p.size;warning.textContent=p.format+'. '+p.warnings.join(' ');}
   else{const t=normalize(data.text).replace(/\n/g,' ').trim();if(mode==='size'){const v=exactSize(t);if(v)size.value=v;else warning.textContent='No se reconoció la talla. Escríbela o recorta otra vez.';}
    else if(mode==='short'){if(/^\d$/.test(t))size.value=String(20+Number(t));else warning.textContent='No se reconoció una talla abreviada.';}
    else if(mode==='code'){if(/^[A-Z0-9][A-Z0-9-]{0,31}$/.test(t))code.value=t;else warning.textContent='La clave necesita revisión.';}
    else if(mode==='color'){if(/^[A-Z][A-Z -]{1,63}$/.test(t))color.value=t;else warning.textContent='El color necesita revisión.';}}
   say('Lectura terminada. Revisa los campos antes de contar la caja. '+(data.confidence<70?'La lectura es poco clara; corrige los datos.':''));
  }catch(e){if(active&&token===seq){++seq;worker?.terminate();worker=null;busy=false;say(e.message||'No pude leer la etiqueta. Escribe los datos manualmente.');controls();}}finally{clearTimeout(timer);if(active&&token===seq){busy=false;controls();}}
 }
 // The IA call is only triggered by this explicit button. Freeze/capture one
 // ROI, interrupt the free OCR loop, and never send a whole camera stream.
 async function recognizeWithAi(){
  if(!active||aiBusy||opening||!appState.superadmin)return;
  let frame;try{frame=paused&&aiFrame?aiFrame:live?liveFrame():image?crop():null;}catch(e){say('Mantén la etiqueta en el recuadro y espera a que la cámara esté lista.');return;}
  if(!frame){say('Primero encuadra una etiqueta o elige una foto.');return;}
  clearTimeout(liveTimer);liveTimer=null;const token=++seq;
  worker?.terminate();worker=null;busy=false;pauseRequested=false;if(live)paused=true;aiFrame=frame;
  const tenant=appState.currentCompany||'default',settings={...appState.settings};
  aiBusy=true;const controller=new AbortController();aiController=controller;controls();
  say('Verificando tu conexión de IA…');const timeout=setTimeout(()=>controller.abort(),45000);
  try{
   const thumb=q('zs-ai-crop'),scale=Math.min(1,500/Math.max(frame.width,frame.height));thumb.width=Math.max(1,Math.round(frame.width*scale));thumb.height=Math.max(1,Math.round(frame.height*scale));thumb.getContext('2d').drawImage(frame,0,0,thumb.width,thumb.height);q('zs-ai-preview').hidden=false;
   const p=await readShoeWithAi({frame,settings,company:tenant,signal:controller.signal,isCurrent:()=>active&&token===seq&&appState.superadmin&&(appState.currentCompany||'default')===tenant,onProvider:name=>say('Consultando la etiqueta con '+name+'…')});
   if(!active||token!==seq)return;
   code.value=p.code;color.value=p.color;size.value=p.size;warning.textContent='Sugerencia de '+p.provider+'. '+p.warnings.join(' ')+' Revisa los datos antes de sumar un par.';
   raw.textContent='Lectura IA: '+JSON.stringify({code:p.code||null,color:p.color||null,size:p.size||null},null,2);
   say('Lectura con IA terminada. Confirma los datos; aún no se agregó ningún par.');
  }catch(e){if(active&&token===seq)say(controller.signal.aborted?'Lectura interrumpida. No se reintenta automáticamente. Revisa los datos antes de solicitar otra lectura.':e.message||'No pude leer con IA. Puedes corregir los campos manualmente.');}
  finally{clearTimeout(timeout);if(active&&token===seq){aiBusy=false;aiController=null;controls();}}
 }
 q('zs-ai').onclick=recognizeWithAi;
 q('zs-config-ai').onclick=()=>{if(aiBusy){say('Espera a que termine la consulta.');return;}if(rows.length){say('Primero descarga el lote temporal en CSV. Al abrir la configuración saldrás de esta pantalla.');q('zs-export').scrollIntoView?.({block:'center'});return;}location.hash='#/ia-conectar';};
 q('zs-run').onclick=recognize;
 function paint(){const grouped=groupScans(rows);q('zs-count').textContent=rows.length+' '+(rows.length===1?'par':'pares');const list=q('zs-list');list.replaceChildren();if(!rows.length){const empty=document.createElement('small');empty.className='zs-detail';empty.textContent='No hay cajas confirmadas todavía.';list.append(empty);}else for(const row of grouped){const div=document.createElement('div');div.className='zs-item';const a=document.createElement('strong'),b=document.createElement('span');a.textContent=row.code+' · '+row.color+' · MX '+row.size;b.textContent=row.quantity+' '+(row.quantity===1?'par':'pares');div.append(a,b);list.append(div);}q('zs-undo').disabled=q('zs-export').disabled=!rows.length;}
 q('zs-add').onclick=()=>{if(busy||aiBusy||opening||(live&&!paused))return;const c=normalize(code.value),co=normalize(color.value),s=normalize(size.value);if(!/^[A-Z0-9][A-Z0-9-]{0,31}$/.test(c)||!/[A-Z]/.test(co)||co.length>64||!validSize(s)){warning.textContent='Revisa clave, color y talla mexicana (10 a 35, con medios números).';return;}rows.push({code:c,color:co,size:String(Number(s))});paint();clearFields();image=null;selection=null;canvas.hidden=true;if(live){paused=true;lastReading=null;lastKey='';same=0;passes=0;}controls();say(live?'Se agregó 1 par. Cambia de caja y toca Escanear otra caja.':'Se agregó 1 par al lote de prueba. Abre la cámara o elige otra foto.');try{navigator.vibrate?.(70);}catch{}};
 q('zs-undo').onclick=()=>{rows.pop();paint();};
 q('zs-export').onclick=()=>{const quote=x=>'"'+String(x).replace(/^[=+\-@]/,"'$&").replace(/"/g,'""')+'"';const csv='\uFEFFClave,Color,Talla MX,Cantidad\r\n'+groupScans(rows).map(r=>[r.code,r.color,r.size,r.quantity].map(quote).join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='zoco-lote-prueba.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 controls();return {root,refresh(){},destroy(){active=false;stopLive();document.removeEventListener('visibilitychange',onHidden);image=null;}};
}

