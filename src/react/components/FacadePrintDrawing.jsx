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

export function FacadePrintDrawing({drawing,side,dimensions=[]}){
 const {font,viewBox,autoDimensions}=facadeDrawingFrame(drawing,dimensions);
 if(!drawing.faces.length)return <p>Геометрия фасада не сформирована.</p>;
 return <svg className="tz-facade-svg" role="img" aria-label={`Фасад ${FACADE_SIDES.find(([id])=>id===side)?.[1]} с размерами`} viewBox={viewBox.join(' ')}>
  <rect x={viewBox[0]} y={viewBox[1]} width={viewBox[2]} height={viewBox[3]} fill="white"/>
  <g stroke="#68746b" strokeWidth="0.6" strokeLinejoin="round" fillRule="evenodd">{drawing.faces.map((face,i)=><path key={`${face.id}:${i}`} d={path(face.rings)} fill={face.fill} vectorEffect="non-scaling-stroke"/>)}</g>
  {[...autoDimensions,...dimensions].map((d,i)=><FacadeDimension key={d.id||i} d={d} font={font}/>)}
 </svg>;
}
