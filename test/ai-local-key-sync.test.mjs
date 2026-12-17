import test from 'node:test';
import assert from 'node:assert/strict';
import { importarStore } from './helpers/store.mjs';

test('una revisión de la misma empresa no borra la configuración de la llave local', async () => {
  const { storage } = await importarStore();
  const { state } = await import('../app/js/store.js');
  const { pullCloud } = await import('../app/js/sync.js');
  const prev = globalThis.fetch;
  window.ZOCO_CONFIG = {supabaseUrl:'https://mock.invalid',supabaseKey:'public-test-key'};
  try {
    const a={aiKey:'SYNTHETIC_KEY',aiProvider:'custom',aiModel:'mock/test',aiBaseUrl:'https://mock.invalid',discountMax:20};
    state.settings = {...a}; state.currentCompany='co-test';
    const rows = [{rev:10,data:{currentCompany:'co-test',products:[],settings:{discountMax:30,aiKey:'REJECT_REMOTE_KEY',aiProvider:'openai',aiModel:'new'}}}];
    globalThis.fetch = async (url) => {
      if(!String(url).startsWith('https://mock.invalid/rest/v1/company_state')) return new Response('', {status:404});
      return Response.json(rows);
    };
    assert.equal((await pullCloud(true)).ok, true);
    assert.deepEqual(state.settings, {...a,discountMax:30});
    assert.equal(JSON.parse(storage.getItem('zoco.pos.v1')).settings.aiKey,'SYNTHETIC_KEY');

    let resolve;
    globalThis.fetch = async () => new Promise(r => { resolve = r; });
    const stalePull = pullCloud(true);
    state.currentCompany = 'co-other';
    resolve(Response.json(rows));
    assert.equal((await stalePull).reason, 'empresa-cambio');
    assert.equal(state.currentCompany, 'co-other');
    globalThis.fetch = async () => new Response('', {status:404});
    await new Promise(r=>setTimeout(r,650));
  } finally { globalThis.fetch=prev; }
});
