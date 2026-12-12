import { calculateProject } from '../react/calculations/estimate-engine.js';
import {createDefaultProject} from '../react/state/project-model.js';
import {setHouseGeometry} from '../shared/site-layout.js';

export function calculateHouseEstimate(values, extended, elements = [], limits) {
  const project=createDefaultProject();
  const {geometry,plan}=setHouseGeometry(project, values, extended,elements,limits);
  const calculation = calculateProject(project);
  const byKey = new Map(calculation.sections.map(({key,lines}) => [key,lines]));
  const sectionKeys = plan.openings.length ? ['foundation','sip','roof','openings'] : ['foundation','sip','roof'];
  const sections = sectionKeys.map((key) => {
    const lines = key === 'openings'
      ? [...(byKey.get(key) || []), ...(byKey.get('internal') || []).filter(line => line.estimateGroup === 'Межкомнатные двери')]
      : byKey.get(key) || [];
    if (!lines.length || lines.some(({qty, price}) => !Number.isFinite(qty) || !Number.isFinite(price) || price <= 0)) return { key, available:false };
    if (key === 'roof' && geometry.points.length>4 && (!calculation.roof.pitched || calculation.roof.pitchedError)) return { key, available:false };
    const kit = lines.reduce((total, line) => total + (line.kind === 'labor' ? 0 : line.qty * line.price), 0);
    const labor = lines.reduce((total, line) => total + (line.kind === 'labor' ? line.qty * line.price : 0), 0);
    return { key, available:true, kit, assembled:kit + labor };
  });
  const complete = sections.every((section) => section.available);
  return {
    sections, complete,
    kit: complete ? sections.reduce((total, section) => total + section.kit, 0) : null,
    assembled: complete ? sections.reduce((total, section) => total + section.assembled, 0) : null,
    piles: calculation.foundation.totalPiles,
    roofArea: calculation.roof.geometry.totalSlopeArea,
  };
}
