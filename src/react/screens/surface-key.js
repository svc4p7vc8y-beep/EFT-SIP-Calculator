export function panelMaterialKey(item,surfaces,{presentation=false}={}){
 if(item.materialKey)return item.materialKey;
 if(item.layer==='foundation')return item.shape?.[0]?.length ? (item.shape[0].length>6?'steel':'concrete') : null;
 if(item.layer==='existingBuilding')return 'concrete';
 if(item.layer==='platforms'&&item.id?.endsWith(':deck'))return 'deck';
 if(item.layer==='facadeTrim'||item.layer==='drains'||item.layer==='roofEdgeTrim'||item.layer==='flashing')return 'steel';
 if(item.layer==='parapet')return item.family==='csp-pps'?'csp':'osb';
 if(item.layer==='soffit')return 'soffit';
 if(item.doorLeaf&&item.id?.endsWith(':leaf')||item.layer==='platforms')return 'wood';
 if(item.timber)return 'timber';
 if(item.layer==='flatCsp')return 'csp';
 if(item.layer==='waterproofing')return 'waterproof';
 if(item.layer==='sheetCover')return item.roofTexture||'c21';
 if((!item.preview||presentation)&&!item.blocker&&['walls','partitions','floor','interfloor','ceiling','gables','roof','flatOsb'].includes(item.layer))return surfaces.get(item.surfaceId)?.family==='csp-pps'?'csp':'osb';
 return null;
}
