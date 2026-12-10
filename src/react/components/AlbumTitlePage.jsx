import ProductionView from './ProductionView.jsx';
import {albumTitle} from '../state/album-title.js';
export default function AlbumTitlePage({project,report,include3D=true}){
 const data=albumTitle(project),date=data.date?new Date(`${data.date}T12:00:00`).toLocaleDateString('ru-RU'):'';
 return <div className="album-title-page"><div className="album-title-heading"><strong>{data.organization}</strong><h1>{data.documentTitle}</h1><h2>{data.objectName}</h2><p>Проект № {data.projectNumber||'—'} · {Math.round(report.assembly.bounds.width)} × {Math.round(report.assembly.bounds.height)} мм</p></div><div className="album-title-body">{project&&include3D&&data.include3D?<ProductionView report={report} project={project} layers={['walls','partitions','gables','roof','binding','platforms','windows','doors','supports']} title="Общий вид проекта"/>:null}<dl>{[['Заказчик',data.customer],['Адрес объекта',data.address],['Разработал',data.author],['Дата',date],['Ревизия',report.revision],['Статус',data.status]].filter(([,v])=>v).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div>{data.note?<p className="album-title-note">{data.note}</p>:null}</div>;
}
