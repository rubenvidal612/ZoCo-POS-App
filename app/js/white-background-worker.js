/* ZoCo white-background pilot. The image stays in this browser worker. */
const SIZE = 320;
const ORT_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const MODEL_URL = 'https://huggingface.co/edgetools/u2netp/resolve/main/u2netp.onnx';
const MODEL_SHA = '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8';
let sessionPromise;
async function modelSession() {
  if (!sessionPromise) sessionPromise = (async () => {
    postMessage({type:'progress', text:'Preparando el motor local…'});
    importScripts(ORT_BASE + 'ort.wasm.min.js');
    self.ort.env.wasm.numThreads = 1;
    self.ort.env.wasm.wasmPaths = ORT_BASE;
    postMessage({type:'progress', text:'Descargando el modelo ligero por primera vez…'});
    const response = await fetch(MODEL_URL, { credentials:'omit', signal:AbortSignal.timeout(60000) });
    if (!response.ok) throw Error('No se pudo descargar el modelo.');
    const bytes = await response.arrayBuffer();
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n=>n.toString(16).padStart(2,'0')).join('');
    if (digest !== MODEL_SHA) throw Error('La integridad del modelo no coincide.');
    return self.ort.InferenceSession.create(bytes, {executionProviders:['wasm'], graphOptimizationLevel:'all'});
  })().catch(e => {sessionPromise = null; throw e;});
  return sessionPromise;
}
self.onmessage = async ({data}) => {
  if (data?.type !== 'segment') return;
  try {
    const session = await modelSession();
    postMessage({type:'progress',text:'Detectando el zapato en este dispositivo…'});
    const rgba = new Uint8ClampedArray(data.rgba), n=SIZE*SIZE;
    if (rgba.length !== n*4) throw Error('Imagen inválida.');
    let max=1;
    for(let i=0;i<n;i++) max=Math.max(max,rgba[i*4],rgba[i*4+1],rgba[i*4+2]);
    const input=new Float32Array(n*3), mean=[.485,.456,.406], std=[.229,.224,.225];
    for(let c=0;c<3;c++) for(let i=0;i<n;i++) input[c*n+i]=(rgba[i*4+c]/max-mean[c])/std[c];
    const outputs = await session.run({[session.inputNames[0]]:new self.ort.Tensor('float32',input,[1,3,SIZE,SIZE])});
    const raw=outputs[session.outputNames[0]]?.data;
    if(!raw||raw.length!==n) throw Error('El motor no devolvió un recorte válido.');
    let lo=Infinity,hi=-Infinity;
    for(const x of raw){if(!Number.isFinite(x))throw Error('Recorte inválido.'); lo=Math.min(lo,x);hi=Math.max(hi,x);}
    if(hi-lo<1e-5)throw Error('No se pudo distinguir el producto del fondo.');
    const mask=new Uint8ClampedArray(n);
    for(let i=0;i<n;i++){const z=(raw[i]-lo)/(hi-lo);mask[i]=Math.round(255*Math.max(0,Math.min(1,(z-.045)/.91)));}
    for(const t of Object.values(outputs))t.dispose?.();
    postMessage({type:'result',mask:mask.buffer},[mask.buffer]);
  } catch(e) {postMessage({type:'error',text:String(e?.message||e).slice(0,240)});}
};