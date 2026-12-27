import { isInteriorDoor } from '../calculations/opening-types.js';
import { partitionRuns } from '../planner/geometry.js';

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
