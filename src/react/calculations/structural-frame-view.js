// Geometry kinds, not material names: a timber deck, finish batten or
// OSB panel is not a frame member even if it uses the same texture.
const framePanels=new Set(['walls','partitions','gables','floor','interfloor','ceiling','roof','parapet']);
const frameBeams=new Set(['supports','portalB','rafters','mauerlat','roofTimbers','binding','trussTemplates']);

export function inStructuralFrame(item){
  if(item.blocker||item.preview||item.lathPreview)return false;
  if(item.pileDisplay||item.layer==='piles')return true;
  if(item.timber&&framePanels.has(item.layer))return true;
  if(!item.a||!item.b)return false;
  if(item.layer==='platforms')return !/:(railing|rail|handrail|tread|stringer|step|deck)(:|-|$)/i.test(item.id);
  return frameBeams.has(item.layer);
}

export function frameLayerKeys(scene){
  const keys=new Set();
  for(const list of [scene.panels,scene.beams])for(const item of list){
    if(!inStructuralFrame(item))continue;
    keys.add(item.name==='Мауэрлат'||item.material?.startsWith('Мауэрлат')?'mauerlat':item.layer);
    if(item.storey)keys.add(item.storey);
  }
  return keys;
}
