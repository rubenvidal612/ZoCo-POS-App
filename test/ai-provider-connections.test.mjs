import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/ai.mjs';
import secrets, { encryptKey } from '../api/secret.mjs';
import { resolveBaseUrl } from '../api/ai-hosts.mjs';

const dests = {
  gemini: ['gemini-3.5-flash-lite','generativelanguage.googleapis.com'],
  openai: ['gpt-5-mini','api.openai.com'],
  anthropic: ['claude-sonnet-4-5','api.anthropic.com'],
  deepseek: ['deepseek-chat','api.deepseek.com'],
  grok: ['grok-4.7','api.x.ai'],
  mistral: ['mistral-small-latest','api.mistral.ai'],
  groq: ['llama-3.3-70b-versatile','api.groq.com'],
  perplexity: ['perplexity/sonar','api.perplexity.ai'],
  openrouter: ['openrouter/free','openrouter.ai'],
};
const mk = (o, token = '') => new Request('https://test.invalid/api/ai', { method:'POST', body:JSON.stringify(o),headers:token ? { Authorization:'Bearer '+token } : {} });
function reply(p) {
  if (p === 'gemini') return {candidates:[{content:{parts:[{text:'OK'}]}}]};
  if (p === 'anthropic') return {content:[{type:'text',text:'OK'}]};
  if (p === 'perplexity') return {output:[{type:'message',content:[{type:'output_text',text:'OK'}]}]};
  return {choices:[{message:{content:'OK'}}]};
}
test('las nueve conexiones usan su propio host, llave y formato', async () => {
  const old = globalThis.fetch;
  try {
    for (const [provider,[model,host]] of Object.entries(dests)) {
      let called=0;
      globalThis.fetch=async (url,init)=>{
        called++;
        assert.equal(new URL(url).hostname,host);
        assert.equal(init.redirect,'error');
        const b=JSON.parse(init.body), h=new Headers(init.headers);
        assert.equal(h.get('x-goog-api-key') || h.get('x-api-key') || h.get('Authorization'), ['gemini','anthropic'].includes(provider)?'not-a-real-key':'Bearer not-a-real-key');
        assert.ok(!url.includes('not-a-real-key'));
        if (provider === 'perplexity') { assert.match(url,/\/v1\/agent$/); assert.equal(b.input[0].content,'OK'); assert.deepEqual(b.tools,[]); }
        if (provider === 'openrouter') { assert.match(url,/\/api\/v1\/chat\/completions$/); assert.equal(b.model,'openrouter/free'); }
        return Response.json(reply(provider));
      };
      const r=await handler(mk({provider,model,baseUrl:'https://wrong.invalid',key:'not-a-real-key',messages:[{role:'user',content:'OK'}],check:true}));
      assert.equal(r.status,200,provider);assert.equal((await r.json()).text,'OK');assert.equal(called,1);
    }
    assert.equal(resolveBaseUrl({provider:'unrecognized',baseUrl:'https://api.openai.com/v1',extraHosts:['api.openai.com']}).ok,false);
  } finally { globalThis.fetch=old; }
});
test('llave cifrada vinculada al negocio y proveedor, sin exposición; solo el dueño la cambia',async()=>{
  const old = globalThis.fetch;
  process.env.SUPABASE_URL='https://database.invalid';
  process.env.SUPABASE_SERVICE_ROLE_KEY='service-fixture';
  process.env.ZOCO_KEK=Buffer.alloc(32,5).toString('base64');
  let record={provider:'grok', encrypted:await encryptKey('encrypted-example')},role='owner', upstream=0;
  globalThis.fetch=async (url,init={})=>{
    const u=new URL(url);
    if(u.pathname==='/auth/v1/user')return Response.json({id:'owner-1'});
    if(u.pathname==='/rest/v1/members')return Response.json(u.searchParams.get('company_id')==='eq.company-1'?[{role}]:[]);
    if(u.pathname==='/rest/v1/company_secrets'&&init.method==='POST'){
      const [saved]=JSON.parse(init.body);
      assert.equal(saved.company_id,'company-1');
      assert.notEqual(saved.encrypted,'new-fixture-key');record=saved;
      return new Response(null,{status:201});
    }
    if(u.pathname==='/rest/v1/company_secrets')return Response.json([record]);
    upstream++;assert.equal(u.hostname,'api.x.ai');
    assert.equal(new Headers(init.headers).get('Authorization'),'Bearer encrypted-example');
    return Response.json(reply('grok'));
  };
  const go=(provider,company)=>handler(mk({provider,company,model:dests[provider][0],messages:[{role:'user',content:'OK'}]},'fixture'));
  const write=(key)=>secrets(new Request('https://test.invalid/api/secret?c=company-1',{method:'POST',headers:{Authorization:'Bearer fixture'},body:JSON.stringify({key,provider:'grok'})}));
  try {
    assert.equal((await go('mistral','company-1')).status,400);
    assert.equal((await go('grok','other')).status,400);
    assert.equal(upstream,0);
    assert.equal((await go('grok','company-1')).status,200);
    assert.equal(upstream,1);
    role='cashier';assert.equal((await write('new-fixture-key')).status,403);
    role='owner';assert.equal((await write('')).status,400);assert.equal((await write('new-fixture-key')).status,200);
    const r=await secrets(new Request('https://test.invalid/api/secret?c=company-1',{headers:{Authorization:'Bearer fixture'}}));
    const j=await r.json();assert.equal(j.provider,'grok');assert.equal(j.canEdit,true);assert.equal(j.hasKey,true);assert.equal(j.encrypted,undefined);assert.notEqual(j.key,'new-fixture-key');
  } finally { globalThis.fetch=old;delete process.env.SUPABASE_URL;delete process.env.SUPABASE_SERVICE_ROLE_KEY;delete process.env.ZOCO_KEK; }
});
