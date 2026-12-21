import * as THREE from 'three';
import { surfacePattern, surfaceSizes } from './surface-patterns.js';
export { panelMaterialKey } from './surface-key.js';

// Keep the texture handles stable while the atlas is decoding. Three.js
// materials, bump maps and cached meshes all reference these same handles.
export function createMaterialTextures(){
  const cache=new Map();
  const atlas=new Image();
  let loaded;
  const ready=new Promise(resolve=>{loaded=resolve});
  atlas.onerror=()=>loaded(false);
  atlas.onload=()=>{
    for(const [key,texture] of cache){
      if(key==='osb')continue;
      texture.image=surfacePattern(key,atlas);
      texture.needsUpdate=true;
    }
    loaded(true);
  };
  atlas.src=new URL('./surface-atlas.webp',import.meta.url).href;
  function get(key){
    if(cache.has(key))return cache.get(key);
    const texture=new THREE.CanvasTexture(surfacePattern(key,atlas));
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=8;
    const [w,h]=surfaceSizes[key]||[1000,1000];
    texture.repeat.set(1000/w,1000/h);
    cache.set(key,texture);
    return texture;
  }
  return {get,ready,dispose(){
    atlas.onload=atlas.onerror=null;
    loaded(false);
    for(const texture of cache.values())texture.dispose();
    cache.clear();
  }};
}
