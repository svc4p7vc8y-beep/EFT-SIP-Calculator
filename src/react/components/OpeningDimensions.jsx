const fmt=v=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(v);
export function PaperDimension({a,b,axis='horizontal',line,value,label,font=23,level=0,extensionColor="#888"}){
 if(![...a,...b,line].every(Number.isFinite))return null;
 let A,B;
 if(axis==='aligned'){const length=Math.hypot(b[0]-a[0],b[1]-a[1])||1,n=[-(b[1]-a[1])/length,(b[0]-a[0])/length];A=a.map((v,i)=>v+n[i]*line);B=b.map((v,i)=>v+n[i]*line);}
 else{A=axis==='vertical'?[line,a[1]]:[a[0],line];B=axis==='vertical'?[line,b[1]]:[b[0],line];}
 const x=(A[0]+B[0])/2,y=(A[1]+B[1])/2;
 const angle=axis==='vertical'?-90:axis==='aligned'?Math.atan2(B[1]-A[1],B[0]-A[0])*180/Math.PI:0;
 return <g className="tz-opening-dimension" fill="none" stroke="#222" strokeWidth="1.2"><path d={`M${a}L${A}M${b}L${B}`} stroke={extensionColor}/><path d={`M${A}L${B}`}/>{[A,B].map((p,i)=><path key={i} d={`M${p[0]-4},${p[1]+4}l8,-8`}/>)}<text style={{fontSize:font,fontFamily:'Arial,sans-serif',fontWeight:700,textAnchor:'middle'}} x={x} y={y-8+level*34} transform={angle?`rotate(${angle} ${x} ${y})`:undefined} fontFamily="Arial,sans-serif" fontSize={font} fontWeight="700" fill="#111" stroke="white" strokeWidth="5" paintOrder="stroke" textAnchor="middle">{label||fmt(value)}</text></g>;
}
export function OpeningChain({points,values,line,font=23}){
 let previousEnd=-Infinity;
 return <g>{values.map((value,i)=>{if(Math.abs(value)<.5)return null;const center=(points[i][0]+points[i+1][0])/2,width=fmt(value).length*font*.58;const left=center-width/2,level=left<previousEnd+6?1:0;previousEnd=center+width/2;return <PaperDimension key={i} a={points[i]} b={points[i+1]} line={line} value={value} font={font} level={level}/>;})}</g>;
}
export function OpeningTable({rows,facade=false,mounting=false}){
 return <table className={mounting?'tz-opening-table mounting-opening-table':'tz-opening-table'}><thead><tr><th>Марка</th><th>Стена</th><th>{mounting?'Ширина × высота, мм':'Ш × В'}</th><th>{facade?'Слева':'От А'}</th><th>{facade?'Справа':'До Б'}</th><th>{mounting?'Низ от пола, мм':'Низ от пола'}</th></tr></thead><tbody>{rows.map(o=><tr key={o.key}><td>{o.label}</td><td>{o.wallId}</td><td>{fmt(o.width)} × {fmt(o.height)}</td><td>{mounting&&o.problem?'Уточнить':fmt(o.left)}</td><td>{mounting&&o.problem?'Уточнить':fmt(o.right)}</td><td>{fmt(o.sill)}</td></tr>)}</tbody></table>;
}
export function PlanOpeningDimensions({rows,data,p,bounds}){
 const corners=[[bounds.x,bounds.y],[bounds.x2,bounds.y],[bounds.x2,bounds.y2],[bounds.x,bounds.y2]].map(([x,y])=>p(x,y));
 return <g className="tz-plan-opening-dimensions">{rows.map(o=>{const wall=data.walls.find(w=>w.id===o.wallId),points=[wall.a,o.a,o.b,wall.b].map(v=>p(v[0]/1000,v[1]/1000)),vertical=o.side==='left'||o.side==='right',sign=['left','top'].includes(o.side)?-1:1;
 const line=(vertical?(sign<0?Math.min(...corners.map(p=>p.x)):Math.max(...corners.map(p=>p.x))):(sign<0?Math.min(...corners.map(p=>p.y)):Math.max(...corners.map(p=>p.y))))+sign*(58+o.lane*58);
 const xy=points.map(q=>[q.x,q.y]),forward=(vertical?xy[0][1]<=xy[3][1]:xy[0][0]<=xy[3][0]);
 if(Math.abs(wall.b[0]-wall.a[0])>1&&Math.abs(wall.b[1]-wall.a[1])>1){const values=[o.left,o.width,o.right];return <g key={o.key}><text x={xy[1][0]} y={xy[1][1]-14} fontSize="22" fill="#111" stroke="white" strokeWidth="5" paintOrder="stroke">{o.label}</text>{values.map((v,i)=>Math.abs(v)<.5?null:<PaperDimension key={i} a={xy[i]} b={xy[i+1]} axis="aligned" line={45+o.lane*35} value={v} font={20} level={i%2}/> )}</g>;}
 const ordered=forward?xy:[...xy].reverse(),values=forward?[o.left,o.width,o.right]:[o.right,o.width,o.left];
 const center=[(xy[1][0]+xy[2][0])/2,(xy[1][1]+xy[2][1])/2];
 return <g key={o.key}><text x={center[0]} y={center[1]-12} textAnchor="middle" fontSize="22" fontWeight="700" stroke="white" strokeWidth="6" paintOrder="stroke" fill="#111">{o.label}</text>{vertical?values.map((v,i)=>Math.abs(v)<.5?null:<PaperDimension key={i} a={ordered[i]} b={ordered[i+1]} axis="vertical" line={line} value={v}/>):<OpeningChain points={ordered} values={values} line={line}/>}{['А','Б'].map((label,i)=><text key={label} x={vertical?line+16:xy[i?3:0][0]+(forward===!i?-12:12)} y={vertical?xy[i?3:0][1]+(i?22:-12):line+26} fontSize="17" textAnchor="middle" fill="#111">{label}</text>)}<text x={vertical?line-16:ordered[0][0]-18} y={vertical?ordered[0][1]-18:line-8} textAnchor="end" fontFamily="Arial" fontSize="20" fill="#111">{o.label}</text></g>;
 })}</g>;
}
