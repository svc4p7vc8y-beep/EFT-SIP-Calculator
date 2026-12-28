// Project once into physical millimetres. Neither camera direction nor
// screen dimensions affect grain direction or the positions of seams.
function roofFinish(face){
  return face.material==='roof'&&['c21','metalTile','shingle','slate','zinc','st15','copper'].includes(face.finish);
}
function canClad(face){
  return face.material==='wall'||face.zone==='gable'||['mineral','wind'].includes(face.finish)&&face.material!=='roof';
}
// A prism stores its bottom and top rings consecutively. Only the faces
// joining the rings expose the edge, including around openings and sloping cuts.
function panelEdge(finish,half,a,b,c){
  return (finish==='osb'||finish==='csp')&&Math.min(a,b,c)<half&&Math.max(a,b,c)>=half;
}
function surfaceUV(face,x,y,z,out=[],key=face.finish){
  const {nx,ny,nz,panel,material,grain}=face;
  const vertical=Math.abs(nz)<.13;
  let u=x,v=y;
  if(vertical){
    u=Math.abs(nx)>.999?y:Math.abs(ny)>.999?x:ny*x-nx*y;
    v=-z;
  }else if(Math.abs(nz)<.999){
    const len=Math.hypot(nx,ny);
    u=(ny*x-nx*y)/len;v=(nx*nz*x+ny*nz*y)/len-len*z;
  }
  if((key==='osb'||key==='deck'&&!vertical)&&panel?.uv&&!face.edge){
    const t=panel.uv,dx=x-t[0],dy=y-t[1],dz=z-t[2];
    u=dx*t[3]+dy*t[4]+dz*t[5];v=-(dx*t[6]+dy*t[7]+dz*t[8]);
  }else if(material==='deck'){u=y;v=x}
  else if(key==='timber'&&grain&&Math.abs(nx*grain[0]+ny*grain[1]+nz*grain[2])<.98){
    const [a,b,c]=grain;
    u=x*a+y*b+z*c;
    v=(ny*c-nz*b)*x+(nz*a-nx*c)*y+(nx*b-ny*a)*z;
  }
  out[0]=u;out[1]=v;return out;
}
function woodAxis(points){
  let longest=0,axis=null;
  for(let j=3;j<points.length/2;j+=3){
    const x=points[j]-points[j-3],y=points[j+1]-points[j-2],z=points[j+2]-points[j-1];
    const length=Math.hypot(x,y,z);
    if(length>longest){longest=length;axis=[x/length,y/length,z/length]}
  }
  return axis;
}
// Both cameras use the same geometry and depth buffer, including in browsers without WebGL.
function readTexture(photo,divisor=1) {
  const width=Math.ceil((photo.naturalWidth||photo.width)/divisor),height=Math.ceil((photo.naturalHeight||photo.height)/divisor);
  const c=document.createElement('canvas');
  c.width=width;c.height=height;
  const ctx=c.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(photo,0,0,width,height);
  return {width,height,pixels:ctx.getImageData(0,0,width,height).data};
}
function sampleLevel(m,u,v,weight,color){
  const tx=u*m.width,ty=v*m.height;
  const x0=tx|0,y0=ty|0,sx=tx-x0,sy=ty-y0;
  const i00=4*(x0+y0*m.width),dx=x0===m.width-1?4*(1-m.width):4;
  const dy=y0===m.height-1?4*m.width*(1-m.height):4*m.width;
  const i10=i00+dx,i01=i00+dy,i11=i01+dx;
  const a=(1-sx)*(1-sy),bb=sx*(1-sy),c=(1-sx)*sy,d=sx*sy,p=m.pixels;
  color[0]+=( p[i00]*a+p[i10]*bb+p[i01]*c+p[i11]*d)*weight;
  color[1]+=(p[i00+1]*a+p[i10+1]*bb+p[i01+1]*c+p[i11+1]*d)*weight;
  color[2]+=(p[i00+2]*a+p[i10+2]*bb+p[i01+2]*c+p[i11+2]*d)*weight;
}
// Shared by the software and WebGL renderers. Elevation changes the length
// of the projected shadows, while the tint controls the facade and glazing.
const lightPresets=[
  {sun:[-.13,.34],ambient:.63,beam:.57,tint:[1.06,1,.97],glow:0},
  {sun:[1.32,.97],ambient:.67,beam:.55,tint:[1,1,1],glow:0},
  {sun:[1.92,.25],ambient:.49,beam:.61,tint:[1.13,.91,.78],glow:.62},
  {sun:[.44,.68],ambient:.33,beam:.19,tint:[.77,.91,1.22],glow:1},
  {sun:[.51,.42],ambient:.56,beam:.55,tint:[1,1,1],glow:0}
];

function illuminate(source,place,season,hour){
  const {width,height}=source;
  const light=lightPresets[hour];
  const pixels=hour===1?source.pixels:source.pixels.slice();
  const result={width,height,pixels,light,place,season,hour};
  if(hour===1)return result;
  // Grade only on selection. Preserve the unlit pixels for the next change.
  const dawn=hour===0,night=hour===3;
  for(let y=0,i=0;y<height;y++){
    const v=y/height;
    const haze=Math.max(0,1-Math.abs(v-.35)*2.8);
    for(let x=0;x<width;x++,i+=4){
      const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
      const brightness=(r+2*g+b)*.25;
      if(night){
        pixels[i]=r*.12+brightness*.054+4;
        pixels[i+1]=g*.19+brightness*.067+6;
        pixels[i+2]=b*.32+brightness*.12+10;
        continue;
      }
      const u=x/width;
      const sun=1/(1+12*(u-(dawn?.21:.81))**2);
      const sky=v<.4 || (place===2&&v<.6) ? Math.min(1,Math.max(0,(b-r+9)/58))*Math.min(1,brightness/150) : 0;
      const wash=haze*(.45+.55*sun);
      if(dawn){
        pixels[i]=r*.94+wash*(53+sky*68)+7;
        pixels[i+1]=g*.86+wash*41+8;
        pixels[i+2]=b*.84+wash*25+17;
      }else{
        pixels[i]=r*.84+wash*(53+sky*142)+brightness*.09;
        pixels[i+1]=g*.57+wash*(27+sky*36)+brightness*.06;
        pixels[i+2]=b*.62+12-wash*sky*62;
      }
    }
  }
  // The three bollards in the village plates keep their position all year.
  if(place===0&&light.glow){
    // Window panes in the distant cottages. Leave their mullions dark.
    for(const [left,right] of [[.064,.077],[.08,.09],[.891,.911],[.914,.927],[.93,.944]]){
      for(let y=Math.round(.366*height);y<.392*height;y++)for(let x=Math.round(left*width);x<right*width;x++){
        const i=4*(y*width+x);
        const intensity=light.glow*(.55+.45*source.pixels[i+1]/255);
        pixels[i]+=224*intensity;pixels[i+1]+=142*intensity;pixels[i+2]+=51*intensity;
      }
    }
    for(const u of [.244,.553,.877]){
      const x0=Math.round(u*width),y0=Math.round(.522*height),radius=Math.round(.042*height);
      for(let y=y0-radius;y<=y0+radius;y++)for(let x=x0-radius;x<=x0+radius;x++){
        const d=((x-x0)**2+(y-y0)**2)/(radius*radius);
        const strength=light.glow*(255*Math.exp(-d*95)+105*Math.exp(-d*5));
        const i=4*(y*width+x);
        pixels[i]+=strength;pixels[i+1]+=.76*strength;pixels[i+2]+=.4*strength;
      }
    }
  }
  return result;
}

// Window glass is a prism with two parallel rings in world millimetres.
// Project the long horizontal span onto the wall, including the frame that
// productionScene insets by min(60, width/8, height/8) on each side.
function windowBands(meshes){
  const bands=[];
  for(const mesh of meshes){
    if(mesh.material!=='glass')continue;
    const p=mesh.points, half=p.length/2;
    let low=Infinity,high=-Infinity,a=0,b=0,width=0;
    for(let i=0;i<half;i+=3){
      low=Math.min(low,p[i+2]);high=Math.max(high,p[i+2]);
      for(let j=0;j<i;j+=3){
        const d=Math.hypot(p[i]-p[j],p[i+1]-p[j+1]);
        if(d>width){width=d;a=i;b=j}
      }
    }
    if(width<1||high<=low)continue;
    const border=Math.min(60,width/6,(high-low)/6);
    bands.push([(p[a]+p[b]+p[a+half]+p[b+half])/4,
      (p[a+1]+p[b+1]+p[a+half+1]+p[b+half+1])/4,
      (p[a]-p[b])/width,(p[a+1]-p[b+1])/width,
      width/2+border,low-border,high+border,0]);
  }
  return bands;
}

function overWindow(bands,x,y,z,nx,ny){
  for(const [cx,cy,tx,ty,r,low,high] of bands){
    if(z>low&&z<high)continue;
    if(Math.abs(nx*ty-ny*tx)<.98)continue;
    if(Math.abs((x-cx)*ty-(y-cy)*tx)>310)continue;
    if(Math.abs((x-cx)*tx+(y-cy)*ty)<=r)return true;
  }
  return false;
}

function makeRenderer(canvas,model) {
  const ctx=canvas.getContext('2d',{alpha:true});
  const min=[Infinity,Infinity,Infinity], max=[-Infinity,-Infinity,-Infinity];
  // Previously issued web links can still contain the old film meshes.
  const meshes=model.meshes.filter(m=>m[4]!=='vapor'&&m[4]!=='wind').map(([material,flags,points,indices,finish,zone])=>{
    if(zone==='gable')flags|=1;
    for(let i=0;i<points.length;i++){
      const n=i%3;
      min[n]=Math.min(min[n],points[i]);max[n]=Math.max(max[n],points[i]);
    }
    return {material,flags,points:Float32Array.from(points),indices,finish,zone,projected:new Float32Array(points.length)};
  });
  const center=min.map((v,i)=>(v+max[i])/2);
  const W=max[0]-min[0],D=max[1]-min[1],H=max[2]-min[2];
  const diameter=Math.max(1,Math.hypot(W,D,H));
  const palette={wall:[225,188,144],wood:[188,138,88],roof:[73,82,89],glass:[96,134,148],
    frame:[52,57,58],door:[132,82,48],floor:[236,213,183],inside:[246,231,211],
    deck:[204,152,99],stone:[139,138,131]};
  // Derive colour zones from the exterior walls, never from the camera angle,
  // terrace overhang or the projected screen coordinates.
  const wallMin=[Infinity,Infinity,Infinity],wallMax=[-Infinity,-Infinity,-Infinity];
  let entrance=null;
  for(const m of meshes){
    if(m.material!=='wall'&&m.material!=='door')continue;
    const p=m.points;
    if(m.material==='door'){
      if(!entrance) {
        entrance=[0,0,0];
        for(let j=0;j<p.length;j++)entrance[j%3]+=p[j]*3/p.length;
      }
    } else if(m.zone!=='gable') {
      for(let j=0;j<p.length;j++){
        const axis=j%3;
        wallMin[axis]=Math.min(wallMin[axis],p[j]);
        wallMax[axis]=Math.max(wallMax[axis],p[j]);
      }
    }
  }
  const bands=windowBands(meshes);
  const span=wallMax.map((end,i)=>Math.max(1,end-wallMin[i]));
  function facadeChoice(choice,face,x,y,z,acrossX) {
    if(!choice.secondary)return choice.primary;
    const axis=acrossX?0:1,pos=axis===0?x:y;
    const u=(pos-wallMin[axis])/span[axis],h=(z-wallMin[2])/span[2];
    let accent=false;
    switch(choice.layout){
      case 'windows': accent=face.zone!=='gable'&&overWindow(bands,x,y,z,face.nx,face.ny);break;
      case 'ends': accent=acrossX;break;
      case 'wings': accent=u<.21||u>.79;break;
      case 'base': accent=h<.34;break;
      case 'upper': accent=h>.53;break;
      case 'band': accent=h>.29&&h<.84;break;
      case 'entry': {
        const target=entrance?(entrance[axis]-wallMin[axis])/span[axis]:.5;
        const onEntry=entrance&&Math.abs((acrossX?y:x)-entrance[1-axis])<550;
        accent=Math.abs(u-(onEntry?target:.5))<.165;
        break;
      }
      case 'gable': accent=face.zone==='gable'||h>.86;break;
      case 'corner': accent=acrossX?u>.69:u<.31;break;
    }
    return accent?choice.secondary:choice.primary;
  }
  const basis=(a,b)=>{
    const x=Math.sin(a),y=Math.cos(a),s=Math.sin(b),c=Math.cos(b);
    return [y,-x,0,x*s,y*s,-c,x*c,y*c,s];
  };
  let sun=basis(.51,.46);
  let sampling=false;
  const visible=(mesh,mode)=>(sampling||!(mesh.flags&4))&&!(mode===1 && (mesh.flags&1) || mode===2 && (mesh.flags&2));
  const shadowSize=1536,lightScale=(shadowSize-8)/diameter;
  const shadows=new Float32Array(shadowSize**2);
  const faces=[];
  for(const mesh of meshes) {
    const {points:p,indices:idx,material}=mesh;
    for(let i=0;i<p.length;i++) p[i]-=center[i%3];
    // In-plane extents follow the actual panel cuts even on angled walls.
    let panel=mesh.finish==='deck'&&Array.isArray(mesh.zone)?{uv:mesh.zone}:null;
    if(mesh.finish==='osb'){
      let longest=0,ux=1,uy=0;
      for(let j=3;j<p.length/2;j+=3){
        const x=p[j]-p[j-3],y=p[j+1]-p[j-2],size=Math.hypot(x,y);
        if(size>longest){longest=size;ux=x/size;uy=y/size}
      }
      let lo=Infinity,hi=-Infinity,low=Infinity,high=-Infinity;
      for(let j=0;j<p.length;j+=3){
        const q=p[j]*ux+p[j+1]*uy;
        lo=Math.min(lo,q);hi=Math.max(hi,q);
        low=Math.min(low,p[j+2]);high=Math.max(high,p[j+2]);
      }
      panel={ux,uy,lo,hi,low,high,uv:Array.isArray(mesh.zone)?mesh.zone:null};
    }
    const grain=mesh.finish==='timber'?woodAxis(p):null;
    mesh.offset=faces.length;
    for(let j=0;j<idx.length;j+=3) {
      const a=idx[j]*3,b=idx[j+1]*3,c=idx[j+2]*3;
      const u=p[b]-p[a],v=p[b+1]-p[a+1],w=p[b+2]-p[a+2];
      const e=p[c]-p[a],f=p[c+1]-p[a+1],g=p[c+2]-p[a+2];
      const x=v*g-w*f,y=w*e-u*g,z=u*f-v*e,mag=Math.hypot(x,y,z)||1;
      const edge=panelEdge(mesh.finish,p.length/2,a,b,c);
      faces.push({edge,grain,panel,zone:mesh.zone,top:mesh.flags&1,finish:mesh.finish,nx:x/mag,ny:y/mag,nz:z/mag,material,rgb:palette[material]});
    }
  }

  // Barycentric scan conversion writes only depth and a face id; shade the visible pixels once.
  function raster(basis,scale,width,height,depth,ids,mode,cy,invCamera=0,cx=width/2) {
    depth.fill(-Infinity);
    const [a,b,,c,d,e,f,g,h]=basis;
    for(const mesh of meshes) {
      if(!visible(mesh,mode))continue;
      const {points,indices,projected:q}=mesh;
      for(let i=0;i<points.length;i+=3) {
        const x=points[i],y=points[i+1],z=points[i+2];
        // z/(1-z/d) is linear in screen space. Invert after the visibility test.
        const dist=f*x+g*y+h*z, k=1/(1-dist*invCamera);
        q[i]=cx+scale*k*(a*x+b*y);
        q[i+1]=cy+scale*k*(c*x+d*y+e*z);
        q[i+2]=dist*k;
      }
      for(let j=0;j<indices.length;j+=3) {
        const A=3*indices[j],B=3*indices[j+1],C=3*indices[j+2];
        const sample=ids&&sampling&&canClad(mesh);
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
            // A flush end board covers the core. Resolve ties without moving
            // the measured surface or changing the light-space depth buffer.
            if(z>depth[i]+.1 || (ids&&z>=depth[i]-.1&&
                (sample||(faces[ids[i]].edge&&mesh.finish==='timber'&&!(sampling&&canClad(faces[ids[i]])))))) {
              depth[i]=z;
              if(ids) ids[i]=mesh.offset+j/3;
            }
          }
        }
      }
    }
  }
  let shadowMode=-1,depth,ids,img;
  let gpu;
  function lightAt(x,y,z) {
    const u=Math.round(shadowSize/2+lightScale*(sun[0]*x+sun[1]*y));
    const v=Math.round(shadowSize/2+lightScale*(sun[3]*x+sun[4]*y+sun[5]*z));
    if(u<3||v<3||u>=shadowSize-3||v>=shadowSize-3)return 1;
    const i=u+v*shadowSize,t=sun[6]*x+sun[7]*y+sun[8]*z+34;
    let lit=0;
    for(let k=-1;k<=1;k++) {
      const row=i+k*shadowSize;
      lit+=(shadows[row-1]<=t)+(shadows[row]<=t)+(shadows[row+1]<=t);
    }
    return lit/9;
  }
  const fract=x=>x-Math.floor(x);
  return function draw(yaw,pitch,zoom,mode,landscape,finish,day,overhead,cover) {
    const choice=mode===0&&finish!=='project'?currentChoice():null;
    sampling=!!choice;
    const used=Object.create(null);
    const box=canvas.getBoundingClientRect();
    if(!box.width||!box.height)return;
    if(gpu===undefined){
      gpu=null;
      if(typeof createShowcaseGpu==='function'){
        try{gpu=createShowcaseGpu({meshes,faces,center,diameter,W,D,wallMin,span,entrance,bands,visible,shadowSize})}
        catch(error){console.warn('3D: software renderer',error)}
      }
    }
    const ratio=Math.min(2.5,4096/Math.max(box.width,box.height),
      Math.sqrt((gpu?3600000:1800000)/(box.width*box.height)));
    const width=Math.max(1,Math.round(box.width*ratio)),height=Math.max(1,Math.round(box.height*ratio));
    if(width!==canvas.width||height!==canvas.height){
      canvas.width=width;canvas.height=height;
      img=null;
    }
    const lighting=landscape?.light||lightPresets[4];
    const shadowKey=mode*16+(landscape?.hour??4)*2+Number(sampling);
    if(shadowKey!==shadowMode){
      sun=basis(...lighting.sun);
      raster(sun,lightScale,shadowSize,shadowSize,shadows,null,mode,shadowSize/2);
      shadowMode=shadowKey;
    }
    const b=basis(yaw,pitch);
    const fitWidth=Math.hypot(W,D);
    const invCamera=overhead ? 0 : 1/(diameter*(landscape ? 1.08 : 1.55));
    let scale=zoom*Math.min(width*.96/fitWidth,height*.72/(fitWidth*Math.sin(pitch)+H*Math.cos(pitch)));
    let cx=width/2,cy=height*.478+(mode===1?-H*.14*scale*Math.cos(pitch):0);
    {
      // Perspective foreshortening displaces the silhouette. Keep the entire
      // building in the default frame, including terraces, during a full orbit.
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(const mesh of meshes) {
        if(!visible(mesh,mode))continue;
        const p=mesh.points;
        for(let j=0;j<p.length;j+=3) {
          const f=1/(1-invCamera*(b[6]*p[j]+b[7]*p[j+1]+b[8]*p[j+2]));
          const x=f*(b[0]*p[j]+b[1]*p[j+1]);
          const y=f*(b[3]*p[j]+b[4]*p[j+1]+b[5]*p[j+2]);
          left=Math.min(left,x);right=Math.max(right,x);
          top=Math.min(top,y);bottom=Math.max(bottom,y);
        }
      }
      if(right>left&&bottom>top) {
        const usableHeight=Math.max(height*.37,Math.min(height*.70,height-175*ratio));
        scale=zoom*Math.min(width*.91/(right-left),usableHeight/(bottom-top),width*1.12/fitWidth);
        cx-=scale*(left+right)/2;
        cy=height*.5-20*ratio-scale*(top+bottom)/2;
      }
    }
    const floorZ=-H/2-(meshes.some(m=>m.material==='stone'&&m.finish==='steel')?0:14);
    const [xx,xy,,yx,yy,yz,zx,zy,zz]=b;
    const tw=landscape?.width||0,th=landscape?.height||0,tex=landscape?.pixels;
    const groundLine=cy+scale*(.56*H-.41*fitWidth*zz);
    const horizon=landscape ? cy+zz*scale/(yz*invCamera) : 0;
    const horizonBlend=Math.max(0,Math.min(1,(pitch-.075)*2));
    const edge=Math.max(-height*.5,Math.min(.61*height,groundLine*(1-horizonBlend)+(horizon+height*.09)*horizonBlend));
    const backScale=Math.min(.94*tw/width,.60*th/Math.max(1,edge));
    const maxShift=(tw-width*backScale)/2;
    // In portrait framing keep a cottage or the jetty to the left of the house.
    const bias=landscape?.place===1?0:Math.min(.86,Math.max(0,1.55-width/height));
    const shift=maxShift*((.93-bias)*Math.sin(yaw-.97)-bias);
    const groundScale=.34*th/Math.max(1,height-edge);
    if(gpu){
      try{
        return gpu({ctx,width,height,scale,cx,cy,invCamera,b,sun,shadowKey,shadows,landscape,
          back:[edge,backScale,shift,groundScale],floorZ,lighting,day,mode,choice,cover});
      }catch(error){
        gpu=null;
        console.warn('3D: software renderer',error);
        return draw(yaw,pitch,zoom,mode,landscape,finish,day,overhead,cover);
      }
    }
    if(!img){
      depth=new Float32Array(width*height);ids=new Uint32Array(width*height);
      img=ctx.createImageData(width,height);
    }
    raster(b,scale,width,height,depth,ids,mode,cy,invCamera,cx);
    const pixels=img.data,uv=[0,0],sample=[0,0,0];
    const grassMix=Math.max(0,Math.min(.8,(pitch-.14)*2.8));
    const texX=new Int32Array(width);
    for(let x=0;x<width;x++)texX[x]=Math.floor(tw*.5+shift+(x-width*.5)*backScale);
    for(let y=0,i=0;y<height;y++) {
      const py=(y-cy)/scale;
      const texY=Math.floor(Math.max(0,Math.min(th-1,th*.635+(y-edge)*(y<edge?backScale:groundScale))));
      const row=tw*texY;
      const rayZ=zz-yz*py*invCamera;
      for(let x=0;x<width;x++,i++) {
        const idx=i*4,px=(x-cx)/scale;
        let dist=depth[i];
        if(dist===-Infinity) {
          dist=(floorZ-yz*py)/rayZ;
          const k=1-invCamera*dist;
          const X=(xx*px+yx*py)*k+zx*dist,Y=(xy*px+yy*py)*k+zy*dist;
          const dx=Math.max(0,Math.abs(X)-W*.42),dy=Math.max(0,Math.abs(Y)-D*.42);
          const groundShadow=dx>diameter*.6||dy>diameter*.6 ? 0 : 1-lightAt(X,Y,floorZ);
          const shade=groundShadow*.13+.21/(1+(dx*dx+dy*dy)/(.0023*diameter*diameter));
          if(landscape) {
            const t=(row+texX[x])*4;
            const contact=rayZ>0&&k>0 ? Math.min(.8,shade*3.26) : 0;
            const falloff=1-.14*((x/width-.5)**2+(.5-y/height)**2);
            const shadeFactor=falloff*(1-contact)*(day?1.03:.93);
            pixels[idx]=tex[t]*shadeFactor*.95+5;
            pixels[idx+1]=tex[t+1]*shadeFactor*.9+5;
            pixels[idx+2]=tex[t+2]*shadeFactor*.94+9;
            if(grassMix>0) {
              const u=Math.abs(fract(X*.000038)*2-1),v=Math.abs(fract(Y*.00022)*2-1);
              const j=4*((Math.floor(th*(.8+.19*v))*tw)+Math.floor(u*(tw-1)));
              const blend=grassMix*shadeFactor;
              for(let channel=0;channel<3;channel++)pixels[idx+channel]=pixels[idx+channel]*(1-grassMix)+tex[j+channel]*blend;
            }
            pixels[idx+3]=255;
            continue;
          }
          pixels[idx]=62;pixels[idx+1]=48;pixels[idx+2]=36;pixels[idx+3]=255*shade;
          continue;
        }
        const k=1/(1+dist*invCamera);
        dist*=k;
        const X=(xx*px+yx*py)*k+zx*dist,Y=(xy*px+yy*py)*k+zy*dist,Z=yz*py*k+zz*dist;
        const face=faces[ids[i]],{material:mat,nx,ny,nz,rgb}=face;
        const side=nx*(zx-X*invCamera)+ny*(zy-Y*invCamera)+nz*(zz-Z*invCamera)>0?1:-1;
        const direct=Math.max(0,(nx*sun[6]+ny*sun[7]+nz*sun[8])*side);
        const light=direct?lightAt(X,Y,Z):0;
        const acrossX=Math.abs(nx)<Math.abs(ny);
        const worldX=X+center[0],worldY=Y+center[1],worldZ=Z+center[2];
        const cladding=canClad(face);
        const key=choice&&cladding ? facadeChoice(choice,face,worldX,worldY,worldZ,acrossX) : cover&&roofFinish(face)?cover:face.finish;
        {
          // The reflection samples the same trees as the background, using the
          // reflected viewing ray rather than a decal attached to the window.
          const up=nz*side, vertical=Math.abs(nz)<.13;
          const incidence=Math.abs(nx*(zx-X*invCamera)+ny*(zy-Y*invCamera)+nz*(zz-Z*invCamera));
          const occlusion=Math.min(1,Math.max(0,(Z-floorZ)/1150));
          let r,g,b;
          const directSun=direct*light;
          let level=(lighting.ambient+.13*up+lighting.beam*directSun)*(.69+.31*occlusion);
          if(landscape&&mat==='glass') {
            const rx=zx-X*invCamera,ry=zy-Y*invCamera,rz=zz-Z*invCamera;
            const len=Math.hypot(rx,ry,rz),dot=nx*rx+ny*ry+nz*rz;
            const tx=fract(Math.atan2(rx-2*dot*nx,ry-2*dot*ny)*.42+.47);
            const ty=Math.min(.66,Math.max(.012,.27-.65*(2*dot*nz-rz)/len));
            const t=4*((ty*th|0)*tw+(tx*tw|0));
            const fresnel=.33+.35*(1-incidence/len)**2;
            r=tex[t]*fresnel+(day?43:46)*(1-fresnel)+13*ty+(day?0:18);
            g=tex[t+1]*fresnel+(day?71:48)*(1-fresnel)+18*ty+(day?0:10);
            b=tex[t+2]*fresnel+(day?87:52)*(1-fresnel)+23*ty+(day?0:5);
            const along=acrossX?worldX:worldY;
            const folds=.84+.075*Math.sin(along*.045)+.04*Math.sin(along*.019);
            const glow=lighting.glow*(1-.46*fresnel)*folds*(.78+.34*fract(worldZ/3100));
            r+=(255-r)*glow;g+=(185-g)*glow;b+=(99-b)*glow;
            level=.94+.18*light;
          } else {
            const texel=key&&(used[key]??=materialMap(key));
            if(texel){
              surfaceUV(face,worldX,worldY,worldZ,uv,key);
              const u=uv[0],v=uv[1];
              // Prefilter high-frequency ridges more strongly at grazing angles.
              const density=texel.density*k/(scale*Math.sqrt(Math.max(.07,incidence)));
              const bias=texel.metal||mat==='deck' ? 1.25 : key==='osb' ? -.25 : 0;
              const lod=Math.min(texel.maps.length-1,Math.max(0,Math.log2(density)+bias));
              const base=Math.floor(lod),mix=lod-base,tx=fract(u/texel.width),ty=fract(v/texel.height);
              sample[0]=sample[1]=sample[2]=0;
              sampleLevel(texel.maps[base],tx,ty,1-mix,sample);
              if(mix>0)sampleLevel(texel.maps[base+1],tx,ty,mix,sample);
              r=sample[0];g=sample[1];b=sample[2];
              if(texel.metal){
                const sheen=1-Math.min(1,incidence);
                const sky=up>0?(day?35:26)*sheen:7*sheen;
                r+=sky;g+=sky*1.06;b+=sky*1.19;
              }
              if(face.panel&&!face.edge&&vertical&&(key==='osb'||key==='csp')){
                const {ux,uy,lo,hi,low,high}=face.panel,q=X*ux+Y*uy;
                const distance=Math.min(q-lo,hi-q,Z-low,high-Z);
                level*=1-.5*Math.max(0,1-distance/Math.max(8,1/(scale*Math.max(.14,incidence))));
              }
              if(choice&&face.top&&key==='timber'){r*=.24;g*=.28;b*=.36}
              if(choice&&mat==='floor'&&vertical){r*=.36;g*=.4;b*=.46}
              if(mat==='door')level*=.68;
              if(mat==='roof'&&!vertical)level*=.92;
            }else{
              [r,g,b]=rgb;
              if(mat==='glass')level=.61+.48*fract(worldZ/3100);
            }
          }
          {
            const d=depth[i]+95;
            const a=Math.max(1,Math.round(scale*38)),c=a*width;
            const near=(depth[i-a]>d)+(depth[i+a]>d)+(depth[i-c]>d)+(depth[i+c]>d);
            level*=1-.115*near;
          }
          if(mat!=='glass'){r*=lighting.tint[0];g*=lighting.tint[1];b*=lighting.tint[2]}
          pixels[idx]=r*level*(1+(day ? .025 : .14)*directSun)+3;
          pixels[idx+1]=g*level+3;
          pixels[idx+2]=b*level*(day?1.06-.07*directSun:1.1-.26*directSun)+5;
          pixels[idx+3]=255;
        }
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
if(data.balconyArea>0)row(facts,'Балконы',area(data.balconyArea));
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
note('#spec','Участок, освещение и отделка показаны для примера. Состав поставки указан на вкладке «Состав».');
if(data.model.axesOnly)note('#spec','Опоры показаны схематично. Размеры и высотные отметки уточняются по проекту.');
if(data.model.incomplete)note('#spec','Часть конструкций показана упрощённо или отсутствует. Геометрия требует уточнения.');
for(const block of data.sections) {
  const list=group($('#scope'),block.title,block.cost);
  for(const [name,qty,unit] of block.items)row(list,name,fmt(qty,3)+' '+unit);
}
if(!data.labor)note('#scope','Монтаж исключён из расчёта.');
if(priced) note('#scope','Суммы разделов округлены до рубля. Итог рассчитан до округления.');
add($('.total'),'span',priced?'Итого':'Проект дома');
add($('.total'),'strong',priced?money(data.total):area(data.area));
set('footer p',priced ?
  'Предварительная стоимость на '+data.date+'.' : 'Состав и параметры на '+data.date+'.');

const canvas=$('#model'),scene=$('.scene'),map=$('#map');
const draw=makeRenderer(canvas,data.model);
let mode=0,zoom=1,pitch=.117,yaw=.94,spinning=false,plan=false,frame=0,last=0;
let landscape=null,outdoor=true,finish='cedar',overhead=false;
const stage=$('.stage');
// Render small previews and the house from the same source textures.
const atlas=$('#atlas'),woodMap=$('#cedar');
const textures=new Map();
const roofTypes=[['c21','Профлист'],['zinc','Фальц'],['metalTile','Металлочерепица'],['shingle','Гибкая черепица'],['slate','Волновой шифер']];
const tones=[['Графит',[68,77,85]],['Серебро',[164,173,179]],['Терракота',[160,71,47]],['Шоколад',[95,66,54]],['Хвоя',[46,88,76]]];
let roofPreview=null;
// Keep seams, relief and grain from the existing texture. Work on a private
// canvas so the wall swatches and the original project textures never change.
function roofPattern(base,tone){
  const source=surfacePattern(base,atlas);
  const c=document.createElement('canvas');
  c.width=source.width;c.height=source.height;
  const g=c.getContext('2d');
  g.drawImage(source,0,0);
  const image=g.getImageData(0,0,c.width,c.height),p=image.data;
  const rgb=tones[tone][1];
  let total=0;
  for(let i=0;i<p.length;i+=4)total+=p[i]+2*p[i+1]+p[i+2];
  const mean=total/p.length;
  for(let i=0;i<p.length;i+=4){
    const value=(p[i]+2*p[i+1]+p[i+2])*.25;
    const gain=value/mean;
    for(let j=0;j<3;j++)p[i+j]=rgb[j]*gain+Math.max(0,value-mean)*.22;
  }
  g.putImageData(image,0,0);
  return c;
}
function materialMap(key,gpuOnly=false){
  if(!key)return null;
  const [base,tone]=key.split(':');
  if(!Object.hasOwn(surfaceSizes,base))return null;
  if(textures.has(key)&&(gpuOnly||textures.get(key).maps.length>1))return textures.get(key);
  const photo=tone!==undefined?roofPattern(base,tone):key==='cedar'&&woodMap.naturalWidth?woodMap:surfacePattern(key,atlas);
  const [width,height]=photo===woodMap?[3260,3630]:surfaceSizes[base];
  const maps=[readTexture(photo)];
  if(!gpuOnly)for(let i=1;i<=7;i++)maps.push(readTexture(photo,2**i));
  const metal=['st15','c21','metalTile','steel','zinc','copper','roller','sectional'].includes(base);
  const entry={width,height,maps,metal,density:maps[0].width/width};
  if(textures.size>=22)textures.delete(textures.keys().next().value);
  textures.set(key,entry);
  return entry;
}
const collections=[
  [
    ['siding','Сайдинг'],['wood','Имитация бруса'],['brick','Под кирпич'],
    ['bitumen','Битумная плитка'],['c21','Профлист С-21'],['st15','Профлист ST-15']
  ],
  [
    ['cedar','Кедр'],['ash','Ясень'],['graphite','Графит'],['walnut','Орех'],
    ['slats','Рейки'],['sage','Шалфей'],['plaster','Штукатурка'],['fiber','Фиброцемент'],
    ['travertine','Травертин'],['zinc','Фальц'],['copper','Медь'],['clinker','Клинкер']
  ],
  [
    ['graphite','Графит и кедр','cedar','entry'],['plaster','Белый и рейки','slats','wings'],
    ['brick','Кирпич и фальц','zinc','upper'],['ash','Ясень и камень','limestone','base'],
    ['zinc','Фальц и орех','walnut','ends'],['sage','Шалфей и дуб','wood','corner'],
    ['travertine','Камень и графит','graphite','band'],['fiber','Панели и медь','copper','corner'],
    ['plaster','Белый и клинкер','clinker','base'],['cedar','Кедр и металл','st15','gable'],
    ['graphiteBrick','Тёмный кирпич и рейки','slats','wings'],['concrete','Бетон и дерево','cedar','entry']
  ]
];
const layouts=[['windows','Над и под окнами'],['entry','У входа'],['ends','Разные стены'],['corner','Угол'],['upper','Верх'],['base','Низ'],['wings','По краям'],['band','Полоса'],['gable','Фронтон и верх']];
const finishes=[...collections[0],...collections[1],['limestone','Известняк'],['graphiteBrick','Тёмный кирпич'],['concrete','Бетон']];
const projectFacade=data.model.facade?.join(', ')||'Без финишной облицовки';
const projectCaption=projectFacade+(data.model.approximate?' · границы зон условные':'');
let groupIndex=1,activeIndex=-1,chosen=null;
const currentChoice=()=>chosen;
function changeChoice(primary,title,secondary,layout){
  chosen={primary,secondary,layout};
  finish=primary;
  const original=primary==='project';
  $('#asBuilt').setAttribute('aria-pressed',String(original&&!roofPreview));
  choose('#samples button',activeIndex);
  $('#windowAccent').setAttribute('aria-pressed',String(layout==='windows'&&groupIndex===2));
  set('#finishNote',original?projectCaption+'. Оттенки условные.':title+' · примерка без изменения сметы');
  queue();
}
function pick(index){
  activeIndex=index;
  choose('#collections button',groupIndex);
  changeChoice(...collections[groupIndex][index]);
}
function drawSamples(){
  const box=$('#samples');
  box.replaceChildren();
  if(groupIndex===4){drawRoof();return}
  if(groupIndex===3)return;
  for(const [index,[key,title,accent]] of collections[groupIndex].entries()){
    const button=add(box,'button','');
    button.title=title;button.setAttribute('aria-label',title);
    button.setAttribute('aria-pressed',String(index===activeIndex));
    const swatch=add(button,'canvas','');
    swatch.width=160;swatch.height=84;
    const ctx=swatch.getContext('2d');
    const face=k=>k==='cedar'&&woodMap.naturalWidth?woodMap:surfacePattern(k,atlas);
    ctx.drawImage(face(key),0,0,160,125);
    if(accent){
      ctx.beginPath();ctx.moveTo(96,0);ctx.lineTo(160,0);ctx.lineTo(160,84);ctx.lineTo(64,84);ctx.clip();
      ctx.drawImage(face(accent),55,0,116,100);
    }
    add(button,'span',title);
    button.onclick=()=>pick(index);
  }
}
function customChoice(){
  const a=$('#primary'),b=$('#secondary');
  if(a.value===b.value)b.value=a.value==='cedar'?'graphite':'cedar';
  const layout=$('#layout');
  changeChoice(a.value,a.selectedOptions[0].text+' + '+b.selectedOptions[0].text+' · '+layout.selectedOptions[0].text,b.value,layout.value);
}
for(const [id,values,initial] of [['primary',finishes,'graphite'],['secondary',finishes,'cedar'],['layout',layouts,'entry']]){
  const node=$('#'+id);
  for(const [key,label] of values)add(node,'option',label).value=key;
  node.value=initial;
  node.onchange=()=>{
    if(id==='secondary'&&node.value===$('#primary').value)$('#primary').value=node.value==='graphite'?'cedar':'graphite';
    customChoice();
  };
}
const hasWindows=data.model.meshes.some(mesh=>mesh[0]==='glass');
$('#layout option[value=windows]').disabled=!hasWindows;
$('#windowAccent').onclick=()=>{
  activeIndex=-1;
  $('#primary').value='plaster';
  $('#secondary').value='cedar';
  $('#layout').value='windows';
  customChoice();
};
const originalRoof=data.model.meshes.find(([material,,,,finish])=>roofFinish({material,finish}))?.[4];
$('#roofTab').hidden=!originalRoof;
function selectRoof(key,tone){
  roofPreview=key?key+':'+tone:null;
  $('#asBuilt').setAttribute('aria-pressed',String(finish==='project'&&!roofPreview));
  set('#roofNote',key?'Крыша — '+roofTypes.find(([k])=>k===key)[1].toLowerCase()+', '+tones[tone][0].toLowerCase()+'. Без изменения сметы.':'');
  if(groupIndex===4)drawRoof();
  queue();
}
function drawRoof(){
  const [key,tone]=roofPreview?.split(':')||[null,'0'];
  const materials=$('#roofTypes'),colors=$('#roofColors');
  if(!materials.children.length){
    for(const [k,name] of roofTypes){
      const button=add(materials,'button','');
      const swatch=add(button,'canvas','');
      swatch.width=160;swatch.height=52;
      add(button,'span',name);
      button.title=name;
    }
  }
  for(const [i,button] of [...materials.children].entries()){
    const [k]=roofTypes[i];
    button.setAttribute('aria-pressed',String(key===k));
    button.onclick=()=>selectRoof(k,tone);
    const swatch=button.firstElementChild;
    swatch.getContext('2d').drawImage(surfacePattern(k,atlas),0,0,160,120);
  }
  const fallback=roofTypes.some(([k])=>k===originalRoof)?originalRoof:'zinc';
  if(!colors.children.length){
    for(const [name,rgb] of tones){
      const chip=add(colors,'button','');
      chip.title=name;chip.setAttribute('aria-label',name);
      chip.style.background='rgb('+rgb.join(',')+')';
    }
  }
  for(const [i,chip] of [...colors.children].entries()){
    chip.onclick=()=>selectRoof(key||fallback,i);
    chip.setAttribute('aria-pressed',String(!!key&&Number(tone)===i));
  }
  $('#roofReset').disabled=!key;
}
$('#roofReset').onclick=()=>selectRoof(null);
function showCollection(index){
  groupIndex=index;
  activeIndex=-1;
  choose('#collections button',index);
  $('#windowAccent').hidden=index!==2||!hasWindows;
  $('#windowAccent').setAttribute('aria-pressed',String(chosen?.layout==='windows'));
  $('#custom').hidden=index!==3;
  $('#samples').hidden=index>=3;
  $('#roofOptions').hidden=index!==4;
  if(index===4&&mode===0&&pitch<.32){pitch=.32;queue()}
  drawSamples();
}
all('#collections button').forEach((el,i)=>el.onclick=()=>{
  showCollection(i);
  if(i===3)customChoice();
});
$('#asBuilt').onclick=()=>{
  if(roofPreview)selectRoof(null);
  activeIndex=-1;
  choose('#collections button',-1);
  changeChoice('project');
};
atlas.onload=()=>{for(const key of textures.keys())if(key!=='osb')textures.delete(key);drawSamples();queue()};
woodMap.onload=()=>{textures.delete('cedar');drawSamples();queue()};
if(atlas.dataset.src)atlas.src=atlas.dataset.src;
if(woodMap.dataset.src)woodMap.src=woodMap.dataset.src;
row(facts,'Фасад по смете',projectCaption);
if(data.model.filtered)note('#spec','В клиентской смете отключена часть позиций. Несущие конструкции показаны для ориентира.');
const world=$('#world'),weather=$('#weather');
const plates=JSON.parse($('#landscapes').textContent);
const groups=['#locations','#seasons','#lighting'];
let selection=[0,1,1],original=null,request=0;
function showPanel(open){
  world.hidden=!open;
  weather.setAttribute('aria-expanded',String(open));
}
weather.onclick=()=>{
  showPanel(world.hidden);
  if(!world.hidden&&world.getBoundingClientRect().bottom>innerHeight)world.scrollIntoView({block:'nearest'});
};
$('#dismiss').onclick=()=>{showPanel(false);weather.focus()};
function syncWeather(){
  const labels=groups.map((group,index)=>{
    const selector=group+' button';
    choose(selector,selection[index]);
    return all(selector)[selection[index]].textContent.trim();
  });
  set('#weather span',labels[0]);
  set('#weather small',labels.slice(1).join(' · '));
  weather.setAttribute('aria-label','Окружение. '+labels.join(', '));
}
async function loadLandscape(){
  const token=++request;
  const [place,season,hour]=selection;
  syncWeather();
  weather.setAttribute('aria-busy','true');
  try{
    // Only the active location and season need decoded pixel buffers.
    if(!original||landscape.place!==place||landscape.season!==season){
      const img=new Image();
      const url=plates[place]?.[season];
      if(!url)throw Error('Missing landscape');
      img.src=url;
      await img.decode();
      if(token!==request)return;
      original=readTexture(img);
    }
    landscape=illuminate(original,place,season,hour);
  }catch{
    if(token!==request)return;
    if(landscape){
      selection=[landscape.place,landscape.season,landscape.hour];
      syncWeather();
    }else{outdoor=false;pitch=defaultPitch()}
  }
  weather.removeAttribute('aria-busy');
  updateScene();queue();
}
groups.forEach((group,index)=>all(group+' button').forEach((button,i)=>{
  button.onclick=()=>{
    if(selection[index]===i)return;
    selection[index]=i;
    loadLandscape();
  };
}));
$('#spin').setAttribute('aria-label','Автоматическое вращение');
$('#above').onclick=()=>{
  overhead=!overhead;
  yaw=overhead?0:.64;pitch=overhead?Math.PI/2:defaultPitch();zoom=1;
  updateScene();spin(false);
};
const setting=$('#setting');
function updateScene() {
  const active=mode===0&&!plan&&!!landscape;
  scene.classList.toggle('outdoor',active&&outdoor);
  setting.hidden=!active;
  weather.hidden=!active||!outdoor;
  if(weather.hidden)showPanel(false);
  $('#finishes').hidden=mode!==0||plan;
  $('#above').hidden=mode===0||plan;
  $('#above').setAttribute('aria-pressed',String(overhead));
  set('#above',overhead?'Перспектива':'Сверху');
  setting.setAttribute('aria-label',outdoor?'В студию':'На участке');
  set('#setting span',outdoor?'В студию':'На участке');
}
function defaultPitch(){return mode===1 ? 1.05 : mode===0&&outdoor&&landscape ? .117 : .32}
setting.onclick=()=>{
  outdoor=!outdoor;updateScene();pitch=defaultPitch();zoom=1;spin(false);
};
loadLandscape();
function render() {
  if(plan||outdoor&&!landscape&&mode===0)return;
  const onSite=mode===0&&outdoor&&landscape;
  draw(yaw,pitch,zoom,mode,onSite||null,finish,onSite?.hour===1,overhead,mode===0?roofPreview:null);
}
function tick(time) {
  frame=0;
  if(spinning)yaw+=Math.min(70,time-last)*.00026;
  last=time;
  render();
  if(spinning)queue();
}
function queue(){if(!frame)frame=requestAnimationFrame(tick)}
function spin(value) {
  if(value&&overhead){overhead=false;pitch=defaultPitch();updateScene()}
  spinning=value;$('#spin').setAttribute('aria-pressed',String(value));
  $('#spin').setAttribute('aria-label',value?'Остановить вращение':'Обзор 360°');
  set('#spin span',value?'Остановить':'Обзор 360°');last=performance.now();queue();
}
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const scale=f=>{zoom=clamp(zoom*f,.56,3.8);queue()};
$('#spin').onclick=()=>spin(!spinning);
$('#plus').onclick=()=>scale(1.16);
$('#minus').onclick=()=>scale(1/1.16);
$('#home').onclick=()=>{overhead=false;yaw=mode===1 ? .64 : .94;pitch=defaultPitch();zoom=1;updateScene();spin(false)};
all('.modes button').forEach((el,i)=>el.onclick=()=>{
  mode=i;choose('.modes button',mode);$('#home').click();
});
function expand(){
  const yes=scene.classList.toggle('expanded'),label=yes?'Свернуть':'Развернуть';
  stage.classList.toggle('expanded',yes);
  $('#expand').title=label;$('#expand').setAttribute('aria-label',label);
  $('#expand path').setAttribute('d',yes?'M14 4v6h6M20 4l-6 6M4 14h6v6M4 20l6-6':'M14 4h6v6M20 4l-6 6M4 14v6h6M4 20l6-6');
  document.body.style.overflow=yes?'hidden':'';queue();
}
$('#expand').onclick=expand;
document.addEventListener('keydown',e=>{if(e.key==='Escape'){
  if(!world.hidden)$('#dismiss').click();
  else if(scene.classList.contains('expanded'))expand();
}});
canvas.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'].includes(e.key))return;
  e.preventDefault();spin(false);
  if(e.key==='Home'){$('#home').click();return}
  if(overhead&&e.key.startsWith('Arrow')){overhead=false;updateScene()}
  if(['+','=','-'].includes(e.key))scale(e.key==='-'?1/1.15:1.15);
  yaw+=e.key==='ArrowRight'?.12:e.key==='ArrowLeft'?-.12:0;
  pitch=clamp(pitch+(e.key==='ArrowUp'?.09:e.key==='ArrowDown'?-.09:0),.025,1.56);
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
    if(overhead){overhead=false;updateScene()}
    yaw-=(e.clientX-prev.x)*.009;
    pitch=clamp(pitch+(e.clientY-prev.y)*.007,.025,1.56);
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
  choose('.tabs button',index);plan=index===2;updateScene();spin(false);
  ['#spec','#scope','#plan'].forEach((s,i)=>$(s).hidden=i!==index);
  $('.content').scrollTop=0;
  for(const s of ['#spin','#model','#home','.controls','.hint'])$(s).hidden=plan;
  map.toggleAttribute('hidden',!plan);$('#mapTitle').hidden=!plan;
  if(plan)showFloor(0);else queue();
  if(innerWidth<=860)scene.scrollIntoView({block:'start'});
});
updateScene();
showCollection(0);
$('#asBuilt').click();
