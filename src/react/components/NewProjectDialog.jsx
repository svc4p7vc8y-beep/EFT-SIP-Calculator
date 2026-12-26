import {projectDimensions} from '../state/house-dimensions.js';
import { BUILDING_TYPES } from '../data/building-types.js';
import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import {readLibrary} from '../storage/parameter-library.js';
import {templateGroups,fieldText} from '../state/parameter-templates.js';

export default function NewProjectDialog({ onCreate, onClose, owner }) {
  const [library]=useState(()=>{try{return readLibrary(owner)}catch{return []}});
  const [templateId,setTemplateId]=useState('');
  const template=library.find(t=>t.id===templateId);
  const [details, setDetails] = useState({ projectName: '', customer: '', address: '', buildingType: 'Жилой дом', length: '', width: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const size = projectDimensions(details.length, details.width);
  const ready = size && !size.error;
  const update = (key) => (event) => {
    const value = event.target.value;
    setError('');
    setDetails(current => ({ ...current, [key]: value }));
  };
  const submit = async (event) => {
    event.preventDefault();
    if (submitting.current) return;
    if (size?.error) {
      setError(size.error);
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      await onCreate({ ...details, template, length: size?.w ?? null, width: size?.h ?? null });
    } catch (cause) {
      setError(cause.message || 'Не удалось создать проект.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  return <div className="modal-backdrop" role="presentation" onMouseDown={() => { if (!busy) onClose(); }}>
    <form className="modal new-project-modal" role="dialog" aria-modal="true" aria-labelledby="new-project-title" onMouseDown={(event) => event.stopPropagation()} onSubmit={submit}>
      <header><div><h2 id="new-project-title">Новый проект</h2><p>Номер проекта присвоится автоматически.</p></div><button type="button" className="icon-button" onClick={onClose} disabled={busy} aria-label="Закрыть"><X /></button></header>
      <div className="new-project-fields">
        <label>Название проекта<input autoFocus maxLength={120} placeholder="Например, Дом в Сосновке" value={details.projectName} onChange={update('projectName')} /></label>
        <label>Заказчик<input maxLength={120} placeholder="Имя или организация" value={details.customer} onChange={update('customer')} /></label>
        <label>Адрес объекта<input maxLength={200} placeholder="Можно заполнить позже" value={details.address} onChange={update('address')} /></label>
        <label>Тип строения<select value={details.buildingType} onChange={update('buildingType')}>{BUILDING_TYPES.map(type => <option key={type} value={type}>{type}</option>)}</select></label>
        {library.length>0&&<div className="new-project-dimensions">
          <label>Шаблон параметров<select value={templateId} onChange={event=>setTemplateId(event.target.value)}>
            <option value="">Без шаблона</option>{library.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
          </select></label>
          {template&&<details><summary>Выбрано параметров · {Object.keys(template.values).length}</summary>
            {templateGroups.map(g=>{
              const fields=g.fields.filter(f=>Object.hasOwn(template.values,f.path));
              return fields.length?<p key={g.id}><b>{g.title}</b> · {fields.map(f=>f.label+' — '+fieldText(f,template.values[f.path])).join(', ')}</p>:null;
            })}</details>}
        </div>}
        <div className="new-project-dimensions">
          <strong>Наружные габариты дома</strong>
          <div>
            <label>Длина, м<input type="text" inputMode="decimal" placeholder="Например, 11,25" value={details.length} onChange={update('length')} /></label>
            <label>Ширина, м<input type="text" inputMode="decimal" placeholder="Например, 8,5" value={details.width} onChange={update('width')} /></label>
          </div>
          <small aria-live="polite">{ready
            ? `Построим прямоугольный контур ${size.w.toLocaleString('ru-RU')} × ${size.h.toLocaleString('ru-RU')} м. Площадь по наружным стенам ${(size.w * size.h).toLocaleString('ru-RU', {maximumFractionDigits: 2})} м².`
            : 'Заполните обе стороны для прямоугольного дома. Для рисования от руки оставьте оба поля пустыми.'}</small>
        </div>
      </div>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      <footer><button type="button" className="button secondary" onClick={onClose} disabled={busy}>Отмена</button><button type="submit" className="button primary" disabled={busy}>{busy ? 'Создаём проект…' : ready ? 'Создать с контуром' : 'Создать и рисовать'}</button></footer>
    </form>
  </div>;
}
