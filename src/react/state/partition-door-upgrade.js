import { isInteriorDoor } from '../calculations/opening-types.js';
import { houseContourPoints, partitionDepth, partitionRuns } from '../planner/geometry.js';

// Only these ten original openings were approved for relocation. Match the
// original door AND host run, never a project title or a nearest neighbour.
// [centre X, centre Y, width, start, end] in mm along the host axis.
const corrections = new Map([
  ['courtyard-f1-a23', [11430,6700,920,8374,11826]],
  ['home-104-f1-a17', [11235,2378,800,3385,11617]],
  ['home-98-f1-a11', [3297,5935,850,174,6326]],
  ['home-105-f1-a14', [10625,1550,850,10201,11876]],
  ['family-f1-a14', [10400,3850,900,174,10826]],
  ['home-104-f1-a18', [9565,588,800,174,2328]],
  ['kedr-f1-a10', [7210,3080,940,174,3560]],
  ['door-lotos-bedroom-south', [3230,4635,760,4210,8576]],
  ['door-lotos-bath', [8880,6050,760,4210,6470]],
  ['oniks-f1-a10', [3300,1860,580,174,2170]],
]);
const mm = v => Math.round(Number(v)*1000);

// Applied only to normalized copies. A manual opt-out saved since v515 remains
// independent of whether a door is supplied or the finishing service is on.
export function upgradePartitionDoors(plan,version,firstFloor=true) {
  if(!Number.isFinite(Number(version))||Number(version)<241)repairApprovedJunctions(plan,firstFloor,Number(version)===240);
  if(Number(version)>=240)return;
  for (const o of plan.openings) {
    if(o.outer===true || !isInteriorDoor(o) || o.subtractFromSip!==false)continue;
    o.subtractFromSip=true;
    const original=firstFloor && corrections.get(o.id);
    if(!original || o.include===false || mm(o.height)!==2050 || mm(plan.wallThickness)!==174)continue;
    const [x,y,width,start,end]=original;
    if(mm(o.x)!==x || mm(o.y)!==y || mm(o.width)!==width)continue;
    const axis=o.orientation==='v'?'y':'x',cross=axis==='x'?'y':'x';
    const sameRun=partitionRuns(plan).some(([a,b])=>
      mm(a[axis])===start && mm(b[axis])===end &&
      mm(a[cross])===mm(o[cross]) && mm(b[cross])===mm(o[cross]));
    if(!sameRun)continue;
    const center=mm(o[axis]), margin=width/2+50;
    const target=Math.min(end-margin,Math.max(start+margin,center));
    if(plan.openings.some(other=>other!==o && other.include!==false && other.wallRef===o.wallRef &&
      Math.abs(mm(other[axis])-target)<margin+mm(other.width)/2))continue;
    o[axis]=Number((Number(o[axis])+(target-center)/1000).toFixed(6));
  }
}

// Apply the reviewed v516 edits only to the original door, host and junctions.
// User edits made after importing the drawing must survive later saves.
function repairApprovedJunctions(plan,firstFloor,preserveOptOut){
  if(mm(plan.wallThickness)!==174)return;
  const active=o=>o.include!==false&&(!preserveOptOut||o.subtractFromSip!==false);
  const oldDoor=(id,x,y,width,height=2050)=>plan.openings.find(o=>active(o)&&o.id===id&&
    o.type==='door'&&o.orientation==='v'&&mm(o.x)===x&&mm(o.y)===y&&mm(o.width)===width&&mm(o.height)===height);
  if(firstFloor){
    const entry=oldDoor('home-105-f1-a12',8350,7900,940,2100);
    if(entry?.outer&&entry.subtractFromSip!==false){
      const points=houseContourPoints(plan);
      if(points.some((a,i)=>{
        const b=points[(i+1)%points.length];
        return mm(a.x)===8350&&mm(b.x)===8350&&mm(a.y)===7200&&mm(b.y)===8550;
      })&&!plan.openings.some(o=>o!==entry&&active(o)&&o.outer&&mm(o.x)===8350&&Math.abs(mm(o.y)-7906)<470+mm(o.width)/2))
        entry.y=7.906;
    }
  }
  if(mm(plan.partitionThickness)!==100||plan.partitionJunctions!=='butt')return;
  const gap=(plan.wallGaps||[]).find(g=>active(g)&&g.id==='home-93-f2-a13'&&g.outer===false&&g.orientation==='h'&&
    g.wallRef==='wall:home-93-f2-w3'&&mm(g.y)===5000&&mm(g.x)===6500&&mm(g.width)===2200&&mm(g.x1)===5400&&mm(g.x2)===7600);
  const kalina=oldDoor('home-104-f1-a13',3335,5278,920);
  const kedr=oldDoor('kedr-f1-a13',7010,4400,760);
  if((firstFloor&&!kalina&&!kedr)||(!firstFloor&&!gap))return;
  const runs=partitionRuns(plan);
  const run=(x1,y1,x2,y2)=>runs.some(([a,b])=>mm(a.x)===x1&&mm(a.y)===y1&&mm(b.x)===x2&&mm(b.y)===y2&&mm(partitionDepth(plan,a,b))===100);
  if(firstFloor){
    const move=(door,amount)=>{
      if(!door||door.outer||!isInteriorDoor(door))return;
      const target=mm(door.y)-amount;
      if([...plan.openings,...(plan.wallGaps||[])].some(o=>o!==door&&active(o)&&o.orientation==='v'&&
        mm(o.x)===mm(door.x)&&Math.abs(mm(o.y)-target)<(mm(door.width)+mm(o.width))/2+50))return;
      door.y=Number((door.y-amount/1000).toFixed(6));
    };
    if(kalina?.wallRef==='wall:home-104-f1-w1'&&run(3335,174,3335,8612)&&run(174,4208,3285,4208)&&run(3385,5228,6885,5228))move(kalina,560);
    if(kedr?.wallRef==='wall:kedr-f1-w7'&&run(7010,3660,7010,6826)&&run(4720,4770,6960,4770))move(kedr,110);
  }else if(run(174,5000,9826,5000)&&run(6550,5050,6550,8300)&&run(7600,5050,7600,9826)){
    const id=gap.id+'-right';
    if(plan.wallGaps.some(g=>g.id===id))return;
    plan.wallGaps.splice(plan.wallGaps.indexOf(gap),1,
      {...gap,x:5.95,x2:6.5,width:1.1},
      {...gap,id,x:7.075,x1:6.6,x2:7.55,width:.95});
  }
}
