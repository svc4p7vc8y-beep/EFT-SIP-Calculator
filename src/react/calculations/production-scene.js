import {deckSkins} from './addition-floors.js';
import {FRAME_DEPTH,OSB_THICKNESS} from './cold-walls.js';
import {envelopeGeometry} from './envelope-geometry.js';
import {roofCoverCenterOffset} from './roof-display-clearance.js';
import {finishScene,roofTexture} from './finish-scene.js';
import {gateCatalogId,driveTitle,hasGateDrive,gateTitle} from '../data/garage-gates.js';
import {openingSupplyEnabled} from './opening-scope.js';
import {beamPackagePlies} from './frame-beam-package.js';
import {windowOpeningOverlays} from './window-opening-3d.js';
import {insetWindowRing} from './window-frame-geometry.js';
import clipping from 'polygon-clipping';
import {openingPolygon} from '../../calculations/opening-shape.js';
import { boardSectionLayers,framingDepth,framingNormalOffset,spatialNotches } from './partition-geometry.js';
import { bindingPlanRows } from './binding-rows.js';
import {pileDisplay} from './pile-display.js';
import {bindingTopMm,foundationGeometry} from './foundation-geometry.js';
import { flatRoofParapetRuns } from './flat-roof-assembly.js';
import { clipFlatRoofBeam, flatRoofDisplayContour, flatRoofLocalContour, flatRoofPlaneZ } from './flat-roof-visual.js';
import {sectionWidths} from '../state/window-products.js';

// Millimetres, right-handed model coordinates X/Y = plan, Z = height.
// This adapter only places existing production geometry; it never creates stock.
// Use the stringer direction as the tread's local wood axis. Transform the
// ring back into that basis so its outline, height and stair offset stay fixed.
function treadPanel(step){
 const u=step.treadAxis||[1,0,0],v=[-u[1],u[0],0];
 const [x,y]=step.ring[0],origin=[x,y,step.z-step.thickness/2];
 const ring=step.ring.map(([a,b])=>[(a-x)*u[0]+(b-y)*u[1],(a-x)*v[0]+(b-y)*v[1]]);
 return {...step,layer:'platforms',shape:[ring],materialKey:'deck',timber:true,referenceOnly:true,
   placement:{origin,u,v,normal:[0,0,1],layer:'platforms'}};
}

export function productionScene(report,project,{includePlatforms=report.settings.showPlatforms!==false,includeFinishes=false,includeGableSamples=false,pileView='document',fullRoofFrame=false}={}) {
  const {plans,bases,roofBase,defaultRoofBase,links,placements,missing,roofRise,flatFace,beams:roofBeams}=envelopeGeometry(report,project);
  const world=(p,x,y)=>p.origin.map((n,i)=>n+p.u[i]*x+p.v[i]*y);
  const roofFaces=new Map(report.surfaces.map(s=>[s.id,s.roofFaceId]));
  const panels=report.parts.flatMap(part=>{const p=placements.get(part.surfaceId);return p?[{id:part.id,surfaceId:part.surfaceId,faceId:roofFaces.get(part.surfaceId),layer:p.layer,shape:part.shape,placement:p,thickness:part.thickness}]:[];});
  for(const s of report.surfaces.filter(s=>s.coldFrame)){
    const p=placements.get(s.id);
    if(!p)continue;
    const placement={...p,origin:p.origin.map((n,k)=>n+p.normal[k]*FRAME_DEPTH/2)};
    for(const sheet of s.coldSheets)sheet.shapes.forEach((shape,i)=>panels.push({
      id:sheet.id+'-'+i,surfaceId:s.id,layer:p.layer,shape,placement,thickness:OSB_THICKNESS,
      coldSheathing:true,material:'osb',name:'ОСБ-3 · 12 мм',estimateIds:['sip:cold-osb']
    }));
  }
  const windowProducts=new Map((project.windowProducts||[]).filter(product=>product.openingId).map(product=>[product.openingId,product]));
  const windowPanels=report.surfaces.flatMap(surface=>{
    const wall=placements.get(surface.id);
    // Manufacturing blockers do not remove the designed opening from the model.
    if(!wall||!['walls','partitions','gables'].includes(wall.layer))return [];
    const face={...wall,origin:wall.origin.map((value,index)=>value+wall.normal[index]*(Number(surface.thickness)/2+5))};
    return (surface.openings||[]).filter(opening=>!opening.gap&&openingSupplyEnabled(project.services,opening.type)&&(opening.type==='window'||opening.type==='door'&&surface.exterior)).flatMap(opening=>{
      const x=Number(opening.x),y=Number(opening.sill),width=Number(opening.width),height=Number(opening.height),border=Math.min(60,width/8,height/8);
      if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)return [];
      const rect=(left,bottom,right,top)=>[[[left,bottom],[right,bottom],[right,top],[left,top]]];
      const id=`window:${opening.id}`;
      if((opening.facadeId||opening.productShape||windowProducts.has(opening.id)&&opening.displayOutline)&&opening.type==='window'){
        const outer=openingPolygon({...opening,outline:opening.displayOutline||opening.outline,width:width/1000,height:height/1000},1000,x,y),ring=outer[0];
        const inset=insetWindowRing(ring,border),inner=inset.length?[inset]:[],envelope=surface.grossShape||rect(0,0,surface.width,surface.height);
        // A panorama product is inset inside its installation opening. Draw
        // the perimeter flashing over the gap, never over the glass.
        const rough=opening.facadeId&&opening.displayOutline&&opening.outline
          ?openingPolygon({...opening,width:width/1000,height:height/1000},1000,x,y):outer;
        const glass=clipping.intersection(inner,envelope),frame=clipping.intersection(clipping.difference(rough,inner),envelope);
        const product=windowProducts.get(opening.id),mullions=[];let cursor=0;if(product)for(const size of sectionWidths(product).slice(0,-1)){cursor+=size;const horizontal=product.sectionAxis==='horizontal',ratio=cursor/Number(horizontal?product.heightMm:product.widthMm);mullions.push(...clipping.intersection(rect(horizontal?x:x+width*ratio-border/2,horizontal?y+height*(1-ratio)-border/2:y,horizontal?x+width:x+width*ratio+border/2,horizontal?y+height*(1-ratio)+border/2:y+height),outer,envelope));}frame.push(...mullions);
        const overlays=windowOpeningOverlays({product,outer,envelope,face,id:`${id}:${surface.id}`});
        return [...overlays,...glass.map((shape,i)=>({id:`${id}:${surface.id}:glass:${i}`,layer:'windows',shape,placement:face,thickness:6,referenceOnly:true,windowGlass:true})),...frame.map((shape,i)=>({id:`${id}:${surface.id}:frame:${i}`,layer:'windows',shape,placement:face,thickness:35,referenceOnly:true,windowFrame:true}))];
      }
      if(opening.type==='door'&&opening.doorType==='garage'){
        const roller=opening.garageDoorType==='roller-shutter',doorId=`door:${opening.id}`,trim=70;
        const piece=(suffix,shape,thickness,materialKey,color,placement=face)=>({id:`${doorId}:${suffix}`,layer:'doors',shape,placement,thickness,referenceOnly:true,garageDoor:true,materialKey,visualColor:color,visualName:gateTitle(opening)+(hasGateDrive(opening)?' · '+driveTitle(opening.garageDrive):''),estimateCatalog:gateCatalogId(opening)});
        const result=[];
        const left=x+trim,right=x+width-trim,top=y+height;
        if (roller) {
          result.push(piece('curtain',rect(left,y+45,right,top),18,'roller'));
          result.push(piece('bottom-bar',rect(left,y,right,y+45),36,null,'#37434c'));
        } else {
          // Separate sandwich panels and recessed seals, with no overlapping faces.
          const count=Math.max(2,Math.round(height/500));
          for (let i=0;i<count;i++) {
            const low=y+height*i/count,high=y+height*(i+1)/count;
            result.push(piece(i?'panel-'+i:'curtain',rect(left,low+(i?5:0),right,high-(i===count-1?0:5)),40,'sectional'));
            if (i) result.push(piece('section-'+i,rect(left,low-5,right,low+5),32,null,'#39434a'));
          }
          if (opening.garageDrive!=='electric') {
            const mid=x+width/2, level=y+Math.min(800,height*.32);
            result.push(piece('lift-handle',rect(mid-100,level-23,mid+100,level+23),28,null,'#26343d',
              {...face,origin:face.origin.map((v,i)=>v+face.normal[i]*34)}));
          }
        }
        for(const [i,range] of [[x,y,x+trim,y+height],[x+width-trim,y,x+width,y+height]].entries())result.push(piece(`rail-${i}`,rect(...range),85,null,'#555e60'));
        if(roller)result.push(piece('roll-box',rect(x-20,y+height,x+width+20,y+height+220),220,null,'#6d777b'));
        else {
          result.push(piece('header',rect(x,y+height,x+width,y+height+70),85,null,'#707879'));
          const rear={...face,origin:face.origin.map((v,i)=>v-face.normal[i]*70)};
          // The overhead tracks show the sectional mechanism; they are not extra estimate items.
          for(const xx of [x+trim,x+width-trim])result.push(piece(`track-${xx}`,rect(xx-18,y+height-40,xx+18,y+height+20),Math.min(height,2200),null,'#838b8d',{...rear,origin:rear.origin.map((v,i)=>v-face.normal[i]*Math.min(height,2200)/2)}));
        }
        return result;
      }
      if(opening.type==='door'){
        const doorId=`door:${opening.id}`,trim=Math.min(55,width/10,height/12);
        const piece=(suffix,shape,thickness,color,placement=face)=>({id:`${doorId}:${suffix}`,layer:'doors',shape,placement,thickness,referenceOnly:true,doorLeaf:true,visualColor:color});
        const result=[piece('leaf',rect(x+trim,y+trim,x+width-trim,y+height-trim),50,'#75442b')];
        for(const [i,box] of [[x,y,x+trim,y+height],[x+width-trim,y,x+width,y+height],[x,y+height-trim,x+width,y+height],[x,y,x+width,y+trim]].entries())result.push(piece(`frame-${i}`,rect(...box),65,'#472c20'));
        for(const sign of [-1,1]){
          const exterior={...face,origin:face.origin.map((v,i)=>v+face.normal[i]*sign*29)};
          for(const [i,range] of [[.12,.43],[.52,.87]].entries())result.push(piece(`recess-${sign}-${i}`,rect(x+width*.2,y+height*range[0],x+width*.8,y+height*range[1]),4,'#61371f',exterior));
          const handleX=x+width*.85,handleY=y+height*.49;
          result.push(piece(`lock-${sign}`,rect(handleX-15,handleY-65,handleX+15,handleY+65),10,'#a8aaab',exterior));
          result.push(piece(`handle-${sign}`,rect(handleX-95,handleY,handleX+15,handleY+16),24,'#d5d6d7',exterior));
        }
        return result;
      }
      const glass={id,layer:'windows',shape:rect(x+border,y+border,x+width-border,y+height-border),placement:face,thickness:6,referenceOnly:true,windowGlass:true};
      const frame=[[x,y,x+width,y+border],[x,y+height-border,x+width,y+height],[x,y+border,x+border,y+height-border],[x+width-border,y+border,x+width,y+height-border]].map(([left,bottom,right,top],index)=>({id:`${id}:frame:${index}`,layer:'windows',shape:rect(left,bottom,right,top),placement:face,thickness:35,referenceOnly:true,windowFrame:true}));
      const product=windowProducts.get(opening.id),sectionCount=product?.sections?.length||1;
      const span=product?.sectionAxis==='horizontal'?height:width;
      const divisions=sectionCount>1?sectionWidths(product).slice(0,-1).reduce((state,part)=>{state.total+=part;state.values.push(state.total/Number(product.sectionAxis==='horizontal'?product.heightMm:(product.widthMm||product.baseWidthMm)));return state;},{total:0,values:[]}).values:[];
      const imposts=divisions.filter(ratio=>ratio>0&&ratio<1).map((ratio,index)=>product.sectionAxis==='horizontal'?{id:`${id}:impost:${index}`,layer:'windows',shape:rect(x+border,y+height*(1-ratio)-border/2,x+width-border,y+height*(1-ratio)+border/2),placement:face,thickness:35,referenceOnly:true,windowFrame:true}:{id:`${id}:impost:${index}`,layer:'windows',shape:rect(x+width*ratio-border/2,y+border,x+width*ratio+border/2,y+height-border),placement:face,thickness:35,referenceOnly:true,windowFrame:true});
      const overlays=windowOpeningOverlays({product,outer:rect(x,y,x+width,y+height),envelope:surface.grossShape||rect(0,0,surface.width,surface.height),face,id});
      return [glass,...frame,...imposts,...overlays];
    });
  });
  // Invalid manufacturing surfaces remain visible as warning previews, never
  // as fabricated panels or purchasable stock.
  const previews=report.surfaces.filter(s=>s.blocked&&placements.has(s.id)).flatMap(s=>s.geometry.map((shape,i)=>({id:`preview:${s.id}:${i}`,surfaceId:s.id,layer:placements.get(s.id).layer,shape,placement:placements.get(s.id),thickness:s.thickness,preview:true})));
  const blockers=(report.issues||[]).flatMap((issue,i)=>{
    const placement=placements.get(issue.target);
    const direct=placement?(issue.blockers||[]).filter(blocker=>blocker.shape).map((blocker,j)=>({id:`blocker:${i}:${j}`,surfaceId:issue.target,elementId:blocker.elementId,name:blocker.name,shape:blocker.shape,placement,thickness:8,layer:'blockers',blocker:true,sourceMessage:issue.message})):[];
    if(direct.length)return direct;
    if(!['OPENING_WALL','OPENING_SIZE','OPENING_SILL','OPENING_OVERLAP','GABLE_OPENING'].includes(issue.code))return [];
    const row=report.openings?.find(item=>item.key===issue.target);if(!row)return [];
    const floor=Math.max(1,Number(row.key.split(':')[0])||1),raw=plans[floor-1]?.openings?.find(item=>item.id===row.id);if(!raw)return [];
    const width=Number(row.width)>0?Number(row.width):300,height=Number(row.height)>0?Number(row.height):300,sill=Number(row.sill)||0,vertical=raw.orientation==='v';
    const origin=[Number(raw.x)*1000-(vertical?0:width/2),Number(raw.y)*1000-(vertical?width/2:0),bases[floor-1]||0];
    return [{id:`blocker:${i}:opening`,surfaceId:row.wallId||issue.target,elementId:row.key,name:`${row.name} · ${issue.code}`,shape:[[[0,sill],[width,sill],[width,sill+height],[0,sill+height]]],placement:{origin,u:vertical?[0,1,0]:[1,0,0],v:[0,0,1],normal:vertical?[1,0,0]:[0,-1,0]},thickness:8,layer:'blockers',blocker:true,sourceMessage:issue.message}];
  });
  const surfaceMap=new Map(report.surfaces.map(s=>[s.id,s])),cutters=report.members.filter(m=>['brace','edge-board'].includes(m.role));
  const boards=report.members.filter(m=>!m.excluded&&!m.worldA&&m.a&&m.b).flatMap(m=>{const p=placements.get(m.surfaceId);if(!p)return [];const surface=surfaceMap.get(m.surfaceId),depth=framingDepth(m),offset=surface?.coldFrame?-OSB_THICKNESS/2:framingNormalOffset(m,surface),notches=spatialNotches(m,surface,cutters);
    return boardSectionLayers({...m,notches},depth).map((slice,i)=>({id:m.id,layer:p.layer,shape:slice.shape,placement:{...p,origin:p.origin.map((n,k)=>n+p.normal[k]*(offset+slice.normalOffsetMm))},thickness:slice.thickness,timber:true,notchContours:i===0?notches.filter(n=>!(Number(n.depthMm)>0)).flatMap(n=>n.shape.flat()):[],notchFaceOffsetMm:depth/2-slice.normalOffsetMm}));});
  const binding=report.assembly.binding.filter(m=>includePlatforms||m.group!=='platform').flatMap(m=>{
    const depth=Number(String(m.profile).split(/[×xх]/)[1])||150,z=bindingTopMm(project)-depth/2;
    return bindingPlanRows(m).map(row=>({...row,layer:'binding',a:[...row.a,z],b:[...row.b,z]}));
  });
  const assembly=report.assembly;
  const roomDecks=assembly.additionDecks||[];
  panels.push(...roomDecks.flatMap(deckSkins));
  const beams=[...roofBeams,...roomDecks.flatMap(d=>d.layout.members),
    ...assembly.supports.filter(m=>!m.referenceOnly||m.trussTemplate||m.roofJunctionSketch&&!m.staleRoofSketch).flatMap(m=>{const count=m.type==='beam'&&m.packageProfile?Math.max(1,Math.min(8,Number(m.packageCount)||1)):1,base={...m,id:m.mark,layer:m.trussTemplate?'trussTemplates':'supports'};if(m.beamPackage)return beamPackagePlies(base).map((ply,i)=>({...ply,id:i?`${m.mark}:ply:${i+1}`:m.mark}));if(count===1)return [base];const dx=m.b[0]-m.a[0],dy=m.b[1]-m.a[1],L=Math.hypot(dx,dy)||1,width=Number(m.packageProfile.split(/[×xх]/)[0]);return Array.from({length:count},(_,i)=>{const t=(i-(count-1)/2)*width,offset=[-dy/L*t,dx/L*t,0];return {...base,id:i?`${m.mark}:ply:${i+1}`:m.mark,profile:m.packageProfile,a:m.a.map((v,j)=>v+offset[j]),b:m.b.map((v,j)=>v+offset[j]),packageIndex:i};});}),...binding];
  const bearingPoints=[...assembly.rafters,...(assembly.roofTimbers||[]).filter(item=>item.roofMemberKind==='hip'||item.roofMemberKind==='flat-frame-chord')]
    .filter(item=>!item.excluded&&item.bearingStatus==='geometry-only'&&item.bearingPoint)
    .map(item=>({id:item.id,mauerlatId:item.bearingMauerlatId,point:item.bearingPoint}));
  const platforms=includePlatforms?(assembly.platforms||[]):[];
  const coldRoofSurfaces=((assembly.roofCoverModel||assembly.roofModel)?.faces||[]).filter(f=>f.group==='main'&&(f.lathOverhang||!panels.some(p=>p.faceId===f.id))).map(f=>({id:f.id,faceId:f.id,layer:'roofSurface',shape:[f.polygon],placement:{origin:f.lathOverhang?f.origin.map((v,i)=>v+f.normal[i]*((f.warm?Number(f.thickness)/2:Number(String(assembly.rafters.find(r=>r.faceId===f.id)?.profile||project.settings.roof.rafterSection||'50x150').split(/[×xх]/)[1])/2)+Number(String(assembly.counterLaths.find(r=>r.faceId===f.id)?.profile||'0×0').split(/[×xх]/)[1])+30)):f.origin,u:f.u,v:f.v,normal:f.normal},thickness:10,referenceOnly:true}));
  const flatRoof=project.settings.roof||{},flatFaces=assembly.roofModel?.faces.filter(face=>face.group==='main')||[];
  const contour=assembly.floors.at(-1)?.contour||[];
  const parapetRuns=assembly.roofShape==='flat'?flatRoofParapetRuns(contour,flatRoof):[];
  const displayContour=parapetRuns.length&&flatFaces.length===1&&!project.settings.productionCutting?.roofDesign?.manualFaces?.length
    ?flatRoofDisplayContour(contour,flatRoof,project.settings.sip.wallThickness):null;
  const deckIsOsb=flatRoof.flatDeckMaterial==='osb',deckLayers=Math.min(3,Math.max(1,Math.round(Number(flatRoof.flatDeckLayers??2))));
  const deckThickness=(deckIsOsb?(flatRoof.flatOsbThicknessMm===9?9:12):12)*deckLayers;
  const firstDepth=(items,index)=>Number(String(items?.[0]?.profile||'').split(/[×xх]/)[index])||0;
  const flatLathTop=face=>assembly.laths?.length?(face.warm?Number(face.thickness||174)/2:firstDepth(assembly.rafters,1)/2)+firstDepth(assembly.counterLaths,1)+firstDepth(assembly.laths,0):Number(face.thickness||0)/2+25;
  const flatLathBeams=assembly.roofShape==='flat'&&flatRoof.flatCoverSystem==='bitumen'&&flatRoof.includeCovering!==false&&!assembly.laths?.length?flatFaces.flatMap(face=>{
    const polygon=displayContour?flatRoofLocalContour(face,displayContour):face.polygon||[],step=Math.max(100,Number(flatRoof.lathStep||.35)*1000),minV=Math.min(...polygon.map(point=>point[1])),maxV=Math.max(...polygon.map(point=>point[1]));
    const point=(u,v)=>face.origin.map((value,index)=>value+face.u[index]*u+face.v[index]*v+face.normal[index]*(Number(face.thickness||0)/2+12.5));
    const rows=[];
    for(let v=minV+50;v<maxV;v+=step){
      const crossings=polygon.flatMap((a,index)=>{const b=polygon[(index+1)%polygon.length];return (a[1]<=v&&b[1]>v)||(b[1]<=v&&a[1]>v)?[a[0]+(v-a[1])*(b[0]-a[0])/(b[1]-a[1])]:[]}).sort((a,b)=>a-b);
      for(let i=0;i+1<crossings.length;i+=2)rows.push({id:`flat-deck-lath:${face.id}:${rows.length}`,layer:'laths',a:point(crossings[i],v),b:point(crossings[i+1],v),profile:'25×100',flat:true,normal:face.normal,referenceOnly:true});
    }
    return rows;
  }):[];
  const roofSheetPanels=assembly.roofShape==='flat'&&flatRoof.flatCoverSystem==='bitumen'&&flatRoof.includeCovering!==false?flatFaces.flatMap(face=>{
    const offset=(distance)=>face.origin.map((value,index)=>value+face.normal[index]*distance);
    const deckTop=flatLathTop(face)+deckThickness;
    const shape=[displayContour?flatRoofLocalContour(face,displayContour):face.polygon];
    return [{id:`flat-deck:${face.id}`,layer:deckIsOsb?'flatOsb':'flatCsp',shape,placement:{origin:offset(flatLathTop(face)+deckThickness/2),u:face.u,v:face.v,normal:face.normal},thickness:deckThickness,referenceOnly:true},
      {id:`flat-waterproof:${face.id}`,layer:'waterproofing',shape,placement:{origin:offset(deckTop+2),u:face.u,v:face.v,normal:face.normal},thickness:4,referenceOnly:true}];
  }):[];
  const flatSheetCover=assembly.roofShape==='flat'&&flatRoof.flatCoverSystem!=='bitumen'&&flatRoof.includeCovering!==false?flatFaces.map(face=>({
    id:`flat-sheet-cover:${face.id}`,layer:'sheetCover',materialKey:roofTexture(flatRoof.covering),shape:[displayContour?flatRoofLocalContour(face,displayContour):face.polygon],
    placement:{origin:face.origin.map((value,index)=>value+face.normal[index]*(roofCoverCenterOffset(face,beams,flatLathTop(face),4))),u:face.u,v:face.v,normal:face.normal},
    thickness:4,referenceOnly:true,
  })):[];
  const parapetBase=defaultRoofBase+(project.services.sipCeiling?Number(project.settings.sip.ceilingThickness):0);
  const parapetHeight=Math.max(150,Number(flatRoof.flatParapetHeightMm??900));
  const parapetBaseAt=point=>parapetBase+(flatRoof.flatSlopeMode==='structural'?roofRise(point[0],point[1]):0);
  const parapetThickness=Math.max(1,Number(project.settings.sip.wallThickness)||174);
  const parapetSegments=parapetRuns.flatMap((run,index)=>{
    // Panel joints are visual: the calculated purchased sheet count stays in the estimate.
    const count=Math.max(1,Math.ceil(run.length/1250)),segments=[];
    for(let part=0;part<count;part++){
      const at=t=>run.a.map((value,axis)=>value+(run.b[axis]-value)*t);
      const a=at(part/count),b=at((part+1)/count),length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      segments.push({a,b,length,id:`${index}:${part}`,normal:[(b[1]-a[1])/length,-(b[0]-a[0])/length,0]});
    }
    return segments;
  });
  const wallFace=(segment,layer,bottomA,bottomB,topA,topB,offset=0,thickness=parapetThickness)=>{
    const {a,b,length,normal}=segment,base=parapetBaseAt(a),centerOffset=offset-parapetThickness/2,origin=[a[0]+normal[0]*centerOffset,a[1]+normal[1]*centerOffset,base];
    return {id:`flat-${layer}:${segment.id}`,layer,shape:[[[0,bottomA-base],[length,bottomB-base],[length,topB-base],[0,topA-base]]],placement:{origin,u:[(b[0]-a[0])/length,(b[1]-a[1])/length,0],v:[0,0,1],normal},thickness,referenceOnly:true};
  };
  const parapetPanels=parapetSegments.map(segment=>({
    ...wallFace(segment,'parapet',parapetBaseAt(segment.a),parapetBaseAt(segment.b),parapetBaseAt(segment.a)+parapetHeight,parapetBaseAt(segment.b)+parapetHeight),
    family:project.settings.sip.wallPanelFamily,
  }));
  const bitumen=flatRoof.flatCoverSystem==='bitumen'&&flatRoof.includeCovering!==false;
  const parapetRequirement=parapetRuns.length&&flatFace?(()=>{
    const roofTopOffset=flatLathTop(flatFace)+(bitumen?deckThickness+4:10);
    const required=Math.ceil((Math.max(...parapetRuns.flatMap(run=>[run.a,run.b]).map(point=>flatRoofPlaneZ(flatFace,point)+roofTopOffset-parapetBaseAt(point)))+50)/50)*50;
    return {provided:parapetHeight,required:Math.max(150,required),shortfall:Math.max(0,required-parapetHeight)};
  })():null;
  const waterproofUpstand=Math.min(parapetHeight,Math.max(0,Number(flatRoof.flatWaterproofUpstandMm??900)));
  const waterproofOutside=Math.max(0,Number(flatRoof.flatWaterproofOutsideMm??100));
  const edgePanels=parapetSegments.flatMap(segment=>{
    if(flatRoof.includeCovering===false||!flatFace)return [];
    const topA=parapetBaseAt(segment.a)+parapetHeight,topB=parapetBaseAt(segment.b)+parapetHeight;
    const deckOffset=flatLathTop(flatFace)+(bitumen?deckThickness+4:0);
    const bottomA=flatRoofPlaneZ(flatFace,segment.a)+deckOffset,bottomB=flatRoofPlaneZ(flatFace,segment.b)+deckOffset;
    const inner=-(parapetThickness/2-2),outer=parapetThickness/2-2;
    if(!bitumen)return [wallFace(segment,'flashing',bottomA,bottomB,Math.min(topA,bottomA+200),Math.min(topB,bottomB+200),inner,3)];
    const upA=Math.min(topA,parapetBaseAt(segment.a)+waterproofUpstand),upB=Math.min(topB,parapetBaseAt(segment.b)+waterproofUpstand);
    const pieces=[];
    if(upA>bottomA+1&&upB>bottomB+1)pieces.push(wallFace(segment,'waterproofing',bottomA,bottomB,upA,upB,inner,4));
    if(waterproofUpstand>=parapetHeight-1){
      const {a,b,length,normal}=segment,dz=(topB-topA)/length,u=[(b[0]-a[0])/length,(b[1]-a[1])/length,dz],n=[-normal[0]*dz,-normal[1]*dz,1],size=Math.hypot(...n);
      pieces.push({id:`flat-waterproof-cap:${segment.id}`,layer:'waterproofing',shape:[[[0,0],[length,0],[length,parapetThickness],[0,parapetThickness]]],placement:{origin:[a[0]+normal[0]*(inner-parapetThickness/2),a[1]+normal[1]*(inner-parapetThickness/2),topA],u,v:normal,normal:n.map(value=>value/size)},thickness:4,referenceOnly:true});
      if(waterproofOutside>0)pieces.push(wallFace(segment,'waterproofing',topA-waterproofOutside,topB-waterproofOutside,topA,topB,outer,4));
    }
    return pieces;
  });
  const drainBeams=[];
  if(flatRoof.flatParapetMode==='closed'&&flatFace){
    const side=flatRoof.flatSlopeDirection||'back',axis=side==='left'||side==='right'?0:1,extreme=Math[side==='left'||side==='front'?'min':'max'](...contour.map(point=>point[axis]));
    const lowRuns=parapetRuns.filter(run=>Math.abs(run.a[axis]-extreme)<1&&Math.abs(run.b[axis]-extreme)<1);
    const run=(lowRuns.length?lowRuns:parapetRuns).sort((a,b)=>b.length-a.length)[0];
    if(run){const dx=(run.b[0]-run.a[0])/run.length,dy=(run.b[1]-run.a[1])/run.length,normal=[dy,-dx,0],count=Math.max(1,Math.min(20,Math.round(Number(flatRoof.flatDrainCount)||2)));
      for(let i=0;i<count;i++){const position=run.length*(i+1)/(count+1),xy=[run.a[0]+dx*position,run.a[1]+dy*position],z=flatRoofPlaneZ(flatFace,xy)+flatLathTop(flatFace)+(bitumen?deckThickness:0)+45;
        drainBeams.push({id:`flat-drain:${i}`,layer:'drains',profile:'110×110',a:[xy[0]-normal[0]*(parapetThickness+80),xy[1]-normal[1]*(parapetThickness+80),z],b:[xy[0]+normal[0]*80,xy[1]+normal[1]*80,z],normal:[0,0,1],referenceOnly:true});
      }
    }
  }
  const platformPanels=platforms.flatMap(p=>{
    const placement={origin:[0,0,p.deckZ-p.thickness/2],u:[1,0,0],v:[0,1,0],normal:[0,0,1],layer:'platforms'};
    const deck={id:`platform:${p.id}:deck`,layer:'platforms',shape:[p.contour],placement,thickness:p.thickness,timber:true,referenceOnly:true};
    const steps=p.steps.map(treadPanel);
    // Legacy roofs have no production placement for cold platform facets.
    const roofs=p.faces.filter(f=>!panels.some(s=>s.faceId===f.id)).map(f=>({id:`platform:${p.id}:roof:${f.id}`,layer:'platformRoof',shape:[f.polygon],placement:{origin:f.origin,u:f.u,v:f.v,normal:f.normal},thickness:10,referenceOnly:true}));
    return [...(p.deckEnabled===false?[]:[deck]),...steps,...roofs];
  });
  const platformFaceIds=new Set((assembly.platforms||[]).flatMap(p=>p.faces.map(f=>f.id)));
  const visible=item=>includePlatforms||!(platformFaceIds.has(item.faceId)||String(item.placement?.layer)==='roof'&&platformFaceIds.has(item.surfaceId));
  const foundation=foundationGeometry(report,project,includePlatforms);
  const concrete=[];
  const slab=assembly.slab,inside=assembly.insideSlab;
  const concretePanel=(id,layer,name,poly,top,thickness)=>({
    id,layer,visualName:name,materialKey:'concrete',referenceOnly:true,thickness,
    shape:poly.map(ring=>ring.map(([x,y])=>[x*1000,y*1000])),
    placement:{origin:[0,0,top-thickness/2],u:[1,0,0],v:[0,1,0],normal:[0,0,1],layer},
  });
  if (project.services.foundation && inside?.active && !project.services.sipFloor) {
    inside.geometry.forEach((poly,i)=>concrete.push(concretePanel('inside-slab-'+i,'floor',
      'Внутренняя стяжка B25 · '+inside.settings.thicknessMm+' мм',poly,slab?.active?inside.settings.thicknessMm:0,inside.settings.thicknessMm)));
  }
  if(project.services.foundation && slab?.active) {
    const top=bindingTopMm(project);
    concrete.push(concretePanel('base-slab','foundation','Фундаментная плита B25',
      [slab.slabPolygon.map(p=>[p.x,p.y])],top,slab.settings.thicknessMm));
  }
  const host=project.plan?.existingBuilding,hostPoints=host?.points||[],hostHeight=Number(host?.wallHeightMm)||0,hostBase=Number(host?.baseZMm)||0;
  const hostPanels=hostPoints.length>=3?hostPoints.map((a,i)=>{
    const b=hostPoints[(i+1)%hostPoints.length],dx=(b.x-a.x)*1000,dy=(b.y-a.y)*1000,length=Math.hypot(dx,dy);
    return length>1?{id:`existing:${host.id||'building'}:wall:${i}`,layer:'existingBuilding',referenceOnly:true,shape:[[[0,0],[length,0],[length,hostHeight||40],[0,hostHeight||40]]],placement:{origin:[a.x*1000,a.y*1000,hostBase],u:[dx/length,dy/length,0],v:[0,0,1],normal:[dy/length,-dx/length,0]},thickness:20}:null;
  }).filter(Boolean):[];
  // The parapet masks the edge boards only in the finished view. The
  // structural viewer must use the same uninterrupted axes as the cut list.
  const sceneBeams=beams.filter(visible).flatMap(item=>!fullRoofFrame&&displayContour&&['rafters','laths','counterLaths'].includes(item.layer)?clipFlatRoofBeam(item,displayContour):[item]);
  return {surfaces:report.surfaces,panels:[...concrete,...panels.filter(visible),...windowPanels,...(includeFinishes?finishScene(report,project,placements,{beams:sceneBeams,links,includeGableSamples}):[]),...coldRoofSurfaces,...roofSheetPanels,...flatSheetCover,...parapetPanels,...edgePanels,...boards.filter(visible),...platformPanels,...pileDisplay(foundation,project,pileView),...hostPanels],foundation,previews,blockers,beams:[...sceneBeams,...flatLathBeams,...drainBeams,...platforms.flatMap(p=>[...p.posts,...p.ties,...p.frameMembers,...p.stringers,...(p.railing?.members||[])])],bearingPoints,parapetRequirement,platforms,missing,world,roofBase,bases,placements};
}
