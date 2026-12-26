import { interiorDoorOpenings } from './opening-types.js';
import { openingWallCandidates } from './wall-geometry-adapter.js';
import { faceDepth } from './partition-layers.js';

const rect=(x,y,w,h)=>[[[x,y],[x+w,y],[x+w,y+h],[x,y+h]]];

// Some plans specify a supplied door but explicitly keep the wall uncut.
// Project the product onto the two finished faces without cutting any studs.
function displayHost(opening,floor,edges,report,plan) {
  if(opening.subtractFromSip!==false || opening.outer===true)return;
  const [near,next]=openingWallCandidates(opening,edges.filter(e=>e.s.floor===floor));
  if(!near || near.distance>.03 || next && next.distance-near.distance<.001)return;
  const {s,wall}=near.edge;
  const width=Math.round(opening.width*1000),height=Math.round(opening.height*1000);
  const x=Math.round(near.u*1000)-width/2;
  const sill=Number(report.settings.openingSills?.[floor+':'+opening.id]??Math.round((opening.sillHeight||0)*1000));
  // Partition surfaces end at the inside face. Legacy plans sometimes locate
  // part of the jamb inside an exterior wall. Leave the actual centre fixed.
  const outer=Math.round((Number(plan.wallThickness)||.174)*1000);
  const overlap=Math.max(0,-x,x+width-s.width);
  if(near.u<=0 || near.u*1000>=s.width || x< -(s.startExterior?outer:1) ||
    x+width>s.width+(s.endExterior?outer:1) || sill<0 || sill+height>s.height+1)return;
  const layers=report.visualEstimate?.internal?.layers?.panels?.find(p=>p.id===s.id);
  const halfDepth=Math.max(s.thickness/2+16,...(layers?.faces||[]).map(face=>layers.depth/2+faceDepth(face)));
  return {s,wall,o:{x,sill,width,height},halfDepth,overlap};
}

// Display only: no stock, cutting surfaces or estimate rows are created here.
export function interiorDoorPanels(report,project,placements,rows) {
  if (!project.services.internalFinish || project.services.doors===false) return [];
  const kits=rows.find(row=>row.id==='internal:doors');
  if (!kits) return [];
  const thresholds=rows.find(row=>row.id==='internal:doors-threshold');
  const hosts=new Map(),edges=[];
  const point=([x,y])=>({x:x/1000,y:y/1000});
  for(const s of report.surfaces) {
    const wall=placements.get(s.id);
    if(wall?.layer!=='partitions'||s.exterior)continue;
    if(s.planStart && s.planEnd)edges.push({s,wall,a:point(s.planStart),b:point(s.planEnd)});
    for(const o of s.openings||[])if(!o.gap&&o.type==='door'){
      hosts.set(s.floor+':'+o.id,{s,wall,o});
    }
  }
  const result=[];
  const doors=interiorDoorOpenings(project).slice(0,Math.floor(kits.qty));
  for (const [i,{floor,opening}] of doors.entries()) {
    const ref=floor+':'+opening.id,host=hosts.get(ref)??displayHost(opening,floor,edges,report,floor===1?project.plan:project.upperFloors[floor-2]);
    if(!host)continue;
    const {s,wall,o}=host;
    const {x,sill:y,width:w,height:h}=o;
    if (![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)continue;
    const trim=Math.min(42,w/9,h/15),overlay=host.halfDepth;
    const halfLeaf=overlay?overlay+3:19,depth=overlay?2*(overlay+9):Number(s.thickness)||100;
    const note=(overlay?' · Условно по плану. Вырез в раскрое отключён.':'')+
      (host.overlap>1?' Проверьте примыкание к стене, пересечение '+Math.round(host.overlap)+' мм.':'');
    const threshold=i<Number(thresholds?.qty);
    const bottom=y+Math.min(22,h/10);
    const piece=(suffix,shape,thickness,offset=0,materialKey='interiorDoor',row=kits)=>{
      const placement={...wall,origin:wall.origin.map((v,j)=>v+offset*wall.normal[j])};
      result.push({id:'finish:interior-door:'+ref+':'+suffix,layer:'doors',surfaceId:s.id,
        interiorDoor:true,doorLeaf:suffix==='leaf',openingId:opening.id,visualFinish:true,
        shape,placement,thickness,materialKey,estimateIds:[row.id],referenceOnly:true,
        visualName:row===kits?'Межкомнатная дверь':'Алюминиевый порог',
        visualNote:floor+' этаж · '+w+' × '+h+' мм · '+s.id+note,openingWidth:w,openingHeight:h});
    };
    piece('leaf',rect(x+trim,bottom,w-2*trim,y+h-trim-bottom),2*halfLeaf);
    piece('left',rect(x,y,trim,h),depth+2);
    piece('right',rect(x+w-trim,y,trim,h),depth+2);
    piece('head',rect(x+trim,y+h-trim,w-2*trim,trim),depth+2);
    if(threshold)piece('threshold',rect(x+trim,y+12,w-2*trim,5),overlay?depth:30,0,'steel',thresholds);
    const reversed=wall.u[opening.orientation==='v'?1:0]<0;
    const handleRight=(opening.hinge==='left')!==reversed;
    const cx=x+(handleRight?w-trim*2:trim*2),cy=y+h*.49;
    for(const side of [-1,1]){
      const length=Math.min(106,w/5);
      piece('escutcheon'+side,rect(cx-18,cy-36,36,72),8,(halfLeaf+4)*side,'steel');
      piece('handle'+side,rect(handleRight?cx-length:cx,cy-5,length,14),24,(halfLeaf+19)*side,'steel');
    }
  }
  return result;
}
