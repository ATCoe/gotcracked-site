import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read=file=>fs.readFileSync(new URL('../'+file,import.meta.url),'utf8');
const app=read('app.js');
const sources=[['Public Navigation',app.slice(app.indexOf("  const menu = $('.menu-button')"),app.indexOf('  const revealItems ='))],['Account Navigation',read('customer-navigation.js')]];
let checks=0;
for(const [name,source] of sources){
  const classes=()=>{const values=new Set();return {toggle(key,on){if(on)values.add(key);else values.delete(key);},contains:key=>values.has(key)};};
  const documentHandlers={},windowHandlers={},menuHandlers={},attrs={};let focused=0,mobile=true;
  const menu={classList:classes(),setAttribute:(key,value)=>attrs[key]=value,addEventListener:(key,fn)=>menuHandlers[key]=fn,focus:()=>focused++};
  const nav={classList:classes(),querySelectorAll:()=>[]};
  const document={body:{classList:classes()},querySelector:selector=>selector==='.menu-button'?menu:selector==='#site-nav'?nav:null,addEventListener:(key,fn)=>documentHandlers[key]=fn};
  const context={document,Element:class{},$:selector=>document.querySelector(selector),$$:()=>[],matchMedia:()=>({matches:mobile}),addEventListener:(key,fn)=>windowHandlers[key]=fn};
  context.window={matchMedia:context.matchMedia,addEventListener:context.addEventListener};
  vm.runInNewContext(source,context);
  menuHandlers.click();assert.equal(nav.classList.contains('open'),true,name+' opens the menu');checks++;
  assert.equal(document.body.classList.contains('nav-open'),true,name+' prevents background scrolling');checks++;
  assert.equal(attrs['aria-expanded'],'true');checks++;
  documentHandlers.keydown({key:'Escape'});assert.equal(nav.classList.contains('open'),false);checks++;
  assert.equal(document.body.classList.contains('nav-open'),false);checks++;
  assert.equal(attrs['aria-expanded'],'false');checks++;
  assert.equal(focused,1,name+' restores focus to the menu button');checks++;
  documentHandlers.keydown({key:'Escape'});assert.equal(focused,1,name+' does not steal focus when already closed');checks++;
  menuHandlers.click();mobile=false;windowHandlers.resize();assert.equal(nav.classList.contains('open'),false,name+' resets on desktop resize');checks++;
}
console.log(`PASS ${checks} public/account mobile navigation focus, scroll lock and resize checks.`);
