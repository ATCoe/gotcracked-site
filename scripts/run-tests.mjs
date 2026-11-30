import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Every suite uses source fixtures, synthetic browsers or synthetic transports.
// Browser captures and live form submissions are deliberately separate tools.
const directory=new URL('./',import.meta.url);
const tests=fs.readdirSync(directory).filter(name=>/^test-.*\.mjs$/.test(name)).sort();
const failed=[];
for(const name of tests){
  const result=spawnSync(process.execPath,[fileURLToPath(new URL(name,directory))],{encoding:'utf8',maxBuffer:4*1024*1024});
  console.log(`${result.status===0?'PASS':'FAIL'} ${name}`);
  if(result.status!==0){failed.push(name);if(result.error)console.error(result.error.message);process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');}
}
console.log(`${tests.length-failed.length}/${tests.length} customer website execution suites passed.`);
if(failed.length)process.exitCode=1;
