import * as T from 'three';

// Each belt is longer than the view frustum. The bicycle never leaves x=0;
// only texture coordinates and the roots of these repeated belts move.
export function createWorld(scene) {
  const PI = Math.PI, tau = PI * 2, { sin, cos, abs } = Math;
  let seed = 77213, time = 0;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const range = (a, b) => a + (b-a) * rand();
  const pick = a => a[Math.floor(rand() * a.length)];
  const belts = [], seaTime = {value:0}, mileage = {value:0};
  const paint = new Map();
  const color = c => {
    if (!paint.has(c)) paint.set(c,new T.Color(c));
    return paint.get(c);
  };

  scene.background = new T.Color(0xa4e6f5);
  scene.fog = new T.Fog(0xfce7cd, 17, 99);
  scene.add(new T.HemisphereLight(0xfffbff, 0xffd4ac, 1.78));
  const key = new T.DirectionalLight(0xffefd3,2.32);
  key.position.set(-4.2,11,8);
  key.target.position.set(2,0,0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-9.5,right:9.5,top:9.5,bottom:-9.5,near:.2,far:31});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -.0003;
  key.shadow.normalBias = .018;
  key.shadow.radius = 2;
  scene.add(key,key.target);
  const fill = new T.DirectionalLight(0xe4fbff,1.32);
  fill.position.set(3.1,4.5,-5.8);
  scene.add(fill);

  // The sky and water shaders output display colours directly. Pin the sky to
  // the far plane, independent of camera position, zoom or far clip distance.
  const sky = new T.Mesh(new T.SphereGeometry(1,40,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 dir;
      void main(){dir=position; vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      gl_Position=clip.xyww;}`,
    fragmentShader:`varying vec3 dir;
      void main(){
        vec3 d=normalize(dir);
        float h=max(0.,d.y);
        vec3 c=mix(vec3(1.,.918,.777),vec3(.52,.858,.966),smoothstep(-.02,.165,h));
        c=mix(c,vec3(.079,.568,.917),smoothstep(.092,.493,h));
        float r=distance(d,normalize(vec3(1.,.127,-.585)));
        c=mix(c,vec3(1.,.81,.45),.72*exp(-r*r*18.));
        c=mix(c,vec3(1.,.974,.74),.62*exp(-r*r*97.));
        c=mix(c,vec3(1.,1.,.882),1.-smoothstep(.052,.054,r));
        gl_FragColor=vec4(c,1.);
      }`
  }));
  sky.frustumCulled=false;
  sky.renderOrder=5;
  scene.add(sky);

  const water = new T.Mesh(new T.PlaneGeometry(200,120,80,56).rotateX(-PI/2),new T.ShaderMaterial({
    uniforms:{clockTime:seaTime,travel:mileage},
    vertexShader:`uniform float clockTime, travel;
      varying vec3 w;
      void main(){
        w=(modelMatrix*vec4(position,1.)).xyz;
        float x=w.x+travel;
        w.y+=.081*sin(w.z*1.27+x*.523598776-clockTime*1.56)
             +.056*sin(w.z*2.10-x*.261799388-clockTime*2.05);
        gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      }`,
    fragmentShader:`varying vec3 w;uniform float clockTime,travel;
      float hash(vec2 p,float period){
        vec3 a=fract(vec3(mod(p.x,period),p.y,mod(p.x,period))*.1031);
        a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z);
      }
      float noise(vec2 p,float period){
        vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
        return mix(mix(hash(a,period),hash(a+vec2(1,0),period),b.x),
                   mix(hash(a+vec2(0,1),period),hash(a+1.,period),b.x),b.y);
      }
      void main(){
        vec3 ray=normalize(w-cameraPosition);
        float z=-w.z, x=w.x+travel, t=clockTime;
        vec2 p=vec2(x,z);
        float a=noise(p*vec2(.625,3.)+vec2(t*.16,t*1.22),90.);
        float b=noise(p*vec2(1.75,11.)-vec2(.21*t,t*1.64),252.);
        float wv=.64*a+.36*b;
        vec3 c=mix(vec3(.208,.866,.809),vec3(.019,.576,.799),smoothstep(5.,28.,z));
        c+=vec3(.14,.105,.085)*(wv-.5)+vec3(.25,.22,.15)*(w.y+.65);
        float glint=exp(-pow(abs(ray.z+.505)*7.,1.65));
        c=mix(c,vec3(1.,.933,.733),glint*(.095+.55*smoothstep(.56,.86,wv)));
        float glitter=smoothstep(.815-glint*.16,.866-glint*.16,wv);
        float rim=6.5+.24*sin(1.04719755*x+t*.84)+.55*a;
        float surf=1.-smoothstep(rim-.24,rim+.04,z);
        c=mix(c,vec3(.956,1.,.975),max(.91*glitter,.93*surf));
        c=mix(c,vec3(.83,.942,.936),smoothstep(28.,112.,length(w-cameraPosition))*.94);
        gl_FragColor=vec4(c,1.);
      }`
  }));
  water.position.set(50,-.65,-65);
  scene.add(water);

  // Static meshes are baked into flat-shaded vertex-colour geometry once.
  // One instanced draw call per belt, regardless of the number of trees/rocks.
  const rockVerts = new T.DodecahedronGeometry(1).getAttribute('position');
  const puffVerts = new T.SphereGeometry(1,10,5).toNonIndexed().getAttribute('position');
  function batch() {
    const xyz=[], rgb=[];
    function tri(c,a,b,d) {
      xyz.push(...a,...b,...d);
      const p=color(c);
      rgb.push(p.r,p.g,p.b,p.r,p.g,p.b,p.r,p.g,p.b);
    }
    function quad(c,a,b,d,e) {tri(c,a,b,d);tri(c,d,e,a)}
    function box(c,x,y,z,l,h,w) {
      const a=x-l*.5,b=x+l*.5,f=z-w*.5,g=z+w*.5,m=y-h*.5,n=y+h*.5;
      const p=[a,m,f],q=[b,m,f],r=[b,m,g],s=[a,m,g],t=[a,n,f],u=[b,n,f],v=[b,n,g],j=[a,n,g];
      quad(c,t,j,v,u);quad(c,q,p,t,u);quad(c,r,q,u,v);quad(c,s,r,v,j);quad(c,p,s,j,t);
    }
    function rock(c,x,y,z,sx,sy,sz,angle=0,verts=rockVerts) {
      const C=cos(angle),S=sin(angle);
      const pt=i=>{
        const a=verts.getX(i)*sx,b=verts.getZ(i)*sz;
        return [x+a*C-b*S,y+verts.getY(i)*sy,z+a*S+b*C];
      };
      for(let i=0;i<verts.count;i+=3) tri(c,pt(i),pt(i+1),pt(i+2));
    }
    function cone(c,a,b,r,top,n=8) {
      const pt=(q,r,i)=>[q[0]+r*cos(i*tau/n),q[1],q[2]+r*sin(i*tau/n)];
      for(let i=0;i<n;i++){
        quad(c,pt(a,r,i),pt(b,top,i),pt(b,top,i+1),pt(a,r,i+1));
        if(top>0)tri(c,b,pt(b,top,i+1),pt(b,top,i));
      }
    }
    function finish(period=0,rate=1,unlit=false,count=3) {
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
      g.computeVertexNormals();
      const opts={side:T.DoubleSide,vertexColors:true};
      const material=unlit?new T.MeshBasicMaterial(opts):new T.MeshLambertMaterial(opts);
      const mesh=period?new T.InstancedMesh(g,material,count):new T.Mesh(g,material);
      if(period){
        for(let i=0;i<count;i++) mesh.setMatrixAt(i,new T.Matrix4().makeTranslation((i-1)*period,0,0));
        belts.push({mesh,period,rate});
      }
      scene.add(mesh);
      return mesh;
    }
    return {tri,quad,box,rock,cone,finish};
  }

  // The 48 m road texture contains all lane stripes, shoulder paint,
  // subtle wheel tracks, aggregate, and the passing palm silhouettes.
  const width=9.4, tile=48, tx=document.createElement('canvas');
  tx.width=2048;tx.height=512;
  const ctx=tx.getContext('2d');
  const px=x=>tx.width*x/tile, pz=z=>tx.height*(z/width+.5);
  ctx.fillStyle='#677387';ctx.fillRect(0,0,tx.width,tx.height);
  for(const lane of [-2.8,0,2.8])for(const track of [-.68,.68]){
    const mid=pz(lane+track);
    const grad=ctx.createLinearGradient(0,mid-26,0,mid+26);
    grad.addColorStop(0,'#11294d00');grad.addColorStop(.5,'#19213921');grad.addColorStop(1,'#11294d00');
    ctx.fillStyle=grad;ctx.fillRect(0,mid-26,tx.width,52);
  }
  for(let i=0;i<82000;i++){
    ctx.fillStyle=rand()<.5?'#f4e7dd13':'#1028461d';
    ctx.fillRect(rand()*tx.width,rand()*tx.height,range(.7,3.4),range(.45,1.8));
  }
  for(const side of [-1,1]){
    ctx.fillStyle='#ffc158';ctx.fillRect(0,pz(side*4.38)-4,tx.width,8);
    ctx.fillStyle='#fff7de';ctx.fillRect(0,pz(side*4.2)-2.5,tx.width,5);
    for(let j=0;j<8;j++){
      ctx.fillStyle='#fff5dc';ctx.fillRect(px(j*6+1),pz(side*1.4)-4,px(2.96),8);
    }
  }
  const palms=[[4,8.35,7.2],[16,8.5,6.4],[29,8.7,8.2],[39,8.1,6.9]];
  for(const [x,z,h] of palms)for(const offset of [-48,0,48]){
    const a=x+offset+h*.57,b=z-h*.74;
    ctx.save();ctx.translate(px(a),pz(b));ctx.scale(px(1),tx.height/width);
    ctx.beginPath();ctx.moveTo(-.11,0);ctx.lineTo(x+offset-a-.14,z-b);
    ctx.lineTo(x+offset-a+.14,z-b);ctx.lineTo(.13,0);
    for(let j=0;j<10;j++){
      const phi=j*tau/10,d=range(1.8,3.1),ca=cos(phi)*d,sa=sin(phi)*d;
      ctx.moveTo(0,0);ctx.quadraticCurveTo(.5*ca-.105*sa,.5*sa+.105*ca,ca,sa);
      ctx.quadraticCurveTo(.5*ca+.119*sa,.5*sa-.119*ca,0,0);
    }
    ctx.fillStyle='#1e385533';ctx.fill();ctx.restore();
  }
  const asphalt=new T.CanvasTexture(tx);
  asphalt.wrapS=T.RepeatWrapping;
  asphalt.repeat.x=4;asphalt.anisotropy=4;asphalt.colorSpace=T.SRGBColorSpace;
  const road=new T.Mesh(new T.PlaneGeometry(4*tile,width),new T.MeshLambertMaterial({map:asphalt}));
  road.position.set(48,0,0);road.rotation.x=-PI/2;road.receiveShadow=true;
  scene.add(road);
  const ground=batch();
  ground.box(0xf6cf95,48,-.58,2.55,192,1.11,16.5);
  ground.box(0x85bc6d,48,-.389,42.98,192,.72,68);
  ground.finish();

  const coast=batch();
  for(const side of [-1,1]) {
    for(let j=0;j<24;j++){
      coast.box(j%2?0xffeecb:0xd8c2a1,j*2+1,.038,side*4.785,1.98,.136,.225);
      if(j%3===0){
        const x=j*2+.7,z=side*5.135;
        coast.box(0xfff3db,x,.252,z,.165,.554,.165);
        coast.box(0xf99d24,x,.398,z,.178,.107,.178);
      }
    }
  }
  for(let j=0;j<40;j++){
    const x=j*1.2;
    coast.rock(pick([0xad8e77,0xd7ac83,0xae9b87,0x958c81]),x,-.439,range(-5.96,-5.68),
               range(.74,1.22),range(.49,.76),range(.55,.99),range(-.47,.47));
    if(j%2===0)coast.rock(0xdcc3a3,x+.6,-.51,-6.38,range(.34,.71),range(.29,.51),range(.47,.91));
  }
  function palm(x,z,h){
    const drift=range(-1.25,1.25),lean=z<0?-.55:-.93;
    const stem=t=>[x+drift*t*t,h*t-.04,z+lean*(t*t+.2*sin(PI*t))];
    for(let j=0;j<11;j++){
      const t=j/11;
      coast.cone(j%2?0xb97846:0xac663c,stem(t),stem(t+1/11),.254-.107*t,.22-.107*t,7);
    }
    const [sx,sy,sz]=stem(1);
    for(let j=0;j<12;j++){
      const angle=tau*j/12+range(-.108,.108);
      const dx=cos(angle),dz=sin(angle),l=range(.313,.469)*h;
      const high=j%2===0, lift=high?range(.82,1.27):range(.38,.74);
      const droop=high?range(.12,.62):range(.98,1.66);
      const green=pick(high?[0x58ad49,0x82c542,0x6ebe54]:[0x15835a,0x2a9d55,0x359746]);
      const light=pick(high?[0x99cf40,0xa5d849,0x8fcc4b]:[0x46b34e,0x58bb57,0x58a947]);
      function p(t,side=0) {
        const w=.428*Math.pow(Math.max(0,sin(PI*t)),.64);
        const a=l*t-.168*abs(side)*sin(PI*t);
        return [sx+dx*a-dz*w*side,sy+lift*sin(PI*t*.91)-droop*t*t-.32*w*abs(side),sz+dz*a+dx*w*side];
      }
      for(let k=0;k<5;k++){
        const u=k/5,v=(k+1)/5;
        coast.quad(light,p(u),p(u,1),p(v,1),p(v));
        coast.quad(green,p(u),p(v),p(v,-1),p(u,-1));
      }
    }
    for(let k=0;k<3;k++)coast.rock(0x87502d,sx+.19*cos(k*2.1),sy-.142,sz+.19*sin(k*2.1),.18,.23,.18);
  }
  for(const args of palms)palm(...args);
  palm(45.9,-5.51,5.56);
  for(let j=0;j<47;j++){
    const x=range(0,48),z=range(6.45,10.8),r=range(.38,1.22);
    coast.rock(pick([0x368d5d,0x609e54,0x77b640,0x339b6c,0x91c846]),x,.07,z,r*1.42,r*.875,r,range(-.42,.42));
    if(j%3===0){
      for(let k=0;k<4;k++){
        const a=k*tau/4;
        coast.rock(pick([0xff6643,0xff9947,0xffdc56]),x+.49*r*cos(a),.74*r,z+.45*r*sin(a),.119,.134,.141);
      }
    }
  }
  for(let j=0;j<32;j++){
    const x=range(0,48),z=range(5.37,6.87);
    for(let k=-2;k<=2;k++)coast.tri(k%2?0x74ba46:0x409b50,[x-.086,0,z],[x+.086,0,z+.05],[x+.18*k,range(.175,.48),z+.18*cos(k*1.2)]);
  }
  coast.finish(tile,1,false,4);

  // Near green bluffs, blue distant headlands and a stripe-painted lighthouse.
  const hills=batch();
  for(let i=0;i<14;i++){
    const x=i*6,y=range(1.9,6.8);
    hills.rock(pick([0xbd9574,0xe3af84,0xcca186]),x,0,range(17,21),range(6,12),y,range(5,9),range(-.28,.28));
    hills.rock(pick([0x569e5a,0x94bf5c,0x67b275]),x,y*.724,19,6.5,.32*y,6.15);
  }
  hills.finish(84,.78);
  const silhouettes=batch();
  for(let j=0;j<12;j++){
    const h=range(4.5,13.3),x=j*8;
    silhouettes.rock(pick([0x5691a6,0x739cb1,0x549499]),x,-1,range(-71,-64),range(11.1,16.4),h,8,.25);
    silhouettes.rock(0x49827b,x,-1,range(41,48),17,range(7,19),15,.31);
  }
  silhouettes.finish(96,.083);
  const islet=batch(), lx=48,lz=-30;
  for(let i=-5;i<=5;i++){
    const z=lz+range(-1.5,1.5),h=range(.4,1.16)+2.1*(1-(i/5)**2);
    islet.rock(0x586f77,lx+i*1.81,-.8,z,3.5,h,3.46,range(-.41,.41));
    islet.rock(0x5eae77,lx+i*1.81,h*.756-.68,z,2.98,h*.27,2.96);
  }
  const at=h=>[lx,1.46+h,lz];
  for(let i=0;i<3;i++){
    islet.cone(i===1?0xea4433:0xfff4d9,at(i*1.576),at((i+1)*1.576),1.16-i*.149,1.012-i*.149,14);
    islet.box(0x173951,lx-.766+i*.089,2.36+i*1.576,lz+.746-i*.094,.33,.52,.293);
  }
  islet.cone(0x1e3954,at(4.72),at(5.03),1.02,1.02,14);
  islet.cone(0xffdb79,at(5.03),at(6.1),.63,.63,12);
  for(let j=0;j<6;j++){
    const x=lx+.64*cos(tau*j/6),z=lz+.64*sin(tau*j/6);
    islet.box(0x1a3a55,x,7.01,z,.077,1.11,.077);
  }
  islet.cone(0xe63d33,at(6.1),at(7.02),.98,.066,14);
  islet.cone(0x173e54,at(6.94),at(7.69),.064,.054,7);
  for(const j of [-6.1,-4.21,3.49,5.62,7])islet.rock(0x277263,lx+j,1.87,lz+.59,.63,range(1.15,1.83),.58);
  islet.finish(104,.167);

  const fleet=batch();
  for(const [x,z,shade] of [[6.4,-21,0xfa6546],[54,-17,0xffaf3f],[78,-32,0x4495a7]]){
    fleet.rock(0xfff4cd,x,-.53,z,2.44,.462,.708);
    fleet.box(0x28556a,x,-.22,z,3.34,.146,.694);
    fleet.box(0x765144,x,1.51,z,.062,3.62,.067);
    fleet.tri(0xfffae7,[x-.12,.03,z],[x-.12,3.27,z],[x-1.82,.03,z+.465]);
    fleet.tri(shade,[x+.106,.25,z],[x+.106,2.88,z],[x+1.68,.25,z+.36]);
    fleet.tri(shade,[x,3.21,z],[x,3.65,z],[x-.86,3.48,z]);
    fleet.tri(0xf2ffff,[x+1.76,-.498,z+.57],[x-1.75,-.5,z+.67],[x-5.42,-.55,z+1.01]);
  }
  const boats=fleet.finish(90,.38);
  const clouds=batch();
  for(let k=0;k<14;k++){
    const a=-1.46+k*.221,d=range(52,69),h=range(5.4,18);
    if (abs(a+.54)<.15&&abs(h/d-.127)<.087)continue;
    for(let j=-2;j<=2;j++){
      const p=a+j*.043;
      clouds.rock(0xfffdf3,d*cos(p),h+.25*(2-abs(j)),d*sin(p),4.5,range(.55,1.22)*(3-abs(j)),3.87,p,puffVerts);
    }
  }
  const cloudLayer=clouds.finish(0,0,true);

  function update(s,dt) {
    time+=dt||0;
    const d=s.distance||0;
    asphalt.offset.x=(d%tile)/tile;
    seaTime.value=time;
    mileage.value=d%144;
    for(const {mesh,period,rate} of belts)mesh.position.x=-(d*rate%period);
    boats.position.y=.099*sin(time*1.83);
    cloudLayer.rotation.y=.055*sin(time*.056);
  }
  return {update};
}
