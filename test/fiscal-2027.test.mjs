import test from 'node:test';
import assert from 'node:assert/strict';
import {businessTax,rentalTax,corporateTax,platformRetention,ordinaryVat,REGIMES,demoRegimes} from '../app/js/fiscal-2027.js';
test('2027 Anexo 8 January exact fixed quota and rate at published boundary',()=>{
 assert.equal(businessTax({month:1,base:17533.65,previous:0,withheld:0}).tax,1856.84);
 assert.equal(businessTax({month:1,base:35362.84,previous:2000,withheld:100}).due,3565.16);
 assert.equal(businessTax({month:1,base:1,previous:0,withheld:0}).tax,.02);
 assert.equal(businessTax({month:2,base:14337.03,previous:0,withheld:0}).tax,841.90);
 assert.equal(businessTax({month:12,base:5107703.93,previous:0,withheld:0}).tax,1601862.46);
 for(let month=1;month<=12;month++)assert(businessTax({month,base:100000,previous:0,withheld:0}).tax>0);
 assert.throws(()=>businessTax({month:13,base:100,previous:0,withheld:0}));
});
test('rental monthly and quarterly tariffs plus 35% and predial option',()=>{
 const m=rentalTax({period:'monthly',income:25000,deductions:4000,predial:1000,withheld:0});
 assert.equal(m.realBase,21000);assert.equal(m.blindDeductions,9750);assert.equal(m.blindBase,15250);
 const q=rentalTax({period:'quarterly',income:37794.07,deductions:0,predial:0,withheld:0});
 assert.equal(q.realTax,3035.04);
});
test('PM 30% separately from PF RESICO; platform 2027 retention and IVA',()=>{
 assert.deepEqual(corporateTax({base:30000,previous:1000,credits:200}),{base:30000,tax:9000,due:7800});
 assert.equal(corporateTax({base:10,previous:100,credits:0}).due,0);
 assert.deepEqual(platformRetention({sales:20000,transport:10000,lodging:5000,withheld:850}),{salesTax:500,transportTax:210,lodgingTax:200,expected:910,difference:60});
 assert.deepEqual(ordinaryVat({transferred:16000,creditable:6000,withheld:0}),{due:10000,favor:0});
 assert.deepEqual(ordinaryVat({transferred:100,creditable:200,withheld:50}),{due:0,favor:150});
 assert.throws(()=>corporateTax({base:-1,previous:0,credits:0}));
 assert.equal(REGIMES.length,7);assert.equal(demoRegimes.demo2,'business_pf');
});