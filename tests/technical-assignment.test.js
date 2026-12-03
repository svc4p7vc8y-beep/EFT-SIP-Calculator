import test from 'node:test';
import assert from 'node:assert/strict';
import {createDefaultProject,migrateProject} from '../src/react/state/project-model.js';
import {createTechnicalAssignment,applyAssignmentType,refreshAssignmentSources,normalizeTechnicalAssignment,assignmentIssues,assignmentSources} from '../src/react/state/technical-assignment.js';
import {createPlanTransfer,projectFromPlanFile,applyPlanTransfer} from '../src/react/storage/plan-transfer.js';
import {BUILDING_TYPES} from '../src/react/data/building-types.js';

test('assignment deck scope follows actual enabled terraces and repairs old derived rows while retaining manual terms',()=>{
 const p=createDefaultProject();p.services.terrace=true;p.settings.terrace.deckBoard='28x145';
 p.plan.platforms=[{id:'a',name:'Веранда',kind:'terrace',w:10.15,h:2.08,deckEnabled:false}];
 let source=assignmentSources(p);assert.equal(source.deck.scope,'excluded');assert.match(source.deck.value,/отключён/);assert.match(source.terraces.value,/Настил: нет/);
 const doc=createTechnicalAssignment(p),row=doc.sections.find(s=>s.id==='terrace').rows.find(r=>r.id==='deck');
 Object.assign(row,{value:'28 × 145 мм',scope:'included',sourceValue:'28 × 145 мм',sourceScope:'included'});
 const fixed=normalizeTechnicalAssignment(doc,p).sections.find(s=>s.id==='terrace').rows.find(r=>r.id==='deck');
 assert.equal(fixed.scope,'excluded');assert.match(fixed.value,/отключён/);
 row.manual=true;row.scopeManual=true;assert.equal(normalizeTechnicalAssignment(doc,p).sections.find(s=>s.id==='terrace').rows.find(r=>r.id==='deck').scope,'included');
 p.plan.platforms.push({id:'b',name:'Крыльцо у входа',kind:'porch',w:2,h:1,deckEnabled:true});
 source=assignmentSources(p);assert.equal(source.deck.scope,'included');assert.match(source.deck.value,/28 × 145 мм/);assert.match(source.deck.value,/Крыльцо у входа/);assert.doesNotMatch(source.deck.value,/Веранда/);
 p.settings.terrace.deckBoard='none';assert.equal(assignmentSources(p).deck.scope,'excluded');
 p.settings.terrace.deckBoard='28x145';p.services.terrace=false;assert.equal(assignmentSources(p).deck.scope,'excluded');
});

test('utility building template and selected document pictures survive project roundtrip safely',()=>{
 const p=createDefaultProject();p.meta.buildingType='Хозяйственная постройка';p.meta.projectName='Бытовка с верандой';
 assert.ok(BUILDING_TYPES.includes(p.meta.buildingType));
 const doc=createTechnicalAssignment(p);assert.equal(doc.type,'utility');
 assert.ok(doc.sections.some(s=>s.id==='type-utility'&&s.enabled));
 doc.header.title='Согласованная редакция';
 doc.images=[{id:'plan',data:'data:image/png;base64,YQ==',caption:'План',enabled:false},{id:'3d',data:'data:image/png;base64,Yg==',caption:'Вид',enabled:true}];
 p.technicalAssignment=doc;
 const restored=migrateProject(JSON.parse(JSON.stringify(p)));
 assert.deepEqual(restored.technicalAssignment,doc);
 assert.deepEqual(refreshAssignmentSources(doc,p).images,doc.images);
 assert.deepEqual(normalizeTechnicalAssignment({...doc,images:[{id:'bad',data:'javascript:alert(1)'}]},p).images,[]);
 assert.equal(normalizeTechnicalAssignment({...doc,images:undefined},p).images.length,0);
 assert.equal(applyAssignmentType(doc,'residential').header.title,doc.header.title);
});

test('technical assignment is an isolated editable snapshot and building templates preserve manual content',()=>{
 const p=createDefaultProject();p.meta.projectName='Бытовка с верандой';p.meta.buildingType='Жилой дом';
 const before=structuredClone(p),doc=createTechnicalAssignment(p);
 assert.equal(doc.type,'cabin');assert.deepEqual(p,before);
 const row=doc.sections.find(s=>s.id==='structure').rows.find(r=>r.id==='walls');row.value='Стены по отдельной спецификации';row.manual=true;row.scope='excluded';row.scopeManual=true;
 const next=applyAssignmentType(doc,'residential');assert.equal(next.sections.find(s=>s.id==='type-residential').enabled,true);assert.equal(next.sections.find(s=>s.id==='type-cabin').enabled,false);
 assert.equal(next.sections.find(s=>s.id==='structure').rows.find(r=>r.id==='walls').value,row.value);
 assert.equal(doc.type,'cabin');
 p.settings.sip.wallThickness='224';p.plan.wallHeight=3.1;
 assert.ok(assignmentIssues(doc,p).some(s=>s.includes('Наружные стены')));
 const updated=refreshAssignmentSources(doc,p);
 assert.equal(updated.sections.find(s=>s.id==='structure').rows.find(r=>r.id==='walls').value,row.value);
 assert.equal(updated.sections.find(s=>s.id==='structure').rows.find(r=>r.id==='walls').scope,'excluded');
 assert.match(updated.sections.find(s=>s.id==='geometry').rows.find(r=>r.id==='height').value,/3100/);
 assert.equal(doc.sections.find(s=>s.id==='geometry').rows.find(r=>r.id==='height').value,'2500 мм');
});
test('custom document rows, hidden sections and document options survive migration, file roundtrip and plan transfer',()=>{
 const p=createDefaultProject();p.technicalAssignment=createTechnicalAssignment(p,'residential');
 p.technicalAssignment.showPlan=false;p.technicalAssignment.header.contract='Д-22';
 p.technicalAssignment.sections[0].enabled=false;
 p.technicalAssignment.sections.push({id:'custom',title:'Требования клиента',enabled:true,rows:[{id:'one',label:'Материал',value:'Вариант заказчика',notes:'Образец №5',enabled:true,scope:'agree'}]});
 const before=structuredClone(p);
 const restored=migrateProject(JSON.parse(JSON.stringify(p)));
 assert.deepEqual(restored.technicalAssignment,p.technicalAssignment);
 const transfer=projectFromPlanFile(createDefaultProject(),JSON.parse(JSON.stringify(createPlanTransfer(restored))));
 assert.deepEqual(transfer.technicalAssignment,p.technicalAssignment);
 assert.deepEqual(p,before);
 const old=createDefaultProject();delete old.technicalAssignment;assert.equal(migrateProject(old).technicalAssignment,null);
});
test('assignment includes upper-floor openings and warns about terrace geometry mismatch without changing it',()=>{
 const p=createDefaultProject();p.upperFloors=[{openings:[{type:'window',width:1,height:1.5}],rooms:[]}];p.plan.platforms=[{include:true,y:3.75,y2:5.7,h:2,w:10}];
 const doc=createTechnicalAssignment(p);assert.match(doc.sections.find(s=>s.id==='openings').rows[0].value,/Этаж 2, окно: 1000 мм × 1500 мм/);
 assert.ok(assignmentIssues(doc,p).some(s=>s.includes('Глубина террасы')));
 const malformed=normalizeTechnicalAssignment({type:'invalid',note:{bad:true},header:{customer:7},sections:[null,{id:'a',rows:[null,{id:'a',scope:'bad',value:{}}]}]},p);
 assert.equal(malformed.type,'custom');assert.equal(malformed.note,'');assert.equal(malformed.sections[0].rows[0].value,'');assert.equal(malformed.sections[0].rows[0].scope,'agree');
});

test('importing an older plan does not erase an existing manually edited assignment',()=>{const p=createDefaultProject();p.technicalAssignment=createTechnicalAssignment(p);p.technicalAssignment.header.contract='К-22';const old=createPlanTransfer(createDefaultProject());delete old.technicalAssignment;assert.equal(applyPlanTransfer(p,old).technicalAssignment.header.contract,'К-22');});

test('chosen facade sheets survive project and plan files; old assignments default to no facade sheets',()=>{const p=createDefaultProject();p.technicalAssignment=createTechnicalAssignment(p);p.technicalAssignment.facadeSides=['right','front','front','unknown'];const doc=migrateProject(p).technicalAssignment;assert.deepEqual(doc.facadeSides,['front','right']);const transfer=projectFromPlanFile(createDefaultProject(),createPlanTransfer({...p,technicalAssignment:doc}));assert.deepEqual(transfer.technicalAssignment.facadeSides,doc.facadeSides);delete p.technicalAssignment.facadeSides;assert.deepEqual(normalizeTechnicalAssignment(p.technicalAssignment,p).facadeSides,[]);});
