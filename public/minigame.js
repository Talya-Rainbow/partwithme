(() => {
  const $ = id => document.getElementById(id);
  const canvas = $('starGameCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W=960,H=520, TARGET=10, DURATION=60;
  const keys=new Set();
  let running=false, score=0, seconds=DURATION, last=0, raf=0, timer=0, player={x:130,y:260,r:19}, stars=[], particles=[], best=Number(localStorage.getItem('pwm_star_best')||0);
  $('miniBest').textContent=best;
  function rand(min,max){return Math.random()*(max-min)+min;}
  function spawnStar(){stars.push({x:rand(90,W-75),y:rand(70,H-70),r:rand(12,18),phase:rand(0,Math.PI*2),pulse:rand(1,3)});}
  function drawBackground(t){
    const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#343257');g.addColorStop(.62,'#5b4a83');g.addColorStop(1,'#a47ea7');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    for(let i=0;i<65;i++){const x=(i*157)%W,y=(i*83)%330;ctx.globalAlpha=.28+.35*Math.sin(t*.001+i);ctx.fillStyle='#fff2c9';ctx.beginPath();ctx.arc(x,y,(i%3)+1,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
    ctx.fillStyle='#40375e';ctx.beginPath();ctx.moveTo(0,420);for(let x=0;x<=W;x+=60)ctx.lineTo(x,390+Math.sin(x*.013+t*.0004)*20);ctx.lineTo(W,H);ctx.lineTo(0,H);ctx.fill();
    for(let i=0;i<6;i++){const x=i*185+40;ctx.fillStyle=i%2?'#71618e':'#7b6995';ctx.beginPath();ctx.ellipse(x,455,90,34,0,0,Math.PI*2);ctx.fill();}
    ctx.fillStyle='#c7a7cc';ctx.font='bold 17px Arial';ctx.fillText('STAR GARDEN',28,36);
  }
  function drawStar(x,y,r,phase=0){
    ctx.save();ctx.translate(x,y);ctx.rotate(phase);ctx.shadowColor='#ffe18a';ctx.shadowBlur=24;ctx.fillStyle='#ffe59b';ctx.beginPath();
    for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rr=i%2?r*.43:r;ctx.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);}ctx.closePath();ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#fff8d8';ctx.beginPath();ctx.arc(-r*.2,-r*.25,r*.16,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  function draw(t){
    drawBackground(t);
    stars.forEach(s=>drawStar(s.x,s.y+Math.sin(t*.002+s.phase)*4,s.r,Math.sin(t*.001+s.phase)*.15));
    particles=particles.filter(p=>p.life>0);particles.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.life--;ctx.globalAlpha=Math.max(0,p.life/35);drawStar(p.x,p.y,Math.max(2,p.r),p.rot);});ctx.globalAlpha=1;
    // Player's tiny comet trail and character.
    ctx.save();ctx.shadowColor='#c4b0ff';ctx.shadowBlur=24;ctx.fillStyle='#d9c6ff';ctx.beginPath();ctx.arc(player.x,player.y,player.r+3,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
    ctx.fillStyle='#fff3d3';ctx.beginPath();ctx.arc(player.x,player.y,player.r,0,Math.PI*2);ctx.fill();ctx.fillStyle='#70588e';ctx.beginPath();ctx.arc(player.x-6,player.y-3,2.7,0,Math.PI*2);ctx.arc(player.x+6,player.y-3,2.7,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#70588e';ctx.lineWidth=2;ctx.beginPath();ctx.arc(player.x,player.y+3,5,.15,Math.PI-.15);ctx.stroke();ctx.restore();
  }
  function setStats(){$('miniScore').textContent=`${score} / ${TARGET}`;$('miniTime').textContent=seconds;}
  function finish(won){running=false;cancelAnimationFrame(raf);clearInterval(timer);if(score>best){best=score;localStorage.setItem('pwm_star_best',String(best));$('miniBest').textContent=best;}
    $('miniOverlayTitle').textContent=won?'You did it! ✨':'Time for another try!';
    $('miniOverlayText').textContent=won?`You collected all ${TARGET} stars. The Fairy Guide is proud of you!`:`You collected ${score} of ${TARGET} stars. Give it another go and see whether you can beat your best.`;
    $('miniStartButton').textContent='Play again';$('miniOverlay').classList.remove('hidden');
  }
  function tick(now){if(!running)return;const dt=Math.min(.04,(now-last)/1000||.016);last=now;
    let dx=0,dy=0;if(keys.has('a')||keys.has('arrowleft'))dx--;if(keys.has('d')||keys.has('arrowright'))dx++;if(keys.has('w')||keys.has('arrowup'))dy--;if(keys.has('s')||keys.has('arrowdown'))dy++;
    const n=Math.hypot(dx,dy)||1;player.x=Math.max(28,Math.min(W-28,player.x+dx/n*260*dt));player.y=Math.max(62,Math.min(H-28,player.y+dy/n*260*dt));
    for(let i=stars.length-1;i>=0;i--){const s=stars[i];if(Math.hypot(player.x-s.x,player.y-s.y)<player.r+s.r+5){stars.splice(i,1);score++;for(let j=0;j<9;j++)particles.push({x:s.x,y:s.y,vx:rand(-2.4,2.4),vy:rand(-2.4,2.4),life:35,r:rand(3,7),rot:rand(-1,1)});setStats();if(score>=TARGET){draw(now);finish(true);return;}spawnStar();}}
    draw(now);raf=requestAnimationFrame(tick);
  }
  function start(){cancelAnimationFrame(raf);clearInterval(timer);score=0;seconds=DURATION;player={x:130,y:260,r:19};stars=[];particles=[];for(let i=0;i<7;i++)spawnStar();running=true;$('miniOverlay').classList.add('hidden');setStats();last=performance.now();raf=requestAnimationFrame(tick);timer=setInterval(()=>{if(!running)return;seconds--;setStats();if(seconds<=0)finish(false);},1000);}
  $('miniStartButton').addEventListener('click',start);
  $('miniBackToVilla').addEventListener('click',()=>{running=false;clearInterval(timer);cancelAnimationFrame(raf);window.Partwithme?.showPage('home');});
  window.addEventListener('pwm:minigame-start-screen',()=>{running=false;clearInterval(timer);cancelAnimationFrame(raf);score=0;seconds=DURATION;setStats();$('miniOverlayTitle').textContent='Ready, star catcher?';$('miniOverlayText').textContent='Use WASD or arrow keys to move. On a phone, use the direction pad. Collect 10 stars!';$('miniStartButton').textContent="Let's play! ✨";$('miniOverlay').classList.remove('hidden');draw(performance.now());});
  window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){e.preventDefault();keys.add(k);}});
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>keys.clear());
  document.querySelectorAll('[data-mini-move]').forEach(btn=>{const key={up:'w',down:'s',left:'a',right:'d'}[btn.dataset.miniMove];const down=e=>{e.preventDefault();keys.add(key);};const up=e=>{e.preventDefault();keys.delete(key);};btn.addEventListener('pointerdown',down);btn.addEventListener('pointerup',up);btn.addEventListener('pointercancel',up);btn.addEventListener('lostpointercapture',up);});
  draw(0);
  window.Partwithme && (window.Partwithme.openMiniGame=()=>{window.Partwithme.showPage('mini');window.dispatchEvent(new Event('pwm:minigame-start-screen'));});
})();
