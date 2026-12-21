import { NumberField, Toggle } from './ui.jsx';
import { useProject } from '../state/ProjectContext.jsx';

export default function WindowHeaderControls({result}) {
  const { project, commit } = useProject();
  const settings = project.settings.productionCutting.windowSupportHeaders;
  const enabled = settings?.underPurlins !== false;
  const update = patch => commit(next => {
    const cutting = next.settings.productionCutting;
    cutting.windowSupportHeaders = {...cutting.windowSupportHeaders, ...patch};
    return next;
  });
  return <>
    <Toggle label="Усиление окон под прогонами" checked={enabled}
      onChange={underPurlins => update({underPurlins})} />
    {enabled && <>
      <NumberField label="Опирание с каждой стороны" suffix="мм" min={1} max={1000} step={10}
        value={settings?.bearingMm ?? 150} onChange={bearingMm => update({bearingMm})} />
      <p className="inspector-note">Предварительный узел ЭФТ из трёх досок 50×150 мм. В смете учтён чистый объём досок. Прочность опор и соединений требует расчёта.</p>
      {result?.headers.filter((_, i) => i % 3 === 0).map(board =>
        <p className="inspector-note" key={board.id}>{board.name.split(' · доска')[0]} · 3 шт. по {Math.round(Math.hypot(board.x2-board.x1,board.y2-board.y1))} мм</p>)}
      {result?.issues.map((entry,i) => <p role="alert" key={i}>{entry.message}</p>)}
    </>}
  </>;
}
