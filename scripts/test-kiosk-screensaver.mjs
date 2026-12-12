import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../kiosk/app.js', import.meta.url), 'utf8');
const hooks = 'globalThis.kiosk = {state, submitCheckIn, reviewCheckIn};';
const end = source.lastIndexOf('})();');
assert.ok(end > 0);
const withFixture = source.slice(0, end) + hooks + source.slice(end);
const key = 'gc-hosted-kiosk-unconfirmed';

function fixture({storage = new Map(), online = true, invoke} = {}) {
  const nodes = new Map(), docEvents = new Map(), winEvents = new Map(), intervals = new Map(), timers = new Map(), calls = [];
  class Clock extends Date { static now() { return now; } }
  let now = Date.parse('2026-12-05T00:30:00Z'), sequence = 0;
  function node(id) {
    if (nodes.has(id)) return nodes.get(id);
    const listeners = new Map(), attrs = new Set();
    const value = {
      innerHTML:'', textContent:'', dataset:{}, hidden:false, elements:{email:{}}, attrs, open:false,
      classList:{toggle(){}}, querySelectorAll:() => [], focus(){}, setAttribute:k => attrs.add(k),
      removeAttribute:k => attrs.delete(k), showModal(){ this.open=true; }, close(){ this.open=false; },
      addEventListener:(name, fn) => listeners.set(name, fn),
      click:() => listeners.get('click')?.({target:value, preventDefault(){}}),
      querySelector(selector) {
        if (selector.startsWith('[data-') && !this.innerHTML.includes(selector.slice(1,-1))) return null;
        return node(id + '/' + selector);
      }
    };
    nodes.set(id, value); return value;
  }
  const document = {documentElement:node('html'), hidden:false, querySelector:node,
    querySelectorAll:() => [], addEventListener:(name, fn) => docEvents.set(name, fn)};
  const navigator = {onLine:online};
  const window = {
    location:{search:''}, matchMedia:() => ({matches:false}), addEventListener:(name, fn) => winEvents.set(name, fn),
    localStorage:{getItem:k => storage.get(k) ?? null, setItem:(k,v) => storage.set(k,v), removeItem:k => storage.delete(k)},
    setInterval:(fn, ms) => intervals.set(ms, fn), setTimeout:(fn, ms) => { const id=++sequence; timers.set(id, {fn,ms}); return id; },
    clearTimeout:id => timers.delete(id), GOTCRACKED_KIOSK_CONFIG:{requestTimeoutMs:9000},
    supabaseClient:{functions:{invoke:async (name, options) => {
      calls.push(options.body);
      return invoke(options.body, calls.length);
    }}}
  };
  const ctx={document,navigator,window,Date:Clock,Intl,URLSearchParams,AbortController,
    crypto:{randomUUID:()=>'47c684e4-1dcc-426e-8c34-db006c5ee9d3'}};
  vm.runInNewContext(withFixture,ctx);
  function seed() {
    Object.assign(ctx.kiosk.state,{step:'device', firstName:'Private',lastName:'Fixture',phone:'5550100100',email:'fixture@example.invalid',
      device:'Lenovo Test',service:'Diagnostics',category:'Laptop',brand:'Lenovo',model:'Test',consent:true,notes:'Sensitive fixture'});
  }
  async function flush() { for(let i=0;i<12;i++) await Promise.resolve(); }
  return {api:ctx.kiosk,node,calls,storage,seed,flush,
    wake:()=>node('#kioskScreensaver').click(),
    advance(ms){now+=ms;intervals.get(1000)();},
    hide(){document.hidden=true;docEvents.get('visibilitychange')();},
    pagehide:()=>winEvents.get('pagehide')(),
    connect(value){navigator.onLine=value;winEvents.get(value?'online':'offline')();},
    timeout(){const item=[...timers.values()].find(entry=>entry.ms===9000);assert.ok(item);item.fn();}
  };
}
function privateFieldsCleared(f) {
  for (const field of ['firstName','lastName','phone','email','notes','device','model','customModel','deviceQuery','repairQuery','choice']) assert.equal(f.api.state[field],'');
  assert.equal(f.api.state.submittedPayload,null); assert.equal(f.api.state.receipt,null);
  assert.doesNotMatch(f.node('#screenView').innerHTML,/fixture@example|Private Fixture|Sensitive fixture|5550100100|data-retry/);
}
{
  const f=fixture();f.wake();f.seed();
  f.advance(119999);assert.equal(f.api.state.firstName,'Private');assert.equal(f.api.state.lastName,'Fixture');
  f.advance(1);privateFieldsCleared(f);assert.ok(f.node('#kiosk-main').attrs.has('inert'));
  f.wake();assert.equal(f.api.state.step,'customer');assert.ok(!f.node('#kiosk-main').attrs.has('inert'));
}
{
  const f=fixture({online:false,invoke:async()=>({data:{workOrderCreated:true,reference:'GC-000017'}})});
  f.wake();f.seed();await f.api.submitCheckIn();
  assert.equal(f.calls.length,0);assert.equal(f.storage.size,0);assert.match(f.node('#screenTitle').textContent,/Has Not Been Sent/);
  f.connect(true);assert.equal(f.calls.length,0);assert.match(f.node('#screenTitle').textContent,/Ready to Send/);
  await f.api.submitCheckIn(); assert.equal(f.api.state.step,'done');f.hide();f.wake();privateFieldsCleared(f);
}
{
  const f=fixture({invoke:async()=>{throw Error('Synthetic lost reply');}});
  f.wake();f.seed();await f.api.submitCheckIn();
  assert.equal(f.api.state.systemState,'error');assert.match(f.storage.get(key),/^\d{13}$/);assert.equal(f.storage.size,1);
  f.advance(120000);privateFieldsCleared(f);f.wake();assert.equal(f.api.state.step,'locked');
  await f.api.submitCheckIn();assert.equal(f.calls.length,1);
  const next=fixture({storage:f.storage});next.wake();privateFieldsCleared(next);await next.api.submitCheckIn();assert.equal(next.calls.length,0);
  next.node('#screenView').querySelector('[data-verify]').click();
  assert.match(next.node('#screenView').innerHTML,/first attempt was/);
  next.node('#screenView').querySelector('[data-verify]').click();
  assert.equal(next.storage.size,0);assert.equal(next.api.state.step,'customer');
}
{
  let reply;
  const f=fixture({invoke:()=>new Promise(resolve=>{reply=resolve;})});
  f.wake();f.seed();const request=f.api.submitCheckIn();await f.flush();
  assert.equal(f.calls.length,1);f.pagehide();privateFieldsCleared(f);f.wake();
  assert.equal(f.api.state.step,'locked');assert.equal(f.node('#screenView').querySelector('[data-verify]'),null);
  reply({data:{reference:'GC-000021',workOrderCreated:true}});await request;
  privateFieldsCleared(f);assert.equal(f.storage.size,0);assert.equal(f.api.state.step,'customer');
  assert.doesNotMatch(f.node('#screenView').innerHTML,/GC-000021/);
}
{
  let first;
  const f=fixture({invoke:async(body,n)=>n===1?new Promise(resolve=>{first=resolve;}):
    {data:{reference:'GC-000022',workOrderCreated:true}}});
  f.wake();f.seed();const waiting=f.api.submitCheckIn();await f.flush();f.timeout();await waiting;
  await f.api.submitCheckIn();assert.equal(f.calls.length,2);assert.equal(f.calls[1],f.calls[0]);assert.equal(f.api.state.receipt.reference,'GC-000022');
  first({data:{reference:'GC-000022',workOrderCreated:true}});await f.flush();assert.equal(f.storage.size,0);
}
for (const results of [
  [{error:{status:422},data:{code:'check_contact'}}, 'customer'],
  [{error:{status:503},data:{code:'check_in_not_saved'}}, 'device']
]) {
  const f=fixture({invoke:async()=>results[0]});
  f.wake();f.seed();await f.api.submitCheckIn();assert.equal(f.storage.size,0);
  assert.equal(f.api.state.step,results[1]);assert.equal(f.api.state.submittedPayload,null);
}
{
  const f=fixture({invoke:async body=>body.kioskStep==='review'?{data:{recognized:true,reviewToken:'nonce'}}:{data:{workOrderCreated:true,reference:'GC-000019'}}});
  f.wake();f.seed();await f.api.reviewCheckIn();
  assert.equal(f.api.state.step,'review');assert.equal(f.calls.length,1);
  assert.equal(f.calls[0].kioskStep,'review');assert.equal(f.storage.size,0);
  const screen=f.node('#screenView');assert.match(screen.innerHTML,/matching request/);assert.match(screen.innerHTML,/Lenovo Test/);
  assert.doesNotMatch(screen.innerHTML,/fixture@example|5550100100/);
  screen.querySelector('[data-confirm]').onclick();await f.flush();
  assert.equal(f.api.state.step,'done');assert.equal(f.calls.length,2);assert.equal(f.calls[1].kioskStep,'confirm');
  assert.equal(f.calls[1].reviewToken,'nonce');assert.equal(f.calls[0].clientRequestId,f.calls[1].clientRequestId);
}
{
  const f=fixture({invoke:async body=>({data:{recognized:false,reviewToken:'nonce'}})});
  f.wake();f.seed();await f.api.reviewCheckIn();f.node('#screenView').querySelector('[data-edit]').onclick();
  assert.equal(f.api.state.step,'device');assert.equal(f.api.state.review,null);assert.equal(f.calls.length,1);
  f.hide();privateFieldsCleared(f);assert.equal(f.api.state.review,null);
}
{
  let resolve;
  const f=fixture({invoke:async()=>new Promise(done=>resolve=done)});
  f.wake();f.seed();const pending=f.api.reviewCheckIn();await f.flush();f.hide();
  resolve({data:{reviewToken:'expired',recognized:true}});await pending;privateFieldsCleared(f);assert.equal(f.api.state.review,null);
}
console.log('PASS shared kiosk idle, background, reload, late confirmations, staff reconciliation, offline send and exact timeout retries; all requests mocked.');
