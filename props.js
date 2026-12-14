// Forward is +X; the camera looks along the road, so side silhouettes run along Z.
import * as T from 'three';

const PI = Math.PI, TAU = 2*PI;
const v = (...xyz) => new T.Vector3(...xyz);
const up = v(0,1,0);
const ink = 0x172748, cream = 0xfff5d7, red = 0xf4373d, pink = 0xff7256;
const paint = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide});
const treasure = new T.MeshLambertMaterial({vertexColors:true, side:T.DoubleSide, emissive:0x361600});
const sphere = new T.SphereGeometry(1,14,9), detail = new T.SphereGeometry(1,10,6);
const prototypes = new Map();

// Bake all primitives on one rigid part into a single indexed, vertex-painted mesh.
// The handful of prototypes and their GPU buffers are shared by every spawn.
class Batch {
  p=[]; n=[]; c=[]; indices=[];
  add(g, color, pos, scale=[1,1,1], q=new T.Quaternion()) {
    const {position:p,normal:n}=g.attributes, offset=this.p.length/3;
    const col=new T.Color(color), mat=new T.Matrix4().compose(v(...pos),q,v(...scale));
    const normalMat = new T.Matrix3().getNormalMatrix(mat), a=v();
    for(let i=0;i<p.count;i++){
      a.fromBufferAttribute(p,i).applyMatrix4(mat);
      this.p.push(a.x,a.y,a.z);
      a.fromBufferAttribute(n,i).applyNormalMatrix(normalMat);
      this.n.push(a.x,a.y,a.z);
      this.c.push(col.r,col.g,col.b);
    }
    if(g.index) for(const i of g.index.array) this.indices.push(i+offset);
    else for(let i=0;i<p.count;i++) this.indices.push(i+offset);
  }
  ball(color,pos,scale,rx=0,ry=0,rz=0){
    this.add(Math.max(...scale)<.18?detail:sphere,color,pos,scale,new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)));
  }
  rod(color,a,b,r,r2=r,sides=9){
    const d=v(...b).sub(v(...a)), mid=v(...a).lerp(v(...b),.5);
    this.add(new T.CylinderGeometry(r2,r,d.length(),sides),color,mid.toArray(),[1,1,1],
      new T.Quaternion().setFromUnitVectors(up,d.normalize()));
  }
  triangle(color,a,b,c) {
    const n=v(...b).sub(v(...a)).cross(v(...c).sub(v(...a))).normalize(), col=new T.Color(color);
    const start=this.p.length/3;
    for (const point of [a,b,c]) {this.p.push(...point); this.n.push(n.x,n.y,n.z); this.c.push(col.r,col.g,col.b);}
    this.indices.push(start,start+1,start+2);
  }
  mesh(material=paint){
    const geo=new T.BufferGeometry();
    for(const [name,values] of [['position',this.p],['normal',this.n],['color',this.c]])
      geo.setAttribute(name,new T.Float32BufferAttribute(values,3));
    geo.setIndex(this.indices);
    const obj=new T.Mesh(geo,material);
    obj.castShadow=true;
    return obj;
  }
}

const shadeGeometry = new T.CircleGeometry(1,24).rotateX(-PI/2);
const shades=[];
for(let i=0;i<shadeGeometry.attributes.position.count;i++) shades.push(.038,.053,.09,i===0?.65:0);
shadeGeometry.setAttribute('color',new T.Float32BufferAttribute(shades,4));
const shadeMaterial = new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false});
function shadow(x,z){
  const m=new T.Mesh(shadeGeometry,shadeMaterial);
  m.position.y=.016; m.scale.set(x,1,z);
  return m;
}

function fish(){
  const root=new T.Group(), body=new Batch(), fins=new Batch();
  // Gilt flying fish: bright belly, orange-coral fins, striped back and an eye on either side.
  body.ball(0xffb600,[0,.012,.078],[.189,.241,.385]);
  body.ball(0xffed8f,[0,-.077,.106],[.173,.154,.328],.1);
  body.ball(0xff8e07,[0,.207,.025],[.067,.126,.106],-.77);
  body.ball(cream,[0,.126,.022],[.18,.108,.036],-.38);
  body.ball(cream,[0,.111,-.096],[.159,.089,.03],-.38);
  for(const d of [-1,1]){
    body.ball(cream,[.141*d,.056,.260],[.05,.091,.085]);
    body.ball(ink,[.18*d,.059,.28],[.027,.059,.052]);
    body.ball(0xffffff,[.203*d,.08,.295],[.009,.019,.016]);
    body.ball(0xf57c14,[.155*d,-.03,-.006],[.06,.075,.137],-.37,.15*d);
  }
  body.ball(0xff7731,[0,-.021,.45],[.064,.028,.027]);
  for(const d of [-1,1]){
    fins.ball(0xff7631,[0,.091*d,-.107],[.066,.152,.075],-.72*d);
    fins.ball(0xffb525,[0,.067*d,-.089],[.069,.104,.047],-.72*d);
  }
  const model=new T.Group(), tail=fins.mesh(treasure);
  tail.position.z=-.239;
  model.add(body.mesh(treasure),tail); root.add(model);
  const spark=new Batch();
  for(const [y,z,r] of [[.243,.397,.093],[.053,-.545,.045]]){
    for(let i=0;i<4;i++){
      const angle=i*PI/2,p=(a,l)=>[0,y+l*Math.cos(a),z+l*Math.sin(a)];
      spark.triangle(0xfffacb,p(angle-PI/4,.29*r),p(angle,1.2*r),p(angle+PI/4,.29*r));
      spark.triangle(0xffffff,p(angle-PI/4,.29*r),p(angle+PI/4,.29*r),[0,y,z]);
    }
  }
  const glint=spark.mesh(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
  glint.castShadow=false; root.add(glint);
  return root;
}
function crab(){
  const root=new T.Group(), shell=new Batch();
  shell.ball(red,[0,.347,0],[.367,.27,.558]);
  shell.ball(0xff915c,[-.127,.29,0],[.26,.181,.445]);
  for(const d of [-1,1]) {
    for(let j=0;j<3;j++){
      const x=(j-1)*.242, kn=[x,.265,(.646-.054*Math.abs(j-1))*d], tip=[x*1.39,.018,(.847-.076*Math.abs(j-1))*d];
      shell.rod(red,[x*.651,.29,.34*d],kn,.074,.057);
      shell.ball(pink,kn,[.065,.067,.065]);
      shell.rod(red,kn,tip,.058,.021);
    }
    shell.rod(red,[-.098,.494,.204*d],[-.134,.7,.237*d],.055,.042);
    shell.ball(cream,[-.146,.722,.239*d],[.12,.135,.128]);
    shell.ball(ink,[-.241,.733,.228*d],[.052,.085,.077]);
    shell.ball(0xffffff,[-.282,.758,.207*d],[.021,.028,.023]);
    shell.rod(ink,[-.391,.302,0],[-.383,.31,.062*d],.013,.013);
    shell.rod(ink,[-.383,.31,.062*d],[-.375,.338,.095*d],.013,.012);
    shell.ball(0xff5d46,[-.321,.415,.277*d],[.031,.033,.058]);
    const arm=new Batch();
    arm.rod(red,[0,0,0],[-.042,.208,.292*d],.068,.082);
    arm.ball(red,[-.071,.262,.328*d],[.14,.145,.169]);
    arm.ball(pink,[-.064,.398,.425*d],[.113,.172,.082],.125*d);
    arm.ball(red,[-.064,.379,.242*d],[.108,.142,.074],-.48*d);
    const claw=arm.mesh();
    claw.position.set(-.094,.351,.416*d);
    root.add(claw);
  }
  root.add(shell.mesh(),shadow(.56,1.05));
  return root;
}

function log(){
  const root=new T.Group(), wood=new Batch();
  const a=v(-.134,.32,-.946),b=v(.134,.312,.934),axis=b.clone().sub(a).normalize();
  const along=t=>a.clone().lerp(b,t), dark=0x82452f;
  wood.rod(0xb3693e,a.toArray(),b.toArray(),.322,.308,12);
  for(const [i,r] of [[0,.322],[1,.308]]){
    let end=along(i);
    for(const [color,m] of [[dark,1.01],[0xf3bf72,.879],[0xb46e3e,.636],[0xffcd86,.558],[0xd38e4e,.325]]){
      const next=end.clone().addScaledVector(axis,(i*2-1)*.011);
      wood.rod(color,end.toArray(),next.toArray(),r*m,r*m,14); end=next;
    }
  }
  for(let i=0;i<11;i++){
    const t=i*TAU/11,off=v(-Math.sin(t),Math.cos(t),Math.sin(t)*.14);
    const point=k=>along(k).addScaledVector(off,.31-.012*k).toArray();
    const start=(i%4)*.078+.01,end=.966-((i+1)%3)*.108;
    wood.rod(i%3?dark:0xdd9050,point(start),point(end),.029,.016,6);
  }
  wood.rod(dark,[0,.465,-.245],[-.245,.807,-.425],.148,.115,10);
  wood.rod(0xf8c078,[-.245,.807,-.425],[-.253,.82,-.43],.102,.101,10);
  wood.rod(0x9e5636,[.048,.417,.238],[-.137,.637,.525],.105,.08);
  wood.ball(0x6fc950,[-.191,.676,.65],[.052,.087,.158],-.33);
  wood.ball(0xa4dc4a,[-.165,.73,.523],[.04,.13,.069],-.47);
  root.add(wood.mesh(),shadow(.595,1.23));
  return root;
}

function umbrella(){
  const root=new T.Group(), parasol=new Batch(), pole=new Batch();
  // The striped freestanding base makes the blocked lane visible even below the canopy.
  pole.rod(0xff725d,[0,.001,0],[0,.124,0],.44,.403,16);
  pole.rod(cream,[0,.124,0],[0,.182,0],.403,.32,16);
  pole.rod(0xe6364a,[0,.182,0],[0,.24,0],.32,.139,16);
  pole.rod(0xe8ae67,[0,.16,0],[0,2.41,0],.063,.045);
  for(let i=0;i<5;i++) pole.rod(0xf94c50,[0,.264+i*.3,0],[0,.41+i*.3,0],.069-i*.002,.069-i*.002);
  const segments=10, panels=[0xff3c55,0xfff2c8,0xff693c,0xfff2c8,0xff3c55,0xfff2c8,0xff693c,0xfff2c8,0xff3c55,0xfff2c8];
  for(let i=0;i<segments;i++){
    const angle=TAU*i/segments;
    const pt=(f,r,y)=>[Math.cos(angle+TAU*f/segments)*r,y,Math.sin(angle+TAU*f/segments)*r];
    const tip=[0,2.384,0], color=panels[i];
    parasol.rod(0xd79555,[0,1.714,0],pt(0,.774,2.067),.023,.015,6);
    for(let j=0;j<4;j++){
      const arc=f=>Math.sin(PI*f);
      const edge=f=>pt(f,1.033,1.899+.04*arc(f)), mid=f=>pt(f,.58,2.241+.028*arc(f));
      const skirt=f=>pt(f,1.041,1.784-.106*arc(f));
      const a=j/4,b=(j+1)/4;
      parasol.triangle(color,tip,mid(b),mid(a));
      parasol.triangle(color,mid(a),mid(b),edge(a));
      parasol.triangle(color,edge(a),mid(b),edge(b));
      parasol.triangle(color,edge(a),edge(b),skirt(a));
      parasol.triangle(color,skirt(a),edge(b),skirt(b));
    }
  }
  parasol.ball(0xffc22b,[0,2.396,0],[.079,.084,.079]);
  root.add(parasol.mesh(),pole.mesh(),shadow(.704,.748));
  return root;
}

const shapes={fish,crab,log,umbrella};
export function makeEntity(kind){
  if(!Object.prototype.hasOwnProperty.call(shapes,kind)) throw new RangeError('Unknown road item: '+kind);
  if(!prototypes.has(kind)) prototypes.set(kind,shapes[kind]());
  const root=prototypes.get(kind).clone();
  root.name=kind;
  const [first,second]=root.children;
  if(kind==='fish') {
    const tail=first.children[1];
    root.userData.animate=(s,entity)=>{
      s+=(entity?.id|0)*.367;
      first.rotation.x=-.17+.139*Math.sin(5.6*s);
      first.rotation.y=.254*Math.sin(4.15*s);
      tail.rotation.y=.51*Math.sin(13*s);
      second.scale.setScalar(.94+.133*Math.sin(9.2*s));
    };
  } else if(kind==='crab') {
    root.userData.animate=(s,entity)=>{
      s+=(entity?.id|0)*.367;
      first.rotation.x=.165*Math.sin(6.8*s);
      second.rotation.x=.165*Math.sin(6.8*s+1.35);
    };
  } else if(kind==='umbrella') {
    root.userData.animate=s=>{first.rotation.y=.145*Math.sin(s*1.26);};
  } else root.userData.animate=()=>{};
  return root;
}

// A single fixed-capacity draw call for all active pickup and impact fragments.
export function makeEffects(scene){
  const cap=128, pool=Array.from({length:cap},()=>({life:0})), tmp=new T.Object3D();
  const mesh=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),cap);
  mesh.name='Coastal confetti'; mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count=0; mesh.frustumCulled=false; mesh.visible=false;
  const pickup=[0xffda28,0xfffcbe,0xff9d12,0xffffff,0x70ffdf].map(c=>new T.Color(c));
  const crash=[0xff693a,0xffc335,0xff3b49,0xfff4df,0x52dcff].map(c=>new T.Color(c));
  let cursor=0; scene.add(mesh);
  function burst(kind,x,y,z){
    const hit=kind==='crash', count=hit?43:19, colors=hit?crash:pickup;
    for(let i=0;i<count;i++){
      const p=pool[cursor]; cursor=(cursor+1)%cap;
      const a=i*2.39996, rad=(.35+Math.random())*(hit?3.42:2.55);
      p.x=x; p.y=y; p.z=z; p.vx=rad*Math.cos(a); p.vy=(hit?7:4.5)*Math.random()+(hit?1.1:.44); p.vz=rad*Math.sin(a);
      p.life=p.max=(hit?.66:.36)+Math.random()*(hit?.43:.215);
      p.hit=hit; p.spin=3+9*Math.random(); p.phase=a; p.color=colors[i%colors.length];
      p.size=(.47+.62*Math.random())*(hit?.143:.095);
    }
  }
  function update(dt,speed=0){
    let count=0;
    for(const p of pool){
      if(p.life<=0) continue;
      p.life-=dt; if(p.life<=0) continue;
      p.x+=(p.vx-speed*(p.hit?.18:.39))*dt; p.z+=p.vz*dt;
      p.vy-=dt*(p.hit?14:9); p.y+=p.vy*dt;
      if(p.y<.045){p.y=.045; p.vy=Math.abs(p.vy)*.34;}
      const t=p.life/p.max, r=p.size*Math.min(1,3*t), a=p.spin*p.life;
      tmp.position.set(p.x,p.y,p.z);
      tmp.scale.set(r*.69,r*1.79,r*.75); tmp.rotation.set(a,p.phase+a*.55,a*1.16); tmp.updateMatrix();
      mesh.setMatrixAt(count,tmp.matrix); mesh.setColorAt(count++,p.color);
    }
    mesh.count=count; mesh.visible=count>0;
    if(count){mesh.instanceMatrix.needsUpdate=true; mesh.instanceColor.needsUpdate=true;}
  }
  function reset(){for(const p of pool)p.life=0; cursor=0; mesh.count=0; mesh.visible=false;}
  return {burst,update,reset};
}
