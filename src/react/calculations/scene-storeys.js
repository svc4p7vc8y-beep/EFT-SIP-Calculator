// Storey masks supplement material switches. Shared foundations and the roof keep their own switches.
const local=new Set(['walls','partitions','windows','doors','supports','gables','floor','interfloor','ceiling','floorFinish','ceilingFinish','interiorFinish','facadeFinish','facadeInsulation','windBarrier','vaporBarrier','platforms','blockers']);
export function markStoreys(scene){
 const levels=scene.bases;
 if(levels.length<2)return;
 const bySurface=new Map(scene.surfaces.map(s=>[s.id,s.floor]));
 for(const list of [scene.panels,scene.previews,scene.blockers,scene.beams])for(const item of list){
   if(!local.has(item.layer))continue;
   const floor=bySurface.get(item.surfaceId)||item.frameFloor||item.floor;
   if(floor>0&&floor<=levels.length){item.storey='storey'+floor;continue;}
   // Glazing and wall finishes share their wall origin. Use the member base for frame posts.
   const z=item.placement?.origin[2]??Math.min(item.a?.[2],item.b?.[2]);
   if(!Number.isFinite(z))continue;
   const index=levels.findLastIndex(base=>base<=z+1);
   item.storey='storey'+(Math.max(0,index)+1);
 }
}
export const layerVisible=(item,hidden)=>!hidden.includes(item.layer)&&(!item.storey||!hidden.includes(item.storey));
