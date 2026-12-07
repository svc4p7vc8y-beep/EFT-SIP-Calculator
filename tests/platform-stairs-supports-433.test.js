import test from 'node:test';
import assert from 'node:assert/strict';
import {platformStairPlacement,movePlatformStairs} from '../src/calculations/platform-stairs.js';
import {platformDeckFrame} from '../src/react/calculations/platform-deck-frame.js';
import {platformAssembly} from '../src/react/calculations/platform-assembly.js';
import {platformRoofSupportLayout} from '../src/react/calculations/platform-roof-support-layout.js';
import {roofFacet,roofHeight} from '../src/react/calculations/roof-project.js';
import {createDefaultProject} from '../src/react/state/project-model.js';

for(const side of ['top','bottom','left','right'])test(`stairs ${side}: saved offset, edge/post snapping and limits`,()=>{
 const p={id:'p',x:1,y:8,w:6,h:4,steps:3,stairWidth:1.5,stairSide:side,stairOffset:.5};
 const s=platformStairPlacement(p),axis=s.vertical?'y':'x';
 assert.equal(s.offset,.5);
 assert.equal(movePlatformStairs(p,{x:100,y:100},[],0).offset,s.limit);
 const target={x:s.x,y:s.y,[axis]:s[axis]+.33},support={...target,[axis]:target[axis]+.02};
 assert.equal(movePlatformStairs(p,target,[support],.05).snapped,true);
 const f=platformDeckFrame(p);assert.equal(f.stringers.length,3);
 assert.equal(f.stringers[1].a[s.vertical?1:0],s[axis]*1000);
 const project=createDefaultProject();project.plan.platforms=[p];
 const assembly=platformAssembly(project,{roof:{}},null)[0];
 const ring=assembly.steps[0].ring,coordinates=ring.map(q=>q[s.vertical?1:0]);
 assert.equal((Math.min(...coordinates)+Math.max(...coordinates))/2,s[axis]*1000);
});
test('width threshold counts actual third stringer, preserving old centred plans',()=>{
 const p={id:'p',x:0,y:0,w:5,h:3,steps:3};
 assert.equal(platformStairPlacement(p).offset,0);
 assert.equal(platformDeckFrame({...p,stairWidth:1.2}).stringers.length,2);
 const two=platformDeckFrame({...p,stairWidth:1.201}),three=platformDeckFrame({...p,stairWidth:1.8});
 assert.equal(two.stringers.length,3);assert.equal(three.stringerLengthMm,three.stringers[0].length*3);
 assert.equal(platformDeckFrame({...p,steps:0,stairWidth:1.8}).stringers.length,0);
});
test('gable posts pass through eave tie to underside of rafters; manual heights survive',()=>{
 const project=createDefaultProject();project.plan.house={w:6,h:8};project.settings.roof.shape='gable';
 const platform={id:'p',x:0,y:8,w:6,h:2,roof:{mode:'cold',shape:'continuation'}};
 const faces=[roofFacet('a','a',[[0,8000,3000],[3000,8000,4500],[3000,10000,4500],[0,10000,3000]],{group:'terrace:p'}),roofFacet('b','b',[[3000,8000,4500],[6000,8000,3000],[6000,10000,3000],[3000,10000,4500]],{group:'terrace:p'})];
 const layout=platformRoofSupportLayout(project,platform,{side:'bottom',postSection:'150x100'},{faces},2);
 const posts=layout.posts.filter(p=>p.runId==='bottom'&&p.a[0]>0&&p.a[0]<6000);
 assert.equal(posts.length,2);
 const depth=Number(project.settings.roof.rafterSection.split(/[x×х]/)[1]);
 for(const post of posts){const face=faces[post.a[0]<3000?0:1];assert.ok(Math.abs(post.b[2]-(roofHeight(face,...post.a)-depth/(2*face.normal[2])))<.01);}
 const id=posts[0].id;
 const manual=platformRoofSupportLayout(project,{...platform,roofSupportOverrides:{[id]:{topZMm:3500}}},{side:'bottom',postSection:'150x100'},{faces},2);
 assert.equal(manual.posts.find(p=>p.id===id).b[2],3500);
});
