import { foundationBlock } from '../calculations/foundation-block.js';
import AlbumTitlePage from '../components/AlbumTitlePage.jsx';
import {roofAlbumPages} from './RoofAlbumPages.jsx';
import SurfaceDocumentViews from '../components/SurfaceDocumentViews.jsx';
import DrawingSheet from '../components/DrawingSheet.jsx';
import ProductionView from '../components/ProductionView.jsx';
import {combineScheduleRows,schedulePages,trimDocumentContents,compactMarks,orderAlbumPages} from '../export/sheet-layout.js';
import { groupPanels, groupMembers, polygonBounds } from '../calculations/production-cutting.js';
import { productionMark as mark } from '../calculations/production-assembly.js';
import AssemblyCanvas from './AssemblyCanvas.jsx';
import MountingOpeningPlan from '../components/MountingOpeningPlan.jsx';
import {OpeningTable} from '../components/OpeningDimensions.jsx';
import {projectOpeningDimensions} from '../calculations/opening-dimensions.js';
import {mountingOpeningChains,mountingOpeningProblems,mountingChainPages,mountingPlanBounds} from '../calculations/mounting-opening-plan.js';
import { BindingSection, RoofPerspective, RoofSection, StructuralPlan, SupportElevation, RoofFrameElevation } from './RoofDrawings.jsx';
import { combinedWall, gableLinks, drawingCategory } from '../calculations/drawing-workbench.js';
import { partitionProcurement } from '../calculations/partition-procurement.js';
import { surfaceDimensions,surfaceDrawingMembers } from '../calculations/drawing-dimensions.js';
import DrawingDimensions from '../components/DrawingDimensions.jsx';
import PartitionDrawing from '../components/PartitionDrawing.jsx';
import { WallLocator, DrawingCanvas } from './DrawingCanvas.jsx';
import ConstructionNode from './ConstructionNodes.jsx';
import { boardFootprint } from '../calculations/partition-geometry.js';
import WallPanelPlan from './WallPanelPlan.jsx';
import {panelCutMapPages} from '../calculations/panel-cut-maps.js';
import {PanelCutMapPage} from './PanelCutMaps.jsx';
import { MARK_LEGEND } from '../calculations/production-cutting.js';
import {roofProjectSheets} from './RoofProjectSheets.jsx';

const num=value=>new Intl.NumberFormat('ru-RU',{maximumFractionDigits:1}).format(value);
const chunks=(list,n)=>Array.from({length:Math.ceil(list.length/n)},(_,i)=>list.slice(i*n,i*n+n));
const path=(shape,flip)=>shape.map(r=>r.map(([x,y],i)=>`${i?'L':'M'}${x},${flip==null?y:flip-y}`).join(' ')+'Z').join(' ');
export function DimensionChain({values,y,font}) {
  return <DrawingDimensions values={values} y={y} font={font}/>;
}
export function TechnicalDrawing({surface,parts=[],members:rawMembers=[],labelOverrides=surface.drawingLabels||{},fontScale=1}) {
  const members=surfaceDrawingMembers(surface,rawMembers);
  if(Object.keys(labelOverrides).length||surface.stairOpenings?.length)return <DrawingCanvas printable surface={surface} parts={parts} members={members} layers={{panels:true,frame:true,dimensions:true,labels:true}} labelOverrides={labelOverrides}/>;
  if(surface.frameOnly&&surface.id?.includes('-ПГ'))return <PartitionDrawing surface={surface} members={members}/>;
  if(!surface.geometry?.length)return <p>Нет геометрии.</p>;
  const box=polygonBounds(surface.geometry.flat()),size=Math.max(box.width,box.height),pad=size*.16,font=size*.022*fontScale,flip=surface.horizontal?null:box.y*2+box.height;
  const yy=y=>flip==null?y:flip-y;
  const positions=new Map();groupMembers(members).forEach((g,i)=>g.instances.forEach(m=>positions.set(m.id,m.displayMark||i+1)));
  const labelledMembers=new Set(),labels=[];for(const m of members){if(!m.a||m.excluded||parts.length&&/обреш/iu.test(m.material||''))continue;const x=(m.a[0]+m.b[0])/2,y=(m.a[1]+m.b[1])/2,label=positions.get(m.id);if(labels.some(p=>p.label===label&&Math.hypot(p.x-x,p.y-y)<font*2.8))continue;labels.push({x,y,label});labelledMembers.add(m.id);}
  const dimensions=surfaceDimensions(surface,parts,members),hasOpenings=!!surface.openings?.length;
  return <svg className="technical-drawing" viewBox={`${box.x-pad} ${box.y-pad*.4} ${box.width+pad*2.5} ${box.height+pad*(hasOpenings?2.6:2.1)}`} role="img" aria-label={`Монтажная развёртка ${surface.name}`}>
    {surface.geometry.map((g,i)=><path key={i} d={path(g,flip)} fill="#fff" fillRule="evenodd" stroke="#000" vectorEffect="non-scaling-stroke"/>)}
    {parts.map(p=><g key={p.id}><path d={path(p.shape,flip)} fill="#edf3e7" fillRule="evenodd" stroke="#365c24" strokeWidth=".5" vectorEffect="non-scaling-stroke"/><text x={p.x+p.width/2} y={yy(p.y+p.height/2)} textAnchor="middle" fontSize={Math.min(font,p.width*.17)}>{mark(p).replace(`${surface.id}-`,'')}</text></g>)}
    {members.filter(m=>m.a&&!m.excluded).map(m=><g key={m.id}><polygon points={(boardFootprint(m)||[]).map(([x,y])=>`${x},${yy(y)}`).join(' ')} fill="#fcf8ee" stroke="#000" strokeWidth=".45" vectorEffect="non-scaling-stroke"/>{labelledMembers.has(m.id)?<text x={(m.a[0]+m.b[0])/2} y={yy((m.a[1]+m.b[1])/2)-font*.3} fontSize={font*.8} textAnchor="middle" paintOrder="stroke" stroke="#fff" strokeWidth={font*.15} fill="#000">{positions.get(m.id)}</text>:null}</g>)}
    <DimensionChain values={dimensions.x} y={box.y+box.height+pad*.45} font={font*.75}/>
    {hasOpenings?<DimensionChain values={dimensions.openingX} y={box.y+box.height+pad*.95} font={font*.85}/>:null}
    <DrawingDimensions values={[box.x,box.x+box.width]} y={box.y+box.height+pad*(hasOpenings?1.5:1)} font={font} label="Габарит конструкции"/>
    <g transform="rotate(90)"><DrawingDimensions values={dimensions.openingY.map(yy)} y={-box.x-box.width-pad*.5} font={font*.8} label={hasOpenings?'Высоты проёмов':'Габарит'}/></g>
    <text x={box.x-pad*.65} y={box.y+box.height/2} textAnchor="middle" fontSize={font} transform={`rotate(-90 ${box.x-pad*.65} ${box.y+box.height/2})`}>{num(box.height)} мм</text>
    {(surface.openings||[]).map(o=><text key={o.key} x={o.x+o.width/2} y={yy(Number(o.sill)+o.height/2)} fontSize={font*.8} textAnchor="middle">{o.width}×{o.height} · низ {o.sill}</text>)}
  </svg>;
}
export function RoofSlopePreview({assembly}) {
  return <div>{[...new Set(assembly.rafters.map(r=>r.name))].map(name=>{const rafters=assembly.rafters.filter(r=>r.name===name),axis=assembly.axis==='x'?0:1,origin=Math.min(...rafters.map(r=>r.a[axis])),width=Math.max(...rafters.map(r=>r.a[axis]))-origin,height=Math.max(...rafters.map(r=>r.length));
    return <details key={name}><summary>Чертёж ската: {name}</summary><TechnicalDrawing surface={{name,horizontal:true,geometry:[[[[0,0],[width,0],[width,height],[0,height],[0,0]]]]}} members={rafters.map(r=>({...r,a:[r.a[axis]-origin,0],b:[r.a[axis]-origin,r.length],role:'frame'}))}/></details>;
  })}</div>;
}
function Schedule({items}) {return <table className="album-schedule"><thead><tr><th>Поз.</th><th>Марка / элемент</th><th>Сечение / габарит, мм</th><th>Длина, мм</th><th>Кол.</th></tr></thead><tbody>{combineScheduleRows(items).map((r,i)=><tr key={i}><td>{r.position||i+1}</td><td>{r.name}</td><td>{r.profile}</td><td>{r.length?num(r.length):'—'}</td><td>×{r.qty}</td></tr>)}</tbody></table>;}
function Locator({assembly,surface}){const floor=assembly.floors.find(f=>f.floor===surface.floor);if(!floor||!surface.planStart)return null;return <div className="album-locator"><WallLocator report={{assembly,surfaces:[surface]}} surface={surface}/><p>Выделена {surface.id}. Стрелка — направление взгляда.</p></div>;}
export function buildMountingPages(report,{project,include3D=true}={}) {
  const pages=[];
  const add=(title,content,layout={})=>pages.push({title,content,...layout});
  const procurement=partitionProcurement(report);
  const partitionRows=[...procurement.boards.map(b=>({name:`Доска ${b.profile} мм`,profile:`${report.settings.stockLengthMm} мм · ${num(b.lengthM)} пог. м · ${num(b.volumeM3)} м³`,qty:b.count})),...procurement.screws.map(r=>({name:r.names.join('; '),profile:r.unit,qty:r.qty})),...procurement.manual.filter(r=>r.valid).map(r=>({name:r.name,profile:r.unit,qty:r.qty}))];
  add('Титульный лист',<AlbumTitlePage {...{project,report,include3D}}/>);
  add('Общий вид · домокомплект и силовой каркас',<><div className="album-cover-data"><strong>{project?.meta.projectName||'Домокомплект SIP'}</strong><span>{num(report.assembly.bounds.width)} × {num(report.assembly.bounds.height)} мм · этажей {report.assembly.floors.length}</span><span>{report.parts.length} панелей · {report.members.filter(m=>!m.excluded).length} деревянных деталей</span></div>{project&&include3D?<div className="album-columns"><ProductionView report={report} project={project} layers={['walls','partitions','gables','roof','binding','platforms','windows','doors']} title="Домокомплект · без кровельной отделки"/><ProductionView report={report} project={project} frame layers={['walls','partitions','gables','rafters','roofTimbers','supports','binding','platforms']} title="Силовой каркас · без SIP и обшивок"/></div>:null}<p>Ревизия {report.revision}. Размеры в мм. {report.issues.length?`Открытых замечаний: ${report.issues.length}. Перечень — на листах проверки перед выпуском.`:'Открытых замечаний раскроя нет.'}</p></>);
  add('Марки и узлы сопряжения',<><h2>Марки одинаковых деталей</h2><p>{Object.entries(MARK_LEGEND).map(([mark,label])=>`${mark} — ${label}`).join('; ')}. Цифра — номер типоразмера. Совпадающая марка означает одинаковую заготовку; на монтажном плане показано каждое место. Технические идентификаторы сохранены отдельно.</p><p>Н1 — основание и обвязка; Н2 — угол наружных стен; Н3 — угол / Т-примыкание перегородок; Н4 — опирание стропила; Н5 — доска на ребре несущей перегородки. Схемы приложены к соответствующим листам; без утверждённых врезок и крепежа.</p><p>Источники состава листов: «Мичуринец», листы 4, 5, 8, 18, 20 (одноимённые PDF-страницы); Курмановы, печатные стр. 93–94 / PDF 94–95. Числа из чужого проекта не являются нормами EFT.</p></>);
  for(const [i,list]of chunks(report.issues,12).entries())add(`Замечания перед выпуском · ${i+1}`,<ol>{list.map((r,j)=><li key={j}>{r.message}</li>)}</ol>);
  const openingData=project?projectOpeningDimensions(project):null;
  for(const floor of report.assembly.floors){
    const plan=project&&[project.plan,...(project.upperFloors||[])][floor.floor-1];
    if(!plan){add(`Монтажный план · этаж ${floor.floor}`,<AssemblyCanvas assembly={report.assembly} initialFloor={floor.floor}/>);continue;}
    const bounds=mountingPlanBounds(plan,floor.floor===1),orientation=bounds.h>bounds.w?'portrait':'landscape';
    const chainPages=mountingChainPages(mountingOpeningChains(openingData,floor.floor));
    chainPages.forEach((chains,i)=>add(`Монтажный план · этаж ${floor.floor}${chainPages.length>1?` · привязки ${i+1}`:''}`,<MountingOpeningPlan {...{project,plan,orientation,chains}} floor={floor.floor} data={openingData}/>,{orientation,layout:'opening-plan'}));
    const problems=mountingOpeningProblems(openingData,floor.floor);
    const rows=openingData.openings.filter(o=>o.floor===floor.floor).map(o=>({...o,problem:problems.get(o.key)}));
    rows.filter(o=>o.problem&&!o.outside).forEach(o=>openingData.issues.push(`Этаж ${floor.floor}, ${o.label}: ${o.problem.toLowerCase()}.`));
    chunks(rows,12).forEach((list,i)=>add(`Ведомость проёмов · этаж ${floor.floor}${i?` · ${i+1}`:''}`,<><OpeningTable rows={list} mounting/><p>Размеры в мм. От А / до Б — от торцов указанной стены; высота и низ проёма — от пола этажа. Марки совпадают с монтажным планом. Поставка по смете не изменяет геометрию проёма.</p></>));
  }
  chunks(openingData?.issues||[],12).forEach((list,i)=>add(`Монтажный план · проверка привязок · ${i+1}`,<ul>{list.map((message,j)=><li key={j}>{message}</li>)}</ul>));
  const basePlan=report.assembly.floors[0];
  const blockSpec=report.assembly.foundationType==='concreteBlock'?foundationBlock(report.assembly,report.assembly.piles.length):null;
  if(basePlan&&report.assembly.piles.length)add(`${report.assembly.foundationType==='concreteBlock'?'Бетонные блоки':'Свайное поле'} · оси и размеры`,<div className="album-columns album-primary-plan"><div><StructuralPlan assembly={{...report.assembly,binding:[]}} kind="binding" compactLegend fontScale={1.25}/><h3>Спецификация к плану основания</h3><Schedule items={[{name:report.assembly.foundationType==='concreteBlock'?'Бетонный блок':'Винтовая свая',profile:blockSpec?`${blockSpec.size} · ${blockSpec.layout}`:(project?.settings.piles.screwPileVariant==='legacy'?'Сечение и длина — по параметрам фундамента':project?.settings.piles.screwPileVariant)||'по параметрам проекта',qty:blockSpec?.quantity ?? report.assembly.piles.length}]}/></div><div>{project&&include3D?<ProductionView report={report} project={project} layers={['foundation','binding']} title="Основание · вид из 3D-модели"/>:null}<ConstructionNode type="base" report={report}/><p>Привязки и диагонали — по фактическим осям опор. Геометрическое опирание и соответствие SIP-полу — на соседнем листе контрольных размеров.</p></div></div>);
  if(basePlan&&report.assembly.piles.length)add('Основание · крупный план контрольных размеров',<><StructuralPlan assembly={{...report.assembly,binding:[]}} kind="binding"/><p>Н1 — сопряжение основания и обвязки на соседнем листе. Диагонали и размерные цепочки соединяют фактические точки контура и оси опор.</p></>);
  for(const f of report.assembly.floors)if(report.surfaces.some(s=>s.floor===f.floor&&/^Э\d+-С\d+$/.test(s.id)))add(`Расположение стеновых панелей · этаж ${f.floor}`,<><div className="album-columns"><WallPanelPlan report={report} floor={f.floor}/><ConstructionNode type="corner" report={report}/></div><p>С — наружная стена; ПГ — перегородка выбранного этажа. Несущие стены выделены синим. Подробные размеры — на листе крупного плана и развёртках.</p></>);
  for(const f of report.assembly.floors)if(report.surfaces.some(s=>s.floor===f.floor&&/^Э\d+-С\d+$/.test(s.id)))add(`Стеновые панели · крупный план · этаж ${f.floor}`,<><WallPanelPlan report={report} floor={f.floor}/><p>Н2 — угол стен на листе расположения панелей. П — марка одинаковой панели; высотные ряды, проёмы и детали раскрыты на развёртках.</p></>);
  if(report.assembly.binding.length)add('Н1 · сопряжение основания и обвязки',<div className="album-columns"><BindingSection assembly={report.assembly}/><ConstructionNode type="base" report={report}/></div>);
  const frameWall=report.surfaces.find(s=>s.partitionFrame);
  if(frameWall)add('Н3 / Н5 · сопряжения каркасных перегородок',<div className="album-columns"><ConstructionNode type="partition" report={report} surface={frameWall}/><ConstructionNode type="bearing" report={report} surface={report.surfaces.find(s=>s.partitionFrame&&s.bearing)||frameWall}/></div>);
  if(report.assembly.rafters.length)add('Н4 · опирание стропила и путь нагрузки',<div className="album-columns"><RoofSection assembly={report.assembly}/><ConstructionNode type="roof" report={report}/></div>);
  const links=gableLinks(report,report.settings.gableLinks);
  for(const wall of [...new Set(links.filter(l=>l.wall).map(l=>l.wall))]){
    const combined=combinedWall(report,wall,links);
    add(`${wall.name} с фронтоном`,<><div className="album-columns"><TechnicalDrawing {...combined}/><Locator assembly={report.assembly} surface={wall}/></div>{project?<SurfaceDocumentViews report={report} project={project} surface={wall} surfaceIds={[wall.id,...links.filter(l=>l.wall?.id===wall.id).map(l=>l.gable.id)]}/>:null}</>);
  }
  for(const slope of report.roofCover?.slopes||[]){
    const parts=slope.sheets.flatMap(s=>(s.shape||[[[[s.x,s.y],[s.x+s.width,s.y],[s.x+s.width,s.y+s.height],[s.x,s.y+s.height],[s.x,s.y]]]]).map((shape,i)=>({...s,id:`${s.id}${i?`-${i+1}`:''}`,thickness:'',shape})));
    add(`Покрытие · ${slope.name}`,<><TechnicalDrawing surface={{id:'Л',name:slope.name,horizontal:true,geometry:slope.geometry||[[[[0,0],[slope.width,0],[slope.width,slope.length],[0,slope.length],[0,0]]]]}} parts={parts}/><p>Исходный лист {slope.sheets[0].blankWidth}×{slope.sheets[0].blankLength} мм — ×{slope.sheets.length}. Рабочая ширина {report.settings.roofSheets.usefulWidth} мм, поперечный нахлёст {report.settings.roofSheets.overlap||0} мм. Без отверстий и специальных узлов примыкания.</p></>);
  }
  if(basePlan&&report.assembly.binding.length){const rows=report.assembly.binding.reduce((list,b)=>{const key=JSON.stringify([b.profile,b.length,b.processing||'']);const group=list.find(r=>r.definitionKey===key);if(group){group.qty+=b.layers;group.refs.push(b.id);}else list.push({position:list.length+1,name:'Доска обвязки',profile:b.profile,length:b.length,qty:b.layers,definitionKey:key,refs:[b.id]});return list;},[]).map(r=>({...r,name:`${compactMarks(r.refs)} · доска обвязки`}));
    chunks(rows,14).forEach((list,i)=>add(`План обвязки · оси свай и сечение${i?` · ведомость ${i+1}`:''}`,<><div className="album-columns">{i===0?<StructuralPlan assembly={report.assembly} kind="binding" compactLegend/>:<p>Продолжение ведомости. План обвязки — на основном листе.</p>}<div><Schedule items={list}/><BindingSection assembly={report.assembly}/></div></div><p>ОБ — непрерывная линия обвязки, СВ — опора из плана. Количество — сумма досок во всех перечисленных линиях. Размерные цепочки привязаны к осям свай; положение стыков и крепёж утверждаются отдельным узлом. Длинная линия не означает цельную заготовку допустимой длины.</p></>));}
  pages.push(...roofAlbumPages(report,project));
  if(!report.assembly.rafters.length&&report.assembly.roofDrawing?.model&&report.assembly.roofModel.faces.some(f=>f.warm))add('SIP-кровля · наружные плоскости и разрез',<><RoofPerspective assembly={report.assembly}/><RoofSection assembly={report.assembly}/>{report.assembly.roofModel.faces.some(f=>f.structureHorizontal)?<p>Наклонная линия — верх разуклонки. SIP-основание под ней горизонтальное; высота и угол соответствуют параметрам кровли.</p>:null}</>);
  if(report.assembly.rafters.length){
    add('Разрез кровли · полный размер и отметки',<><RoofSection assembly={report.assembly}/><p>Н4 — опирание стропила, см. лист сопряжения. В этом виде профиль показан крупно; наружные грани стен, свесы, конёк и отметки связаны с текущей геометрией проекта.</p></>);
    const difference=report.assembly.roofDrawing.estimateDifference;
    if(Math.abs(difference)>1)add('Крыша · сверка геометрии раскроя и сметы',<><h2>Непрерывный уклон двускатной крыши</h2><p>Уклон определяется подъёмом конька над стеной и половиной пролёта. Свес продолжает ту же прямую: L = √((пролёт / 2)² + подъём²) × (1 + свес / (пролёт / 2)). Длина заготовки округлена вверх до мм.</p><p>Раскрой: {report.assembly.rafters[0].length} мм/стропило; прежняя сметная модель: {report.assembly.roofDrawing.estimateLength} мм. Разница {Math.round(difference)} мм/стропило, {num(difference*report.assembly.rafters.length/1000)} м на комплект.</p><p>Производственная деталировка не заменяет сметную закупку автоматически. Проверьте длины хлыстов, проект стыков, обрешётку и покрытие по уточнённому скату. Сечения и узлы опирания требуют расчёта.</p></>);
    add('Крыша · общий вид и поперечный профиль',<><div className="album-columns"><RoofPerspective assembly={report.assembly}/><div><RoofSection assembly={report.assembly}/><h3>Конструктивная схема</h3><p>Форма: {{gable:'двускатная',flat:'односкатная / плоская',tiered:'два односкатных уровня'}[report.assembly.roofShape]||report.assembly.roofShape}. Система: {{layered:'наслонная',hanging:'висячая',truss:'фермы'}[report.assembly.rafterSystem]||'по параметрам кровли'}.</p><p>Отметки относительные по геометрии скатов. Они не являются высотами опор от пола. Элементы задаются проектом или выбранным геометрическим шаблоном; врубки и крепёж не назначаются автоматически. Название системы не подтверждает её расчётную работоспособность.</p></div></div></>);
    const rows=report.assembly.roofDrawing.sections.map((s,i)=>({position:i+1,name:s.name,profile:`${s.profile} · уклон ${s.angle.toFixed(1)}°`,length:s.length,qty:s.qty}));
    add('План стропильной системы · марки и шаги',<><div className="album-columns"><StructuralPlan assembly={report.assembly} compactLegend fontScale={1.25}/><div><Schedule items={rows}/><h3>Обозначения</h3><p>СТ — типоразмер стропила (одинаковая марка повторяется в каждом месте). Короткие марки досок и бруса — в сводной ведомости кровли. КР-М / КР-КН — технические привязки мауэрлата и двух рядов коньковой доски. ОП — проектный элемент, показан пунктиром. Светло-серый контур — стены и комнаты. Сечения взяты из текущего проекта, шаги — фактические расстояния между осями на плане.</p><p>Размеры скатов со свесами — на отдельных развёртках. Длина стропила указана до проектной обработки торцов и опорных врубок.</p></div></div></>);
  }
  for(const [i,supports]of chunks(report.assembly.supports,10).entries())add(`Опоры · координаты и путь нагрузки · ${i+1}`,<table><thead><tr><th>Марка</th><th>Элемент / сечение</th><th>Начало X/Y/Z, мм</th><th>Конец X/Y/Z, мм</th><th>Длина</th><th>Опирание / узел</th></tr></thead><tbody>{supports.map(s=><tr key={s.id}><td>{s.mark}</td><td>{s.name} · {s.profile}</td><td>{s.a.join(' / ')}</td><td>{s.b.join(' / ')}</td><td>{s.length}</td><td>{s.loadPath.text}<br/>{s.nodeRef||'Узел не задан'}</td></tr>)}</tbody></table>);
  const frameGroups=[...new Set(report.assembly.supports.filter(s=>s.frameGroup).map(s=>s.frameGroup))];
  for(const [i,id]of frameGroups.entries()){
    const supports=report.assembly.supports.filter(s=>s.frameGroup===id),members=report.members.filter(m=>supports.some(s=>s.mark===m.id));
    const rows=groupMembers(members).map(g=>({name:`${mark(g.member)} · ${g.member.material}`,profile:g.member.profile,length:g.member.length,qty:g.qty}));
    const aFrame=supports.some(s=>s.type==='tie');
    chunks(rows,8).forEach((list,j)=>add(`${aFrame?'А-фрейм · пары с затяжками':'Опорный каркас кровли '+(i+1)}${j?` · ведомость ${j+1}`:''}`,<div className="roof-frame-sheet">{j===0?<RoofFrameElevation supports={supports} assembly={report.assembly}/>:<p>Продолжение ведомости. Вид каркаса — на основном листе.</p>}<Schedule items={list}/><p>{aFrame?'Висячие стропильные пары, затяжки на ребре. Поперечный вид; одинаковые затяжки сгруппированы.':'Пояса плашмя. Вид вдоль каркаса.'} Размеры в мм, схема не в масштабе. Материал — по сохранённому проекту. Опирание, стыки и врезки требуют рабочего узла.</p></div>));
  }
  for(const [i,supports]of chunks(report.assembly.supports.filter(s=>s.type!=='foundation'&&!s.frameGroup),4).entries())add(`Проектные элементы · развёртки по длине · ${i+1}`,<div className="album-support-elevations">{supports.map(s=><article key={s.id}><h3>{s.mark} · {s.name}</h3><SupportElevation support={s}/><p>Начало: {s.a.join(' / ')}; конец: {s.b.join(' / ')} мм. Узел: {s.nodeRef||'не задан'}. Сечение и крепление — по проекту.</p></article>)}</div>);
  for(const original of report.surfaces){
    const s={...original,drawingLabels:report.settings.drawingLabels?.[`${drawingCategory(original)}:${original.layoutKey||''}:drawing`]||{}};
    const parts=report.parts.filter(p=>p.surfaceId===s.id),members=report.members.filter(m=>m.surfaceId===s.id&&!m.excluded);
    const rows=groupMembers(members).map((g,i)=>({position:i+1,name:`${mark(g.member)} · ${g.member.material}`,profile:g.member.profile,length:g.member.length,qty:g.qty}));
    const panels=groupPanels(parts).map(g=>({name:mark(g.part),profile:`${num(g.part.width)}×${num(g.part.height)}×${g.part.thickness}`,qty:g.qty}));
    const lists=schedulePages([...rows,...panels].map((row,i)=>({...row,position:row.position||i+1})),18);if(!lists.length)lists.push([]);
    lists.forEach((list,i)=>add(`${s.roofFaceId?`Кровля · СК${report.assembly.roofModel.faces.findIndex(f=>f.id===s.roofFaceId)+1} · ${s.name.replace(/^Кровля · /,'')}`:s.name}${i?` · ведомость ${i+1}`:''}`,<><div className={i?"album-schedule-continuation":"surface-sheet-main"}><div>{i===0?<TechnicalDrawing surface={s} parts={parts} members={members}/>:<p>Продолжение спецификации {s.id}. Развёртка — на основном листе конструкции.</p>}{s.blocked?<p className="document-blocked">РАСКЛАДКА ЗАБЛОКИРОВАНА. Этот лист не является заданием на изготовление. Причина — в перечне замечаний.</p>:<p>{s.id} · {s.frameOnly?`Каркас ${s.frameProfile||report.settings.gableFrameProfile} мм · `:s.thickness?`SIP ${s.thickness} мм · `:''}{parts.length} панелей · {members.length} деревянных деталей.{s.id.endsWith('-ПТ')?` Площадь SIP: ${(parts.reduce((sum,p)=>sum+p.area,0)/1e6).toLocaleString('ru-RU',{maximumFractionDigits:2})} м².`:''}</p>}{s.exteriorStripAreaM2>0?<p>Проём второго света доведён до наружной грани примыкающей стены; полоса {s.exteriorStripAreaM2.toLocaleString('ru-RU',{maximumFractionDigits:3})} м² исключена из SIP-потолка.</p>:null}</div><div><Schedule items={list}/>{s.frameOnly?<p>Каркас {s.frameProfile||report.settings.gableFrameProfile} мм · {num(members.reduce((sum,m)=>sum+m.length,0)/1000)} пог. м.</p>:null}</div></div>{project?<SurfaceDocumentViews report={report} project={project} surface={s}/>:<Locator assembly={report.assembly} surface={s}/>}</>));
  }
  for(const p of roofProjectSheets(report))add(p.title,p.content);
  for(const name of report.settings.roofDesign?.enabled?[]:[...new Set(report.assembly.rafters.map(r=>r.name))]){
    const rafters=report.assembly.rafters.filter(r=>r.name===name),along=report.assembly.axis==='x'?0:1,origin=Math.min(...rafters.map(r=>r.a[along])),width=Math.max(...rafters.map(r=>r.a[along]))-origin,height=Math.max(...rafters.map(r=>r.length));
    const surface={id:'СК',name,horizontal:true,geometry:[[[[0,0],[width,0],[width,height],[0,height],[0,0]]]]};
    const members=rafters.map(r=>({...r,a:[r.a[along]-origin,0],b:[r.a[along]-origin,r.length],role:'frame'}));
    add(`Стропила · ${name}`,<><TechnicalDrawing surface={surface} members={members}/><Schedule items={groupMembers(rafters.map(r=>({...r,material:'Стропило'}))).map(g=>({name:`${mark(g.member)}`,profile:g.member.profile,length:g.member.length,qty:g.qty}))}/><p>Развёрнутая длина по скату, включая свесы. Стыковка, врубки и связевые элементы по рабочим узлам.</p></>);
  }
  const lathGroups=new Map();for(const r of report.assembly.laths||[]){const key=r.faceId||r.name;if(!lathGroups.has(key))lathGroups.set(key,[]);lathGroups.get(key).push(r);}
  for(const [index,[key,raw]]of report.settings.roofDesign?.enabled?[]:[...lathGroups].entries()){
    const face=report.assembly.roofModel?.faces.find(f=>f.id===key),along=report.assembly.axis==='x'?0:1,origin=Math.min(...raw.map(r=>r.a[along]));
    const battens=face?surfaceDrawingMembers({roofPlacement:face},raw):raw.map(r=>({...r,a:[r.a[along]-origin,r.slopeY],b:[r.b[along]-origin,r.slopeY]}));
    const points=battens.flatMap(r=>[r.a,r.b]),xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),s={id:key,name:raw[0].name,horizontal:true,geometry:face?[[face.polygon]]:[[[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]]]]};
    add(`Обрешётка · ${face?`СК${report.assembly.roofModel.faces.findIndex(f=>f.id===face.id)+1} · `:''}${raw[0].name} · участок ${index+1}`,<><TechnicalDrawing surface={s} members={battens}/><Schedule items={groupMembers(battens).map((g,i)=>({position:i+1,name:mark(g.member),profile:g.member.profile,length:g.member.length,qty:g.qty}))}/><p>Доски и сечения из текущего проекта. Каждый скат показан отдельно в собственной плоскости. Контробрешётка, первый ряд и крепление — по выбранному покрытию и рабочим узлам.</p></>);
  }
  for(const [i,rows]of chunks(groupMembers(report.members.filter(m=>['Обвязка','Кровля'].includes(m.surface)||m.source==='Проектная опора')),18).entries())add(`Обвязка и несущие элементы · ${i+1}`,<Schedule items={rows.map(g=>({name:`${mark(g.member)} · ${g.member.material}`,profile:g.member.profile,length:g.member.length,qty:g.qty}))}/>);
  for(const [i,groups]of chunks(report.panelGroups,6).entries())add(`Каталог одинаковых панелей · ${i+1}`,<div className="album-parts">{groups.map(({part,qty})=><article key={part.id}><h3>{mark(part)} · ×{qty}</h3><TechnicalDrawing surface={{...part,geometry:[part.shape],horizontal:true,name:part.id}} parts={[part]}/><p>{num(part.width)}×{num(part.height)}×{part.thickness} мм</p></article>)}</div>);
  for(const [i,rows]of chunks(partitionRows,16).entries())add(`Закупка перегородок · ${i+1}`,<><Schedule items={rows}/><p>Отдельный заказ перегородок, не суммировать повторно с общим заказом дома. Доски без дополнительного запаса; крепёж из сметы и явно заданных проектных количеств.</p>{procurement.unplaced.length?<p>Не размещены в досках: {procurement.unplaced.join(', ')}. Заказ неполный.</p>:null}{!procurement.screws.length&&!procurement.manual.some(r=>r.valid)?<p>Крепёж каркасных перегородок не задан — уточнить по рабочим узлам.</p>:null}</>);
  for(const [i,groups]of chunks(groupMembers(report.members.filter(m=>m.surfaceId?.includes('-ПГ')&&!m.excluded)),18).entries())add(`Сводная деталировка перегородок · ${i+1}`,<Schedule items={groups.map(g=>({name:`${g.member.material} · ${mark(g.member)+' и однотипные'}`,profile:g.member.profile,length:g.member.length,qty:g.qty}))}/>);
  for(const page of panelCutMapPages(report))add(`Карты раскроя SIP · ${page.format.height}×${page.format.width} · ${page.format.thickness} мм · ${page.page}`,<PanelCutMapPage page={page} report={report}/>);
  const ordered=orderAlbumPages(pages);pages.splice(0,pages.length,...ordered);
  const contentsCount=Math.ceil((pages.length-1)/32);
  const contents=chunks(pages.slice(1).map((p,i)=>({title:p.title,page:i+2+contentsCount})),32).map((list,i)=>({title:`Ведомость листов монтажного альбома${i?` · ${i+1}`:''}`,content:<div className="album-contents">{chunks(list,16).map((column,j)=><table key={j}><thead><tr><th>Лист</th><th>Наименование</th></tr></thead><tbody>{column.map(row=><tr key={row.page}><td>{row.page}</td><td>{row.title}</td></tr>)}</tbody></table>)}</div>}));
  pages.splice(1,0,...contents);
  return pages.map((page,i)=>({...page,id:String(i+1)}));
}
export default function MountingAlbum({project,report,pages:givenPages,selectedIds,paper='A3',preview=false}) {
  const pages=trimDocumentContents(givenPages||buildMountingPages(report,{project}));
  const source=trimDocumentContents(preview?pages:selectedIds?pages.filter(page=>selectedIds.includes(page.id)):pages);
  const chosen=preview&&selectedIds?source.filter(p=>selectedIds.includes(p.id)):source;
  return <div className={`${preview?'drawing-preview':'production-print'} mounting-album paper-${paper}`}>
    {chosen.map(page=>{const index=source.findIndex(p=>p.id===page.id),contentsIndex=source.filter(p=>p.title.startsWith('Ведомость листов')).findIndex(p=>p.id===page.id),content=contentsIndex>=0?<div className="album-contents">{chunks(source.filter(p=>!p.title.startsWith('Ведомость листов')).slice(contentsIndex*32,(contentsIndex+1)*32),16).map((list,i)=><table key={i}><thead><tr><th>Лист</th><th>Наименование</th></tr></thead><tbody>{list.map(p=><tr key={p.id}><td>{source.findIndex(row=>row.id===p.id)+1}</td><td>{p.title}</td></tr>)}</tbody></table>)}</div>:page.content;return content?.type===PanelCutMapPage?<section className="mounting-sheet" key={page.id}><div className="mounting-content">{content}</div></section>:<DrawingSheet key={page.id} project={project} title={page.title} id={index+1} total={source.length} paper={paper} preview={preview} revision={report.revision} orientation={page.orientation} layout={page.layout}>{content}</DrawingSheet>;})}
  </div>;
}
