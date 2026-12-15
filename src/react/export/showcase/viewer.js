// Orthographic software renderer. Depth testing works even in offline browsers without WebGL.
function makeRenderer(canvas,model) {
  const ctx=canvas.getContext('2d',{alpha:true});
  const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
  const meshes=model.meshes.map(([material,flags,points,indices])=>{
    for(let i=0;i<points.length;i++){
      const n=i%3;
      min[n]=Math.min(min[n],points[i]);max[n]=Math.max(max[n],points[i]);
    }
    return {material,flags,points,indices,projected:new Float32Array(points.length)};
  });
  const center=min.map((v,i)=>(v+max[i])/2);
  const W=max[0]-min[0],D=max[1]-min[1],H=max[2]-min[2];
  const diameter=Math.max(1,Math.hypot(W,D,H));
  const palette={wall:[225,188,144],wood:[188,138,88],roof:[73,82,89],glass:[96,134,148],
    frame:[52,57,58],door:[132,82,48],floor:[236,213,183],inside:[246,231,211],
    deck:[204,152,99],stone:[139,138,131]};
  const basis=(a,b)=>{
    const x=Math.sin(a),y=Math.cos(a),s=Math.sin(b),c=Math.cos(b);
    return [y,-x,0,x*s,y*s,-c,x*c,y*c,s];
  };
  const sun=basis(1.34,.83);
  const shadowSize=1024,lightScale=(shadowSize-8)/diameter;
  const shadows=new Float32Array(shadowSize**2);
  const faces=[];
  for(const mesh of meshes) {
    const {points:p,indices:idx,material}=mesh;
    for(let i=0;i<p.length;i++) p[i]-=center[i%3];
    mesh.offset=faces.length;
    for(let j=0;j<idx.length;j+=3) {
      const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3;
      const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2];
      const e=p[c]-p[a],f=p[c+1]-p[a+1],g=p[c+2]-p[a+2];
      const x=v*g-w*f,y=w*e-u*g,z=u*f-v*e,mag=Math.hypot(x,y,z)||1;
      faces.push({nx:x/mag,ny:y/mag,nz:z/mag,material,rgb:palette[material]});
    }
  }

  // Barycentric scan conversion writes only depth and a face id; shade the visible pixels once.
  function raster(basis,scale,width,height,depth,ids,mode,cy) {
    depth.fill(-Infinity);
    const [a,b,,c,d,e,f,g,h]=basis;
    for(const mesh of meshes) {
      if((mode===1 && mesh.flags&1)||(mode===2 && mesh.flags&2)) continue;
      const {points,indices,projected:q}=mesh;
      for(let i=0;i<points.length;i+=3) {
        const x=points[i],y=points[i+1],z=points[i+2];
        q[i]=width/2+scale*(a*x+b*y);
        q[i+1]=cy+scale*(c*x+d*y+e*z);
        q[i+2]=f*x+g*y+h*z;
      }
      for(let j=0;j<indices.length;j+=3) {
        const A=3*indices[j],B=3*indices[j+1],C=3*indices[j+2];
        const ax=q[A],ay=q[A+1],az=q[A+2],bx=q[B],by=q[B+1],cx=q[C],cy2=q[C+1];
        const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy2-ay;
        const det=ux*vy-uy*vx;
        if(Math.abs(det)<.001) continue;
        const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))), x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)));
        const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy2))), y1=Math.min(height-1,Math.floor(Math.max(ay,by,cy2)));
        const du=vy/det,dv=-uy/det,uz=q[B+2]-az,vz=q[C+2]-az;
        for(let y=y0;y<=y1;y++) {
          let u=(x0-ax)*du-(y-ay)*vx/det,v=(x0-ax)*dv+(y-ay)*ux/det;
          for(let x=x0,i=y*width+x;x<=x1;x++,i++,u+=du,v+=dv) {
            if(u<-.00001||v<-.00001||u+v>1.00001) continue;
            const z=az+u*uz+v*vz;
            if(z>depth[i]+.1) {
              depth[i]=z;
              if(ids) ids[i]=mesh.offset+j/3;
            }
          }
        }
      }
    }
  }
  let shadowMode=-1,depth,ids,img;
  function lightAt(x,y,z,soft) {
    const u=Math.round(shadowSize/2+lightScale*(sun[0]*x+sun[1]*y));
    const v=Math.round(shadowSize/2+lightScale*(sun[3]*x+sun[4]*y+sun[5]*z));
    if(u<3||v<3||u>=shadowSize-3||v>=shadowSize-3)return 1;
    const i=u+v*shadowSize,t=sun[6]*x+sun[7]*y+sun[8]*z+34;
    if(!soft) return shadows[i]>t?0:1;
    let lit=0;
    for(let k=-1;k<=1;k++) {
      const row=i+k*shadowSize;
      lit+=(shadows[row-1]<=t)+(shadows[row]<=t)+(shadows[row+1]<=t);
    }
    return lit/9;
  }
  const fract=x=>x-Math.floor(x);
  return function draw(yaw,pitch,zoom,mode,moving) {
    const box=canvas.getBoundingClientRect();
    if(!box.width||!box.height)return;
    const ratio=Math.min(moving?1:2,Math.sqrt((moving?310000:2900000)/(box.width*box.height)));
    const width=Math.round(box.width*ratio),height=Math.round(box.height*ratio);
    if(!img||width!==canvas.width||height!==canvas.height) {
      canvas.width=width;canvas.height=height;
      depth=new Float32Array(width*height);ids=new Uint32Array(width*height);
      img=ctx.createImageData(width,height);
    }
    if(mode!==shadowMode){
      raster(sun,lightScale,shadowSize,shadowSize,shadows,null,mode,shadowSize/2);
      shadowMode=mode;
    }
    const b=basis(yaw,pitch);
    const fitWidth=Math.hypot(W,D);
    const scale=zoom*Math.min(width*.96/fitWidth,height*.72/(fitWidth*Math.sin(pitch)+H*Math.cos(pitch)));
    const cy=height*.478+(mode===1?-H*.14*scale*Math.cos(pitch):0);
    raster(b,scale,width,height,depth,ids,mode,cy);
    const pixels=img.data;
    const floorZ=-H/2-14;
    const [xx,xy,,yx,yy,yz,zx,zy,zz]=b;
    for(let y=0,i=0;y<height;y++) {
      const py=(y-cy)/scale;
      for(let x=0;x<width;x++,i++) {
        const idx=i*4,px=(x-width/2)/scale;
        let dist=depth[i];
        if(dist===-Infinity) {
          dist=(floorZ-yz*py)/zz;
          const X=xx*px+yx*py+zx*dist,Y=xy*px+yy*py+zy*dist;
          const dx=Math.max(0,Math.abs(X)-W*.42),dy=Math.max(0,Math.abs(Y)-D*.42);
          const shade=(1-lightAt(X,Y,floorZ,!moving))*.13+.21/(1+(dx*dx+dy*dy)/(.0023*diameter*diameter));
          pixels[idx]=62;pixels[idx+1]=48;pixels[idx+2]=36;pixels[idx+3]=255*shade;
          continue;
        }
        const X=xx*px+yx*py+zx*dist,Y=xy*px+yy*py+zy*dist,Z=yz*py+zz*dist;
        const face=faces[ids[i]],{material:mat,nx,ny,nz,rgb}=face;
        const side=nx*zx+ny*zy+nz*zz>0?1:-1;
        const direct=Math.max(0,(nx*sun[6]+ny*sun[7]+nz*sun[8])*side);
        const light=direct?lightAt(X,Y,Z,!moving):0;
        let lum=.765+.11*nz*side+.38*direct*light;
        const along=ny*X-nx*Y;
        if(mat==='wall'||mat==='deck'||mat==='wood'||mat==='door'||mat==='floor') {
          const key=mat==='deck'?X:Math.abs(nz)>.8?Y:along;
          const grain=key/(mat==='deck'?145:128);
          const joints=fract(grain);
          const noise=fract(Math.sin(Math.floor(grain)*31.233)*4538);
          lum*=.965+.075*noise+.018*Math.sin(.28*key+Math.sin(Z*.002));
          if(joints<.046 && mat!=='wood')lum*=.78;
          if(mat==='wall'&&Z<floorZ+650)lum*=.92;
        } else if(mat==='roof') {
          const seam=fract((Math.abs(nx)>Math.abs(ny)?Y:X)/340);
          lum*=seam<.052?.66:seam<.1?1.31:1+.07*Math.sin(seam*3.14);
        } else if(mat==='glass') {
          const height=fract((Z+center[2])/3100);
          const reflection=fract(.00028*along+.00009*Z+.16*yaw);
          lum=.54+.76*height+.055*Math.sin(.0009*along+.0016*Z);
          if(reflection>.48&&reflection<.64)lum+=.13;
          if(reflection>.66&&reflection<.70)lum+=.07;
        }
        if(!moving) {
          const r=Math.max(1,Math.round(ratio*1.35));
          if(depth[i-r]>dist+110||depth[i+r]>dist+110||depth[i-width*r]>dist+110||depth[i+width*r]>dist+110)lum*=.83;
        }
        pixels[idx]=rgb[0]*lum;pixels[idx+1]=rgb[1]*lum;pixels[idx+2]=rgb[2]*lum;pixels[idx+3]=255;
      }
    }
    ctx.putImageData(img,0,0);
  };
}

'use strict';
const data=JSON.parse(document.getElementById('snapshot').textContent);
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const fmt=(n,d=2)=>Number(n).toLocaleString('ru-RU',{maximumFractionDigits:d});
const money=n=>fmt(n,0)+' ₽',area=n=>fmt(n)+' м²';
const add=(parent,tag,text,cls='')=>{
  const node=document.createElement(tag);node.textContent=text;node.className=cls;parent.append(node);return node;
};
const set=(selector,text)=>{$(selector).textContent=text};
const choose=(selector,n)=>all(selector).forEach((el,i)=>el.setAttribute('aria-pressed',String(i===n)));
const size=fmt(data.width,3)+' × '+fmt(data.length,3)+' м';
const floors=data.floors;
const count=floors.reduce((n,f)=>n+f.rooms.length,0);
const priced=data.total!=null;
set('#number',(data.demo?'Пример':priced?'Предложение':'Проект')+(data.number?' № '+data.number:''));
set('time',data.date);
set('.kicker',data.demo?'Демонстрационный проект':'Энергоэффективные технологии');
set('h1','Дом '+size);
document.title='ЭФТ • Дом '+size;
for(const [label,value] of [['Площадь этажей',area(data.area)],['Этажей',floors.length],['Помещений',count]]) {
  const d=add($('.facts'),'div','');add(d,'strong',value);add(d,'span',label);
}
function row(list,key,value) {
  const r=add(list,'div','','row');add(r,'dt',key);add(r,'dd',value);
}
const facts=add($('#spec'),'dl','');
const spec=(group,key)=>data.specs.find(g=>g.title===group)?.rows.find(([k])=>k===key)?.[1];
const roof=spec('Кровля','Тип');
row(facts,'Габариты дома',size);
row(facts,'Площадь помещений',area(data.roomsArea));
if(data.outdoor>0)row(facts,'Террасы и крыльцо',area(data.outdoor));
const height=spec('СИП-конструкции','Высота стен');
if(height)row(facts,'Высота стен',height);
const base=data.specs.find(g=>g.title==='Фундамент и обвязка')?.rows[0];
if(base)row(facts,'Основание',base[0]);
if(roof)row(facts,'Кровля',roof.split(' · ').slice(0,2).join(' · '));
const cover=spec('Кровля','Покрытие');
if(cover)row(facts,'Материал кровли',cover);
add($('#spec'),'h2','Характеристики');
function group(parent,title,value) {
  const item=add(parent,'details',''),summary=add(item,'summary',title);
  if(value!=null)add(summary,'b',money(value));
  return add(item,'dl','');
}
for(const block of data.specs) {
  const list=group($('#spec'),block.title);
  for(const [k,v] of block.rows)row(list,k,v);
}
const note=(s,text)=>add($(s),'p',text,'subtle');
note('#spec','Модель схематическая. Цвета и фактуры условны. Состав поставки указан на вкладке «Состав».');
if(data.model.axesOnly)note('#spec','Часть опор скрыта, так как их размеры или высотные отметки не заданы.');
if(data.model.incomplete)note('#spec','Часть конструкций показана упрощённо или отсутствует. Геометрия требует уточнения.');
for(const block of data.sections) {
  const list=group($('#scope'),block.title,block.cost);
  for(const [name,qty,unit] of block.items)row(list,name,fmt(qty,3)+' '+unit);
}
if(!data.labor)note('#scope','Монтаж исключён из расчёта.');
if(priced) note('#scope','Суммы разделов округлены до рубля. Итог рассчитан до округления.');
add($('.total'),'span',priced?'Итого':'Проект дома');
add($('.total'),'strong',priced?money(data.total):area(data.area));
set('footer p',priced ? data.localPrices ? 'Расчёт по локальным ценам. Актуальность прайса требует проверки.' :
  'Предварительная стоимость на '+data.date+'.' : 'Состав и параметры на '+data.date+'.');

const canvas=$('#model'),scene=$('.scene'),map=$('#map');
const draw=makeRenderer(canvas,data.model);
let mode=0,zoom=1,pitch=.32,yaw=.87,spinning=false,plan=false,frame=0,last=0;
function render(moving=false) {
  if(plan)return;
  draw(yaw,pitch,zoom,mode,moving);
}
function tick(time) {
  frame=0;
  if(spinning)yaw+=Math.min(70,time-last)*.00026;
  last=time;
  render(spinning||touches.size>0);
  if(spinning)queue();
}
function queue(){if(!frame)frame=requestAnimationFrame(tick)}
function spin(value) {
  spinning=value;$('#spin').setAttribute('aria-pressed',String(value));
  set('#spin span',value?'Остановить':'Обзор 360°');last=performance.now();queue();
}
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const scale=f=>{zoom=clamp(zoom*f,.56,3.8);queue()};
$('#spin').onclick=()=>spin(!spinning);
$('#plus').onclick=()=>scale(1.16);
$('#minus').onclick=()=>scale(1/1.16);
$('#home').onclick=()=>{yaw=.87;pitch=mode===1 ? .96 : .32;zoom=1;spin(false)};
all('.modes button').forEach((el,i)=>el.onclick=()=>{
  mode=i;choose('.modes button',mode);pitch=mode===1 ? .96 : .32;zoom=1;spin(false);
});
function expand(){
  const yes=scene.classList.toggle('expanded'),label=yes?'Свернуть':'Развернуть';
  $('#expand').title=label;$('#expand').setAttribute('aria-label',label);
  $('#expand path').setAttribute('d',yes?'M14 4v6h6M20 4l-6 6M4 14h6v6M4 20l6-6':'M14 4h6v6M20 4l-6 6M4 14v6h6M4 20l6-6');
  document.body.style.overflow=yes?'hidden':'';queue();
}
$('#expand').onclick=expand;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&scene.classList.contains('expanded'))expand()});
canvas.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'].includes(e.key))return;
  e.preventDefault();spin(false);
  if(e.key==='Home')$('#home').click();
  if(['+','=','-'].includes(e.key))scale(e.key==='-'?1/1.15:1.15);
  yaw+=e.key==='ArrowRight'?.12:e.key==='ArrowLeft'?-.12:0;
  pitch=clamp(pitch+(e.key==='ArrowUp'?.09:e.key==='ArrowDown'?-.09:0),.09,1.56);
};
const touches=new Map();
const span=()=>{const [a,b]=[...touches.values()];return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
canvas.onpointerdown=e=>{
  spin(false);canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
};
canvas.onpointermove=e=>{
  const prev=touches.get(e.pointerId);if(!prev)return;
  const before=touches.size===2?span():0;
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(before)scale(span()/before);
  else {
    yaw-=(e.clientX-prev.x)*.009;
    pitch=clamp(pitch+(e.clientY-prev.y)*.007,.09,1.56);
  }
  queue();
};
canvas.onlostpointercapture=canvas.onpointerup=canvas.onpointercancel=e=>{touches.delete(e.pointerId);queue()};
canvas.addEventListener('wheel',e=>{
  if(innerWidth<861&&!scene.classList.contains('expanded')&&!e.ctrlKey)return;
  e.preventDefault();scale(Math.exp(-clamp(e.deltaY,-150,150)*.0015));
},{passive:false});
new ResizeObserver(queue).observe(scene);
window.addEventListener('beforeprint',()=>render());
window.addEventListener('afterprint',queue);
$('.print').onclick=()=>{spin(false);window.print()};

function shape(tag,attributes,parent=map) {
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attributes))node.setAttribute(k,v);
  parent.append(node);return node;
}
function showFloor(index) {
  const f=floors[index];map.replaceChildren();$('#rooms').replaceChildren();choose('.floor button',index);
  set('#mapTitle','План • '+f.floor+' этаж');
  const points=[...f.outline,...f.platforms.flat()],xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
  const unit=Math.max(w,h)/42;
  map.setAttribute('viewBox',[x-unit,y-unit,w+unit*2,h+unit*2].join(' '));
  for(const p of f.platforms)shape('polygon',{points:p,fill:'#dcc5a4',stroke:'#9d7d52','stroke-width':45});
  shape('polygon',{points:f.outline,fill:'#fffefa',stroke:'#293c33','stroke-width':150});
  const select=n=>{
    choose('.room',n);
    const room=f.rooms[n];
    set('#mapTitle',f.floor+' этаж · '+room.name+' · '+area(room.area));
    all('#map g polygon').forEach((el,i)=>el.setAttribute('fill',i===n?'#b3d2b9':'#f9faf5'));
  };
  f.rooms.forEach((room,i)=>{
    const g=shape('g',{tabindex:0,role:'button','aria-label':room.name+' '+area(room.area)});
    shape('polygon',{points:room.points,fill:'#f9faf5',stroke:'#506359','stroke-width':60},g);
    const [cx,cy]=room.label;
    shape('circle',{cx,cy,r:unit*1.12,fill:'#224b37'},g);
    shape('text',{x:cx,y:cy+unit*.44,'font-size':unit*1.3,'text-anchor':'middle',fill:'white'},g).textContent=i+1;
    const btn=add($('#rooms'),'button','','room');add(btn,'i',i+1);add(btn,'span',room.name);add(btn,'b',area(room.area));
    btn.onclick=()=>{select(i);if(innerWidth<=860)scene.scrollIntoView({block:'start'})};
    g.onclick=()=>{select(i);if(innerWidth>860&&!scene.classList.contains('expanded'))btn.scrollIntoView({block:'nearest'})};
    g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();g.onclick()}};
  });
  const line=([x1,y1,x2,y2],stroke,width)=>shape('line',{x1,y1,x2,y2,stroke,'stroke-width':width});
  f.walls.forEach(points=>line(points,'#506359',95));
  for(const [glass,...coords] of f.openings) {
    line(coords,'#fffefa',190);
    if(glass)line(coords,'#6497a8',85);
  }
  if(f.rooms.length)select(0);
  else note('#rooms','На этом этаже помещения не выделены.');
}
floors.forEach((f,i)=>{const b=add($('.floor'),'button',f.floor+' этаж');b.onclick=()=>showFloor(i)});
all('.tabs button').forEach((button,index)=>button.onclick=()=>{
  choose('.tabs button',index);plan=index===2;spin(false);
  ['#spec','#scope','#plan'].forEach((s,i)=>$(s).hidden=i!==index);
  $('.content').scrollTop=0;
  for(const s of ['#spin','#model','#home','.controls','.hint'])$(s).hidden=plan;
  map.toggleAttribute('hidden',!plan);$('#mapTitle').hidden=!plan;
  if(plan)showFloor(0);else queue();
  if(innerWidth<=860)scene.scrollIntoView({block:'start'});
});
queue();
