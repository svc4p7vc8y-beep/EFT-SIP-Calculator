import {RoofProjectDrawing} from './RoofProjectDrawing.jsx';
import {RoofSection} from './RoofDrawings.jsx';
import ProductionView from '../components/ProductionView.jsx';
import {timberMaterialSummary} from '../calculations/timber-member-summary.js';
const n=(x,d=2)=>Number(x||0).toLocaleString('ru-RU',{maximumFractionDigits:d});
const chunks=(xs,size)=>Array.from({length:Math.ceil(xs.length/size)},(_,i)=>xs.slice(i*size,(i+1)*size));
export function roofAlbumPages(report,project){
 const assembly=report.assembly,model=assembly.roofModel;if(!model?.faces.length)return [];
 const labels=Object.fromEntries(model.faces.map((f,i)=>[f.id,`СК${i+1}`])),faces=model.faces.map(f=>({...f,id:labels[f.id]}));
 const roofIds=new Set([...assembly.rafters,...assembly.laths,...(assembly.counterLaths||[]),...(assembly.roofTimbers||[]),...(assembly.supports||[]).map(s=>({...s,id:s.mark||s.id}))].map(m=>m.id));
 const members=report.members.filter(m=>!m.excluded&&(roofIds.has(m.id)||model.faces.some(f=>f.id===m.surfaceId||f.id===m.faceId)));
 const summary=timberMaterialSummary(members),pages=[];
 pages.push({title:'Кровля · схема скатов и 3D',content:<div className="roof-album-overview"><div><RoofProjectDrawing compactFaceLabels model={{...model,faces}} layers={{levels:false,edgeLabels:false}}/><p>СК — скат; стрелки показывают направление стока. Размеры плана — горизонтальная проекция. Длины деталей и развёртки — по плоскости соответствующего ската.</p></div><div>{project?<ProductionView report={report} project={project} layers={['roof','rafters','roofTimbers','supports','platforms']} title="Кровля и опоры · текущая 3D-геометрия"/>:null}<table className="album-schedule"><thead><tr><th>Скат</th><th>Расположение</th><th>Тип</th><th>м²</th><th>Угол</th></tr></thead><tbody>{model.faces.map((f,i)=><tr key={f.id}><td>СК{i+1}</td><td>{f.group==='main'?'Дом':f.group?.includes('porch')?'Крыльцо':'Пристройка'} · {f.name}</td><td>{f.warm?'SIP':'Холодная'}</td><td>{n(f.area)}</td><td>{n(f.angle)}°</td></tr>)}</tbody></table><p>Одна нумерация СК на плане и развёртках. Технические ID не заменяют марки деталей.</p></div></div>});
 pages.push({title:'Кровля · каркас, разрез и состав',content:<><div className="roof-album-section">{project?<ProductionView report={report} project={project} frame layers={['roof','rafters','roofTimbers','supports','platforms']} title="Несущие элементы кровли · без SIP-панелей"/>:null}<RoofSection assembly={assembly}/></div><p>Уклоны, свесы и отметки взяты из модели. Сечения и количество — в ведомости и на развёртках. Неподтверждённые узлы опирания остаются в перечне замечаний.</p>{summary.length<=8?<RoofMaterialTable list={summary}/>:null}</>});
 for(const [i,list]of chunks(summary.length>8?summary:[],16).entries())pages.push({title:`Кровля · состав деревянных элементов${i?` · ${i+1}`:''}`,content:<><RoofMaterialTable list={list} offset={i*16}/><p>Сводка уже перечисленных деталей кровли, без повторного добавления в закупку. Пакеты показаны так, как заданы в производственной модели; ведомость отдельных досок — во вкладке «Закупка».</p></>});
 return pages;
}

function RoofMaterialTable({list,offset=0}){return <table className="album-schedule"><thead><tr><th>Поз.</th><th>Элемент</th><th>Сечение, мм</th><th>Шт.</th><th>Пог. м</th><th>м³</th></tr></thead><tbody>{list.map((r,j)=><tr key={r.id}><td>{offset+j+1}</td><td>{r.name}</td><td>{r.profile}</td><td>{r.qty}</td><td>{n(r.lengthM,3)}</td><td>{n(r.volumeM3,4)}</td></tr>)}</tbody></table>;}
