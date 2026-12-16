import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarNavegador } from './helpers/store.mjs';

let revision = 0;
const cargar = () => import('../app/js/store.js?limpio=' + ++revision);
const ejemplo = { id: 'demo-shoe', name: 'Bolsa de Mano', section: 'bolsas', price: 420, isDemo: true };
const real = { id: 'real', name: 'Bolsa de Mano', section: 'bolsas', price: 280, isBase: true, branchStock: { b1: { 'Único': 4 } } };
const venta = { id: 'venta-1', lines: [{ productId: 'real', qty: 1 }] };

test('un negocio nuevo no tiene productos y no puede cargar ejemplos desde ningún giro', async () => {
  instalarNavegador();
  window.__ZOCO_DEMO__ = false;
  const s = await cargar();
  assert.deepEqual(s.state.products, []);
  for (const mode of Object.keys(s.MODES)) {
    s.state.company.mode = mode;
    assert.equal(s.loadDemoForMode(mode), 0);
    assert.equal(s.fillMissingDemoCategories(), 0);
    assert.deepEqual(s.state.products, []);
  }
});

test('la reapertura, restauración y sync conservan productos reales y ventas', async () => {
  const ls = instalarNavegador();
  window.__ZOCO_DEMO__ = false;
  const data = { company: { name: 'Ramber', mode: 'shoe' }, products: [ejemplo, real], sales: [venta] };
  ls.setItem('zoco.pos.v1', JSON.stringify(data));
  const s = await cargar();
  const prev = globalThis.fetch;
  globalThis.fetch = async (_input, options) => options?.method === 'POST' ? { ok: true } : { ok: true, json: async () => structuredClone(data) };
  try {
    assert.deepEqual(s.state.products.map(p => p.id), ['real']);
    assert.deepEqual(s.state.products[0].branchStock, real.branchStock);
    assert.equal(s.state.sales[0].id, venta.id);
    assert.equal(s.importBackup(JSON.stringify(data)).productos, 1);
    assert.equal(await s.hydrate(), 'server');
    assert.deepEqual(s.state.products.map(p => p.id), ['real']);
    s.state.products.push(ejemplo);
    s.emit();
    assert.deepEqual(JSON.parse(ls.getItem('zoco.pos.v1')).products.map(p => p.id), ['real']);
    assert.equal(s.state.sales[0].id, venta.id);
  } finally { globalThis.fetch = prev; }
});

test('el apartado Demo conserva los ejemplos con existencias y usa datos separados', async () => {
  const ls = instalarNavegador();
  window.__ZOCO_DEMO__ = true;
  ls.setItem('zoco.pos.v1', JSON.stringify({ products: [real] }));
  const s = await cargar();
  for (const mode of ['shoe', 'boutique', 'abarrotes', 'restaurante', 'digitales']) {
    s.state.company.mode = mode;
    assert.ok(s.loadDemoForMode(mode) > 0);
    assert.ok(s.state.products.every(p => p.isDemo));
    assert.ok(s.state.products.some(p => s.totalStock(p) > 0));
  }
  assert.deepEqual(JSON.parse(ls.getItem('zoco.pos.v1')).products, [real]);
  assert.ok(JSON.parse(ls.getItem('zoco.demo.v1')).products.length > 0);
});
