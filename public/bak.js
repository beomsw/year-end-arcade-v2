function friendColor(id){const text=String(id||'');let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;return (h>>>0)%18;}
let bakCrewSig='',seenBakEvents=new Set();
function syncBakCrew(){
 if(!host||!s)return;
 const sig=(s.players||[]).map(p=>p.id+':'+p.team).join('|');
 if(sig===bakCrewSig)return;
 bakCrewSig=sig;
 teams.forEach((t,i)=>{
  const box=document.getElementById('bakCrew'+i);
  if(!box)return;
  const members=(s.players||[]).filter(p=>p.team===t);
  box.innerHTML=members.map(p=>`<div class="bak-char" data-pid="${p.id}"><div class="bak-avatar"><img src="/rope_friend_${friendColor(p.id)}.png" alt="" draggable="false"><em class="bak-sweat">💦</em></div><span>${String(p.name||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}</span></div>`).join('');
 });
}
function syncBakThrows(){
 if(!host||!s)return;
 for(const ev of (s.events||[])){
  if(seenBakEvents.has(ev.seq))continue;
  seenBakEvents.add(ev.seq);
  if(seenBakEvents.size>120)seenBakEvents=new Set([...seenBakEvents].slice(-60));
  window.parent?.ArcadeSFX?.bakThrow();
  const ti=teams.indexOf(ev.team);
  if(ti<0)continue;
  const crew=document.getElementById('bakCrew'+ti);
  const layer=document.getElementById('bakBalls'+ti);
  if(!crew||!layer)continue;
  const charEl=crew.querySelector(`[data-pid="${ev.id}"]`);
  let startPct=50;
  if(charEl){
   charEl.classList.remove('throwing');void charEl.offsetWidth;charEl.classList.add('throwing');
   const cRect=crew.getBoundingClientRect(),pRect=charEl.getBoundingClientRect();
   if(cRect.width>0)startPct=Math.max(10,Math.min(90,((pRect.left+pRect.width/2-cRect.left)/cRect.width)*100));
  }
  if(layer.children.length<14){
   const ball=document.createElement('span');
   ball.className='bak-ball';
   ball.style.setProperty('--sx',startPct.toFixed(1)+'%');
   ball.style.background=colors[ti];
   layer.appendChild(ball);
   setTimeout(()=>ball.remove(),420);
  }
 }
}
const $=q=>document.querySelector(q),teams=['재무','세무','내부'],colors=['#fa5966','#62a9fa','#ffdb60'];const host=location.pathname==='/bak',key=new URLSearchParams(location.search).get('key')||'';let s=null,offset=0,last=-1,identity=JSON.parse(localStorage.getItem('arcade_player')||'null'),played=false,burst=false;
async function api(path,data){const r=await fetch('/api/bak/'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error||'요청 오류');return j;}
function pct(t){return Math.min(100,(s.scores[t]||0)/s.settings.target*100)}
function order(){return teams.map((t,i)=>({t,i,score:s.scores[t]||0})).sort((a,b)=>b.score-a.score||a.i-b.i)}
function header(){return `<div class="top"><div><div class="eyebrow">GAME CONTROL CENTER · TEAM ARCADE</div><h1>박터트리기</h1></div><div class="big" id="elapsed">0.0초</div></div>`}
function gourds(){return `<div class="teams">${teams.map((t,i)=>`<section class="team" style="--c:${colors[i]}"><h2>${t}팀</h2><div class="gourd-space"><div class="bak-balls" id="bakBalls${i}"></div><div class="gourd" id="g${i}"><div class="crack"></div></div><div class="bak-crew" id="bakCrew${i}"></div></div><div class="progress"><div id="bar${i}"></div></div><div class="meta"><span id="p${i}">0%</span><span>${s.counts[t]||0}명</span><span id="r${i}">-위</span></div></section>`).join('')}</div>`}
function renderHost(){bakCrewSig='';$('#root').innerHTML=`<div class="wrap">${header()}${gourds()}<div id="overlay"></div></div>`;syncBakCrew();}
function renderPlayer(){const me=s.players.find(p=>p.id===identity?.id);if(!me){$('#root').innerHTML='<div class="wrap single"><section class="panel"><h2>'+ (identity?.id?'박터트리기':'참가자 등록') +'</h2><p>'+ (identity?.id?'참가 등록 완료 · 사회자 시작 대기 중':'기존 게임 QR코드에서 이름과 팀을 등록해 주세요.') +'</p></section></div>';return;}$('#root').innerHTML=`<div class="wrap single mobile-compact"><section class="panel mobile-panel"><div class="mobile-team-bar"><span class="mobile-team-name">${me.team}팀</span><span class="big mobile-pct" id="progress">0%</span></div><div class="progress"><div id="fill"></div></div><button class="btn tap mobile-tap-btn" id="tap" disabled aria-disabled="true">게임 시작 대기 중</button><div class="notice" id="notice">시작을 기다리는 중</div></section></div>`;const btn=$('#tap');btn.addEventListener('pointerdown',async e=>{if(btn.disabled)return;e.preventDefault();btn.classList.add('pressed');setTimeout(()=>btn.classList.remove('pressed'),90);navigator.vibrate?.(15);try{s=await api('click',identity);played=true;}catch(err){if(!err.message.includes('입력 간격'))$('#notice').textContent=err.message;}});}
async function act(action,rest={}){try{s=await api(action,{key,...rest});last=-1;renderHost();}catch(e){alert(e.message)}}
function sound(){try{const ctx=new(window.AudioContext||window.webkitAudioContext)(),osc=ctx.createOscillator(),gain=ctx.createGain();osc.connect(gain);gain.connect(ctx.destination);osc.frequency.setValueAtTime(520,ctx.currentTime);osc.frequency.exponentialRampToValueAtTime(1050,ctx.currentTime+.3);gain.gain.setValueAtTime(.13,ctx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.55);osc.start();osc.stop(ctx.currentTime+.55);}catch{}}
function frame(){if(!s){requestAnimationFrame(frame);return;}const now=Date.now()+offset,elapsed=Math.max(0,((s.phase==='ended'?s.endsAt:now)-s.startedAt)/1000),e=$('#elapsed');if(e)e.textContent=(s.phase==='waiting'?'0.0':elapsed.toFixed(1))+'초';const ranking=order();if(host){teams.forEach((t,i)=>{const v=pct(t),g=$('#g'+i),bar=$('#bar'+i);if(g){g.style.setProperty('--progress',v);g.classList.toggle('cracked',v>=60);g.classList.toggle('critical',v>=95);g.classList.toggle('burst',s.phase==='ended'&&s.winner===t);}if(bar)bar.style.width=v+'%';if($('#p'+i))$('#p'+i).textContent=v.toFixed(1)+'%';if($('#r'+i))$('#r'+i).textContent=(ranking.findIndex(r=>r.t===t)+1)+'위';});}else{const me=s.players.find(p=>p.id===identity?.id),v=me?pct(me.team):0;if($('#progress'))$('#progress').textContent=v.toFixed(1)+'%';if($('#fill'))$('#fill').style.width=v+'%';if($('#tap')){const ready=s.phase==='playing'||(s.phase==='countdown'&&now>=s.startedAt);$('#tap').disabled=!ready;$('#tap').setAttribute('aria-disabled',String(!ready));$('#tap').textContent=ready?'💥 터뜨려라! 💥':s.phase==='ended'?'경기 종료':'게임 시작 대기 중';}if($('#notice'))$('#notice').textContent=s.phase==='ended'?`${s.winner||'경기'} 팀 종료!`:s.phase==='waiting'?'사회자 시작 대기':'빠르게 연타하세요!';}
const overlay=$('#overlay');if(overlay){let html='';if(s.phase==='countdown'&&now<s.startedAt){const cn=Math.ceil((s.startedAt-now)/1000);html=`<div class="countdown">${cn}</div>`;if(host&&window._bakCd!==cn){window._bakCd=cn;window.parent?.ArcadeSFX?.countdown(cn);}}else if(host&&window._bakCd>0&&s.phase==='playing'){window._bakCd=0;window.parent?.ArcadeSFX?.countdown(0);}if(s.phase==='ended'&&s.winner&&now-s.endsAt<3000)html=`<div class="winner"><div class="confetti"></div><div>🏆 ${s.winner}팀 승리!<br>축하합니다!<small>🎊 대박! 승리를 축하합니다! 🎊</small><small>${ranking.map((r,i)=>`${i+1}위 ${r.t} ${r.score.toFixed(1)}점 · 초당 ${(s.clicks[r.t]/Math.max(1,(s.endsAt-s.startedAt)/1000)).toFixed(1)}회`).join(' · ')}</small></div></div><div class="flash"></div>`;if(overlay.dataset.content!==html){overlay.innerHTML=html;overlay.dataset.content=html;}if(s.phase==='ended'&&s.winner&&!burst){burst=true;if(s.settings.sound)sound();}if(s.phase==='waiting')burst=false;}requestAnimationFrame(frame);}
async function poll(){identity=JSON.parse(localStorage.getItem('arcade_player')||'null');try{const v=await api('state');offset=v.serverNow-Date.now();s=v;if(v.version!==last){last=v.version;if(host){if(!$('#g0'))renderHost();syncBakCrew();syncBakThrows();}else if(!$('#tap'))renderPlayer();}}catch(e){console.warn(e.message)}}
(async()=>{await poll();if(host)renderHost();else renderPlayer();requestAnimationFrame(frame);setInterval(poll,120);})();

// Participant countdown: synced to server time, without rebuilding the input buttons.
function playerCountdown(){
 if(host||!s)return;const start=(s.phase==='countdown' ? s.startedAt : 0);const now=Date.now()+offset;
 let el=document.getElementById('player-game-countdown');
 const show=s.phase==='countdown' && start>now;
 if(!show){if(el)el.remove();return;}
 if(!el){el=document.createElement('div');el.id='player-game-countdown';el.style.cssText='position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(4,18,39,.92);color:#fff;font:900 clamp(100px,30vw,220px) system-ui;pointer-events:auto;';document.body.appendChild(el);}
 el.textContent=String(Math.max(1,Math.ceil((start-now)/1000)));
}
setInterval(playerCountdown,60);
