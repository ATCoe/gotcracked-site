import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const terms=JSON.parse(read('service-authorization-terms.json'));
assert.ok(read('authorization.html').includes(terms.text),'exact terms are visible before signing');
assert.ok(read('authorization.html').includes('value="'+terms.version+'"'));
assert.match(read('app.js'),/const visit = serviceMode.value === 'walk_in'/);
assert.match(read('app.js'),/window.GotCrackedAuthorization.validate/);
assert.match(read('app.js'),/review.replaceChildren/);
assert.doesNotMatch(read('service-authorization.js'),/localStorage|sessionStorage/);
for(const page of ['pickup.html','authorization.html']){assert.match(read(page),/name="consent"/);assert.doesNotMatch(read(page),/name="date"|name="time"/);}
assert.match(read('customer-sw.js'),/route === '\/authorization'/);
const app=read('app.js');
const socialRenderer=app.slice(app.indexOf('  const safePublicUrl'),app.indexOf('  const localDateISO'));
const settings={youtube_channel_url:'https://youtube.com/example',tiktok_profile_url:'https://tiktok.com/@example',
  instagram_profile_url:'https://instagram.com/example',facebook_profile_url:'https://facebook.com/example'};
const markup=vm.runInNewContext(socialRenderer+'\nsocialLinksMarkup(settings)',{URL,settings});
const icons=[...markup.matchAll(/<img src="([^"]+)"/g)].map(match=>match[1]);
assert.equal(icons.length,4);
for(const icon of icons){
  const url=new URL(icon,'https://gotcracked.co/services/phones');
  assert.match(url.pathname,/^\/assets\/social\//,'nested service pages resolve the original platform icon');
  assert.ok(existsSync(new URL('..'+url.pathname,import.meta.url)),'platform icon file exists');
}
console.log('Customer experience page, social icon, and privacy checks passed.');
