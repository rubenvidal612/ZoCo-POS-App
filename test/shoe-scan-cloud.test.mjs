import assert from 'node:assert/strict';
import {crearStorage,instalarNavegador} from './helpers/store.mjs';
const st=crearStorage();instalarNavegador({storage:st});
globalThis.location={search:'',hash:'',hostname:'localhost'};
window.ZOCO_CONFIG={supabaseUrl:'https://test.invalid',supabaseKey:'test-key'};
const user={id:'u1',name:'Test',role:'OWNER',active:true};
const base={version:1,currentCompany:'co-test',currentBranch:'b1',company:{id:'co-test',name:'Test',mode:'shoe',theme:'classic'},branches:[{id:'b1',name:'Matriz'}],branchesByMode:{shoe:[{id:'b1',name:'Matriz'}]},superadmin:true,user,users:[user],settings:{},products:[{id:'p1',code:'08',name:'Sandalia Oro',color:'ORO',section:'dama',cost:100,price:280,branchStock:{b1:{'24.5':3}}}],adjustments:[],sales:[],customers:[],coupons:[],returns:[],expenses:[],cashMovements:[],purchases:[],suppliers:[],layaways:[],transfers:[],register:{open:true,opening:0},seq:0,food:{ingredients:[],recipes:[],tables:[],tableOrders:[],reservations:[],stationSettings:{cocina:'Cocina',barra:'Barra'}}};
st.setItem('zoco.pos.v1',JSON.stringify(base));st.setItem('zoco.session',JSON.stringify({userId:user.id,user}));st.setItem('zoco.cloud.session',JSON.stringify({access_token:'mock-session'}));
const {state}=await import('../app/js/store.js');state.superadmin=true;
const {saveShoeScanCloud}=await import('../app/js/sync.js');
let remote={data:structuredClone(base),rev:12},patches=0,conflict=false,lost=false;
globalThis.fetch=async(url,opts={})=>{
 if(String(url).startsWith('/api/state'))return new Response('',{status:404});
 assert(String(url).includes('company_id=eq.co-test'));
 if(opts.method==='PATCH'){patches++;const body=JSON.parse(opts.body);assert(String(url).includes('rev=eq.'+remote.rev));assert.equal(body.rev,remote.rev+1);
  if(conflict){conflict=false;remote.rev++;return Response.json([]);}
  remote={data:body.data,rev:body.rev};if(lost){lost=false;throw Error('network lost');}return Response.json([{rev:remote.rev}]);
 }
 return Response.json([remote]);
};
const args={company:'co-test',branchId:'b1',batchId:'scan1',meta:{},rows:[{code:'08',color:'ORO',size:'24.5'},{code:'08',color:'ORO',size:'24.5'}]};
let r=await saveShoeScanCloud(args);assert.equal(r.ok,true,JSON.stringify(r));assert.equal(remote.data.products[0].branchStock.b1['24.5'],5);assert.equal(state.products[0].branchStock.b1['24.5'],5);
r=await saveShoeScanCloud(args);assert.equal(r.already,true);assert.equal(patches,1);
conflict=true;r=await saveShoeScanCloud({...args,batchId:'scan2'});assert.equal(r.ok,false);assert.equal(remote.data.products[0].branchStock.b1['24.5'],5);
lost=true;r=await saveShoeScanCloud({...args,batchId:'scan3'});assert.equal(r.ok,false);assert.equal(remote.data.products[0].branchStock.b1['24.5'],7);
r=await saveShoeScanCloud({...args,batchId:'scan3'});assert.equal(r.already,true);assert.equal(remote.data.products[0].branchStock.b1['24.5'],7);
st.setItem('zoco.sync.dirty','1');r=await saveShoeScanCloud({...args,batchId:'scan4'});assert.equal(r.ok,false);assert.equal(patches,3);
console.log('Cloud conditional update, stock preservation, duplicate retry, revision conflict, uncertain-response recovery, dirty state blocked: passed');
