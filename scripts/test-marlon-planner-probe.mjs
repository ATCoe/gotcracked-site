import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('./marlon-executor.mjs',import.meta.url),'utf8');
const probe=source.slice(source.indexOf('async function probe(){'),source.indexOf('async function fail('));
let output=0,calls=0,bad=false;
const context={oidc:async()=>'synthetic-oidc',PLANNER:'fixture-planner',console:{log(){output++;}},post:async(url,token,body)=>{
 calls++;assert.equal(url,'fixture-planner');assert.equal(token,'synthetic-oidc');assert.equal(body.ticket.ticket_number,0);assert.equal(body.candidates.length,1);
 return{model:'fixture-model',plan:{edits:[{path:body.candidates[0].path,find:'Notifcations',replace:bad?'Incorrect':'Notifications'}]}};
}};
vm.createContext(context);vm.runInContext(probe+'this.probe=probe;',context);
await context.probe();assert.equal(output,1);bad=true;await assert.rejects(context.probe(),/invalid synthetic edit/);assert.equal(output,1);assert.equal(calls,2);
assert.doesNotMatch(probe,/applyPlan\(|report\(|fs\.|git\(/,'capability probe cannot claim, resolve, write or deploy');
console.log('PASS authenticated planning probe validates only an in-memory synthetic edit and never mutates tickets or repository files.');
