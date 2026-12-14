import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultProject, migrateProject } from '../src/react/state/project-model.js';
import { calculateProject } from '../src/react/calculations/estimate-engine.js';
import { calculateProductionCutting, tileProductionSurface } from '../src/react/calculations/production-cutting.js';
import { productionScene } from '../src/react/calculations/production-scene.js';

const deck = (layout = {}) => ({
  id:'Э1-ПТ', name:'Потолок', horizontal:true, layoutWidth:1250, layout,
  geometry:[[[[0,0],[8800,0],[8800,9200],[4800,9200],[4800,8900],[0,8900],[0,0]]]],
});
const cut = s => tileProductionSurface(s,1250,2500,1250,true);

test('stepped second-light ceiling moves only the staggered grid and respects the selected minimum', () => {
  for (const minimum of [150,250,300,400]) {
    const s = {...deck({ direction:'x' }), minPanelWidthMm:minimum};
    const original = JSON.stringify(s);
    const parts = cut(s);
    assert.equal(JSON.stringify(s),original);
    assert.equal(parts.length,36);
    assert.equal(parts.reduce((n,p) => n+p.area, 0),79520000);
    assert.ok(parts.every(p=>p.width<=1250 && p.height<=2500 && Math.min(p.width,p.height)>=minimum));
    assert.equal(parts.find(p=>p.x===1100 && p.y+p.height===8900).height,minimum);
    const ends = [0,1100].map(x => parts.find(p=>p.x===x && p.y===0).height);
    assert.equal(ends[0]-ends[1],1250);
  }
  for(const layout of [{originY:0},{originX:0},{step:1250}])
    assert.throws(()=>cut(deck(layout)), {code:'MIN_PANEL_WIDTH'});
  const tiny = {...deck(), geometry:[[[[0,0],[80,0],[80,1000],[0,1000],[0,0]]]]};
  assert.throws(()=>cut(tiny), {code:'MIN_PANEL_WIDTH'});
});

test('second light keeps a cold roof but switching to full SIP clears the old main rafter structure and insulation', () => {
  const p = createDefaultProject();
  p.services.terrace = false;
  p.plan.rooms[0].ceilingMode = 'open-rafter';
  const cold = calculateProject(p);
  assert.ok(cold.roof.insulatedRafterArea>0);
  assert.ok(calculateProductionCutting(p,cold).assembly.rafters.length>0);
  p.settings.roof.type = 'sip';
  p.settings.productionCutting.roofDirection = 'x';
  const warm = calculateProject(p);
  const first = calculateProductionCutting(p,warm);
  assert.equal(warm.roof.insulatedRafterArea,0);
  assert.equal(warm.roof.mainColdSlopeArea,0);
  assert.equal(warm.metrics.ceilingArea,cold.metrics.ceilingArea);
  assert.equal(first.assembly.rafters.length,0);
  assert.ok(!warm.lines.some(l => l.id==='roof:rafters-work' || l.id.startsWith('roof:open-rafter-')));
  assert.ok(!productionScene(first,p).beams.some(b => b.layer==='rafters'));
  const slope = first.surfaces.find(s=>s.sipRoof);
  const part = first.parts.find(l=>l.surfaceId===slope.id);
  assert.ok(part.height>part.width);
  p.settings.productionCutting.roofDirection='y';
  const saved = migrateProject(JSON.parse(JSON.stringify(p)));
  const rotated = calculateProductionCutting(saved,calculateProject(saved));
  const other = rotated.parts.find(l=>l.surfaceId===slope.id);
  assert.ok(other.width>other.height);
  const area = report=>report.parts.filter(l=>l.surfaceId===slope.id).reduce((n,l)=>n+l.area,0);
  assert.ok(Math.abs(area(first)-area(rotated))<.1);
  saved.settings.productionCutting.layouts[slope.layoutKey]={direction:'x'};
  const manual = calculateProductionCutting(saved,calculateProject(saved));
  assert.equal(manual.surfaces.find(s=>s.id===slope.id).layout.direction,'x');
});
