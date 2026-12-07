import test from 'node:test';
import assert from 'node:assert/strict';
import { instalarNavegador } from './helpers/store.mjs';
import { buildDemoState } from '../app/js/demo-data.js';

test('la caja de todos los giros de prueba tiene variantes disponibles', async () => {
  const storage = instalarNavegador();
  window.__ZOCO_DEMO__ = true;
  storage.setItem('zoco.demo.v1', JSON.stringify(buildDemoState()));
  storage.setItem('zoco.pos.v1', 'negocio sin modificar');
  const store = await import('../app/js/store.js?public-demo');
  for (const [mode, { sections }] of Object.entries(store.MODES)) {
    store.resetToBlank();
    store.state.company.mode = mode;
    store.loadDemoForMode(mode);
    const products = store.state.products.filter(p => sections.includes(p.section));
    assert.ok(products.length, mode);
    for (const p of products) {
      const variants = store.availableVariants(p);
      assert.ok(variants.length, mode + ': ' + p.name);
      const { size, color } = variants[0];
      assert.equal(store.addLine(store.makeCart(), p, size, 1, color).ok, true, p.name);
    }
  }
  assert.equal(storage.getItem('zoco.pos.v1'), 'negocio sin modificar');
});

test('repone sufijo de variante real tras recuperar una demo antigua, y al agotarse', async () => {
  const storage = instalarNavegador();
  window.__ZOCO_DEMO__ = true;
  const data = buildDemoState();
  data.company.mode = 'perfumeria';
  data.branchesByMode = { perfumeria: [{ id: 'perf-plaza' }] };
  const flask = {
    id: 'demo-fr', name: 'Frasco 50 ml', section: 'perf_frascos', isDemo: true,
    branchStock: { b1: { 'Único': 25 }, 'perf-plaza': { 'Único': 120 } },
  };
  const custom = { ...flask, id: 'real', isDemo: false };
  data.products = [flask, custom];
  storage.setItem('zoco.demo.v1', JSON.stringify(data));
  const { state, stockOf, emit } = await import('../app/js/store.js?legacy-demo');
  const [p, q] = state.products;
  assert.equal(stockOf(p, '50 ml'), 120);
  assert.equal(stockOf(q, '50 ml'), 0);
  assert.equal(p.branchStock.b1['Único'], 25);
  p.branchStock['perf-plaza']['50 ml'] = 2;
  emit();
  assert.equal(stockOf(p, '50 ml'), 2);
  p.branchStock['perf-plaza']['50 ml'] = 0;
  emit();
  assert.ok(stockOf(p, '50 ml') > 0);
});
