import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const workflow=readFileSync(new URL('../.github/workflows/marlon-executor.yml',import.meta.url),'utf8');
const execute=workflow.slice(workflow.indexOf('  execute-one-ticket:\n'));
assert.match(execute,/^    needs: planner-probe$/m,'execution waits for the independent read-only probe job');
const expression=execute.match(/^    if: (.+)$/m)?.[1];
assert.ok(expression,'workflow execution condition exists');
const evaluate=(event,result,canceled=false)=>vm.runInNewContext(expression,{
  github:{event_name:event},needs:{'planner-probe':{result}},always:()=>true,cancelled:()=>canceled
});
assert.equal(evaluate('workflow_dispatch','success'),true);
for(const result of ['failure','cancelled','skipped'])assert.equal(evaluate('workflow_dispatch',result),false,'failed or skipped manual probe cannot claim work');
assert.equal(evaluate('schedule','skipped'),true,'scheduled execution retains existing behavior');
assert.equal(evaluate('push','skipped'),false,'source push wakes a separate main dispatch instead of claiming directly');
assert.equal(evaluate('workflow_dispatch','success',true),false,'canceled workflow cannot claim');
const probe=workflow.slice(workflow.indexOf('  planner-probe:\n'),workflow.indexOf('  wake-on-executor-update:\n'));
assert.match(probe,/timeout-minutes: 7/);
assert.match(probe,/contents: read/);assert.match(probe,/id-token: write/);
assert.match(probe,/node scripts\/marlon-executor\.mjs probe/);
assert.doesNotMatch(probe,/marlon-executor\.mjs (prepare|complete)|contents: write/);
console.log('PASS workflow event and probe-result matrix; manual dispatch cannot claim before safe OIDC probe acceptance.');
