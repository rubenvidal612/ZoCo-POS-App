import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read = p => readFileSync(new URL('../'+p, import.meta.url),'utf8');
test('pilot is a guarded superadmin route and menu, with offline shell updated',()=>{
 const app=read('app/js/app.js');
 assert.match(app, /id:'fondos-blancos',label:'Fondos blancos'.*super:true/);
 assert.match(app, /'fondos-blancos': \(\) => state\.superadmin \? whiteBackgroundView\(\) : soonView\('Sin permiso'\)/);
 assert.match(read('app/sw.js'), /white-background-worker\.js/);
 assert.match(read('app/index.html'), /app\.js\?v=2\.93\.22/);
});
test('worker normalizes RGB to model input, validates digest and emits a transferable mask', async()=>{
 const src=read('app/js/white-background-worker.js'),n=320*320,events=[];
 const model=new ArrayBuffer(1),hash=Buffer.from('309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8','hex');
 let ran=0,disposed=false;
 const self={ort:{env:{wasm:{}},InferenceSession:{create:async()=>({inputNames:['input'],outputNames:['out'],run:async(input)=>{ran++;assert.equal(input.input.data.length,n*3);assert.deepEqual(Array.from(input.input.dims),[1,3,320,320]);const out=new Float32Array(n);out.fill(1,n/2);return {out:{data:out,dispose(){disposed=true;}}};}})},Tensor:class{constructor(type,data,dims){this.data=data;this.dims=dims;}}}};
 const context={self,importScripts(){},fetch:async()=>({ok:true,arrayBuffer:async()=>model}),crypto:{subtle:{digest:async()=>hash.buffer.slice(hash.byteOffset,hash.byteOffset+hash.byteLength)}},AbortSignal,ArrayBuffer,Float32Array,Uint8Array,Uint8ClampedArray,postMessage:(m)=>events.push(m)};
 vm.runInNewContext(src,context);
 await self.onmessage({data:{type:'segment',rgba:new Uint8ClampedArray(n*4).fill(255).buffer}});
 assert.equal(ran,1);assert.equal(disposed,true);
 const result=events.find(m=>m.type==='result');assert.ok(result);const a=new Uint8Array(result.mask);assert.equal(a[0],0);assert.equal(a[n-1],255);
});
test('view never uploads a photo, keeps explicit download and cleans up worker',()=>{
 const s=read('app/js/views-white-background.js');
 assert.doesNotMatch(s,/fetch\(|XMLHttpRequest|\/api\//);
 assert.match(s,/capture="environment"/);assert.match(s,/destination-in/);assert.match(s,/fillStyle='#fff'/);assert.match(s,/zoco-fondo-blanco\.jpg/);assert.match(s,/segWorker\?\.terminate\(\)/);
});
