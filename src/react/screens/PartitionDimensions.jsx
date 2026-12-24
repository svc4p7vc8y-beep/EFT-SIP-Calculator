import React,{useLayoutEffect,useRef,useState} from 'react';
import {Check,PencilLine,X} from 'lucide-react';

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi));
const gapTitle=i=>'Расстояние до стены '+(i?'Б':'А');
const mm=n=>n.toLocaleString('ru-RU')+' мм';

// Draw in screen pixels so rotation, touch zoom and a narrow split pane
// never rotate the keypad or shrink the buttons below their touch size.
function labels(spans,point,width,height){
  const output=[];
  for(const [i,g] of spans.entries()){
    if(!g)continue;
    const a=point(g.from),b=point(g.to),out=point(g.outward);
    const dx=out.x-a.x,dy=out.y-a.y,unit=Math.hypot(dx,dy)||1;
    const ux=dx/unit,uy=dy/unit,len=Math.hypot(b.x-a.x,b.y-a.y);
    const w=width<460?68:86,h=width<460?32:34;
    const middle={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    const pad=Math.abs(ux)*(w/2+12)+Math.abs(uy)*(h/2+12);
    const x0=a.x+ux*Math.max(len/2,pad);
    const y0=a.y+uy*Math.max(len/2,pad);
    // Stagger the two tags for very small clearances and near the edge.
    const options=[0,1,-1,2,-2].map(k=>{
      const x=clamp(x0-k*uy*(w+6),w/2+3,width-w/2-3);
      const y=clamp(y0+k*ux*(h+6),h/2+3,height-h/2-3);
      const overlap=output.some(t=>Math.abs(t.x-x)<w+3&&Math.abs(t.y-y)<h+3);
      const overWall=Math.abs(x-a.x)<w/2+4&&Math.abs(y-a.y)<h/2+4;
      return {x,y,score:(overlap?2000:0)+(overWall?500:0)+Math.hypot(x-middle.x,y-middle.y)};
    });
    const {x,y}=options.sort((a,b)=>a.score-b.score)[0];
    const ticks=[a,b].map(q=>'M'+(q.x+5*uy)+' '+(q.y-5*ux)+'l'+(-10*uy)+' '+(10*ux)).join('');
    const direction=Math.abs(ux)>Math.abs(uy)?(ux>0?'справа':'слева'):(uy>0?'снизу':'сверху');
    output.push({i,mm:g.mm,x,y,w,h,direction,ticks,line:'M'+a.x+' '+a.y+'L'+b.x+' '+b.y,
      leader:g.mm<=0||Math.abs(x-middle.x)>w/2||Math.abs(y-middle.y)>h/2?
        'M'+middle.x+' '+middle.y+'L'+x+' '+y:null});
  }
  return output;
}

function GapField({label,width,height,close,submit}){
  const input=useRef(null);
  const [message,setMessage]=useState('');
  useLayoutEffect(()=>{input.current.focus({preventScroll:true});input.current.select()},[]);
  const w=Math.min(width-8,218);
  const left=clamp(label.x-w/2,4,width-w-4);
  const top=clamp(label.y-37,4,height-(message?137:84));
  return <form className="pd-gap-field" style={{left,top,width:w}}
    onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}}}
    onSubmit={e=>{
      e.preventDefault();
      const value=Number(input.current.value);
      const error=submit(label.i,value);
      if(error){setMessage(error);input.current.focus();input.current.select()}
    }}>
    <label>В свету {label.direction}</label>
    <div>
      <input ref={input} required pattern="[0-9]+" aria-label="Расстояние в свету, мм" aria-invalid={!!message}
        type="text" inputMode="numeric" autoComplete="off" maxLength={6} defaultValue={label.mm}
        onChange={()=>setMessage('')}/>
      <span>мм</span>
      <button type="submit" aria-label="Установить расстояние"><Check size={19}/></button>
      <button type="button" aria-label="Отменить ввод размера" onClick={close}><X size={18}/></button>
    </div>
    {message&&<small role="alert">{message}</small>}
  </form>;
}

export function dimensionLayout({svg,project,view,rotation,spans,live,editing,open,close,submit}){
  if(!svg||!spans.length)return null;
  const {width,height}=svg.getBoundingClientRect();
  if(!width||!height)return null;
  const scale=Math.min(width/view.width,height/view.height);
  const angle=(rotation||0)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
  const screen=v=>{
    const dx=v.x-view.width/2,dy=v.y-view.height/2;
    return {x:width/2+scale*(dx*cos-dy*sin),y:height/2+scale*(dx*sin+dy*cos)};
  };
  const tags=labels(spans,p=>screen(project(p.x,p.y)),width,height);
  const field=!live&&tags.find(t=>t.i===editing);
  // Don't leave half of a name sticking out from behind an editable tag.
  const covers=(center,w,h)=>{
    const p=screen(center);
    const dx=scale*(Math.abs(w*cos)+Math.abs(h*sin))/2;
    const dy=scale*(Math.abs(w*sin)+Math.abs(h*cos))/2;
    return tags.some(t=>Math.abs(p.x-t.x)<dx+t.w/2+2&&Math.abs(p.y-t.y)<dy+t.h/2+2);
  };
  return {covers,element:<PartitionDimensions {...{svg,width,height,tags,live,field,open,close,submit}}/>};
}

function PartitionDimensions({svg,width,height,tags,live,field,open,close,submit}){
  const overlay=useRef(null),touch=useRef(null);
  // A tap immediately following a captured drawing gesture may deliver
  // pointerup without a synthetic click. Accept a tap, never a swipe.
  const touchStart=e=>{
    if(e.pointerType==='mouse')return;
    touch.current=e.isPrimary?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;
  };
  const touchEnd=(e,i)=>{
    const start=touch.current;
    touch.current=null;
    if(start?.id===e.pointerId&&Math.hypot(start.x-e.clientX,start.y-e.clientY)<9){
      e.preventDefault();open(i);
    }
  };
  useLayoutEffect(()=>{
    const bounds=svg.getBoundingClientRect(),parent=svg.parentElement.getBoundingClientRect();
    overlay.current.style.left=(bounds.left-parent.left-svg.parentElement.clientLeft)+'px';
    overlay.current.style.top=(bounds.top-parent.top-svg.parentElement.clientTop)+'px';
  });
  return <div ref={overlay} className="pd-measures" style={{width,height}} data-live={live||undefined}>
    <svg aria-hidden="true" width={width} height={height}>
      {tags.map(t=><g key={t.i}>
        <path d={t.line+t.ticks} stroke="white" strokeWidth="4"/>
        <path d={t.line+t.ticks} stroke="#036386" strokeWidth="1.7"/>
        {t.leader&&<path d={t.leader} stroke="#036386" strokeDasharray="3 2" strokeWidth="1.5"/>}
      </g>)}
    </svg>
    {!field&&tags.map(t=><button type="button" key={t.i} className="pd-gap" data-gap={t.i} data-mm={t.mm}
      style={{left:t.x-t.w/2,top:t.y-t.h/2,width:t.w,height:t.h}}
      aria-label={gapTitle(t.i)+' · '+mm(t.mm)} title="Изменить расстояние в свету"
      disabled={live} onPointerDown={touchStart} onPointerCancel={()=>{touch.current=null}}
      onPointerUp={e=>touchEnd(e,t.i)} onClick={()=>open(t.i)}>{mm(t.mm)}{width>=460&&!live&&<PencilLine size={13}/>}</button>)}
    {field&&<GapField key={field.i+':'+field.mm} label={field} width={width} height={height} close={close} submit={submit}/>}
  </div>;
}
