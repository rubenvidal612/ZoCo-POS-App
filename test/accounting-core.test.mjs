import {test} from 'node:test';import assert from 'node:assert/strict';
import {monthBounds,operationalTotals,compareIsr2027,compareIva2027,exportCsv} from '../app/js/accounting-core.js';
test('RESICO PF uses entire base and exact quarterly thresholds',()=>{
 assert.equal(compareIsr2027([25000,25000,25000]).monthlyTotal,750);
 assert.equal(compareIsr2027([25000,25000,25000]).quarterDue,750);
 assert.equal(compareIsr2027([0,0,100000]).monthlyTotal,2000);
 assert.equal(compareIsr2027([0,0,100000]).quarterDue,1100);
 assert.equal(compareIsr2027([0,0,100000],[0,0,1250]).quarterDue,0);
 assert.throws(()=>compareIsr2027([5000001,0,0]));
});
test('IVA 7 vs traditional, no double-credit or negative payment',()=>{
 const a=compareIva2027({base:100000,transferred:16000,creditable:6000,withheld:0});
 assert.deepEqual(a,{normalDue:10000,normalFavor:0,simpleDue:7000,simpleFavor:0,difference:3000});
 assert.equal(compareIva2027({base:100000,transferred:16000,creditable:12000,withheld:0}).difference,-3000);
 assert.equal(compareIva2027({base:1000,transferred:160,creditable:500,withheld:0}).normalFavor,340);
});
test('operational totals separate credit, deposits, expenses and returns',()=>{
 const b=monthBounds('2027-01'),dt='2027-01-10T12:00:00.000Z';
 const a=operationalTotals({sales:[{status:'done',total:45,method:'cash'},{status:'done',total:100,method:'split',payments:[{method:'debit',amount:50},{method:'credit_sale',amount:50}]},{status:'cancelled',total:13,method:'cash'}],returns:[{total:10}],expenses:[{paid:true,date:dt,amount:15},{paid:false,date:dt,amount:80}],purchases:[{payments:[{date:dt,amount:10}]}]},b);
 assert.equal(a.sales,145);assert.equal(a.electronic,50);assert.equal(a.creditPending,50);assert.equal(a.cancelled,13);assert.equal(a.returned,10);assert.equal(a.expenses,15);assert.equal(a.purchases,10);
});
test('CSV protects formulas and escapes quotes',()=>{
 assert.equal(exportCsv([['=1+1','a"b',2]]),'\uFEFF"\'=1+1","a""b","2"');
});
