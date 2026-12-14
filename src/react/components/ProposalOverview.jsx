export function ProposalOverview({ scope, parameters, options }) {
  if (!scope.length) return null;
  return <section className="proposal-overview" aria-labelledby="proposal-overview-title">
    <h2 id="proposal-overview-title">Что включено в расчёт</h2>
    <p>Краткий состав выбранной комплектации проекта</p>
    <dl>{parameters.filter(group => group.key !== 'excluded').map(group => <div key={group.key} className={group.key === 'internal' ? 'overview-rooms' : undefined}>
      <dt>{group.title}</dt>
      <dd>{group.rows.map(([label, value], i) => <span key={i}>
        {i > 0 && ' • '}<b>{label}</b> {value}
      </span>)}</dd>
    </div>)}</dl>
    <footer>
      {options.includeLabor === false ? 'Монтажные работы исключены; технологический раскрой сохраняется, если он рассчитан. ' : ''}
      {options.includeAccessories === false ? 'Крепёж и сопутствующие расходные материалы исключены. ' : ''}
      Подробный состав разделов приведён далее. Не выбранные в смете позиции в стоимость не входят.
    </footer>
  </section>;
}
