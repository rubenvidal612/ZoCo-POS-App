import test from 'node:test';
import assert from 'node:assert/strict';
import { importarStore } from './helpers/store.mjs';
const load = async () => {
  const s = (await importarStore()).store;
  s.state.company.nameByMode = {shoe:'RAMBER Calzados y Bolsas'};
  return s;
};
function item(s, name, section='bolsas', price=280, colors=[]) {
  s.upsertProduct({name, section, price, colors});
  const p=s.state.products.find(x=>x.name===name);
  p.branchStock={b1:{'Único':8, ...Object.fromEntries(colors.map(c=>['Único|'+c,4]))}};
  return p;
}
test('promo se elige manualmente, aplica solo a pares en Bolsas a $280 y se recalcula', async () => {
  const s=await load(), c=s.makeCart();
  const b=item(s,'Bolsa'), otra=item(s,'Otra bolsa'), cartera=item(s,'Cartera','carteras'), cara=item(s,'Bolsa premium','bolsas',350);
  s.addLine(c,b,'Único',1); assert.equal(s.cartTotals(c).total,280);
  s.addLine(c,otra,'Único',1); assert.equal(s.cartTotals(c).total,560);
  c.bagPairPromo=true; assert.equal(s.cartTotals(c).total,500);
  s.addLine(c,b,'Único',1); assert.equal(s.cartTotals(c).total,780);
  s.addLine(c,otra,'Único',1); assert.equal(s.cartTotals(c).total,1000);
  s.addLine(c,cartera,'Único',1); s.addLine(c,cara,'Único',1);
  assert.equal(s.bagPairOffer(c).pairs,2); assert.equal(s.cartTotals(c).total,1630);
  c.lines=c.lines.filter(x=>x.productId!==otra.id); assert.equal(s.cartTotals(c).total,1130);
  c.lines.find(x=>x.productId===b.id).qty=1; assert.equal(s.cartTotals(c).discount,0);
});
test('sin acumular descuento manual o cupón', async () => {
  const s=await load(), c=s.makeCart(), p=item(s,'Bolsa');
  s.addLine(c,p,'Único',2); c.bagPairPromo=true; c.discount=10;
  assert.equal(s.cartTotals(c).total,550);
  c.discount=0; c.couponCode='OTRO';
  assert.equal(s.cartTotals(c).total,560);
});
test('cobra por separado, baja stock por color y devuelve precio real sin prorratear otros artículos', async () => {
  const s=await load(), c=s.makeCart(), b=item(s,'Bolsa','bolsas',280,['Negro','Café']), w=item(s,'Cartera','carteras',100);
  assert.ok(s.addLine(c,b,'Único',2,'Negro').ok); assert.ok(s.addLine(c,b,'Único',1,'Café').ok);
  s.addLine(c,w,'Único',1);
  c.bagPairPromo=true;
  const sale=s.commitSale({cart:c,method:'cash',received:880});
  assert.equal(sale.total,880);assert.equal(sale.discount,60);assert.equal(sale.promoLabel,'2 bolsas por $500');
  assert.equal(b.branchStock.b1['Único|Negro'],2);assert.equal(b.branchStock.b1['Único|Café'],3);
  assert.equal(sale.items[0].promoQty,2);assert.equal(sale.items[1].promoQty,0);
  const devolver=(p,key,q=1)=>s.returnSale(sale.id,[{productId:p.id,size:'Único',vkey:key,qty:q}],'prueba','cash').ret.total;
  assert.equal(devolver(w,'Único'),100);
  assert.equal(devolver(b,'Único|Café'),280);assert.equal(b.branchStock.b1['Único|Café'],4);
  assert.equal(devolver(b,'Único|Negro'),250);assert.equal(b.branchStock.b1['Único|Negro'],3);
  assert.equal(devolver(b,'Único|Negro'),250);assert.equal(sale.refunded,880);
});

test('solo RAMBER en su sección Zapatería recibe la promoción', async () => {
  const s=await load(), c=s.makeCart(), p=item(s,'Bolsa');
  s.addLine(c,p,'Único',2); c.bagPairPromo=true;
  assert.equal(s.ramberBagPromoAvailable(),true);
  assert.equal(s.cartTotals(c).total,500);
  s.state.company.mode='boutique';
  assert.equal(s.ramberBagPromoAvailable(),false);
  assert.equal(s.cartTotals(c).total,560);
  s.state.company.mode='shoe';
  s.state.company.name='RAMBER';
  s.state.company.nameByMode.shoe='Zapatería de prueba';
  assert.equal(s.ramberBagPromoAvailable(),false, 'usa el negocio activo, no un nombre global');
  assert.equal(s.cartTotals(c).total,560);
  s.state.company.nameByMode.shoe='Zapatería Ramber';
  assert.equal(s.cartTotals(c).total,500);
});


test('un producto nuevo del formulario conserva un ID aun si el borrador envía undefined', async () => {
  const s=await load();
  s.upsertProduct({id:undefined,name:'Bolsa nueva',section:'bolsas',price:280,sellBy:'pza'});
  const p=s.state.products.find(x=>x.name==='Bolsa nueva');
  assert.ok(p.id);
  assert.equal(s.productById(p.id),p);
});
