import {renderProductionView} from './production-view-renderer.js';
import { memo,useMemo,useLayoutEffect,useState } from 'react';
import { productionView } from '../calculations/production-views.js';
const path=rings=>rings.map(r=>r.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')+'Z').join(' ');
export default memo(function ProductionView({report,project,yaw=35,layers,frame=false,floor,surfaceIds,highlightSurfaceIds,context=false,title='Аксонометрия домокомплекта'}){
  const view=useMemo(()=>productionView(report,project,{yaw,layers,frame,floor,surfaceIds,highlightSurfaceIds,context}),[report,project,yaw,layers,frame,floor,surfaceIds,highlightSurfaceIds,context]);
  const [image,setImage]=useState(null),[error,setError]=useState('');
  useLayoutEffect(()=>{try{setImage(renderProductionView(view));setError('');}catch{setImage(null);setError('3D-вид недоступен: показана схема.');}},[view]);
  return <figure className="release-model-view" data-render-state={error?'fallback':image?'ready':'empty'}>{image?<img className="production-document-image" src={image} alt={title}/>:<svg viewBox={view.viewBox.join(' ')} role="img" aria-label={title}>{view.faces.map((f,i)=><path key={i} data-element-id={f.id} d={path(f.rings)} fill={f.color} fillRule="evenodd" stroke="#343b32" strokeWidth=".45" vectorEffect="non-scaling-stroke"><title>{f.id}</title></path>)}</svg>}<figcaption>{title}{error?` · ${error}`:''}{view.unresolvedFoundation.length?` · ${view.unresolvedFoundation.length} опор обозначены осями на плане: для объёмного вида не заданы размеры или высотные отметки.`:''}</figcaption></figure>;
});
