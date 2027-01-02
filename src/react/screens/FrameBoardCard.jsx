import {SlidersHorizontal,X} from 'lucide-react';
import {Mesh,MeshBasicMaterial,MeshStandardMaterial,LineSegments,LineBasicMaterial,Plane,Vector3,DoubleSide,GreaterDepth,FrontSide} from 'three';
import {boardVertices,fadeFrame} from './frame-board-focus.js';
import {sameFrameBoard} from '../calculations/frame-board-selection.js';
import '../styles/frame-board-card.css';

// Reuse the display geometry, leaving stock, exports and normal view colours intact.
// The clipping planes restrict the overlay to one confirmed cut or post ply.
export function highlightFrameBoard(viewer,board,focus=false){
  const overlays=[],revealed=[],points=[],targets=[];
  for(const [mesh,item] of viewer.frameItems){
    if(!sameFrameBoard(item,board.item))continue;
    // Shop stock also contains battens and stair stringers outside the frame preset.
    if(!mesh.visible&&!mesh.userData.structural){mesh.visible=true;revealed.push(mesh);}
    if(mesh.visible)targets.push(mesh);
  }
  // Reveal any extra parts before fading so their original depth buffer
  // cannot obscure the new highlight.
  if(!targets.length){viewer.boardCamera.clear();return;}
  const restore=focus?fadeFrame(viewer.meshes):null;
  for(const mesh of targets){
    mesh.updateWorldMatrix(true,false);
    const planes=[];
    for(const {axis,min,max} of board.clips){
      const normal=new Vector3(...axis);
      if(min!=null)planes.push(new Plane(normal.clone(),-min/1000).applyMatrix4(mesh.matrixWorld));
      if(max!=null)planes.push(new Plane(normal.negate(),max/1000).applyMatrix4(mesh.matrixWorld));
    }
    if(focus){
      for(const v of boardVertices(mesh,planes))points.push(v);
      // Draw the selected piece last, retaining its shaded faces and edges
      // even inside a multi-board package.
      const solid=new Mesh(mesh.geometry,new MeshStandardMaterial({
        color:0x009dd8,roughness:.8,transparent:true,side:DoubleSide,
        polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,clippingPlanes:planes
      }));
      solid.renderOrder=40;
      const outline=mesh.children.find(child=>child.isLineSegments);
      if(outline){
        const edges=new LineSegments(outline.geometry,new LineBasicMaterial({
          color:0x004c70,transparent:true,depthWrite:false,clippingPlanes:planes
        }));
        edges.renderOrder=41;
        solid.add(edges);overlays.push(edges);
      }
      mesh.add(solid);overlays.push(solid);
      continue;
    }
    const overlay=new Mesh(mesh.geometry,new MeshBasicMaterial({
      color:0x00baff,transparent:true,opacity:.9,side:DoubleSide,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,clippingPlanes:planes
    }));
    // Keep the run of the selected board legible behind posts and rafters.
    const hidden=new Mesh(mesh.geometry,new MeshBasicMaterial({
      color:0x00acff,transparent:true,opacity:.38,side:FrontSide,depthFunc:GreaterDepth,
      depthWrite:false,clippingPlanes:planes
    }));
    mesh.add(overlay,hidden);
    overlays.push(overlay,hidden);
  }
  viewer.renderer.localClippingEnabled=board.clips.length>0;
  if(focus)viewer.boardCamera.show(points);
  return ()=>{
    restore?.();
    viewer.renderer.localClippingEnabled=false;
    for(const mesh of revealed)mesh.visible=false;
    for(const mesh of overlays){mesh.removeFromParent();mesh.material.dispose();}
  };
}

const mm=value=>Math.round(value).toLocaleString('ru-RU')+' мм';
export default function FrameBoardCard({board,close,details,onOpenCut}){
  const {name,mark,bar,partId,profile,length,cutLength,status,ply,packageOnly}=board;
  const code=partId&&partId!==mark&&!partId.includes(':')&&partId.length<=22?partId:null;
  return <div role="status" aria-label="Выбранная доска" className={'frame-board-card'+(board.top?' at-top':'')}>
    <div className="frame-board-heading"><strong>{name}{ply?' · '+ply:''}</strong>
      {details&&<button type="button" onClick={details} aria-label="Параметры детали" title="Параметры детали"><SlidersHorizontal size={16}/></button>}
      <button type="button" onClick={close} aria-label="Снять выделение доски" title="Снять выделение"><X size={18}/></button>
    </div>
    <div className="frame-board-sizes">
      {profile&&<span aria-label={'Сечение '+profile+' мм'}><span className="frame-section-label">Сечение </span><b>{profile.replace(/[xх]/g,'×')} мм</b></span>}
      {length>0&&<span>Длина <b>{mm(length)}</b></span>}
      {cutLength>0&&Math.round(cutLength)!==Math.round(length)&&<span>Заготовка <b>{mm(cutLength)}</b></span>}
    </div>
    {mark&&<div className="frame-board-stock"><span>{packageOnly?'Пакет в раскрое':'Раскрой'} <b>{mark}</b></span>
      {code&&<span>{code}</span>}{bar&&<span>Хлыст <b>{bar}</b></span>}
      {onOpenCut&&partId&&<button type="button" className="board-cut-link" onClick={()=>onOpenCut(partId)}>В раскрой ↗</button>}</div>}
    {status&&<div className="frame-board-status">{status}</div>}
  </div>;
}
