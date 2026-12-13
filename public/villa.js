import * as THREE from '/vendor/three/three.module.js';

const canvas = document.getElementById('villaCanvas');
const loading = document.getElementById('villaLoading');
const hint = document.getElementById('villaInteractHint');
const hintText = document.getElementById('villaInteractText');
const interactButton = document.getElementById('villaInteractButton');
const socket = window.pwmSocket;

let scene, camera, renderer, player, lastSent = 0, lastSentPosition = new THREE.Vector3(999, 0, 999);
let currentTarget = null;
let lastTime = 0;
const keys = new Set();
const visitors = new Map();
const remoteTargets = new Map();
const clock = new THREE.Clock();
const visitorInfo = (window.Partwithme?.getProfile?.() || { name: 'Mystery Guest', avatar: '🦊', color: '#8b72e8' });
const movement = new THREE.Vector3();
const colliders = [];
let aquariumFish = null;
let villaDoor = null;
let villaDoorAngle = 0;
let villaDoorTarget = 0;
let doorSequence = null;

function mat(color, roughness = .8, extra = {}) { if (typeof roughness === 'object') { extra = roughness; roughness = extra.roughness ?? .8; } return new THREE.MeshStandardMaterial({ color, roughness, ...extra }); }
function box(parent, size, position, material, options = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = options.castShadow !== false;
  mesh.receiveShadow = options.receiveShadow !== false;
  parent.add(mesh);
  return mesh;
}
function cylinder(parent, radiusTop, radiusBottom, height, position, material, segments = 16) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
  mesh.position.set(...position); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
}
function makeLabel(text, color = '#fff6db') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(48,35,68,.84)';
  roundRect(ctx, 8, 10, 496, 108, 30); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 4; roundRect(ctx, 10, 12, 492, 104, 28); ctx.stroke();
  ctx.fillStyle = color; ctx.font = 'bold 43px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 256, 64, 460);
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(2.8, .7, 1); return sprite;
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }
function makeNameSprite(name, avatar) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 112;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(43,32,61,.78)'; roundRect(ctx, 5, 6, 502, 100, 42); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '54px Arial'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(avatar || '🙂', 25, 55);
  ctx.fillStyle = '#fff7e9'; ctx.font = 'bold 36px Arial'; ctx.fillText(String(name || 'Guest').slice(0, 15), 105, 56, 385);
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(2.15, .47, 1); return sprite;
}
function addSparkles(parent, x, y, z, count = 9) {
  const group = new THREE.Group(); parent.add(group);
  const colors = [0xffe5a0, 0xd9c4ff, 0xffffff];
  for (let i=0;i<count;i++) {
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(.055 + Math.random()*.05), mat(colors[i%colors.length], .35, { emissive: colors[i%colors.length], emissiveIntensity: .35 }));
    star.position.set(x+(Math.random()-.5)*1.8, y+Math.random()*1.5, z+(Math.random()-.5)*1.2);
    star.userData.floatPhase = Math.random()*Math.PI*2; group.add(star);
  }
  return group;
}
function createCharacter(name, avatar, color, isLocal = false) {
  const group = new THREE.Group();
  const shirt = mat(color || '#8b72e8');
  const skin = mat('#ffe0c7');
  const dark = mat('#44364f');
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.34, .72, 4, 8), shirt); body.position.y=.82; body.castShadow=true; group.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.34, 20, 16), skin); head.position.y=1.58; head.castShadow=true; group.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(.355, 18, 12, 0, Math.PI*2, 0, Math.PI*.55), mat('#5b4560'));
  hair.position.y=1.68; hair.rotation.x=-.08; group.add(hair);
  for (const x of [-.115,.115]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(.035,8,8), dark); eye.position.set(x,1.59,.31); group.add(eye); }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(.075,.012,6,14,Math.PI), dark); smile.position.set(0,1.48,.315); smile.rotation.z=Math.PI; group.add(smile);
  const leftArm = new THREE.Group(); leftArm.position.set(-.35,1.05,0); group.add(leftArm);
  const armMesh = new THREE.Mesh(new THREE.CapsuleGeometry(.095,.38,3,6), shirt); armMesh.rotation.z=.25; armMesh.position.y=-.17; leftArm.add(armMesh);
  const rightArm = new THREE.Group(); rightArm.position.set(.35,1.05,0); group.add(rightArm);
  const armMesh2 = new THREE.Mesh(new THREE.CapsuleGeometry(.095,.38,3,6), shirt); armMesh2.rotation.z=-.25; armMesh2.position.y=-.17; rightArm.add(armMesh2);
  const nameSprite = makeNameSprite(name, avatar); nameSprite.position.y=2.35; group.add(nameSprite);
  group.userData = { name, avatar, color, leftArm, rightArm, baseY:0, isLocal, emoteUntil:0, emote:'', walk:0 };
  return group;
}
function makePottedPlant(parent, x, z, scale=1) {
  const g = new THREE.Group(); g.position.set(x,0,z); g.scale.setScalar(scale); parent.add(g);
  cylinder(g,.38,.48,.62,[0,.31,0],mat('#bd8b80'));
  cylinder(g,.42,.42,.1,[0,.62,0],mat('#e9b4a6'));
  for(let i=0;i<5;i++){
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(.22,.95,8),mat(i%2?'#86a88e':'#72977f'));
    leaf.position.set(Math.cos(i*1.25)*.28,1.08,Math.sin(i*1.25)*.28); leaf.rotation.z=(i-2)*.18; leaf.rotation.x=Math.cos(i*1.25)*.25; g.add(leaf);
  }
  return g;
}
function createScene() {
  scene = new THREE.Scene(); scene.background = new THREE.Color('#c9b9e6'); scene.fog = new THREE.Fog('#c9b9e6', 17, 35);
  camera = new THREE.PerspectiveCamera(43, 1, .1, 100); camera.position.set(0, 9, 12); camera.lookAt(0,0,0);
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  const hemi = new THREE.HemisphereLight('#fff4e8','#746087',2.0); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff0d5',2.4); sun.position.set(-5,11,7); sun.castShadow=true; sun.shadow.mapSize.set(1024,1024); sun.shadow.camera.left=-14; sun.shadow.camera.right=14; sun.shadow.camera.top=14; sun.shadow.camera.bottom=-14; scene.add(sun);
  const warm = new THREE.PointLight('#ffd49e',45,13); warm.position.set(0,4,1); scene.add(warm);

  // Warm wooden floor with individually laid planks.
  box(scene,[19,.3,16],[0,-.2,0],mat('#876c81'));
  const plankMats = ['#c69b92','#d2a89b','#bd918a','#d7b0a3'].map(c=>mat(c));
  for(let row=0;row<16;row++) for(let col=0;col<10;col++) {
    const x=-8.55+col*1.9, z=-7.2+row*.94;
    const p=box(scene,[1.86,.07,.9],[x,-.015,z],plankMats[(row+col)%plankMats.length],{castShadow:false});
    p.receiveShadow=true;
  }
  // Walls with open front, softly coloured trim.
  box(scene,[19,5.8,.38],[0,2.7,-8.05],mat('#aa92b2'));
  box(scene,[.38,5.8,16],[-9.45,2.7,0],mat('#b89db5'));
  box(scene,[.38,5.8,16],[9.45,2.7,0],mat('#b89db5'));
  box(scene,[19,.22,.48],[0,.13,-7.78],mat('#e1c3ae'));
  // Windows: night-sky panels, frames and cross-bars.
  for (const x of [-4.4,1.3]) {
    box(scene,[3.35,3.5,.12],[x,3.1,-7.78],mat('#4f4b78',{roughness:.3,emissive:'#282748',emissiveIntensity:.45}));
    box(scene,[3.65,.16,.25],[x,4.9,-7.62],mat('#e7d1bd')); box(scene,[3.65,.16,.25],[x,1.34,-7.62],mat('#e7d1bd'));
    box(scene,[.16,3.7,.25],[x-1.82,3.1,-7.62],mat('#e7d1bd')); box(scene,[.16,3.7,.25],[x+1.82,3.1,-7.62],mat('#e7d1bd'));
    box(scene,[.11,3.5,.28],[x,3.1,-7.58],mat('#ddc5b4')); box(scene,[3.45,.11,.28],[x,3.1,-7.58],mat('#ddc5b4'));
    const moon=new THREE.Mesh(new THREE.SphereGeometry(.3,16,12),mat('#fff0be',.2,{emissive:'#fff0be',emissiveIntensity:1.2})); moon.position.set(x+.9,4.1,-7.5); scene.add(moon);
    for(let i=0;i<5;i++){ const st=new THREE.Mesh(new THREE.OctahedronGeometry(.07),mat('#fff0bf',.2,{emissive:'#ffe4a0',emissiveIntensity:1})); st.position.set(x-1.1+i*.47,2.3+(i%2)*.8,-7.5); scene.add(st); }
  }
  // Sofa and cushions.
  const sofa = new THREE.Group(); sofa.position.set(0,0,4.5); scene.add(sofa);
  box(sofa,[4.4,.65,1.35],[0,.55,0],mat('#8772a5'));
  box(sofa,[4.4,1.55,.35],[0,1.2,-.5],mat('#9b83b7'));
  box(sofa,[.42,1.05,1.5],[-2.0,.9,.02],mat('#806c9e')); box(sofa,[.42,1.05,1.5],[2.0,.9,.02],mat('#806c9e'));
  for(const [x,c] of [[-.95,'#e5b3a8'],[.15,'#d9c0eb'],[1.15,'#e9c98f']]) { box(sofa,[.9,.28,.95],[x,.97,.05],mat(c)); }
  for(const x of [-1.55,1.55]) for(const z of [-.35,.45]) cylinder(sofa,.07,.07,.48,[x,.24,z],mat('#72546c'));
  // Coffee table and books.
  const table = new THREE.Group(); table.position.set(0,0,1.55); scene.add(table);
  box(table,[2.9,.18,1.5],[0,.85,0],mat('#b77e70'));
  for(const x of [-1.15,1.15]) for(const z of [-.48,.48]) box(table,[.12,.85,.12],[x,.42,z],mat('#775a70'));
  box(table,[.5,.08,.35],[-.55,1.0,-.08],mat('#9c89bc')); box(table,[.42,.1,.32],[.55,1.0,.05],mat('#e5c38d'));
  // Bookcase and books.
  const shelf = new THREE.Group(); shelf.position.set(-7.65,0,-1.0); scene.add(shelf);
  box(shelf,[2.15,3.5,.5],[0,1.75,0],mat('#835f75'));
  for(let y of [.55,1.55,2.55,3.35]) box(shelf,[2.2,.12,.65],[0,y,.04],mat('#d8ac9a'));
  const bookColors=['#d28d9f','#8b9fbe','#d5b56e','#8ba88d','#ad8cc5','#e8c4a2'];
  for(let row=0;row<3;row++) for(let i=0;i<6;i++) box(shelf,[.2,.62+((i%2)*.12),.28],[-.85+i*.34,.95+row*1.0,.03],mat(bookColors[(i+row)%bookColors.length]));
  makePottedPlant(scene,-8.0,5.7,1.15); makePottedPlant(scene,7.9,5.8,.9); makePottedPlant(scene,7.5,-1.5,.75);
  // Side lamp.
  cylinder(scene,.12,.15,1.65,[-5.6,.83,4.2],mat('#8a708a'));
  const shade=new THREE.Mesh(new THREE.ConeGeometry(.55,.6,24,1,true),mat('#f6d8a7',.5,{emissive:'#e3b56d',emissiveIntensity:.45,side:THREE.DoubleSide})); shade.position.set(-5.6,1.95,4.2); scene.add(shade);
  const lamp=new THREE.PointLight('#ffd7a0',22,8); lamp.position.set(-5.6,2,4.2); scene.add(lamp);
  // Arcade cabinet.
  const arcade = new THREE.Group(); arcade.position.set(7.1,0,2.6); scene.add(arcade);
  box(arcade,[1.45,2.25,.9],[0,1.12,0],mat('#705b9d'));
  box(arcade,[1.12,.92,.08],[0,1.48,.49],mat('#9ed4d0',.35,{emissive:'#53b5b1',emissiveIntensity:.25}));
  box(arcade,[1.2,.18,.12],[0,.8,.53],mat('#e6c78e'));
  const stick=cylinder(arcade,.055,.055,.3,[.35,.98,.66],mat('#e48c99')); stick.rotation.z=-.25;
  const arcadeLabel=makeLabel('MINI GAME', '#fff0bf'); arcadeLabel.position.set(0,2.65,0); arcade.add(arcadeLabel);
  // Star garden portal.
  const portal = new THREE.Group(); portal.position.set(5.1,0,-6.85); scene.add(portal);
  box(portal,[.42,3.5,.45],[-1.1,1.75,0],mat('#8d6fa4')); box(portal,[.42,3.5,.45],[1.1,1.75,0],mat('#8d6fa4')); box(portal,[2.65,.4,.48],[0,3.45,0],mat('#a27db2'));
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.12,.12,14,60),mat('#d9c3ff',.3,{emissive:'#b796ff',emissiveIntensity:1.1})); ring.position.set(0,1.75,-.12); portal.add(ring);
  const inside=new THREE.Mesh(new THREE.CircleGeometry(1.02,48),new THREE.MeshBasicMaterial({color:'#7660a5',transparent:true,opacity:.55,side:THREE.DoubleSide})); inside.position.set(0,1.75,-.13); portal.add(inside);
  const portalLabel=makeLabel('STAR GARDEN  ✦  PLAY', '#ffe9ad'); portalLabel.position.set(0,4.05,.05); portal.add(portalLabel);
  const pLight=new THREE.PointLight('#bfa3ff',48,7); pLight.position.set(0,2,-.2); portal.add(pLight);
  addSparkles(scene,5.1,2,-6.4,18);
  // The fairy's little welcome plinth.
  const fairy = new THREE.Group(); fairy.position.set(-5.3,0,-3.8); scene.add(fairy);
  cylinder(fairy,.52,.62,.42,[0,.21,0],mat('#b88eaa'));
  const crystal=new THREE.Mesh(new THREE.OctahedronGeometry(.42,1),mat('#dfc7ff',.25,{emissive:'#ba9cff',emissiveIntensity:.75,transparent:true,opacity:.9})); crystal.position.y=1.05; fairy.add(crystal);
  const tinyStar=new THREE.Mesh(new THREE.OctahedronGeometry(.22),mat('#ffdfa0',.2,{emissive:'#ffd98a',emissiveIntensity:1.4})); tinyStar.position.y=1.75; fairy.add(tinyStar);
  const fairyLabel=makeLabel('FAIRY MENU  ✨','#ffe9b9'); fairyLabel.position.set(0,2.65,0); fairy.add(fairyLabel); addSparkles(fairy,0,1.3,0,11);
  // A little creative desk: the ProStudio editor opens when visitors interact with it.
  const studioDesk = new THREE.Group(); studioDesk.position.set(-4.65,0,-.15); scene.add(studioDesk);
  box(studioDesk,[2.35,.18,1.05],[0,.86,0],mat('#b78676'));
  for(const x of [-.98,.98]) for(const z of [-.34,.34]) box(studioDesk,[.13,.86,.13],[x,.42,z],mat('#805e70'));
  box(studioDesk,[1.12,1.25,.1],[0,1.58,-.39],mat('#eee2d1'));
  box(studioDesk,[.94,1.07,.035],[0,1.58,-.32],mat('#c6a9d7'));
  for(const [x,y,c] of [[-.24,1.72,'#e58ca9'],[.12,1.55,'#f4cf75'],[.28,1.86,'#79b6a2'],[-.12,1.36,'#7f91cb']]){
    const dab=new THREE.Mesh(new THREE.SphereGeometry(.09,10,8),mat(c));dab.position.set(x,y,-.285);studioDesk.add(dab);
  }
  cylinder(studioDesk,.17,.2,.25,[-.78,1.08,.08],mat('#d8a85f'));
  const studioLabel=makeLabel('DRAW + ANIMATE','#fff0c5');studioLabel.position.set(0,2.45,-.25);studioDesk.add(studioLabel);

  // Capsule dispenser beside the arcade: a little surprise game comes out of it.
  const capsuleMachine = new THREE.Group(); capsuleMachine.position.set(7.15,0,-.55); scene.add(capsuleMachine);
  cylinder(capsuleMachine,.72,.82,1.18,[0,.62,0],mat('#8b6ea6'));
  const globe = new THREE.Mesh(new THREE.SphereGeometry(.65,24,18),new THREE.MeshPhysicalMaterial({color:'#d9c9f1',roughness:.16,metalness:.04,transparent:true,opacity:.46,clearcoat:1}));globe.position.y=1.62;globe.castShadow=true;capsuleMachine.add(globe);
  const capsuleColors=['#f19ab4','#f1d27b','#8ec9bd','#a9a0e0','#f2b28c','#a9c4e4'];
  for(let i=0;i<9;i++){const cap=new THREE.Mesh(new THREE.SphereGeometry(.16,12,10),mat(capsuleColors[i%capsuleColors.length]));cap.position.set(Math.sin(i*2.3)*.38,1.34+(i%3)*.21,Math.cos(i*2.3)*.35);capsuleMachine.add(cap);}
  const knob=cylinder(capsuleMachine,.15,.15,.14,[.57,.62,.35],mat('#f5d99b'));knob.rotation.x=Math.PI/2;
  box(capsuleMachine,[.47,.34,.08],[0,.27,.69],mat('#584568'));
  const capsuleLabel=makeLabel('LUCKY CAPSULES','#fff0c5');capsuleLabel.position.set(0,2.55,0);capsuleMachine.add(capsuleLabel);

  // Interactive piano: eight real keyboard keys with a bench.
  const piano = new THREE.Group(); piano.position.set(-7.0,0,3.65); scene.add(piano);
  box(piano,[1.85,1.75,.62],[0,.9,0],mat('#493c58'));
  box(piano,[1.95,.18,.72],[0,1.82,.02],mat('#6e566d'));
  box(piano,[1.88,.16,.8],[0,.18,.02],mat('#5c4963'));
  for(let i=0;i<14;i++) box(piano,[.125,.12,.47],[-.82+i*.126,1.73,.48],mat(i%7===0?'#fff0df':'#fffaf1'));
  for(let i=0;i<10;i++) if(![2,6,9].includes(i%7)) box(piano,[.075,.13,.24],[-.75+i*.176,1.79,.28],mat('#2e2938'));
  box(piano,[1.45,.48,.48],[0,.5,1.0],mat('#8b6e83'));
  const pianoLabel=makeLabel('PIANO  ♪','#fff0c5');pianoLabel.position.set(0,2.35,0);piano.add(pianoLabel);

  // Aquarium with glass, water, moving fish and bubbles.
  const aquarium = new THREE.Group(); aquarium.position.set(-3.0,0,-6.7); scene.add(aquarium);
  box(aquarium,[2.65,1.75,.12],[0,1.75,0],mat('#8ed4e2',{transparent:true,opacity:.28,roughness:.12,metalness:.18}));
  box(aquarium,[2.5,1.55,.12],[0,1.75,.72],mat('#8ed4e2',{transparent:true,opacity:.25,roughness:.12,metalness:.15}));
  box(aquarium,[2.55,.18,.85],[0,.9,.36],mat('#4e8e9d'));
  box(aquarium,[2.55,.12,.85],[0,2.62,.36],mat('#b5dce2'));
  box(aquarium,[2.5,.5,.78],[0,1.15,.36],mat('#32849b',{transparent:true,opacity:.82}));
  const fishGroup=new THREE.Group();fishGroup.position.y=1.7;aquarium.add(fishGroup);aquariumFish=fishGroup;
  for(let i=0;i<4;i++){const fish=new THREE.Group();const body=new THREE.Mesh(new THREE.SphereGeometry(.18,12,9),mat(['#f3b66d','#f19bb2','#b5a3e8','#8bd3bd'][i]));body.scale.set(1.35,.72,.55);fish.add(body);const tail=new THREE.Mesh(new THREE.ConeGeometry(.12,.24,8),mat('#f4d18c'));tail.position.x=-.25;tail.rotation.z=Math.PI/2;fish.add(tail);fish.position.set(-.8+(i%2)*1.1,.05+(i%3)*.18,0);fish.userData.phase=i*1.7;fishGroup.add(fish);}
  for(let i=0;i<7;i++){const bubble=new THREE.Mesh(new THREE.SphereGeometry(.035+(i%3)*.012,8,8),mat('#d8f8ff',{transparent:true,opacity:.7,emissive:'#7bcfe8',emissiveIntensity:.35}));bubble.position.set(-.9+(i%4)*.58,1.2+(i%3)*.28,.25);bubble.userData.bubble=true;bubble.userData.phase=i*.8;aquarium.add(bubble);}
  const tankLabel=makeLabel('AQUARIUM  🐠','#d9f7ff');tankLabel.position.set(0,3.05,.2);aquarium.add(tankLabel);

  // Garden planter with little flowers that can be grown from the activity panel.
  const garden = new THREE.Group(); garden.position.set(4.3,0,4.55); scene.add(garden);
  box(garden,[3.2,.45,2.2],[0,.32,0],mat('#9b705d'));
  box(garden,[2.95,.18,1.95],[0,.58,0],mat('#594c43'));
  for(let i=0;i<7;i++){const stem=new THREE.Mesh(new THREE.CylinderGeometry(.025,.035,.5,6),mat('#6f9c70'));stem.position.set(-1.15+(i%4)*.7,.88,-.55+Math.floor(i/4)*.8);garden.add(stem);const bloom=new THREE.Mesh(new THREE.SphereGeometry(.16,10,8),mat(['#f1a7bd','#e9ca7e','#bda8e9'][i%3]));bloom.position.set(stem.position.x,1.18,stem.position.z);garden.add(bloom);}
  const gardenLabel=makeLabel('GARDEN  ✿','#e4f5d8');gardenLabel.position.set(0,1.95,0);garden.add(gardenLabel);

  // A real hinged doorway in the Villa wall for game-world transitions.
  const doorFrame = new THREE.Group(); doorFrame.position.set(9.12,0,-4.55); scene.add(doorFrame);
  box(doorFrame,[.34,4.0,.24],[0,2.0,-.98],mat('#d9b78f'));
  box(doorFrame,[.34,4.0,.24],[0,2.0,.98],mat('#d9b78f'));
  box(doorFrame,[.38,.3,2.2],[0,3.95,0],mat('#e8cda4'));
  villaDoor = new THREE.Group(); villaDoor.position.set(9.0,0,-5.48); scene.add(villaDoor);
  box(villaDoor,[.16,3.65,1.86],[0,1.82,.93],mat('#755b79'));
  box(villaDoor,[.2,3.25,1.5],[.1,1.82,.93],mat('#9c7b9c'));
  const doorStar=new THREE.Mesh(new THREE.OctahedronGeometry(.22),mat('#ffe5a4',{emissive:'#ffd37a',emissiveIntensity:.9}));doorStar.position.set(.23,2.0,.93);villaDoor.add(doorStar);
  const doorLabel=makeLabel('GAME GATE  ✦','#fff0c5');doorLabel.position.set(0,4.45,0);doorFrame.add(doorLabel);
  addSparkles(doorFrame,0,2.4,0,12);

  // Small rug and framed art.
  const rug=new THREE.Mesh(new THREE.CylinderGeometry(3.4,3.4,.06,64),mat('#967ca8')); rug.scale.set(1.15,1,.56); rug.position.set(0,.04,2.7); scene.add(rug);
  box(scene,[1.8,1.25,.15],[-7.1,4.15,-7.7],mat('#d9b7be'));
  box(scene,[1.5,.95,.08],[-7.1,4.15,-7.59],mat('#e9d8bc'));
  const artStar=new THREE.Mesh(new THREE.OctahedronGeometry(.34),mat('#b08ddb',.4,{emissive:'#9d7ccb',emissiveIntensity:.4})); artStar.position.set(-7.1,4.15,-7.5); scene.add(artStar);

  // A local Villa helper. Pip is an in-world guide, not another menu screen.
  const pip = createCharacter('Pip the Owl', '🦉', '#d39a62', false);
  pip.position.set(2.7, 0, -2.15); pip.scale.setScalar(.82); scene.add(pip);
  pip.userData.leftArm.rotation.z = -.12;

  player = createCharacter(visitorInfo.name, visitorInfo.avatar, visitorInfo.color, true); player.position.set(0,0,6.2); scene.add(player);
  colliders.push({x:0,z:4.5,r:1.55},{x:7.1,z:2.6,r:.85},{x:7.15,z:-.55,r:.8},{x:-7.65,z:-1,r:.85},{x:-5.3,z:-3.8,r:.65},{x:-4.65,z:-.15,r:.8},{x:5.1,z:-6.6,r:1.1},{x:-7,z:3.65,r:.9},{x:-3,z:-6.7,r:1.1},{x:4.3,z:4.55,r:1.3});
}
function resize() {
  if(!renderer || !camera) return;
  const rect=canvas.parentElement.getBoundingClientRect();
  const w=Math.max(1,rect.width),h=Math.max(1,rect.height);
  renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix();
}
function setPrompt(target) {
  currentTarget=target;
  interactButton.disabled=!target;
  hint.classList.toggle('idle',!target);
  hintText.textContent=target ? target.prompt : 'Walk up to something to interact';
}
function nearestTarget() {
  const p=player.position;
  const targets=[
    {id:'fairy',x:-5.3,z:-3.8,r:1.6,prompt:'Open the fairy menu',action:()=>window.Partwithme?.openMenu?.()},
    {id:'sofa',x:0,z:4.5,r:2.0,prompt:'Take a seat on the sofa',action:sitDown},
    {id:'portal',x:5.1,z:-5.3,r:2.0,prompt:'Enter the Star Garden portal',action:()=>window.Partwithme?.openMiniGame()},
    {id:'arcade',x:7.1,z:2.6,r:1.7,prompt:'Play Star Catcher at the arcade',action:()=>window.Partwithme?.openMiniGame()},
    {id:'capsules',x:7.15,z:-.55,r:1.65,prompt:'Turn the Lucky Capsule Machine',action:()=>window.Partwithme?.openArcade?.()},
    {id:'books',x:-7.65,z:-1,r:1.7,prompt:'Choose a book and read it',action:()=>window.Partwithme?.openLibrary?.()},
    {id:'studio',x:-4.65,z:-.15,r:1.7,prompt:'Draw and animate in ProStudio',action:()=>window.Partwithme?.openStudio?.()},
    {id:'pip',x:2.7,z:-2.15,r:1.8,prompt:'Ask Pip the Owl for a helpful tip',action:()=>window.Partwithme?.villaGuideTalk?.()},
    {id:'piano',x:-7,z:3.65,r:1.8,prompt:'Play the piano',action:()=>window.Partwithme?.openVillaActivity?.('piano')},
    {id:'aquarium',x:-3,z:-6.7,r:1.8,prompt:'Visit the aquarium',action:()=>window.Partwithme?.openVillaActivity?.('aquarium')},
    {id:'garden',x:4.3,z:4.55,r:1.8,prompt:'Tend the garden',action:()=>window.Partwithme?.openVillaActivity?.('garden')},
    {id:'gamegate',x:8.2,z:-4.55,r:1.6,prompt:'Open the magical game gate',action:()=>{villaDoorTarget=-1.25;window.Partwithme?.showToast?.('The game gate opens with a shimmer. Choose a game from the fairy menu.');}}
  ];
  const nearbyVisitor=[...visitors.entries()].map(([id,group])=>({id,x:group.position.x,z:group.position.z,r:1.45,prompt:`Wave hello to ${group.userData.name}`,action:()=>{socket?.emit('villa:emote',{emote:'wave'});window.Partwithme?.showToast?.(`You waved hello to ${group.userData.name}!`);}})).find(t=>Math.hypot(p.x-t.x,p.z-t.z)<t.r);
  return targets.find(t=>Math.hypot(p.x-t.x,p.z-t.z)<t.r)||nearbyVisitor||null;
}
function sitDown(){
  if(player.userData.sittingUntil>Date.now()) return;
  player.userData.sittingUntil=Date.now()+2600;
  window.Partwithme?.showToast('You take a comfy little break. ✨');
}
function interact(){ if(currentTarget?.action) currentTarget.action(); }
function sendPosition(force=false) {
  if(!socket?.connected) return;
  const now=performance.now();
  if(!force && now-lastSent<100) return;
  if(!force && player.position.distanceTo(lastSentPosition)<.07) return;
  lastSent=now; lastSentPosition.copy(player.position);
  socket.emit('villa:move',{x:player.position.x,z:player.position.z,rotation:player.rotation.y});
}
function upsertVisitor(data) {
  if(!data || !data.id || data.id===socket?.id) return;
  let group=visitors.get(data.id);
  if(!group){ group=createCharacter(data.name,data.avatar,data.color,false); scene.add(group); visitors.set(data.id,group); }
  group.position.set(Number(data.x)||0,0,Number(data.z)||0); group.rotation.y=Number(data.rotation)||0;
  if(data.name!==group.userData.name || data.avatar!==group.userData.avatar){
    group.userData.name=data.name; group.userData.avatar=data.avatar;
    const old=group.children.find(c=>c.isSprite); if(old){group.remove(old);old.material.map?.dispose();old.material.dispose();}
    const sp=makeNameSprite(data.name,data.avatar);sp.position.y=2.35;group.add(sp);
  }
  if(data.color && data.color!==group.userData.color){group.userData.color=data.color; group.children[0].material.color.set(data.color);}
}
function wave(group) {
  if(!group) return;
  group.userData.emote='wave'; group.userData.emoteUntil=Date.now()+1250;
}
function onKeyDown(e) {
  const k=e.key.toLowerCase();
  if(['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright','shift','e',' '].includes(k)) e.preventDefault();
  if(k==='e' && !e.repeat){interact();return;}
  if(k===' ' && !e.repeat){socket?.emit('villa:emote',{emote:'sparkle'});return;}
  keys.add(k);
}
function onKeyUp(e){ keys.delete(e.key.toLowerCase()); }
function bindTouchControls(){
  document.querySelectorAll('[data-villa-move]').forEach(button=>{
    const map={up:'w',down:'s',left:'a',right:'d'}; const key=map[button.dataset.villaMove];
    const down=e=>{e.preventDefault();keys.add(key);button.setPointerCapture?.(e.pointerId);};
    const up=e=>{e.preventDefault();keys.delete(key);};
    button.addEventListener('pointerdown',down); button.addEventListener('pointerup',up); button.addEventListener('pointercancel',up); button.addEventListener('lostpointercapture',up);
  });
}
function update(dt, elapsed) {
  if(doorSequence){
    doorSequence.elapsed+=dt;
    const t=Math.min(1,doorSequence.elapsed/doorSequence.duration);
    const distance=t*doorSequence.totalLength;
    let travelled=0,segment=0;
    while(segment<doorSequence.lengths.length-1 && travelled+doorSequence.lengths[segment]<distance){travelled+=doorSequence.lengths[segment];segment++;}
    const segmentLength=doorSequence.lengths[segment]||1;
    const local=THREE.MathUtils.clamp((distance-travelled)/segmentLength,0,1);
    player.position.lerpVectors(doorSequence.points[segment],doorSequence.points[segment+1],local);
    const delta=doorSequence.points[segment+1].clone().sub(doorSequence.points[segment]);
    player.rotation.y=Math.atan2(delta.x,delta.z);
    player.position.y=Math.abs(Math.sin(doorSequence.elapsed*8))*.055;
    if(t>.7)villaDoorTarget=-1.25;
    if(t>=1){const done=doorSequence.done;doorSequence=null;done?.();}
  }
  let dx=0,dz=0;
  if(keys.has('w')||keys.has('arrowup')) dz-=1;
  if(keys.has('s')||keys.has('arrowdown')) dz+=1;
  if(keys.has('a')||keys.has('arrowleft')) dx-=1;
  if(keys.has('d')||keys.has('arrowright')) dx+=1;
  const moving=!doorSequence&&(dx!==0||dz!==0);
  if(moving){
    movement.set(dx,0,dz).normalize();
    const speed=(keys.has('shift')?6.4:4.4)*dt;
    const oldX=player.position.x, oldZ=player.position.z;
    player.position.x=THREE.MathUtils.clamp(player.position.x+movement.x*speed,-8.25,8.25);
    player.position.z=THREE.MathUtils.clamp(player.position.z+movement.z*speed,-6.85,6.85);
    // Prevent walking through the large pieces of furniture.
    for(const c of colliders){const d=Math.hypot(player.position.x-c.x,player.position.z-c.z);const before=Math.hypot(oldX-c.x,oldZ-c.z);if(d<c.r && d<before){player.position.x=oldX;player.position.z=oldZ;break;}}
    player.rotation.y=Math.atan2(movement.x,movement.z);
    player.userData.walk+=dt*10;
    player.position.y=Math.abs(Math.sin(player.userData.walk))*.06;
    sendPosition();
  } else player.position.y=THREE.MathUtils.lerp(player.position.y,0,dt*8);
  if(player.userData.sittingUntil>Date.now()){player.position.y=-.25;} else if(!moving) player.position.y=THREE.MathUtils.lerp(player.position.y,0,dt*6);
  if(aquariumFish) aquariumFish.children.forEach((fish,i)=>{fish.position.x=Math.sin(elapsed*.65+fish.userData.phase)*.72;fish.position.y=.05+Math.sin(elapsed*1.2+fish.userData.phase)*.14;fish.rotation.y=Math.cos(elapsed*.65+fish.userData.phase)>0?0:Math.PI;});
  if(villaDoor) villaDoor.rotation.y=THREE.MathUtils.damp(villaDoor.rotation.y,villaDoorTarget,5,dt);
  if(player.userData.emoteUntil>Date.now()) player.userData.leftArm.rotation.z=Math.sin(elapsed*18)*.85-.8; else player.userData.leftArm.rotation.z=THREE.MathUtils.lerp(player.userData.leftArm.rotation.z,0,dt*7);
  const target=nearestTarget(); setPrompt(target);
  // Camera follows gently from behind the avatar.
  const desired=new THREE.Vector3(player.position.x,8.8,player.position.z+10.8);
  camera.position.lerp(desired,1-Math.pow(.001,dt)); camera.lookAt(player.position.x,0.85,player.position.z-0.4);
  scene.children.forEach(obj=>{ if(obj.isGroup && obj.children.some(c=>c.geometry?.type==='OctahedronGeometry')) obj.children.forEach(st=>{if(st.userData.floatPhase!==undefined) st.position.y+=Math.sin(elapsed*1.7+st.userData.floatPhase)*.0009;}); });
  for(const [id,group] of visitors){
    const targetPos=remoteTargets.get(id); if(targetPos){group.position.lerp(targetPos.position,Math.min(1,dt*12));group.rotation.y=THREE.MathUtils.lerp(group.rotation.y,targetPos.rotation,Math.min(1,dt*10));}
    if(group.userData.emoteUntil>Date.now()) group.userData.leftArm.rotation.z=Math.sin(elapsed*18)*.85-.8; else group.userData.leftArm.rotation.z=THREE.MathUtils.lerp(group.userData.leftArm.rotation.z,0,dt*7);
  }
}
function animate(time){
  requestAnimationFrame(animate);
  const dt=Math.min(.04,Math.max(.001,(time-lastTime)/1000||.016)); lastTime=time;
  update(dt,time/1000); renderer.render(scene,camera);
}

try {
  createScene(); resize(); window.addEventListener('resize',resize);
  window.addEventListener('keydown',onKeyDown); window.addEventListener('keyup',onKeyUp); window.addEventListener('blur',()=>keys.clear());
  bindTouchControls();
  document.getElementById('villaInteractButton').addEventListener('click',interact);
  document.getElementById('villaWaveButton').addEventListener('click',()=>{wave(player);socket?.emit('villa:emote',{emote:'wave'});});
  window.addEventListener('pwm:villa-interact',interact);
  window.addEventListener('pwm:villa:door-transition',()=>{villaDoorTarget=-1.25;});
  window.addEventListener('pwm:villa-players',e=>{
    const list=e.detail||[]; const ids=new Set(list.map(v=>v.id));
    for(const [id,obj] of visitors) if(!ids.has(id)){scene.remove(obj);visitors.delete(id);remoteTargets.delete(id);}
    list.forEach(upsertVisitor);
    document.getElementById('villaOnlineCount').textContent=`${list.length} ${list.length===1?'VISITOR':'VISITORS'} IN THE VILLA`;
    const me=list.find(v=>v.id===socket?.id); if(me){player.position.set(me.x,0,me.z);sendPosition(true);}
  });
  window.addEventListener('pwm:villa-player-joined',e=>upsertVisitor(e.detail));
  window.addEventListener('pwm:villa-player-moved',e=>{const d=e.detail;if(!d||d.id===socket?.id)return;const group=visitors.get(d.id);if(group)remoteTargets.set(d.id,{position:new THREE.Vector3(d.x,0,d.z),rotation:d.rotation||0});});
  window.addEventListener('pwm:villa-player-left',e=>{const id=e.detail?.id;const v=visitors.get(id);if(v){scene.remove(v);visitors.delete(id);remoteTargets.delete(id);}});
  window.addEventListener('pwm:villa-player-emote',e=>{const d=e.detail;if(!d)return;if(d.id===socket?.id)wave(player);else wave(visitors.get(d.id));});
  window.addEventListener('pwm:profile-updated',()=>{
    const p=window.Partwithme?.getProfile?.();if(!p)return;
    player.userData.name=p.name;player.userData.avatar=p.avatar;player.children.find(c=>c.isSprite)?.material.map?.dispose();
    const old=player.children.find(c=>c.isSprite);if(old){player.remove(old);old.material.dispose();}
    const tag=makeNameSprite(p.name,p.avatar);tag.position.y=2.35;player.add(tag);
    player.children[0].material.color.set(p.color);
  });
  window.Partwithme && (window.Partwithme.villaReady=true);
  if(window.Partwithme) window.Partwithme.beginVillaDoorSequence = callback => {
    if(doorSequence){doorSequence.done=callback;return;}
    keys.clear();
    const start=player.position.clone();
    const points=[start,new THREE.Vector3(3.15,0,6.2),new THREE.Vector3(8.05,0,6.2),new THREE.Vector3(8.05,0,-4.55)];
    const lengths=points.slice(1).map((point,index)=>point.distanceTo(points[index]));
    const totalLength=lengths.reduce((sum,value)=>sum+value,0);
    doorSequence={points,lengths,totalLength,duration:Math.max(2.8,totalLength/5.4),elapsed:0,done:callback};
  };
  loading.classList.add('done'); setTimeout(()=>loading.remove(),600);
  const joinVilla=()=>{const p=window.Partwithme?.getProfile?.()||visitorInfo;socket?.emit('villa:join',p,result=>{document.getElementById('villaConnectionLabel').textContent=result?.ok?'Connected to the shared Villa':'Villa connection unavailable';});};
  socket?.on('connect',joinVilla); if(socket?.connected) joinVilla();
  requestAnimationFrame(animate);
} catch (err) {
  console.error('Villa setup failed:',err);
  loading.innerHTML='<strong>The Villa could not start in this browser.</strong><small>Try updating your browser and reopening Partwithme.</small>';
}
