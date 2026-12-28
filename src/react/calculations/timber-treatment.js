// Purchased structural sawn timber, once. SIP cores, glued components and
// finished cladding are not counted as untreated boards.
const linearAreas = {'MAT-006':145*45,'MAT-007':195*45,'MAT-008':95*45};
const cubicIds = new Set(['MAT-017','MAT-018','MAT-019','MAT-020','MAT-021','MAT-022',
  'MAT-023','MAT-024','MAT-025','MAT-026','MAT-027','MAT-028','MAT-029','MAT-096','MAT-102','MAT-213']);

export function timberTreatmentVolume(sections) {
  const volume=sections.flatMap(s=>s.lines).reduce((sum,l)=>{
    if (l.kind!=='material'||!(l.qty>0)) return sum;
    if (cubicIds.has(l.catalogId)&&['м³','м3'].includes(l.unit)) return sum+Number(l.qty);
    if (linearAreas[l.catalogId]&&['м.п.','м'].includes(l.unit)) return sum+l.qty*linearAreas[l.catalogId]/1e6;
    return sum;
  },0);
  return Math.round(volume*1000)/1000;
}
