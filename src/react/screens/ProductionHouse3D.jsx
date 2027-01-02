import {markStoreys,layerVisible} from '../calculations/scene-storeys.js';
import {frameLayerKeys,inStructuralFrame} from '../calculations/structural-frame-view.js';
import {frameBoardSelection,frameBoardById} from '../calculations/frame-board-selection.js';
import FrameBoardCard,{highlightFrameBoard} from './FrameBoardCard.jsx';
import {boardCamera} from './frame-board-focus.js';
import ModelLayers from '../components/ModelLayers.jsx';
import { modelIcons, toolIcons } from '../components/ProjectIcons.jsx';
import {OPAQUE_ROOF_LAYERS,panelDisplayAppearance} from '../calculations/roof-display-clearance.js';
import {dimensionLength,validDimensions} from '../planner/dimensions-3d.js';
import {drawDimensions3D,snapMeasurementPoint} from './dimensions-3d-render.js';
import '../styles/dimensions-3d.css';
import AllLayersCheckbox from '../components/AllLayersCheckbox.jsx';
import {toggleLayerGroup} from '../planner/plan-layer-visibility.js';
import {createPortal} from 'react-dom';
import {bakeBeamWorldGeometry} from '../calculations/beam-world-geometry.js';
import Production3DWarnings from './Production3DWarnings.jsx';
import { lazy, Suspense, memo, useEffect, useMemo, useRef, useState } from 'react';
const FrameInspection=lazy(()=>import('./FrameInspection.jsx'));
import * as THREE from 'three';
import {createMaterialTextures,panelMaterialKey} from './material-textures.js';
import {FINISH_LAYERS,activeMaterialRows,visualScope,openingVisualLinks} from '../calculations/finish-scene.js';
import '../styles/material-scope-3d.css';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { productionScene } from '../calculations/production-scene.js';
import { blockedSurfaceReasons, missingMainRoofReason, productionViewerWarnings } from '../calculations/production-diagnostics.js';
import { beamFrame } from '../calculations/beam-frame.js';
import {assemblyPlatformView} from '../calculations/platform-assembly.js';
import {planPointToThree,planDirectionToThree} from '../calculations/plan-3d-orientation.js';
import { Box,Frame,Scan,Layers,RotateCcw,Camera,Download,Ruler,X,Trash2 } from 'lucide-react';

const layers={blockers:'Ошибки раскроя',existingBuilding:'Существующее здание · справочно',foundation:'Фундамент',walls:'Стены',windows:'Окна',partitions:'Перегородки',gables:'Фронтоны',floor:'Пол',interfloor:'Межэтажное перекрытие',ceiling:'Потолок',roof:'SIP-крыша',roofSurface:'Плоскости холодных скатов',sheetCover:'Листовое покрытие плоской кровли',flatOsb:'Настил ОСБ',flatCsp:'Основание ЦСП',waterproofing:'Рулонная гидроизоляция',flashing:'Примыкание листовой кровли',parapet:'Парапет',drains:'Парапетные воронки · схема',rafters:'Стропила',mauerlat:'Мауэрлат',roofTimbers:'Конёк и ригели',laths:'Обрешётка',counterLaths:'Контробрешётка',supports:'Опоры',trussTemplates:'Фермы · эскиз',binding:'Обвязка',platforms:'Настил, ступени и стойки площадок',platformRoof:'Крыши площадок · схема'};
Object.assign(layers,FINISH_LAYERS,{piles:'Сваи · показано до 600 мм'});
layers.doors='Двери и ворота';
layers.portalB='Усиление прохода Б';
const isWallPlate = item => item.name === 'Мауэрлат' || item.material?.startsWith('Мауэрлат');
function sceneLayers(data) {
  const keys = new Set([...data.panels, ...data.previews, ...data.blockers].map(item => item.layer));
  for (const beam of data.beams) keys.add(isWallPlate(beam) ? 'mauerlat' : beam.layer);
  if (!keys.has('piles')&&data.foundation.some(p => !p.known)) keys.add('foundation');
  const result=Object.fromEntries(Object.entries(layers).filter(([id]) => keys.has(id)));
  if(data.bases.length>1)data.bases.forEach((_,i)=>{result['storey'+(i+1)]=(i+1)+' этаж';});
  return result;
}
const roofCoverLayers=['roofCover','roofMembrane','roofSurface','sheetCover','flatOsb','flatCsp','waterproofing','flashing','drains','laths','counterLaths'];
const vector=point=>new THREE.Vector3(...planPointToThree(point));
const direction=point=>new THREE.Vector3(...planDirectionToThree(point));

// A schematic screw flight in the shaft's local coordinates (metres).
// Its dimensions are for recognition only. The client mesh ends at grade.
function addPileFlight(mesh,item){
  const inner=item.flightDiameter/2000,outer=inner*2.7;
  const vertices=[],indices=[];
  for(let i=0;i<=36;i++){
    const angle=2*Math.PI*i/36,z=-item.thickness/2000+.1+.12*i/36;
    for(const radius of [inner,outer])vertices.push(radius*Math.cos(angle),radius*Math.sin(angle),z);
    const j=i*2;
    if(i)indices.push(j-2,j-1,j,j,j-1,j+1);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  mesh.add(new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:'#39464d',roughness:.7,side:THREE.DoubleSide})));
}
function beamGeometry(item,width,depth,length){
 if(item.layer==='rafters'&&item.bearingStatus==='geometry-only'&&item.bearingPoint&&item.bearingNotchMm>0){
  const frame=beamFrame(item.a,item.b,item.normal),delta=item.bearingPoint.map((value,index)=>value-item.a[index]);
  const seat=delta.reduce((sum,value,index)=>sum+value*frame.along[index],0)-length/2;
  const halfSeat=25,lo=Math.max(-length/2+1,seat-halfSeat),hi=Math.min(length/2-1,seat+halfSeat);
  if(hi>lo&&item.bearingNotchMm<=50){
   const base=item.endCutOutline||[[-length/2,-depth/2],[length/2,-depth/2],[length/2,depth/2],[-length/2,depth/2]];
   const shape=new THREE.Shape(),points=[base[0],base[1],base[2],[hi,depth/2],[hi,depth/2-item.bearingNotchMm],[lo,depth/2-item.bearingNotchMm],[lo,depth/2],base[3]];
   points.forEach(([y,z],index)=>index?shape.lineTo(y/1000,z/1000):shape.moveTo(y/1000,z/1000));shape.closePath();
   const geometry=new THREE.ExtrudeGeometry(shape,{depth:width/1000,bevelEnabled:false});
   geometry.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,1),new THREE.Vector3(1,0,0)));
   geometry.translate(-width/2000,0,0);return geometry;
  }
 }
 if(!item.endCutOutline)return new THREE.BoxGeometry(width/1000,length/1000,depth/1000);
 const vertices=[-width/2,width/2].flatMap(x=>item.endCutOutline.flatMap(([y,z])=>[x/1000,y/1000,z/1000]));
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 geometry.setIndex([0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]);geometry.computeVertexNormals();return geometry;
}
export default memo(function ProductionHouse3D({report,project,selected=[],boardId,onOpenCut,onBoardPick,compactBoard=false,onSelect,large=false,onExpand,controlsRef,captureRef,pan=false,initialZoom=1,planView=false,showRoofStructureByDefault=false,showBearingPoints=false,viewerPreferences,onViewerPreferencesChange,savedViewRef,onScreenshot,screenshotBusy=false,onDimensionsChange}) {
  const [scopeOpen,setScopeOpen]=useState(false),[picked,setPicked]=useState(null);
  const [measuring,setMeasuring]=useState(false),[points,setPoints]=useState([]),[dimensionsVisible,setDimensionsVisible]=useState(true);
  const measureRef=useRef(false);measureRef.current=measuring;
  const dimensions=validDimensions(project.dimensions3d);
  useEffect(()=>{setPoints([]);setMeasuring(false);},[project.meta?.projectNum]);
  const [board,setBoard]=useState(null);
  const [overview,setOverview]=useState(null);
  useEffect(()=>{const escape=e=>{if(e.key==='Escape'){setMeasuring(false);setPoints([]);setScopeOpen(false);setSpliceView(false);}};window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape);},[]);
  const host=useRef(null),api=useRef(null),selection=useRef(selected),callback=useRef(onSelect),internalView=useRef(null),view=savedViewRef||internalView;
  const [error,setError]=useState(''),[showLayers,setShowLayers]=useState(viewerPreferences?.showLayers||false),[hidden,setHidden]=useState(()=>viewerPreferences?.hidden?(viewerPreferences.materialLayersVersion===1?viewerPreferences.hidden:[...new Set([...viewerPreferences.hidden,'ceilingFinish','vaporBarrier','windBarrier','facadeInsulation','roofMembrane',...(viewerPreferences.hidden.includes('roofSurface')?['roofCover']:[])])]):[...(planView?['piles']:[]),'ceiling','ceilingFinish','vaporBarrier','windBarrier','facadeInsulation','roofMembrane','platformRoof',...roofCoverLayers.filter(layer=>layer!=='drains'&&(layer!=='roofCover'||showRoofStructureByDefault))]);
  const [display,setDisplay]=useState(viewerPreferences?.display||'solid');
  const [spliceView,setSpliceView]=useState(()=>boardId||compactBoard?'frame':false);
  const cutPick=useRef(null);cutPick.current=onBoardPick;
  const layout=report.assembly?.supportLayout;
  const headers=layout?.headers;
  const headerView=spliceView==='headers'&&!!headers?.length;
  const frameView=compactBoard||spliceView==='frame';
  const cutBoard=frameView&&!measuring&&(compactBoard||boardId)?board:null;
  const closeUp=!!cutBoard&&overview!==cutBoard;
  const cutBoardRef=useRef(null);cutBoardRef.current=cutBoard;
  const frameRef=useRef(false);frameRef.current=frameView;
  useEffect(()=>{if(!frameView||measuring)setBoard(null);},[frameView,measuring]);
  const [frameHidden,setFrameHidden]=useState([]);
  const toggleFrame=()=>{
    if(!frameView){
      setPicked(null);
      setFrameHidden(hidden.filter(key=>key==='piles'||key==='foundation'));
    }
    setSpliceView(frameView?false:'frame');
  };
  const [previousLayers,setPreviousLayers]=useState(null);
  const [inspect,setInspect]=useState(false);
  const [bearingsVisible,setBearingsVisible]=useState(viewerPreferences?.bearingsVisible??showBearingPoints);
  const [renderBusy,setRenderBusy]=useState(false),[renderStatus,setRenderStatus]=useState('');
  useEffect(()=>{if(!previousLayers)onViewerPreferencesChange?.({showLayers,hidden,display,bearingsVisible,materialLayersVersion:1});},[showLayers,hidden,display,bearingsVisible,onViewerPreferencesChange,previousLayers]);
  const fullRoofFrame=frameView&&report.assembly?.roofShape==='flat';
  const data=useMemo(()=>{
    const scene=productionScene(report,project,{includeFinishes:true,pileView:planView?'plan':'working',fullRoofFrame}),rows=activeMaterialRows(report);
    const links=openingVisualLinks(project);
    for(const item of scene.panels){
      if(planView&&item.pileDisplay)item.layer='piles';
      // Detail pieces follow the existing layer switches, including saved views.
      if(item.layer==='facadeTrim'||(item.layer==='roofCover'&&item.id.includes(':roof-end:')))item.layer='facadeFinish';
      if(item.layer==='ridgeCap'||item.layer==='roofEdgeTrim')item.layer='roofCover';
      if(!item.interiorDoor&&['windows','doors'].includes(item.layer)){
        const link=links.find(({opening:o})=>item.id.startsWith(`${o.type==='window'?'window':'door'}:${o.id}:`));
        if(link){item.estimateIds=link.estimateIds;item.visualName=link.opening.type==='window'?'Оконное изделие':item.visualName||'Входная дверь';}
      }
      if(item.layer==='sheetCover')item.estimateIds=rows.filter(l=>l.id==='roof:cover').map(l=>l.id);
      if(item.layer==='waterproofing')item.estimateIds=rows.filter(l=>l.section==='roof'&&/waterproof|flat.*membrane|flat.*bitumen/.test(l.id)).map(l=>l.id);
    }
    for(const beam of scene.beams)if(beam.portal)beam.layer='portalB';
    markStoreys(scene);
    return scene;
  },[report,project,planView,fullRoofFrame]);
  const linkedBoard=useMemo(()=>boardId?frameBoardById(report,[...data.panels,...data.beams],boardId):null,[data,report,boardId]);
  useEffect(()=>{
    if(!large||!boardId)return;
    const frame=requestAnimationFrame(()=>host.current?.closest('.production-3d')?.scrollIntoView({block:'start',behavior:'instant'}));
    return ()=>cancelAnimationFrame(frame);
  },[large,boardId]);
  useEffect(()=>{
    setBoard(linkedBoard);
    if(!linkedBoard)return;
    setSpliceView('frame');
    setFrameHidden(old=>old.filter(k=>k!==linkedBoard.item.layer&&k!==linkedBoard.item.storey&&!(k==='mauerlat'&&isWallPlate(linkedBoard.item))));
    setMeasuring(false);
    setPicked(null);
  },[linkedBoard,data]);
  const availableLayers = useMemo(() => sceneLayers(data), [data]);
  const frameKeys=useMemo(()=>frameLayerKeys(data),[data]);
  const menuLayers=frameView?Object.fromEntries(Object.entries(availableLayers).filter(([key])=>frameKeys.has(key))):availableLayers;
  const menuHidden=frameView?frameHidden:hidden;
  const changeLayers=frameView?setFrameHidden:setHidden;
  const layerKeys = Object.keys(menuLayers);
  function isolatePortal(){
    setSpliceView(false);
    const viewer=api.current;
    if(!viewer)return;
    const {camera,controls,meshes}=viewer;
    if(previousLayers){
      setHidden(previousLayers.hidden);
      setDisplay(previousLayers.display);
      camera.position.copy(previousLayers.position);
      controls.target.copy(previousLayers.target);
      setPreviousLayers(null);
    }else{
      const bounds=new THREE.Box3();
      for(const m of meshes)if(m.userData.layer==='portalB')bounds.expandByObject(m);
      if(bounds.isEmpty())return;
      setPreviousLayers({hidden,display,position:camera.position.clone(),target:controls.target.clone()});
      const size=bounds.getSize(new THREE.Vector3());
      bounds.getCenter(controls.target);
      controls.target.y-=.35;
      const distance=1.55*Math.max(size.y+1.5,(size.x+1.2)/camera.aspect);
      camera.position.copy(controls.target).addScaledVector(new THREE.Vector3(-.35,.24,-1).normalize(),distance);
      setHidden(layerKeys.filter(k=>!['portalB','piles','foundation','binding','roofTimbers','storey1','floor'].includes(k)));
      setDisplay('solid');
    }
    controls.update();
  }
  const materialItems = useMemo(() => [...data.panels, ...data.beams.filter(item => item.estimateIds)], [data]);
  const scopeRows=useMemo(()=>{const ids=new Set(materialItems.flatMap(item=>item.estimateIds||[]));return activeMaterialRows(report).map(row=>({...row,represented:ids.has(row.id)}));},[materialItems,report]);
  const pickedItem=useMemo(()=>materialItems.find(item=>item.id===picked),[materialItems,picked]);
  const pickedScope=pickedItem?visualScope(pickedItem,report):null;
  const showMaterial=row=>{setSpliceView(false);setScopeOpen(false);const items=materialItems.filter(item=>item.estimateIds?.includes(row.id));setHidden(old=>old.filter(key=>!items.some(item=>item.layer===key||item.storey===key)));setDisplay('solid');if(items[0]){setPicked(items[0].id);api.current?.focus(items[0].id);}};
  const blockedPreviews=useMemo(()=>[...new Set(data.previews.map(item=>item.surfaceId))].map(id=>({id,reasons:blockedSurfaceReasons(report,id)})),[data,report]);
  const roofWarning=useMemo(()=>missingMainRoofReason(report,project,data),[report,project,data]);
  const warnings=useMemo(()=>productionViewerWarnings({report,scene:data,blockedPreviews,roofWarning,error,project}),[report,data,blockedPreviews,roofWarning,error,project]);
  const hasColdRoofSurface=data.panels.some(item=>item.layer==='roofSurface');
  const taperedRoof=report.assembly.roofShape==='flat'&&project.settings.roof.flatSlopeMode==='tapered';
  const slopeLayers=[...new Set(data.panels.filter(item=>['sheetCover','waterproofing','flatOsb','flatCsp'].includes(item.layer)).map(item=>item.layer))];
  const foundation=useMemo(()=>assemblyPlatformView(report.assembly,report.settings.showPlatforms!==false),[report]);
  const currentKeys=new Set(data.panels.filter(item=>item.detailKey&&selected.includes(item.id)).map(item=>item.detailKey));
  selection.current=frameView?[]:currentKeys.size?[...selected,...data.panels.filter(item=>currentKeys.has(item.detailKey)).map(item=>item.id)]:selected;
  callback.current=onSelect;
  useEffect(()=>{
    const el=host.current;if(!el)return;let renderer;
    try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});}catch{setError('Браузер не поддерживает WebGL: интерактивный 3D недоступен. 2D-чертежи сохранены.');return;}
    setError('');renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setClearColor('#ffffff');el.appendChild(renderer.domElement);
    const scene=new THREE.Scene(),model=new THREE.Group();scene.add(model);const meshes=[],frameItems=new Map();
    const cutIds=new Set(report.members.filter(m=>!m.excluded).map(m=>m.id));
    const textures=createMaterialTextures(),surfaces=new Map(report.surfaces.map(s=>[s.id,s]));
    for(const item of [...data.panels,...data.previews,...data.blockers]){
      const shape=new THREE.Shape();item.shape[0].forEach(([x,y],i)=>i?shape.lineTo(x/1000,y/1000):shape.moveTo(x/1000,y/1000));shape.closePath();
      for(const ring of item.shape.slice(1)){const hole=new THREE.Path();ring.forEach(([x,y],i)=>i?hole.lineTo(x/1000,y/1000):hole.moveTo(x/1000,y/1000));hole.closePath();shape.holes.push(hole);}
      const geo=new THREE.ExtrudeGeometry(shape,{depth:item.thickness/1000,bevelEnabled:false});geo.translate(0,0,-item.thickness/2000);
      const referencePlane=item.referenceOnly&&['roofSurface','platformRoof'].includes(item.layer);
      const textureKey=panelMaterialKey(item,surfaces);
      const color=textureKey?item.visualColor||'#ffffff':item.visualColor||(item.blocker?'#ff2fab':item.windowGlass?'#81c8d3':item.windowFrame?'#e5ece9':item.layer==='existingBuilding'?'#94a3b8':item.layer==='foundation'?'#999':item.preview?'#e08c75':item.timber?'#ba9562':item.layer==='roof'?'#91adbf':item.layer==='sheetCover'?'#9aa8ad':item.layer==='waterproofing'?'#484c50':item.layer==='flashing'?'#87949a':item.layer==='flatCsp'?'#bab5a9':item.layer==='flatOsb'?'#b89668':item.layer==='parapet'?'#b8cfb2':'#c3d8b6'),material=new THREE.MeshStandardMaterial({color,side:THREE.DoubleSide,roughness:item.windowGlass?.2:item.windowFrame?.35:.85,metalness:item.windowGlass?.12:0,transparent:referencePlane||!!item.windowGlass||!!item.windowOpeningMark,opacity:referencePlane?0:item.windowGlass?.72:1,depthWrite:!referencePlane&&!item.windowOpeningMark});
      // Inset the depth of SIP panels so their flush timber edging stays visible.
      // No movement of the geometry, selection targets or exported dimensions.
      if(textureKey==='osb'||textureKey==='csp'){
        material.polygonOffset=true;
        material.polygonOffsetFactor=.04;
        material.polygonOffsetUnits=4;
      }
      if(OPAQUE_ROOF_LAYERS.includes(item.layer)){material.polygonOffset=true;material.polygonOffsetFactor=-1;material.polygonOffsetUnits=-1;}
      if(textureKey){material.map=textures.get(textureKey);if(!['osb','st15','c21','metalTile'].includes(textureKey)){material.bumpMap=material.map;material.bumpScale=.0008;}material.roughness=['st15','c21','metalTile','sectional','roller'].includes(textureKey)?.62:.9;}
      const mesh=new THREE.Mesh(geo,material),p=item.placement;mesh.matrix.makeBasis(direction(p.u),direction(p.v),direction(p.normal));mesh.matrix.setPosition(vector(p.origin));mesh.matrixAutoUpdate=false;mesh.userData={structural:inStructuralFrame(item),id:item.preview?item.surfaceId:item.id,layer:item.layer,storey:item.storey,color,render:{exportable:!item.preview&&!item.blocker,id:item.id,sourceRef:item.surfaceId||item.id,layer:item.layer,color,materialKey:textureKey,estimateIds:item.estimateIds||[],windowGlass:!!item.windowGlass,windowOpeningMark:!!item.windowOpeningMark,profile:item.profile||null,surface:{shape:item.shape,placement:item.placement,outer:item.layer==='walls'}}};
      if(item.blocker){mesh.material.transparent=true;mesh.material.opacity=.4;mesh.material.depthTest=false;mesh.renderOrder=25;}mesh.userData.panel=!item.timber&&!item.blocker;mesh.userData.preview=!!item.preview;mesh.userData.referencePlane=referencePlane;mesh.userData.windowGlass=!!item.windowGlass;mesh.userData.windowOpeningMark=!!item.windowOpeningMark;if(item.windowOpeningMark)mesh.renderOrder=20;else if(item.windowGlass)mesh.renderOrder=10;
      if(!item.windowOpeningMark)mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo,item.flightDiameter?25:1),new THREE.LineBasicMaterial({color:referencePlane?'#7d8790':'#253229'})));model.add(mesh);meshes.push(mesh);
      if(mesh.userData.structural&&!item.pileDisplay)frameItems.set(mesh,item);
      if(item.flightDiameter)addPileFlight(mesh,item);
      if(item.notchContours?.length){const vertices=[];for(const ring of item.notchContours)for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],z=item.notchFaceOffsetMm/1000+.001;vertices.push(a[0]/1000,a[1]/1000,z,b[0]/1000,b[1]/1000,z);}const contours=new THREE.BufferGeometry();contours.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));mesh.add(new THREE.LineSegments(contours,new THREE.LineBasicMaterial({color:'#666666'})));}
      if(item.id.endsWith(':deck')){const ring=item.shape[0],xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]),vertices=[],minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);for(let x=minX+145;x<maxX&&vertices.length<12000;x+=145)vertices.push(x/1000,minY/1000,item.thickness/2000+.001,x/1000,maxY/1000,item.thickness/2000+.001);const lines=new THREE.BufferGeometry();lines.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));mesh.add(new THREE.LineSegments(lines,new THREE.LineBasicMaterial({color:'#735838'})));}
    }
    for(const item of data.beams){const frame=beamFrame(item.a,item.b,item.normal),profile=String(item.profile).split(/[×xх]/).map(Number);if(!frame||!profile.every(n=>n>0))continue;const mauerlat=isWallPlate(item),[width,depth]=item.flat?[profile[1],profile[0]]:profile,color=item.roofJunctionSketch?'#437394':mauerlat?'#267248':item.layer==='drains'?'#667781':'#fff8ed',mesh=new THREE.Mesh(beamGeometry(item,width,depth||width,frame.length),new THREE.MeshStandardMaterial({color,map:textures.get(item.layer==='drains'?'steel':'timber'),roughness:.85}));mesh.matrix.makeBasis(direction(frame.across),direction(frame.along),direction(frame.depth));mesh.matrix.setPosition(vector(item.a.map((n,i)=>(n+item.b[i])/2)));if(item.layer==='rafters'){if(!bakeBeamWorldGeometry(mesh.geometry,mesh.matrix)){mesh.geometry.dispose();mesh.material.dispose();setError('Не удалось построить одну из стропил: некорректные координаты 3D.');continue;}mesh.matrix.identity();}mesh.matrixAutoUpdate=false;mesh.userData={structural:inStructuralFrame(item),id:item.id,layer:item.layer,storey:item.storey,color,render:{exportable:!item.lathPreview&&!item.roofJunctionSketch&&!(item.referenceOnly&&item.roofMemberKind),id:item.id,sourceRef:item.id,layer:item.layer,color,profile:item.profile||null}};model.add(mesh);meshes.push(mesh);
      if(mesh.userData.structural||cutIds.has(item.id))frameItems.set(mesh,item);
      if(mauerlat){mesh.userData.layer='mauerlat';mesh.userData.render.layer='mauerlat';}
    }

    for(const joint of layout?.axes||[]){
      const marker=new THREE.Mesh(new THREE.SphereGeometry(.125,16,12),
        new THREE.MeshBasicMaterial({color:'#fd5505',depthTest:false}));
      marker.position.copy(vector(joint.axis));
      marker.userData={id:joint.id,layer:'supports',color:'#fd5505',spliceMark:true,bearing:true,render:{exportable:false}};
      marker.renderOrder=5;
      marker.visible=false;
      model.add(marker);
      meshes.push(marker);
    }
    for(const m of meshes.filter(m=>!m.userData.panel&&!m.userData.bearing))if(!m.children.length)m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry),new THREE.LineBasicMaterial({color:'#493921'})));
    const rendered=new Set(data.panels.filter(item=>item.pileDisplay).map(item=>item.id));
    for(const p of data.foundation.filter(p=>!p.known&&!rendered.has(p.id))){const marker=new THREE.Mesh(new THREE.SphereGeometry(.06,8,6),new THREE.MeshStandardMaterial({color:'#777',roughness:1}));marker.position.copy(vector(p.axis));marker.userData={id:p.id,layer:'foundation',color:'#777',render:{exportable:false}};model.add(marker);meshes.push(marker);}
    scene.add(new THREE.HemisphereLight(0xffffff,0x8a9c85,2));const light=new THREE.DirectionalLight(0xffffff,2);light.position.set(10,20,15);scene.add(light);
    const box=new THREE.Box3().setFromObject(model),center=box.isEmpty()?new THREE.Vector3():box.getCenter(new THREE.Vector3()),span=box.isEmpty()?5:Math.max(...box.getSize(new THREE.Vector3()).toArray(),1);
    const camera=new THREE.PerspectiveCamera(42,1,Math.max(.02,Math.min(.1,span/100)),span*30),controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.minDistance=.15;controls.maxDistance=span*8;
    // Manual placement matrices have not yet been propagated by the first render.
    // Project each member's bounds, so empty corners of the site don't shrink the preview.
    const preview=compactBoard||planView||large||el.closest('.eft-mobile-model, .estimate-3d-dialog');
    const axis=new THREE.Vector3(1,.85,1).normalize();
    const right=new THREE.Vector3().crossVectors(camera.up,axis).normalize();
    const up=new THREE.Vector3().crossVectors(axis,right);
    const slope=Math.tan(camera.fov*Math.PI/360)*.88;
    const projected=[];
    let autoFit=!!preview&&(!view.current||view.current.fitted===true);
    if(preview){
      model.updateMatrixWorld(true);
      const visibleBox=new THREE.Box3();
      const visible=meshes.filter(m=>layerVisible(m.userData,hidden)&&!m.userData.referencePlane&&!m.userData.spliceMark);
      for(const m of visible)visibleBox.expandByObject(m);
      if(!visibleBox.isEmpty())visibleBox.getCenter(center);
      for(const m of visible){
        if(!m.geometry.boundingBox)m.geometry.computeBoundingBox();
        const {min,max}=m.geometry.boundingBox;
        for(let i=0;i<8;i++){
          const corner=new THREE.Vector3(i&1?max.x:min.x,i&2?max.y:min.y,i&4?max.z:min.z)
            .applyMatrix4(m.matrixWorld).sub(center);
          projected.push([corner.dot(axis),Math.abs(corner.dot(right))/slope,Math.abs(corner.dot(up))/slope]);
        }
      }
      controls.addEventListener('start',()=>{autoFit=false;});
    }
    const cameraFocus=boardCamera(camera,controls,center,()=>{
      const card=el.querySelector('.frame-board-card');
      const toggle=el.querySelector('.board-focus-toggle');
      const height=Math.max(1,el.clientHeight);
      return {bottom:card?(card.offsetHeight+14)/height:0,top:toggle?(toggle.offsetHeight+13)/height:0};
    });
    const overviewPose=()=>{
      if(projected.length){
        let distance=0;
        for(const [depth,x,y] of projected)distance=Math.max(distance,depth+Math.max(x/camera.aspect,y));
        return {position:center.clone().addScaledVector(axis,distance),target:center};
      }
      const distance=span*initialZoom/Math.max(.05,Math.min(1,camera.aspect));
      return {position:center.clone().add(new THREE.Vector3(distance,distance*.85,distance)),target:center};
    };
    const reset=()=>{
      cameraFocus.reset();
      if(cutBoardRef.current)setOverview(cutBoardRef.current);
      const full=overviewPose();
      camera.position.copy(full.position);controls.target.copy(full.target);controls.update();
    };
    reset();if(view.current){camera.position.copy(view.current.position);controls.target.copy(view.current.target);controls.update();}
    const ray=new THREE.Raycaster(),mouse=new THREE.Vector2();let start;
    const down=e=>{start=e.button===0&&e.isPrimary?[e.clientX,e.clientY]:null;};
    const moved=e=>{if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>(e.pointerType==='touch'?8:4))start=null;};
    const cancel=()=>{start=null;};
    const pick=e=>{
      moved(e);
      if(e.button!==0||!start)return;
      start=null;
      const b=renderer.domElement.getBoundingClientRect();
      const y=(e.clientY-b.top)/b.height;
      mouse.set((e.clientX-b.left)/b.width*2-1,1-2*y);
      ray.setFromCamera(mouse,camera);
      const hit=ray.intersectObjects(meshes.filter(m=>m.visible&&m.userData.id&&(!measureRef.current||(!m.userData.referencePlane&&!m.userData.windowOpeningMark&&!m.userData.preview&&m.userData.layer!=='blockers'))),false)[0];
      if(measureRef.current){
        if(!hit)return;
        const point=snapMeasurementPoint(hit,camera,b,e.clientX,e.clientY);
        setPoints(old=>old.length===1?[old[0],point]:[point]);
        return;
      }
      if(frameRef.current){
        const item=hit&&frameItems.get(hit.object);
        if(!item){if(!cutPick.current)setBoard(null);if(!hit)return;}
        else{
          const point=hit.object.worldToLocal(hit.point.clone()).multiplyScalar(1000).toArray();
          const pickedBoard=frameBoardSelection(report,item,point);
          if(cutPick.current){
            if(pickedBoard.partId)cutPick.current(pickedBoard.partId);
            return;
          }
          el.focus({preventScroll:true});
          setBoard({...pickedBoard,item,top:y>.5});
          return;
        }
      }
      if(hit){setPicked(hit.object.userData.id);callback.current?.(hit.object.userData.id);}
    };
    const handlers={pointerdown:down,pointermove:moved,pointerup:pick,pointercancel:cancel};
    for(const [type,fn] of Object.entries(handlers))renderer.domElement.addEventListener(type,fn);
    let canvasWidth=0,canvasHeight=0;
    const resize=()=>{
      if(el.closest('.plan-3d-preview.is-resizing'))return;
      const nextWidth=el.clientWidth,nextHeight=el.clientHeight;
      if(nextWidth<1||nextHeight<1||(nextWidth===canvasWidth&&nextHeight===canvasHeight))return;
      const priorAspect=canvasWidth?camera.aspect:view.current?.aspect;
      canvasWidth=nextWidth;canvasHeight=nextHeight;
      renderer.setSize(nextWidth,nextHeight,false);
      camera.aspect=nextWidth/nextHeight;
      camera.updateProjectionMatrix();
      if(cameraFocus.resize())return;
      if(autoFit||!view.current)reset();
      else if(preview&&priorAspect&&priorAspect!==camera.aspect){
        // Keep the user's orbit and relative zoom when the split view narrows.
        const scale=Math.min(1,priorAspect)/Math.min(1,camera.aspect);
        camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target);
        controls.update();
      }
    };
    const observer=new ResizeObserver(resize);observer.observe(el);el.addEventListener('eft-3d-resize-end',resize);resize();
    const captureRenderPreview=(resolution=1600)=>{
      const saved=meshes.map(mesh=>({mesh,visible:mesh.visible,color:mesh.material.color?.clone(),transparent:mesh.material.transparent,opacity:mesh.material.opacity,depthWrite:mesh.material.depthWrite,children:mesh.children.map(child=>[child,child.visible])})),size=renderer.getSize(new THREE.Vector2()),ratio=renderer.getPixelRatio();
      try{
        for(const entry of saved){const {mesh}=entry,meta=mesh.userData.render;mesh.visible=!!meta?.exportable&&(entry.visible||!FINISH_LAYERS[meta.layer]);mesh.children.forEach(child=>child.visible=false);if(meta?.exportable){mesh.material.color?.set(meta.color||mesh.userData.color);mesh.material.transparent=!!meta.windowGlass||!!meta.windowOpeningMark;mesh.material.opacity=meta.windowGlass?.72:1;mesh.material.depthWrite=!meta.windowOpeningMark;}}
        const scale=Math.max(1,Math.min(resolution/Math.max(1,Math.min(size.x,size.y)),4096/Math.max(size.x,size.y),Math.sqrt(6000000/(size.x*size.y))));renderer.setPixelRatio(1);renderer.setSize(Math.round(size.x*scale),Math.round(size.y*scale),false);renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png');
      }finally{for(const entry of saved){const {mesh}=entry;mesh.visible=entry.visible;if(entry.color)mesh.material.color.copy(entry.color);mesh.material.transparent=entry.transparent;mesh.material.opacity=entry.opacity;mesh.material.depthWrite=entry.depthWrite;entry.children.forEach(([child,visible])=>child.visible=visible);}renderer.setSize(size.x,size.y,false);renderer.setPixelRatio(ratio);renderer.render(scene,camera);}
    };
    api.current={scene,meshes,renderer,frameItems,reset,controls,camera,boardCamera:cameraFocus,overviewPose,captureRenderPreview,focus:id=>{
      const mesh=meshes.find(item=>item.userData.id===id);if(!mesh)return;
      mesh.visible=true;mesh.updateWorldMatrix(true,false);
      const box=new THREE.Box3().setFromObject(mesh),center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3()).length();
      const exterior=['facadeFinish','windBarrier','facadeInsulation','plinthFinish'].includes(mesh.userData.layer)&&mesh.userData.render?.surface?.placement?.normal;
      const offset=(exterior?direction(exterior):camera.position.clone().sub(controls.target).normalize()).multiplyScalar(Math.max(1.5,size*1.8));camera.position.copy(center).add(offset);controls.target.copy(center);controls.update();
    }};if(controlsRef)controlsRef.current={reset,zoom:factor=>{camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);controls.update();}};
    if(captureRef)captureRef.current={
      ready:textures.ready,
      setView:angle=>{const positions={iso:[1,.85,1],front:[0,.55,1],back:[0,.55,-1],left:[-1,.55,0],right:[1,.55,0],top:[0,1,.001]};const direction=positions[angle]||positions.iso;const distance=span*initialZoom/Math.max(.05,Math.min(1,camera.aspect));camera.position.copy(center).add(new THREE.Vector3(...direction).normalize().multiplyScalar(distance*1.7));controls.target.copy(center);controls.update();},
      capture:(resolution=0)=>{
        controls.update();
        if(!resolution){renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png');}
        const size=renderer.getSize(new THREE.Vector2()),ratio=renderer.getPixelRatio();
        const scale=Math.max(1,Math.min(resolution/Math.max(1,Math.min(size.x,size.y)),4096/Math.max(size.x,size.y),Math.sqrt(6000000/(size.x*size.y))));
        try{renderer.setPixelRatio(1);renderer.setSize(Math.round(size.x*scale),Math.round(size.y*scale),false);renderer.render(scene,camera);return renderer.domElement.toDataURL('image/png');}
        finally{renderer.setSize(size.x,size.y,false);renderer.setPixelRatio(ratio);renderer.render(scene,camera);}
      },
    };
    let frame;const animate=()=>{frame=requestAnimationFrame(animate);if(el.clientWidth<1||el.clientHeight<1)return;cameraFocus.update(performance.now());controls.update();view.current={position:camera.position.clone(),target:controls.target.clone(),aspect:camera.aspect,fitted:autoFit};for(const mesh of meshes)mesh.material.color.set(selection.current.includes(mesh.userData.id)?'#17734b':mesh.userData.focusColor||mesh.userData.color);renderer.render(scene,camera);};animate();
    return()=>{cancelAnimationFrame(frame);observer.disconnect();el.removeEventListener('eft-3d-resize-end',resize);cameraFocus.dispose();controls.dispose();for(const [type,fn] of Object.entries(handlers))renderer.domElement.removeEventListener(type,fn);scene.traverse(n=>{n.geometry?.dispose();if(n.material)(Array.isArray(n.material)?n.material:[n.material]).forEach(m=>m.dispose());});textures.dispose();renderer.dispose();renderer.domElement.remove();api.current=null;if(captureRef)captureRef.current=null;};
  },[data,foundation,controlsRef,captureRef,initialZoom,layout,planView,large]);
  useEffect(()=>{const current=api.current;if(!current)return;const group=drawDimensions3D(dimensionsVisible?dimensions:[],points);current.scene.add(group);return()=>{current.scene.remove(group);group.traverse(n=>{n.geometry?.dispose();n.material?.map?.dispose();n.material?.dispose();});};},[project.dimensions3d,dimensionsVisible,points,data]);
  useEffect(()=>{
    const focused=spliceView===true&&layout?.axes?.length;
    const headerMarks=new Set(headers?.flatMap(h=>h.marks));
    const context=new Set();
    if(headerView){
      for(const h of headers){
        context.add(h.member);
        const wall=report.surfaces.find(s=>s.exterior&&s.openings?.some(o=>o.id===h.openingId));
        const opening=wall?.openings.find(o=>o.id===h.openingId);
        if(!opening)continue;
        const head=Number(opening.sill)+opening.height;
        const left=opening.x-h.bearing,right=opening.x+opening.width+h.bearing;
        // Show the actual SIP above the header and the framing at both seats.
        // A bare header would appear suspended below the ceiling connector.
        for(const p of report.parts){
          if(p.surfaceId===wall.id&&p.y>=head&&p.x<opening.x+opening.width&&p.x+p.width>opening.x)context.add(p.id);
        }
        for(const m of report.members){
          if(m.excluded||m.surfaceId!==wall.id||!m.a||!m.b)continue;
          const x=Math.min(m.a[0],m.b[0]),end=Math.max(m.a[0],m.b[0]);
          if(x>=left-1&&end<=right+1)context.add(m.id);
        }
      }
      for(const axis of layout.axes)if(context.has(axis.id))context.add(axis.stud);
      for(const p of layout.parts)if(p.group==='ПТ')context.add(p.id);
    }
    const ids=new Set(layout?.axes.flatMap(j=>[j.id,j.stud]));
    for(const m of api.current?.meshes||[]){
      const {id,layer,spliceMark}=m.userData;
      m.userData.focusColor=(focused||headerView||frameView)&&headerMarks.has(id)?'#ff8100':headerView&&context.has(id)&&!m.userData.panel?'#18b695':focused&&!spliceMark?(ids.has(id)||id?.startsWith?.('ОП-')?'#18b695':null):null;
      m.visible=spliceMark?!!focused:frameView?!!m.userData.structural&&layerVisible(m.userData,frameHidden):headerView?headerMarks.has(id)||context.has(id)||layer==='binding'||(['windows','doors'].includes(layer)&&headers.some(h=>id?.startsWith('window:'+h.openingId+':')||id?.startsWith('door:'+h.openingId+':'))):focused?ids.has(id)||layer==='binding'||layer==='supports':
        layerVisible(m.userData,hidden)&&!(display==='frame'&&m.userData.panel&&m.userData.layer!=='windows')&&(!m.userData.bearing||bearingsVisible);if(m.userData.panel){Object.assign(m.material,panelDisplayAppearance({layer:m.userData.layer,referencePlane:m.userData.referencePlane,windowGlass:m.userData.windowGlass,windowOpeningMark:m.userData.windowOpeningMark,display}));m.material.needsUpdate=true;}}},[hidden,display,data,bearingsVisible,spliceView,layout,headerView,headers,report,frameView,frameHidden]);
  useEffect(()=>{if(api.current){api.current.controls.mouseButtons.LEFT=THREE.MOUSE.ROTATE;api.current.controls.mouseButtons.MIDDLE=THREE.MOUSE.PAN;api.current.controls.mouseButtons.RIGHT=THREE.MOUSE.PAN;}},[data]);
  useEffect(()=>{
    if(!api.current)return;
    if(!closeUp)api.current.boardCamera.clear(api.current.overviewPose,!!cutBoard);
    if(!frameView||!board||measuring)return;
    if(!layerVisible({...board.item,layer:isWallPlate(board.item)?'mauerlat':board.item.layer},frameHidden)){
      setBoard(null);
      return;
    }
    return highlightFrameBoard(api.current,board,closeUp);
  },[board,data,frameView,frameHidden,measuring,closeUp,large]);
  const makeRenderPackage=async()=>{
    if(renderBusy)return;const source=api.current;if(!source){setRenderStatus('3D-модель ещё загружается.');return;}
    setRenderBusy(true);setRenderStatus('Готовлю GLB, контрольный снимок и манифест…');
    try{const snapshot=structuredClone(project),previewDataUrl=source.captureRenderPreview(1600),[{exportThreeRenderPackage},{deliverRenderPackage}]=await Promise.all([import('../export/render-package-three.js'),import('../export/render-package.js')]),result=await exportThreeRenderPackage({project:snapshot,meshes:source.meshes,camera:source.camera,target:source.controls.target.clone(),previewDataUrl,missingGeometry:data.missing});const delivery=await deliverRenderPackage(result.file);setRenderStatus(delivery==='cancelled'?`Пакет ${result.file.name} подготовлен; передача отменена.`:delivery==='shared'?`Пакет ${result.file.name} передан в меню «Поделиться».`:`Пакет ${result.file.name} скачан.`);}
    catch(error){setRenderStatus(`Пакет не создан: ${error.message}`);}finally{setRenderBusy(false);}
  };
  return <section className={`production-3d ${large?'is-large':''}`} aria-label="Интерактивный 3D домокомплекта">
    {inspect&&<Suspense fallback={<small>Проверяю узлы…</small>}><FrameInspection source={api} report={report} scene={data} close={()=>setInspect(false)}/></Suspense>}
    {boardId&&!linkedBoard&&<small role="status">Для этой позиции нет отдельной геометрии в 3D</small>}
    <div className="production-3d-toolbar">
      {frameKeys.size>0&&<button type="button" className="quick-structural-frame" aria-label="Силовой каркас" title={frameView?'Вернуть прежние слои':'Силовой каркас · без обшивки и отделки'} aria-pressed={frameView} onClick={toggleFrame}><Frame size={20}/><span>Силовой каркас</span></button>}
      {layout?.axes?.length>0&&<button type="button" aria-pressed={spliceView===true} title="Оранжевые точки — расчётные места стыков. Требуется согласование узлов" onClick={()=>setSpliceView(spliceView!==true)}>{spliceView===true?'Вернуть вид':'Стыки · '+layout.axes.length}</button>}{headers?.length>0&&<button type="button" aria-pressed={headerView} onClick={()=>setSpliceView(headerView?false:'headers')}>{headerView?'Вернуть вид':'Перемычки · '+new Set(headers.map(h=>h.openingId)).size}</button>}
      {headerView&&<small role="status">Оранжевым выделены перемычки · предварительно</small>}
      {spliceView===true&&layout?.axes?.length>0&&<small role="status">Оранжевые точки · предварительные стыки</small>}<button type="button" className="frame-inspect-open" aria-label="Проверка узлов каркаса" title="Проверка опор и стыков" onClick={()=>setInspect(true)}>Узлы</button><button type="button" aria-label="Измерить в 3D" aria-pressed={measuring} onClick={()=>{setMeasuring(!measuring);setPoints([]);}}><toolIcons.dimension size={26}/></button>{(availableLayers.portalB||previousLayers)&&<button type="button" aria-pressed={!!previousLayers} onClick={isolatePortal}>{previousLayers?"Вернуть слои":"Усиление Б"}</button>}<AllLayersCheckbox compact label="Все слои 3D" count={layerKeys.filter(key=>!menuHidden.includes(key)).length} total={layerKeys.length} onChange={visible=>changeLayers(old=>toggleLayerGroup(old,layerKeys,visible))}/><div className="production-3d-layer-menu"><button type="button" aria-label="Слои 3D" aria-expanded={showLayers} onClick={()=>setShowLayers(!showLayers)}><modelIcons.layers size={28}/></button>{showLayers&&<ModelLayers layers={menuLayers} hidden={menuHidden} setHidden={changeLayers} display={frameView?'structure':display} setDisplay={mode=>{setSpliceView(false);setDisplay(mode);}} close={()=>setShowLayers(false)}>
      {frameKeys.size>0&&<label><Frame size={18}/>Силовой каркас<input type="checkbox" checked={frameView} onChange={toggleFrame}/></label>}
      {scopeRows.length > 0 && <button type="button" className="layer-materials" onClick={()=>{setShowLayers(false);setScopeOpen(true);}}>Сверить материалы со сметой</button>}
      {!frameView&&hasColdRoofSurface && availableLayers.rafters?<label title="Показать стропила без покрытия и обрешётки"><input type="checkbox" checked={hidden.includes('roofSurface')} onChange={()=>setHidden(old=>old.includes('roofSurface')?old.filter(layer=>!roofCoverLayers.includes(layer)||!availableLayers[layer]):[...new Set([...old,...roofCoverLayers.filter(id=>availableLayers[id])])])}/><span>Стропильный каркас без покрытия</span></label>:null}</ModelLayers>}</div><span className="production-blocked-legend" title="Красные поверхности показывают контур, для которого раскрой заблокирован. Причина — в списке предупреждений.">{blockedPreviews.length?'Красный — раскрой заблокирован':''}</span>{taperedRoof&&slopeLayers.length&&(display==='frame'||slopeLayers.every(layer=>hidden.includes(layer)))?<button type="button" title="Разуклонка находится над горизонтальным SIP-основанием. Показать наклонное покрытие; конструкция и цены не изменятся." onClick={()=>{setHidden(old=>old.filter(layer=>!slopeLayers.includes(layer)));setDisplay('solid');}}>Показать уклон кровли</button>:null}<Production3DWarnings warnings={warnings} onOpen={()=>setShowLayers(false)} onFocus={id=>{setHidden(old=>old.filter(layer=>layer!=='blockers'));api.current?.focus(id);}}/><button aria-label="Сбросить 3D вид" title="Сбросить 3D вид" onClick={()=>api.current?.reset()}><RotateCcw size={18}/></button>{onScreenshot?<button type="button" aria-label="Сохранить квадратный снимок 3D" title="Квадратный снимок → Файлы / Скриншоты" disabled={screenshotBusy} onClick={onScreenshot}><Camera size={18}/></button>:null}<button type="button" className="render-package-button" aria-label="Пакет для рендера" title="Скачать ZIP: GLB, проект, render.json и PNG" disabled={renderBusy} onClick={makeRenderPackage}><Download size={18}/><span>{renderBusy?'Готовлю…':'Пакет для рендера'}</span></button>{onExpand?<button onClick={onExpand}>Крупнее</button>:null}</div>
    {scopeOpen?createPortal(<div className="material-scope-backdrop" onClick={e=>{if(e.target===e.currentTarget)setScopeOpen(false);}}><div className="material-scope-panel" role="dialog" aria-modal="true" aria-label="Материалы и смета 3D"><div className="material-scope-heading"><strong>Материалы и смета</strong><button type="button" autoFocus aria-label="Закрыть материалы и смету" onClick={()=>setScopeOpen(false)}><X size={20}/></button></div><p>Слои отделки и плёнок можно включать отдельно в «Слои 3D». Нажмите материал, чтобы найти его на модели. Это количество по всей строке сметы, а не на одной поверхности.</p><div className="material-scope-list">{scopeRows.filter(row=>row.represented).map(row=><button key={row.id} type="button" onClick={()=>showMaterial(row)}><span>✓ {row.name}</span><span>{Number(row.qty).toLocaleString('ru-RU')} {row.unit} · {Number(row.price).toLocaleString('ru-RU')} ₽/{row.unit}{!Number(row.price)?' · цена не задана':''}</span></button>)}</div><details><summary>Другие материалы сметы без привязки к поверхности ({scopeRows.filter(row=>!row.represented).length})</summary><p>Здесь также крепёж и конструктив. Наличие в списке не означает отсутствия в 3D; для этих позиций пока нет прямой связи «поверхность — строка».</p>{scopeRows.filter(row=>!row.represented).map(row=><div key={row.id}>{row.name} · {Number(row.qty).toLocaleString('ru-RU')} {row.unit}</div>)}</details></div></div>,document.body):null}
    {!frameView&&pickedItem?.estimateIds?<div className="material-scope-picked" role="status"><button type="button" aria-label="Закрыть сведения о материале" onClick={()=>setPicked(null)}><X size={16}/></button><strong>{pickedItem.visualName||layers[pickedItem.layer]}</strong><span>{pickedItem.length>0?'Длина '+Math.round(pickedItem.length).toLocaleString('ru-RU')+' мм · ':''}{pickedScope.status==='included'?'Включено в смету':'Нет активной строки сметы'}</span>{pickedScope.rows.map(row=><small key={row.id}>{row.name} · {Number(row.qty).toLocaleString('ru-RU')} {row.unit} по проекту{!Number(row.price)?' · цена не задана':''}</small>)}{pickedItem.visualNote?<small>{pickedItem.visualNote}</small>:null}</div>:null}
    {(measuring||dimensions.length>0)?<div className="dimensions-3d-controls">
      {measuring?<><span role="status">{points.length===0?'Выберите первую точку на модели':points.length===1?'Выберите вторую точку на модели':`Расстояние: ${dimensionLength(points).toLocaleString('ru-RU')} мм`}</span>{points.length===2&&onDimensionsChange?<button type="button" onClick={()=>{onDimensionsChange([...dimensions,{id:crypto.randomUUID(),a:points[0],b:points[1]}]);setPoints([]);}}>Оставить размер</button>:null}<button type="button" aria-label="Завершить измерение" onClick={()=>{setMeasuring(false);setPoints([]);}}><X size={18}/></button><small>Касание — точка; потяните, чтобы повернуть. Углы притягиваются в пределах 16 пикселей. Esc — выход.</small></>:null}
      {dimensions.length?<details><summary>Размеры 3D ({dimensions.length})</summary><label><input type="checkbox" checked={dimensionsVisible} onChange={e=>setDimensionsVisible(e.target.checked)}/>Показывать размеры</label>{dimensions.map((d,i)=><div key={d.id}><span>{i+1}. {dimensionLength([d.a,d.b]).toLocaleString('ru-RU')} мм</span>{onDimensionsChange?<label>Вынос, мм<input key={`${d.id}-${d.offsetM??.35}`} aria-label={`Вынос размера ${i+1}, мм`} type="number" min="50" max="5000" step="50" defaultValue={Math.round((d.offsetM??.35)*1000)} onBlur={e=>{const value=Number(e.target.value);if(Number.isFinite(value)&&value>=50&&value<=5000)onDimensionsChange(dimensions.map(item=>item.id===d.id?{...item,offsetM:value/1000}:item));else e.target.value=String(Math.round((d.offsetM??.35)*1000));}}/></label>:null}{onDimensionsChange?<button type="button" aria-label={`Удалить размер ${i+1}`} onClick={()=>onDimensionsChange(dimensions.filter(item=>item.id!==d.id))}><Trash2 size={16}/></button>:null}</div>)}</details>:null}
    </div>:null}
    <div ref={host} style={{position:"relative"}} className="production-3d-canvas" role="group" tabIndex={-1}
      onKeyDown={e=>{if(board&&e.key==='Escape'){e.stopPropagation();e.preventDefault();setBoard(null);}}}
      aria-label="Объёмный дом: левая кнопка вращает, средняя и правая перемещают, колесо приближает">
      {cutBoard&&<button type="button" className="board-focus-toggle"
        onClick={()=>setOverview(closeUp?cutBoard:null)}>
        {closeUp?<Box size={16}/>:<Scan size={16}/>}{closeUp?'Весь каркас':'К доске'}
      </button>}
      {!compactBoard&&frameView&&board&&!measuring&&<FrameBoardCard board={cutBoard?{...board,top:false}:board} onOpenCut={onOpenCut} close={()=>setBoard(null)}
        details={onSelect?()=>onSelect(board.sourceId):null}/>}
    </div>{renderStatus?<small className="render-package-status" role="status">{renderStatus}</small>:null}

    {data.panels.some(p=>p.notchContours?.length)?<small>Контуры врезок с неуказанной глубиной показаны линиями на доске. Вырез в 3D строится по заданной проектной глубине.</small>:null}
    {data.platforms.length?<small>Терраса и крыльцо: настил 45×145, ступени и стойки — схема по плану. Отметка настила по умолчанию — уровень пола дома; лаги, косоуры, опирание и узлы требуют проекта. Схематические элементы не создают повторный заказ.</small>:null}
    {project.plan?.existingBuilding?<small>Серым показан справочный контур существующего здания. При неизвестной высоте стены показаны низким контуром. В материалы и смету существующее здание не входит.</small>:null}

  </section>;
});
