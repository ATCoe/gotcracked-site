import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
const pagesIn=(directory,prefix='')=>fs.readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{
  if(entry.name.startsWith('.')||['assets','docs','scripts','functions','cloudflare'].includes(entry.name))return [];
  const relative=prefix+entry.name;
  return entry.isDirectory()?pagesIn(path.join(directory,entry.name),relative+'/'):entry.name.endsWith('.html')?[relative]:[];
});
const pages=pagesIn(root);
const parse=source=>{
  const ids=new Set(),references=[],duplicates=[];
  for(const [tag] of source.matchAll(/<[a-z][^>]*>/gi)){
    const attrs=Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(([,name,a,b])=>[name,a??b]));
    if(attrs.id){if(ids.has(attrs.id))duplicates.push(attrs.id);ids.add(attrs.id);}
    for(const name of ['href','src'])if(attrs[name])references.push({tag:tag.slice(1).split(/[\s>]/)[0],name,raw:attrs[name]});
    if(/^<img\b/i.test(tag))assert.ok(Object.hasOwn(attrs,'alt'),'Every image declares meaningful or decorative alt text: '+tag);
  }
  return {ids,references,duplicates};
};
const parsed=new Map(pages.map(name=>[name,parse(fs.readFileSync(path.join(root,name),'utf8'))]));
let checks=0;
for(const [page,data] of parsed){
  assert.deepEqual(data.duplicates,[],page+' has unique IDs');checks++;
  for(const {tag,name,raw} of data.references){
    if(raw==='#')continue;
    const url=new URL(raw,new URL(page,'https://gotcracked.co/'));if(url.origin!=='https://gotcracked.co'||/^[a-z]+:/i.test(raw)&&!raw.startsWith('https://gotcracked.co'))continue;
    let relative=decodeURIComponent(url.pathname).replace(/^\//,'');if(!relative||relative.endsWith('/'))relative+='index.html';
    if(!path.extname(relative)&&(!fs.existsSync(path.join(root,relative))||!fs.statSync(path.join(root,relative)).isFile()))relative+='.html';
    let current=root;
    for(const part of relative.split('/')){assert.ok(fs.readdirSync(current).includes(part),`${page}: exact-case target for ${tag}.${name} ${raw}`);current=path.join(current,part);}
    assert.ok(fs.statSync(current).isFile(),`${page}: existing file for ${raw}`);checks++;
    if(url.hash&&parsed.has(relative)){assert.ok(parsed.get(relative).ids.has(decodeURIComponent(url.hash.slice(1))),`${page}: existing ${url.hash} in ${relative}`);checks++;}
  }
}
console.log(`PASS ${checks} internal routes, exact-case resources, fragments, unique IDs and image-alt checks across ${pages.length} pages.`);
