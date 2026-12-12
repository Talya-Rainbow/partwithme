(() => {
  const $ = id => document.getElementById(id);
  const area = $('capsuleGameArea');
  if (!area) return;
  const games = [
    {id:'memory',name:'Pocket Memory',emoji:'🧠',description:'Find all six matching pairs.'},
    {id:'color',name:'Color Rush',emoji:'🎨',description:'Pick the named color before time runs out.'},
    {id:'word',name:'Word Scramble',emoji:'🔤',description:'Unscramble five mixed-up words.'},
    {id:'pattern',name:'Pattern Echo',emoji:'✨',description:'Watch the pattern, then repeat it.'},
    {id:'math',name:'Quick Maths',emoji:'➕',description:'Solve ten tiny number challenges.'},
    {id:'reaction',name:'Super Snap',emoji:'⚡',description:'Wait for green, then tap as quickly as you can.'},
    {id:'odd',name:'Odd One Out',emoji:'🔎',description:'Find the one symbol that does not match.'},
    {id:'numbers',name:'Number Dash',emoji:'🔢',description:'Tap the numbers in order from 1 to 12.'},
    {id:'count',name:'Emoji Count',emoji:'🍓',description:'Count the target emoji and choose the answer.'},
    {id:'trivia',name:'Tiny Trivia',emoji:'💡',description:'Answer five friendly general-knowledge questions.'}
  ];
  let current=null, timers=[], memoryState=null, colorState=null, wordState=null, patternState=null, mathState=null, reactionState=null, extraState=null;
  const clearTimers=()=>{timers.forEach(clearTimeout);timers=[];};
  const delay=(fn,ms)=>{const t=setTimeout(fn,ms);timers.push(t);return t;};
  function chooseCapsule(){
    clearTimers();
    const game=games[Math.floor(Math.random()*games.length)]; current=game;
    $('capsuleMachineArt')?.classList.remove('spinning'); void $('capsuleMachineArt')?.offsetWidth; $('capsuleMachineArt')?.classList.add('spinning');
    $('capsuleResult').textContent=`A ${game.name} capsule rolled out!`;
    $('capsuleGameTag').textContent=game.name.toUpperCase();
    delay(()=>renderGame(game.id),450);
  }
  function base(title,desc){return `<div class="capsule-play"><div style="font-size:42px">${current.emoji}</div><h2>${title}</h2><p class="capsule-instruction">${desc}</p><div class="capsule-progress" id="capsuleProgress"></div><div id="capsulePlayArea"></div><div class="capsule-action-row"><button id="capsuleAgain">Get another capsule 🎁</button></div></div>`;}
  function bindAgain(){ $('capsuleAgain')?.addEventListener('click',chooseCapsule); }
  function finish(text){const p=$('capsuleProgress');if(p)p.textContent=text;const slot=$('capsulePlayArea');if(slot)slot.innerHTML='<div style="font-size:42px;margin:12px">🏆</div><strong>You finished the mini-game!</strong><p style="margin-top:6px">Try another surprise capsule.</p>';}
  function renderGame(id){
    if(id==='memory')return renderMemory(); if(id==='color')return renderColor(); if(id==='word')return renderWord(); if(id==='pattern')return renderPattern(); if(id==='math')return renderMath(); if(id==='reaction')return renderReaction(); if(id==='odd')return renderOddOneOut(); if(id==='numbers')return renderNumberDash(); if(id==='count')return renderEmojiCount(); if(id==='trivia')return renderTinyTrivia();
  }
  function renderMemory(){
    area.innerHTML=base('Pocket Memory','Flip two cards at a time and find all six matching pairs.');
    bindAgain(); memoryState={deck:['🐸','🐸','🌙','🌙','🍓','🍓','🦋','🦋','⭐','⭐','🍄','🍄'].sort(()=>Math.random()-.5),open:[],matched:new Set(),moves:0,busy:false};
    drawMemory();
  }
  function drawMemory(){
    const st=memoryState; $('capsuleProgress').textContent=`Pairs ${st.matched.size/2} / 6 · Moves ${st.moves}`;
    $('capsulePlayArea').innerHTML=`<div class="capsule-memory-grid">${st.deck.map((v,i)=>`<button class="capsule-memory-card ${st.matched.has(i)?'matched':''} ${st.open.includes(i)?'flipped':''}" data-card="${i}">${st.matched.has(i)||st.open.includes(i)?v:'?'}</button>`).join('')}</div>`;
    $('capsulePlayArea').querySelectorAll('[data-card]').forEach(b=>b.addEventListener('click',()=>flipMemory(Number(b.dataset.card))));
  }
  function flipMemory(i){const st=memoryState;if(st.busy||st.matched.has(i)||st.open.includes(i)||st.open.length===2)return;st.open.push(i);drawMemory();if(st.open.length===2){st.moves++;if(st.deck[st.open[0]]===st.deck[st.open[1]]){st.open.forEach(x=>st.matched.add(x));st.open=[];if(st.matched.size===12)finish(`All pairs found in ${st.moves} moves!`);else drawMemory();}else{st.busy=true;delay(()=>{st.open=[];st.busy=false;drawMemory();},750);}}}
  function renderColor(){
    area.innerHTML=base('Color Rush','Choose the button that matches the color name. Get as many as you can in 20 seconds.');bindAgain();
    colorState={score:0,round:0,seconds:20,active:true};const tick=()=>{if(!colorState.active)return;colorState.seconds--;if(colorState.seconds<=0){colorState.active=false;finish(`You matched ${colorState.score} colors.`);return;}$('capsuleProgress').textContent=`Score ${colorState.score} · ${colorState.seconds}s left`;delay(tick,1000);};
    const ask=()=>{if(!colorState.active)return;const names=['PINK','BLUE','GREEN','ORANGE','PURPLE','YELLOW'];const colors={PINK:'#e77ba6',BLUE:'#6299dc',GREEN:'#66aa83',ORANGE:'#e89a55',PURPLE:'#9b78c6',YELLOW:'#e5c75f'};const target=names[Math.floor(Math.random()*names.length)];const opts=[target,...names.filter(x=>x!==target).sort(()=>Math.random()-.5).slice(0,3)].sort(()=>Math.random()-.5);$('capsulePlayArea').innerHTML=`<div style="font-size:12px;letter-spacing:2px;font-weight:900;color:#756284">FIND THIS COLOR</div><div style="font:800 31px 'Space Grotesk';margin:8px;color:#49385f">${target}</div><div class="capsule-choice-grid">${opts.map(x=>`<button class="capsule-choice" data-color="${x}" style="background:${colors[x]};color:white;border-color:${colors[x]}">${x}</button>`).join('')}</div>`;$('capsulePlayArea').querySelectorAll('[data-color]').forEach(b=>b.addEventListener('click',()=>{if(!colorState.active)return;if(b.dataset.color===target)colorState.score++;else colorState.score=Math.max(0,colorState.score-1);colorState.round++;ask();}));};
    $('capsuleProgress').textContent='Score 0 · 20s left';ask();delay(tick,1000);
  }
  function renderWord(){
    area.innerHTML=base('Word Scramble','Unscramble five friendly words. Type the answer and press Check.');bindAgain();
    const list=[['tsars','STARS'],['rbiaryl','LIBRARY'],['yraif','FAIRY'],['rgeadn','GARDEN'],['dfrnei','FRIEND']];wordState={i:0,score:0,list};askWord();
  }
  function askWord(){const st=wordState;if(st.i>=st.list.length){finish(`You solved ${st.score} of ${st.list.length} words.`);return;}const [scrambled,answer]=st.list[st.i];$('capsuleProgress').textContent=`Word ${st.i+1} / ${st.list.length} · Correct ${st.score}`;$('capsulePlayArea').innerHTML=`<div style="font:800 31px 'Space Grotesk';letter-spacing:5px;color:#8866a9;margin:16px">${scrambled.toUpperCase()}</div><input class="capsule-input" id="wordAnswer" maxlength="12" placeholder="Your answer" autocomplete="off"><div class="capsule-action-row"><button id="checkWord">Check answer</button></div><p id="wordFeedback" style="min-height:22px;margin-top:8px;color:#8c779c"></p>`;const submit=()=>{const val=$('wordAnswer').value.trim().toUpperCase();if(val===answer){st.score++;$('wordFeedback').textContent='Correct! ✨';delay(()=>{st.i++;askWord();},550);}else $('wordFeedback').textContent='Not quite. Try again!';};$('checkWord').addEventListener('click',submit);$('wordAnswer').addEventListener('keydown',e=>{if(e.key==='Enter')submit();});}
  function renderPattern(){
    area.innerHTML=base('Pattern Echo','Watch the glowing sequence, then repeat it using the colored buttons.');bindAgain();patternState={seq:Array.from({length:4},()=>Math.floor(Math.random()*4)),step:0,locked:true};const colors=['🟣','🔵','🟢','🟡'];$('capsulePlayArea').innerHTML=`<div id="patternDisplay" style="font-size:34px;letter-spacing:7px;padding:18px">Get ready…</div><div class="capsule-choice-grid">${colors.map((c,i)=>`<button class="capsule-choice" data-pattern="${i}" style="font-size:27px">${c}</button>`).join('')}</div>`;const d=$('patternDisplay');delay(()=>{d.textContent=patternState.seq.map(i=>colors[i]).join(' ');},400);delay(()=>{d.textContent='Your turn!';patternState.locked=false;},1900);$('capsulePlayArea').querySelectorAll('[data-pattern]').forEach(b=>b.addEventListener('click',()=>{const st=patternState;if(st.locked)return;const value=Number(b.dataset.pattern);if(value!==st.seq[st.step]){st.locked=true;finish('The pattern got mixed up. Try another capsule!');return;}st.step++;$('capsuleProgress').textContent=`Correct steps ${st.step} / ${st.seq.length}`;if(st.step===st.seq.length){st.locked=true;finish('Perfect memory! You repeated the whole pattern.');}}));
  }
  function renderMath(){
    area.innerHTML=base('Quick Maths','Answer ten small sums. Each question has four choices.');bindAgain();mathState={i:0,score:0};askMath();
  }
  function askMath(){const st=mathState;if(st.i>=10){finish(`You got ${st.score} out of 10 questions right.`);return;}const a=2+Math.floor(Math.random()*18),b=1+Math.floor(Math.random()*12),op=Math.random()<.5?'+':'−',answer=op==='+'?a+b:a-b;const opts=[answer,answer+2,answer-1,answer+4].sort(()=>Math.random()-.5);$('capsuleProgress').textContent=`Question ${st.i+1} / 10 · Score ${st.score}`;$('capsulePlayArea').innerHTML=`<div style="font:800 36px 'Space Grotesk';color:#5d4777;margin:16px">${a} ${op} ${b} = ?</div><div class="capsule-choice-grid">${opts.map(x=>`<button class="capsule-choice" data-math="${x}">${x}</button>`).join('')}</div>`;$('capsulePlayArea').querySelectorAll('[data-math]').forEach(btn=>btn.addEventListener('click',()=>{if(Number(btn.dataset.math)===answer)st.score++;st.i++;askMath();}));}
  function renderReaction(){
    area.innerHTML=base('Super Snap','Press Start, wait for the panel to turn green, then tap it as fast as you can.');bindAgain();reactionState={started:false,ready:false,startTime:0};$('capsulePlayArea').innerHTML='<button id="reactionPad" style="width:min(100%,330px);height:150px;border:0;border-radius:18px;background:#d7c8ec;color:#56456e;font-size:20px;font-weight:900;cursor:pointer">Press to start</button><p id="reactionFeedback" style="margin-top:10px"></p>';$('reactionPad').addEventListener('click',()=>{const st=reactionState;if(!st.started){st.started=true;$('reactionPad').textContent='Wait for green…';$('reactionPad').style.background='#e4cfe6';delay(()=>{st.ready=true;st.startTime=performance.now();$('reactionPad').textContent='TAP NOW!';$('reactionPad').style.background='#9bd8a8';},1000+Math.random()*2500);return;}if(!st.ready){clearTimers();$('reactionFeedback').textContent='Too early! Try again.';st.started=false;st.ready=false;$('reactionPad').textContent='Press to start';$('reactionPad').style.background='#d7c8ec';return;}const ms=Math.round(performance.now()-st.startTime);finish(`Your reaction time was ${ms} milliseconds.`);});
  }

  function renderOddOneOut(){
    area.innerHTML=base('Odd One Out','One tile is different. Find it and tap it!');bindAgain();
    const normal=['🍓','🍓','🍓','🍓','🍓','🍓','🍓','🍓','🍓','🍓','🍓','🍓','🍓','🍓','🍓'];
    const odd=['🍋','🍇','🍒','🍊','🫐','🍉'][Math.floor(Math.random()*6)];
    const tiles=[...normal,odd].sort(()=>Math.random()-.5);const answer=tiles.indexOf(odd);
    $('capsuleProgress').textContent='Find the different tile';
    $('capsulePlayArea').innerHTML=`<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;max-width:340px;margin:12px auto">${tiles.map((v,i)=>`<button class="capsule-choice" data-odd="${i}" style="font-size:27px;min-height:58px">${v}</button>`).join('')}</div><p id="oddFeedback" aria-live="polite"></p>`;
    $('capsulePlayArea').querySelectorAll('[data-odd]').forEach(b=>b.addEventListener('click',()=>{if(Number(b.dataset.odd)===answer)finish('You spotted the odd one out!');else $('oddFeedback').textContent='Not that one. Have another look!';}));
  }
  function renderNumberDash(){
    area.innerHTML=base('Number Dash','Tap the numbers in order, starting at 1 and ending at 12.');bindAgain();
    extraState={next:1};const nums=Array.from({length:12},(_,i)=>i+1).sort(()=>Math.random()-.5);
    const draw=()=>{$('capsuleProgress').textContent=`Next number: ${extraState.next} / 12`;$('capsulePlayArea').innerHTML=`<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;max-width:340px;margin:12px auto">${nums.map(n=>`<button class="capsule-choice" data-number="${n}" ${n<extraState.next?'disabled':''} style="min-height:58px;font-size:20px">${n<extraState.next?'✓':n}</button>`).join('')}</div><p id="numberFeedback" aria-live="polite"></p>`;$('capsulePlayArea').querySelectorAll('[data-number]').forEach(b=>b.addEventListener('click',()=>{const n=Number(b.dataset.number);if(n!==extraState.next){$('numberFeedback').textContent='Not quite — find the next number.';return;}extraState.next++;if(extraState.next===13){finish('All 12 numbers in order. Nicely done!');return;}draw();}));};draw();
  }
  function renderEmojiCount(){
    area.innerHTML=base('Emoji Count','Count how many target emojis you can spot.');bindAgain();
    const icons=['🍓','⭐','🐸','🦋','🌙','🍄'];const target=icons[Math.floor(Math.random()*icons.length)];const count=3+Math.floor(Math.random()*7);const cells=Array.from({length:16-count},()=>icons.filter(x=>x!==target)[Math.floor(Math.random()*(icons.length-1))]);while(cells.length<16)cells.push(target);cells.sort(()=>Math.random()-.5);
    const opts=[count,count+1,Math.max(1,count-1),Math.min(10,count+2)].filter((v,i,a)=>a.indexOf(v)===i).sort(()=>Math.random()-.5);
    $('capsuleProgress').textContent=`How many ${target} are there?`;$('capsulePlayArea').innerHTML=`<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;max-width:300px;margin:10px auto 16px;font-size:26px">${cells.map(v=>`<span style="background:#f8f5ff;border-radius:9px;padding:8px">${v}</span>`).join('')}</div><div class="capsule-choice-grid">${opts.map(n=>`<button class="capsule-choice" data-count="${n}">${n}</button>`).join('')}</div>`;$('capsulePlayArea').querySelectorAll('[data-count]').forEach(b=>b.addEventListener('click',()=>{const n=Number(b.dataset.count);finish(n===count?'Correct count! Great spotting.':`There were ${count} ${target}. Try another capsule!`);}));
  }
  function renderTinyTrivia(){
    area.innerHTML=base('Tiny Trivia','Five quick questions. Pick an answer to move on.');bindAgain();
    const questions=[['Which planet is known as the Red Planet?',['Mars','Venus','Neptune'],0],['How many sides does a hexagon have?',['Five','Six','Eight'],1],['What do bees collect from flowers?',['Pebbles','Nectar','Snow'],1],['Which animal is the tallest?',['Giraffe','Rabbit','Penguin'],0],['What is the name of our galaxy?',['Andromeda','The Milky Way','Orion'],1]];
    extraState={i:0,score:0};const draw=()=>{if(extraState.i>=questions.length){finish(`You got ${extraState.score} out of 5 questions right!`);return;}const [q,answers,correct]=questions[extraState.i];$('capsuleProgress').textContent=`Question ${extraState.i+1} / 5 · Score ${extraState.score}`;$('capsulePlayArea').innerHTML=`<h3 style="margin:12px 0">${q}</h3><div class="capsule-choice-grid">${answers.map((a,i)=>`<button class="capsule-choice" data-trivia="${i}">${a}</button>`).join('')}</div>`;$('capsulePlayArea').querySelectorAll('[data-trivia]').forEach(b=>b.addEventListener('click',()=>{if(Number(b.dataset.trivia)===correct)extraState.score++;extraState.i++;draw();}));};draw();
  }

  $('spinCapsule').addEventListener('click',chooseCapsule);
  window.addEventListener('pwm:capsule-screen-open',()=>{clearTimers();current={emoji:'🎁'};$('capsuleGameTag').textContent='WAITING FOR A CAPSULE';$('capsuleResult').textContent='Your next little adventure is waiting inside.';area.innerHTML='<div class="capsule-game-placeholder"><span>🎁</span><h2>Nothing opened yet</h2><p>Turn the capsule machine to discover a game.</p></div>';});
  window.addEventListener('keydown',e=>{if(e.key==='Escape')clearTimers();});
})();
