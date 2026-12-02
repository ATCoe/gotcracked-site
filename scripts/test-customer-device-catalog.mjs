import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../customer-device-catalog.js',import.meta.url),'utf8');
class Node {
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.listeners={};this.value='';this.hidden=false;this.disabled=false;this.attributes={};this.parent=null;this.isConnected=true;}
  setAttribute(name,value){this.attributes[name]=value;}
  appendChild(node){node.parent=this;this.children.push(node);return node;}
  replaceChildren(...nodes){this.children=[];for(const node of nodes)this.appendChild(node);}
  before(node){const at=this.parent.children.indexOf(this);this.parent.children.splice(at,0,node);node.parent=this.parent;}
  addEventListener(name,fn){(this.listeners[name] ||= []).push(fn);}
  dispatchEvent(event){for(const fn of this.listeners[event.type]||[])fn(event);return true;}
  closest(tag){return this.parent?.tagName===tag.toUpperCase()?this.parent:this.parent?.closest(tag);}
  get options(){return this.children;}
  focus(){this.focused=true;}
  all(){return this.children.flatMap(node=>[node,...node.all()]);}
  querySelector(selector){
    if(selector==='[data-device-catalog]')return this.all().find(node=>Object.hasOwn(node.dataset,'deviceCatalog'));
    const names=[...selector.matchAll(/\[name="([^"]+)"\]/g)].map(match=>match[1]);return this.all().find(node=>names.includes(node.name));
  }
}
const document={querySelectorAll:()=>[],createElement:tag=>new Node(tag)};
const context={document,window:{__GC_TEST__:true},Event:class{constructor(type,options={}){this.type=type;Object.assign(this,options)}},queueMicrotask,console};
vm.runInNewContext(source,context);const api=context.window.GotCrackedCustomerDeviceCatalog;
const defer=()=>{let resolve,reject;return {promise:new Promise((yes,no)=>{resolve=yes;reject=no}),resolve:value=>resolve(value),reject:error=>reject(error)}};
const model=(id,manufacturer,category,name,codes=[])=>({id,manufacturer,category,name,model_numbers:codes});
const rows=[model('ipad','Apple','Tablet','iPad 9 (2021)',['A2602']),model('mac','Apple','Laptop','MacBook Pro 14" A2779',['A2779']),model('samsung','Samsung','Phone','Galaxy A54 5G',['SM-A546']),model('iphone','Apple','Phone','iPhone 17'),model('camera','GoPro','Other','GoPro Hero 13')];
function fixture({appointment=false}={}){
  const form=new Node('form');form.id=appointment?'appointment-form':'booking-form';
  const type=appointment?null:new Node('select');if(type){type.name='deviceType';form.appendChild(type);}
  const label=new Node('label'),original=new Node('input');original.name=appointment?'device':'model';original.required=!appointment;label.appendChild(original);form.appendChild(label);
  const controls=()=>Object.fromEntries(form.all().filter(node=>node.id).map(node=>[node.id.split('-catalog-')[1],node]));
  const change=(node,value)=>{node.value=value;node.dispatchEvent({type:'change'});};
  return {form,type,label,original,controls,change};
}
let checks=0;const equal=(a,b,message)=>{assert.deepEqual(a,b,message);checks++;};

// More than 1,000 rows must be read completely; only public catalog fields are requested.
{
  const calls=[],data=Array.from({length:1137},(_,i)=>({id:String(i),name:'Model '+i,category:'Phone',manufacturer:{name:'Brand'},model_numbers:[]}));
  const client={from(table){const request={table};calls.push(request);const builder={select(fields){request.fields=fields;return builder},eq(key,value){request.filter=[key,value];return builder},order(key){request.order=key;return builder},range(from,to){request.range=[from,to];return Promise.resolve({data:data.slice(from,to+1)})}};return builder}};
  equal((await api.loadModels(client)).length,1137);equal(calls.length,5);equal(calls[4].range,[1000,1249]);equal(calls.every(call=>call.table==='device_catalog_models'&&call.fields==='id,name,category,model_numbers,manufacturer:device_catalog_manufacturers(name)'&&call.order==='id'),true,'Public catalog query never reads supplier listings, costs or private metadata');
  const duplicate={from(){const b={select:()=>b,eq:()=>b,order:()=>b,range:()=>Promise.resolve({data:Array(250).fill(data[0])})};return b}};
  await assert.rejects(api.loadModels(duplicate),/did not advance/);checks++;
}
{
  const view=fixture(),pending=defer();view.original.value='A Device Entered While Loading';view.type.value='Tablet';const done=api.enhance(view.form,pending.promise);
  equal(view.label.hidden,false);equal(view.controls().brand.disabled,true);
  pending.resolve(rows);await done;
  equal(view.original.value,'A Device Entered While Loading','Late catalog loading cannot overwrite a customer draft');
  const fields=view.controls();equal(fields.brand.options.map(option=>option.value),['','Apple','__manual__']);
  view.change(fields.brand,'Apple');equal(fields.model.options.map(option=>option.value),['','ipad','__manual__','__unknown__']);
  fields.search.value='A2602';fields.search.dispatchEvent({type:'input'});equal(fields.model.options.some(option=>option.value==='ipad'),true,'Model-number filtering uses catalog aliases');
  view.change(fields.model,'ipad');equal(view.original.value,'Apple iPad 9 (2021)');equal(view.label.hidden,true);
  fields.search.value='missing';fields.search.dispatchEvent({type:'input'});equal(fields.model.options.some(option=>option.value==='ipad'),true,'Filtering cannot silently discard a chosen device');
  view.change(view.type,'Phone');equal(view.original.value,'','Changing device type clears a prior catalog choice');equal(view.label.hidden,false);equal(fields.brand.value,'');
  view.change(fields.brand,'Samsung');view.change(fields.model,'__unknown__');equal(view.original.value,'Samsung Device (Model Not Sure)','An unknown model does not prevent sending a request');
  view.change(fields.model,'__manual__');equal(view.label.hidden,false);equal(view.original.value,'');equal(view.original.focused,true);
  view.original.value='My Manually Entered Phone';view.original.dispatchEvent({type:'input'});view.change(view.type,'Computer');equal(view.original.value,'My Manually Entered Phone','Changing filters preserves manual text');
  view.change(fields.brand,'Apple');view.change(fields.model,'mac');equal(view.original.value,'Apple MacBook Pro 14" A2779');
  view.form.dispatchEvent({type:'reset'});await Promise.resolve();equal(view.label.hidden,false);equal(fields.model.value,'');equal(fields.brand.value,'');
}
{
  const view=fixture();view.type.value='Other device';await api.enhance(view.form,Promise.resolve(rows));equal(view.controls().brand.options.some(option=>option.value==='GoPro'),true,'Other devices remain available rather than being dropped from supplier coverage');
  const failed=fixture();failed.original.value='My Device';await api.enhance(failed.form,Promise.reject(Error('Offline')));equal(failed.original.value,'My Device');equal(failed.label.hidden,false);equal(failed.controls().brand.disabled,true);equal(failed.form.all().find(node=>node.attributes.role==='status').textContent.includes('temporarily unavailable'),true);
  const appointment=fixture({appointment:true});await api.enhance(appointment.form,Promise.resolve(rows));equal(appointment.original.required,false);equal(Boolean(appointment.controls().type),true,'Optional appointment device gets the same choices without becoming required');
}
equal(api.displayName(model('one','Samsung','Phone','Samsung Galaxy A54')),'Samsung Galaxy A54','Brand is not duplicated in submitted model text');
for(const page of ['request.html','pickup.html','authorization.html','appointment.html']){
  const html=fs.readFileSync(new URL('../'+page,import.meta.url),'utf8');assert.match(html,/customer-device-catalog\.js\?v=20261202-device-catalog1/);assert.match(html,/customer-device-catalog\.css\?v=20261202-device-catalog1/);checks+=2;
}
console.log(`PASS ${checks} customer catalog pagination, public-field, dropdown, draft, model-code, unknown-model, reset and offline checks.`);
