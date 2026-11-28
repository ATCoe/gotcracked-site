import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=name=>fs.readFileSync(new URL('../'+name,import.meta.url),'utf8');
const code=read('customer-sw.js'),handlers={},shell=[];
const context={URL,self:{location:{origin:'https://gotcracked.co'},addEventListener:(name,handler)=>handlers[name]=handler,skipWaiting:async()=>{},clients:{claim:async()=>{}}},caches:{open:async()=>({addAll:async urls=>shell.push(...urls)}),keys:async()=>[]},fetch:async()=>{throw Error('Synthetic Offline');}};
vm.runInNewContext(code,context);
let installed;handlers.install({waitUntil:promise=>installed=promise});await installed;
let checks=0;
const homepage=read('index.html');
for(const [tag] of homepage.matchAll(/<(?:script|link|img)\b[^>]*>/g)){
  if(tag.startsWith('<link')&&!/rel="stylesheet"/.test(tag))continue;
  const raw=/(?:src|href)="([^"]+)"/.exec(tag)?.[1];if(!raw)continue;
  const url=new URL(raw,'https://gotcracked.co/');if(url.origin!=='https://gotcracked.co')continue;
  assert.ok(shell.includes(url.pathname+url.search),'Offline shell contains actual homepage resource: '+raw);checks++;
}
assert.ok(shell.includes('/assets/etchings/circuit-field.svg'),'Decorative circuit background remains available offline');checks++;
assert.ok(shell.every(url=>!/^\/(?:account|authorization|api|functions)(?:[/.?]|$)/.test(url)),'Account, authorization and API routes are never precached');checks++;
const cached={source:'synthetic cached asset'},network={ok:true,type:'basic',clone:()=>({})};
const rejections=[];const rejected=error=>rejections.push(error);process.on('unhandledRejection',rejected);
try{
  context.caches.match=async()=>cached;
  let response;handlers.fetch({request:{method:'GET',url:'https://gotcracked.co/customer-design.css?v=20261113-circuit-etchings1',destination:'style'},respondWith:promise=>response=promise});
  assert.equal(await response,cached,'An offline update does not discard an available stylesheet');checks++;
  await new Promise(setImmediate);
  context.caches.match=async()=>undefined;context.fetch=async()=>network;context.caches.open=async()=>({put:async()=>{throw Error('Synthetic Storage Full');}});
  handlers.fetch({request:{method:'GET',url:'https://gotcracked.co/app.js?v=20261128-customer-audit1',destination:'script'},respondWith:promise=>response=promise});
  assert.equal(await response,network,'Storage failure does not block a successful network response');checks++;
  await new Promise(setImmediate);
  assert.equal(rejections.length,0,'Offline refresh and cache quota failures do not leave unhandled promise rejections');checks++;
}finally{process.off('unhandledRejection',rejected);}
console.log(`PASS ${checks} actual homepage offline-resource, private-route and cache failure checks; no real network requests.`);
