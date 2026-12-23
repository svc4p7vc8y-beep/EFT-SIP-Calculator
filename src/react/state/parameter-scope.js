// Each switch belongs to a parameter tile. Use the same switch state for the
// checklist, navigation and visible controls, including old combined openings.
const serviceGroups = [
  [
    "Конструктив",
    [
      ["foundation", "Фундамент", "foundation"],
      ["sipFloor", "SIP-пол", "sip"],
      ["sipSecondFloor", "Межэтажное перекрытие / пол 2 этажа", "sip"],
      ["sipWalls", "SIP-стены", "sip"],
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

export function parameterScope(services, floorCount) {
  const available = key => key !== 'sipSecondFloor' || floorCount > 1;
  const enabled = key => key === 'windows' || key === 'doors'
    ? services.openings !== false && services[key] !== false
    : Boolean(services[key]);
  const sections = {};
  const groups = serviceGroups.map(([title, items]) =>
    [title, items.filter(([key]) => available(key))]);
  let total = 0, included = 0;
  for (const [,items] of groups) {
    for (const [key,label,id] of items) {
      const section = sections[id] ??= {included:0, total:0, excluded:[]};
      total++;
      section.total++;
      if (enabled(key)) {
        included++;
        section.included++;
      } else section.excluded.push(label);
    }
  }
  for (const section of Object.values(sections)) {
    section.state = section.included === 0 ? 'off' : section.included < section.total ? 'partial' : 'on';
  }
  return {groups, sections, enabled, available, included, total};
}
