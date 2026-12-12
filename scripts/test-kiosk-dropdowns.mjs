import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const source=read('kiosk/app.js'),catalog={window:{}};vm.runInNewContext(read('kiosk/device-catalog.js'),catalog);
const config=source.slice(source.indexOf('  const deviceOptions ='),source.indexOf('  const $ ='));
const renderers=source.slice(source.indexOf('  function renderCustomer()'),source.indexOf('  function renderDone()'));
const payload=source.slice(source.indexOf('  async function intakePayload()'),source.indexOf('  async function createCheckIn('));
let handlers={},fields={},html='',errors=[],renders=0,invalidField;
const view={set innerHTML(value){html=value;handlers={};},get innerHTML(){return html;}};
const form={get elements(){return fields;},addEventListener:(name,fn)=>handlers[name]=fn};
const context={window:catalog.window,screenView:view,$:()=>form,setHeading(){},bindBack(){},render:()=>renders++,reviewCheckIn:()=>renders++,showInlineError:(m,input)=>{errors.push(m);invalidField=input;},escapeHtml:v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))};
vm.createContext(context);vm.runInContext(config+renderers.slice(0,renderers.indexOf('  async function reviewCheckIn()'))+payload+'\nthis.api={state,findDevices,selectDevice,serviceGroups,renderCustomer,renderDevice,intakePayload};',context);
const {api}=context;let checks=0;const ok=(v,message)=>{assert.ok(v,message);checks++;};
const field=(name,value)=>fields[name]={name,value,required:false};
const submit=()=>handlers.submit({preventDefault(){}});
field('email','');api.state.mode='walk-in';api.renderCustomer();
ok(/name="email"[^>]*type="email"/.test(html),'Email remains typed');ok(!/name="email"[^>]*required/.test(html),'Email optional for Text/Call');
for(const key of ['firstName','lastName'])ok(new RegExp('name="'+key+'"[^>]*required').test(html),'Required name field: '+key);
for(const [name,value]of Object.entries({firstName:'',lastName:' ',phone:'5405550101',email:'',preferredContact:'Text'}))field(name,value);
submit();ok(api.state.step==='customer'&&invalidField===fields.firstName&&errors.at(-1)==='Enter your first name.','Missing first name targets its own field');
fields.firstName.value='  Mary Ann ';submit();ok(api.state.step==='customer'&&invalidField===fields.lastName&&errors.at(-1)==='Enter your last name.','Missing surname keeps the draft on the contact step');
fields.lastName.value=" de la Cruz-O'Neill ";submit();
ok(api.state.step==='device'&&api.state.firstName==='Mary Ann'&&api.state.lastName==="de la Cruz-O'Neill",'Separate given and family names survive intact');
api.state.step='customer';api.state.preferredContact='Email';fields.preferredContact.value='Email';api.renderCustomer();submit();ok(errors.at(-1).includes('valid email'),'Email preference requires valid address');
api.state.category='Phone';api.state.brand='Apple';api.state.model='iPhone 17 Pro Max';api.state.service='Screen Repair';api.renderDevice();
for(const name of ['category','service'])ok(new RegExp('<select name="'+name+'" required>').test(html),'Required dropdown: '+name);
for(const name of ['brand','model'])ok(html.includes('<select name="'+name+'">'),'Optional catalog dropdown: '+name);
ok(html.includes('iPhone 17 Pro Max'),'Current iPhone family available');ok(!html.includes('<datalist'),'No predictive-only input');
fields={};for(const name of ['category','brand','model','service'])field(name,api.state[name]);submit();ok(api.state.device==='Apple iPhone 17 Pro Max','Selected model reaches review');
api.renderDevice();handlers.change({target:{name:'category',value:'Console'}});ok(api.state.brand===''&&api.state.model===''&&api.state.service==='','Category resets incompatible choices');
api.state.brand='Nintendo';api.renderDevice();ok(html.includes('value="Switch"'),'Console model choices populated');ok(!html.includes('iPhone 17 Pro Max'),'Phone models excluded from console choices');
api.state.brand='Not Listed / Not Sure';api.state.model='Not Listed / Not Sure';api.renderDevice();ok(html.includes('Other Brand (Optional)')&&html.includes('Model or Family (Optional)'),'Clear unknown-device fallback');
fields={};for(const [name,value]of Object.entries({category:'Console',brand:'Not Listed / Not Sure',model:'Not Listed / Not Sure',customBrand:'',customModel:'',service:'Not Sure / Ask Our Team'}))field(name,value);submit();ok(api.state.device==='Model Not Sure','Unknown model can still check in');
api.state.customModel='<script>bad</script>';api.renderDevice();ok(!html.includes('value="<script>'),'Customer-entered model escaped');
for(const category of ['Phone','Tablet','Laptop','Desktop','Console','Other']){
  Object.assign(api.state,{category,brand:'',model:'',customBrand:'',customModel:'',service:''});
  api.renderDevice();ok(html.includes('name="customModel"'),'Free entry available without selecting a placeholder: '+category);
  fields={};for(const [name,value]of Object.entries({category,brand:'',customBrand:'Fixture Maker',customModel:'Family X',service:'Diagnostics'}))field(name,value);
  submit();ok(api.state.device==='Fixture Maker Family X'&&api.state.category===category,'Uncataloged brand, family and type retained: '+category);
}
Object.assign(api.state,{category:'Laptop',brand:'Lenovo',model:'',customBrand:'',customModel:'ThinkPad T14',service:''});fields={};
api.renderDevice();for(const [name,value]of Object.entries({category:'Laptop',brand:'Lenovo',customModel:'ThinkPad T14',service:''}))field(name,value);
const beforeInvalid=renders;submit();ok(renders===beforeInvalid&&api.state.customModel==='ThinkPad T14','Missing repair leaves entered laptop details intact');
fields.service.value='Keyboard Repair';submit();ok(api.state.device==='Lenovo ThinkPad T14','Lenovo laptop needs no matching model dropdown entry');
Object.assign(api.state,{category:'Laptop',brand:'Lenovo',model:'',customBrand:'',customModel:'',service:'Diagnostics'});fields={};api.renderDevice();
for(const name of ['category','brand','customModel','service'])field(name,api.state[name]);submit();
ok(api.state.device==='Lenovo Model Not Sure','Known brand and unknown model can check in directly');
api.state.clientRequestId='fixture-only';
for(const [category,brand,model,customModel,expected] of [
  ['Console','Sony','','','PlayStation (Model Not Sure)'],
  ['Console','Sony','','PlayStation','PlayStation'],
  ['Console','Sony','','PS Vita 2000','PS Vita 2000'],
  ['Console','Sony','PlayStation 4 Pro','','PlayStation 4 Pro'],
  ['Console','Nintendo','','','Model Not Sure'],
  ['Phone','Sony','','','Model Not Sure']
]){
  Object.assign(api.state,{category,brand,model,customBrand:'',customModel,service:'Diagnostics'});
  fields={};api.renderDevice();for(const name of ['category','brand','model','customModel','service'])field(name,api.state[name]);
  submit();ok(api.state.device===brand+' '+expected,'Device display preserves family or entered model: '+expected);
  const body=await api.intakePayload();
  ok(body.deviceType===category&&body.manufacturer===brand&&body.deviceModel===expected&&body.model===api.state.device,'Saved device identity agrees with the displayed device');
}
api.selectDevice('Galaxy A54');ok(api.state.brand==='Samsung'&&api.state.model.startsWith('A54'),'Samsung Galaxy alias');
api.selectDevice('S24+');ok(api.state.model==='Galaxy S24+','Plus model never resolves to the standard version');
api.selectDevice('PS5');ok(api.state.brand==='Sony'&&api.state.category==='Console','PS5 is searchable');
ok(api.findDevices('ThinkPad').some(d=>d.brand==='Lenovo'&&d.name==='ThinkPad T14'),'ThinkPad suggestions');
api.selectDevice('Lenovo ThinkPad T14');ok(api.state.category==='Laptop'&&api.state.model==='ThinkPad T14','Lenovo family in offline catalog');
api.selectDevice('Lenovo ThinkPad T14 rare <&>');
ok(api.state.category==='Other'&&api.state.customModel==='Lenovo ThinkPad T14 rare <&>','Unknown device kept verbatim');
api.selectDevice('iPhone 17 Pro Max');ok(api.state.category==='Phone'&&api.state.model==='iPhone 17 Pro Max','Exact search maps to catalog');
for(const category of ['Phone','Tablet','Laptop','Desktop','Console','Other'])ok(api.serviceGroups(category)[0][1][0]==='Diagnostics','Diagnostics first');
console.log(`PASS ${checks} kiosk contact/dropdown checks: optional email, current catalog, dependent choices, unknown devices and escaping. Renderer/event handlers only; no customer writes.`);
