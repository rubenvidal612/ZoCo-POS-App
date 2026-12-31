import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/ai.mjs';
import secrets, { encryptKey } from '../api/secret.mjs';
import { resolveBaseUrl } from '../api/ai-hosts.mjs';

const dests = {
  gemini: ['gemini-3.5-flash-lite','generativelanguage.googleapis.com'],
  openai: ['gpt-6-luna','api.openai.com'],
  anthropic: ['claude-haiku-5-5','api.anthropic.com'],
  deepseek: ['deepseek-flash','api.deepseek.com'],
  grok: ['grok-4.7','api.x.ai'],
  mistral: ['mistral-small-latest','api.mistral.ai'],
  groq: ['openai/gpt-oss-20b','api.groq.com'],
  perplexity: ['perplexity/hydra-1-flash','api.perplexity.ai'],
  openrouter: ['openrouter/free','openrouter.ai'],
};
const mk = (o, token = '') => new Request('https://test.invalid/api/ai', { method:'POST', body:JSON.stringify(o),headers:token ? { Authorization:'Bearer '+token } : {} });
function reply(p) {
  if (p === 'gemini') return {candidates:[{content:{parts:[{text:'OK'}]}}]};
  if (p === 'anthropic') return {content:[{type:'text',text:'OK'}]};
  if (p === 'perplexity' || p === 'openai') return {output:[{type:'message',content:[{type:'output_text',text:'OK'}]}]};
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
        assert.equal(init.redirect,'manual');
        const b=JSON.parse(init.body), h=new Headers(init.headers);
        assert.equal(h.get('x-goog-api-key') || h.get('x-api-key') || h.get('Authorization'), ['gemini','anthropic'].includes(provider)?'not-a-real-key':'Bearer not-a-real-key');
        assert.ok(!url.includes('not-a-real-key'));
        if (provider === 'openai') { assert.match(url,/\/v1\/responses$/); assert.equal(b.store,false); assert.equal(b.reasoning.effort,'none'); assert.equal(b.tools,undefined); }
        if (provider === 'deepseek') assert.deepEqual(b.thinking,{type:'disabled'});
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

test('GPT-6 avanzado manda fotos y herramientas locales por Responses, sin almacenar',async()=>{
  const old=globalThis.fetch;
  globalThis.fetch=async (url, init)=>{
    assert.equal(url,'https://api.openai.com/v1/responses');
    const b=JSON.parse(init.body);
    assert.equal(b.store,false);
    assert.equal(b.tools[0].strict,false);
    assert.equal(b.tools[0].name,'buscar_datos');
    assert.equal(b.input.at(-1).content[1].type,'input_image');
    return Response.json({output:[{type:'reasoning',summary:[]},{type:'message',content:[{type:'output_text',text:'Listo'}]},{type:'function_call',name:'buscar_datos',arguments:'{"tipo":"ventas"}'}]});
  };
  try{
    const r=await handler(mk({provider:'openai',key:'test-key',model:'gpt-6.2-sol',messages:[{role:'user',content:'Consulta'}],images:['data:image/png;base64,AA=='],tools:[{name:'buscar_datos',description:'Local',parameters:{type:'object',properties:{tipo:{type:'string'}}}}]}));
    assert.equal(r.status,200);
    assert.deepEqual(await r.json(),{text:'Listo',calls:[{name:'buscar_datos',args:{tipo:'ventas'}}]});
  }finally{globalThis.fetch=old;}
});

test('proxy works without AbortSignal.timeout, passes provider status, and never retries paid requests', async()=>{
 const prev=globalThis.fetch,original=AbortSignal.timeout;
 const req=mk({provider:'openai',model:'gpt-6-luna',key:'not-a-real-key',check:true,messages:[{role:'user',content:'OK'}]});
 let calls=0;
 try{
  AbortSignal.timeout=undefined;
  globalThis.fetch=async(url,opts)=>{calls++;assert.equal(url,'https://api.openai.com/v1/responses');assert.ok(opts.signal instanceof AbortSignal);return new Response('',{status:401});};
  const r=await handler(req);assert.equal(r.status,401);assert.match((await r.json()).error,/rechazó/);assert.equal(calls,1);
  globalThis.fetch=async()=>{calls++;throw new TypeError('synthetic failure');};
  const e=await handler(mk({provider:'openai',model:'gpt-6-luna',key:'not-a-real-key',messages:[{role:'user',content:'OK'}]}));assert.equal(e.status,502);assert.equal((await e.json()).code,'UPSTREAM_NETWORK');assert.equal(calls,2);
 }finally{AbortSignal.timeout=original;globalThis.fetch=prev;}
});

test('Edge accepts manual redirects; key cannot be forwarded to redirect target',async()=>{
 const prev=globalThis.fetch;let attempts=0;
 try{
  globalThis.fetch=async(url,opts)=>{attempts++;assert.equal(url,'https://api.openai.com/v1/responses');assert.equal(opts.redirect,'manual');return new Response('',{status:302,headers:{Location:'https://untrusted.invalid/steal'}});};
  const r=await handler(mk({provider:'openai',model:'gpt-6-luna',key:'fake-key',messages:[{role:'user',content:'OK'}]}));assert.equal(r.status,502);assert.equal((await r.json()).code,'UPSTREAM_REDIRECT');assert.equal(attempts,1);
 }finally{globalThis.fetch=prev;}
});
