import test from 'node:test';
import assert from 'node:assert/strict';
import { isCloudSessionExpiring, refreshAiSession } from '../app/js/ai-session.js';
import { crearStorage } from './helpers/store.mjs';

const origin = 'https://ecaqkluvelojdofcokik.supabase.co';
const jwt = (sub, exp, iss = origin + '/auth/v1') =>
  'header.' + Buffer.from(JSON.stringify({ sub, exp, iss })).toString('base64url') + '.synthetic';
test('renueva una sola vez, valida el destino y no restaura sesiones cerradas', async () => {
  const prevFetch = globalThis.fetch;
  const prevNavigator = Object.getOwnPropertyDescriptor(globalThis,'navigator');
  const storage = crearStorage();
  globalThis.localStorage = storage;
  const key='zoco.cloud.session', now=Math.floor(Date.now()/1000);
  const old = {access_token:jwt('p1',now-50),refresh_token:'SYNTHETIC_REFRESH',user:{id:'p1'}};
  const fresh = {access_token:jwt('p1',now+600),refresh_token:'SYNTHETIC_NEW',user:{id:'p1'}};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request:async(_,fn)=>await fn()}}});
  try {
    let posts=0;
    globalThis.fetch=async (u,o) => {
      posts++;
      assert.equal(u,origin+'/auth/v1/token?grant_type=refresh_token');
      assert.equal(o.redirect,'error');
      assert.equal(JSON.parse(o.body).refresh_token,old.refresh_token);
      return Response.json(fresh);
    };
    storage.setItem(key,JSON.stringify(old));
    assert.equal(isCloudSessionExpiring(),true);
    globalThis.ZOCO_CONFIG={supabaseUrl:'https://untrusted.invalid',supabaseKey:'synthetic_public'};
    assert.equal(await refreshAiSession(old.access_token),'expired');
    assert.equal(posts,0);
    globalThis.ZOCO_CONFIG.supabaseUrl=origin;
    const bad={...old,access_token:jwt('p1',now-50,'https://custom.invalid/auth/v1')};
    storage.setItem(key,JSON.stringify(bad));
    assert.equal(await refreshAiSession(bad.access_token),'expired');
    assert.equal(posts,0);
    storage.setItem(key,JSON.stringify(old));
    assert.deepEqual(await Promise.all([refreshAiSession(old.access_token),refreshAiSession(old.access_token)]),['ready','ready']);
    assert.equal(posts,1);
    assert.equal(JSON.parse(storage.getItem(key)).refresh_token,fresh.refresh_token);
    assert.equal(isCloudSessionExpiring(),false);

    storage.setItem(key,JSON.stringify(old));
    globalThis.fetch=async()=>{ storage.removeItem(key);return Response.json(fresh); };
    assert.equal(await refreshAiSession(old.access_token),'changed');
    assert.equal(storage.getItem(key),null);

    storage.setItem(key,JSON.stringify(old));
    globalThis.fetch=async()=>Response.json({...fresh,user:{id:'p2'}});
    assert.equal(await refreshAiSession(old.access_token),'expired');
    assert.equal(JSON.parse(storage.getItem(key)).refresh_token,old.refresh_token);
  } finally {
    globalThis.fetch=prevFetch;
    if(prevNavigator)Object.defineProperty(globalThis,'navigator',prevNavigator);else delete globalThis.navigator;
    delete globalThis.ZOCO_CONFIG;
    delete globalThis.localStorage;
  }
});
