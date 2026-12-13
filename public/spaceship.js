import * as THREE from '/vendor/three/three.module.js';

let renderer, scene, camera, frame = 0, last = 0, canvas = null;
let active = false, pointerLocked = false;
const keys = new Set();
const direction = new THREE.Vector3();
const stationPositions = {
  power: new THREE.Vector3(-5.2, 0, -2.2),
  navigation: new THREE.Vector3(0, 0, -6.1),
  comms: new THREE.Vector3(5.2, 0, -2.2)
};
let touchLook = null;

function material(color, extra={}) { return new THREE.MeshStandardMaterial({ color, roughness:.72, ...extra }); }
function addBox(parent, size, pos, mat) { const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),mat);mesh.position.set(...pos);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh; }
function label(text, position, color='#bceeff') {
  const c=document.createElement('canvas');c.width=512;c.height=128;const x=c.getContext('2d');
  x.fillStyle='#0b2035';x.fillRect(0,0,512,128);x.strokeStyle=color;x.lineWidth=5;x.strokeRect(5,5,502,118);
  x.fillStyle=color;x.font='bold 46px Arial';x.textAlign='center';x.textBaseline='middle';x.fillText(text,256,66,470);
  const tex=new THREE.CanvasTexture(c);const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:tex}));sprite.position.set(...position);sprite.scale.set(3.2,.8,1);scene.add(sprite);
}
function makeStation(id, title, pos, tint) {
  const group=new THREE.Group();group.position.copy(pos);scene.add(group);
  addBox(group,[1.8,1.35,.8],[0,.75,0],material('#263d54'));
  addBox(group,[1.48,.78,.08],[0,1.12,.45],material(tint,{emissive:tint,emissiveIntensity:.55,metalness:.25,roughness:.3}));
  addBox(group,[1.9,.12,.95],[0,1.48,0],material('#607c91'));
  const lamp=new THREE.PointLight(tint,18,4);lamp.position.set(0,2.1,.4);group.add(lamp);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.55,.045,8,32),material(tint,{emissive:tint,emissiveIntensity:.9}));ring.position.set(0,1.9,.1);group.add(ring);
  label(title,[pos.x,2.9,pos.z+.15],tint);
}
function buildScene() {
  scene=new THREE.Scene();scene.background=new THREE.Color('#071522');scene.fog=new THREE.Fog('#071522',13,27);
  camera=new THREE.PerspectiveCamera(72,1,.1,70);camera.position.set(0,1.7,6.3);camera.rotation.order='YXZ';
  renderer=new THREE.WebGLRenderer({canvas,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));renderer.shadowMap.enabled=true;renderer.outputColorSpace=THREE.SRGBColorSpace;
  scene.add(new THREE.HemisphereLight('#b6e8ff','#17243b',1.8));
  const key=new THREE.DirectionalLight('#d8f4ff',2.1);key.position.set(-4,8,5);key.castShadow=true;scene.add(key);
  const floor=addBox(scene,[18,.35,18],[0,-.2,0],material('#293b4b'));
  const grid=new THREE.GridHelper(18,18,'#47728a','#27465d');grid.position.y=-.015;scene.add(grid);
  const wall=material('#1b3045');
  addBox(scene,[18,5,.35],[0,2.4,-8.9],wall);addBox(scene,[.35,5,18],[-8.9,2.4,0],wall);addBox(scene,[.35,5,18],[8.9,2.4,0],wall);addBox(scene,[18,5,.35],[0,2.4,8.9],wall);
  const ceiling=addBox(scene,[18,.25,18],[0,4.95,0],material('#14283b'));ceiling.castShadow=false;
  for(let x=-6;x<=6;x+=4){const light=new THREE.PointLight('#8bdcff',18,8);light.position.set(x,4.1,-1);scene.add(light);addBox(scene,[1.6,.08,.3],[x,4.7,-1],material('#8bdcff',{emissive:'#4cbde9',emissiveIntensity:.7}));}
  // Large forward observation window and distant stars.
  addBox(scene,[8,2.5,.12],[0,2.5,-8.68],material('#163b5b',{metalness:.35,roughness:.18,emissive:'#0a2744',emissiveIntensity:.7}));
  for(let i=0;i<55;i++){const star=new THREE.Mesh(new THREE.SphereGeometry(.025+Math.random()*.025,6,6),material('#d5f2ff',{emissive:'#9edfff',emissiveIntensity:1.4}));star.position.set((Math.random()-.5)*7,1.45+Math.random()*2.1,-8.58);scene.add(star);}
  makeStation('power','POWER CORE',stationPositions.power,'#56d6ff');
  makeStation('navigation','NAVIGATION',stationPositions.navigation,'#b79aff');
  makeStation('comms','RESCUE RADIO',stationPositions.comms,'#8be0a6');
  // Clue placards are visible in-world beside each station.
  label('ENGINEER NOTE',[ -5.2,2.05,-3.25 ],'#ffe19b');
  label('FLIGHT PLAN',[ 0,2.05,-7.1 ],'#d9c7ff');
  label('CODE MANUAL',[ 5.2,2.05,-3.25 ],'#b9f2ce');
}
function resize(){if(!renderer||!canvas)return;const r=canvas.getBoundingClientRect();renderer.setSize(Math.max(1,r.width),Math.max(1,r.height),false);camera.aspect=Math.max(1,r.width)/Math.max(1,r.height);camera.updateProjectionMatrix();}
function interact(){
  let best=null,bestDistance=2.8;
  for(const [id,pos] of Object.entries(stationPositions)){const d=camera.position.distanceTo(new THREE.Vector3(pos.x,1.2,pos.z));if(d<bestDistance){best=id;bestDistance=d;}}
  if(best){window.Partwithme?.openSpaceshipStation?.(best);}else window.Partwithme?.showToast?.('Move closer to a glowing console to use it.');
}
function onKeyDown(e){if(!active)return;const k=e.key.toLowerCase();if(document.querySelector('.spaceship-modal-backdrop'))return;if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','e',' '].includes(k))e.preventDefault();keys.add(k);if(k==='e'&&!e.repeat)interact();}
function onKeyUp(e){keys.delete(e.key.toLowerCase());}
function onPointerLockChange(){pointerLocked=document.pointerLockElement===canvas;}
function onMouseMove(e){if(!pointerLocked)return;camera.rotation.y-=e.movementX*.0022;camera.rotation.x-=e.movementY*.0022;camera.rotation.x=Math.max(-1.15,Math.min(1.15,camera.rotation.x));}
function tick(t){if(!active)return;frame=requestAnimationFrame(tick);const dt=Math.min(.04,Math.max(.001,(t-last)/1000||.016));last=t;
  direction.set(0,0,0);if(keys.has('w')||keys.has('arrowup'))direction.z-=1;if(keys.has('s')||keys.has('arrowdown'))direction.z+=1;if(keys.has('a')||keys.has('arrowleft'))direction.x-=1;if(keys.has('d')||keys.has('arrowright'))direction.x+=1;
  if(direction.lengthSq()){direction.normalize().applyAxisAngle(new THREE.Vector3(0,1,0),camera.rotation.y);camera.position.addScaledVector(direction,dt*4.1);camera.position.x=Math.max(-8,Math.min(8,camera.position.x));camera.position.z=Math.max(-8,Math.min(8,camera.position.z));}
  camera.position.y=1.7;
  renderer.render(scene,camera);
}
function mount(){
  const next=document.getElementById('spaceshipCanvas');if(!next)return;
  if(canvas===next && renderer){resize();return;}
  if(renderer){renderer.dispose();renderer.forceContextLoss?.();}
  canvas=next;active=true;buildScene();resize();cancelAnimationFrame(frame);frame=requestAnimationFrame(tick);
  canvas.addEventListener('click',()=>{if(!('ontouchstart' in window))canvas.requestPointerLock?.();});
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){touchLook={x:e.clientX,y:e.clientY};}});
  canvas.addEventListener('pointermove',e=>{if(e.pointerType==='touch'&&touchLook){const dx=e.clientX-touchLook.x,dy=e.clientY-touchLook.y;camera.rotation.y-=dx*.006;camera.rotation.x=Math.max(-1.1,Math.min(1.1,camera.rotation.x-dy*.006));touchLook={x:e.clientX,y:e.clientY};}});
  canvas.addEventListener('pointerup',()=>{touchLook=null;});
  canvas.addEventListener('pointercancel',()=>{touchLook=null;});
  document.querySelectorAll('[data-ship-move]').forEach(button=>{const key=button.dataset.shipMove;const down=e=>{e.preventDefault();keys.add(key);button.setPointerCapture?.(e.pointerId);};const up=e=>{e.preventDefault();keys.delete(key);};button.addEventListener('pointerdown',down);button.addEventListener('pointerup',up);button.addEventListener('pointercancel',up);button.addEventListener('lostpointercapture',up);});
  document.getElementById('shipMobileInteract')?.addEventListener('click',interact);
  document.addEventListener('pointerlockchange',onPointerLockChange);
  document.addEventListener('mousemove',onMouseMove);window.addEventListener('resize',resize);
  window.addEventListener('keydown',onKeyDown);window.addEventListener('keyup',onKeyUp);
}
window.addEventListener('pwm:spaceship-mount',mount);
window.addEventListener('pwm:spaceship-unmount',()=>{active=false;cancelAnimationFrame(frame);keys.clear();if(document.pointerLockElement)document.exitPointerLock?.();});
window.addEventListener('room:update',()=>{});
