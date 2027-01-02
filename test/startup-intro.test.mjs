import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../app/index.html',import.meta.url),'utf8');
const script=html.match(/<script>\s*(\/\/ El intro es opcional:[\s\S]*?)<\/script>/)[1];
function scenario({reduced=false,reject=false}={}){
 const events={},classes=new Set(),timers=[];let observer;
 const app={children:[]},overlay={classList:{add:n=>classes.add(n)},setAttribute(){}};
 const video={paused:false,hidden:false,addEventListener:(n,cb)=>events[n]=cb,pause(){this.paused=true;},play(){return reject?Promise.reject(new Error('blocked')):Promise.resolve();}};
 const still={hidden:true},skip={addEventListener:(n,cb)=>events.skip=cb};
 const nodes={'zoco-startup':overlay,'zoco-startup-video':video,'zoco-startup-still':still,'zoco-startup-skip':skip,app};
 vm.runInNewContext(script,{document:{getElementById:n=>nodes[n]},window:{matchMedia:()=>({matches:reduced})},MutationObserver:class{constructor(cb){observer=cb}observe(){}disconnect(){}},setTimeout:(cb,ms)=>{timers.push({cb,ms})}});
 return {events,video,still,skip,timers,ready:()=>{app.children.push({});observer();},hidden:()=>classes.has('startup-done')};
}
test('el video termina y la interfaz queda disponible',()=>{const x=scenario();x.ready();assert.equal(x.hidden(),false);x.events.ended();assert.equal(x.hidden(),true);assert.equal(x.video.paused,true)});
test('omitir no oculta la app si todavía no cargó',()=>{const x=scenario();x.events.skip();assert.equal(x.hidden(),false);x.ready();assert.equal(x.hidden(),true);assert.equal(x.still.hidden,false)});
test('reducción de movimiento no carga video; fallo de reproducción no bloquea',async()=>{const x=scenario({reduced:true});assert.equal(x.video.src,undefined);x.ready();assert.equal(x.hidden(),true);const y=scenario({reject:true});y.ready();await Promise.resolve();await Promise.resolve();assert.equal(y.hidden(),true)});
test('el límite de inicio y la desaparición del fondo anterior están presentes',()=>{const x=scenario();x.timers.find(t=>t.ms===9000).cb();assert.equal(x.hidden(),true);const css=readFileSync(new URL('../app/css/app.css',import.meta.url),'utf8');assert.ok(!css.includes('file_0000000045508212abb61c454ec385a8.png'));assert.match(css,/startup-skip/);});
