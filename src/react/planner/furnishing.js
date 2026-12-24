import {roomPoints,boundsOf,pointInPolygon,houseInnerCorners} from './geometry.js';
import {findPlacementPreset} from '../state/placement-model.js';
import {uid} from '../utils/format.js';

export const purposes={
 living:['Гостиная','sofa','armchair','coffee-table','tv-unit'],
 combined:['Кухня-гостиная','kitchen','sofa','table','armchair','tv-unit'],
 bedroom:['Спальня','bed','nightstand','nightstand','wardrobe','dresser'],
 child:['Детская','single-bed','desk','wardrobe','chair'],
 kitchen:['Кухня','kitchen','table','chair','chair'],
 bath:['Санузел','toilet','bathroom-sink','shower'],
 office:['Кабинет','desk','chair','shelves','armchair'],
 hall:['Прихожая','wardrobe','dresser'],
 storage:['Гардеробная','wardrobe','shelves','dresser'],
 empty:['Без расстановки']
};
export function purposeOf(room){
 const n=(room?.name||'').toLowerCase();
 if(/подсоб|кладов|гардер/.test(n))return 'storage';
 if(/кух|столов/.test(n))return /гост|зал/.test(n)?'combined':'kitchen';
 if(/детск|подрост/.test(n))return 'child';
 if(/спаль|мастер|гостев/.test(n))return 'bedroom';
 if(/гостин|зал|отдых/.test(n))return 'living';
 if(/ванн|сануз|с\s*\/\s*у|туалет|душев/.test(n))return 'bath';
 if(/кабин|офис/.test(n))return 'office';
 if(/прихож|тамбур/.test(n))return 'hall';

 return 'empty';
}
const rad=a=>a*Math.PI/180;
const round=x=>Math.round(x*1000)/1000;
export function footprint(i,pad=0){
 const a=rad(i.rotation||0),c=Math.cos(a),s=Math.sin(a),u=i.width/2+pad,v=i.depth/2+pad;
 return [[-u,-v],[u,-v],[u,v],[-u,v]].map(([x,y])=>({x:i.x+x*c-y*s,y:i.y+x*s+y*c}));
}
const edges=ring=>ring.map((a,i)=>[a,ring[(i+1)%ring.length]]);
const cross=(a,b,p)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
const touches=(q,r)=>q.some(p=>pointInPolygon(p,r))||r.some(p=>pointInPolygon(p,q))||
 edges(q).some(([a,b])=>edges(r).some(([c,d])=>cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0));
function fits(q,ring){
 return q.every(p=>pointInPolygon(p,ring))&&!edges(q).some(([a,b])=>edges(ring).some(([c,d])=>cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0));
}
function obstacles(plan,stairs){
 const shapes=stairs.map(o=>footprint({x:o.x+o.width/2,y:o.y+o.length/2,width:o.width,depth:o.length},.05));
 for(const o of [...plan.openings,...(plan.wallGaps||[])]){
   if(o.include===false)continue;
   const w=Number(o.width)||.85;
   shapes.push(footprint({...o,rotation:o.orientation==='v'?90:o.angle||0,width:w+.12,
     depth:o.type==='window'&&Number(o.sillHeight??.85)>.3?.65:2*(w+.12)}));
 }
 for(const l of plan.walls||[]){
   if(l.include===false)continue;
   const dx=l.x2-l.x1,dy=l.y2-l.y1;
   shapes.push(footprint({x:(l.x1+l.x2)/2,y:(l.y1+l.y2)/2,rotation:Math.atan2(dy,dx)*180/Math.PI,
     width:Math.hypot(dx,dy),depth:Math.max(plan.partitionThickness||.1,.15)}));
 }
 return shapes;
}
export function spaceFor(plan,room,stairs=[],items=[]){
 const ring=roomPoints(room),inner=houseInnerCorners(plan),fixed=obstacles(plan,stairs);
 const used=items.map(i=>footprint(i,.015));
 return item=>{
   const q=footprint(item,.005);
   if(!fits(q,ring)||inner.length>2&&!fits(q,inner))return 'За границей комнаты';
   if(fixed.some(r=>touches(q,r)))return 'Здесь стена, проём или лестница';
   if(used.some(r=>touches(q,r)))return 'Место уже занято';
   return '';
 };
}
// Search near the room centre, respecting custom label coordinates and rotated furniture.
export function furnishedLabel(ring,items,center,width,height){
 const b=boundsOf(ring);
 const obstacles=items.map(i=>boundsOf(footprint(i,.04)));
 const candidates=[];
 for(const dy of [0,-.13,.13,-.26,.26,-.36,.36]){
   for(const dx of [0,-.13,.13,-.26,.26]){
     const p={x:center.x+dx*b.w,y:center.y+dy*b.h};
     const box=footprint({...p,width,depth:height});
     if(!fits(box,ring))continue;
     const overlap=obstacles.reduce((total,o)=>total+
       Math.max(0,Math.min(p.x+width/2,o.x2)-Math.max(p.x-width/2,o.x))*
       Math.max(0,Math.min(p.y+height/2,o.y2)-Math.max(p.y-height/2,o.y)),0);
     const score=overlap/(width*height)+.09*Math.hypot(dx,dy);
     if(!score)return p;
     candidates.push({p,score});
   }
 }
 return candidates.sort((a,b)=>a.score-b.score)[0]?.p||center;
}
export function furnitureItem(kind,floor,roomId,x,y){
 const preset=findPlacementPreset(kind);
 if(preset?.layer!=='furniture')throw Error('Выберите мебель');
 return {id:uid('furn'),kind,layer:'furniture',floor,roomId,name:preset.label,label:preset.label,
   x:round(x),y:round(y),width:preset.width,depth:preset.depth,rotation:0,height:preset.height||0};
}
export const pose=i=>[i.x,i.y,i.width,i.depth,i.rotation,i.kind].join('/');
export const autoItem=i=>i.autoPose===pose(i);
export function furnishingPlan(plan,floor,items,rooms,stairs=[],variant=0){
 const remove=new Set(),added=[],missing=[];
 const occupied=items.filter(i=>i.floor===floor&&['furniture','appliance'].includes(i.layer));
 for(const [room,purpose] of rooms){
   const kinds=purposes[purpose]?.slice(1);
   if(!kinds?.length)continue;
   const ring=roomPoints(room),b=boundsOf(ring),cx=b.x+b.w/2,cy=b.y+b.h/2;
   const previous=occupied.filter(i=>i.layer==='furniture'&&i.roomId===room.id&&autoItem(i)&&!i.wallRef);
   const retained=occupied.filter(i=>!previous.includes(i)&&!remove.has(i.id));
   for(const i of retained.filter(i=>pointInPolygon(i,ring))){
     const index=kinds.indexOf(i.kind);
     if(index>=0)kinds.splice(index,1);
   }
   const placed=[];
   for(const kind of kinds){
     const item=furnitureItem(kind,floor,room.id,cx,cy);
     const free=spaceFor(plan,room,stairs,[...retained,...added,...placed]);
     const choices=[];
     for(let j=0;j<4;j++){
       const rotation=((j+variant)%4)*90;
       const horiz=rotation%180===0;
       const width=horiz?item.width:item.depth,depth=horiz?item.depth:item.width;
       const gap=Math.max(.105,(plan.partitionThickness||.1)/2+.025);
       const dx=(b.w-width)/2-gap,dy=(b.h-depth)/2-gap;
       if(dx<0||dy<0)continue;
       for(const fraction of [0,-1,1,-.5,.5,-.75,.75,-.25,.25]){
         for(const inset of [0,.13,.33,.65]){
           const x=cx+(horiz?dx*fraction:(rotation===90?1:-1)*(dx-inset));
           const y=cy+(!horiz?dy*fraction:(rotation===180?1:-1)*(dy-inset));
           choices.push({x:round(x),y:round(y),rotation});
         }
       }
     }
     const partner=placed.find(i=>kind==='nightstand'&&i.kind==='bed'||kind==='coffee-table'&&i.kind==='sofa'||kind==='chair'&&['desk','table'].includes(i.kind));
     if(partner){
       const a=rad(partner.rotation),c=Math.cos(a),s=Math.sin(a);
       for(const sign of [-1,1]){
         const x=kind==='nightstand'?(item.width-partner.width)/2:0;
         const y=sign*((partner.depth+item.depth)/2+(kind==='nightstand'?.055:.18));
         choices.unshift({x:round(partner.x+x*c-y*s),y:round(partner.y+x*s+y*c),rotation:(partner.rotation+(sign>0&&kind==='chair'?180:0))%360});
       }
     }
     const found=choices.find(pos=>!free({...item,...pos}));
     if(found){Object.assign(item,found);item.autoPose=pose(item);placed.push(item)}
     else missing.push(room.name+' · '+item.name);
   }
   if(placed.length){previous.forEach(i=>remove.add(i.id));added.push(...placed)}
 }
 return {remove,added,missing};
}
