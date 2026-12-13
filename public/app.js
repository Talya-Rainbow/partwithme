'use strict';
const socket = io();
const $ = id => document.getElementById(id);
const pages = ['home','mini','arcade','studio','lobby','game','friends','messages','avatar','gallery'];
const AVATARS = ['🦊','🐸','🐼','🐙','🐝','🦄','🐧','🐱','🐰','🐲','🦉','🐨','🐯','🐵','🐻‍❄️','🐹'];
const COLORS = ['#8b72e8','#ed8eae','#60b7b0','#e6a24d','#6597d8','#db7b69','#88a96d','#a77cc7'];
const MODES = {
  mystery: { name:'Murder Mystery', emoji:'🕵️', description:'Explore the manor, collect evidence, compare alibis and catch the culprit.', min:3 },
  chapters: { name:'The Missing Chapters', emoji:'📚', description:'Each player leaves one assigned chapter blank and writes the other two.', min:3 },
  copycat: { name:'Copycat Sketch', emoji:'🎨', description:'Draw another player’s avatar. Someone has the same target twice. Find the copycat.', min:3 },
  quiz: { name:'Quiz Party', emoji:'🧠', description:'Race your friends through quick multiple-choice trivia rounds. Faster correct answers earn more points.', min:2 },
  wouldyou: { name:'Would You Rather', emoji:'🤔', description:'Pick between two unusual choices, then see how the whole group voted.', min:2 },
  spaceship: { name:'Spaceship Escape', emoji:'🚀', description:'Explore a first-person spaceship together. Repair three systems and get the crew home.', min:2 }
};
let profile = loadProfile();
let me = null;
let room = null;
let selectedMode = 'mystery';
let secretData = null;
let activePage = 'home';
let activeChat = 'group';
let chatOpen = false;
let chatCache = { group: [], private: {} };
let countdown = null;
let lastRenderedPhase = '';
let lastMessageCount = 0;
let gallery = loadGallery();
let lobbyClock = null;
let readerBook = null;
let readerPage = 0;
let mysterySketchDraft = null;
let mysterySketchApi = null;
let villaGuideTipIndex = 0;
let gameTransitionPending = false;
const VILLA_GUIDE_TIPS = ['WASD or the arrow keys move your avatar. Hold Shift to run.','Walk up to an object until the E prompt appears, then press E.','The library has four short stories. You can read while a party countdown is running.','The Lucky Capsule Machine gives you a random quick mini-game.','Choose a party mode in the fairy menu, then share the room code with your friends.','Creative Studio has drawing, animation, block coding, comics, stories and ProStudio. In a drawing game, ProStudio artwork can be sent back into the round.'];

function loadProfile(){
  try { return { name:'Mystery Guest', avatar:'🦊', color:COLORS[0], ...JSON.parse(localStorage.getItem('pwm_profile') || '{}') }; }
  catch { return { name:'Mystery Guest', avatar:'🦊', color:COLORS[0] }; }
}
function saveProfile(){ localStorage.setItem('pwm_profile', JSON.stringify(profile)); updateProfileBits(); }
function loadGallery(){ try { return JSON.parse(localStorage.getItem('pwm_gallery') || '[]'); } catch { return []; } }
function saveGallery(){ localStorage.setItem('pwm_gallery', JSON.stringify(gallery.slice(0,20))); }
function esc(value){ return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function showToast(message){ const toast=$('toast'); toast.textContent=message; toast.classList.add('show'); clearTimeout(showToast.timer); showToast.timer=setTimeout(()=>toast.classList.remove('show'),2600); }
function showPage(page){
  if (!pages.includes(page)) return;
  const previousPage=activePage;
  activePage=page;
  if(page==='game'){ closeLibraryReader(); if(previousPage!=='game') playGameDoorTransition(); }
  if(page!=='game') window.dispatchEvent(new Event('pwm:spaceship-unmount'));
  pages.forEach(p=>$(`page-${p}`).classList.toggle('active',p===page));
  document.querySelectorAll('[data-page]').forEach(el=>el.classList.toggle('active',el.dataset.page===page));
  $('returnToParty').classList.toggle('hidden',!room || page==='lobby' || page==='game');
  const names={home:'The Villa',mini:'Star Catcher',arcade:'Lucky Capsules',studio:'Creative Studio',lobby:'Your room',game:'Game in progress',friends:'Friends',messages:'Messages',avatar:'My avatar',gallery:'Gallery'};
  $('topbarPage').textContent=names[page]||'Home';
  if(page==='avatar') renderAvatarEditor();
  if(page==='studio') $('studioBackToVilla').textContent=(room && room.phase==='playing' && ['copycat','mystery'].includes(room.mode))?`← Back to ${room.mode==='mystery'?'Murder Mystery':'Copycat Sketch'}`:'← Back to the Villa';
  if(page==='mini') document.body.classList.add('mini-game-open'); else document.body.classList.remove('mini-game-open');
  if(page==='gallery') renderGallery();
  if(page==='arcade') window.dispatchEvent(new Event('pwm:capsule-screen-open')); 
  if(page==='messages') renderMessagesPage();
  if(page==='lobby' || page==='game') renderChatDock();
  if(page!=='lobby' && page!=='game') hideChatDock();
}
function emitAck(event,data){ return new Promise(resolve=>socket.emit(event,data,resolve)); }
function updateProfileBits(){
  $('miniAvatar').textContent=profile.avatar; $('topAvatar').textContent=profile.avatar; const villaAvatar=$('villaAvatar'); if(villaAvatar) villaAvatar.textContent=profile.avatar;
  $('miniName').textContent=profile.name; $('avatarPreview').textContent=profile.avatar;
  $('avatarPreview').style.setProperty('--player-color', profile.color);
  $('avatarPreviewName').textContent=profile.name;
}
function saveSeat(code,token){ sessionStorage.setItem('pwm_seat', JSON.stringify({code,token})); }
function clearSeat(){ sessionStorage.removeItem('pwm_seat'); }
function profilePayload(){ return {name:profile.name,avatar:profile.avatar,color:profile.color}; }
function selectedModeSetup(mode){
  selectedMode=mode;
  document.querySelectorAll('.mode-card').forEach(card=>card.classList.toggle('selected',card.dataset.mode===mode));
  const chosen=MODES[mode]||MODES.mystery;
  const label=$('menuSelectedMode'); if(label) label.textContent=chosen.name;
  const panel=$('wonderMenu'); if(panel) panel.classList.add('mode-picked');
}

// Navigation and home screen
for(const item of document.querySelectorAll('[data-page]')) item.addEventListener('click',()=>showPage(item.dataset.page));
document.querySelectorAll('.mode-card').forEach(card=>card.addEventListener('click',()=>selectedModeSetup(card.dataset.mode)));
$('heroCreate').addEventListener('click',()=>{ closeWonderMenu(); createRoom(); });
$('openWonderMenu').addEventListener('click',openWonderMenu);
$('launchStarCatcher').addEventListener('click',()=>{closeWonderMenu();window.Partwithme?.openMiniGame();});
$('launchCapsules').addEventListener('click',()=>{closeWonderMenu();window.Partwithme?.openArcade?.();});
$('launchCreativeStudio').addEventListener('click',()=>{closeWonderMenu();showPage('studio');});
$('menuCreativeStudio').addEventListener('click',()=>{closeWonderMenu();showPage('studio');});
$('menuOpenLibrary').addEventListener('click',()=>{closeWonderMenu();openLibraryReader();});
$('menuOpenCapsules').addEventListener('click',()=>{closeWonderMenu();window.Partwithme?.openArcade?.();});
$('studioBackToVilla').addEventListener('click',()=>showPage(room && room.phase==='playing' && ['copycat','mystery'].includes(room.mode) ? 'game' : 'home'));
$('arcadeBackToVilla').addEventListener('click',()=>showPage('home'));
$('readWhileWaiting').addEventListener('click',openLibraryReader);
$('closeLibraryReader').addEventListener('click',closeLibraryReader);
$('bookPrevious').addEventListener('click',()=>turnBookPage(-1));
$('bookNext').addEventListener('click',()=>turnBookPage(1));
$('bookBackToShelf').addEventListener('click',showBookShelf);
$('closeWonderMenu').addEventListener('click',closeWonderMenu);
$('menuCloseX').addEventListener('click',closeWonderMenu);
$('menuCreateParty').addEventListener('click',()=>{closeWonderMenu();createRoom();});
function openWonderMenu(){ const el=$('wonderMenu'); el.classList.add('open'); el.setAttribute('aria-hidden','false'); document.body.classList.add('menu-open'); }
function closeWonderMenu(){ const el=$('wonderMenu'); if(!el)return; el.classList.remove('open'); el.setAttribute('aria-hidden','true'); document.body.classList.remove('menu-open'); }
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeWonderMenu();closeLibraryReader();}});
$('heroJoin').addEventListener('click',()=>{ $('joinCode').focus(); $('joinCode').scrollIntoView({behavior:'smooth',block:'center'}); });
$('joinRoomButton').addEventListener('click',joinRoom);
$('joinCode').addEventListener('keydown',e=>{if(e.key==='Enter')joinRoom();});
$('friendCreateRoom').addEventListener('click',()=>{selectedModeSetup('mystery');createRoom();});
$('leaveLobby').addEventListener('click',leaveCurrentRoom);
$('leaveGame').addEventListener('click',leaveCurrentRoom);
$('returnToParty').addEventListener('click',()=>{if(room){const target=room.phase==='lobby'?'lobby':'game';showPage(target);if(target==='game'&&room.mode==='spaceship'&&room.phase==='playing')renderGame();}});
$('readyButton').addEventListener('click',()=>socket.emit('player:ready'));
$('startButton').addEventListener('click',()=>socket.emit('game:start'));
$('lobbyModeSelect').addEventListener('change',async e=>{const res=await emitAck('room:set-mode',e.target.value);if(!res?.ok){showToast(res?.error||'Could not change the game mode.');renderLobby();}else showToast('Game mode changed. Everyone needs to ready up again.');});
if(!lobbyClock) lobbyClock=setInterval(updateLobbyCountdownDisplay,250);
$('copyRoomCode').addEventListener('click',copyRoomCode);
$('saveProfile').addEventListener('click',saveAvatar);
$('clearGallery').addEventListener('click',()=>{ if(confirm('Clear all saved gallery items on this device?')){gallery=[];saveGallery();renderGallery();} });

async function createRoom(){
  $('homeError').textContent='';
  const res=await emitAck('room:create',{...profilePayload(),mode:selectedMode});
  if(!res?.ok){$('homeError').textContent=res?.error||'Could not create the room. Please try again.';return;}
  closeWonderMenu(); me=res; saveSeat(res.code,res.token); room=null; secretData=null; chatCache={group:[],private:{}}; activeChat='group'; chatOpen=false;
  showPage('lobby'); showToast('Your party is ready. Share the room code!');
}
async function joinRoom(){
  $('homeError').textContent='';
  const code=$('joinCode').value.trim().toUpperCase();
  if(code.length!==5){$('homeError').textContent='Enter the five-character room code.';return;}
  const res=await emitAck('room:join',{...profilePayload(),code});
  if(!res?.ok){$('homeError').textContent=res?.error||'Could not join that room.';return;}
  me=res; saveSeat(res.code,res.token); secretData=null; chatCache={group:[],private:{}}; activeChat='group'; chatOpen=false; showPage('lobby');
}
async function copyRoomCode(){
  if(!room?.code)return;
  try{await navigator.clipboard.writeText(room.code);showToast('Room code copied!');}
  catch{showToast(`Room code: ${room.code}`);}
}
function leaveCurrentRoom(){
  socket.emit('room:leave'); gameTransitionPending=false; clearSeat(); me=null; room=null; secretData=null; clearInterval(countdown); hideChatDock(); showPage('home'); showToast('You left the room.');
}

socket.on('connect',async()=>{
  socket.emit('villa:join', profilePayload(), result=>{ $('villaConnectionLabel').textContent=result?.ok?'Connected to the shared Villa':'Villa connection unavailable'; });
  const raw=sessionStorage.getItem('pwm_seat'); if(!raw)return;
  try{
    const seat=JSON.parse(raw); const res=await emitAck('room:reconnect',seat);
    if(res?.ok){me={...res,token:seat.token};showToast('You rejoined your party!');}
    else{clearSeat();me=null;showToast('Your old room is no longer available.');}
  }catch{clearSeat();}
});
socket.on('disconnect',()=>{ $('serverStatusText').textContent='RECONNECTING'; showToast('Connection paused. Reconnecting…'); });
socket.on('villa:players',players=>{
  window.dispatchEvent(new CustomEvent('pwm:villa-players',{detail:players}));
  const count=players?.length||1;
  $('villaOnlineCount').textContent=`${count} ${count===1?'VISITOR':'VISITORS'} IN THE VILLA`;
});
socket.on('villa:player-joined',player=>window.dispatchEvent(new CustomEvent('pwm:villa-player-joined',{detail:player})));
socket.on('villa:player-moved',player=>window.dispatchEvent(new CustomEvent('pwm:villa-player-moved',{detail:player})));
socket.on('villa:player-left',player=>window.dispatchEvent(new CustomEvent('pwm:villa-player-left',{detail:player})));
socket.on('villa:player-emote',data=>window.dispatchEvent(new CustomEvent('pwm:villa-player-emote',{detail:data})));

socket.on('room:update',next=>{
  const pendingMysteryDraft = activePage==='studio' && room?.mode==='mystery' && room?.phase==='playing' ? $('mysterySketchCanvas')?.toDataURL('image/png') : null;
  const oldPhase=room?.phase; const oldMode=room?.mode; const oldMysteryStage=room?.mysteryStage; room=next;
  if(pendingMysteryDraft) mysterySketchDraft=pendingMysteryDraft;
  if(room.phase==='lobby'){
    if(!['lobby','studio','arcade','home','mini'].includes(activePage))showPage('lobby');
    if(activePage==='lobby')renderLobby();
  } else {
    const editingGameInStudio=activePage==='studio' && ['copycat','mystery'].includes(room.mode) && room.phase==='playing' && oldPhase==='playing' && oldMode===room.mode;
    if(activePage!=='game' && !editingGameInStudio && !gameTransitionPending){
      if(activePage==='home' && window.Partwithme?.beginVillaDoorSequence){
        gameTransitionPending=true;
        window.Partwithme.beginVillaDoorSequence(()=>{gameTransitionPending=false;showPage('game');});
      } else showPage('game');
    }
    if(oldPhase===room.phase && oldMode===room.mode && room.mode==='copycat' && room.phase==='playing'){
      updateDrawingProgress();
    } else if(oldPhase===room.phase && oldMode===room.mode && room.mode==='chapters' && room.phase==='playing'){
      updateChapterProgress();
    } else if(oldPhase===room.phase && oldMode===room.mode && room.mode==='mystery' && room.phase==='playing' && oldMysteryStage===room.mysteryStage){
      const draft=$('mysterySketchCanvas'); if(draft) mysterySketchDraft=draft.toDataURL('image/png');
      if(activePage==='game')renderMystery();
    } else if(oldPhase===room.phase && oldMode===room.mode && room.mode==='spaceship' && room.phase==='playing'){
      updateSpaceshipProgress();
    } else renderGame();
  }
  if(room.groupMessages)chatCache.group=room.groupMessages.slice();
  $('returnToParty').classList.toggle('hidden',activePage==='lobby'||activePage==='game');
  if(activePage==='lobby'||activePage==='game')renderChatDock();
});
socket.on('game:private',data=>{secretData=data; if(room && room.phase==='playing'){showPage('game');renderGame();}});
socket.on('game:error',message=>showToast(message));
socket.on('chat:history',data=>{
  chatCache.group=data.group||[]; chatCache.private={};
  for(const msg of data.privateMessages||[]){
    const other=msg.fromId===me?.playerId?msg.threadId:msg.fromId;
    (chatCache.private[other] ||= []).push(msg);
  }
  renderChatDock();
});
socket.on('chat:message',message=>{
  if(message.direct){(chatCache.private[message.threadId] ||= []).push(message);}
  else chatCache.group.push(message);
  const before=lastMessageCount;lastMessageCount++;
  renderChatDock();
  if(!chatOpen && message.fromId!==me?.playerId)showToast(`New message from ${message.fromName}`);
});
socket.on('chat:muted',()=>showToast('The room host muted chat for this session.'));
socket.on('moderation:report',report=>showToast(`A chat report was sent to you: ${report.reason}`));

// Lobby
function renderLobby(){
  if(!room)return;
  $('roomCodeDisplay').textContent=room.code;
  $('playerCount').textContent=room.players.length;
  const mode=MODES[room.mode]||MODES.mystery;
  $('lobbyModeName').textContent=mode.name; $('lobbyModeArt').textContent=mode.emoji;
  $('lobbyModeDescription').textContent=mode.description;
  const modeSelect=$('lobbyModeSelect'); if(modeSelect){modeSelect.value=room.mode;modeSelect.disabled=room.hostId!==me?.playerId || room.phase!=='lobby';$('lobbyModeControl').classList.toggle('host-mode-control',room.hostId===me?.playerId);$('lobbyModeHelp').textContent=room.hostId===me?.playerId?'You are the host. Choose the game for this room.':'The host chooses the game mode.';}
  $('lobbyPlayers').innerHTML=room.players.map(p=>`<div class="player-row"><div class="player-avatar" style="--player-color:${esc(p.color)}">${esc(p.avatar)}</div><div class="player-ident"><strong>${esc(p.name)} ${p.id===room.hostId?'<span class="host-label">HOST</span>':''}</strong><small>${p.connected?(p.ready?'READY':'IN THE ROOM'):'RECONNECTING…'}</small></div><span class="player-status ${p.ready?'ready':''}">${p.connected?(p.ready?'✓ READY':'● HERE'):'○ AWAY'}</span></div>`).join('');
  const self=room.players.find(p=>p.id===me?.playerId);
  $('readyButton').textContent=self?.ready?'Cancel ready':'I’m ready ✓';
  $('startButton').classList.toggle('hidden',room.hostId!==me?.playerId);
  $('startButton').textContent=room.countdownEndsAt?'Cancel countdown':'Start now ↗';
  $('lobbyHint').textContent=`${room.players.filter(p=>p.ready&&p.connected).length} of ${room.players.filter(p=>p.connected).length} players ready · Minimum ${mode.min} players`;
  updateLobbyCountdownDisplay();
  renderChatDock();
}


function updateLobbyCountdownDisplay(){
  const el=$('lobbyCountdown'); if(!el)return;
  if(!room?.countdownEndsAt || room.phase!=='lobby'){el.textContent='';el.classList.remove('active');return;}
  const left=Math.max(0,Math.ceil((room.countdownEndsAt-Date.now())/1000));
  el.textContent=`✨ Game begins in ${left}… You can keep reading while you wait!`;
  el.classList.add('active');
}
function playGameDoorTransition(){
  window.dispatchEvent(new Event('pwm:villa:door-transition'));
  const el=$('gameDoorTransition'); if(!el)return;
  el.classList.remove('open'); void el.offsetWidth; el.classList.add('open');
  clearTimeout(playGameDoorTransition.timer);
  playGameDoorTransition.timer=setTimeout(()=>el.classList.remove('open'),1500);
}
const LIBRARY_BOOKS=[
 {title:'The Moonlight Post Office',emoji:'🌙',author:'A story from the Villa shelves',pages:[
  ['The Last Letter','At the end of a sleepy little street stood a post office that only opened after sunset. Its roof was blue, its windows were round, and a tiny golden bell rang whenever the moon came out. Nobody knew who ran it. Every evening, a new letter appeared on the counter, addressed to someone who had forgotten how to hope.'],
  ['A Letter With No Address','One evening, a girl named Mira found a silver envelope with no address at all. Inside was a note: “For the person who is awake and wondering whether tomorrow will be different.” Mira looked around. The room was empty, except for a sleepy moth perched on the stamp drawer.'],
  ['The Moonkeeper','A gentle old person stepped from behind the sorting shelves. “The moon keeps many things,” they said, “but it cannot deliver a letter unless someone chooses to carry it.” Mira held the envelope carefully. The paper felt warm, like a mug of cocoa.'],
  ['The Journey','Mira walked through the quiet town. She passed dark shop windows, a fountain full of stars, and a bakery where the dough was rising for morning. At the hilltop, she found a small house with one light still on. She knocked softly.'],
  ['Delivered','A young astronomer opened the door. They had been awake, wondering whether their unfinished map of the stars mattered. Mira handed over the letter. The astronomer read it, then smiled. Together they added one final constellation to the map: a tiny post office beneath a bright moon.'],
  ['The Reply','The next night, a reply waited on the counter. It was addressed to Mira. “Thank you for delivering a little courage,” it said. From then on, Mira helped at the moonlight post office. Some letters travelled far. Others only crossed the street. All of them mattered.']
 ]},
 {title:'The Clockmaker’s Garden',emoji:'🕰️',author:'A story about taking your time',pages:[
  ['A Garden of Gears','Behind the oldest clock shop was a garden where metal flowers opened at dawn. Tiny gears turned inside their petals, and silver bees hummed instead of buzzing. The clockmaker, Oren, tended every flower with a little brush and never hurried.'],
  ['The Fastest Clock','A visitor arrived carrying a clock that ticked so quickly its hands looked like a spinning wheel. “Can you make every minute last longer?” the visitor asked. Oren listened, then placed the clock on a mossy stone in the garden.'],
  ['The Quiet Minute','“Watch,” said Oren. A metal flower slowly opened. A bee landed on it. A drop of rain slid down a leaf. The clock still ticked quickly, but the garden did not rush. There was room for every small thing.'],
  ['A Different Repair','Oren did not change the clock’s gears. Instead, he gave the visitor a little notebook. “Write down one thing you noticed each day,” he said. “A minute can feel much bigger when you are truly there for it.”'],
  ['A New Habit','The visitor returned a week later. The clock still ticked at its usual speed, but the notebook was full: a warm window, a funny cloud, a friend’s laugh, the smell of fresh bread. The visitor looked less worried.'],
  ['The Garden Keeps Growing','Oren planted a new metal flower for every notebook entry. Soon the garden was full of bright, careful details. The visitor came back often, not to fix time, but to notice it.']
 ]},
 {title:'The Fox Who Collected Rain',emoji:'🦊',author:'A tiny adventure',pages:[
  ['A Very Rainy Day','Pip the fox loved rainy days. While the other animals hurried under trees, Pip placed little glass jars along the path and collected raindrops. Each jar sounded different when tapped: plink, plonk, tinkle, or pop.'],
  ['The Missing Sound','One morning, the rain stopped making music. The jars were silent, even when the clouds were dark. Pip carried them to the hill and asked the wind what had happened. The wind only rustled the grass.'],
  ['The Cloud Above the Pines','At the top of the hill, Pip found a small cloud caught in the branches of a pine tree. It was trying to rain, but its raindrops had become tangled in the needles. Pip carefully helped it float free.'],
  ['A Thank-You Shower','The cloud drifted over the forest and gave every tree a gentle shower. Pip opened all the jars. Each caught a different note, and soon the hill sounded like a little orchestra.'],
  ['The Forest Concert','That evening, the animals gathered. Pip arranged the jars by sound, and everyone played a part: tap the tiny jar, shake the tall one, and let the widest jar ring last. The forest listened.'],
  ['A Shelf of Weather','Pip kept the jars on a shelf, labelled with the day and the kind of rain. Some were stormy, some soft, and one sounded like a giggle. Whenever the forest needed a happy tune, Pip opened the window.']
 ]},
 {title:'The Library at the End of the Map',emoji:'🗺️',author:'A mystery with a gentle ending',pages:[
  ['The Blank Corner','A map in the village library had one blank corner. No road, river, or mountain was drawn there. The librarian said it was not missing. “It is waiting,” she explained, “for someone curious enough to visit.”'],
  ['The Paper Boat','Ari folded the map into a paper boat and set it in the stream. The boat travelled past the bridge, around the willow tree, and into a tunnel beneath the hill. Ari followed a footpath beside the water.'],
  ['The Hidden Door','At the tunnel’s end stood a wooden door with a brass handle shaped like a question mark. It opened into a library filled with books that had no titles. Each book glowed softly when someone held it.'],
  ['Books That Listen','Ari opened one book and found a story about a person who loved building things. Another held a tale about a gardener who talked to birds. The books did not predict the future. They helped readers imagine what they might make.'],
  ['The Librarian’s Secret','The village librarian was waiting inside. “Every blank place on a map can become a new adventure,” she said. “But the adventure belongs to the person who draws the next line.” She gave Ari a pencil made of starlight.'],
  ['A New Corner','Ari returned home and drew the hidden library on the map. Then, beside it, Ari drew a garden, a theatre, and a small house for lost stories. The blank corner was no longer empty. It was full of possibilities.']
 ]}
];
function openLibraryReader(){
 const el=$('libraryReader'); if(!el)return; el.classList.add('open');el.setAttribute('aria-hidden','false');showBookShelf();
}
function closeLibraryReader(){const el=$('libraryReader');if(!el)return;el.classList.remove('open');el.setAttribute('aria-hidden','true');}
function showBookShelf(){readerBook=null;$('libraryBookShelf').classList.remove('hidden');$('libraryOpenBook').classList.add('hidden');$('libraryReaderTitle').textContent='Choose a book';$('libraryBookShelf').innerHTML=LIBRARY_BOOKS.map((book,i)=>`<button class="library-book-card" data-book-index="${i}"><span>${book.emoji}</span><strong>${esc(book.title)}</strong><small>${esc(book.author)}</small><em>Open book →</em></button>`).join('');$('libraryBookShelf').querySelectorAll('[data-book-index]').forEach(btn=>btn.addEventListener('click',()=>openBook(Number(btn.dataset.bookIndex))));}
function openBook(index){readerBook=LIBRARY_BOOKS[index];readerPage=0;if(!readerBook)return;$('libraryBookShelf').classList.add('hidden');$('libraryOpenBook').classList.remove('hidden');$('libraryReaderTitle').textContent=readerBook.title;renderBookPage();}
function renderBookPage(){if(!readerBook)return;const page=readerBook.pages[readerPage];$('bookPageNumber').textContent=`PAGE ${readerPage+1} / ${readerBook.pages.length}`;$('bookPageHeading').textContent=page[0];$('bookPageText').textContent=page[1];$('bookPrevious').disabled=readerPage===0;$('bookNext').textContent=readerPage===readerBook.pages.length-1?'Back to bookshelf':'Next page →';}
function turnBookPage(dir){if(!readerBook)return;if(dir>0 && readerPage===readerBook.pages.length-1){showBookShelf();return;}readerPage=Math.max(0,Math.min(readerBook.pages.length-1,readerPage+dir));renderBookPage();}

// Game rendering
function renderGame(){
  if(!room)return;
  clearInterval(countdown);
  const mode=MODES[room.mode]||MODES.mystery;
  $('gameKicker').textContent=`${mode.emoji} ${mode.name.toUpperCase()}`;
  $('gameTitle').textContent=mode.name;
  $('gameSubtitle').textContent=room.mode==='mystery' && room.phase==='playing' ? (room.mysteryStage==='investigation'?'Search the manor and collect evidence. Everyone gets two searches.':room.mysteryStage==='discussion'?'Compare keepsakes and alibis. Build your case before voting.':'The case is being prepared.') : room.mode==='quiz' && room.phase==='playing' ? 'Eight quick questions. Think fast and collect points for correct answers.' : room.phase==='results'?'The reveal is here.':room.phase==='voting'?'Time to make your final choice.':'Follow your private instructions and have fun.';
  $('gamePhaseLabel').textContent=room.phase==='playing'?(room.mode==='mystery'?String(room.mysteryStage||'investigation').toUpperCase():room.mode==='chapters'?'WRITING':room.mode==='quiz'?'QUIZ ROUND':'DRAWING'):room.phase==='voting'?'VOTING':'REVEAL';
  if(room.deadline)startTimer(room.deadline);else $('gameTimer').textContent='—';
  if(room.mode==='mystery')renderMystery();
  else if(room.mode==='chapters')renderChapters();
  else if(room.mode==='quiz')renderQuiz();
  else if(room.mode==='wouldyou')renderWouldYou();
  else if(room.mode==='spaceship')renderSpaceship();
  else renderCopycat();
  bindReplay();
  lastRenderedPhase=room.phase;
  renderChatDock();
}
function startTimer(deadline){
  clearInterval(countdown);
  const tick=()=>{
    const seconds=Math.max(0,Math.ceil((deadline-Date.now())/1000));
    $('gameTimer').textContent=`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
  };
  tick();countdown=setInterval(tick,250);
}
function gameIntro(icon,title,desc){return `<div class="game-intro"><div class="game-intro-icon">${icon}</div><div><span class="kicker">YOUR MISSION</span><h2>${title}</h2><p>${desc}</p></div></div>`;}
function roleClass(role){return String(role||'').toLowerCase().replace(/[^a-z]+/g,'-');}
function renderMystery(){
  const content=$('gameContent');
  if(room.phase==='playing'){
    const s=secretData||{};
    const stage=room.mysteryStage||'investigation';
    const places=room.mysteryPlaces||[];
    const evidence=room.mysteryEvidence||[];
    const mySearches=Number(room.mysterySearches?.[me?.playerId]||0);
    const outOfSearches=mySearches>=2;
    const alreadyReady=Boolean(room.players.find(p=>p.id===me?.playerId)?.discussionReady);
    const evidenceMarkup=evidence.length?evidence.map(item=>`<article class="mystery-evidence-card"><span>${esc(item.category||'CLUE')}</span><strong>${esc(item.title)}</strong><p>${esc(item.text)}</p><small>Found in ${esc((places.find(p=>p.id===item.placeId)||{}).name||item.placeId)} · by ${esc(item.foundBy)}</small></article>`).join(''):'<div class="mystery-empty-evidence"><span>🗂️</span><strong>Your evidence board is empty.</strong><small>Search the rooms to uncover the first clue.</small></div>';
    const placesMarkup=places.map(place=>`<article class="mystery-location-card ${place.found?'searched':''}"><div class="mystery-location-icon">${esc(place.emoji)}</div><div class="mystery-location-copy"><strong>${esc(place.name)}</strong><small>${place.found?'Evidence collected':esc(place.action)}</small></div><button class="button ${place.found?'button-secondary':'button-primary'}" data-investigate="${esc(place.id)}" ${place.found||outOfSearches||stage!=='investigation'?'disabled':''}>${place.found?'Searched ✓':'Search'}</button></article>`).join('');
    const sketches=(room.mysterySketches||[]).map(item=>`<article class="mystery-sketch-card"><img src="${item.drawing}" alt="${esc(item.name)}’s theory sketch"><div><span>${esc(item.avatar)}</span><strong>${esc(item.name)}</strong></div></article>`).join('');
    const identityCard=`<div class="mystery-secret-strip"><div><span class="kicker">YOUR SECRET ROLE</span><strong class="role-badge ${roleClass(s.role)}">${esc(s.role||'Investigator')}</strong></div><div><span class="kicker">YOUR KEEPSAKE</span><strong>🎟️ ${esc(s.keepsake||'Loading…')}</strong></div><div><span class="kicker">YOUR ALIBI</span><strong>📍 ${esc(s.alibi||'Loading…')}</strong></div></div><p class="mystery-role-tip">${esc(s.instruction||'Compare information with your group.')}</p>${s.specialInfo?`<div class="clue-strip">🔎 ${esc(s.specialInfo)}</div>`:''}`;
    const sketchCard=`<details class="mystery-optional-drawing"><summary>🎨 Optional drawing tool · Open only if you want to sketch a theory</summary><section class="panel mystery-sketch-panel"><div class="panel-heading-inline"><div><span class="kicker">OPTIONAL CREATIVE CLUE</span><h3>Sketch your theory</h3><p>Draw a suspect, a clue, or your theory. This is extra — you can solve the case without drawing.</p></div><button class="button button-secondary" id="openProStudioForMystery">Open ProStudio ↗</button></div><div class="mystery-sketch-tools"><button class="mystery-ink active" data-mystery-ink="#28233d" style="--ink:#28233d"></button><button class="mystery-ink" data-mystery-ink="#e66f8b" style="--ink:#e66f8b"></button><button class="mystery-ink" data-mystery-ink="#4b9d91" style="--ink:#4b9d91"></button><button class="mystery-ink" data-mystery-ink="#688bd4" style="--ink:#688bd4"></button><button class="mystery-ink" data-mystery-ink="#e3a247" style="--ink:#e3a247"></button><button class="mystery-ink" data-mystery-ink="#8c6acb" style="--ink:#8c6acb"></button><button class="tool-button" id="mysteryErase">Eraser</button><button class="tool-button" id="mysteryUndo">↶ Undo</button><button class="tool-button" id="mysteryClear">Clear</button><label>SIZE <input type="range" id="mysteryBrushSize" min="2" max="20" value="5"></label></div><canvas id="mysterySketchCanvas" width="640" height="300" aria-label="Optional sketch board"></canvas><div class="mystery-sketch-footer"><small id="mysterySketchStatus">Your sketch is optional. The group can see it after you share it.</small><button class="button button-primary" id="submitMysterySketch">Share sketch with the crew</button></div>${sketches?`<div class="mystery-sketch-gallery">${sketches}</div>`:''}</section></details>`;
    if(stage==='investigation'){
      content.innerHTML=`${gameIntro('🔍',room.mysteryTitle||'The Mystery Case',room.mysteryStory||'Search the manor to uncover what happened.')}<div class="mystery-progress-row"><div><b>${evidence.length} / ${places.length} clues found</b><small>Search turns used: ${mySearches} / 2</small></div><span class="mystery-progress-track"><i style="width:${Math.round(evidence.length/Math.max(1,places.length)*100)}%"></i></span></div><div class="mystery-secret-panel">${identityCard}</div><div class="mystery-columns"><section class="panel mystery-search-panel"><div class="panel-section-heading"><div><span class="kicker">EXPLORE THE MANOR</span><h3>Choose a place to investigate</h3></div><span class="search-count">${mySearches}/2 SEARCHES</span></div><div class="mystery-location-list">${placesMarkup}</div><p class="mystery-small-note">Each player gets two searches. Split up and bring your discoveries back to the group.</p></section><section class="panel mystery-evidence-panel"><div class="panel-section-heading"><div><span class="kicker">SHARED CASE FILE</span><h3>Evidence board</h3></div><span class="evidence-count">${evidence.length} CLUES</span></div><div class="mystery-evidence-list">${evidenceMarkup}</div></section></div>${sketchCard}`;
      content.querySelectorAll('[data-investigate]').forEach(btn=>btn.addEventListener('click',async()=>{btn.disabled=true;btn.textContent='Searching…';const res=await emitAck('mystery:investigate',btn.dataset.investigate);if(!res?.ok){showToast(res?.error||'Could not search this place.');btn.disabled=false;btn.textContent='Search';}}));
    } else {
      const myStatement=(room.mysteryStatements||[]).find(item=>item.playerId===me?.playerId);
      const statementCards=(room.mysteryStatements||[]).map(item=>{
        const deduction=room.mysteryDeduction||{};
        const keepsakeMatch=deduction.keepsake && item.keepsake===deduction.keepsake;
        const alibiMatch=deduction.lockedAlibi && item.alibi===deduction.lockedAlibi;
        const both=keepsakeMatch&&alibiMatch;
        return `<article class="mystery-statement-card ${both?'mystery-suspect-match':''}"><div><span class="suspect-avatar">${esc(item.avatar)}</span><strong>${esc(item.name)}</strong>${both?'<em class="statement-flag statement-double-flag">BOTH CLUES MATCH</em>':''}</div><p>Official keepsake: <b>${esc(item.keepsake)}</b> ${keepsakeMatch?'<em class="statement-flag">matches the scene clue</em>':''}</p><p>Official alibi: <b>${esc(item.alibi)}</b> ${alibiMatch?'<em class="statement-flag">location was locked</em>':''}</p></article>`;
      }).join('');
      const statementForm=myStatement?'<div class="mystery-statement-confirmed">✓ Your official keepsake and alibi are on the board.</div>':`<div class="mystery-statement-form"><p>Your official statement uses the keepsake and alibi on your private card. You cannot change the evidence record.</p><button class="button button-primary" id="publishMysteryStatement">Publish my official statement →</button></div>`;
      content.innerHTML=`${gameIntro('💬','Put the clues together','Everyone makes a public statement. Compare the keepsake left at the scene and the location that was locked. You have 90 seconds to discuss.')}<div class="mystery-secret-panel">${identityCard}</div><div class="mystery-discussion-grid"><section class="panel mystery-evidence-panel"><div class="panel-section-heading"><div><span class="kicker">SHARED CASE FILE</span><h3>Evidence board</h3></div><span class="evidence-count">${evidence.length} CLUES</span></div><div class="mystery-evidence-list">${evidenceMarkup}</div><div class="mystery-key-clue-note"><b>How to solve it:</b> 1. Match the keepsake from the scene. 2. Match the location that was locked at ${esc(s.time||'the time')}. 3. The player whose official statement matches BOTH clues is the culprit.</div></section><section class="panel mystery-discussion-panel"><span class="kicker">YOUR PUBLIC STATEMENT</span><h3>Tell the group your story</h3><p class="mystery-small-note">The official board records everyone's assigned details. Players can still bluff in group chat, but cannot change the case evidence.</p>${statementForm}<div class="mystery-statement-board"><div class="panel-section-heading"><div><span class="kicker">THE WHOLE CREW</span><h3>Statements</h3></div><span class="evidence-count">${(room.mysteryStatements||[]).length}/${room.players.length}</span></div>${statementCards||'<p class="hint-text">Waiting for the first statement…</p>'}</div><div class="mystery-ready-area"><p class="mystery-small-note">When you have compared the statements, mark yourself ready to vote.</p><button class="button button-primary mystery-ready-button" id="readyToVote" ${alreadyReady||!myStatement?'disabled':''}>${alreadyReady?'Ready — waiting…':myStatement?'I’m ready to accuse →':'Share your statement first'}</button><small class="mystery-ready-count">${room.phaseInfo?.discussionReady||0} / ${room.players.length} ready</small></div></section></div>${sketchCard}`;
      const publishStatement=$('publishMysteryStatement');if(publishStatement)publishStatement.addEventListener('click',async()=>{publishStatement.disabled=true;const res=await emitAck('mystery:statement',{});if(!res?.ok){showToast(res?.error||'Could not publish your statement.');publishStatement.disabled=false;}else showToast('Your official statement is on the board.');});
      if(!alreadyReady)$('readyToVote').addEventListener('click',()=>{socket.emit('mystery:ready');$('readyToVote').disabled=true;$('readyToVote').textContent='Ready! Waiting for everyone…';});
    }
    setupMysterySketchCanvas();
    const openStudio=$('openProStudioForMystery');
    if(openStudio)openStudio.addEventListener('click',()=>{showPage('studio');showToast('Draw in ProStudio, then choose “Send to Partwithme” in its top bar.');});
  } else if(room.phase==='voting'){
    const alreadyVoted=room.players.find(p=>p.id===me?.playerId)?.submitted;
    const evidence=room.mysteryEvidence||[];
    content.innerHTML=`${gameIntro('🗳️','Make your accusation','Choose the person whose keepsake or alibi does not fit the evidence. Your vote is final.')}<div class="panel mystery-vote-evidence"><span class="kicker">FINAL CHECK · ${evidence.length} CLUES COLLECTED</span>${evidence.map(item=>`<div><b>${esc(item.title)}</b><p>${esc(item.text)}</p></div>`).join('')}</div><div class="panel voting-panel"><span class="kicker">WHO TOOK THE ${esc((room.mysteryTitle||'MISSING OBJECT').toUpperCase())}?</span><div class="suspect-grid">${room.players.filter(p=>p.id!==me?.playerId).map(p=>`<button class="suspect-card" data-suspect="${p.id}" ${alreadyVoted?'disabled':''}><span class="suspect-avatar" style="--player-color:${esc(p.color)}">${esc(p.avatar)}</span><strong>${esc(p.name)}</strong><small>ACCUSE THIS PLAYER</small></button>`).join('')}</div><p class="hint-text">${room.votesSubmitted||0} votes submitted.</p></div>`;
    content.querySelectorAll('[data-suspect]').forEach(btn=>btn.addEventListener('click',async()=>{const res=await emitAck('mystery:vote',btn.dataset.suspect);if(!res?.ok)showToast(res?.error||'Vote failed.');else{content.querySelectorAll('[data-suspect]').forEach(b=>b.disabled=true);showToast('Your accusation is locked in.');}}));
  } else if(room.phase==='results'){
    const result=room.results||{};
    content.innerHTML=`<div class="result-hero ${result.caught?'result-good':'result-chaos'}"><span class="result-symbol">${result.caught?'🏆':'🫣'}</span><span class="kicker">CASE CLOSED</span><h2>${esc(result.headline||'The mystery is over')}</h2><p>${result.caught?'The group identified the culprit!':'The culprit was not correctly identified this time.'}</p></div><div class="panel reveal-panel"><span class="kicker">THE FULL REVEAL</span><div class="culprit-card"><span>🕵️</span><div><small>THE CULPRIT WAS</small><strong>${esc(result.culpritName||'Unknown')}</strong></div></div><h3>Why the clues pointed to them</h3><p>${esc(result.explanation||'The case evidence has been revealed.')}</p><div class="mystery-reveal-clues">${(result.evidence||[]).map(item=>`<article><span>${item.found?'FOUND':'NOT FOUND'}</span><strong>${esc(item.place)} · ${esc(item.title)}</strong><p>${esc(item.text)}</p></article>`).join('')}</div><h3>How everyone voted</h3><div class="vote-recap">${(result.votes||[]).map(v=>`<div><span>${esc(v.voter)}</span><b>→ ${esc(v.targetName)}</b></div>`).join('')}</div>${(result.sketches||[]).length?`<h3>Everyone’s case sketches</h3><div class="mystery-sketch-gallery">${result.sketches.map(item=>`<article class="mystery-sketch-card"><img src="${item.drawing}" alt="${esc(item.name)}’s theory sketch"><div><span>${esc(item.avatar)}</span><strong>${esc(item.name)}</strong></div></article>`).join('')}</div>`:''}<button class="button button-secondary" id="saveMystery">Save case file ♡</button>${hostReplayButton()}</div>`;
    $('saveMystery').addEventListener('click',()=>saveToGallery('Murder Mystery Case File',`${result.headline||''}\nThe culprit was ${result.culpritName||'unknown'}.\n${result.explanation||''}\n\n${(result.votes||[]).map(v=>`${v.voter} voted for ${v.targetName}`).join('\n')}`));
  }
}

function setupMysterySketchCanvas(){
  const canvas=$('mysterySketchCanvas');if(!canvas)return;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fffdf9';ctx.fillRect(0,0,canvas.width,canvas.height);
  let color='#28233d',eraser=false,size=5,drawing=false;
  let history=[ctx.getImageData(0,0,canvas.width,canvas.height)];
  const importImage=(dataUrl)=>new Promise(resolve=>{const img=new Image();img.onload=()=>{ctx.fillStyle='#fffdf9';ctx.fillRect(0,0,canvas.width,canvas.height);const scale=Math.min(canvas.width/img.width,canvas.height/img.height);const w=img.width*scale,h=img.height*scale;ctx.drawImage(img,(canvas.width-w)/2,(canvas.height-h)/2,w,h);history=[ctx.getImageData(0,0,canvas.width,canvas.height)];mysterySketchDraft=null;const status=$('mysterySketchStatus');if(status)status.textContent='ProStudio artwork imported. Share it with the crew when ready.';resolve(true);};img.onerror=()=>resolve(false);img.src=dataUrl;});
  if(mysterySketchDraft){const img=new Image();img.onload=()=>{ctx.drawImage(img,0,0,canvas.width,canvas.height);history=[ctx.getImageData(0,0,canvas.width,canvas.height)];};img.src=mysterySketchDraft;}
  function point(e){const rect=canvas.getBoundingClientRect();return{x:(e.clientX-rect.left)*canvas.width/rect.width,y:(e.clientY-rect.top)*canvas.height/rect.height};}
  canvas.addEventListener('pointerdown',e=>{drawing=true;canvas.setPointerCapture(e.pointerId);const p=point(e);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=eraser?'#fffdf9':color;ctx.lineWidth=eraser?Math.max(18,size*3):size;ctx.lineTo(p.x+.1,p.y+.1);ctx.stroke();});
  canvas.addEventListener('pointermove',e=>{if(!drawing)return;const p=point(e);ctx.lineTo(p.x,p.y);ctx.stroke();});
  const stop=()=>{if(!drawing)return;drawing=false;ctx.closePath();history.push(ctx.getImageData(0,0,canvas.width,canvas.height));if(history.length>20)history.shift();};
  canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);canvas.addEventListener('lostpointercapture',stop);
  document.querySelectorAll('[data-mystery-ink]').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('[data-mystery-ink]').forEach(b=>b.classList.remove('active'));btn.classList.add('active');color=btn.dataset.mysteryInk;eraser=false;}));
  $('mysteryErase').addEventListener('click',()=>{eraser=!eraser;$('mysteryErase').classList.toggle('active',eraser);});
  $('mysteryBrushSize').addEventListener('input',e=>size=Number(e.target.value));
  $('mysteryUndo').addEventListener('click',()=>{if(history.length>1)history.pop();ctx.putImageData(history[history.length-1],0,0);});
  $('mysteryClear').addEventListener('click',()=>{ctx.fillStyle='#fffdf9';ctx.fillRect(0,0,canvas.width,canvas.height);history=[ctx.getImageData(0,0,canvas.width,canvas.height)];mysterySketchDraft=null;});
  $('submitMysterySketch').addEventListener('click',async()=>{const compact=document.createElement('canvas');compact.width=520;compact.height=244;const cctx=compact.getContext('2d');cctx.fillStyle='#fffdf9';cctx.fillRect(0,0,compact.width,compact.height);cctx.drawImage(canvas,0,0,compact.width,compact.height);const image=compact.toDataURL('image/jpeg',.58);const res=await emitAck('mystery:sketch',image);if(!res?.ok){showToast(res?.error||'Could not share the sketch.');return;}mysterySketchDraft=canvas.toDataURL('image/png');$('mysterySketchStatus').textContent='Shared with everyone in the room! You can update it again.';showToast('Your theory sketch is on the case board.');});
  mysterySketchApi={importImage};
}

function renderWouldYou(){
  const content=$('gameContent');
  if(room.phase==='playing'){
    const q=room.wouldYouCurrent;
    const self=room.players.find(p=>p.id===me?.playerId);
    if(!q){content.innerHTML=gameIntro('🤔','Would You Rather','Loading the next question…');return;}
    const counts=q.counts||[0,0];
    const total=Math.max(1,counts[0]+counts[1]);
    if(q.stage==='reveal'){
      content.innerHTML=`${gameIntro('✨','The group has decided!','Here is how everyone voted. The next question will appear automatically.')}<section class="panel wouldyou-reveal-panel"><span class="kicker">QUESTION ${(q.index||0)+1} OF ${q.total||8}</span><h2>${esc(q.question)}</h2><div class="wouldyou-results">${q.options.map((option,index)=>`<article class="wouldyou-result-option"><strong>${esc(option)}</strong><div class="wouldyou-result-bar"><i style="width:${Math.round(counts[index]/total*100)}%"></i></div><b>${counts[index]} vote${counts[index]===1?'':'s'} · ${Math.round(counts[index]/total*100)}%</b></article>`).join('')}</div></section>`;
    } else {
      const answered=Boolean(self?.submitted);
      content.innerHTML=`${gameIntro('🤔','Would You Rather','Choose one. There are no wrong answers — the fun is seeing what your friends pick!')}<section class="panel wouldyou-question-panel"><div class="quiz-question-top"><span class="kicker">QUESTION ${(q.index||0)+1} OF ${q.total||8}</span><span class="quiz-progress-label">${q.answeredCount||0} / ${room.players.length} chosen</span></div><h2>${esc(q.question)}</h2><div class="wouldyou-choice-grid">${q.options.map((option,index)=>`<button class="wouldyou-choice" data-wouldyou-choice="${index}" ${answered?'disabled':''}><span>${index===0?'A':'B'}</span><strong>${esc(option)}</strong></button>`).join('')}</div><p class="quiz-answer-status">${answered?'Your choice is locked. Waiting for everyone else…':'Pick the option you would really choose.'}</p><div class="wouldyou-player-row">${room.players.map(p=>`<span title="${esc(p.name)}">${esc(p.avatar)} ${p.submitted?'✓':'…'}</span>`).join('')}</div></section>`;
      content.querySelectorAll('[data-wouldyou-choice]').forEach(btn=>btn.addEventListener('click',async()=>{const res=await emitAck('wouldyou:answer',Number(btn.dataset.wouldyouChoice));if(!res?.ok)showToast(res?.error||'Your choice could not be saved.');else{content.querySelectorAll('[data-wouldyou-choice]').forEach(b=>b.disabled=true);showToast('Choice locked in!');}}));
    }
  } else if(room.phase==='results'){
    const result=room.results||{};
    content.innerHTML=`<div class="result-hero result-good"><span class="result-symbol">🤔</span><span class="kicker">EIGHT QUESTIONS LATER</span><h2>${esc(result.headline||'The choices are in!')}</h2><p>See where your friends agreed — and where you were the odd one out.</p></div><section class="panel wouldyou-results-panel"><span class="kicker">GROUP VOTE RECAP</span>${(result.recap||[]).map((q,index)=>`<article class="wouldyou-recap-row"><span>QUESTION ${index+1}</span><strong>${esc(q.question)}</strong><div>${q.options.map((option,i)=>`<p>${i===0?'A':'B'} · ${esc(option)} — <b>${q.counts?.[i]||0} votes</b></p>`).join('')}</div></article>`).join('')}${hostReplayButton()}</section>`;
  }
}

function updateSpaceshipProgress(){
  const solved=room?.spaceship?.solved||{};
  const hud=document.querySelector('.spaceship-hud div:nth-child(2) strong');
  if(hud)hud.textContent=`${Object.keys(solved).length} / 3`;
  const stations=[['power','Power core','Restore the ship’s power sequence.'],['navigation','Navigation','Plot a safe route through the star map.'],['comms','Communications','Decode the rescue transmission.']];
  const grid=document.querySelector('.spaceship-station-grid');
  if(grid)grid.innerHTML=stations.map(([id,title,desc])=>`<article class="spaceship-station ${solved[id]?'station-solved':''}"><span>${id==='power'?'⚡':id==='navigation'?'🧭':'📡'}</span><div><strong>${title}</strong><small>${solved[id]?`Restored by ${esc(solved[id].playerName||'a crewmate')}`:desc}</small></div><b>${solved[id]?'✓ RESTORED':'OFFLINE'}</b></article>`).join('');
}

function renderSpaceship(){
  const content=$('gameContent');
  if(room.phase==='results'){
    window.dispatchEvent(new Event('pwm:spaceship-unmount'));
    const result=room.results||{};
    content.innerHTML=`<div class="result-hero ${result.escaped?'result-good':'result-neutral'}"><span class="result-symbol">${result.escaped?'🚀':'🪐'}</span><span class="kicker">SPACESHIP ESCAPE · MISSION REPORT</span><h2>${esc(result.headline||'Mission complete')}</h2><p>${esc(result.detail||'The mission has ended.')}</p></div><section class="panel spaceship-results"><h3>Ship systems restored</h3><p>${Number(result.solvedCount||0)} / 3</p>${hostReplayButton()}<button class="button button-secondary" id="spaceshipReturnVilla">Return to the Villa</button></section>`;
    $('spaceshipReturnVilla').addEventListener('click',leaveCurrentRoom);
    return;
  }
  const solved=room.spaceship?.solved||{};
  const stations=[['power','⚡','Power core','Restore the ship’s power sequence.'],['navigation','🧭','Navigation','Plot a safe route through the star map.'],['comms','📡','Communications','Decode the rescue transmission.']];
  content.innerHTML=`${gameIntro('🚀','Spaceship Escape','Your crew is aboard the Starling. The ship has lost power, its route is scrambled and the rescue radio is offline. Explore in first person and repair all three systems before the eight-minute timer ends.')}<div class="spaceship-hud"><div><small>CREW</small><strong>${room.players.map(p=>esc(p.avatar)+' '+esc(p.name)).join(' · ')}</strong></div><div><small>SYSTEMS RESTORED</small><strong>${Object.keys(solved).length} / 3</strong></div></div><div class="spaceship-game-frame"><canvas id="spaceshipCanvas" aria-label="First-person spaceship interior"></canvas><div class="spaceship-crosshair">＋</div><div class="spaceship-controls"><b>WASD</b> move · <b>Mouse</b> look · <b>E</b> interact · <b>Esc</b> release mouse</div><div class="spaceship-help">Find the glowing consoles. Each console has a clue nearby.</div><div class="spaceship-mobile-controls"><div><button data-ship-move="w">▲</button><div><button data-ship-move="a">◀</button><button data-ship-move="s">▼</button><button data-ship-move="d">▶</button></div></div><button id="shipMobileInteract">INTERACT</button></div></div><div class="spaceship-station-grid">${stations.map(([id,emoji,title,desc])=>`<article class="spaceship-station ${solved[id]?'station-solved':''}"><span>${emoji}</span><div><strong>${title}</strong><small>${solved[id]?`Restored by ${esc(solved[id].playerName||'a crewmate')}`:desc}</small></div><b>${solved[id]?'✓ RESTORED':'OFFLINE'}</b></article>`).join('')}</div><p class="spaceship-team-note">Everyone shares the same ship. One player can solve a system for the whole crew.</p>`;
  window.dispatchEvent(new CustomEvent('pwm:spaceship-mount'));
}

function renderQuiz(){
  const content=$('gameContent');
  if(room.phase==='playing'){
    const q=room.quizCurrent;
    const self=room.players.find(p=>p.id===me?.playerId);
    const alreadyAnswered=Boolean(self?.submitted);
    const last=q?.lastReveal;
    const reveal=last?`<div class="quiz-last-reveal"><span class="kicker">LAST QUESTION · ANSWER REVEALED</span><strong>${esc(last.correctAnswer)}</strong><p>${esc(last.explanation)}</p><small>${last.correctPlayers?.length?`Correct answers: ${last.correctPlayers.map(esc).join(', ')}`:'No one got that one right.'}</small></div>`:'';
    if(!q){content.innerHTML=`${gameIntro('🧠','Quiz Party','Getting the next question ready…')}`;return;}
    content.innerHTML=`${gameIntro('⚡','Quiz Party','Eight quick questions. Correct answers earn points, and faster answers earn a small bonus.')}<div class="quiz-score-strip">${room.players.map(p=>`<div class="quiz-player-score"><span class="suspect-avatar" style="--player-color:${esc(p.color)}">${esc(p.avatar)}</span><strong>${esc(p.name)}</strong><b>${Number(p.score||0)} pts</b><small>${p.submitted?'ANSWERED ✓':'THINKING…'}</small></div>`).join('')}</div>${reveal}<section class="panel quiz-question-panel"><div class="quiz-question-top"><span class="kicker">QUESTION ${(q.index||0)+1} OF ${q.total||8}</span><span class="quiz-progress-label">${q.answeredCount||0} / ${room.players.length} answered</span></div><div class="quiz-progress-track"><i style="width:${Math.round(((q.index||0)/Math.max(1,q.total||8))*100)}%"></i></div><h2>${esc(q.question)}</h2><div class="quiz-answer-grid">${q.options.map((option,index)=>`<button class="quiz-answer ${alreadyAnswered?'locked':''}" data-quiz-answer="${index}" ${alreadyAnswered?'disabled':''}><span>${String.fromCharCode(65+index)}</span><strong>${esc(option)}</strong></button>`).join('')}</div><p class="quiz-answer-status">${alreadyAnswered?'Your answer is locked. Watch the player list while everyone else answers.':'Pick your answer before the timer runs out. You cannot change it.'}</p></section>`;
    content.querySelectorAll('[data-quiz-answer]').forEach(btn=>btn.addEventListener('click',async()=>{const option=Number(btn.dataset.quizAnswer);content.querySelectorAll('[data-quiz-answer]').forEach(b=>b.disabled=true);const res=await emitAck('quiz:answer',option);if(!res?.ok){showToast(res?.error||'Could not submit your answer.');renderGame();return;}showToast(res.correct?`Correct! +${res.points} points`:'Answer locked — next question soon!');}));
  } else if(room.phase==='results'){
    const result=room.results||{};
    content.innerHTML=`<div class="result-hero result-good"><span class="result-symbol">🏆</span><span class="kicker">QUIZ COMPLETE</span><h2>${esc(result.headline||'Quiz Party finished!')}</h2><p>Great playing! Here’s how the scores landed.</p></div><div class="panel quiz-results-panel"><span class="kicker">FINAL LEADERBOARD</span><div class="quiz-leaderboard">${(result.leaderboard||[]).map((p,i)=>`<div class="quiz-leader-row ${i===0?'winner':''}"><span class="quiz-rank">${i===0?'🏆':`#${i+1}`}</span><span class="suspect-avatar" style="--player-color:#8b72e8">${esc(p.avatar)}</span><strong>${esc(p.name)}</strong><b>${Number(p.score||0)} pts</b></div>`).join('')}</div><h3>Answer review</h3><div class="quiz-recap-list">${(result.recap||[]).map((q,i)=>`<article><span>QUESTION ${i+1}</span><strong>${esc(q.question)}</strong><p class="quiz-correct-answer">✓ ${esc(q.options?.[q.correct]||'')}</p><small>${esc(q.explanation)}</small></article>`).join('')}</div>${hostReplayButton()}</div>`;
  }
}

function renderChapters(){
  const content=$('gameContent');
  if(room.phase==='playing'){
    const skip=Number.isInteger(secretData?.skipSection)?secretData.skipSection:0;
    const labels=['The Beginning','The Middle','The Ending'];
    const existing=room.players.find(p=>p.id===me?.playerId)?.submitted;
    content.innerHTML=`${gameIntro('📚','The Missing Chapters','Everyone gets a different section number. Your number is the one you leave blank — write the OTHER TWO!')}
      <div class="prompt-card"><span class="kicker">THE STORY STARTING POINT</span><p>A tiny door appears in the back of an ordinary refrigerator. It has a brass handle, a note that says “PLEASE KNOCK”, and something on the other side is knocking back.</p></div>
      <div class="chapter-assignment"><span class="assignment-number">${skip+1}</span><div><span class="kicker">YOUR ASSIGNED NUMBER</span><strong>Leave Section ${skip+1} blank.</strong><small>${esc(secretData?.instruction||'Write the other two sections.')}</small></div></div>
      <div class="chapter-form">${labels.map((label,i)=>`<label class="chapter-field ${i===skip?'chapter-skipped':''}"><span><b>SECTION ${i+1}</b><strong>${label}</strong>${i===skip?'<em>YOUR ASSIGNED SECTION · LEAVE BLANK</em>':''}</span><textarea id="chapter${i+1}" maxlength="1200" placeholder="${i===skip?'This section is not yours to write…':`Write ${label.toLowerCase()} here…`}" ${i===skip||existing?'disabled':''}></textarea></label>`).join('')}</div>
      <div class="submit-row"><button class="button button-primary" id="submitChapters" ${existing?'disabled':''}>Submit my two chapters ↗</button><span id="chapterStatus" class="hint-text">${existing?'Your writing is locked in. Waiting for the other authors…':`${Object.keys(room.submissions||{}).length} players submitted`}</span></div>`;
    if(!existing)$('submitChapters').addEventListener('click',async()=>{
      const data={section1:$('chapter1').value,section2:$('chapter2').value,section3:$('chapter3').value};
      const res=await emitAck('chapters:submit',data);if(!res?.ok){showToast(res?.error||'Please check your chapters.');return;}
      $('submitChapters').disabled=true;$('chapterStatus').textContent='Submitted! Waiting for the other authors…';
      ['chapter1','chapter2','chapter3'].forEach(id=>$(id).disabled=true);
    });
  } else if(room.phase==='results'){
    const submissions=room.results?.contributions||{};
    const labels=['The Beginning','The Middle','The Ending'];
    const sections=labels.map((label,i)=>{
      const key=`section${i+1}`;
      const entries=Object.entries(submissions).filter(([,v])=>v.content?.[key]);
      return `<div class="compiled-chapter"><div class="compiled-chapter-head"><span>0${i+1}</span><div><small>CHAPTER ${i+1}</small><h3>${label}</h3></div></div>${entries.length?entries.map(([,v])=>`<article class="chapter-contribution"><small>BY ${esc(v.name)}</small><p>${esc(v.content[key])}</p></article>`).join(''):'<p class="muted-text">Nobody wrote this chapter.</p>'}</div>`;
    }).join('');
    content.innerHTML=`<div class="result-hero result-good"><span class="result-symbol">📖</span><span class="kicker">THE BIG REVEAL</span><h2>Look what you wrote together.</h2><p>Every writer left one chapter out. Now all the different versions are here.</p></div><div class="panel story-result"><div class="story-prompt-final"><span class="kicker">ORIGINAL STORY PROMPT</span><p>${esc(room.results?.prompt||'')}</p></div>${sections}<button class="button button-primary" id="saveStory">Save story to my gallery ♡</button>${hostReplayButton()}</div>`;
    $('saveStory').addEventListener('click',()=>saveToGallery('The Missing Chapters',labels.map((l,i)=>`${l}\n\n${Object.values(submissions).map(v=>v.content?.[`section${i+1}`]).filter(Boolean).join('\n\n---\n\n')}`).join('\n\n====================\n\n')));
  }
}
function updateChapterProgress(){
  const status=$('chapterStatus'); if(status)status.textContent=`${Object.keys(room.submissions||{}).length} players submitted`;
}
function renderCopycat(){
  const content=$('gameContent');
  if(room.phase==='playing'){
    const submitted=room.players.find(p=>p.id===me?.playerId)?.submitted;
    content.innerHTML=`${gameIntro('🎨','Draw your assigned avatar','Everyone has a secret drawing target. One target has been given to two people. Find the player who copied!')}
      <div class="drawing-assignment"><div class="target-avatar" style="--player-color:${esc(secretData?.targetColor||profile.color)}">${esc(secretData?.targetAvatar||'❔')}</div><div><span class="kicker">YOUR SECRET REFERENCE</span><strong>${esc(secretData?.targetName||'Waiting for assignment…')}</strong><p>${esc(secretData?.instruction||'Draw the avatar you were assigned.')}</p></div><span class="secret-stamp">PRIVATE</span></div>
      <div class="panel drawing-panel"><div class="drawing-toolbar"><div class="tool-colors"><button class="draw-color active" data-color="#25243a" style="--swatch:#25243a" aria-label="Dark ink"></button><button class="draw-color" data-color="#e85e7b" style="--swatch:#e85e7b" aria-label="Pink"></button><button class="draw-color" data-color="#4c9c91" style="--swatch:#4c9c91" aria-label="Teal"></button><button class="draw-color" data-color="#658ddd" style="--swatch:#658ddd" aria-label="Blue"></button><button class="draw-color" data-color="#e5a13f" style="--swatch:#e5a13f" aria-label="Yellow"></button><button class="draw-color" data-color="#8f6acb" style="--swatch:#8f6acb" aria-label="Purple"></button></div><div class="tool-actions"><button id="eraserTool" class="tool-button">Eraser</button><button id="undoDraw" class="tool-button">↶ Undo</button><button id="clearDraw" class="tool-button">Clear</button><button id="openProStudioForCopycat" class="tool-button">Open ProStudio ↗</button></div></div><div class="canvas-wrap"><canvas id="drawingCanvas" width="800" height="470" aria-label="Drawing canvas"></canvas></div><div class="drawing-footer"><label>BRUSH <input id="brushSize" type="range" min="2" max="24" value="6"></label><span id="drawingStatus" class="hint-text">${submitted?'Your drawing is submitted.':`${Object.keys(room.drawings||{}).length} / ${room.players.length} drawings submitted`}</span><button class="button button-primary" id="submitDrawing" ${submitted?'disabled':''}>Submit drawing ↗</button></div></div>`;
    const openStudioButton=$('openProStudioForCopycat');
    if(openStudioButton)openStudioButton.addEventListener('click',()=>{showPage('studio');showToast('Draw in ProStudio, then choose “Send to Copycat” in its top bar.');});
    if(!submitted)setupDrawingCanvas();
  } else if(room.phase==='voting'){
    const submitted=room.players.find(p=>p.id===me?.playerId)?.submitted;
    content.innerHTML=`${gameIntro('👀','Spot the copycat','Look at the drawings. One player was assigned the same avatar as another artist. Who looks like the copycat?')}
      <div class="drawing-reveal-grid">${(room.drawings||[]).map(d=>`<div class="drawing-reveal-card"><div class="drawing-image-wrap"><img src="${d.drawing}" alt="Drawing by ${esc(d.name)}"></div><div><span class="artist-avatar">${esc(d.avatar)}</span><strong>${esc(d.name)}</strong></div></div>`).join('')}</div>
      <div class="panel copycat-vote-panel"><span class="kicker">CAST YOUR VOTE</span><div class="suspect-grid">${room.players.filter(p=>p.id!==me?.playerId).map(p=>`<button class="suspect-card" data-copycat-vote="${p.id}" ${submitted?'disabled':''}><span class="suspect-avatar" style="--player-color:${esc(p.color)}">${esc(p.avatar)}</span><strong>${esc(p.name)}</strong><small>IS THE COPYCAT?</small></button>`).join('')}</div><p class="hint-text">${room.votesSubmitted||0} votes submitted.</p></div>`;
    content.querySelectorAll('[data-copycat-vote]').forEach(btn=>btn.addEventListener('click',async()=>{const res=await emitAck('copycat:vote',btn.dataset.copycatVote);if(!res?.ok){showToast(res?.error||'Vote failed.');return;}content.querySelectorAll('[data-copycat-vote]').forEach(b=>b.disabled=true);showToast('Vote locked in!');}));
  } else if(room.phase==='results'){
    const result=room.results||{};
    content.innerHTML=`<div class="result-hero ${result.caught?'result-good':'result-chaos'}"><span class="result-symbol">${result.caught?'🎉':'🫠'}</span><span class="kicker">THE ART REVEAL</span><h2>${esc(result.headline||'The copycat has been revealed')}</h2><p>${result.caught?'You spotted the duplicate assignment!':'The duplicate assignment fooled the group.'}</p></div><div class="panel drawing-results"><div class="culprit-card"><span>🎨</span><div><small>THE COPYCAT WAS</small><strong>${esc(result.copycatName||'Unknown')}</strong></div></div><div class="drawing-reveal-grid">${(room.drawings||[]).map(d=>`<div class="drawing-reveal-card"><div class="drawing-image-wrap"><img src="${d.drawing}" alt="Drawing by ${esc(d.name)}"></div><div><span class="artist-avatar">${esc(d.avatar)}</span><strong>${esc(d.name)}</strong></div></div>`).join('')}</div><button class="button button-primary" id="saveDrawing">Save my drawing to gallery ♡</button>${hostReplayButton()}</div>`;
    $('saveDrawing').addEventListener('click',()=>{const mine=(room.drawings||[]).find(d=>d.playerId===me?.playerId);saveToGallery('Copycat Sketch',`My drawing in ${room.code}`,mine?.drawing||null);});
  }
}
function updateDrawingProgress(){const status=$('drawingStatus');if(status)status.textContent=`${Object.keys(room.drawings||{}).length} / ${room.players.length} drawings submitted`;}
function hostReplayButton(){return room.hostId===me?.playerId?'<button class="button button-primary replay-button" id="playAgain">Play this mode again ↻</button>':'<p class="hint-text waiting-host">Waiting for the host to start another round…</p>';}
function bindReplay(){const btn=$('playAgain');if(btn)btn.addEventListener('click',()=>socket.emit('game:again'));}

// Drawing canvas tools
let drawState=null;
function setupDrawingCanvas(){
  const canvas=$('drawingCanvas');if(!canvas)return;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fffdf9';ctx.fillRect(0,0,canvas.width,canvas.height);
  let drawing=false;let color='#25243a';let erasing=false;let size=6;let snapshots=[ctx.getImageData(0,0,canvas.width,canvas.height)];
  function point(e){const rect=canvas.getBoundingClientRect();return {x:(e.clientX-rect.left)*canvas.width/rect.width,y:(e.clientY-rect.top)*canvas.height/rect.height};}
  drawState={importImage(dataUrl){return new Promise(resolve=>{const img=new Image();img.onload=()=>{ctx.fillStyle='#fffdf9';ctx.fillRect(0,0,canvas.width,canvas.height);const scale=Math.min(canvas.width/img.width,canvas.height/img.height);const w=img.width*scale,h=img.height*scale;ctx.drawImage(img,(canvas.width-w)/2,(canvas.height-h)/2,w,h);snapshots=[ctx.getImageData(0,0,canvas.width,canvas.height)];const st=$('drawingStatus');if(st)st.textContent='ProStudio artwork imported. You can submit it now.';resolve(true);};img.onerror=()=>{showToast('That ProStudio image could not be imported.');resolve(false);};img.src=dataUrl;});}};
  canvas.addEventListener('pointerdown',e=>{drawing=true;canvas.setPointerCapture(e.pointerId);const p=point(e);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=erasing?'#fffdf9':color;ctx.lineWidth=erasing?Math.max(22,size*3):size;ctx.lineTo(p.x+0.1,p.y+0.1);ctx.stroke();});
  canvas.addEventListener('pointermove',e=>{if(!drawing)return;const p=point(e);ctx.lineTo(p.x,p.y);ctx.stroke();});
  const stop=()=>{if(!drawing)return;drawing=false;ctx.closePath();snapshots.push(ctx.getImageData(0,0,canvas.width,canvas.height));if(snapshots.length>35)snapshots.shift();};
  canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);canvas.addEventListener('lostpointercapture',stop);
  document.querySelectorAll('.draw-color').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('.draw-color').forEach(b=>b.classList.remove('active'));btn.classList.add('active');color=btn.dataset.color;erasing=false;$('eraserTool').classList.remove('active');}));
  $('eraserTool').addEventListener('click',()=>{erasing=!erasing;$('eraserTool').classList.toggle('active',erasing);});
  $('brushSize').addEventListener('input',e=>size=Number(e.target.value));
  $('undoDraw').addEventListener('click',()=>{if(snapshots.length>1)snapshots.pop();ctx.putImageData(snapshots[snapshots.length-1],0,0);});
  $('clearDraw').addEventListener('click',()=>{ctx.fillStyle='#fffdf9';ctx.fillRect(0,0,canvas.width,canvas.height);snapshots=[ctx.getImageData(0,0,canvas.width,canvas.height)];});
  $('submitDrawing').addEventListener('click',async()=>{const data=canvas.toDataURL('image/jpeg',0.68);const res=await emitAck('drawing:submit',data);if(!res?.ok){showToast(res?.error||'Could not submit drawing.');return;}$('submitDrawing').disabled=true;$('drawingStatus').textContent='Submitted! Waiting for the other artists…';canvas.style.opacity='.6';});
}

// Room corner chat, with one group thread and one private thread per player.
function hideChatDock(){const dock=$('roomChatDock');if(dock)dock.classList.add('is-hidden');}
function renderChatDock(){
  if(!room || !me)return;
  let dock=$('roomChatDock');
  if(!dock){
    dock=document.createElement('aside');dock.id='roomChatDock';dock.className='room-chat-dock collapsed';document.body.appendChild(dock);
  }
  dock.classList.remove('is-hidden');dock.classList.toggle('collapsed',!chatOpen);
  const unread=chatCache.group.filter(m=>m.fromId!==me.playerId && !m.seen).length;
  const players=room.players.filter(p=>p.id!==me.playerId);
  const messages=activeChat==='group'?chatCache.group:(chatCache.private[activeChat]||[]);
  const title=activeChat==='group'?'Group chat':players.find(p=>p.id===activeChat)?.name||'Private chat';
  dock.innerHTML=`<button class="chat-dock-toggle" id="chatDockToggle"><span class="chat-bubble-icon">✉</span><span>Chat</span>${unread?`<b>${unread}</b>`:''}<span class="chat-toggle-arrow">${chatOpen?'⌄':'⌃'}</span></button>
    <div class="chat-dock-panel"><div class="chat-dock-head"><div><span class="kicker">YOUR PARTY</span><strong>${esc(title)}</strong></div><button id="chatDockClose" aria-label="Minimize chat">−</button></div>
    <div class="chat-tabs"><button data-chat-tab="group" class="${activeChat==='group'?'active':''}">Group</button>${players.map(p=>`<button data-chat-tab="${p.id}" class="${activeChat===p.id?'active':''}" title="Private chat with ${esc(p.name)}">${esc(p.avatar)} ${esc(p.name)}</button>`).join('')}</div>
    ${room.hostId===me.playerId && activeChat!=='group'?`<div class="chat-moderation"><button id="muteChatPlayer">Mute this player for the room</button></div>`:''}
    <div class="chat-messages" id="chatMessages">${messages.length?messages.map(m=>`<div class="chat-message ${m.fromId===me.playerId?'mine':''}"><span class="chat-message-avatar">${esc(m.avatar||'🙂')}</span><div class="chat-message-body"><div><b>${esc(m.fromName||'Player')}</b><small>${new Date(m.time||Date.now()).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</small></div><p>${esc(m.text)}</p>${m.fromId!==me.playerId?`<button class="report-message" data-report-message="${esc(m.id)}">Report</button>`:''}</div></div>`).join(''):'<div class="chat-empty">No messages yet. Say hello! ✨</div>'}</div>
    <form class="chat-compose" id="chatCompose"><input id="chatInput" maxlength="350" placeholder="Write a message…" autocomplete="off"><button type="submit" aria-label="Send message">➤</button></form>
    <div class="chat-safety-note">Keep personal details private. Room chats are only for this party.</div></div>`;
  $('chatDockToggle').addEventListener('click',()=>{chatOpen=!chatOpen;renderChatDock();if(chatOpen){const box=$('chatMessages');if(box)box.scrollTop=box.scrollHeight;}});
  $('chatDockClose').addEventListener('click',()=>{chatOpen=false;renderChatDock();});
  dock.querySelectorAll('[data-chat-tab]').forEach(btn=>btn.addEventListener('click',()=>{activeChat=btn.dataset.chatTab;renderChatDock();}));
  const muteButton=$('muteChatPlayer');if(muteButton)muteButton.addEventListener('click',async()=>{const res=await emitAck('chat:mute',activeChat);showToast(res?.ok?'Player muted for this room.':res?.error||'Could not mute player.');});
  $('chatCompose').addEventListener('submit',async e=>{e.preventDefault();const text=$('chatInput').value.trim();if(!text)return;const res=await emitAck('chat:send',{text,to:activeChat==='group'?null:activeChat});if(!res?.ok){showToast(res?.error||'Message not sent.');return;}$('chatInput').value='';});
  dock.querySelectorAll('[data-report-message]').forEach(btn=>btn.addEventListener('click',async()=>{const reason=prompt('Why are you reporting this message?');if(reason===null)return;const res=await emitAck('chat:report',{messageId:btn.dataset.reportMessage,reason});showToast(res?.ok?'Report sent to the room host.':res?.error||'Report could not be sent.');}));
  const box=$('chatMessages');if(box)box.scrollTop=box.scrollHeight;
}

// Avatar editor
function renderAvatarEditor(){
  $('profileName').value=profile.name;
  $('avatarPicker').innerHTML=AVATARS.map(a=>`<button class="avatar-choice ${profile.avatar===a?'selected':''}" data-avatar="${a}">${a}</button>`).join('');
  $('colorPicker').innerHTML=COLORS.map(c=>`<button class="color-choice ${profile.color===c?'selected':''}" data-color-choice="${c}" style="--swatch:${c}" aria-label="Choose color"></button>`).join('');
  $('avatarPicker').querySelectorAll('[data-avatar]').forEach(b=>b.addEventListener('click',()=>{profile.avatar=b.dataset.avatar;renderAvatarEditor();updateProfileBits();}));
  $('colorPicker').querySelectorAll('[data-color-choice]').forEach(b=>b.addEventListener('click',()=>{profile.color=b.dataset.colorChoice;renderAvatarEditor();}));
  updateProfileBits();
}
async function saveAvatar(){
  const name=$('profileName').value.trim().slice(0,18);
  if(!name){$('profileNotice').textContent='Please choose a display name.';return;}
  profile.name=name;saveProfile();window.dispatchEvent(new Event('pwm:profile-updated'));
  if(me && room?.phase==='lobby'){
    const res=await emitAck('player:update-profile',profilePayload());if(!res?.ok){$('profileNotice').textContent=res?.error||'Could not update the room profile.';return;}
  }
  $('profileNotice').textContent='Saved on this device! Your avatar is ready.';showToast('Avatar saved!');
}

function renderMessagesPage(){
  const page=$('page-messages');
  if(!room){
    page.innerHTML=`<div class="page-heading-row"><div><span class="kicker">SAY SOMETHING</span><h1>Messages<span class="accent-dot">.</span></h1><p class="page-lead">Group chat and private messages with people in your current party.</p></div></div><div class="panel messages-empty"><div class="empty-chat-icon">💬</div><h2>No active party chat yet</h2><p>Create or join a private room to chat with the group or message individual players.</p><button class="button button-primary" id="messagesGoHome">Find a party ↗</button></div>`;
    $('messagesGoHome').addEventListener('click',()=>showPage('home'));
    return;
  }
  const groupLast=chatCache.group.at(-1);
  page.innerHTML=`<div class="page-heading-row"><div><span class="kicker">SAY SOMETHING</span><h1>Messages<span class="accent-dot">.</span></h1><p class="page-lead">Conversations in room <b>${esc(room.code)}</b>. These threads close when you leave the room.</p></div></div>
    <div class="message-thread-list"><button class="panel message-thread" data-open-thread="group"><span class="thread-avatar group-thread-avatar">✉</span><span class="thread-copy"><strong>Group chat</strong><small>${esc(groupLast?.text||'Everyone in the party')}</small></span><span class="thread-arrow">↗</span></button>
    ${room.players.filter(p=>p.id!==me?.playerId).map(p=>{const last=(chatCache.private[p.id]||[]).at(-1);return `<button class="panel message-thread" data-open-thread="${p.id}"><span class="thread-avatar" style="background:color-mix(in srgb,${esc(p.color)},white 82%)">${esc(p.avatar)}</span><span class="thread-copy"><strong>${esc(p.name)}</strong><small>${esc(last?.text||'Private conversation')}</small></span><span class="thread-arrow">↗</span></button>`;}).join('')}</div>`;
  page.querySelectorAll('[data-open-thread]').forEach(button=>button.addEventListener('click',()=>{activeChat=button.dataset.openThread;chatOpen=true;showPage(room.phase==='lobby'?'lobby':'game');renderChatDock();}));
}

// Local gallery
function saveToGallery(title,text,imageData=null){
  gallery.unshift({id:Date.now(),title,text:String(text||''),image:imageData,created:new Date().toISOString()});
  gallery=gallery.slice(0,20);saveGallery();renderGallery();showToast('Saved to your gallery!');
}
function renderGallery(){
  const grid=$('galleryGrid');if(!gallery.length){grid.innerHTML='<div class="panel gallery-empty"><span>🖼️</span><h2>Your gallery is waiting</h2><p>Finish a story or drawing game and save the result here.</p></div>';return;}
  grid.innerHTML=gallery.map(item=>`<article class="panel gallery-item">${item.image?`<img class="gallery-image" src="${item.image}" alt="Saved drawing">`:'<div class="gallery-text-art">✦</div>'}<div><span class="kicker">${new Date(item.created).toLocaleDateString()}</span><h3>${esc(item.title)}</h3><p>${esc(item.text).slice(0,180)}${item.text.length>180?'…':''}</p></div></article>`).join('');
}


window.addEventListener('message',async event=>{
  if(event.origin!==window.location.origin || event.source!==$('proStudioFrame')?.contentWindow)return;
  const data=event.data;
  if(!data || data.type!=='partwithme:prostudio-export' || typeof data.image!=='string' || !data.image.startsWith('data:image/png;base64,'))return;
  if(data.image.length>5_000_000){showToast('That image is too large to send to the game. Export a smaller canvas from ProStudio.');return;}
  if(!room || room.phase!=='playing'){showToast('Open ProStudio from an active game to send artwork into it.');return;}
  if(room.mode==='copycat' && drawState){const imported=await drawState.importImage(data.image);if(!imported)return;showPage('game');showToast('Your ProStudio drawing is back in Copycat Sketch!');return;}
  if(room.mode==='mystery' && mysterySketchApi){const imported=await mysterySketchApi.importImage(data.image);if(!imported)return;showPage('game');showToast('Your ProStudio drawing is on your mystery sketch board!');return;}
  showToast('Open ProStudio from Copycat Sketch or Murder Mystery to send artwork into the game.');
});

// Small setup notes and helpers
updateProfileBits();
renderAvatarEditor();
renderGallery();
showPage('home');


function openVillaActivity(kind){
  const mount=$('modalMount');
  if(kind==='piano'){
    const notes=[['C4',261.63],['D4',293.66],['E4',329.63],['F4',349.23],['G4',392],['A4',440],['B4',493.88],['C5',523.25]];
    mount.innerHTML=`<div class="spaceship-modal-backdrop villa-activity-backdrop"><section class="spaceship-modal villa-activity-modal" role="dialog" aria-modal="true"><button class="spaceship-modal-close" id="villaActivityClose" aria-label="Close">×</button><span class="kicker">THE VILLA MUSIC CORNER</span><h2>Little Piano 🎹</h2><p>Play the keys to make your own tune. These are simple generated notes, not a recorded song.</p><div class="villa-piano-keys">${notes.map(([name,freq],i)=>`<button data-note="${freq}"><strong>${name}</strong><small>${i===7?'High C':'Play note'}</small></button>`).join('')}</div><p id="pianoFeedback" class="spaceship-modal-feedback">Try a little melody!</p></section></div>`;
    mount.querySelectorAll('[data-note]').forEach(btn=>btn.addEventListener('click',()=>{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio){$('pianoFeedback').textContent='Audio is not available in this browser.';return;}const ctx=openVillaActivity.audio||(openVillaActivity.audio=new Audio());if(ctx.state==='suspended')ctx.resume();const osc=ctx.createOscillator(),gain=ctx.createGain();osc.type='sine';osc.frequency.value=Number(btn.dataset.note);gain.gain.setValueAtTime(.0001,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.16,ctx.currentTime+.025);gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+.42);osc.connect(gain);gain.connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.44);$('pianoFeedback').textContent=`Playing ${btn.querySelector('strong').textContent} ♪`;}));
  } else if(kind==='garden'){
    const saved=(()=>{try{return JSON.parse(localStorage.getItem('pwm_garden')||'{"seeds":3,"flowers":0,"water":2}');}catch{return {seeds:3,flowers:0,water:2};}})();
    const draw=()=>{mount.innerHTML=`<div class="spaceship-modal-backdrop villa-activity-backdrop"><section class="spaceship-modal villa-activity-modal" role="dialog" aria-modal="true"><button class="spaceship-modal-close" id="villaActivityClose" aria-label="Close">×</button><span class="kicker">THE VILLA GARDEN</span><h2>Grow a Little Garden 🌱</h2><p>Plant seeds, water them and build a tiny flower patch. Your garden is saved on this device.</p><div class="garden-stats"><span>🌰 Seeds <b>${saved.seeds}</b></span><span>🌼 Flowers <b>${saved.flowers}</b></span><span>💧 Water <b>${saved.water}</b></span></div><div class="garden-flower-row">${'🌼'.repeat(Math.min(saved.flowers,12))||'🪴🌱🪴'}</div><div class="garden-actions"><button class="button button-primary" id="gardenPlant" ${saved.seeds<1?'disabled':''}>Plant a seed</button><button class="button button-secondary" id="gardenWater" ${saved.water<1?'disabled':''}>Water a flower</button><button class="button button-light" id="gardenHarvest" ${saved.flowers<1?'disabled':''}>Collect a seed</button></div><p class="spaceship-modal-feedback" id="gardenFeedback" aria-live="polite"></p></section></div>`;
      $('villaActivityClose').addEventListener('click',()=>mount.innerHTML='');
      $('gardenPlant').addEventListener('click',()=>{if(saved.seeds<1)return;saved.seeds--;saved.flowers++;saved.water=Math.min(5,saved.water+1);localStorage.setItem('pwm_garden',JSON.stringify(saved));draw();});
      $('gardenWater').addEventListener('click',()=>{if(saved.water<1)return;saved.water--;saved.flowers=Math.min(20,saved.flowers+1);localStorage.setItem('pwm_garden',JSON.stringify(saved));draw();});
      $('gardenHarvest').addEventListener('click',()=>{if(saved.flowers<1)return;saved.flowers--;saved.seeds++;localStorage.setItem('pwm_garden',JSON.stringify(saved));draw();});
    };draw();
  } else if(kind==='aquarium'){
    let snacks=0;
    mount.innerHTML=`<div class="spaceship-modal-backdrop villa-activity-backdrop"><section class="spaceship-modal villa-activity-modal" role="dialog" aria-modal="true"><button class="spaceship-modal-close" id="villaActivityClose" aria-label="Close">×</button><span class="kicker">THE VILLA AQUARIUM</span><h2>Meet the Fish 🐠</h2><p>Four little fish live here. Give them a snack and watch them swim around the tank.</p><div class="aquarium-fish-display" aria-live="polite">🐠　🐟　🐡　🐠</div><button class="button button-primary" id="feedFish">Give the fish a snack</button><p class="spaceship-modal-feedback" id="fishFeedback">The fish are exploring their aquarium.</p></section></div>`;
    $('villaActivityClose').addEventListener('click',()=>mount.innerHTML='');
    $('feedFish').addEventListener('click',()=>{snacks++;$('fishFeedback').textContent=snacks===1?'The fish swim over for their first snack!':`The fish enjoyed snack number ${snacks}. Thanks for visiting!`;mount.querySelector('.aquarium-fish-display').classList.remove('fish-wiggle');void mount.querySelector('.aquarium-fish-display').offsetWidth;mount.querySelector('.aquarium-fish-display').classList.add('fish-wiggle');});
  }
  const close=$('villaActivityClose');if(close)close.addEventListener('click',()=>mount.innerHTML='');
  const backdrop=mount.querySelector('.villa-activity-backdrop');if(backdrop)backdrop.addEventListener('click',e=>{if(e.target===backdrop)mount.innerHTML='';});
}

// Public hooks shared by the 3D Villa and the solo mini-game.
function openSpaceshipStation(station){
  if(!room || room.mode!=='spaceship' || room.phase!=='playing')return;
  const configs={
    power:{title:'Power Core',clue:'The engineer’s note says: BLUE first, GOLD second, BLUE third, MINT last. Repeat the sequence.',prompt:'Choose the sequence shown in the engineer’s note.',options:[['BLUE · GOLD · BLUE · MINT','BLUE-GOLD-BLUE-MINT'],['GOLD · BLUE · MINT · BLUE','GOLD-BLUE-MINT-BLUE'],['BLUE · MINT · GOLD · BLUE','BLUE-MINT-GOLD-BLUE']]},
    navigation:{title:'Navigation Console',clue:'The route note reads: Visit the MOON before EARTH. MARS is the final destination. Do not select the asteroid belt.',prompt:'Which route follows the note?',options:[['MOON → EARTH → MARS','MOON-EARTH-MARS'],['EARTH → MOON → MARS','EARTH-MOON-MARS'],['MOON → MARS → EARTH','MOON-MARS-EARTH']]},
    comms:{title:'Rescue Radio',clue:'The radio has a number code: 19 – 20 – 1 – 18. The crew manual says A=1, B=2, C=3…',prompt:'Decode the four-letter rescue word.',input:true}
  };
  const cfg=configs[station];if(!cfg)return;
  const mount=$('modalMount');
  mount.innerHTML=`<div class="spaceship-modal-backdrop"><section class="spaceship-modal" role="dialog" aria-modal="true" aria-labelledby="spaceshipModalTitle"><button class="spaceship-modal-close" id="spaceshipModalClose" aria-label="Close">×</button><span class="kicker">STARLING · SHIP SYSTEM</span><h2 id="spaceshipModalTitle">${cfg.title}</h2><p>${cfg.clue}</p><strong>${cfg.prompt}</strong><div class="spaceship-modal-options">${cfg.options?cfg.options.map(([label,value])=>`<button class="button button-secondary" data-ship-answer="${value}">${label}</button>`).join(''):`<input id="shipAnswer" maxlength="12" autocomplete="off" placeholder="Enter decoded word"><button class="button button-primary" id="shipSubmit">Submit code</button>`}</div><p class="spaceship-modal-feedback" id="shipFeedback" aria-live="polite"></p></section></div>`;
  const close=()=>{mount.innerHTML='';};$('spaceshipModalClose').addEventListener('click',close);
  const submit=async answer=>{const feedback=$('shipFeedback');const buttons=mount.querySelectorAll('button');buttons.forEach(b=>b.disabled=true);const res=await emitAck('spaceship:solve',{station,answer});if(res?.ok){close();showToast(`${cfg.title} restored! The whole crew can see it.`);}else{feedback.textContent=res?.error||'That answer did not work. Check the clue and try again.';buttons.forEach(b=>b.disabled=false);}};
  mount.querySelectorAll('[data-ship-answer]').forEach(btn=>btn.addEventListener('click',()=>submit(btn.dataset.shipAnswer)));
  if(cfg.input){$('shipSubmit').addEventListener('click',()=>submit($('shipAnswer').value.trim()));$('shipAnswer').addEventListener('keydown',e=>{if(e.key==='Enter')submit($('shipAnswer').value.trim());});}
  mount.querySelector('.spaceship-modal-backdrop').addEventListener('click',e=>{if(e.target===e.currentTarget)close();});
}

window.Partwithme = {
  showPage,
  showToast,
  openMenu: openWonderMenu,
  openMiniGame(){ showPage('mini'); window.dispatchEvent(new Event('pwm:minigame-start-screen')); },
  openArcade(){ showPage('arcade'); },
  openLibrary(){ openLibraryReader(); },
  openStudio(){ showPage('studio'); },
  getProfile(){ return { ...profile }; },
  villaGuideTalk(){ const tip=VILLA_GUIDE_TIPS[villaGuideTipIndex%VILLA_GUIDE_TIPS.length];villaGuideTipIndex++;showToast(`Pip the Owl: ${tip}`); },
  openSpaceshipStation,
  openVillaActivity
};
window.pwmSocket = socket;
window.addEventListener('pwm:profile-updated',()=>{
  if(socket.connected) socket.emit('villa:profile', profilePayload());
});
