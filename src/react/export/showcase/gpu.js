// Embedded in the offline presentation. Keep the CPU camera, visibility and
// light-space depth map so switching devices doesn't change the composition.
function createShowcaseGpu({meshes,faces,center,diameter,W,D,wallMin,span,entrance,bands,visible,shadowSize}){
  const target=document.createElement('canvas');
  const gl=target.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:false});
  if(!gl)return null;
  const program=gl.createProgram();
  function attach(type,source){
    const sh=gl.createShader(type);
    gl.shaderSource(sh,'#version 300 es\nprecision highp float;\n'+source);
    gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(program,sh);
    gl.deleteShader(sh);
  }
  const common=`
    uniform bool ground,preview;
    uniform mat3 view;
    uniform vec2 size,focus;
    uniform float scale,inv,diameter;
  `;
  attach(gl.VERTEX_SHADER,common+`
    layout(location=0) in vec3 position;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec2 uv;
    layout(location=3) in vec4 edges;
    layout(location=4) in float endFace;
    out vec3 p,n;
    out vec2 local;
    out vec4 seam;
    void main(){
      p=position;n=normal;local=uv;seam=edges;
      if(ground){
        gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
        return;
      }
      vec3 q=p*view;
      float k=1.-q.z*inv;
      vec2 xy=((focus*2./size-1.)*k+2.*scale*q.xy/size)*vec2(1.,-1.);
      // Resolve coplanar core / edge board ties in the depth buffer only.
      // Keep projected contours, lighting, UVs and the full panel faces intact.
      // In the sample view the same edge carries exterior cladding instead.
      float bias=preview?-.25:.25*endFace;
      gl_Position=vec4(xy,(-q.z+bias)/diameter,k);
    }
  `);
  attach(gl.FRAGMENT_SHADER,common+`
    in vec3 p,n;
    in vec2 local;
    in vec4 seam;
    out vec4 color;
    uniform mat3 sun;
    uniform highp sampler2D shadows;
    uniform sampler2D photo,baseMap,accentMap;
    uniform vec3 lightTint,illumination;
    uniform bool outside,day,glass,panel,gable;
    uniform vec2 footprint;
    uniform vec3 start,span,door,center,tint;
    uniform vec4 back,baseSize,accentSize;
    uniform float floorZ,gain;
    uniform int pattern,bandCount;
    uniform highp sampler2D windowData;

    // Interpolate the comparison results, not the blocker depths.
    float lit(vec3 point){
      vec3 q=point*sun;
      int w=textureSize(shadows,0).x;
      vec2 uv=float(w)*.5+(float(w)-8.)/diameter*q.xy;
      if(any(lessThan(uv,vec2(2.)))||any(greaterThanEqual(uv,vec2(w-2))))return 1.;
      vec2 f=fract(uv);
      float result=0.;
      for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){
        vec2 delta=abs(vec2(x,y)-f);
        vec2 weight=min(vec2(1.),2.-delta);
        float blocker=texelFetch(shadows,ivec2(uv)+ivec2(x,y),0).r;
        result+=weight.x*weight.y*step(blocker,q.z+34.);
      }
      return result/9.;
    }
    vec4 background(){
      vec2 pixel=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y);
      vec2 xy=(pixel-focus)/scale;
      float rz=view[2].z-view[1].z*xy.y*inv;
      float distanceZ=(floorZ-view[1].z*xy.y)/max(rz,.00001);
      float k=1.-inv*distanceZ;
      vec3 point=view*vec3(xy*k,distanceZ);
      vec2 d=max(vec2(0.),abs(point.xy)-footprint*.42);
      float shade=rz>0.&&k>0.? .13*(1.-lit(point))+.21/(1.+dot(d,d)/(.0023*diameter*diameter)):0.;
      if(!outside)return vec4(vec3(62.,48.,36.)/255.,shade);
      vec2 dims=vec2(textureSize(photo,0));
      vec2 uv=vec2(.5,.635)+vec2(back.z+(pixel.x-size.x*.5)*back.y,
        (pixel.y-back.x)*(pixel.y<back.x?back.y:back.w))/dims;
      vec2 offset=pixel/size-.5;
      float light=(1.-.14*dot(offset,offset))*(1.-min(.8,shade*3.26))*(day?1.03:.93);
      return vec4(texture(photo,uv).rgb*vec3(.95,.90,.94)*light+vec3(5.,5.,9.)/255.,1.);
    }
    bool accent(vec3 world,bool across){
      vec3 relative=(world-start)/span;
      float u=across?relative.x:relative.y,h=relative.z;
      if(pattern==9){
        if(gable)return false;
        for(int i=0;i<bandCount;i++){
          vec4 axis=texelFetch(windowData,ivec2(0,i),0);
          vec3 bounds=texelFetch(windowData,ivec2(1,i),0).xyz;
          if(world.z>bounds.y&&world.z<bounds.z)continue;
          vec2 offset=world.xy-axis.xy,normal=vec2(axis.w,-axis.z);
          if(abs(dot(n.xy,normal))<.98||abs(dot(offset,normal))>310.)continue;
          if(abs(dot(offset,axis.zw))<=bounds.x)return true;
        }
        return false;
      }
      if(pattern==1)return across;
      if(pattern==2)return u<.21||u>.79;
      if(pattern==3)return h<.34;
      if(pattern==4)return h>.53;
      if(pattern==5)return h>.29&&h<.84;
      if(pattern==6){
        vec3 entry=(door-start)/span;
        bool nearDoor=abs(across?world.y-door.y:world.x-door.x)<550.;
        return abs(u-(nearDoor?(across?entry.x:entry.y):.5))<.165;
      }
      if(pattern==7)return gable||h>.86;
      if(pattern==8)return across?u>.69:u<.31;
      return false;
    }
    void main(){
      if(ground){color=background();return;}
      vec3 world=p+center,ray=normalize(view[2]-p*inv);
      vec3 N=dot(ray,n)>0.?n:-n;
      float incidence=abs(dot(N,ray));
      float exposure=lit(p);
      float beam=max(0.,dot(N,sun[2]))*exposure;
      float ambient=illumination.x+.13*N.z;
      float level=(ambient+illumination.y*beam)*(.69+.31*smoothstep(0.,1100.,p.z-floorZ));
      vec3 rgb=tint;
      bool across=abs(n.x)<abs(n.y);
      if(outside&&glass){
        vec3 r=reflect(-ray,N);
        vec2 uv=vec2(fract(atan(-r.x,-r.y)*.42+.47),clamp(.27-.65*r.z,.012,.66));
        float fresnel=.33+.35*pow(1.-incidence,2.);
        vec3 glazing=day?vec3(.17,.28,.34):vec3(.18,.19,.205);
        rgb=mix(glazing,texture(photo,uv).rgb,fresnel)+vec3(.05,.07,.09)*uv.y;
        if(!day)rgb+=vec3(.07,.04,.019);
        float along=across?world.x:world.y;
        float folds=.84+.075*sin(along*.045)+.04*sin(along*.019);
        float glow=illumination.z*(1.-.46*fresnel)*folds*(.78+.34*fract(world.z/3100.));
        rgb=mix(rgb,vec3(1.,.725,.388),glow);
        level=.94+.15*exposure;
      }else if(baseSize.x>0.){
        vec2 coord=local;
        if(preview&&abs(n.z)<.13){
          float along=abs(n.x)>.999?world.y:abs(n.y)>.999?world.x:n.y*world.x-n.x*world.y;
          coord=vec2(along,-world.z);
        }
        vec3 first=texture(baseMap,coord/baseSize.xy,baseSize.z*.95).rgb;
        vec3 second=texture(accentMap,coord/accentSize.xy,accentSize.z*.95).rgb;
        bool swap=preview&&accent(world,across);
        rgb=swap?second:first;
        float metal=swap?accentSize.z:baseSize.z;
        float sheen=(1.-incidence)*(N.z>0.?(day?.11:.08):.03);
        rgb+=metal*sheen*vec3(1.,1.06,1.19);
        if(panel&&!preview&&abs(n.z)<.13){
          float edge=min(min(seam.x,seam.y),min(seam.z,seam.w));
          level*=1.-.35*(1.-smoothstep(0.,max(5.,fwidth(edge)),edge));
        }
        level*=gain;
      }else if(glass){
        level=.72+.36*fract(world.z/3100.);
      }
      if(!glass)rgb*=lightTint;
      rgb*=level*vec3(1.+(day?.025:.12)*beam,1.,day?1.05-.06*beam:1.08-.22*beam);
      color=vec4(rgb+vec3(3.,3.,5.)/255.,1.);
    }
  `);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const locations=new Map();
  function loc(name){
    if(!locations.has(name))locations.set(name,gl.getUniformLocation(program,name));
    return locations.get(name);
  }
  const int=(name,v)=>gl.uniform1i(loc(name),Number(v));
  const scalar=(name,v)=>gl.uniform1f(loc(name),v);
  const vec=(name,v)=>gl.uniform3fv(loc(name),v);
  vec('center',center);vec('start',wallMin);vec('span',span);vec('door',entrance||[-1e8,-1e8,0]);
  scalar('diameter',diameter);
  gl.uniform2f(loc('footprint'),W,D);
  const batches=new Map();
  for(const mesh of meshes){
    const id=[mesh.flags,mesh.material,mesh.finish,mesh.zone==='gable'].join(':');
    if(!batches.has(id))batches.set(id,{mesh,items:[]});
    batches.get(id).items.push(mesh);
  }
  const stride=13;
  const vertices=new Float32Array(meshes.reduce((n,m)=>n+m.indices.length*stride,0));
  let i=0;
  for(const batch of batches.values()){
    batch.start=i/stride;
    for(const mesh of batch.items){
      const {points,indices}=mesh;
      for(let j=0;j<indices.length;j++){
        const face=faces[mesh.offset+Math.floor(j/3)];
        const a=indices[j]*3,x=points[a],y=points[a+1],z=points[a+2];
        const [u,v]=surfaceUV(face,x+center[0],y+center[1],z+center[2]);
        vertices.set([x,y,z,face.nx,face.ny,face.nz,u,v],i);i+=8;
        if(face.panel&&!face.edge){
          const {ux,uy,lo,hi,low,high}=face.panel,q=x*ux+y*uy;
          vertices.set([q-lo,hi-q,z-low,high-z],i);
        } else {
          vertices.fill(1e6,i,i+4);
        }
        i+=4;
        vertices[i++]=Number(face.edge);
      }
    }
    batch.count=i/stride-batch.start;
    delete batch.items;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
  [3,3,2,4,1].forEach((size,index)=>{
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,size,gl.FLOAT,false,stride*4,[0,12,24,32,48][index]);
  });
  const anisotropy=gl.getExtension('EXT_texture_filter_anisotropic');
  const strength=anisotropy?Math.min(8,gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):1;
  const uploads=new WeakMap(),blank={width:1,height:1,pixels:new Uint8Array(4)};
  function texture(unit,image=blank){
    gl.activeTexture(gl.TEXTURE0+unit);
    if(uploads.has(image)){gl.bindTexture(gl.TEXTURE_2D,uploads.get(image));return}
    const handle=gl.createTexture();uploads.set(image,handle);
    gl.bindTexture(gl.TEXTURE_2D,handle);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,image.width,image.height,0,gl.RGBA,gl.UNSIGNED_BYTE,image.pixels);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    if(anisotropy)gl.texParameterf(gl.TEXTURE_2D,anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,strength);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  function bind(unit,name,key){
    const map=key&&materialMap(key,true);
    texture(unit,map?.maps[0]);
    gl.uniform4f(loc(name),map?.width||0,map?.height||1,Number(!!map?.metal),0);
  }
  const depth=gl.createTexture();
  int('shadows',0);int('photo',1);int('baseMap',2);int('accentMap',3);
  texture(2);texture(3);
  // One pair of texels per window, independent of the number of wall panels.
  int('bandCount',bands.length);int('windowData',4);
  gl.activeTexture(gl.TEXTURE4);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,2,bands.length||1,0,gl.RGBA,gl.FLOAT,
    bands.length?new Float32Array(bands.flat()):null);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  let lastShadow=-1,lastPhoto=null;
  return function paint({ctx,width,height,scale,cx,cy,invCamera,b,sun,shadowKey,shadows,landscape,back,floorZ,lighting,day,mode,choice,cover}){
    if(gl.isContextLost())throw Error('WebGL context lost');
    if(target.width!==width||target.height!==height){
      target.width=width;target.height=height;
      gl.viewport(0,0,width,height);
    }
    if(lastShadow!==shadowKey){
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,depth);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,shadowSize,shadowSize,0,gl.RED,gl.FLOAT,shadows);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      lastShadow=shadowKey;
    }
    if(lastPhoto&&landscape!==lastPhoto){
      gl.deleteTexture(uploads.get(lastPhoto));
      uploads.delete(lastPhoto);
    }
    lastPhoto=landscape;
    texture(1,landscape||blank);
    gl.uniform3fv(loc('lightTint'),lighting.tint);
    gl.uniform3f(loc('illumination'),lighting.ambient,lighting.beam,lighting.glow);
    gl.uniformMatrix3fv(loc('view'),false,b);gl.uniformMatrix3fv(loc('sun'),false,sun);
    gl.uniform2f(loc('size'),width,height);gl.uniform2f(loc('focus'),cx,cy);
    gl.uniform4fv(loc('back'),back);
    scalar('inv',invCamera);scalar('scale',scale);scalar('floorZ',floorZ);
    int('day',day);int('outside',!!landscape);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    int('ground',true);gl.drawArrays(gl.TRIANGLES,0,3);
    int('ground',false);gl.enable(gl.DEPTH_TEST);
    int('pattern',choice?.secondary?['','ends','wings','base','upper','band','entry','gable','corner','windows'].indexOf(choice.layout):0);
    for(const {start,count,mesh} of batches.values()){
      if(!visible(mesh,mode))continue;
      const mat=mesh.material,gable=mesh.zone==='gable';
      const preview=!!choice&&canClad(mesh);
      const key=preview?choice.primary:cover&&roofFinish(mesh)?cover:mesh.finish;
      int('preview',preview);int('glass',mat==='glass');int('gable',gable);int('panel',key==='osb');
      vec('tint',faces[mesh.offset].rgb.map(c=>c/255));
      scalar('gain',mat==='door'?.68:mat==='roof'?.92:choice&&key==='timber'&&(mesh.flags&1)?.3:1);
      bind(2,'baseSize',key);bind(3,'accentSize',preview&&choice.secondary||key);
      gl.drawArrays(gl.TRIANGLES,start,count);
    }
    if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL draw failed');
    ctx.clearRect(0,0,width,height);
    ctx.drawImage(target,0,0);
  };
}
