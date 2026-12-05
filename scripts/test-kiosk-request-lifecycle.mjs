import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../kiosk/app.js',import.meta.url),'utf8');
const stateSource=source.slice(source.indexOf('  const state = {'),source.indexOf('  const $ ='));
const requests=source.slice(source.indexOf('  async function intakePayload()'),source.indexOf('  function renderLoading()'));
const reset=source.slice(source.indexOf('  function reset()'),source.indexOf('  function updateClock()'));
const deferred=()=>{let resolve,reject;return {promise:new Promise((done,fail)=>{resolve=done;reject=fail;}),resolve:value=>resolve(value),reject:error=>reject(error)};};
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
function fixture(){
  let uuid=0,timer=0;const calls=[],renders=[],errors=[],timers=new Map();
  const context={Date,Intl,Object,Math,Number,String,Promise,Error,crypto:{randomUUID:()=>`00000000-0000-4000-8000-${String(++uuid).padStart(12,'0')}`},config:{requestTimeoutMs:1000},demoMode:false,
    localParts:()=>({year:'2026',month:'11',day:'28',hour:'12',minute:'15'}),currentStoreHours:async()=>({sat:['10:00','18:00']}),
    setConnection(){},renderLoading(){},renderSystemState:kind=>errors.push(kind),render:()=>renders.push(context.kiosk.state.receipt?.reference||context.kiosk.state.step),announce(){},
    $:()=>({elements:{firstName:'firstName',lastName:'lastName'}}),showInlineError:(message,field)=>errors.push({message,field})};
  context.window={GOTCRACKED_KIOSK_SCHEDULE:{bookingWindow:()=> '10 AM-1 PM'},setTimeout:callback=>{const id=++timer;timers.set(id,callback);return id;},clearTimeout:id=>timers.delete(id),supabaseClient:{functions:{invoke:async(name,{body})=>{calls.push({name,body:{...body}});return context.invoke(name,body);}}}};
  context.invoke=async()=>({data:{workOrderCreated:true,reference:'GC-SYNTHETIC'},error:null});
  vm.createContext(context);vm.runInContext(stateSource+requests+reset+'\nthis.kiosk={state,submitCheckIn,reset,intakePayload,pending:()=>checkInPending};',context);
  const fill=(firstName='Mary Ann',lastName="de la Cruz-O'Neill")=>Object.assign(context.kiosk.state,{step:'device',mode:'walk-in',firstName,lastName,phone:'5405550101',email:'synthetic@example.invalid',device:'iPhone / phone',service:'Screen repair',consent:true});
  fill();return {context,api:context.kiosk,calls,renders,errors,timers,fill};
}
let checks=0;const check=(a,b,message)=>{assert.equal(a,b,message);checks++;};
{
  const f=fixture(),pending=deferred();f.context.invoke=()=>pending.promise;
  const first=f.api.submitCheckIn();await flush();await f.api.submitCheckIn();
  check(f.calls.length,1,'Two submit activations send only one check-in');
  pending.resolve({data:{workOrderCreated:true,reference:'GC-FIRST'}});await first;
  check(f.api.state.step,'done');check(f.calls[0].body.firstName,'Mary Ann');check(f.calls[0].body.lastName,"de la Cruz-O'Neill",'Submitted surname is preserved exactly');
  const previous=f.calls[0].body.clientRequestId;f.api.reset();f.fill('Second Customer');await f.api.submitCheckIn();
  check(f.calls.length,2);check(f.calls[1].body.clientRequestId===previous,false,'The next customer receives a fresh request key');
}
{
  const f=fixture();f.context.invoke=async()=>{throw Error('Synthetic lost reply');};await f.api.submitCheckIn();
  const original=f.calls[0].body;check(f.api.state.systemState,'error');
  f.context.localParts=()=>({year:'2026',month:'11',day:'28',hour:'16',minute:'10'});
  f.api.state.notes='Changed after unknown response';f.api.state.lastName='';f.context.invoke=async()=>({data:{workOrderCreated:true,reference:'GC-RECOVERED'}});await f.api.submitCheckIn();
  assert.deepEqual(f.calls[1].body,original,'Retry reuses the exact submitted details, start time, window and request key');checks++;
  check(f.api.state.receipt.reference,'GC-RECOVERED');
}
{
  const f=fixture(),old=deferred(),next=deferred();f.context.invoke=()=>old.promise;
  const first=f.api.submitCheckIn();await flush();f.api.reset();f.fill('New Customer');f.context.invoke=()=>next.promise;
  const second=f.api.submitCheckIn();await flush();old.resolve({data:{workOrderCreated:true,reference:'GC-OLD'}});await first;
  check(f.api.pending(),true,'An old completion cannot unlock the next customer submit');
  await f.api.submitCheckIn();check(f.calls.length,2);
  check(f.api.state.receipt,null,'The prior customer receipt cannot replace the new check-in');
  next.resolve({data:{workOrderCreated:true,reference:'GC-NEW'}});await second;check(f.api.state.receipt.reference,'GC-NEW');
  check(f.renders.includes('GC-OLD'),false,'Late private details are never rendered after restart');
}
{
  const f=fixture(),hours=deferred();f.context.currentStoreHours=()=>hours.promise;
  const saving=f.api.submitCheckIn();f.api.reset();hours.resolve({sat:['10:00','18:00']});await saving;
  check(f.calls.length,0,'A reset during hours lookup prevents the old API request entirely');check(f.api.state.step,'customer');
}
{
  const f=fixture();f.fill('Mary Ann',' ');
  await f.api.submitCheckIn();check(f.calls.length,0,'A new request cannot submit a blank last name');check(f.api.state.step,'customer');
  assert.deepEqual(f.errors.at(-1),{message:'Enter your last name.',field:'lastName'});
}
console.log(`PASS ${checks} kiosk duplicate-submit, exact retry, new-customer key, required name and stale-response checks; no real check-ins.`);
