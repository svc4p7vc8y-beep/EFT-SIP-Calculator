import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {houses} from '../src/site/data.js';
import {advice} from '../src/site/guide/projects.js';
import {articles} from '../src/site/guide/articles.js';

const read = file=>readFileSync(new URL('../src/site/guide/'+file,import.meta.url),'utf8');

test('each public house has its own advice and a valid alternative',()=>{
  const ids=new Set(houses.map(h=>h.id));
  assert.deepEqual(new Set(Object.keys(advice)),ids);
  for(const [id,[heading,first,second,other,why]] of Object.entries(advice)){
    assert.ok(ids.has(other) && id!==other,id);
    assert.ok(heading && first && second && why);
  }
  for(const i of [0,1,2])assert.equal(new Set(Object.values(advice).map(row=>row[i])).size,ids.size);
});

test('article sections, illustrations and linked models exist',()=>{
  for(const a of articles){
    assert.ok(existsSync('public/site-assets/'+a.image));
    assert.equal(new Set(a.sections.map(s=>s[0])).size,a.sections.length);
    for(const id of a.related) assert.ok(advice[id],id);
  }
});

test('legacy links preserve model fragments, point to real topics and leave services alone',()=>{
  const models=JSON.parse(read('archive.json'));
  assert.equal(new Set(models.map(h=>h.slug)).size,50);
  const routes=read('legacy-redirects.conf').split(/\r?\n/).filter(s=>s.startsWith('RewriteRule ')).map(line=>{
    const [,pattern,url,flags]=line.split(' ');
    assert.match(flags,/^\[R=301,L(,NE)?\]$/);
    assert.match(url,/^https:\/\/eftsip\.ru\/[a-z-]+\.html(#[a-z0-9$]+)?$/);
    const target=new URL(url);
    if(target.hash){
      assert.ok(flags.includes('NE'));
      if(target.hash!=='#$1')assert.ok(articles.some(a=>target.pathname==='/'+a.file+'.html'&&a.sections.some(s=>'#'+s[0]===target.hash)));
    }
    return [new RegExp(pattern),url];
  });
  for(const {slug,plans,folder} of models){
    const from='proekty/'+slug;
    const matches=routes.filter(([re])=>re.test(from));
    assert.equal(matches.length,1,slug);
    assert.equal(from.replace(...matches[0]),'https://eftsip.ru/archive.html#'+slug);
    assert.match(folder,/^\d\d$/);
    assert.ok(plans.length && plans.every(p=>p==='6'||p==='7'));
  }
  for(const url of ['','api/api.php','index.php','projects/lotos.html','sitemap.xml','my-house.html','assets/app.js','robots.txt']){
    assert.ok(!routes.some(([r])=>r.test(url)));
  }
});
import { selections } from '../src/site/guide/selections.js';
import { publicProjects } from '../src/site/project-feed.js';

test('house selection guides link to distinct pages and current catalogue prices', () => {
  const paths = new Set([...articles, ...selections].map(a => a.file));
  assert.equal(paths.size, articles.length + selections.length);
  const projects = new Map(publicProjects().map(p => [p.id, p]));
  for (const a of selections) {
    assert.match(a.file, /^[a-z0-9-]+$/);
    assert.ok(paths.has(a.next) && a.file !== a.next);
    assert.ok(existsSync('public/site-assets/' + a.image));
    assert.equal(new Set(a.sections.map(([id]) => id)).size, a.sections.length);
    assert.ok(a.related.length >= 2 && new Set(a.related).size === a.related.length);
    for (const id of a.related) {
      const offer = projects.get(id);
      assert.ok(advice[id] && offer?.kitPrice > 0 && offer.assembledPrice >= offer.kitPrice, id);
    }
  }
});
