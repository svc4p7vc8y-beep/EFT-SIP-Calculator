import test from 'node:test';
import {setHouseGeometry} from '../src/shared/site-layout.js';
import {createDefaultProject} from '../src/react/state/project-model.js';
import {calculateProject} from '../src/react/calculations/estimate-engine.js';
import {calculateProductionCutting} from '../src/react/calculations/production-cutting.js';
import assert from 'node:assert/strict';
import { calculateHouseEstimate } from '../src/site/house-estimate.js';
import { estimateFootprint, initialHouseSize } from '../src/site/house-estimate-geometry.js';
import { validatePlanElements } from '../src/site/house-plan-elements.js';
import { generateHouseLayout, resolveHouseLayout } from '../src/site/house-layout.js';

test('the extension is part of the house contour rather than the bounding rectangle', () => {
  assert.equal(estimateFootprint(initialHouseSize, false).area, 80);
  const extended = estimateFootprint(initialHouseSize, true);
  assert.equal(extended.area, 86);
  assert.equal(extended.perimeter, 40);
  assert.equal(extended.points.length, 6);
  assert.equal(estimateFootprint({ ...initialHouseSize, length:'4', extensionLength:'4' }, true), null);
});

test('both public contours get independent prices for foundation, box and roof', () => {
  const rectangle = calculateHouseEstimate(initialHouseSize, false);
  const extended = calculateHouseEstimate(initialHouseSize, true);
  for (const estimate of [rectangle, extended]) {
    assert.equal(estimate.complete, true);
    assert.deepEqual(estimate.sections.map(({ key }) => key), ['foundation','sip','roof']);
    assert.ok(estimate.sections.every(({ kit, assembled }) => kit > 0 && assembled > kit));
    assert.equal(estimate.kit, estimate.sections.reduce((sum, { kit }) => sum + kit, 0));
    assert.equal(estimate.assembled, estimate.sections.reduce((sum, { assembled }) => sum + assembled, 0));
  }
  assert.ok(extended.piles > rectangle.piles);
  assert.ok(extended.roofArea > rectangle.roofArea);
  assert.ok(extended.assembled > rectangle.assembled);
});

test('extension position changes the outline used by the foundation and roof', () => {
  const positions = [['left',0,3000], ['center',3500,6500], ['right',7000,10000]];
  const estimates = positions.map(([extensionPosition, start, end]) => {
    const values = { ...initialHouseSize, extensionPosition };
    const footprint = estimateFootprint(values, true);
    assert.equal(footprint.area, 86);
    assert.equal(footprint.perimeter, 40);
    assert.deepEqual(footprint.points.filter(([, y]) => y === 10000), [[end,10000], [start,10000]]);
    const estimate = calculateHouseEstimate(values, true);
    assert.equal(estimate.complete, true);
    return estimate;
  });
  const [left, center, right] = estimates;
  // The fabrication grid runs in a fixed direction, so a mirrored footprint
  // has equal base cost but different lengths between rafter supports.
  const lathCost = extensionPosition => {
    const p = createDefaultProject();
    setHouseGeometry(p, {...initialHouseSize,extensionPosition}, true, []);
    const c = calculateProject(p);
    const stock = calculateProductionCutting(p,c).timberStock.bars.filter(b=>b.profile==='25×100');
    assert.equal(stock.length,extensionPosition==='left'?92:88);
    return stock.length * .015 * 26400;
  };
  assert.equal(left.kit-lathCost('left'),right.kit-lathCost('right')+6*460 /* one additional 195×45 board on the left */);
  assert.notEqual(center.piles, right.piles);
  assert.notEqual(center.roofArea, right.roofArea);
});

test('editable openings and frame partitions enter the public estimate without bringing in interior finishes', () => {
  const partition = {id:'p',type:'partition',start:[4000,0],end:[4000,8000]};
  const window = {id:'w',type:'window',wallId:'outer-0',offset:1000,width:1200,height:1200,sill:850};
  const entrance = {id:'e',type:'entrance',wallId:'outer-2',offset:1000,width:950,height:2050};
  const door = {id:'d',type:'interior',wallId:'p',offset:1000,width:850,height:2050};
  const items = [partition,window,entrance,door];
  const full = calculateHouseEstimate(initialHouseSize,false,items);
  assert.ok(full.complete);
  assert.deepEqual(full.sections.map(({key})=>key),['foundation','sip','roof','openings']);
  assert.ok(full.sections.at(-1).kit > 0);
  const wider = calculateHouseEstimate(initialHouseSize,false,[partition,{...window,width:1600},entrance,door]);
  assert.ok(wider.sections.at(-1).kit > full.sections.at(-1).kit);
  assert.notEqual(calculateHouseEstimate(initialHouseSize,false,[window,entrance]).sections[1].kit,full.sections[1].kit);
  const footprint = estimateFootprint(initialHouseSize,false);
  assert.match(validatePlanElements([window,{...window,id:'duplicate'}],footprint),/пересекаются/);
  assert.match(validatePlanElements([door],footprint),/стену/);
  assert.match(validatePlanElements([{...partition,end:[4000,8500]}],footprint),/внутри/);
});

test('automatic room presets cover the footprint and moving a wall recalculates areas and costs', () => {
  for (const extensionPosition of [null,'left','center','right']) {
    const extended = extensionPosition !== null;
    const size = { ...initialHouseSize, extensionPosition };
    const footprint = estimateFootprint(size,extended);
    for (const preset of ['one','two','three']) {
      const plan = generateHouseLayout(footprint,preset);
      assert.equal(validatePlanElements(plan.elements,footprint),'');
      assert.ok(Math.abs(plan.rooms.reduce((sum, room)=>sum+room.area,0)-footprint.area)<1e-8);
      assert.ok(plan.elements.some(({type})=>type==='entrance'));
      assert.equal(calculateHouseEstimate(size,extended,plan.elements).complete,true);
    }
  }
  const footprint = estimateFootprint(initialHouseSize,false);
  const initial = generateHouseLayout(footprint,'two');
  const moved = generateHouseLayout(footprint,'two',{hallTop:.33});
  assert.notEqual(initial.rooms.find(({id})=>id==='top-0').area,moved.rooms.find(({id})=>id==='top-0').area);
  assert.notEqual(
    calculateHouseEstimate(initialHouseSize,false,initial.elements).assembled,
    calculateHouseEstimate(initialHouseSize,false,moved.elements).assembled,
  );
  const swapped = generateHouseLayout(footprint,'two',{}, {'top-0':'Санузел','top-1':'Кухня-гостиная'});
  assert.equal(swapped.rooms.find(({id})=>id==='top-0').label,'Санузел');
  assert.ok(swapped.elements.some(({id})=>id==='window-top-1'));
  assert.ok(!swapped.elements.some(({id})=>id==='window-top-0'));
});

test('auto layouts rebuild the room arrangement as the footprint changes', () => {
  const small = estimateFootprint({...initialHouseSize,length:'6',width:'8'},false);
  const medium = estimateFootprint(initialHouseSize,false);
  const large = estimateFootprint({...initialHouseSize,length:'12',width:'9'},false);
  assert.deepEqual(resolveHouseLayout(small,'auto','auto'),{preset:'one',arrangement:'compact'});
  assert.deepEqual(resolveHouseLayout(medium,'auto','auto'),{preset:'two',arrangement:'gallery'});
  assert.deepEqual(resolveHouseLayout(large,'auto','auto'),{preset:'three',arrangement:'gallery'});
  const defaultLarge = generateHouseLayout(large,'auto');
  const selected = generateHouseLayout(large,'auto',{}, {},{arrangement:'compact',utility:false});
  assert.equal(validatePlanElements(selected.elements,large),'');
  assert.ok(defaultLarge.rooms.some(room=>room.label==='Техкомната'));
  assert.ok(!selected.rooms.some(room=>room.label==='Техкомната'));
  assert.equal(selected.rooms.find(room=>room.id==='living').y2,large.width);
  assert.notEqual(selected.handles.find(handle=>handle.id==='hallTop').start[0],0);
  const front = generateHouseLayout(large,'auto',{}, {},{arrangement:'front'});
  assert.equal(front.rooms.find(room=>room.label==='Кухня-гостиная').y2,large.width);
  assert.equal(validatePlanElements(front.elements,large),'');
  assert.equal(calculateHouseEstimate({...initialHouseSize,length:'12',width:'9'},false,front.elements).complete,true);
});
