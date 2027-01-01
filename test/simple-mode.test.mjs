import assert from 'node:assert/strict';
import { test } from 'node:test';
const db=new Map();
globalThis.localStorage={getItem:k=>db.get(k)||null,setItem:(k,v)=>db.set(k,String(v)),removeItem:k=>db.delete(k)};
globalThis.window={__ZOCO_DEMO__:true,dispatchEvent(){}};
const {amountOf,simpleKeypad,dayKey,simpleSales,registerOwnerBranch}=await import('../app/js/views-simple.js');
const {state,makeCart,commitSale,openRegister,cashBreakdown,closeRegisterZ,currentUser}=await import('../app/js/store.js');
const {ticketText}=await import('../app/js/printer.js');
test('amount input and keypad reject malformed / nonpositive prices',()=>{
 assert.equal(amountOf('45,50'),45.5);assert.equal(amountOf('0'),null);assert.equal(amountOf('0',{zero:true}),0);
 for(const n of ['-4','1e5','12.345','', 'Infinity','999999999'])assert.equal(amountOf(n),null);
 assert.equal(simpleKeypad('0','5'),'5');assert.equal(simpleKeypad('5','.2'),'5');assert.equal(simpleKeypad('5.2','0'),'5.20');assert.equal(simpleKeypad('5.20','9'),'5.20');assert.equal(simpleKeypad('5.20','⌫'),'5.2');
});
test('scope existing sales to the current branch and date, infer legacy register safely',()=>{
 const d=dayKey();const now=new Date().toISOString();
 const s={currentBranch:'A',register:{open:true,openedAt:now},branches:[{id:'A'},{id:'B'}],cashMovements:[{type:'open',date:now,branchId:'B'}],sales:[{branchId:'A',date:now,total:5},{branchId:'B',date:now,total:8},{branchId:'A',date:'2000-01-01',total:4}]};
 assert.equal(simpleSales(s,d).length,1);assert.equal(registerOwnerBranch(s),'B');
 s.cashMovements=[];assert.equal(registerOwnerBranch(s),null);
 s.register.branchId='A';assert.equal(registerOwnerBranch(s),'A');
});
test('shared store: amount-only sale, cash change, card/transfer totals, no inventory mutation, cut',()=>{
 const actor={id:'test-owner',name:'Demo',email:'demo@example.test',role:'OWNER',active:true};
 state.users=[actor];state.user=actor;localStorage.setItem('zoco.demo.session',JSON.stringify({userId:actor.id,user:actor}));
 assert.equal(currentUser().id,actor.id);
 state.company={name:'Puesto de aguas',mode:'restaurante'};
 state.products=[{id:'p',name:'Agua',section:'bebidas',branchStock:{b1:{'Único':10}}}];
 state.food={ingredients:[{id:'x',stock:20}],recipes:[{id:'f',productId:'p',mode:'recipe',lines:[{id:'x',qty:1}]}]};
 state.branches=[{id:'b1',name:'Puesto'}];state.currentBranch='b1';state.sales=[];state.expenses=[];state.cashMovements=[];state.returns=[];state.cuts=[];state.seq=1;state.register={open:false,opening:0};
 const before=JSON.stringify([state.products,state.food]);
 openRegister(100); assert.equal(registerOwnerBranch(state),'b1');
 const sell=(price,method,received=price)=>{const cart=makeCart();cart.lines.push({key:'free'+price,productId:null,name:'Venta rápida',price,qty:1,size:'Único',unit:'pza'});return commitSale({cart,method,received});};
 const a=sell(45.50,'cash',100);assert.equal(Math.round(a.change*100),5450);
 sell(75,'debit');const c=sell(20,'transfer');assert.match(ticketText(c),/Transferencia/);
 assert.equal(state.sales.length,3);assert.equal(JSON.stringify([state.products,state.food]),before);
 let d=cashBreakdown();assert.equal(d.totalSales,140.5);assert.equal(d.cashSales,45.5);assert.equal(d.methods.transfer,20);assert.equal(d.expected,145.5);
 const time=new Date().toISOString();state.expenses.push({id:'x1',name:'Hielo',amount:10,paid:true,date:time,paidAt:time,branchId:'b1'});state.cashMovements.push({type:'out',origin:'expense',amount:10,date:time,branchId:'b1'});
 d=cashBreakdown();assert.equal(d.expected,135.5);
 const z=closeRegisterZ({counted:135.5});assert.equal(z.ok,true);assert.equal(z.cut.difference,0);assert.equal(state.register.open,false);assert.equal(state.sales.length,3);assert.equal(state.cuts.length,1);
});
