const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const crypto = require("crypto");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_, res) => res.json({ ok: true, game: "Partwithme.exe" }));

const rooms = new Map();
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const names = ["Pixel", "Mochi", "Comet", "Noodle", "Waffle", "Echo", "Pickle", "Orbit"];
const prompts = [
  {type:"MYSTERY", title:"The Missing Mooncake", story:"A very important mooncake vanished from the moon museum. Everyone has a clue, but nobody has the whole story.", task:"Choose what your character secretly does with their clue.", choices:[["SHARE","Reveal one useful detail to the group."],["HOARD","Keep your clue private and gain 2 influence."],["SWAP","Offer your clue in exchange for protection."]], event:"A suspicious vending machine starts asking questions. The group must decide whether to trust it."},
  {type:"CHAOS", title:"The Button Situation", story:"A giant red button appears. A tiny sign says: PLEASE DO NOT PRESS UNLESS YOU HAVE A GOOD REASON.", task:"Make your secret move. The group will deal with the consequences.", choices:[["PRESS","Press it. Gain 2 influence if anyone else does too."],["GUARD","Try to stop the button being pressed."],["DISTRACT","Cause a harmless distraction and gain 1 influence."]], event:"The room changes its rules. The loudest plan is not necessarily the safest."},
  {type:"NEGOTIATION", title:"The Last Spaceship Seat", story:"There is one seat left on a spaceship. The ship can take off only if the group reaches a deal.", task:"Choose your private negotiation stance.", choices:[["ALLY","Promise to support another player."],["BID","Spend 1 influence to make your case."],["BLUFF","Claim you have a secret advantage."]], event:"A second ship appears, but it only has room for players who cooperated."},
  {type:"STRATEGY", title:"The Floating City", story:"The city is sinking very slowly. You have one turn to decide what resource to protect.", task:"Choose a secret priority. Matching choices create a stronger result.", choices:[["POWER","Protect the power core."],["GARDEN","Protect the food gardens."],["ARCHIVE","Protect the memory archive."]], event:"A storm scrambles everyone's plans. The majority choice gets a bonus."},
  {type:"CREATIVE", title:"Invent-a-Problem", story:"The group must invent a ridiculous solution to a ridiculous problem. Your secret choice decides the style.", task:"Pick the kind of solution you want the team to attempt.", choices:[["GADGET","Build a wildly overcomplicated gadget."],["CREATURE","Recruit a completely imaginary creature."],["RULE","Invent a new rule that bends reality."]], event:"The solution is judged by the group. Teamwork earns influence."}
];

function code() { let s=""; for(let i=0;i<5;i++) s+=CODE_CHARS[Math.floor(Math.random()*CODE_CHARS.length)]; return s; }
function safeName(n) { return String(n||"Player").trim().replace(/[<>]/g,"").slice(0,18) || "Player"; }
function publicRoom(r) {
  return {code:r.code, hostId:r.hostId, phase:r.phase, round:r.round, maxRounds:r.maxRounds,
    players:[...r.players.values()].map(p=>({id:p.id,name:p.name,avatar:p.avatar,ready:p.ready,score:p.score,connected:p.connected})),
    roundInfo:r.phase==="playing" ? {type:r.current.type,title:r.current.title,story:r.current.story,task:r.current.task,choices:r.current.choices.map(c=>({key:c[0],description:c[1]})),event:r.current.event,deadline:r.deadline} : null,
    votes:r.phase==="voting" ? [...r.players.values()].filter(p=>p.vote).length : 0,
    results:r.phase==="results" ? r.results : null
  };
}
function emitRoom(r) { io.to(r.code).emit("room:update", publicRoom(r)); }
function startRound(r) {
  if(r.round >= r.maxRounds) { finishGame(r); return; }
  r.round++; r.phase="playing"; r.current=prompts[(r.round-1)%prompts.length];
  r.decisions={}; r.votes={}; r.results=null; r.deadline=Date.now()+45000;
  for(const p of r.players.values()) { p.ready=false; p.vote=null; }
  emitRoom(r);
  for(const p of r.players.values()) if(p.connected) io.to(p.id).emit("secret:prompt",{round:r.round,choices:r.current.choices.map(c=>({key:c[0],description:c[1]})),hint:"Only you can see this decision."});
  setTimeout(()=>{ if(r.phase==="playing" && r.deadline<=Date.now()) beginVoting(r); },45000);
}
function beginVoting(r) {
  if(r.phase!=="playing") return;
  r.phase="voting"; r.deadline=Date.now()+30000;
  const tally={}; for(const p of r.players.values()) { const d=r.decisions[p.id]; if(d) tally[d]=(tally[d]||0)+1; }
  const winner=Object.entries(tally).sort((a,b)=>b[1]-a[1])[0]?.[0] || "NO DECISION";
  r.outcome=winner; emitRoom(r);
  for(const p of r.players.values()) if(p.connected) io.to(p.id).emit("group:reveal",{decisions:[...r.players.values()].map(x=>({name:x.name,decision:r.decisions[x.id]||"PASSED"})),event:r.current.event});
  setTimeout(()=>{ if(r.phase==="voting") beginResults(r); },30000);
}
function beginResults(r) {
  if(r.phase!=="voting") return;
  r.phase="results";
  const counts={}; for(const p of r.players.values()) { const v=r.votes[p.id]; if(v) counts[v]=(counts[v]||0)+1; }
  const selected=Object.entries(counts).sort((a,b)=>b[1]-a[1])[0]?.[0] || "TEAM";
  const matching=[...r.players.values()].filter(p=>r.decisions[p.id]===r.outcome).length;
  for(const p of r.players.values()) {
    if(r.decisions[p.id]===r.outcome) p.score+=2;
    if(r.votes[p.id]===selected && p.vote) p.score+=1;
    if(r.decisions[p.id]==="HOARD" || r.decisions[p.id]==="DISTRACT") p.score+=1;
  }
  r.results={headline:`${r.outcome} takes the lead!`, event:r.current.event, groupChoice:selected, matching, scores:[...r.players.values()].map(p=>({name:p.name,score:p.score,avatar:p.avatar})).sort((a,b)=>b.score-a.score)};
  emitRoom(r);
}
function finishGame(r) {
  r.phase="finished"; r.results={headline:"THE PARTY HAS SPOKEN",scores:[...r.players.values()].map(p=>({name:p.name,score:p.score,avatar:p.avatar})).sort((a,b)=>b.score-a.score)};
  emitRoom(r);
}
function leave(socket) {
  const code=socket.data.room; if(!code) return;
  const r=rooms.get(code); if(!r) return;
  const p=r.players.get(socket.data.playerId); if(p) { p.connected=false; p.socketId=null; p.disconnectedAt=Date.now(); }
  socket.leave(code); socket.data.room=null;
  if(r.players.size && r.hostId===socket.data.playerId) {
    const next=[...r.players.values()].find(x=>x.connected); if(next) r.hostId=next.id;
  }
  if(![...r.players.values()].some(x=>x.connected)) { setTimeout(()=>{const x=rooms.get(code); if(x && ![...x.players.values()].some(y=>y.connected)) rooms.delete(code);},60000); }
  emitRoom(r);
}
io.on("connection", socket=>{
  socket.on("room:create",(data,cb)=>{
    const name=safeName(data?.name); let c; do{c=code();}while(rooms.has(c));
    const id=crypto.randomUUID(), token=crypto.randomBytes(24).toString("hex");
    const r={code:c,hostId:id,phase:"lobby",round:0,maxRounds:5,players:new Map(),tokens:new Map(),decisions:{},votes:{},current:null,results:null};
    r.players.set(id,{id,name,avatar:["🦊","🐸","🐼","🐙","🐝","🦄","🐧","🐱"][Math.floor(Math.random()*8)],ready:false,score:0,connected:true,socketId:socket.id});
    r.tokens.set(token,id); rooms.set(c,r); socket.join(c); socket.data.room=c; socket.data.playerId=id;
    cb?.({ok:true,code:c,playerId:id,token}); emitRoom(r);
  });
  socket.on("room:join",(data,cb)=>{
    const c=String(data?.code||"").toUpperCase().trim(), r=rooms.get(c);
    if(!r) return cb?.({ok:false,error:"That room code does not exist. Check it and try again."});
    const name=safeName(data?.name), id=crypto.randomUUID(), token=crypto.randomBytes(24).toString("hex");
    if(r.phase!=="lobby") return cb?.({ok:false,error:"This game has already started. Ask the host to make a new room."});
    if(r.players.size>=12) return cb?.({ok:false,error:"This room is full (12 players maximum)."});
    r.players.set(id,{id,name,avatar:["🦊","🐸","🐼","🐙","🐝","🦄","🐧","🐱"][Math.floor(Math.random()*8)],ready:false,score:0,connected:true,socketId:socket.id});
    r.tokens.set(token,id); socket.join(c); socket.data.room=c; socket.data.playerId=id;
    cb?.({ok:true,code:c,playerId:id,token}); emitRoom(r);
  });
  socket.on("room:reconnect",(data,cb)=>{
    const r=rooms.get(String(data?.code||"").toUpperCase()), id=r?.tokens.get(data?.token);
    const p=id&&r.players.get(id);
    if(!p) return cb?.({ok:false,error:"Your old seat could not be restored. Rejoin the room with its code."});
    p.connected=true; p.socketId=socket.id; socket.join(r.code); socket.data.room=r.code; socket.data.playerId=id;
    cb?.({ok:true,code:r.code,playerId:id,host:r.hostId===id}); emitRoom(r);
    if(r.phase==="playing") socket.emit("secret:prompt",{round:r.round,choices:r.current.choices.map(c=>({key:c[0],description:c[1]})),hint:"Only you can see this decision.",alreadyChosen:!!r.decisions[id]});
  });
  socket.on("player:ready",()=>{
    const r=rooms.get(socket.data.room), p=r?.players.get(socket.data.playerId); if(!p||r.phase!=="lobby") return;
    p.ready=!p.ready; emitRoom(r);
  });
  socket.on("game:start",()=>{
    const r=rooms.get(socket.data.room); if(!r||r.hostId!==socket.data.playerId||r.phase!=="lobby") return;
    if(r.players.size<2) return socket.emit("game:error","You need at least 2 players to start.");
    if([...r.players.values()].some(p=>!p.ready && p.connected)) return socket.emit("game:error","Everyone who is connected must be ready first.");
    startRound(r);
  });
  socket.on("decision:submit",(choice,cb)=>{
    const r=rooms.get(socket.data.room), id=socket.data.playerId;
    if(!r||r.phase!=="playing"||r.decisions[id]) return cb?.({ok:false,error:"Your decision was already locked in."});
    if(!r.current.choices.some(c=>c[0]===choice)) return cb?.({ok:false,error:"That choice is not valid."});
    r.decisions[id]=choice; cb?.({ok:true}); io.to(id).emit("decision:locked",{choice});
    if([...r.players.values()].filter(p=>p.connected).every(p=>r.decisions[p.id])) beginVoting(r);
    else emitRoom(r);
  });
  socket.on("vote:submit",(vote,cb)=>{
    const r=rooms.get(socket.data.room), id=socket.data.playerId;
    if(!r||r.phase!=="voting"||r.votes[id]) return cb?.({ok:false,error:"Your vote is already locked."});
    if(!["TEAM","RISK","TRUST"].includes(vote)) return cb?.({ok:false,error:"Invalid vote."});
    r.votes[id]=vote; cb?.({ok:true}); emitRoom(r);
    if([...r.players.values()].filter(p=>p.connected).every(p=>r.votes[p.id])) beginResults(r);
  });
  socket.on("game:next",()=>{
    const r=rooms.get(socket.data.room); if(!r||r.hostId!==socket.data.playerId||r.phase!=="results") return;
    startRound(r);
  });
  socket.on("game:again",()=>{
    const r=rooms.get(socket.data.room); if(!r||r.hostId!==socket.data.playerId||r.phase!=="finished") return;
    r.round=0; r.players.forEach(p=>p.score=0); startRound(r);
  });
  socket.on("room:leave",()=>leave(socket));
  socket.on("disconnect",()=>leave(socket));
});
const PORT=process.env.PORT||3000;
server.listen(PORT,()=>console.log(`Partwithme.exe running on http://localhost:${PORT}`));