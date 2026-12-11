import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const {parseHTML}=createRequire(process.env.GC_CUSTOMER_UPDATE_TEST_DEPS||new URL('../package.json',import.meta.url))('linkedom');
const source=fs.readFileSync(new URL('../account-notifications.js',import.meta.url),'utf8');
const events=['status_changed','parts_ready','invoice_ready'],view=()=>({events:events.map(event=>({event,email:false,sms:false})),channels:{email:{verified:true,providerReady:true,canEnable:true},sms:{verified:false,providerReady:false,canEnable:false}}});
const flush=async()=>{for(let n=0;n<20;n++)await Promise.resolve();};
function harness(initial=view()){
 const {window}=parseHTML('<html><body><main id="account-dashboard"></main></body></html>'),{document}=window,calls=[];
 delete window.GotCrackedCustomerNotifications;
 Object.defineProperty(window.HTMLInputElement.prototype,'checked',{configurable:true,get(){return this.hasAttribute('checked');},set(value){this.toggleAttribute('checked',Boolean(value));}});
 let revision=1,state=initial,save=async selected=>({...state,events:selected});
 window.GotCrackedCustomerNotificationAccount={current:()=>({preferences:state,revision}),save:async selected=>{calls.push(selected);state=await save(selected);return state;}};
 vm.runInNewContext(source,{window,document,console});
 return {window,document,calls,api:window.GotCrackedCustomerNotifications,form:()=>document.querySelector('form'),status:()=>document.querySelector('[role="status"]'),input:(event,channel)=>document.querySelector('[data-update-event="'+event+'"][data-update-channel="'+channel+'"]'),setSave:fn=>save=fn,setRevision:n=>revision=n};
}
{
 const h=harness();assert.equal(h.document.querySelectorAll('input[type="checkbox"]').length,6);assert.equal([...h.document.querySelectorAll('input')].some(node=>node.checked),false);
 assert.equal(h.input('status_changed','email').disabled,false);assert.equal(h.input('status_changed','sms').disabled,true);assert.match(h.document.body.textContent,/Not Active at the Shop/);
 h.input('status_changed','email').checked=true;const input=h.input('status_changed','email');h.api.render(view(),1);assert.equal(h.input('status_changed','email'),input,'background profile refresh preserves a dirty native control');
 h.form().dispatchEvent(new h.window.Event('submit',{bubbles:true,cancelable:true}));await flush();assert.equal(h.calls.length,1);assert.equal(h.calls[0][0].email,true);assert.match(h.status().textContent,/Preferences Saved/);
}
{
 const h=harness();h.input('parts_ready','email').checked=true;h.setSave(async()=>{throw Error('Save Failed');});
 h.form().dispatchEvent(new h.window.Event('submit',{bubbles:true,cancelable:true}));await flush();assert.equal(h.input('parts_ready','email').checked,true,'failed save retains the draft');assert.match(h.status().textContent,/Save Failed/);
 h.api.render({...view(),unavailable:true},1);assert.match(h.status().textContent,/Could Not Be Refreshed/);assert.equal(h.input('parts_ready','email').checked,true);
}
{
 const h=harness({...view(),unavailable:true});assert.equal(h.form(),null);assert.match(h.document.body.textContent,/No Settings Were Changed/);
}
{
 const state=view();state.events[0].sms=true;const h=harness(state);assert.equal(h.input('status_changed','sms').disabled,false,'a previously enabled channel can always be opted out');
 h.input('status_changed','sms').checked=false;h.form().dispatchEvent(new h.window.Event('submit',{bubbles:true,cancelable:true}));await flush();assert.equal(h.calls[0][0].sms,false);
}
{
 const h=harness();let resolve;h.setSave(()=>new Promise(done=>resolve=done));h.input('status_changed','email').checked=true;const form=h.form();
 form.dispatchEvent(new h.window.Event('submit',{bubbles:true,cancelable:true}));form.dispatchEvent(new h.window.Event('submit',{bubbles:true,cancelable:true}));await flush();assert.equal(h.calls.length,1,'duplicate submits share one save');
 h.setRevision(2);h.api.clear();resolve(view());await flush();assert.equal(h.document.getElementById('account-update-preferences'),null,'late save cannot restore signed-out settings');
}
console.log('PASS website update preferences: default off, capability gating, opt-out, dirty/error retention, explicit unavailable state, duplicate guard and sign-out isolation. Detached DOM only.');
