'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const home = $('creativeHome');
  const editor = $('creativeEditor');
  const mount = $('creativeEditorMount');
  const projectGrid = $('creativeProjectGrid');
  const STORAGE_KEY = 'pwm_creative_projects_v1';
  const MAX_PROJECTS = 18;
  let activeTool = null;
  let activeProject = null;
  let animationTimer = null;
  let runToken = 0;

  const TOOLS = {
    drawing: {title:'Drawing Studio', kicker:'ART & ILLUSTRATION'},
    animation: {title:'Animation Studio', kicker:'FRAME BY FRAME'},
    maker: {title:'Game Maker', kicker:'SCRATCH-STYLE BLOCK CODING'},
    comic: {title:'Comic Studio', kicker:'PANELS & SPEECH'},
    story: {title:'Story Studio', kicker:'WRITE YOUR WORLD'},
    prostudio: {title:'ProStudio', kicker:'ADVANCED DRAWING & ANIMATION'}
  };

  function safeProjects(){
    try { const value=JSON.parse(localStorage.getItem(STORAGE_KEY)||'[]'); return Array.isArray(value)?value:[]; }
    catch { return []; }
  }
  function writeProjects(items){
    try { localStorage.setItem(STORAGE_KEY,JSON.stringify(items.slice(0,MAX_PROJECTS))); return true; }
    catch { window.Partwithme?.showToast?.('The project could not be saved. Try exporting it, or remove an older large project.'); return false; }
  }
  function newId(){ return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2,8)}`; }
  function esc(s){ return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function saveProject(type,title,data,id){
    const items=safeProjects();
    const project={id:id||activeProject?.id||newId(),type,title:(title||TOOLS[type]?.title||'Untitled project').trim().slice(0,50),updated:Date.now(),data};
    const old=items.filter(p=>p.id!==project.id);
    old.unshift(project);
    if(!writeProjects(old)) return false;
    activeProject=project;
    const status=$('creativeSaveStatus'); if(status) status.textContent='Saved on this device ✓';
    renderProjectDesk();
    return true;
  }
  function removeProject(id){
    writeProjects(safeProjects().filter(p=>p.id!==id));
    renderProjectDesk();
  }
  function exportBackup(){
    const items=safeProjects();
    if(!items.length){alert('There are no saved projects to back up yet.');return;}
    downloadBlob(new Blob([JSON.stringify({format:'partwithme-creative-backup',version:1,exportedAt:new Date().toISOString(),projects:items},null,2)],{type:'application/json'}),'Partwithme-Creative-Projects-Backup.json');
  }
  function importBackup(file){
    if(!file)return;
    if(file.size>15*1024*1024){alert('That backup is larger than 15 MB.');return;}
    const reader=new FileReader();reader.onload=()=>{try{const parsed=JSON.parse(String(reader.result||''));const incoming=Array.isArray(parsed)?parsed:parsed.projects;if(!Array.isArray(incoming))throw new Error('No projects were found in this backup.');const allowed=new Set(Object.keys(TOOLS));const valid=incoming.filter(p=>p&&typeof p==='object'&&typeof p.title==='string'&&allowed.has(p.type)&&p.data&&typeof p.data==='object').slice(0,MAX_PROJECTS);if(!valid.length)throw new Error('This backup does not contain supported Partwithme projects.');const map=new Map(safeProjects().map(p=>[p.id,p]));valid.forEach((p,i)=>{const id=typeof p.id==='string'?p.id:newId();map.set(id,{...p,id,updated:Number(p.updated)||Date.now()});});if(!writeProjects([...map.values()].sort((a,b)=>b.updated-a.updated))){throw new Error('The browser could not store this backup. Try importing fewer projects.');}renderProjectDesk();alert(`Imported ${valid.length} project${valid.length===1?'':'s'} into this device's Project Desk.`);}catch(err){alert(err.message||'That file could not be imported.');}};reader.onerror=()=>alert('The backup file could not be read.');reader.readAsText(file);
  }
  function renderProjectDesk(){
    if(!projectGrid)return;
    const items=safeProjects();
    if(!items.length){projectGrid.innerHTML='<div class="creative-empty-project"><span>🗂️</span><strong>Your desk is ready</strong><p>Start a drawing, game, comic or story. Your saved projects will appear here.</p></div>';return;}
    const icons={drawing:'🖌️',animation:'🎞️',maker:'🧩',comic:'💬',story:'📖',prostudio:'✨'};
    projectGrid.innerHTML=items.map(p=>`<article class="creative-project-card"><button class="creative-project-open" data-project-open="${esc(p.id)}"><span class="creative-project-preview">${icons[p.type]||'✦'}</span><span class="creative-project-copy"><strong>${esc(p.title)}</strong><small>${esc(TOOLS[p.type]?.title||p.type)} · ${new Date(p.updated).toLocaleDateString()}</small></span></button><button class="creative-project-delete" data-project-delete="${esc(p.id)}" aria-label="Delete ${esc(p.title)}">×</button></article>`).join('');
  }

  function setEditor(tool){
    activeTool=tool;
    home.classList.add('hidden'); editor.classList.remove('hidden');
    $('creativeEditorTitle').textContent=TOOLS[tool]?.title||'Creative Studio';
    $('creativeEditorKicker').textContent=TOOLS[tool]?.kicker||'WORKSHOP';
    $('creativeSaveStatus').textContent=activeProject?'Saved project':'Not saved yet';
  }
  function returnHome(){
    stopAnimation(); stopMaker();
    activeTool=null; activeProject=null;
    mount.innerHTML=''; editor.classList.add('hidden'); home.classList.remove('hidden');
    renderProjectDesk();
  }
  function stopAnimation(){ if(animationTimer){clearInterval(animationTimer);animationTimer=null;} }
  function stopMaker(){ runToken++; }
  function deviceNotice(tool){
    const modal=$('creativeDeviceModal');
    const mobile=window.matchMedia('(max-width: 760px), (pointer:coarse)').matches;
    if(mobile){
      $('creativeDeviceIcon').textContent='📱';
      $('creativeDeviceTitle').textContent='A little heads-up!';
      $('creativeDeviceText').textContent=tool==='prostudio'?'ProStudio works on your phone, but its detailed controls are much easier on a computer. You can still continue on your phone.':'This workshop is available on your phone. Some controls may feel roomier on a computer.';
    } else {
      $('creativeDeviceIcon').textContent='💻';
      $('creativeDeviceTitle').textContent='You’re on the recommended device!';
      $('creativeDeviceText').textContent='This editor is designed for computers. You’re all set — press OK to open it.';
    }
    modal.classList.remove('hidden');
    const go=()=>{modal.classList.add('hidden');openTool(tool);};
    $('creativeDeviceContinue').onclick=go;
    $('creativeDeviceCancel').onclick=()=>modal.classList.add('hidden');
  }
  function openTool(tool,project=null){
    if(!TOOLS[tool])return;
    activeProject=project;
    if(tool==='prostudio'){
      setEditor(tool);
      mount.innerHTML=`<div class="studio-frame-wrap creative-pro-frame"><iframe id="proStudioFrame" src="/prostudio.html" title="ProStudio drawing and animation editor" allow="clipboard-read; clipboard-write"></iframe></div><p class="studio-note">ProStudio's own project storage and export tools are separate from the Project Desk. Export PNG, GIF or video from inside ProStudio to keep a copy.</p>`;
      return;
    }
    setEditor(tool);
    if(tool==='drawing')renderDrawing(project);
    if(tool==='animation')renderAnimation(project);
    if(tool==='maker')renderMaker(project);
    if(tool==='comic')renderComic(project);
    if(tool==='story')renderStory(project);
  }

  function downloadBlob(blob,name){
    const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  function downloadDataUrl(data,name){const a=document.createElement('a');a.href=data;a.download=name;a.click();}
  function canvasToData(canvas){try{return canvas.toDataURL('image/png');}catch{return '';}}
  function loadImage(src){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;img.src=src;});}
  function titleInput(value='Untitled project'){
    return `<label class="cs-title-field">PROJECT NAME<input id="csProjectName" maxlength="50" value="${esc(value)}"></label>`;
  }
  function editorActions(extra=''){
    return `<div class="cs-toolbar-actions">${extra}<button class="button button-primary" id="csSave">Save project ✓</button></div>`;
  }
  function readTitle(){return $('csProjectName')?.value.trim()||'Untitled project';}

  // DRAWING STUDIO ---------------------------------------------------------
  function renderDrawing(project){
    const data=project?.data||{};
    mount.innerHTML=`<div class="cs-workspace">${titleInput(project?.title||'My drawing')}<div class="cs-toolbar"><div class="cs-tool-group"><label>COLOUR <input type="color" id="csColor" value="${esc(data.color||'#493b68')}"></label><label>SIZE <input type="range" id="csSize" min="1" max="42" value="${Number(data.size)||8}"><b id="csSizeValue">${Number(data.size)||8}px</b></label></div><div class="cs-tool-group"><button class="cs-tool-button active" id="csBrush">✏️ Brush</button><button class="cs-tool-button" id="csEraser">⌫ Eraser</button><button class="cs-tool-button" id="csUndo">↶ Undo</button><button class="cs-tool-button" id="csRedo">↷ Redo</button><button class="cs-tool-button" id="csClear">Clear</button></div>${editorActions('<button class="button button-secondary" id="csExport">Export PNG ↓</button>')}</div><div class="cs-canvas-card"><canvas id="csDrawCanvas" width="960" height="600" aria-label="Drawing canvas"></canvas></div><p class="cs-help">Draw with your mouse, pen or finger. Use Undo if you make a mistake. Your work saves in this browser.</p></div>`;
    const canvas=$('csDrawCanvas'),ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    if(data.image){loadImage(data.image).then(img=>ctx.drawImage(img,0,0,canvas.width,canvas.height)).catch(()=>{});}
    let color=data.color||'#493b68',size=Number(data.size)||8,eraser=false,drawing=false,undo=[],redo=[];
    const snapshot=()=>{undo.push(canvasToData(canvas));if(undo.length>24)undo.shift();redo=[];};
    const restore=(src)=>loadImage(src).then(img=>{ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0);});
    function point(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height};}
    canvas.addEventListener('pointerdown',e=>{e.preventDefault();snapshot();drawing=true;canvas.setPointerCapture(e.pointerId);const p=point(e);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=eraser?'#ffffff':color;ctx.lineWidth=size*canvas.width/canvas.getBoundingClientRect().width;ctx.lineTo(p.x+.1,p.y+.1);ctx.stroke();});
    canvas.addEventListener('pointermove',e=>{if(!drawing)return;e.preventDefault();const p=point(e);ctx.strokeStyle=eraser?'#ffffff':color;ctx.lineWidth=size*canvas.width/canvas.getBoundingClientRect().width;ctx.lineTo(p.x,p.y);ctx.stroke();});
    const end=()=>{drawing=false;ctx.closePath();};canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);canvas.addEventListener('lostpointercapture',end);
    $('csColor').addEventListener('input',e=>{color=e.target.value;});$('csSize').addEventListener('input',e=>{size=Number(e.target.value);$('csSizeValue').textContent=`${size}px`;});
    $('csBrush').onclick=()=>{eraser=false;$('csBrush').classList.add('active');$('csEraser').classList.remove('active');};$('csEraser').onclick=()=>{eraser=true;$('csEraser').classList.add('active');$('csBrush').classList.remove('active');};
    $('csUndo').onclick=async()=>{if(!undo.length)return;redo.push(canvasToData(canvas));await restore(undo.pop());};$('csRedo').onclick=async()=>{if(!redo.length)return;undo.push(canvasToData(canvas));await restore(redo.pop());};
    $('csClear').onclick=()=>{snapshot();ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);};
    $('csExport').onclick=()=>downloadDataUrl(canvasToData(canvas),`${readTitle().replace(/[^a-z0-9-_ ]/gi,'').trim()||'drawing'}.png`);
    $('csSave').onclick=()=>saveProject('drawing',readTitle(),{image:canvasToData(canvas),color,size},project?.id);
  }

  // ANIMATION STUDIO -------------------------------------------------------
  function renderAnimation(project){
    const data=project?.data||{};let frames=Array.isArray(data.frames)&&data.frames.length?data.frames.slice(0,40):[];let current=0;
    mount.innerHTML=`<div class="cs-workspace">${titleInput(project?.title||'My animation')}<div class="cs-toolbar cs-animation-toolbar"><div class="cs-tool-group"><label>COLOUR <input type="color" id="caColor" value="#5c4a82"></label><label>BRUSH <input type="range" id="caSize" min="2" max="34" value="8"></label></div><div class="cs-tool-group"><button class="cs-tool-button" id="caUndo">↶ Undo</button><button class="cs-tool-button" id="caClear">Clear frame</button><button class="cs-tool-button" id="caAdd">＋ Blank frame</button><button class="cs-tool-button" id="caDuplicate">▣ Duplicate</button><button class="cs-tool-button" id="caDelete">Delete frame</button></div>${editorActions('<button class="button button-secondary" id="caPlay">▶ Play</button><button class="button button-secondary" id="caExport">Export WebM ↓</button>')}</div><div class="cs-animation-layout"><div class="cs-canvas-card"><canvas id="caCanvas" width="800" height="500" aria-label="Animation frame drawing area"></canvas></div><aside class="cs-frame-side"><div class="cs-frame-side-top"><strong>Frames</strong><small id="caFrameCount">1 frame</small></div><div class="cs-frame-strip" id="caFrameStrip"></div><label class="cs-fps">PLAYBACK SPEED <select id="caFps"><option value="2">2 FPS</option><option value="4" selected>4 FPS</option><option value="6">6 FPS</option><option value="10">10 FPS</option><option value="12">12 FPS</option></select></label><p class="cs-help">Add a frame, make a small change, then play to see the movement.</p></aside></div></div>`;
    const canvas=$('caCanvas'),ctx=canvas.getContext('2d');let undo=[];
    const blank=()=>{const c=document.createElement('canvas');c.width=800;c.height=500;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,800,500);return c.toDataURL('image/png');};
    if(!frames.length)frames=[blank()];
    async function showFrame(){const img=await loadImage(frames[current]);ctx.clearRect(0,0,800,500);ctx.drawImage(img,0,0,800,500);$('caFrameCount').textContent=`${frames.length} frame${frames.length===1?'':'s'} · ${current+1} selected`;renderStrip();}
    function renderStrip(){ $('caFrameStrip').innerHTML=frames.map((f,i)=>`<button class="cs-frame-thumb ${i===current?'active':''}" data-frame="${i}" aria-label="Select frame ${i+1}"><img src="${f}" alt=""><small>${i+1}</small></button>`).join('');$('caFrameStrip').querySelectorAll('[data-frame]').forEach(b=>b.onclick=()=>{frames[current]=canvasToData(canvas);current=Number(b.dataset.frame);showFrame();}); }
    showFrame();
    const snapshot=()=>undo.push(canvasToData(canvas));
    let drawing=false;function pt(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*800/r.width,y:(e.clientY-r.top)*500/r.height};}
    canvas.addEventListener('pointerdown',e=>{e.preventDefault();snapshot();drawing=true;canvas.setPointerCapture(e.pointerId);const p=pt(e);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=$('caColor').value;ctx.lineWidth=Number($('caSize').value)*800/canvas.getBoundingClientRect().width;});
    canvas.addEventListener('pointermove',e=>{if(!drawing)return;const p=pt(e);ctx.lineTo(p.x,p.y);ctx.stroke();});const end=()=>{drawing=false;ctx.closePath();frames[current]=canvasToData(canvas);};canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);canvas.addEventListener('lostpointercapture',end);
    $('caUndo').onclick=async()=>{if(!undo.length)return;frames[current]=undo.pop();showFrame();};$('caClear').onclick=()=>{snapshot();ctx.fillStyle='#fff';ctx.fillRect(0,0,800,500);frames[current]=canvasToData(canvas);};
    $('caAdd').onclick=()=>{frames[current]=canvasToData(canvas);if(frames.length>=40){alert('This prototype supports up to 40 frames per animation.');return;}frames.splice(current+1,0,blank());current++;showFrame();};
    $('caDuplicate').onclick=()=>{frames[current]=canvasToData(canvas);if(frames.length>=40)return;frames.splice(current+1,0,frames[current]);current++;showFrame();};
    $('caDelete').onclick=()=>{if(frames.length===1){frames=[blank()];current=0;}else{frames.splice(current,1);current=Math.max(0,current-1);}showFrame();};
    $('caPlay').onclick=()=>{if(animationTimer){stopAnimation();$('caPlay').textContent='▶ Play';showFrame();return;}frames[current]=canvasToData(canvas);let i=0;$('caPlay').textContent='Ⅱ Pause';animationTimer=setInterval(async()=>{current=i%frames.length;i++;await showFrame();if(i>=frames.length*3){stopAnimation();$('caPlay').textContent='▶ Play';}},1000/Number($('caFps').value));};
    $('csSave').onclick=()=>{frames[current]=canvasToData(canvas);saveProject('animation',readTitle(),{frames},project?.id);};
    $('caExport').onclick=async()=>{
      frames[current]=canvasToData(canvas);
      if(!canvas.captureStream||!window.MediaRecorder){alert('WebM export is not available in this browser. Save your project here, or export the frames individually by taking screenshots.');return;}
      try{const stream=canvas.captureStream(8);const mime=MediaRecorder.isTypeSupported('video/webm;codecs=vp9')?'video/webm;codecs=vp9':'video/webm';const recorder=new MediaRecorder(stream,{mimeType:mime});const chunks=[];recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};recorder.onstop=()=>{downloadBlob(new Blob(chunks,{type:'video/webm'}),`${readTitle().replace(/[^a-z0-9-_ ]/gi,'').trim()||'animation'}.webm`);stream.getTracks().forEach(t=>t.stop());};recorder.start();let i=0;const timer=setInterval(async()=>{const img=await loadImage(frames[i%frames.length]);ctx.clearRect(0,0,800,500);ctx.drawImage(img,0,0,800,500);i++;if(i>=frames.length*3){clearInterval(timer);recorder.stop();showFrame();}},125);}catch{alert('This browser could not create a WebM export. Your frames can still be saved as a project.');}
    };
  }

  // SCRATCH-LIKE BLOCK GAME MAKER -----------------------------------------
  function renderMaker(project){
    const data=project?.data||{};let blocks=Array.isArray(data.blocks)?data.blocks:[];let sprite=data.sprite||'🐸';
    const palette=[['move','Move 40 steps','40'],['turn','Turn 30°','30'],['say','Say hello','Hello!'],['jump','Jump',''],['color','Change outline colour','#8b72e8'],['wait','Wait 1 second','1']];
    mount.innerHTML=`<div class="cs-workspace">${titleInput(project?.title||'My first game')}<div class="cs-maker-intro"><span>🟢</span><div><strong>When the green flag is clicked…</strong><small>Add blocks to the script, then press the green flag to run them in order.</small></div><button class="button button-primary" id="cmRun">▶ Green flag</button><button class="button button-secondary" id="cmStop">■ Stop</button></div><div class="cs-maker-layout"><section class="cs-maker-palette"><div class="cs-mini-heading"><span class="kicker">BLOCK PALETTE</span><strong>Tap a block to add it</strong></div>${palette.map(([type,label,value])=>`<button class="cs-code-block block-${type}" draggable="true" data-block-add="${type}" data-block-value="${esc(value)}"><span>${label}</span><b>＋</b></button>`).join('')}<p class="cs-help">This starter editor uses safe built-in actions — it does not run arbitrary code.</p></section><section class="cs-maker-script"><div class="cs-mini-heading"><span class="kicker">YOUR SCRIPT</span><strong id="cmBlockCount">${blocks.length} blocks</strong></div><div class="cs-script-stack" id="cmStack"><div class="cs-event-block">🟢 When green flag clicked</div><div class="cs-script-list" id="cmScriptList"></div></div><div class="cs-maker-actions"><button class="button button-secondary" id="cmClear">Clear script</button><button class="button button-secondary" id="cmSave">Save project ✓</button></div></section><section class="cs-maker-stage-panel"><div class="cs-mini-heading"><span class="kicker">GAME PREVIEW</span><strong>Test your script</strong></div><canvas id="cmStage" width="640" height="360" aria-label="Game preview stage"></canvas><div class="cs-stage-controls"><label>SPRITE <select id="cmSprite"><option value="🐸">🐸 Frog</option><option value="🐱">🐱 Cat</option><option value="🦊">🦊 Fox</option><option value="🐼">🐼 Panda</option><option value="🐰">🐰 Bunny</option><option value="🚀">🚀 Rocket</option></select></label><span id="cmStatus" aria-live="polite">Ready when you are!</span></div></section></div></div>`;
    const stage=$('cmStage'),ctx=stage.getContext('2d');let state={x:320,y:240,angle:0,ring:'#8b72e8',speech:''};
    if(['🐸','🐱','🦊','🐼','🐰','🚀'].includes(sprite))$('cmSprite').value=sprite;
    function draw(){ctx.clearRect(0,0,640,360);const g=ctx.createLinearGradient(0,0,0,360);g.addColorStop(0,'#f5f1ff');g.addColorStop(1,'#e5f3f2');ctx.fillStyle=g;ctx.fillRect(0,0,640,360);ctx.strokeStyle='#ffffffaa';ctx.lineWidth=1;for(let x=20;x<640;x+=32){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,360);ctx.stroke();}for(let y=20;y<360;y+=32){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(640,y);ctx.stroke();}ctx.fillStyle='#d2c4e6';ctx.fillRect(0,330,640,30);ctx.beginPath();ctx.arc(state.x,state.y,31,0,Math.PI*2);ctx.fillStyle=state.ring;ctx.fill();ctx.fillStyle='#fff';ctx.font='42px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(sprite,state.x,state.y);if(state.speech){ctx.font='bold 15px system-ui';const w=Math.min(250,ctx.measureText(state.speech).width+26);ctx.fillStyle='#fff';ctx.strokeStyle='#d8d0e6';ctx.lineWidth=2;roundRect(ctx,state.x-w/2,state.y-78,w,36,12);ctx.fill();ctx.stroke();ctx.fillStyle='#4d4260';ctx.fillText(state.speech.slice(0,30),state.x,state.y-60);}}
    function roundRect(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r);}
    function renderBlocks(){const list=$('cmScriptList');list.innerHTML=blocks.map((b,i)=>{let control='';if(b.type==='move'||b.type==='turn'||b.type==='wait')control=`<input type="number" data-block-edit="${i}" value="${esc(b.value)}" aria-label="Block value">`;if(b.type==='say')control=`<input type="text" maxlength="35" data-block-edit="${i}" value="${esc(b.value)}" aria-label="Message to say">`;if(b.type==='color')control=`<input type="color" data-block-edit="${i}" value="${esc(b.value||'#8b72e8')}" aria-label="Outline colour">`;return `<div class="cs-stack-block block-${b.type}"><span>${palette.find(p=>p[0]===b.type)?.[1]||b.type}</span>${control}<button data-block-up="${i}" aria-label="Move block up">↑</button><button data-block-down="${i}" aria-label="Move block down">↓</button><button data-block-remove="${i}" aria-label="Remove block">×</button></div>`;}).join('')||'<div class="cs-empty-stack">Tap a block on the left to add it to your script.</div>';$('cmBlockCount').textContent=`${blocks.length} block${blocks.length===1?'':'s'}`;list.querySelectorAll('[data-block-edit]').forEach(inp=>inp.oninput=()=>{blocks[Number(inp.dataset.blockEdit)].value=inp.value;});list.querySelectorAll('[data-block-remove]').forEach(btn=>btn.onclick=()=>{blocks.splice(Number(btn.dataset.blockRemove),1);renderBlocks();});list.querySelectorAll('[data-block-up]').forEach(btn=>btn.onclick=()=>{const i=Number(btn.dataset.blockUp);if(i>0){[blocks[i-1],blocks[i]]=[blocks[i],blocks[i-1]];renderBlocks();}});list.querySelectorAll('[data-block-down]').forEach(btn=>btn.onclick=()=>{const i=Number(btn.dataset.blockDown);if(i<blocks.length-1){[blocks[i+1],blocks[i]]=[blocks[i],blocks[i+1]];renderBlocks();}});}
    document.querySelectorAll('[data-block-add]').forEach(btn=>{btn.onclick=()=>{blocks.push({type:btn.dataset.blockAdd,value:btn.dataset.blockValue});renderBlocks();};btn.addEventListener('dragstart',e=>{e.dataTransfer.setData('text/plain',JSON.stringify({type:btn.dataset.blockAdd,value:btn.dataset.blockValue}));e.dataTransfer.effectAllowed='copy';});});
    const scriptDrop=$('cmScriptList');scriptDrop.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';});scriptDrop.addEventListener('drop',e=>{e.preventDefault();try{const b=JSON.parse(e.dataTransfer.getData('text/plain'));if(palette.some(p=>p[0]===b.type)){blocks.push(b);renderBlocks();}}catch{}});
    $('cmSprite').onchange=e=>{sprite=e.target.value;draw();};
    $('cmClear').onclick=()=>{blocks=[];renderBlocks();};
    $('cmSave').onclick=()=>saveProject('maker',readTitle(),{blocks,sprite},project?.id);
    $('cmStop').onclick=()=>{stopMaker();$('cmStatus').textContent='Stopped.';};
    $('cmRun').onclick=async()=>{stopMaker();const token=runToken;state={x:320,y:240,angle:0,ring:'#8b72e8',speech:''};draw();$('cmStatus').textContent='Running your script…';for(let i=0;i<blocks.length;i++){if(token!==runToken)return;const b=blocks[i],n=Number(b.value)||0;switch(b.type){case'move':state.x=Math.max(30,Math.min(610,state.x+Math.cos(state.angle*Math.PI/180)*n));state.y=Math.max(30,Math.min(325,state.y+Math.sin(state.angle*Math.PI/180)*n));break;case'turn':state.angle=(state.angle+n)%360;break;case'say':state.speech=String(b.value||'Hello!');break;case'jump':state.y=Math.max(45,state.y-65);draw();await new Promise(r=>setTimeout(r,260));state.y=Math.min(325,state.y+65);break;case'color':state.ring=b.value||'#8b72e8';break;case'wait':await new Promise(r=>setTimeout(r,Math.max(0,Math.min(5000,n*1000))));break;}draw();await new Promise(r=>setTimeout(r,360));}if(token===runToken)$('cmStatus').textContent='Finished! Change a block and try again.';};
    renderBlocks();draw();
  }

  // COMIC STUDIO -----------------------------------------------------------
  function renderComic(project){
    const initial=project?.data?.panels||Array.from({length:4},()=>({emoji:'🌟',caption:'A new adventure begins…',speech:''}));
    mount.innerHTML=`<div class="cs-workspace">${titleInput(project?.title||'My comic')}<div class="cs-comic-tools"><p>Give each panel a picture idea, a caption and optional speech bubble.</p>${editorActions('<button class="button button-secondary" id="ccExport">Export comic PNG ↓</button>')}</div><div class="cs-comic-grid" id="ccPanels">${initial.map((p,i)=>`<article class="cs-comic-edit-card"><div class="cs-comic-card-head"><strong>Panel ${i+1}</strong><label>SCENE <input data-comic-emoji="${i}" maxlength="8" value="${esc(p.emoji||'🌟')}"></label></div><label>CAPTION<textarea data-comic-caption="${i}" rows="2" maxlength="160">${esc(p.caption||'')}</textarea></label><label>SPEECH BUBBLE<textarea data-comic-speech="${i}" rows="2" maxlength="100">${esc(p.speech||'')}</textarea></label><div class="cs-comic-mini-preview"><span data-comic-preview-emoji="${i}">${esc(p.emoji||'🌟')}</span><small data-comic-preview-caption="${i}">${esc(p.caption||'')}</small></div></article>`).join('')}</div><canvas id="ccExportCanvas" width="1200" height="900" class="cs-export-hidden"></canvas><p class="cs-help">The emoji acts as a simple scene illustration in this starter comic maker. You can export the finished four-panel page as a PNG.</p></div>`;
    function readPanels(){return initial.map((_,i)=>({emoji:mount.querySelector(`[data-comic-emoji="${i}"]`).value||'🌟',caption:mount.querySelector(`[data-comic-caption="${i}"]`).value,speech:mount.querySelector(`[data-comic-speech="${i}"]`).value}));}
    mount.querySelectorAll('[data-comic-emoji],[data-comic-caption]').forEach(el=>el.addEventListener('input',()=>{const i=Number(el.dataset.comicEmoji??el.dataset.comicCaption);mount.querySelector(`[data-comic-preview-emoji="${i}"]`).textContent=mount.querySelector(`[data-comic-emoji="${i}"]`).value||'🌟';mount.querySelector(`[data-comic-preview-caption="${i}"]`).textContent=mount.querySelector(`[data-comic-caption="${i}"]`).value;}));
    function renderExport(){const c=$('ccExportCanvas'),x=c.getContext('2d');x.fillStyle='#fbf8ff';x.fillRect(0,0,c.width,c.height);const panels=readPanels();panels.forEach((p,i)=>{const col=i%2,row=Math.floor(i/2),px=35+col*585,py=35+row*435;x.fillStyle=['#f3edff','#eaf8f5','#fff2e8','#eef3ff'][i];x.fillRect(px,py,550,400);x.strokeStyle='#534763';x.lineWidth=5;x.strokeRect(px,py,550,400);x.textAlign='center';x.textBaseline='middle';x.font='100px system-ui';x.fillStyle='#4c4260';x.fillText(p.emoji,px+275,py+145);if(p.speech){x.fillStyle='#fff';x.beginPath();x.roundRect(px+75,py+35,400,65,18);x.fill();x.strokeStyle='#665773';x.lineWidth=2;x.stroke();drawWrapped(x,p.speech,px+275,py+67,360,22,22,'#3e354b');}drawWrapped(x,p.caption,px+275,py+300,460,27,28,'#3f354d');});return c;}
    $('ccExport').onclick=()=>downloadDataUrl(canvasToData(renderExport()),`${readTitle().replace(/[^a-z0-9-_ ]/gi,'').trim()||'comic'}.png`);
    $('csSave').onclick=()=>saveProject('comic',readTitle(),{panels:readPanels()},project?.id);
  }
  function drawWrapped(ctx,text,x,y,maxWidth,lineHeight,fontSize,color){ctx.font=`600 ${fontSize}px "DM Sans",system-ui`;ctx.fillStyle=color;const words=String(text||'').split(/\s+/);let lines=[],line='';for(const w of words){const test=line?line+' '+w:w;if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=w;}else line=test;}if(line)lines.push(line);const total=lines.length*lineHeight;lines.slice(0,4).forEach((ln,i)=>ctx.fillText(ln,x,y-total/2+lineHeight*(i+.5)));}

  // STORY STUDIO -----------------------------------------------------------
  function renderStory(project){
    const data=project?.data||{};let chapters=Array.isArray(data.chapters)&&data.chapters.length?data.chapters:[{heading:'Chapter 1',text:''}];
    mount.innerHTML=`<div class="cs-workspace">${titleInput(project?.title||'My story')}<div class="cs-story-layout"><section class="cs-story-editor"><div class="cs-story-cover-fields"><label>COVER EMOJI<input id="stCover" maxlength="8" value="${esc(data.cover||'📚')}"></label><label>AUTHOR<input id="stAuthor" maxlength="35" value="${esc(data.author||'A Partwithme creator')}"></label></div><div id="stChapters">${chapters.map((c,i)=>`<article class="cs-chapter"><label>CHAPTER TITLE<input data-story-heading="${i}" maxlength="60" value="${esc(c.heading||`Chapter ${i+1}`)}"></label><label>YOUR WRITING<textarea data-story-text="${i}" rows="8" maxlength="5000" placeholder="Once upon a time…">${esc(c.text||'')}</textarea></label></article>`).join('')}</div><div class="cs-story-actions"><button class="button button-secondary" id="stAddChapter">＋ Add chapter</button><button class="button button-secondary" id="stExport">Export .txt ↓</button><button class="button button-primary" id="stSave">Save story ✓</button></div></section><aside class="cs-story-preview"><span class="kicker">BOOK PREVIEW</span><div class="cs-story-book"><div class="cs-story-cover"><span id="stCoverPreview">${esc(data.cover||'📚')}</span><strong id="stTitlePreview">${esc(project?.title||'My story')}</strong><small id="stAuthorPreview">${esc(data.author||'A Partwithme creator')}</small></div><div class="cs-story-page"><small id="stChapterPreview">${esc(chapters[0]?.heading||'Chapter 1')}</small><p id="stTextPreview">${esc(chapters[0]?.text||'Your story will appear here as you write.')}</p></div></div></aside></div></div>`;
    function collect(){const hs=[...mount.querySelectorAll('[data-story-heading]')],ts=[...mount.querySelectorAll('[data-story-text]')];return hs.map((h,i)=>({heading:h.value,text:ts[i].value}));}
    function preview(){const ch=collect();$('stCoverPreview').textContent=$('stCover').value||'📚';$('stTitlePreview').textContent=readTitle();$('stAuthorPreview').textContent=$('stAuthor').value||'A Partwithme creator';$('stChapterPreview').textContent=ch[0]?.heading||'Chapter 1';$('stTextPreview').textContent=ch[0]?.text||'Your story will appear here as you write.';}
    $('csProjectName').addEventListener('input',preview);$('stCover').addEventListener('input',preview);$('stAuthor').addEventListener('input',preview);mount.querySelectorAll('[data-story-heading],[data-story-text]').forEach(el=>el.addEventListener('input',preview));
    $('stAddChapter').onclick=()=>{const n=collect().length+1;chapters=collect();chapters.push({heading:`Chapter ${n}`,text:''});renderStory({...project,data:{...data,chapters}});};
    function save(){return saveProject('story',readTitle(),{cover:$('stCover').value,author:$('stAuthor').value,chapters:collect()},project?.id);}
    $('stSave').onclick=save;
    $('stExport').onclick=()=>{const text=`${readTitle()}\nBy ${$('stAuthor').value}\n\n`+collect().map(c=>`${c.heading}\n\n${c.text}`).join('\n\n---\n\n');downloadBlob(new Blob([text],{type:'text/plain;charset=utf-8'}),`${readTitle().replace(/[^a-z0-9-_ ]/gi,'').trim()||'story'}.txt`);};
  }

  document.addEventListener('click',e=>{
    const open=e.target.closest('[data-creative-open]');
    if(open){const tool=open.dataset.creativeOpen;if(tool==='prostudio')deviceNotice(tool);else openTool(tool);return;}
    const del=e.target.closest('[data-project-delete]');if(del){e.stopPropagation();removeProject(del.dataset.projectDelete);return;}
    const resume=e.target.closest('[data-project-open]');if(resume){const p=safeProjects().find(x=>x.id===resume.dataset.projectOpen);if(p){if(p.type==='prostudio')deviceNotice(p.type);else openTool(p.type,p);}return;}
  });
  $('creativeBackHome').addEventListener('click',returnHome);
  $('creativeNewProject').addEventListener('click',()=>openTool('drawing'));
  $('creativeExportBackup').addEventListener('click',exportBackup);
  $('creativeImportButton').addEventListener('click',()=>$('creativeImportInput').click());
  $('creativeImportInput').addEventListener('change',e=>{importBackup(e.target.files?.[0]);e.target.value='';});
  $('studioBackToVilla').addEventListener('click',()=>{}); // Existing Partwithme navigation owns this button.
  renderProjectDesk();
  window.CreativeStudio={open:openTool,refresh:renderProjectDesk};
})();
