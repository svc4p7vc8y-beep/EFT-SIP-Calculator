import test from 'node:test';
import assert from 'node:assert/strict';
import {projectSession,ownsProjectSession} from '../src/react/cloud/project-session.js';
import {albumTitle,normalizeAlbumTitle} from '../src/react/state/album-title.js';
import {migrateProject,createDefaultProject} from '../src/react/state/project-model.js';
test('opening a current revision cannot promote the base of another stale project tab',()=>{
 const sessions=new Map(),old=projectSession(sessions,'house',12,'Дом','old');
 const latest=projectSession(sessions,'house',16,'Дом','latest');
 assert.equal(projectSession(sessions,'house',12,'Дом','old'),old);
 assert.equal(old.revision,12);latest.revision=17;
 assert.equal(projectSession(sessions,'house',17,'Дом','latest'),latest);
 assert.equal(ownsProjectSession(latest,{id:'old',serverId:'house'}),false);
 assert.equal(ownsProjectSession(latest,{id:'latest',serverId:'house'}),true);
 assert.equal(projectSession(sessions,'house',12,'Дом','new-old').revision,12);
});
test('title overrides survive JSON reopen independently of project geometry and allow empty fields',()=>{
 const p=createDefaultProject(),geometry=JSON.stringify(p.plan);
 p.documentation.titlePage={objectName:'Ипотечный',projectNumber:'15571-КД',customer:'',date:'2026-12-10',note:'Примечание',include3D:false};
 const reopened=migrateProject(JSON.parse(JSON.stringify(p))),title=albumTitle(reopened);
 assert.equal(title.objectName,'Ипотечный');assert.equal(title.projectNumber,'15571-КД');
 assert.equal(title.customer,'');assert.equal(title.include3D,false);
 assert.equal(JSON.stringify(p.plan),geometry);
 assert.deepEqual(normalizeAlbumTitle(null),{include3D:true});
});
