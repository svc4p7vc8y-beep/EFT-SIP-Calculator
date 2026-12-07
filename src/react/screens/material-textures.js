import * as THREE from 'three';
import {createOsbTexture} from './osb-texture.js';

// UVs are metres. A fixed seeded pattern avoids changes on rerender and scales with the object.
export function createMaterialTextures(){
 const cache=new Map();
 const get=key=>{
  if(cache.has(key))return cache.get(key);
  if(key==='osb'){const value=createOsbTexture();cache.set(key,value);return value;}
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const c=canvas.getContext('2d'),n=512;let seed=434;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const colors={st15:'#454b50',c21:'#68747a',siding:'#e3e1d8',wood:'#c6a16b',laminate:'#c6ab85',brick:'#9c6651',bitumen:'#746057',shingle:'#555b60',metalTile:'#69524b',wind:'#87918a',vapor:'#e3e5d9',mineral:'#d3ba70',tile:'#d5d2c8',drywall:'#e2e1d9',paint:'#f0eee5',waterproof:'#474c50',csp:'#a7a59b',sectional:'#d4d7d4',roller:'#777f82'};
  c.fillStyle=colors[key]||'#c6a16b';c.fillRect(0,0,n,n);
  const line=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  if(key==='st15'){
   // Approved ST-15 v2: broad flat pans and narrow double-fold ribs, not C-21 waves.
   for(let x=0;x<n;x+=128){const broad=c.createLinearGradient(x,0,x+108,0);broad.addColorStop(0,'rgba(255,255,255,.04)');broad.addColorStop(1,'rgba(0,0,0,.03)');c.fillStyle=broad;c.fillRect(x,0,108,n);
    const rib=c.createLinearGradient(x+108,0,x+128,0);for(const [at,color] of [[0,'rgba(0,0,0,.25)'],[.18,'rgba(0,0,0,.3)'],[.24,'rgba(255,255,255,.24)'],[.38,'rgba(255,255,255,.12)'],[.41,'rgba(0,0,0,.15)'],[.68,'rgba(0,0,0,.12)'],[.73,'rgba(255,255,255,.22)'],[.85,'rgba(0,0,0,.25)'],[1,'rgba(0,0,0,0)']])rib.addColorStop(at,color);c.fillStyle=rib;c.fillRect(x+108,0,20,n);}
  }else if(['c21','metalTile'].includes(key)){
   for(let x=0;x<n;x+=64){const g=c.createLinearGradient(x,0,x+64,0);for(const [at,color]of [[0,'rgba(0,0,0,.26)'],[.18,'rgba(255,255,255,.15)'],[.3,'rgba(255,255,255,.05)'],[.7,'rgba(0,0,0,.03)'],[.82,'rgba(0,0,0,.23)'],[1,'rgba(0,0,0,.26)']])g.addColorStop(at,color);c.fillStyle=g;c.fillRect(x,0,64,n);}
   if(key==='metalTile')for(let y=0;y<n;y+=128){line(0,y,n,6,'rgba(0,0,0,.3)');line(0,y+6,n,3,'rgba(255,255,255,.2)');}
  }else if(['wood','laminate'].includes(key)){
   for(let i=0;i<500;i++){c.strokeStyle=`rgba(${random()>.5?'74,44,20':'255,239,188'},${.02+random()*.07})`;c.beginPath();const y=random()*n;c.moveTo(0,y);c.bezierCurveTo(n*.3,y+random()*6,n*.7,y-random()*6,n,y);c.stroke();}
   for(let y=0;y<n;y+=128){line(0,y,n,2,'rgba(54,39,22,.4)');line(0,y+2,n,2,'rgba(255,255,255,.22)');if(key==='laminate')line((y/128%2)*256,y,2,128,'rgba(54,39,22,.3)');}
  }else if(['siding','sectional','roller'].includes(key)){
   const step=key==='siding'?128:key==='roller'?32:256;
   for(let y=0;y<n;y+=step){const g=c.createLinearGradient(0,y,0,y+step);g.addColorStop(0,'rgba(0,0,0,.2)');g.addColorStop(.08,'rgba(255,255,255,.2)');g.addColorStop(.8,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.1)');c.fillStyle=g;c.fillRect(0,y,n,step);line(0,y,n,2,'rgba(0,0,0,.3)');}
  }else if(['brick','bitumen','shingle','tile'].includes(key)){
   const h=key==='tile'?256:64,w=key==='tile'?256:128;
   for(let y=0;y<n;y+=h)for(let x=-w;x<n;x+=w){const px=x+(y/h%2&&key!=='tile'?w/2:0);line(px,y,w-3,h-3,`rgba(${random()>.5?'255,255,255':'0,0,0'},${.03+random()*.09})`);line(px,y,w,2,key==='brick'?'#c8b6a2':'rgba(0,0,0,.2)');line(px,y,2,h,key==='brick'?'#c8b6a2':'rgba(0,0,0,.16)');}
  }else if(['vapor','wind'].includes(key)){
   for(let x=0;x<n;x+=16){line(x,0,1,n,'rgba(35,51,42,.08)');line(0,x,n,1,'rgba(35,51,42,.08)');}line(0,32,n,3,'rgba(41,77,57,.25)');
  }
  for(let i=0;i<(key==='mineral'?19000:6000);i++){c.fillStyle=`rgba(${random()>.5?'255,255,255':'0,0,0'},${key==='mineral'?.13:.035})`;c.fillRect(random()*n,random()*n,key==='mineral'?2:1,key==='mineral'?7:1);}
  const texture=new THREE.CanvasTexture(canvas);texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  const repeat={st15:[1/.9,1],c21:[1/.8,1],wood:[1,1/.54],laminate:[1/1.2,1/.8],siding:[1,1/.8],sectional:[1,1],roller:[1,1],tile:[1/1.2,1/1.2]}[key]||[1,1];texture.repeat.set(...repeat);cache.set(key,texture);return texture;
 };
 return {get,dispose:()=>{for(const texture of cache.values())texture.dispose();cache.clear();}};
}
export function panelMaterialKey(item,surfaces){
 if(item.materialKey)return item.materialKey;
 if(item.layer==='foundation')return null;
 if(item.timber||item.doorLeaf&&item.id?.endsWith(':leaf')||item.layer==='platforms')return 'wood';
 if(item.layer==='flatCsp')return 'csp';
 if(item.layer==='waterproofing')return 'waterproof';
 if(item.layer==='sheetCover')return item.roofTexture||'c21';
 if(!item.preview&&!item.blocker&&['walls','partitions','floor','interfloor','ceiling','gables','roof','flatOsb'].includes(item.layer))return surfaces.get(item.surfaceId)?.family==='csp-pps'?'csp':'osb';
 return null;
}
