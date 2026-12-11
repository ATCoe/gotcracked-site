import assert from 'node:assert/strict';
import { engineRequest, MARLON_ENGINE } from './marlon-engine-request.mjs';
assert.equal(new URL(MARLON_ENGINE).hostname, 'auroraserver.tail317407.ts.net');
let calls=0;
const request=(status,body)=>async(url,init)=>{
  calls++;
  assert.equal(init.headers.Authorization,'Bearer synthetic-oidc');
  assert.equal(init.method,'POST');
  assert.ok(init.signal instanceof AbortSignal);
  return new Response(JSON.stringify(body),{status});
};
assert.deepEqual(await engineRequest('https://fixture/plan','synthetic-oidc',{ticket:{}},{fetchImpl:request(200,{ok:true,plan:{edits:[]}})}),{ok:true,plan:{edits:[]}});
for(const status of [408,429,500,502,503,504]){
  await assert.rejects(engineRequest('https://fixture/plan','synthetic-oidc',{}, {fetchImpl:request(status,{error:'temporary'})}),e=>e.transient===true);
}
for(const status of [400,401,403]){
  await assert.rejects(engineRequest('https://fixture/plan','synthetic-oidc',{}, {fetchImpl:request(status,{error:'approval or authorization'})}),e=>e.transient===false);
}
await assert.rejects(engineRequest('https://fixture/plan','synthetic-oidc',{}, {fetchImpl:request(202,{ok:true,deferred:true})}),e=>e.transient===true);
await assert.rejects(engineRequest('https://fixture/plan','synthetic-oidc',{}, {fetchImpl:async()=>{throw new TypeError('fetch failed');}}),e=>e.transient===true);
assert.equal(calls,11,'Requests are never automatically replayed in-process.');
console.log('PASS active inference routing, OIDC, deadlines, deferred responses and bounded retry classification.');
