/* Private ZoCo pilot: no upload and no inventory changes. */
const SIZE=320, MAX_EDGE=1600, OUT=1080;
function cv(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function imageFromFile(file){
 return new Promise((resolve,reject)=>{
   const url=URL.createObjectURL(file), img=new Image();
   img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};
   img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('No pude abrir esta foto. Usa JPG, PNG o WebP.'));};
   img.src=url;
 });
}
export function whiteBackgroundView(){
 const root=document.createElement('section');
 root.style.cssText='max-width:900px;margin:auto;display:grid;gap:16px;padding:6px 0 24px';
 root.innerHTML=`
   <style>
   .zbg-actions{display:flex;flex-wrap:wrap;gap:10px}.zbg-actions .btn{min-height:48px;flex:1 1 150px;justify-content:center;text-align:center}
   .zbg-preview{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
   .zbg-frame{display:grid;gap:7px;min-width:0;font-weight:700}.zbg-image{width:100%;aspect-ratio:1;display:grid;place-items:center;overflow:hidden;background:#fff;border-radius:12px;border:1px solid #94a3b855;color:#334155;text-align:center;padding:6px;box-sizing:border-box}
   .zbg-image canvas,.zbg-image img{width:100%;height:100%;object-fit:contain;min-width:0}
   @media(max-width:500px){.zbg-preview{gap:8px}.zbg-image{padding:3px}}
   </style>
   <div class="panel" style="padding:18px;display:grid;gap:12px">
    <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span style="font-size:28px">📷</span><div><h2 style="margin:0">Fondos blancos</h2><small style="color:var(--muted)">Prueba privada · Procesamiento en tu celular</small></div></div>
    <p style="margin:0;line-height:1.45">Toma una foto de un zapato o elige una de tu galería. Recorta el fondo y descarga el producto centrado sobre blanco.</p>
    <div class="zbg-actions"><button class="btn orange" id="zbg-camera" type="button">📸 Tomar foto</button><button class="btn ghost" id="zbg-gallery" type="button">🖼 Elegir foto</button></div>
    <input id="zbg-input-camera" type="file" accept="image/*" capture="environment" hidden>
    <input id="zbg-input-gallery" type="file" accept="image/*" hidden>
    <div class="zbg-preview"><div class="zbg-frame">Original<div class="zbg-image" id="zbg-original">Elige una foto</div></div><div class="zbg-frame">Fondo blanco<div class="zbg-image" id="zbg-result">Resultado</div></div></div>
    <div role="status" aria-live="polite" id="zbg-status" style="min-height:24px;line-height:1.4;color:var(--muted)">Sin enviar fotos a servidores. El primer uso descarga el motor y su modelo.</div>
    <div class="zbg-actions"><button class="btn orange" id="zbg-run" type="button" disabled>✨ Quitar fondo</button><button class="btn ghost" id="zbg-download" type="button" disabled>⬇ Descargar foto</button></div>
    <small style="color:var(--muted)">Consejo: fotografía un zapato solo, con buena luz y un fondo que contraste. No se modifica tu inventario. Modelo experimental U²-Net.</small>
    <small style="color:var(--muted)">Motor: ONNX Runtime Web · Modelo U²-Net de Xuebin Qin y colaboradores (<a href="https://github.com/xuebinqin/U-2-Net" target="_blank" rel="noopener noreferrer">modelo y licencia</a>).</small>
   </div>`;
 const q=(s)=>root.querySelector(s), status=q('#zbg-status'), original=q('#zbg-original'), result=q('#zbg-result'), run=q('#zbg-run'), download=q('#zbg-download');
 const camera=q('#zbg-input-camera'), gallery=q('#zbg-input-gallery');
 let selected=null,segWorker=null,white=null,active=true,busy=false,timer=null,token=0;
 function stop(){clearTimeout(timer);timer=null;segWorker?.terminate();segWorker=null;}
 function controls(){run.disabled=busy||!selected;download.disabled=busy||!white;q('#zbg-camera').disabled=busy;q('#zbg-gallery').disabled=busy;}
 function show(t){if(active)status.textContent=t;}
 async function choose(file){
  const seq=++token; if(!file)return; white=null;selected=null;result.textContent='Resultado';original.textContent='Cargando…';busy=true;controls();
  try{if(file.size>20*1024*1024)throw Error('Elige una foto de hasta 20 MB.');
   const image=await imageFromFile(file);if(!active||seq!==token)return;
   const scale=Math.min(1,MAX_EDGE/Math.max(image.naturalWidth,image.naturalHeight));
   const source=cv(Math.max(1,Math.round(image.naturalWidth*scale)),Math.max(1,Math.round(image.naturalHeight*scale)));
   const c=source.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,source.width,source.height);c.drawImage(image,0,0,source.width,source.height);
   selected=source; original.replaceChildren(source);show('Foto cargada. Toca Quitar fondo.');
  }catch(e){if(active&&seq===token){original.textContent='Elige una foto';show(e.message);}}
  finally{if(active&&seq===token){busy=false;controls();}}
 }
 q('#zbg-camera').onclick=()=>camera.click();q('#zbg-gallery').onclick=()=>gallery.click();
 for(const input of [camera,gallery])input.onchange=()=>{const f=input.files?.[0];input.value='';choose(f);};
 function composite(buffer){
  const n=SIZE*SIZE, a=new Uint8ClampedArray(buffer);if(a.length!==n)throw Error('Máscara inválida.');
  let l=SIZE,t=SIZE,r=-1,b=-1,area=0;
  for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)if(a[y*SIZE+x]>95){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);area++;}
  if(area<n*.003||area>n*.985||r<=l||b<=t)throw Error('El recorte no es claro. Prueba una foto con fondo contrastante.');
  const mask=cv(SIZE,SIZE), mc=mask.getContext('2d'), pixels=mc.createImageData(SIZE,SIZE);
  for(let i=0;i<n;i++){pixels.data[i*4]=255;pixels.data[i*4+1]=255;pixels.data[i*4+2]=255;pixels.data[i*4+3]=a[i];}mc.putImageData(pixels,0,0);
  const cut=cv(selected.width,selected.height), cc=cut.getContext('2d');cc.drawImage(selected,0,0);cc.globalCompositeOperation='destination-in';cc.imageSmoothingEnabled=true;cc.drawImage(mask,0,0,cut.width,cut.height);cc.globalCompositeOperation='source-over';
  const pad=5; l=Math.max(0,l-pad);t=Math.max(0,t-pad);r=Math.min(SIZE-1,r+pad);b=Math.min(SIZE-1,b+pad);
  const sx=l*cut.width/SIZE,sy=t*cut.height/SIZE,sw=(r-l+1)*cut.width/SIZE,sh=(b-t+1)*cut.height/SIZE;
  const out=cv(OUT,OUT), oc=out.getContext('2d');oc.fillStyle='#fff';oc.fillRect(0,0,OUT,OUT);
  const ratio=Math.min(OUT*.86/sw,OUT*.86/sh);const dw=sw*ratio,dh=sh*ratio;
  oc.drawImage(cut,sx,sy,sw,sh,(OUT-dw)/2,(OUT-dh)/2,dw,dh);
  return out;
 }
 function finishError(message){stop();busy=false;show('No se pudo quitar el fondo. '+message);controls();}
 run.onclick=()=>{
  if(!selected||busy)return;busy=true;white=null;controls();result.textContent='Procesando…';show('Preparando recorte…');
  try {
    if(!segWorker){
      segWorker=new Worker(new URL('./white-background-worker.js',import.meta.url));
      segWorker.onerror=()=>{if(active){result.textContent='Sin resultado';finishError('Vuelve a intentar con conexión a internet.');}};
      segWorker.onmessage=({data})=>{
       if(!active||!busy)return;
       if(data.type==='progress')return show(data.text);
       clearTimeout(timer);timer=null;
       if(data.type==='error'){result.textContent='Sin resultado';return finishError(data.text);}
       if(data.type==='result'){
        try{white=composite(data.mask);result.replaceChildren(white);busy=false;show('Listo. Revisa el recorte y descarga tu foto.');controls();}
        catch(e){result.textContent='Sin resultado';finishError(e.message);}
       }
      };
    }
    const small=cv(SIZE,SIZE), c=small.getContext('2d',{willReadFrequently:true});c.drawImage(selected,0,0,SIZE,SIZE);const bytes=c.getImageData(0,0,SIZE,SIZE).data;
    timer=setTimeout(()=>{result.textContent='Sin resultado';finishError('El dispositivo tardó demasiado. Intenta de nuevo.');},150000);
    segWorker.postMessage({type:'segment',rgba:bytes.buffer},[bytes.buffer]);
  }catch(e){result.textContent='Sin resultado';finishError(e.message);}
 };
 download.onclick=()=>{if(!white||busy)return;white.toBlob(blob=>{if(!blob||!active)return;const url=URL.createObjectURL(blob), a=document.createElement('a');a.href=url;a.download='zoco-fondo-blanco.jpg';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);},'image/jpeg',.93);};
 controls();return {root,refresh(){},destroy(){active=false;token++;stop();selected=null;white=null;}};
}
