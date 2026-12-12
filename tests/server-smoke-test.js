const Module = require('module');
const timers=[]; let timerId=0;
const realSetTimeout=global.setTimeout, realClearTimeout=global.clearTimeout;
global.setTimeout=(fn,ms)=>{const t={id:++timerId,fn,ms,cleared:false};timers.push(t);return t;};
global.clearTimeout=t=>{if(t)t.cleared=true;};
function runTimer(ms){const t=timers.find(t=>!t.cleared&&t.ms===ms);if(!t)throw new Error('No pending timer '+ms);t.cleared=true;t.fn();}
class FakeSocket {
  constructor(id,io){this.id=id;this.io=io;this.data={};this.handlers={};this.rooms=new Set();this.received=[];}
  on(name,fn){this.handlers[name]=fn;}
  emit(name,data){this.received.push({name,data});}
  join(room){this.rooms.add(room);}
  leave(room){this.rooms.delete(room);}
  client(name,...args){const fn=this.handlers[name];if(!fn)throw new Error('No handler '+name);return fn(...args);}
  latest(name){return [...this.received].reverse().find(x=>x.name===name)?.data;}
}
class FakeIO {
  constructor(){this.handlers={};this.sockets={sockets:new Map()};}
  on(name,fn){this.handlers[name]=fn;}
  to(target){return {emit:(name,data)=>{
    const direct=this.sockets.sockets.get(target);
    if(direct){direct.emit(name,data);return;}
    for(const sock of this.sockets.sockets.values())if(sock.rooms.has(target))sock.emit(name,data);
  }};}
  connect(id){const s=new FakeSocket(id,this);this.sockets.sockets.set(id,s);this.handlers.connection(s);return s;}
}
const fakeIO=new FakeIO();
const fakeExpress=()=>({use(){},get(){}});fakeExpress.static=()=>()=>{};
const fakeHttp={createServer:()=>({listen(){}})};
class FakeServer{constructor(){return fakeIO;}}
const originalLoad=Module._load;
Module._load=function(request,parent,isMain){if(request==='express')return fakeExpress;if(request==='http')return fakeHttp;if(request==='socket.io')return {Server:FakeServer};return originalLoad.call(this,request,parent,isMain);};
require(require('path').join(__dirname, '..', 'server.js'));
function createRoomWithPlayers(tag,n,mode='mystery'){
  const players=[];for(let i=0;i<n;i++)players.push(fakeIO.connect('sock'+tag+i));
  let create;players[0].client('room:create',{name:'Player 1',mode},r=>create=r);
  if(!create?.ok)throw new Error('create room failed');
  for(let i=1;i<n;i++){let joined;players[i].client('room:join',{name:`Player ${i+1}`,code:create.code},r=>joined=r);if(!joined?.ok)throw new Error('join failed '+JSON.stringify(joined));}
  return {players,code:create.code};
}
function readyAndStart(players){players.forEach(p=>p.client('player:ready'));const countdown=timers.find(t=>!t.cleared&&t.ms===10000);if(!countdown)throw new Error('All-ready event did not start automatic countdown');runTimer(10000);}

// Host-only mode selection and fully automatic lobby countdown.
const lobby=createRoomWithPlayers('lobby',3,'mystery');
let hostAck,guestAck;
lobby.players[1].client('room:set-mode','wouldyou',r=>guestAck=r);
if(guestAck?.ok)throw new Error('Non-host was allowed to change mode');
lobby.players[0].client('room:set-mode','wouldyou',r=>hostAck=r);
if(!hostAck?.ok)throw new Error('Host could not change game mode');
if(lobby.players[0].latest('room:update')?.mode!=='wouldyou')throw new Error('Mode update not broadcast');
readyAndStart(lobby.players);
let update=lobby.players[0].latest('room:update');
if(update?.phase!=='playing'||update?.mode!=='wouldyou'||update?.wouldYouCurrent?.total!==8)throw new Error('Would You Rather did not start');
for(let round=0;round<8;round++){
  update=lobby.players[0].latest('room:update');
  if(update?.wouldYouCurrent?.stage!=='choice')throw new Error('Expected choice stage in round '+round);
  lobby.players.forEach((player,index)=>player.client('wouldyou:answer',index%2));
  update=lobby.players[0].latest('room:update');
  if(update?.wouldYouCurrent?.stage!=='reveal')throw new Error('All answers did not reveal round '+round);
  runTimer(6500);
}
update=lobby.players[0].latest('room:update');
if(update?.phase!=='results'||update?.results?.kind!=='wouldyou'||update?.results?.recap?.length!==8)throw new Error('Would You Rather results incomplete');

// Mystery: all five clues, explicit public statements, voting and clue explanation.
const mystery=createRoomWithPlayers('mystery',3,'mystery');
readyAndStart(mystery.players);
update=mystery.players[0].latest('room:update');
if(update?.mysteryStage!=='investigation'||update.mysteryPlaces.length!==5)throw new Error('Mystery did not start with five locations');
const secrets=mystery.players.map(p=>p.latest('game:private'));
const culpritIndex=secrets.findIndex(secret=>secret?.role==='THE CULPRIT');
if(culpritIndex<0||secrets.some(secret=>!secret?.mysteryChoices?.keepsakes?.length))throw new Error('Private mystery information or statement choices missing');
['entryHall','clockTower','oldLibrary','conservatory','archive'].forEach((place,index)=>{let ack;mystery.players[index%3].client('mystery:investigate',place,r=>ack=r);if(!ack?.ok)throw new Error('Search failed '+place);});
update=mystery.players[0].latest('room:update');
if(update?.mysteryStage!=='discussion'||!update?.mysteryDeduction?.keepsake||!update?.mysteryDeduction?.lockedAlibi)throw new Error('Mystery discussion did not expose its two key deductions');
mystery.players.forEach((player,index)=>{const secret=secrets[index];let ack;player.client('mystery:statement',{keepsake:secret.keepsake,alibi:secret.alibi},r=>ack=r);if(!ack?.ok)throw new Error('Statement submit failed');});
update=mystery.players[0].latest('room:update');
if(update?.mysteryStatements?.length!==3)throw new Error('Public statements not broadcast');
mystery.players.forEach(player=>player.client('mystery:ready'));
update=mystery.players[0].latest('room:update');
if(update?.phase!=='voting')throw new Error('Discussion did not open voting after statements');
const culpritId=update.players[culpritIndex].id;
mystery.players.forEach((player,index)=>{let ack;const target=index===culpritIndex?update.players.find(p=>p.id!==culpritId).id:culpritId;player.client('mystery:vote',target,r=>ack=r);if(!ack?.ok)throw new Error('Vote failed');});
update=mystery.players[0].latest('room:update');
if(update?.phase!=='results'||!update?.results?.caught||!update.results.explanation.includes(update.results.culpritName))throw new Error('Mystery result/reveal failed');

console.log(JSON.stringify({hostModeSelection:'PASS',automaticCountdown:'PASS',wouldYouRather:'PASS (8 complete rounds)',mysteryStatements:'PASS (3 players)',mysteryDeductionAndReveal:'PASS'}));
global.setTimeout=realSetTimeout;global.clearTimeout=realClearTimeout;
