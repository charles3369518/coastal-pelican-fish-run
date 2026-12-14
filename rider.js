// Local coordinates: road is +X, up is +Y, rider's right is +Z.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function createRider(scene) {
const {PI,cos,sin,sqrt,min,max}=Math,TAU=2*PI;
const v=(...a)=>new T.Vector3(...a);
function group(parent=scene,x=0,y=0,z=0){const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g}
const geoCache=new Map(), mats=new Map();
function cached(key,fn){if(!geoCache.has(key))geoCache.set(key,fn());return geoCache.get(key)}
function mat(c,kind='matte'){
 if(c.isMaterial)return c;
 const id=c+kind;
 if(!mats.has(id)){
 let m;
 if(kind==='light')m=new T.MeshBasicMaterial({color:c});
 else if(kind==='land')m=new T.MeshLambertMaterial({color:c});
 else m=new T.MeshStandardMaterial({color:c,roughness:kind==='chrome'?.275:kind==='paint'?.36:.76,metalness:kind==='chrome'?.54:kind==='paint'?.16:0});
 m.userData.kind=kind;mats.set(id,m)}
 return mats.get(id)
}
function mesh(parent,geo,c,x=0,y=0,z=0){
 let m=new T.Mesh(geo,mat(c));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m
}
const unitBox=new T.BoxGeometry(1,1,1),up=v(0,1,0);
function box(g,c,x,y,z,l,h,d){let m=mesh(g,unitBox,c,x,y,z);m.scale.set(l,h,d);return m}
function ball(g,c,x,y,z,a,b=a,d=a,n=24){
 n=Math.max(8,Math.round(n*.68));
 const m=mesh(g,cached('b'+n,()=>new T.SphereGeometry(1,n,Math.max(6,n*.67|0))),c,x,y,z);m.scale.set(a,b,d);return m
}
const from=v(),to=v(),delta=v();
function rail(m,a,b,r=1){
 const p=from.set(...a),q=to.set(...b),diff=delta.subVectors(q,p);
 m.position.lerpVectors(p,q,.5);m.scale.set(r,diff.length(),r);
 m.quaternion.setFromUnitVectors(up,diff.normalize());return m
}
function rod(g,c,a,b,r,n=12,r2=r){
 const relative=r2/r;
 return rail(mesh(g,cached('r'+n+':'+relative,()=>new T.CylinderGeometry(relative,1,1,n)),c),a,b,r)
}
function ring(g,c,x,y,z,r,w,n=64){
 return mesh(g,cached([r,w,n].join('/'),()=>new T.TorusGeometry(r,w,7,Math.round(.73*n))),c,x,y,z)
}
function curve(g,c,pts,r,n=24,s=9,closed=false){
 return mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>v(...p)),closed),n,r,s,closed),c)
}
// Bake static parts into vertex-coloured meshes to keep draw calls low.
const bakedMats={};
function bake(g,style,cast=true,receive=true){
 const batches={};
 g.updateWorldMatrix(true,true);const inv=g.matrixWorld.clone().invert();
 g.traverse(o=>{
 if(!o.isMesh)return;
 const geom=o.geometry.clone(),color=o.material.color;
 geom.applyMatrix4(inv.clone().multiply(o.matrixWorld));geom.deleteAttribute('uv');
 const k=style||o.material.userData.kind||'matte',n=geom.attributes.position.count;
 if(!geom.index)geom.setIndex(Array.from({length:n},(_,i)=>i));
 let rgb=new Float32Array(n*3),colors=geom.attributes.color;
 for(let j=0;j<n;j++){rgb[j*3]=color.r*(colors?colors.getX(j):1);rgb[j*3+1]=color.g*(colors?colors.getY(j):1);rgb[j*3+2]=color.b*(colors?colors.getZ(j):1)}
 geom.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 (batches[k]??=[]).push(geom)
 });
 g.clear();
 for(let [k,geos] of Object.entries(batches)){
 if(!bakedMats[k]){
 const material=mat(0xffffff,k).clone();material.vertexColors=true;
 bakedMats[k]=material
 }
 const m=mesh(g,mergeGeometries(geos),bakedMats[k]);m.castShadow=cast;m.receiveShadow=receive;
 for(const geom of geos)geom.dispose()
 }return g
}
// Loft a series of elliptical profiles along a curved backbone.
function hull(g,c,rows,steps=34,sides=24,vertical=false){
 steps=Math.round(steps*.7);sides=Math.round(sides*.7);
 const centers=new T.CatmullRomCurve3(rows.map(r=>v(...r.slice(0,3))),false,'catmullrom',.42);
 const widths=new T.CatmullRomCurve3(rows.map(r=>v(r[3],r[4],0)),false,'catmullrom',.42);
 const pos=[],idx=[];
 for(let i=0;i<=steps;i++){
 const t=i/steps,p=centers.getPoint(t),w=widths.getPoint(t),d=centers.getTangent(t);
 const e=vertical?v(0,1,0):v(-d.y,d.x,0).normalize(),f=vertical?v(0,0,1):d.clone().cross(e).normalize();
 for(let j=0;j<sides;j++){
 let a=TAU*j/sides,pt=p.clone().addScaledVector(e,Math.max(.001,w.x)*cos(a)).addScaledVector(f,Math.max(.001,w.y)*sin(a));
 pos.push(pt.x,pt.y,pt.z);
 if(i<steps){let u=i*sides+j,k=i*sides+(j+1)%sides;idx.push(u,k,u+sides,k,k+sides,u+sides)}
 }}
 let geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setIndex(idx);geo.computeVertexNormals();
 return mesh(g,geo,c)
}
const white=0xfff9e9,feather=0xe9ebed,navy=0x162f46,ink=0x112638,coral=0xe93f32,orange=0xf38a24,amber=0xffb62c;
const turquoise=mat(0x018a8d,'paint'),turqHi=mat(0x10b1a9,'paint'),steel=mat(0xa6bfc5,'chrome'),bronze=mat(0xf3a447,'chrome'),rubber=0x1a2937,leather=0x783627;
const root=group(),rider=group(root),frame=group(rider),wheels=[],pedals=[],bb=[-.105,.655,0],R=.68,crankRadius=.265;
const shoulder=[-.472,1.49,0],stemBase=[.859,1.31,0],stemTop=[.758,1.71,0];
// Balloon tyres, ivory side walls, steel wire spokes, brass valves and reflectors.
for(const side of [-1,1]){
 const x=1.134*side,wheel=group(rider,x,R,0);
 ring(wheel,rubber,0,0,0,.616,.064,90);
 ring(wheel,steel,0,0,0,.549,.023,88);
 for(const k of [-1,1]){
 ring(wheel,0xffe4b4,0,0,.048*k,.59,.021,88);
 ring(wheel,0xe7cda4,0,0,.057*k,.625,.0085,80);
 }
 for(let j=0;j<24;j++){
 const a=TAU*j/24,b=a+(j%2?1:-1)*.315;
 rod(wheel,0x7e919c,[.044*cos(b),.044*sin(b),(j%2?1:-1)*.044],[.54*cos(a),.54*sin(a),0],.0045,5);
 }
 rod(wheel,steel,[0,0,-.105],[0,0,.105],.059,20);
 rod(wheel,bronze,[0,.49,0],[0,.55,0],.012,8);
 ball(wheel,0xf8aa25,.41,0,0,.035,.073,.014,12);
 wheels.push(bake(wheel));
 const fender=[];
 for(let j=0;j<=32;j++){
 const a=side<0?.95+j*.079:1.19+j*.058;
 fender.push([x+.721*cos(a),R+.721*sin(a),0])
 }
 curve(frame,turquoise,fender,.047,40,12);
 for(const k of [-1,1]){
 const axle=[x,R,.094*k];
 rod(frame,steel,axle,[x-.677,R+.22,.055*k],.011,8);
 ball(frame,bronze,x,R,.112*k,.05,.05,.022,12);
 if(side<0){
 rod(frame,turquoise,axle,[-.465,1.45,.042*k],.028);
 rod(frame,turquoise,axle,[-.105,.655,.05*k],.036)
 }else{
 curve(frame,turquoise,[[.839,1.375,.02*k],[.932,1.045,.088*k],[1.027,.788,.094*k],axle],.04,16);
 }
 }
}
rod(frame,steel,shoulder,[-.55,1.702,0],.037);
rod(frame,turquoise,bb,shoulder,.052);
rod(frame,turqHi,bb,stemBase,.058);
rod(frame,turquoise,[-.456,1.452,0],[.78,1.592,0],.049);
rod(frame,turquoise,stemBase,stemTop,.074,24);
for(let t of [.06,.91]){
 const p=v(...stemBase).lerp(v(...stemTop),t),q=v(...stemBase).lerp(v(...stemTop),t+.052);
 rod(frame,bronze,p.toArray(),q.toArray(),.079,20)
}
for(let t of [.54,.58]){
 const p=v(...bb).lerp(v(...stemBase),t),q=v(...bb).lerp(v(...stemBase),t+.022);
 rod(frame,white,p.toArray(),q.toArray(),.061,16)
}
curve(frame,steel,[[.758,1.705,0],[.715,1.89,0],[.741,1.942,0],[.905,1.967,0]],.035,18);
curve(frame,steel,[[.56,1.986,-.408],[.835,2,-.395],[.9,1.974,-.24],[.9,1.966,0],[.9,1.974,.24],[.835,2,.395],[.56,1.986,.408]],.028,36);
for(let k of [-1,1]){
 rod(frame,leather,[.582,1.986,.408*k],[.811,2,.397*k],.044,18);
 for(let i of [.58,.8])ball(frame,bronze,i,i===.58?1.986:2,.403*k,.016,.045,.045,14);
 curve(frame,rubber,[[.767,1.985,.387*k],[1.01,1.872,.214*k],[.985,1.53,.093*k],[.843,1.422,.059*k]],.008,22,6);
}
ball(frame,bronze,.823,2.067,.29,.073,.054,.073);
rod(frame,steel,[.835,1.616,0],[1.015,1.719,0],.021);
ball(frame,navy,1.028,1.748,0,.141,.125,.125);
rod(frame,bronze,[1.089,1.748,0],[1.136,1.748,0],.115,24);
ball(frame,mat(0xfff1b4,'light'),1.14,1.748,0,.033,.099,.099);
ball(frame,coral,-1.77,.997,0,.057,.076,.058);
ball(frame,leather,-.526,1.714,0,.313,.086,.188);
ball(frame,0xb9683c,-.526,1.739,0,.317,.07,.188);
rod(frame,steel,[-.105,.655,-.182],[-.105,.655,.182],.075,20);
for(const x of [-.105,-1.134]){
 const r=x===-.105?.185:.094;
 ring(frame,navy,x,x===-.105?.655:R,.137,r,.015);
 ring(frame,steel,x,x===-.105?.655:R,.137,r-.026,.018)
}
for(const k of [-1,1])rod(frame,navy,[-.105,.655+.185*k,.137],[-1.134,R+.094*k,.137],.012);
bake(frame);
const spin=group(rider,...bb);
for(let l=0;l<5;l++){
 const a=l*TAU/5;rod(spin,steel,[0,0,.144],[.154*cos(a),.154*sin(a),.144],.016)
}
for(const side of [-1,1]){
 rod(spin,steel,[0,0,.186*side],[side*crankRadius,0,.186*side],.032,12,.024);
 rod(spin,steel,[side*crankRadius,0,.18*side],[side*crankRadius,0,.361*side],.022);
 ball(spin,bronze,0,0,.198*side,.05,.05,.021,16)
}
bake(spin);

// The pelican's torso is a separate sprung mass. The neck and head follow
// the hips with different phases, so the beak glides rather than jitters.
const body=group(rider),plumage=group(body),head=group(body,.223,3.337,0);
const face=group(head),wings=[],eyes=[];
hull(plumage,white,[[-1.508,2.39,0,0,0],[-1.16,2.325,0,.266,.319],[-.812,2.253,0,.45,.472],[-.402,2.221,0,.513,.516],[.015,2.231,0,.455,.438],[.279,2.366,0,.276,.274],[.325,2.413,0,0,0]],40,32);
for(let i=-2;i<=2;i++)ball(plumage,i===0?navy:0x253b50,-1.252,2.342,.101*i,.371,.076,.095,16).rotation.z=-.265+.022*i;
hull(plumage,white,[[-.079,2.108,0,.22,.233],[.068,2.344,0,.316,.329],[.045,2.659,0,.253,.265],[-.046,2.955,0,.221,.233],[.027,3.171,0,.241,.258],[.216,3.314,0,.243,.25]],42,30);
ball(plumage,coral,.009,2.735,0,.301,.151,.308).rotation.z=-.195;
ball(plumage,0xba2927,-.201,2.793,.179,.151,.126,.108);
bake(plumage);
// Two free, double-sided scarf tails, with a gentle travelling wave.
const ribbons=[];
for(let k=0;k<2;k++){
 const cloth=new T.PlaneGeometry(1,1,35,2),colors=[];
 const m=mat(coral).clone();m.color.set(0xffffff);m.vertexColors=true;m.side=T.DoubleSide;
 for(let i=0;i<cloth.attributes.position.count;i++){
 const u=cloth.attributes.uv.getX(i);let c=new T.Color(u>.81&&u<.875?0xfff5d6:k?0xc83429:coral);colors.push(c.r,c.g,c.b)
 }
 cloth.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const tail=mesh(body,cloth,m);tail.frustumCulled=false;ribbons.push(cloth)
}
ball(face,white,0,.009,0,.483,.468,.429,40);
for(const k of [-1,1]){
 ball(face,white,-.317,.037,.135*k,.257,.088,.128).rotation.z=.447;
 ball(face,0xffd9a2,.168,.047,.379*k,.137,.149,.046);
 const eye=group(head,.175,.055,.404*k);
 ball(eye,mat(0x102634,'paint'),0,0,0,.101,.116,.054,24);
 ball(eye,mat(0xffffff,'light'),.037,.044,.044*k,.029,.029,.013,12);
 ball(eye,mat(0xf6f1e3,'light'),-.033,-.035,.048*k,.012,.012,.009,10);
 eyes.push(bake(eye));
 ball(face,0xffb188,-.005,-.108,.403*k,.101,.044,.018);
 curve(face,0x39323a,[[.074,.222,k*.372],[.143,.237,k*.356],[.209,.212,k*.339]],.017,12,7);
}
// Shallow golden maxilla, a dark lip, coral gular pouch and a curled tip.
hull(face,0xf68a38,[[.174,-.12,0,.001,.001],[.287,-.207,0,.123,.246],[.468,-.323,0,.207,.322],[.674,-.388,0,.241,.328],[.989,-.397,0,.193,.269],[1.28,-.372,0,.125,.187],[1.548,-.33,0,.059,.106],[1.635,-.32,0,.006,.001]],52,28,true);
hull(face,0xa63a20,[[.189,-.122,0,.001,.001],[.342,-.118,0,.025,.307],[.642,-.156,0,.026,.339],[1.061,-.203,0,.021,.253],[1.539,-.267,0,.02,.115],[1.673,-.291,0,.002,.001]],40,20,true);
hull(face,amber,[[.19,-.088,0,.001,.001],[.354,-.052,0,.087,.302],[.61,-.064,0,.112,.354],[.988,-.126,0,.094,.293],[1.45,-.191,0,.081,.165],[1.635,-.232,0,.071,.099],[1.703,-.297,0,.026,.031],[1.696,-.365,0,.001,.001]],48,30,true);
for(let k of [-1,1]){
 ball(face,0x9c4925,.582,-.012,.302*k,.058,.014,.016).rotation.z=-.11;
 curve(face,0xfbb854,[[.41,-.18,.287*k],[.54,-.192,.326*k],[.82,-.226,.299*k],[1.16,-.252,.228*k],[1.507,-.293,.117*k]],.009,28,6)
}
// A small midnight blue cycling cap, striped in cream.
const cap=group(face,-.076,.307,0);cap.rotation.z=.126;
ball(cap,0x17516d,0,0,0,.421,.221,.409,32);
ball(cap,navy,.278,-.004,0,.323,.045,.331,32);
ball(cap,0x203e55,0,.005,0,.429,.063,.417,32);
ball(cap,coral,0,.219,0,.061,.037,.064,16);
for(let k of [-1,1]){
 const pts=[];
 for(let i=0;i<=16;i++){const a=.13+i*(PI-.22)/16;pts.push([.415*cos(a),.213*sin(a),.123*k])}
 curve(cap,0xfff5cb,pts,.018,22,7)
}
bake(face);
for(let k of [-1,1]){
 const wing=group(body,-.163,2.413,.357*k),panel=group(wing);
 for(let j=0;j<6;j++){
 const f=group(panel,-.437+j*.087,-.014,.185*k);
 f.rotation.y=(.26+.143*j)*k;
 f.rotation.z=.175-.035*j;
 ball(f,j<3?navy:0x2e4c62,-.452,0,0,.492-.021*j,.077,.115,18);
 ball(f,feather,-.211,.041,0,.36-.018*j,.109,.127,18);
 }
 ball(panel,white,-.259,.043,.193*k,.565,.196,.273).rotation.y=.332*k;
 for(let j=0;j<4;j++){
 let b=ball(panel,white,-.521+j*.153,.002,(.377+.035*j)*k,.239,.099,.097,16);
 b.rotation.y=k*(.32+j*.149);b.rotation.z=.27;
 }
 wings.push({k,wing});bake(panel);
 const foot=group(rider);
 box(foot,rubber,0,0,0,.225,.055,.154);
 box(foot,amber,0,0,k*.079,.148,.025,.009);
 ball(foot,orange,0,.073,0,.185,.056,.111,18);
 for(let j=-1;j<2;j++)ball(foot,0xffa127,.092,.068,.069*j,.146-.023*Math.abs(j),.041,.047,16).rotation.y=-j*.231;
 ball(foot,orange,-.087,.112,0,.073,.071,.07,14);
 bake(foot);
 const thigh=rod(rider,0xef891f,[0,0,0],[0,1,0],.084,15,.055);
 const shin=rod(rider,orange,[0,0,0],[0,1,0],.057,15,.046);
 const knee=ball(rider,orange,0,0,0,.074,.073,.069,16);
 pedals.push({k,foot,thigh,shin,knee})
}

root.name='Pilot • Pelican';rider.name='Bicycle';spin.name='Crank';
const pivot=[v(-.406,1.975,-.275),v(-.406,1.975,.275)],hips=[v(),v()];
function update(s,dt) {
 const t=s.time||0,distance=s.distance||0,h=max(0,s.jumpY||0),lean=s.lean||0,pitch=s.pitch||0;
 const crashed=s.crashed||s.mode==='gameover';
 const lift=min(1,h*2.6),spread=lift*lift*(3-2*lift),stroke=15*t;
 // Forward roll obeys v = radius × angular speed. A higher road gear keeps
 // pedal cadence readable as the endless course picks up speed.
 const a=.55-distance/(R*2.8),bob=.034*sin(2*a-.38)+.012*sin(3*t);
 for(const w of wheels)w.rotation.z=-distance/R;
 spin.rotation.z=a;
 rider.rotation.set(lean,0,pitch,'XZY');
 // The rear tyre lifts last at takeoff, and the front tyre lands first.
 rider.position.y=max(0,1.134*Math.abs(sin(pitch)) + R*(1-cos(pitch))-h);
 body.position.y=bob+.028*spread;
 body.rotation.x=.022*sin(a)-.095*lean;
 body.rotation.z=.014*cos(2*a)-.04*spread;
 body.updateMatrix();
 head.rotation.z=.026*sin(2*a+.45)+.031*sin(t*1.73)-pitch*.46-(crashed?.16:0);
 // A little glance to one side exposes the long bill to the chase camera.
 head.rotation.y=(s.mode==='start'?.12:-.59)+.12*sin(t*1.37)+.42*lean;
 const blink=Math.min(1,.06+Math.abs(((t+.5)%4.07)-2)*12.5);
 for(const eye of eyes)eye.scale.y=blink;
 for(const {k,wing} of wings){
   // Sweep the primaries out from the body, then drive a downstroke in the air.
   const ripple=.11*sin(4.45*t)+.07*sin(2.07*t);
   wing.rotation.order='XYZ';
   wing.rotation.x=-k*(.11+ripple+spread*(.18+.78*sin(stroke)));
   wing.rotation.y=k*(.05*sin(3.1*t)+spread*(.72+.07*cos(stroke)));
   wing.rotation.z=.105+.061*sin(3.1*t+.46)+spread*.15*cos(stroke);
 }
 ribbons.forEach((cloth,k)=>{
 const pos=cloth.attributes.position,uv=cloth.attributes.uv;
 for(let j=0;j<pos.count;j++){
 let u=uv.getX(j),r=uv.getY(j)-.5;
 pos.setXYZ(j,-.225-u*(k?.97:1.319),2.796+u*(k?-.02:.168)+(.027+.058*u)*sin(7.7*u-6*t+k)+r*(.18-.062*u)+u*spread*.13*cos(stroke),.11*(1-k)+.104*sin(6*u-4*t)+.06*r+u*(k?-.19:.23))
 }
 pos.needsUpdate=true;cloth.computeVertexNormals()
 });
 for(const {k,foot,thigh,shin,knee} of pedals){
 const x=bb[0]+k*crankRadius*cos(a),y=bb[1]+k*crankRadius*sin(a),z=.302*k;
 foot.position.set(x,y,z);
 // Exact two-link inverse kinematics. The same crank drives both pedals,
 // with the opposite leg offset by pi. Feet always sit on level platforms.
 const hip=hips[k>0?1:0].copy(pivot[k>0?1:0]).applyMatrix4(body.matrix).toArray(),ankle=[x-.087,y+.112,z];
 const dx=ankle[0]-hip[0],dy=ankle[1]-hip[1],len=Math.hypot(dx,dy);
 const upper=.762,lower=.819,along=(upper*upper-lower*lower+len*len)/(2*len);
 const forward=sqrt(Math.max(0,upper*upper-along*along));
 const joint=[hip[0]+(along*dx-forward*dy)/len,hip[1]+(along*dy+forward*dx)/len,.33*k];
 knee.position.set(...joint);rail(thigh,hip,joint,.084);rail(shin,joint,ankle,.057)
 }
}

function reset(){update({time:0,distance:0,mode:'start'},0)}
reset();
return {group:root,update,reset};
}
