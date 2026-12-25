import { openingSupplyEnabled } from '../calculations/opening-scope.js';

// Each switch belongs to a parameter tile. Use the same switch state for the
// checklist, navigation and visible controls, including old combined openings.
const serviceGroups = [
  [
    "Конструктив",
    [
      ["foundation", "Фундамент", "foundation"],
      ["sipFloor", "SIP-пол", "sip"],
      ["sipSecondFloor", "Межэтажное перекрытие / пол 2 этажа", "sip"],
      ["sipWalls", "Наружные стены", "sip"],
      ["sipCeiling", "SIP-потолок", "sip"],
      ["partitions", "Перегородки", "partitions"],
      ["roof", "Кровля", "roof"],
    ],
  ],
  [
    "Комплектация",
    [
      ["terrace", "Терраса и крыльцо", "extensions"],
      ["windows", "Окна", "openings"],
      ["doors", "Двери и ворота", "openings"],
      ["delivery", "Доставка", "delivery"],
    ],
  ],
  [
    "Инженерия",
    [
      ["engineeringElectric", "Электрика", "engineering"],
      ["engineeringPlumbing", "Водоснабжение", "engineering"],
      ["engineeringSewerage", "Канализация", "engineering"],
      ["engineeringVentilation", "Вентиляция", "engineering"],
      ["engineeringHeating", "Отопление и тёплый пол", "engineering"],
    ],
  ],
  [
    "Отделка",
    [
      ["internalFinish", "Внутренняя", "internal"],
      ["externalFinish", "Наружная", "external"],
    ],
  ],
];

const sectionByKey = new Map(serviceGroups.flatMap(([,items]) =>
  items.map(([key,,id]) => [key, id])));

export function parameterScope(services, floorCount, paused = {}) {
  const available = key => key !== 'sipSecondFloor' || floorCount > 1;
  const enabled = key => key === 'windows' || key === 'doors'
    ? openingSupplyEnabled(services, key === 'windows' ? 'window' : 'door')
    : Boolean(services[key]);
  const sections = {};
  const switches = {};
  const groups = serviceGroups.map(([title, items]) =>
    [title, items.filter(([key]) => available(key))]);
  let total = 0, included = 0;
  for (const [,items] of groups) {
    for (const [key,label,id] of items) {
      const section = sections[id] ??= {included:0, total:0, excluded:[]};
      (switches[id] ??= {keys:[]}).keys.push(key);
      total++;
      section.total++;
      if (enabled(key)) {
        included++;
        section.included++;
      } else section.excluded.push(label);
    }
  }
  for (const [id,section] of Object.entries(sections)) {
    section.state = section.included === 0 ? 'off' : section.included < section.total ? 'partial' : 'on';
    const control = switches[id];
    const saved = Array.isArray(paused?.[id]) ? paused[id] : [];
    // Only restore known, currently applicable services from a project file.
    const resume = control.keys.filter(key => saved.includes(key));
    control.resume = resume.length ? resume : control.keys;
  }
  return {groups, sections, switches, enabled, available, included, total};
}

// A legacy project may still have the single "openings" gate. Split it before
// changing either switch so the other opening type keeps its effective state.
export function setScopeService(project, key, value) {
  const { services, settings } = project;
  if (key === 'windows' || key === 'doors') {
    const other = key === 'windows' ? 'doors' : 'windows';
    services[other] = openingSupplyEnabled(services, other === 'windows' ? 'window' : 'door');
    services.openings = true;
  }
  services[key] = value;
  const paused = settings.pausedSections;
  if (paused && typeof paused === 'object') {
    delete paused[sectionByKey.get(key)];
    if (!Object.keys(paused).length) delete settings.pausedSections;
  }
  return project;
}

// One history entry for the whole tile. Remember partial selections in this
// project only, so a saved, disabled group can be restored after reopening.
export function setScopeSection(project, id, value, {all = false} = {}) {
  const { services, settings } = project;
  const scope = parameterScope(services, project.meta?.floors, settings.pausedSections);
  const control = scope.switches[id];
  if (!control?.keys) return project;
  const section = scope.sections[id];
  if (value ? (all ? section.state === 'on' : section.included > 0) : section.state === 'off') return project;
  const active = control.keys.filter(scope.enabled);
  for (const key of control.keys) setScopeService(project, key, value && (all || control.resume.includes(key)));
  if (!value && active.length < control.keys.length) {
    settings.pausedSections = {...settings.pausedSections, [id]:active};
  }
  return project;
}
