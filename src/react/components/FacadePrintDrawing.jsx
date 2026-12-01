import {PaperDimension,OpeningChain} from './OpeningDimensions.jsx';
import {facadeDimensionValue,FACADE_SIDES,facadeDrawingFrame} from '../calculations/house-elevations.js';
const fmt=n=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(n);
const path=rings=>rings.map(r=>r.map(([x,z],i)=>`${i?'L':'M'}${x},${-z}`).join(' ')+'Z').join(' ');
export function FacadeDimension({d,font,onSelect,selected=false}){
 const a=[d.a[0],-d.a[1]],b=[d.b[0],-d.b[1]],offset=Number.isFinite(Number(d.distanceMm))?Number(d.distanceMm):font*2.2;
 let A,B;
 if(d.axis==='horizontal'){A=[a[0],Math.max(a[1],b[1])+offset];B=[b[0],A[1]];}
 else if(d.axis==='vertical'){A=[Math.max(a[0],b[0])+offset,a[1]];B=[A[0],b[1]];}
 else{const l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n=[-(b[1]-a[1])/l,(b[0]-a[0])/l];A=a.map((v,i)=>v+n[i]*offset);B=b.map((v,i)=>v+n[i]*offset);}
 const label=d.text?.trim()||fmt(facadeDimensionValue(d)),c=A.map((v,i)=>(v+B[i])/2);
 const color=selected?'#1864a2':d.automatic?'#384a43':'#246b98';
 return <g onClick={e=>{if(onSelect){e.stopPropagation();onSelect(d.id);}}} style={{cursor:onSelect?'pointer':undefined}} fill="none" stroke={color} strokeWidth={selected?2:1} vectorEffect="non-scaling-stroke">
  <path d={`M${a}L${A}M${b}L${B}M${A}L${B}`} vectorEffect="non-scaling-stroke"/>
  {[A,B].map((p,i)=><path key={i} d={`M${p[0]-font*.25},${p[1]+font*.25}l${font*.5},${-font*.5}`} vectorEffect="non-scaling-stroke"/>)}
  <text x={c[0]} y={c[1]-font*.25} textAnchor="middle" fill={color} stroke="white" strokeWidth={font*.18} paintOrder="stroke" fontFamily="Arial,sans-serif" fontSize={font}>{label} мм</text>
 </g>;
}

export function FacadePrintDrawing({drawing,side,dimensions=[],openings=[]}){
 if(!drawing.faces.length)return <p>Геометрия фасада не сформирована.</p>;
 const bounds=drawing.bounds,scale=Math.min(600/Math.max(1,bounds.maxX-bounds.minX),330/Math.max(1,bounds.maxZ-bounds.minZ));
 const left=120+(600-(bounds.maxX-bounds.minX)*scale)/2,top=55+(330-(bounds.maxZ-bounds.minZ)*scale)/2;
 const p=([x,z])=>[left+(x-bounds.minX)*scale,top+(bounds.maxZ-z)*scale];
 const lo=p([bounds.minX,bounds.minZ]),hi=p([bounds.maxX,bounds.maxZ]);
 const shape=rings=>rings.map(r=>r.map((point,i)=>`${i?'L':'M'}${p(point).join(',')}`).join(' ')+'Z').join(' ');
 return <svg className="tz-facade-svg" role="img" aria-label={`Фасад ${FACADE_SIDES.find(([id])=>id===side)?.[1]} с размерами`} viewBox="0 0 1000 730">
  <rect width="1000" height="730" fill="white"/>
  <g stroke="#68746b" strokeWidth=".65" strokeLinejoin="round" fillRule="evenodd">{drawing.faces.map((face,i)=><path key={`${face.id}:${i}`} d={shape(face.rings)} fill={face.fill}/>)}</g>
  <PaperDimension a={lo} b={p([bounds.maxX,bounds.minZ])} line={425} value={bounds.maxX-bounds.minX}/>
  <PaperDimension a={p([bounds.maxX,bounds.minZ])} b={hi} axis="vertical" line={775} value={bounds.maxZ-bounds.minZ}/>
  {openings.map((o,i)=>{
   const a=p(o.startPoint),b=p(o.endPoint),start=p(o.wallLeft),end=p(o.wallRight),line=490+i*65,x=835+i*55;
   return <g key={o.key} aria-label={`Размеры проёма ${o.label}`}>
    <path d={shape([o.outline])} fill="none" stroke="#111" strokeWidth="1.5" strokeDasharray="5 3"/>
    <text x={(a[0]+b[0])/2} y={p([0,o.base+o.sill+o.height])[1]-9} fontSize="21" fontWeight="700" fill="#111" stroke="white" strokeWidth="5" paintOrder="stroke" textAnchor="middle">{o.label}</text>
    <OpeningChain points={[start,a,b,end]} values={[o.left,o.width,o.right]} line={line}/>
    <text x="50" y={line-8} fontFamily="Arial" fontSize="20" fill="#111">{o.label}</text>
    <PaperDimension a={p([o.endPoint[0],o.base+o.sill])} b={p([o.endPoint[0],o.base+o.sill+o.height])} axis="vertical" line={x} value={o.height}/>
    {o.sill>0?<PaperDimension a={p([o.endPoint[0],o.base])} b={p([o.endPoint[0],o.base+o.sill])} axis="vertical" line={x} value={o.sill}/>:null}
    <text x={x} y="30" fontFamily="Arial" fontSize="18" textAnchor="middle" fill="#111">{o.label}</text>
   </g>;
  })}
  {dimensions.map((d,i)=>{const a=p(d.a),b=p(d.b),offset=(Number(d.distanceMm)||0)*scale;const line=d.axis==='vertical'?Math.max(25,Math.min(970,Math.max(a[0],b[0])+offset)):d.axis==='aligned'?offset:Math.max(25,Math.min(700,Math.max(a[1],b[1])+offset));return <PaperDimension key={d.id||i} a={a} b={b} line={line} axis={d.axis} label={`${d.text?.trim()||fmt(facadeDimensionValue(d))} мм`} font={21}/>;})}
 </svg>;
}
