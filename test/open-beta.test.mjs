import assert from 'node:assert/strict';
import {test} from 'node:test';
const db=new Map();globalThis.localStorage={getItem:k=>db.get(k)||null,setItem:(k,v)=>db.set(k,String(v)),removeItem:k=>db.delete(k)};
globalThis.window={__ZOCO_DEMO__:true,dispatchEvent(){}};
const {state,isBetaFree,setBetaFree,planUsage,canAdd,OPEN_BETA}=await import('../app/js/store.js');
test('open beta respects legacy preferences without billing or applying branch limits',()=>{
 assert.equal(OPEN_BETA,true);
 state.company={name:'Demo',plan:'esencial'};
 state.settings={betaFree:false};
 state.branches=Array.from({length:12},(_,i)=>({id:'b'+i}));
 assert.equal(isBetaFree(),true);
 assert.equal(planUsage().free,true);
 assert.equal(planUsage().overLimit,false);
 assert.equal(canAdd('branch').ok,true);
 assert.equal(setBetaFree(false),true);
 assert.equal(state.settings.betaFree,false); // no legacy record changed
 assert.equal(state.branches.length,12);
});
