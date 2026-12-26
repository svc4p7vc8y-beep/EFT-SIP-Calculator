import {withGatePrices} from '../data/garage-gates.js';
import {RAILING_LABOR_DEFAULT} from '../data/railing-rates.js';
// Server catalog is an overlay, never an undoable edit to the house plan.
export function applySharedPriceCatalog(project, catalog, revision) {
  if (project.localPriceCatalog || !catalog || !(revision > 0)) return project;
  const priceLab=catalog.priceLab.some(r=>r.id===RAILING_LABOR_DEFAULT.id)?catalog.priceLab:[...catalog.priceLab,{...RAILING_LABOR_DEFAULT}];
  const priceMat=withGatePrices(catalog.priceMat);
  const byId = new Map([...priceMat, ...priceLab].map(row => [row.id, row]));
  const currentPrice = line => {
    if (!line.catalogId) return { ...line, price: Math.max(0, Number(line.price) || 0), pricePending: !(Number(line.price) > 0) };
    const row = byId.get(line.catalogId);
    const price = line.priceOverride !== undefined ? Number(line.priceOverride) : Number(row?.price);
    return { ...line, ...(row ? { kind: row.kind, unit: row.unit } : {}), price: Number.isFinite(price) ? price : 0, pricePending: !(price > 0) };
  };
  return { ...project, priceMat, priceLab, sharedPriceCatalog: { revision, source: 'server' },
    customEstimateLines: (project.customEstimateLines || []).map(currentPrice),
    request: project.request ? { ...project.request, items: (project.request.items || []).map(currentPrice) } : project.request };
}

export function catalogChanges(before, after) {
  const changes = [];
  for (const key of ['priceMat', 'priceLab']) {
    const previous = new Map((before[key] || []).map(row => [row.id, row]));
    for (const row of after[key] || []) {
      const old = previous.get(row.id) || null;
      if (JSON.stringify(old) !== JSON.stringify(row)) changes.push({ key, id: row.id, before: old, after: row });
    }
  }
  return changes;
}

// Restoring a backup affects this project only; it never writes the shared catalog.
export function restoreLocalPrices(project, data, name='Резервный прайс') {
  for (const key of ['priceMat','priceLab']) {
    if (!Array.isArray(data?.[key]) || !data[key].length || data[key].some(row => !row || typeof row.id!=='string' || !Number.isFinite(Number(row.price)) || Number(row.price)<0)) throw new Error('В файле нет корректного прайса материалов и работ');
    if (new Set(data[key].map(row=>row.id)).size!==data[key].length) throw new Error('В прайсе повторяются коды позиций');
  }
  return {...project,priceMat:data.priceMat.map(row=>({...row})),priceLab:data.priceLab.map(row=>({...row})),localPriceCatalog:{name,restoredAt:new Date().toISOString()}};
}

// Compare snapshots by stable ID and numeric price, separately for labour and materials.
export function sharedPriceDifferences(payload, baseline) {
  if (!payload) return [];
  return ['priceMat', 'priceLab'].flatMap(key => {
    const base = new Map(baseline[key].map(row => [row.id, row]));
    const differences = [];
    for (const row of payload[key]) {
      const original = base.get(row.id);
      if (!original || Number(original.price) !== Number(row.price)) {
        differences.push({key, row, original, type: original ? 'changed' : 'added'});
      }
      base.delete(row.id);
    }
    for (const row of base.values()) differences.push({key, row, type: 'missing'});
    return differences;
  });
}

export function priceSync(catalog,project) {
  const current=catalog?.payload, revision=catalog?.revision, confirmed=catalog?.confirmation?.revision;
  const online=catalog?.status==='ready'&&!!current;
  const baseline=confirmed===revision?current:confirmed&&confirmed<revision?catalog.confirmedPayload:null;
  const changes=baseline?.priceLab&&baseline?.priceMat?sharedPriceDifferences(current,baseline):null;
  const local=project?.localPriceCatalog&&current?sharedPriceDifferences(project,current):[];
  const overrides=(Array.isArray(project?.estimateOverrides)?project.estimateOverrides:[]).filter(r=>r?.price!=null&&r.price!=='');
  const manual=(rows,kind)=>(Array.isArray(rows)?rows:[]).filter(r=>r?.priceOverride!=null&&r.priceOverride!=='')
    .map(r=>({id:kind+'-'+(r.id||r.catalogId),name:r.name||r.catalogId||r.id,price:r.priceOverride}));
  return {online,revision,confirmed,changes,local,overrides:[
    ...overrides.map(r=>({...r,id:r.lineId||r.id})),
    ...manual(project?.customEstimateLines,'line'),...manual(project?.request?.items,'request')
  ]};
}

export function parseCatalogPrice(value) {
  const clean = String(value).trim().replace(/(\d)[ \u00a0\u202f](?=\d{3}(?:[ \u00a0\u202f.,]|$))/g, '$1').replace(',', '.');
  return /^\d+(?:\.\d{1,2})?$/.test(clean) && Number(clean) <= 1e9 ? Number(clean) : null;
}

export function isPriceConfirmed(catalog) {
  return catalog.status === 'ready' && catalog.revision > 0 && catalog.confirmation?.revision === catalog.revision;
}
