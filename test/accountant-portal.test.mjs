import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../app/js/accountant-portal.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'');
test('independent accountant account, affiliate creation and signout use no commercial state',async()=>{
 const map=new Map(),ss=new Map(),ls=new Map(),calls=[];
 const storage=m=>({getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)});
 const make=id=>({value:id==='zcp-plan'?'basic':id==='zcp-new'?'5':id==='zcp-month'?'12':'',textContent:'',hidden:false,disabled:false,addEventListener(){},replaceChildren(){},removeAttribute(){},select(){}});
 const doc={getElementById:id=>{if(!map.has(id))map.set(id,make(id));return map.get(id);}};
 const $=id=>doc.getElementById(id);
 const user={id:'fixture-accountant',email:'test@example.invalid',email_confirmed_at:'2027-01-01'};
 const auth={access_token:'fixture',refresh_token:'fixture-r',expires_in:3600,user};
 let enrolled=false,mounted=0,destroyed=0;
 const api=async(path,options={})=>{
  calls.push([path,options.method||'GET']);
  if(path.startsWith('/auth/v1/signup')){assert.equal(options.body.data.zoco_accountant_only,true);return {data:auth};}
  if(path==='/auth/v1/user')return {data:user};
  if(path.includes('zoco_affiliate_profiles')){if(options.method==='POST'){assert.deepEqual(options.body,{public_label:''});enrolled=true;return {data:null};}return {data:enrolled?[{code:'ZC-1234567890ABCDEF'}]:[]};}
  if(path.includes('zoco_affiliate_referrals'))return {data:[],count:'0'};
  if(path.startsWith('/auth/v1/logout'))return {data:null};throw Error('unexpected '+path);
 };
 const fn=new Function('document','sessionStorage','localStorage','location','history','navigator','affRequest','projection','personalLink','money','createAccountingWorkspace',source);
 const {projection,personalLink}=await import('../app/js/affiliate-program.js');
 fn(doc,storage(ss),storage(ls),{hash:'',origin:'https://example.invalid',pathname:'/contador'},{replaceState(){}},{},api,projection,c=>personalLink(c,'https://example.invalid'),String,opts=>{assert.equal(opts.allowOwnerActions,false);assert.equal(opts.getActor(),user.id);mounted++;return{root:{},destroy(){destroyed++;}}});
 await new Promise(r=>setTimeout(r,0));
 assert.equal($('zcp-year').textContent,'19500');
 $('zcp-email').value=user.email;$('zcp-pass').value='not-real-password';
 await $('zcp-form').onsubmit({preventDefault(){},submitter:{value:'signup'}});
 await new Promise(r=>setTimeout(r,0));
 assert.equal(mounted,1);assert.equal($('zcp-account-email').textContent,user.email);
 assert.equal($('zcp-aff-activate').hidden,false);
 await $('zcp-aff-activate').onclick();assert.match($('zcp-aff-link').value,/presenta-zoco\?ref=ZC-1234567890ABCDEF/);
 assert.equal($('zcp-aff-count').textContent,'0');assert.equal(ls.size,0);
 await $('zcp-logout').onclick();assert.equal(destroyed,1);assert.equal(ss.size,0);
 assert.equal($('zcp-auth').hidden,false);assert.equal($('zcp-aff-details').hidden,true);
 assert.equal(calls.some(([path])=>/bootstrap_company|members|company_state/.test(path)),false);
});
test('demo does not read storage or make real authentication or referral calls',async()=>{
 const map=new Map();
 const doc={getElementById:id=>{if(!map.has(id))map.set(id,{value:id==='zcp-plan'?'basic':id==='zcp-new'?'5':id==='zcp-month'?'12':'',hidden:false,addEventListener(){},replaceChildren(){}});return map.get(id);}};
 const fail=()=>{throw Error('demo must not read or write account data');};
 const storage={getItem:fail,setItem:fail,removeItem:fail};
 const fn=new Function('document','sessionStorage','localStorage','location','history','navigator','affRequest','projection','personalLink','money','createAccountingWorkspace',source);
 const {projection}=await import('../app/js/affiliate-program.js');let mounted=0;
 fn(doc,storage,storage,{search:'?demo=1',hash:'',origin:'https://example.invalid',pathname:'/contador'},{},{},fail,projection,fail,String,opts=>{
  assert.equal(opts.demo(),true);assert.equal(opts.getActor(),'');assert.equal(opts.getSession(),null);assert.equal(opts.allowOwnerActions,false);mounted++;return{root:{}};
 });
 await new Promise(r=>setTimeout(r,0));assert.equal(mounted,1);assert.equal(doc.getElementById('zcp-auth').hidden,true);assert.equal(doc.getElementById('zcp-demo').hidden,false);
});
test('demo businesses have isolated, varied accounting data',async()=>{
 const {demoClients,fakeSnapshot}=await import('../app/js/accounting-workspace.js');
 const {operationalTotals,monthBounds}=await import('../app/js/accounting-core.js');
 assert.equal(demoClients.length,5);
 const totals=demoClients.map(c=>{const s=fakeSnapshot(c.company_id,'2027-01');assert.equal(s.company_id,c.company_id);assert(s.sales.length>5&&s.expenses.length>2&&s.purchases.length>1&&s.returns.length>0);return operationalTotals(s,monthBounds('2027-01')).sales;});
 assert.equal(new Set(totals).size,5);
});
