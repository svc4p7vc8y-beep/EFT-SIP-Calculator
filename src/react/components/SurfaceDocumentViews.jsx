import {useMemo} from 'react';
import ProductionView from './ProductionView.jsx';
import {WallLocator} from '../screens/DrawingCanvas.jsx';
export default function SurfaceDocumentViews({report,project,surface,surfaceIds=[surface.id]}){
 const selected=useMemo(()=>surfaceIds,[surfaceIds.join('|')]),yaw=surface.planStart&&surface.planEnd?Math.atan2((surface.planEnd[1]-surface.planStart[1])+.6*(surface.planEnd[0]-surface.planStart[0]),-(surface.planEnd[0]-surface.planStart[0])+.6*(surface.planEnd[1]-surface.planStart[1]))*180/Math.PI:35;
 if(surface.blocked)return <div className="surface-document-blocked"><strong>3D-деталировка не сформирована: раскрой этой конструкции заблокирован.</strong><p>Показан исходный контур. Устраните замечания по {surface.id} и сформируйте новый комплект.</p></div>;
 return <div className="surface-document-views"><ProductionView report={report} project={project} surfaceIds={selected} yaw={yaw} title={`${surface.name} · 3D конструкция`}/><div className="surface-document-location"><ProductionView report={report} project={project} layers={['walls','partitions','gables','floor','ceiling','binding','roof']} floor={surface.floor||1} context highlightSurfaceIds={selected} title="Положение в доме · выделено синим"/><div className="surface-document-plan"><WallLocator report={report} surface={surface}/><p>{surface.id} · {surface.floor||1} этаж. Стрелка — сторона развёртки.</p></div></div></div>;
}
