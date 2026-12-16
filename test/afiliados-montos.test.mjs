import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { importarStore } from './helpers/store.mjs';

test('las comisiones nuevas mantienen los precios y no recalculan registros anteriores', async () => {
  const { store } = await importarStore();
  const esperado = {esencial:[149,50,99],pro:[295,120,175],empresarial:[499,200,299]};
  for (const [code,[price,affiliate,zoco]] of Object.entries(esperado)) {
    const p=store.PLANS[code];
    assert.deepEqual([p.price,p.affiliate,p.zoco],[price,affiliate,zoco]);
  }
  store.state.commissions = [{id:'historica',period:'2026-11',paymentId:'anterior',companyId:'prueba',amount:150,status:'paid'}];
  const nuevo=store.recordCommission({affiliateCode:'QA-001',companyId:'prueba',planCode:'pro',period:'2026-12',paymentId:'pago-prueba'});
  assert.equal(nuevo.commission.amount,120);
  assert.equal(store.state.commissions.find(c=>c.id==='historica').amount,150);
  assert.equal(store.recordCommission({affiliateCode:'QA-001',companyId:'prueba',planCode:'pro',period:'2026-12',paymentId:'pago-prueba'}).duplicate,true);
});

test('las dos páginas y los simuladores coinciden con los montos aprobados', async () => {
  const paths=['landing-2.html','landing-3.html','assets/landing-2/referrals.js','assets/landing-3/proyeccion.js'];
  for (const p of paths) {
    const text=await readFile(new URL('../app/'+p,import.meta.url),'utf8');
    if (p.endsWith('.html')) {
      for (const amount of [50,120,200]) assert.ok(text.includes('$'+amount+' MXN'),p+': '+amount);
      assert.match(text,/no se generan comisiones/i);
    } else {
      for (const amount of [50,120,200]) assert.ok(text.includes('commission: '+amount),p+': '+amount);
    }
  }
});
