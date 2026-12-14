import {Scene,PerspectiveCamera,WebGLRenderer,Vector3,SRGBColorSpace,NoToneMapping,PCFSoftShadowMap} from 'three';
import {createRider} from './rider.js';
import {createWorld} from './world.js';
import {makeEntity,makeEffects} from './props.js';
import {createAudio} from './audio.js';
import {createUI} from './ui.js';
import {createGame} from './game.js';

const canvas=document.querySelector('#gameCanvas');
const error=document.querySelector('#gameError');
function showError(){error.hidden=false;}
try {
  run();
} catch(e){showError();console.error(e);}

function run(){
 const renderer=new WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.65));
 renderer.outputColorSpace=SRGBColorSpace;
 renderer.toneMapping=NoToneMapping;
 renderer.toneMappingExposure=1;
 renderer.shadowMap.enabled=true; renderer.shadowMap.type=PCFSoftShadowMap;
 const scene=new Scene();
 const camera=new PerspectiveCamera(48,1,.1,230);
 const game=createGame();
 const s=game.state;
 const world=createWorld(scene);
 const rider=createRider(scene);
 if(!rider.group.parent)scene.add(rider.group);
 const effects=makeEffects(scene);
 const audio=createAudio();
 let muted=false;
 try{muted=localStorage.getItem('pelican_runner_muted')==='1'}catch{}
 audio.setMuted(muted);
 const read=()=>game.state;
 function resetAndStart(restart){
   audio.unlock();
   for(const [,mesh] of models){mesh.removeFromParent();}
   models.clear(); counts.clear();
   effects.reset?.(); rider.reset?.(); world.reset?.();
   if(restart)game.restart();else game.start();
 }
 const ui=createUI({
  start:()=>resetAndStart(false),
  restart:()=>resetAndStart(true),
  move:(d)=>{audio.unlock();game.move(d)},
  jump:()=>{audio.unlock();game.jump()},
  togglePause:()=>{audio.unlock();game.togglePause()},
  toggleMute:()=>{
   audio.unlock();muted=!muted;audio.setMuted(muted);ui.setMuted?.(muted);
   try{localStorage.setItem('pelican_runner_muted',muted?'1':'0')}catch{}
  }
 });
 ui.setMuted?.(muted);
 const models=new Map(),counts=new Map();
 const camTarget=new Vector3(-.6,1.36,0), target=new Vector3();
 const camPos=new Vector3(-6.0,3.55,7.3), position=new Vector3();
 let clock=0, blend=0, lastMS=performance.now(), crashAge=0;
 function resize(){
  const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight);
  camera.aspect=w/h;camera.fov=camera.aspect<.83?63:48;camera.updateProjectionMatrix();
  renderer.setSize(w,h,false);
 }
 resize();addEventListener('resize',resize);
 canvas.addEventListener('webglcontextlost',(e)=>{e.preventDefault();showError()});
 canvas.addEventListener('webglcontextrestored',()=>{error.hidden=true});
 function onKey(e){
  if(e.ctrlKey||e.altKey||e.metaKey)return;
  const k=e.code;
  if(!['ArrowLeft','ArrowRight','KeyA','KeyD','ArrowUp','Space','KeyP','Escape','Enter','KeyM'].includes(k))return;
  if(e.target?.closest?.('input,textarea,select,[contenteditable=true]'))return;
  if(e.target?.closest?.('button')&&(k==='Enter'||k==='Space')&&read().mode!=='playing')return;
  e.preventDefault();
  if(e.repeat)return;
  const mode=read().mode;
  if(k==='KeyM'){uiActionsToggleMute();return;}
  audio.unlock();
  if(k==='KeyP'||k==='Escape'){game.togglePause();return;}
  if((k==='Space'||k==='Enter'||k==='ArrowUp')&&mode==='start'){resetAndStart(false);return;}
  if((k==='Enter'||k==='Space')&&mode==='gameover'){resetAndStart(true);return;}
  if((k==='Enter'||k==='Space')&&mode==='paused'){game.togglePause();return;}
  if(k==='ArrowLeft'||k==='KeyA')game.move(-1);
  else if(k==='ArrowRight'||k==='KeyD')game.move(1);
  else if(k==='ArrowUp'||k==='Space')game.jump();
 }
 function uiActionsToggleMute(){
  audio.unlock();muted=!muted;audio.setMuted(muted);ui.setMuted?.(muted);
  try{localStorage.setItem('pelican_runner_muted',muted?'1':'0')}catch{}
 }
 document.addEventListener('keydown',onKey,{passive:false});
 let pointer=null;
 canvas.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse')return;
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,used:false};
  audio.unlock();
  try{canvas.setPointerCapture(e.pointerId)}catch{}
 });
 canvas.addEventListener('pointermove',e=>{
  if(!pointer||pointer.used||e.pointerId!==pointer.id||read().mode!=='playing')return;
  const x=e.clientX-pointer.x,y=e.clientY-pointer.y;
  if(Math.abs(x)>29&&Math.abs(x)>Math.abs(y)){game.move(Math.sign(x));pointer.used=true;}
  else if(y< -27){game.jump();pointer.used=true;}
 });
 canvas.addEventListener('pointercancel',()=>{pointer=null});
 canvas.addEventListener('pointerup',()=>{pointer=null});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&read().mode==='playing')game.togglePause();lastMS=performance.now()});
 function syncEntities(s){
  const keep=new Set();
  for(const e of s.entities||[]){
   keep.add(e.id);
   let mesh=models.get(e.id);
   if(!mesh){
    const pool=counts.get(e.kind);
    mesh=pool?.length?pool.pop():makeEntity(e.kind);
    if(!mesh)continue;
    mesh.userData.kind=e.kind;models.set(e.id,mesh);scene.add(mesh);
   }
   mesh.position.set(e.x,e.y,e.z);
   if(typeof mesh.userData.animate==='function')mesh.userData.animate(s.time,e);
  }
  for(const [id,mesh] of models)if(!keep.has(id)){
   mesh.removeFromParent();models.delete(id);
   const kind=mesh.userData.kind, pool=counts.get(kind)||[];
   if(pool.length<14){pool.push(mesh);counts.set(kind,pool);}
  }
 }
 function frame(ms){
   const dt=Math.min(Math.max((ms-lastMS)*.001,0),.05);lastMS=ms;
   const preMode=read().mode;
   game.step(dt);
   const state=read();
   if(state.mode!=='paused')clock+=dt;
   const events=game.drainEvents()||[];
   for(const ev of events){
     if(ev.type==='fish'||ev.type==='jump'||ev.type==='crash')audio.play(ev.type,ev.combo);
     if(ev.type==='fish'||ev.type==='crash')effects.burst(ev.type,ev.x??0,ev.y??(state.jumpY+.8),ev.z??state.z);
     if(ev.type==='crash')crashAge=.45;
   }
   if(state.mode==='start'||state.mode==='playing')crashAge=0;
   const showMotion=state.mode==='playing', activeFrame=state.mode!=='paused';
   const motion={...state,time:clock,speed:showMotion?state.speed:0,airborne:state.airborne??state.jumpY>.04,crashed:state.mode==='gameover'};
   if(activeFrame){
    world.update(motion,dt);
    rider.group.position.set(0,state.jumpY||0,state.z||0);
    rider.update(motion,dt);
    effects.update(dt,showMotion?state.speed:0);
    syncEntities(motion);
   }
   audio.tick(dt,state.speed||0,showMotion&&!(state.airborne??state.jumpY>.04));
   const follow=1-Math.exp(-dt*4);
   blend+=(Number(state.mode!=='start')-blend)*follow;
   const z=state.z||0;
   crashAge=Math.max(0,crashAge-dt);
   const bump=.25*(crashAge/.45)*Math.sin(clock*46);
   const narrow=camera.aspect<.83;
   const sx=narrow?-7.25:-6.0, sz=narrow?7.9:7.3;
   const playZ=narrow?.9:3.7, followZ=narrow?.68:.48, lookZ=narrow?.62:.38;
   position.set(sx+(-9.6-sx)*blend,3.55+1.85*blend+(state.jumpY||0)*.13+bump,sz+(playZ-sz)*blend+z*followZ);
   const titleX=narrow?-.6:-1.8;
   target.set(titleX+(7.1-titleX)*blend,1.36-.19*blend+(state.jumpY||0)*.09,z*lookZ);
   camPos.lerp(position,follow);
   camTarget.lerp(target,follow);
   camera.position.copy(camPos);camera.lookAt(camTarget);
   ui.render(state);
   renderer.render(scene,camera);
   requestAnimationFrame(frame);
 }
 Object.defineProperty(window,'__runnerInspect',{value:()=>{
   const v=read(); return {mode:v.mode,lane:v.lane,z:v.z,jumpY:v.jumpY,lean:v.lean,speed:v.speed,distance:v.distance,score:v.score,best:v.best,combo:v.combo,boostTime:v.boostTime,muted,entities:(v.entities||[]).map(({id,kind,x,y,z})=>({id,kind,x,y,z}))};}, configurable:false});
 requestAnimationFrame(frame);
}
