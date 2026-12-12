import { toolIcons } from '../components/ProjectIcons.jsx';
import { MousePointer2, Hand, Ruler, Type, Construction } from 'lucide-react';

export default function DrawingToolRail({tool,onTool,canMeasure,onSupports,pending}) {
  return <nav className="drawing-tool-rail" aria-label="Инструменты рабочего поля">
    {[["select","Выбор",toolIcons.select],["pan","Двигать поле",Hand],["measure","Размер",toolIcons.dimension],["labels","Подписи",Type]].map(([id,label,Icon])=><button key={id} aria-pressed={tool===id} disabled={pending||(['measure','labels'].includes(id)&&!canMeasure)} onClick={()=>onTool(id)} aria-label={label}><Icon size={20}/></button>)}
    <button onClick={onSupports} disabled={pending} aria-label="Рисовать прогоны, стойки и узлы"><Construction size={20}/></button>
  </nav>;
}
