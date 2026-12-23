import {synchronizeWallThickness} from '../state/wall-thickness.js';
import {rebuildWallRooms} from './wall-layout.js';
import {uid} from '../utils/format.js';

const families={
  cut:['50x100','50x150','50x200'],
  planed:['45x95','45x145','45x195'],
};
const normalize=p=>String(p||'').replace(/[х×]/g,'x');
export const boardFamily=profile=>families.planed.includes(normalize(profile))?'planed':'cut';
export function roleProfile(profile,bearing){
  return families[boardFamily(profile)][bearing?1:0];
}
function eachBoard(project,fn){
  const sip=project.settings.sip;
  fn(sip,'partitionFrameSection');
  for(const plan of [project.plan,...(project.upperFloors||[])]){
    for(const w of [...(plan.walls||[]),...(plan.rooms||[])]){
      if((w.partitionType||sip.partitionType)!=='sip'){
        if(w.frameProfile)fn(w,'frameProfile');
        if(w.bearingProfile)fn(w,'bearingProfile');
      }
      for(const edge of Object.values(w.bearingWalls||{})){
        if(edge?.profile&&(edge.partitionType||sip.partitionType)!=='sip')fn(edge,'profile');
      }
    }
  }
}
export function projectBoardFamily(project){
  const kinds=new Set();
  eachBoard(project,(w,key)=>kinds.add(boardFamily(w[key])));
  return kinds.size===1?[...kinds][0]:'mixed';
}
// One explicit operation for all floors. Keep local nominal sizes, roles,
// SIP walls, insulation, faces and the saved pre-conversion backup intact.
export function changePartitionBoards(project,family){
  if(!Object.hasOwn(families,family))throw Error('Выберите вид доски');
  eachBoard(project,(w,key)=>{
    const profile=normalize(w[key]),index=families[boardFamily(profile)].indexOf(profile);
    if(index>=0)w[key]=families[family][index];
  });
  if(project.settings.sip.partitionType!=='sip')synchronizeWallThickness(project,'partitionFrameSection');
  for(const plan of [project.plan,...(project.upperFloors||[])]){
    if(plan.layoutMode!=='walls')continue;
    const previous=plan.rooms;
    rebuildWallRooms(plan,()=>uid('room'));
    if(plan.wallLayoutIssue||previous.some(r=>r.include!==false&&!plan.rooms.some(q=>q.id===r.id)))
      throw Error('Замена досок разомкнёт комнату. Проверьте стыки перегородок.');
    for(const r of plan.rooms){
      const shape=previous.find(q=>q.id===r.id)?.ceilingBoundaryPoints;
      if(shape?.length)r.ceilingBoundaryPoints=shape;
    }
  }
  return project;
}
