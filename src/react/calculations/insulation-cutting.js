import clipping from 'polygon-clipping';

export function autoInsulate(project,wall) {
  return !!project.services.internalFinish && project.settings.internal.fullPartitionInsulation!==false && wall?.fillMode!=='manual';
}

// Stock thickness and installed depth are separate. Planed framing is
// represented at its measured depth, even when a nominal mat is selected.
export function fullDepthLayers(depth) {
  const layers=[];
  let left=Math.max(0,Math.min(500,Math.round(Number(depth)||0)));
  while(left>0){
    const stockMm=left>50?100:50;
    const mm=Math.min(left,stockMm);
    layers.push({id:stockMm===100?'MAT-051':'MAT-100',stockMm,mm});
    left-=mm;
  }
  return layers;
}

export function insulationBoard(settings={}) {
  const dimension=(key,fallback)=>Math.max(300,Math.min(5000,Math.round(Number(settings[key])||fallback)));
  return {width:dimension('insulationBoardWidth',600),height:dimension('insulationBoardLength',1000)};
}

function bounds(poly) {
  const ring=poly[0];
  let x=Infinity,y=Infinity,right=-Infinity,top=-Infinity;
  for(const [u,v] of ring){
    x=Math.min(x,u); y=Math.min(y,v);right=Math.max(right,u);top=Math.max(top,v);
  }
  return {x,y,w:right-x,h:top-y};
}

function interval(span,max) {
  // Split a short tail with its neighbour rather than making a paper-thin strip.
  const count=Math.max(1,Math.ceil(span/max-1e-9)),tail=span-max*(count-1);
  return Array.from({length:count+1},(_,i)=>i===count?span:
    i>0&&i===count-1&&tail<100?max*(i-1)+(tail+max)/2:i*max);
}

// Clip each clear bay to real sheet limits. The polygons retain the original
// wall coordinates, including the slope above a door or next to a brace.
function pieces(poly,stock) {
  const b=bounds(poly);
  const orient=(w,h)=>({xs:interval(b.w,w),ys:interval(b.h,h)});
  const options=[orient(stock.width,stock.height),orient(stock.height,stock.width)];
  const score=t=>(t.xs.length-1)*(t.ys.length-1);
  const {xs,ys}=options.sort((a,b)=>score(a)-score(b))[0];
  if(xs.length===2&&ys.length===2)return [poly];
  const cuts=[];
  for(let i=1;i<xs.length;i++)for(let j=1;j<ys.length;j++){
    const l=b.x+xs[i-1],r=b.x+xs[i],d=b.y+ys[j-1],t=b.y+ys[j];
    cuts.push(...clipping.intersection(poly,[[[l,d],[r,d],[r,t],[l,t],[l,d]]]));
  }
  return cuts;
}

function pack(items,stock,byArea){
  const sheets=[],spaces=[];
  const score=t=>byArea?t.w*t.h:Math.max(t.w,t.h);
  const sorted=[...items].sort((a,b)=>score(b)-score(a)||b.w*b.h-a.w*a.h);
  for(const part of sorted){
    let choice;
    function consider(space){
      for(const turn of [false,true]){
        const w=turn?part.h:part.w,h=turn?part.w:part.h;
        const dx=space.w-w,dy=space.h-h;
        if(dx<0||dy<0)continue;
        const rank=space.w*space.h+Math.min(dx,dy)/10000;
        if(!choice||rank<choice.rank)choice={space,w,h,dx,dy,turn,rank};
      }
    }
    for(const space of spaces)consider(space);
    if(!choice){
      const sheet={number:sheets.length+1,cuts:[]};
      sheets.push(sheet);
      const fresh={x:0,y:0,w:stock.width,h:stock.height,sheet};
      spaces.push(fresh);consider(fresh);
    }
    if(!choice)return null;
    const {space,w,h,dx,dy,turn}=choice,{x,y,sheet}=space;
    spaces.splice(spaces.indexOf(space),1);
    sheet.cuts.push({...part,x,y,turn});
    // One straight through-cut followed by one cross-cut. Only rectangular
    // offcuts are carried to the next wall, never overlapping waste polygons.
    const vertical=dx>dy;
    if(dx>0)spaces.push({sheet,x:x+w,y,w:dx,h:vertical?space.h:h});
    if(dy>0)spaces.push({sheet,x,y:y+h,w:vertical?w:space.w,h:dy});
  }
  return sheets;
}

export function insulationCuts(panels,settings,reserve) {
  const stock=insulationBoard(settings),batches=new Map();
  for(const panel of panels){
    const layers=panel.core.filter(l=>l.auto);
    if(!layers.length)continue;
    const shapes=layers[0].shape.flatMap(poly=>pieces(poly,stock));
    for(const layer of layers){
      const {catalogId,stockMm,area}=layer;
      const code=catalogId+'-'+stockMm;
      if(!batches.has(code))batches.set(code,{catalogId,stockMm,area:0,items:[]});
      const batch=batches.get(code);
      batch.area+=area;
      for(const poly of shapes){
        const b=bounds(poly);
        if(!(b.w>0&&b.h>0))continue;
        batch.items.push({wall:panel.id,layer:layer.index,number:batch.items.length+1,
          w:Math.ceil(b.w-1e-7),h:Math.ceil(b.h-1e-7),poly});
      }
    }
  }
  return [...batches.values()].map(({catalogId,stockMm,area,items})=>{
    const results=[pack(items,stock,true),pack(items,stock,false)].filter(Boolean);
    const sheets=results.sort((a,b)=>a.length-b.length)[0]||[];
    const sheetArea=stock.width*stock.height/1e6;
    const ordered=Math.max(sheets.length,Math.ceil(area*reserve/sheetArea-1e-9));
    return {...stock,catalogId,stockMm,area,ordered,sheets,volume:ordered*sheetArea*stockMm/1000};
  });
}
