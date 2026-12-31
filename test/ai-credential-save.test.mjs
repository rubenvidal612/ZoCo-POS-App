import test from 'node:test';
import assert from 'node:assert/strict';
import {saveVerifiedAiCredential} from '../app/js/ai-credential-save.js';
test('save refreshes stale session, retries only 401 before write and requires verified server metadata',async()=>{
 let token='old',calls=0,renews=0;
 const args={company:'ramber',provider:'gemini',key:'fixture',session:()=>({user:{id:'owner'},access_token:token}),refresh:async()=>{renews++;token='new';return 'ready'},request:async(url,opts)=>{
   calls++;assert.equal(url,'/api/secret?c=ramber');assert.equal(JSON.parse(opts.body).key,'fixture');
   if(calls===1)return new Response('',{status:401});
   assert.equal(opts.headers.Authorization,'Bearer new');
   return Response.json({ok:true,verified:true,hasKey:true,provider:'gemini'});
 }};
 assert.equal((await saveVerifiedAiCredential(args)).verified,true);assert.equal(calls,2);assert.equal(renews,1);
 await assert.rejects(saveVerifiedAiCredential({...args,request:async()=>Response.json({ok:true,hasKey:true})}),/no confirmó/);
 let sent=false;await assert.rejects(saveVerifiedAiCredential({...args,session:()=>null,request:async()=>{sent=true;}}),/no está activa/);assert.equal(sent,false);
});
test('does not retry a non-auth error or save to a different actor',async()=>{
 let calls=0;
 const args={company:'ramber',provider:'gemini',key:'fixture',session:()=>({user:{id:'one'},access_token:'x'}),refresh:async()=>{throw Error('unexpected refresh')},request:async()=>{calls++;return Response.json({error:'no confirmado'},{status:503})}};
 await assert.rejects(saveVerifiedAiCredential(args),/no confirmado/);assert.equal(calls,1);
});
