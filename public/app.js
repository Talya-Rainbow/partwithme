const socket = io();
const $ = id => document.getElementById(id);
let me=null, room=null, secretPrompt=null, chosen=false, countdown=null;
const screens=["home","lobby","game","finish"];
function show(id){screens.forEach(s=>$(s).classList.toggle("active",s===id));}
function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");setTimeout(()=>$("toast").classList.remove("show"),2400);}
function name(){return $("playerName").value.trim().slice(0,18)||"Mystery Guest";}
function saveSeat(code,token){sessionStorage.setItem("pwm_seat",JSON.stringify({code,token}));}
function clearSeat(){sessionStorage.removeItem("pwm_seat");}
function request(event,data){return new Promise(resolve=>socket.emit(event,data,resolve));}
$("createBtn").onclick=async()=>{const res=await request("room:create",{name:name()});if(!res?.ok)return $("homeError").textContent="Could not create a room. Try again.";me=res;saveSeat(res.code,res.token);$("homeError").textContent="";show("lobby");};
$("showJoin").onclick=()=>$("joinPanel").classList.toggle("hidden");
$("joinBtn").onclick=joinRoom;
$("roomCode").addEventListener("keydown",e=>{if(e.key==="Enter")joinRoom();});
async function joinRoom(){const res=await request("room:join",{name:name(),code:$("roomCode").value});if(!res?.ok){$("homeError").textContent=res?.error||"Could not join room.";return;}me=res;saveSeat(res.code,res.token);$("homeError").textContent="";show("lobby");}
$("copyCode").onclick=async()=>{try{await navigator.clipboard.writeText(room.code);toast("Room code copied!");}catch{toast("Your room code is "+room.code);}};
$("readyBtn").onclick=()=>socket.emit("player:ready");
$("startBtn").onclick=()=>socket.emit("game:start");
$("leaveBtn").onclick=()=>{socket.emit("room:leave");clearSeat();me=null;room=null;show("home");};
$("againBtn").onclick=()=>socket.emit("game:again");
$("homeBtn").onclick=()=>{socket.emit("room:leave");clearSeat();me=null;room=null;show("home");};
socket.on("connect",async()=>{const raw=sessionStorage.getItem("pwm_seat");if(!raw)return;try{const seat=JSON.parse(raw);const res=await request("room:reconnect",seat);if(res?.ok){me={...res,token:seat.token};toast("Reconnected to your party!");}else{clearSeat();}}catch{clearSeat();}});
socket.on("room:update",r=>{room=r;if(r.phase==="lobby")renderLobby();else if(r.phase==="playing"||r.phase==="voting")renderGame();else if(r.phase==="results")renderResults();else if(r.phase==="finished")renderFinish();});
socket.on("secret:prompt",p=>{secretPrompt=p;chosen=!!p.alreadyChosen;renderGame();});
socket.on("decision:locked",d=>{chosen=true;renderGame();toast("Secret decision locked in.");});
socket.on("group:reveal",data=>{const area=$("revealArea");area.classList.remove("hidden");area.innerHTML="<h3>Everyone's secret is out 👀</h3>"+data.decisions.map(x=>`<div class="reveal-row"><b>${esc(x.name)}</b><span>${esc(x.decision)}</span></div>`).join("");$("eventBox").textContent="⚡ "+data.event;$("eventBox").classList.remove("hidden");});
socket.on("game:error",msg=>toast(msg));
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function renderLobby(){show("lobby");$("displayCode").textContent=room.code;$("playerCount").textContent=room.players.length;
$("playerList").innerHTML=room.players.map(p=>`<div class="player"><span class="avatar">${p.avatar}</span><span class="player-name">${esc(p.name)} ${p.id===room.hostId?'<span class="host-tag">HOST</span>':''}</span><span class="player-state">${p.connected?(p.ready?"READY ✓":"WAITING"):"OFFLINE"}</span></div>`).join("");
const self=room.players.find(p=>p.id===me?.playerId);$("readyBtn").textContent=self?.ready?"Cancel ready":"I'm ready ✓";$("startBtn").classList.toggle("hidden",room.hostId!==me?.playerId);$("lobbyError").textContent="";}
function renderGame(){show("game");$("roundLabel").textContent=`ROUND ${room.round} / ${room.maxRounds}`;$("phaseLabel").textContent=room.phase==="playing"?"SECRET PHASE":"GROUP VOTE";$("typeLabel").textContent=room.roundInfo?.type||"PARTY";$("roundTitle").textContent=room.roundInfo?.title||"The plot thickens";$("roundStory").textContent=room.roundInfo?.story||"The group is deciding what happens next.";
$("secretArea").innerHTML="";
if(room.phase==="playing"&&secretPrompt){$("secretArea").innerHTML=`<div class="secret-title">${esc(room.roundInfo.task)}</div><div class="choice-grid">${secretPrompt.choices.map(c=>`<button class="choice" data-choice="${esc(c.key)}" ${chosen?"disabled":""}><b>${esc(c.key)}</b><span>${esc(c.description)}</span></button>`).join("")}</div>${chosen?'<div class="locked">✓ Your choice is locked. Keep it secret…</div>':""}`;
document.querySelectorAll("[data-choice]").forEach(b=>b.onclick=async()=>{const res=await request("decision:submit",b.dataset.choice);if(!res?.ok)toast(res?.error||"Could not submit.");});}
if(room.phase==="voting"){$("secretArea").innerHTML=`<div class="secret-title">The group has revealed its moves. How should the crew handle the twist?</div><div class="choice-grid">${[["TEAM","Stick together"],["RISK","Take the risky route"],["TRUST","Trust the strange clue"]].map(c=>`<button class="choice" data-vote="${c[0]}"><b>${c[0]}</b><span>${c[1]}</span></button>`).join("")}</div><p class="muted">${room.votes} votes submitted</p>`;document.querySelectorAll("[data-vote]").forEach(b=>b.onclick=async()=>{const res=await request("vote:submit",b.dataset.vote);if(!res?.ok)toast(res?.error||"Could not vote.");else{b.disabled=true;b.classList.add("selected");toast("Vote locked in.");}});}
if(room.phase==="playing"&&room.roundInfo?.deadline)startTimer(room.roundInfo.deadline);else if(room.phase==="voting")startTimer(Date.now()+30000);$("eventBox").classList.toggle("hidden",room.phase!=="voting");}
function startTimer(deadline){clearInterval(countdown);const tick=()=>{$("timerLabel").textContent=Math.max(0,Math.ceil((deadline-Date.now())/1000));};tick();countdown=setInterval(tick,500);}
function renderResults(){show("game");clearInterval(countdown);$("phaseLabel").textContent="ROUND RESULTS";$("secretArea").innerHTML="";$("eventBox").classList.add("hidden");const res=room.results||{};$("resultsArea").classList.remove("hidden");$("resultsArea").innerHTML=`<h3>${esc(res.headline||"The results are in!")}</h3><p>${esc(res.event||"The group made it through another twist.")}</p><p>Shared outcome: <b>${esc(res.groupChoice||"—")}</b> · ${res.matching||0} players matched the leading move.</p>${(res.scores||[]).map(s=>`<div class="score-row"><span>${s.avatar} ${esc(s.name)}</span><b>${s.score} pts</b></div>`).join("")}${room.hostId===me?.playerId?'<button id="nextBtn" class="primary wide">Next round →</button>':'<p>Waiting for the host to start the next round…</p>'}`;$("nextBtn")?.addEventListener("click",()=>socket.emit("game:next"));}
function renderFinish(){show("finish");clearInterval(countdown);const scores=room.results?.scores||[];$("winnerText").textContent=scores.length?`${scores[0].name} leads the scoreboard with ${scores[0].score} points!`:"The chaos has settled."; $("finalScores").innerHTML=scores.map((s,i)=>`<div class="score-row"><span>${["🥇","🥈","🥉"][i]||"⭐"} ${s.avatar} ${esc(s.name)}</span><b>${s.score} pts</b></div>`).join("");$("againBtn").classList.toggle("hidden",room.hostId!==me?.playerId);}
