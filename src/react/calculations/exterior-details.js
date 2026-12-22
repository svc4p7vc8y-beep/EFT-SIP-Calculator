import {roofAt} from './roof-project.js';

// Millimetres. Folded trim faces share a key and one run length.
// The profile widths and display overlaps are never added to linear stock.
const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
const sub=(a,b)=>a.map((n,i)=>n-b[i]);
const shift=(a,u,d)=>a.map((n,i)=>n+d*u[i]);
const unit=v=>{const d=Math.hypot(...v);return v.map(n=>n/(d||1));};
const world=(p,[x,y])=>shift(shift(p.origin,p.u,x),p.v,y);
const panel=(id,layer,placement,ring,thickness,color,estimateIds,visualName)=>({
  id:id.startsWith('finish:')?id:'finish:'+id, layer, placement, shape:[ring], thickness, visualColor:color,
  estimateIds, visualName, visualFinish:true, referenceOnly:true
});
const roofColor={metalTile:'#584036',shingle:'#43494d',st15:'#384146',c21:'#424e53'};

// Horizontal low edges get eave flashing. A verge follows an exposed slope,
// never a valley, a hip or an internal joint. Two folded faces = one strip.
function roofEdgeTrims(finishes,rows){
  const result=[];
  for(const sheet of finishes.filter(f=>f.layer==='roofCover'&&f.id.endsWith(':cover:0'))){
    const cover=sheet.estimateIds.find(id=>id.endsWith('cover'));
    if(!cover)continue;
    const frame=sheet.placement,points=sheet.shape[0].map(pt=>world(frame,pt));
    const low=Math.min(...points.map(p=>p[2])),normal=frame.normal;
    const center=normal.map((_,k)=>points.reduce((s,p)=>s+p[k],0)/points.length);
    points.forEach((start,i)=>{
      const end=points[(i+1)%points.length],delta=sub(end,start),length=Math.hypot(...delta);
      if(length<1)return;
      const eave=near(start[2],low)&&near(end[2],low);
      const verge=!near(start[2],end[2]) && Math.abs(dot(delta,frame.u))<1;
      if(!eave&&!verge)return;
      const row=cover.replace(/cover$/,eave?'eave-trim':'verge-trim');
      if(!rows.some(l=>l.id===row))return;
      const u=unit(delta);
      let v=[normal[1]*u[2]-normal[2]*u[1],normal[2]*u[0]-normal[0]*u[2],normal[0]*u[1]-normal[1]*u[0]];
      if(dot(sub(center,start),v)<0)v=v.map(n=>-n);
      const origin=shift(shift(start,normal,sheet.thickness/2+5),v,-7);
      const id=sheet.id+':edge:'+i,color=roofColor[sheet.materialKey],name=eave?'Карнизная планка':'Торцевая планка';
      const face=(placement,width,side)=>({
        ...panel(id+side,'roofEdgeTrim',placement,[[0,0],[length,0],[length,width],[0,width]],4,color,[row],name),
        detailKey:id,length,visualNote:eave?'Вдоль нижнего края ската':'Вдоль торца ската'
      });
      result.push(face({origin,u,v,normal},eave?70:115,':top'),
        face({origin,u,v:eave?[0,0,-1]:normal.map(n=>-n),normal:eave?unit([-v[0],-v[1],0]):v.map(n=>-n)},eave?115:140,':front'));
    });
  }
  return result;
}

function ridgeCaps(report, finishes, rows) {
  const edges=[], caps=[];
  for(const sheet of finishes.filter(f=>f.layer==='roofCover')){
    if(!sheet.id.endsWith(':cover:0'))continue;
    const cover=sheet.estimateIds.find(id=>id.endsWith('cover'));
    const ridge=cover?.replace(/cover$/,'ridge');
    if(!ridge||!rows.some(r=>r.id===ridge))continue;
    const id=sheet.id.slice('finish:'.length,sheet.id.lastIndexOf(':cover:'));
    const roof=report.assembly.roofCoverModel||report.assembly.roofModel;
    const face=roof?.faces.find(f=>f.id===id)||report.assembly.platforms?.flatMap(p=>p.faces||[]).find(f=>f.id===id);
    if(!face)continue;
    const points=face.polygon.map(pt=>world(face,pt));
    const top=Math.max(...points.map(p=>p[2]));
    if(points.every(p=>Math.abs(p[2]-top)<.01))continue;
    points.forEach((a,i)=>{
      const b=points[(i+1)%points.length];
      if(Math.abs(a[2]-top)>.1||Math.abs(b[2]-top)>.1||Math.hypot(...sub(b,a))<1)return;
      const n=face.normal;
      edges.push({a,b,n,id,ridge,sheet,axis:unit(sub(b,a)),offset:dot(sub(sheet.placement.origin,face.origin),n)+sheet.thickness/2+5});
    });
  }
  for(const [i,left] of edges.entries())for(const right of edges.slice(i+1)){
    if(left.ridge!==right.ridge||left.id===right.id||Math.abs(dot(left.axis,right.axis))<.99999)continue;
    const {a,axis}=left, delta=sub(right.a,a);
    if(Math.hypot(...sub(delta,axis.map(v=>v*dot(delta,axis))))>1)continue;
    const ends=[right.a,right.b].map(b=>dot(sub(b,a),axis));
    const lo=Math.max(0,Math.min(...ends)),hi=Math.min(Math.hypot(...sub(left.b,a)),Math.max(...ends));
    if(hi-lo<1)continue;
    const cos=dot(left.n,right.n),det=1-cos*cos;
    if(det<1e-6)continue;
    // Intersection of the two raised planes, including unequal slopes.
    const tip=shift(shift(a,left.n,(left.offset-cos*right.offset)/det),right.n,(right.offset-cos*left.offset)/det);
    const origin=shift(tip,axis,lo),length=hi-lo;
    for(const edge of [left,right]){
      const normal=edge.n,down=unit([normal[0]*normal[2],normal[1]*normal[2],normal[2]**2-1]);
      const width=Math.max(155,dot(sub(edge.a,tip),down)+75);
      const detailKey='ridge:'+i+':'+left.id+':'+right.id;
      caps.push({...panel(detailKey+':'+edge.id,'ridgeCap',{origin,u:axis,v:down,normal},
        [[0,-1],[length,-1],[length,width],[0,width]],6,roofColor[edge.sheet.materialKey],[edge.ridge],'Планка конька'),detailKey,length,visualNote:'Закрывает стык двух скатов'});
    }
  }
  return caps;
}

const trimFamily={siding:'PVC',brick:'PVC',wood:'WOOD',bitumen:'BITUMEN',st15:'METAL',c21:'METAL'};
const trimColor={PVC:'#ece9de',WOOD:'#996f43',BITUMEN:'#594740',METAL:'#3b464b'};
const near=(x,y)=>Math.abs(x-y)<1;
const bounds=ring=>[Math.min(...ring.map(p=>p[0])),Math.max(...ring.map(p=>p[0]))];
function edgeHeight(ring,x){
  const heights=ring.filter(p=>near(p[0],x)).map(p=>p[1]);
  return heights.length?Math.max(...heights):0;
}

// For a rectangular gable, evaluate the finished roof plane at the *face*
// of the cladding. This includes the fascia above the ceiling panel even
// on a roof without any overhang.
function eaveLevel(covers,frame){
  const face=covers.find(f=>dot(f.placement.normal.slice(0,2),frame.normal)>.001 &&
    Math.abs(dot(f.placement.normal,frame.u))<1e-6);
  if(!face)return null;
  const {normal,origin}=face.placement;
  if(normal[2]<.01)return null;
  const level=dot(sub(origin,frame.origin),normal)/normal[2];
  return {level,face};
}

function wallBands(result,sheet,from,to,lo,hi,family,rows){
  const frame=sheet.placement,base={...frame,origin:shift(frame.origin,frame.normal,7)};
  const band=(key,bottom,top,name)=>{
    const id='external:'+family+'-'+key;
    if(top<=bottom||!rows.some(r=>r.id===id))return;
    result.push({...panel(sheet.id+':'+key,'facadeTrim',base,
      [[from,bottom],[to,bottom],[to,top],[from,top]],3,trimColor[family],[id],name),length:to-from});
  };
  if(lo<0)band('startLength',lo,0,'Стартовая планка · торец пола');
  if(hi>0)band('finishLength',hi-55,hi,'Финишная планка · карниз');
}

// This is the facade finish at the wall, not the verge trim on the roof edge.
// Only move its display profile. Preserve the measured run and purchasing key.
function gableFlashing(result,g,covers,family,rows,reach,model,undersideDrop){
  const link='external:'+family+'-finishLength';
  if(!rows.some(l=>l.id===link))return;
  const frame=g.placement,ring=g.shape[0],ends=bounds(ring);
  const peak=ring.reduce((a,b)=>a[1]>b[1]?a:b);
  for(const [side,x] of ends.entries()){
    const run=Math.abs(peak[0]-x),h=edgeHeight(ring,x);
    if(run<1||peak[1]-h<1)continue;
    const sign=side?1:-1,slope=(peak[1]-h)/run;
    const along=frame.u.map(v=>sign*v);
    const eave=eaveLevel(covers,{...frame,u:frame.normal,normal:along});
    if(!eave)continue;
    const face=eave.face,normal=face.placement.normal;
    const roofTop=eave.level-dot(normal,frame.u)*peak[0]/normal[2]+6;
    if(roofTop<peak[1]||roofTop-peak[1]>300)continue;
    const front={...frame,origin:shift(frame.origin,frame.normal,10)};
    const surface=model.faces.find(f=>face.id==='finish:'+f.id+':cover:0');
    // Undo the normal offset of the roof skin before measuring the underside.
    // On partial gables the peak may be a clipped point, not the roof ridge.
    const skinRise=dot(sub(face.placement.origin,surface.origin),normal)/normal[2];
    const trimTop=Math.min(peak[1],roofTop-6-skinRise)-undersideDrop-12;
    const end=x+sign*reach, z=trimTop-(run+reach)*slope;
    const id=g.id+':rake:'+side;
    const length=(run+reach)*Math.hypot(1,slope);
    result.push({...panel(id,'facadeTrim',front,
      [[peak[0],trimTop-48],[end,z-48],[end,z],[peak[0],trimTop]],4,
      trimColor[family],[link],'Финишная планка · фронтон'),detailKey:id,length});
    const down=unit([along[0],along[1],-slope]);
    const origin=world(front,[peak[0],trimTop]);
    const lip={layer:frame.layer,origin,u:down,v:frame.normal.map(v=>-v),normal};
    const depth=Math.max(65,reach+15);
    result.push({...panel(id+':lip','facadeTrim',lip,[[0,0],[length,0],[length,depth],[0,depth]],3,
      trimColor[family],[link],'Финишная планка · фронтон'),detailKey:id,length});
  }
}

export function exteriorDetails(report,finishes,rows,gableWalls,placements,undersideDrop){
  const result=[...ridgeCaps(report,finishes,rows),...roofEdgeTrims(finishes,rows)];
  const ext=report.visualEstimate?.exterior;
  if(!ext?.settings.trimsEnabled)return result;
  const walls=report.surfaces.filter(w=>w.exterior&&placements.get(w.id)?.layer==='walls');
  const sheets=id=>finishes.filter(f=>f.layer==='facadeFinish'&&f.id.startsWith('finish:'+id+':'));
  const model=report.assembly.roofCoverModel||report.assembly.roofModel;
  const covers=report.assembly.roofShape==='gable'?finishes.filter(f=>f.layer==='roofCover'&&
    model?.faces.some(face=>face.group==='main'&&f.id===`finish:${face.id}:cover:0`)):[];
  const floor=report.surfaces.find(s=>s.id==='Э1-ПОЛ');
  // The facade corners cover the SIP floor edge regardless of the separate plinth skin.
  const skirt=Number(floor?.thickness||0);
  for(const w of walls){
    const p=placements.get(w.id), contour=report.assembly.floors[w.floor-1]?.contour||[];
    const gables=[...gableWalls].filter(([,wall])=>wall.id===w.id).flatMap(([id])=>sheets(id));
    const topFloor=w.floor===report.assembly.floors.length;
    const wallSheets=sheets(w.id);
    const familyOf=sheet=>ext.settings.trimMaterial==='auto'?trimFamily[sheet.materialKey]:ext.settings.trimMaterial;
    const extended=new Map();
    for(const sheet of wallSheets){
      const frame=sheet.placement,ring=sheet.shape[0],[a,b]=bounds(ring);
      const h=Number(w.height),family=familyOf(sheet);
      const hasBase=ring.some(([,y])=>near(y,0))&&rows.some(r=>r.id==='external:'+family+'-startLength');
      const lo=w.floor===1&&hasBase?-skirt:0;
      const roof=topFloor&&!gables.length&&near(edgeHeight(ring,a),h)&&near(edgeHeight(ring,b),h)
        ?eaveLevel(covers,frame):null;
      const hi=roof&&roof.level>h&&roof.level-h<1200?roof.level:0;
      if(hi){
        const extra=panel(sheet.id+':eave','facadeTrim',frame,[[a,h],[b,h],[b,hi],[a,hi]],
          sheet.thickness,null,sheet.estimateIds,'Отделка над стеной');
        extra.materialKey=sheet.materialKey;
        result.push(extra);
      }
      wallBands(result,sheet,a,b,lo,hi,family,rows);
      extended.set(sheet,{lo,hi});
    }
    for(const end of [0,1]){
      const sign=end?1:-1,point=end?w.planEnd:w.planStart;
      if(!point)continue;
      // The short SIP wall may stop one panel thickness before the actual corner.
      const along=q=>dot(sub(q,point),p.u)*sign;
      const corner=contour.findIndex(q=>Math.abs(dot(sub(q,point),p.normal))<1&&along(q)>=-1&&along(q)<=Number(w.thickness)+1);
      if(corner<0)continue;
      const q=contour[corner],prev=contour[(corner+contour.length-1)%contour.length],next=contour[(corner+1)%contour.length];
      const neighbor=[prev,next].find(v=>Math.abs(dot(sub(v,q),p.normal))>1);
      if(!neighbor)continue;
      const inward=unit(sub(neighbor,q)),sin=-dot(inward,p.normal);
      if(sin<.15)continue; // Only outside corners.
      for(const sheet of wallSheets){
        const frame=sheet.placement,ring=sheet.shape[0],edge=bounds(ring)[end];
        const gap=sign*dot(sub(q,world(frame,[edge,0])),frame.u);
        if(gap< -1||gap>along(q)+1)continue;
        const family=familyOf(sheet);
        const link='external:'+family+'-corners';
        if(!rows.some(l=>l.id===link))continue;
        const outside=dot(sub(frame.origin,[...q,0]),p.normal)+sheet.thickness/2+4;
        const reach=outside*(1-sign*dot(inward,p.u))/sin;
        const last=edge+sign*(gap+reach),first=edge-sign*Math.min(55,(bounds(ring)[1]-bounds(ring)[0])/2);
        const {lo,hi}=extended.get(sheet);
        const bottom=Math.min(...ring.filter(pt=>near(pt[0],edge)).map(pt=>pt[1]))||lo;
        const height=hi||edgeHeight(ring,edge);
        if(height-bottom<1)continue;
        const id=w.id+':corner:'+end+':'+sheet.id;
        let high=height,low=height;
        for(const g of gables){
          const gr=g.shape[0],idx=dot(g.placement.u,p.u)>0?end:1-end,x=bounds(gr)[idx];
          if(Math.abs(dot(sub(world(g.placement,[x,0]),point),p.u))>1)continue;
          const h=edgeHeight(gr,x),peak=gr.reduce((a,b)=>a[1]>b[1]?a:b);
          const slope=(peak[1]-h)/(Math.abs(peak[0]-x)||1);
          const base=g.placement.origin[2]-frame.origin[2];
          if(!near(base,height))continue;
          // Per-wall assignments already span the full wall, whereas the
          // structural gable starts at the butt joint. Close just its tip.
          const inset=Math.max(0,along(q)-gap);
          if(end===0)gableFlashing(result,g,covers,family,rows,along(q)+reach,model,undersideDrop);
          high=Math.max(height,base+h-slope*inset);
          low=Math.max(height,high-slope*(gap+reach));
          if(inset>1 && h>0){
            const width=Math.min(inset,h/(slope||1e-9)),tip=x+(idx?width:-width);
            const wing=panel(id+':gable','facadeTrim',g.placement,
              [[x,0],[tip,0],[tip,h-slope*width],[x,h]],
              g.thickness,null,g.estimateIds,'Отделка торца фронтона');
            wing.materialKey=g.materialKey;
            result.push(wing);
          }
        }
        // Continue the same cladding over the panel end. The narrow, folded
        // corner profile then covers the cavity up to the adjoining finish.
        if(gap>1){
          const stop=edge+sign*gap;
          const filler=panel(id+':return','facadeTrim',frame,[[edge,bottom],[stop,bottom],[stop,high+(low-high)*gap/(gap+reach)],[edge,high]],sheet.thickness,null,sheet.estimateIds,'Отделка торца панели');
          filler.materialKey=sheet.materialKey;
          result.push(filler);
        }
        const from=gap>1?edge+sign*(gap-15):first;
        const top=high+(low-high)*Math.max(0,sign*(from-edge))/(gap+reach||1);
        result.push({...panel(id,'facadeTrim',{...frame,origin:shift(frame.origin,p.normal,sheet.thickness/2+4)},
          [[from,bottom],[last,bottom],[last,low],[from,top]],5,trimColor[family],[link],'Наружный угол фасада'),
          detailKey:'corner:'+w.floor+':'+corner+':'+bottom,length:low-bottom,visualNote:'Закрывает стык облицовки и торец панели'});
      }
    }
  }
  // At a valley the adjacent gable's extrapolated slope may be above the
  // local roof. Stop the visible corner just inside the skin of that face.
  // Keep the full measured stock lengths and manual overrides unchanged.
  if(covers.length){
    const skin=new Map(covers.map(c=>[c.id,c.placement]));
    const roof={faces:model.faces.filter(f=>f.vertices?.length && skin.has('finish:'+f.id+':cover:0'))};
    for(const detail of result){
      if(detail.layer!=='facadeTrim'||!detail.id.includes(':corner:'))continue;
      const frame=detail.placement;
      if(frame.v[2]!==1)continue;
      const ring=detail.shape[0];
      const bottom=Math.min(...ring.map(q=>q[1]));
      detail.shape=[ring.map(pt=>{
        const [x,y,z]=world(frame,pt);
        let limit=z;
        for(const hit of roofAt(roof,x,y)){
          const {normal,origin}=skin.get('finish:'+hit.face.id+':cover:0');
          const margin=detail.thickness/2+8;
          if(normal[2]>.01)limit=Math.min(limit,z+(dot(sub(origin,[x,y,z]),normal)-margin)/normal[2]);
        }
        return limit<z && pt[1]>bottom?[pt[0],Math.max(bottom,pt[1]+limit-z)]:pt;
      })];
    }
  }
  // The cut must cover the longer wing of each folded corner.
  const longest=new Map();
  for(const item of result)if(item.detailKey)longest.set(item.detailKey,Math.max(longest.get(item.detailKey)||0,item.length));
  for(const item of result)if(item.detailKey)item.length=longest.get(item.detailKey);
  return result;
}
