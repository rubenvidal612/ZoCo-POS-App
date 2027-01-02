import assert from 'node:assert/strict';
import {test} from 'node:test';
const db=new Map();
globalThis.localStorage={getItem:k=>db.get(k)||null,setItem:(k,v)=>db.set(k,String(v)),removeItem:k=>db.delete(k)};
globalThis.window={__ZOCO_DEMO__:true,dispatchEvent(){}};
const {simplePeriodSummary}=await import('../app/js/views-simple.js');
const row=(branchId,date,total,status='done',refunded=0)=>({branchId,date,total,status,refunded});
const local=(y,m,d)=>new Date(y,m-1,d,12).toISOString();
test('year boundary, net sales, cancelled and fully returned excluded, no other branch or future rows',()=>{
 const now=new Date(2027,0,1,13);
 const sales=[
 row('A',local(2027,1,1),50),row('A',local(2027,1,1),20,'done',5),row('A',local(2027,1,1),90,'cancelled'),row('A',local(2027,1,1),80,'returned',80),
 row('A',local(2026,12,31),100),row('A',local(2026,12,30),200),row('B',local(2027,1,1),999),row('A',local(2027,1,2),500),row('A','invalid',700)
 ];
 const result=simplePeriodSummary({sales,currentBranch:'A'},now);
 assert.deepEqual(result,{today:{count:2,total:65},yesterday:{count:1,total:100},month:{count:2,total:65},year:{count:2,total:65}});
 assert.equal(simplePeriodSummary({sales,currentBranch:'B'},now).today.total,999);
});
test('month boundary, year-to-date and empty branch',()=>{
 const now=new Date(2027,1,1,13);
 const sales=[row('A',local(2027,2,1),40),row('A',local(2027,1,31),25),row('A',local(2027,1,5),35),row('A',local(2026,12,31),30),row('A',local(2027,2,2),5)];
 assert.deepEqual(simplePeriodSummary({sales,currentBranch:'A'},now),{today:{count:1,total:40},yesterday:{count:1,total:25},month:{count:1,total:40},year:{count:3,total:100}});
 assert.deepEqual(simplePeriodSummary({sales,currentBranch:'C'},now),Object.fromEntries(['today','yesterday','month','year'].map(k=>[k,{count:0,total:0}])));
});
