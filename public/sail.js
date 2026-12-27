function friendColor(id){const text=String(id||'');let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;return (h>>>0)%18;}
let crewSig='';
function syncCrew(){
 if(!host||!state)return;
 const sig=teams.map(t=>(state.entrants||[]).filter(p=>p.team===t).map(p=>p.arcadeId||p.id).join(',')).join('|');
 if(sig===crewSig)return;
 crewSig=sig;
 teams.forEach((t,i)=>{
  const box=document.getElementById('crew'+i);
  if(!box)return;
  const members=(state.entrants||[]).filter(p=>p.team===t).slice(0,6);
  box.innerHTML=members.map(p=>`<div class="crew-unit"><img class="boat-crew-member" src="/rope_friend_${friendColor(p.arcadeId||p.id)}.png" alt="" draggable="false"><em class="crew-sweat">💦</em></div>`).join('');
 });
}
const $=s=>document.querySelector(s),teams=['재무','세무','내부'],colors=['#f05b64','#4c9ff7','#f4d34f'];const host=location.pathname==='/sail',key=new URLSearchParams(location.search).get('key')||'';let state=null,auth=JSON.parse(localStorage.getItem('sail_auth')||'null'),offset=0,feedback='',lastVersion=-1;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(path,data){const r=await fetch('/api/sail/'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error||'요청 오류');return j;}
function sailSvg(color){return `<svg viewBox="0 0 150 116" xmlns="http://www.w3.org/2000/svg"><path d="M72 6 L72 82" stroke="#f5e6d3" stroke-width="5" stroke-linecap="round"/><path d="M72 7 L96 14 L72 21 Z" fill="${color}"/><path d="M68 18 C28 34, 24 62, 66 77 Z" fill="${color}" stroke="#ffffffbb" stroke-width="2"/><path d="M68 18 C48 40, 48 60, 66 77" fill="none" stroke="#ffffff55" stroke-width="3"/><path d="M77 20 C118 38, 122 64, 77 77 Z" fill="#fffdf5" stroke="#ffffff" stroke-width="2"/><path d="M77 20 C98 42, 98 60, 77 77" fill="none" stroke="#e2ebf5" stroke-width="3"/><path d="M12 79 Q75 94 140 77 L122 103 Q75 114 26 101 Z" fill="#8b4f2b" stroke="#f0c896" stroke-width="3.5" stroke-linejoin="round"/><path d="M19 88 Q75 100 131 86" fill="none" stroke="${color}" stroke-width="4.5" stroke-linecap="round"/><circle cx="52" cy="95" r="4.5" fill="#9be8ff" stroke="#fff" stroke-width="1.8"/><circle cx="75" cy="97" r="4.5" fill="#9be8ff" stroke="#fff" stroke-width="1.8"/><circle cx="98" cy="95" r="4.5" fill="#9be8ff" stroke="#fff" stroke-width="1.8"/><path d="M16 106 Q46 113 72 108 T132 105" stroke="#bdf6ff" stroke-width="3.5" stroke-linecap="round" fill="none"/></svg>`;}
function order(){return teams.map((team,i)=>({team,i,d:state.distance[team]||0})).sort((a,b)=>b.d-a.d||a.i-b.i);}
function commonHeader(){return `<header class="top"><div><div class="eyebrow">OCEAN ARCADE · TEAM CHALLENGE</div><h1>⛵ 돛단배 레이스</h1></div><div class="stats"><div class="chip">경기 시간 <strong id="elapsed">0.0초</strong></div><div class="chip">목표 <strong>1,000m</strong></div></div></header>`;}
function hostRender(){crewSig='';const ranks=order();$('#root').innerHTML=`<div class="shell">${commonHeader()}<div class="ocean" id="ocean"><div class="sun"></div>${teams.map((t,i)=>`<div class="lane"><div class="lane-label">${t}팀</div><div class="distance" id="d${i}">1,000m 남음</div><div class="finish"></div><div class="boat" id="b${i}"><div class="wake"></div><div class="boat-crew" id="crew${i}"></div>${sailSvg(colors[i])}</div></div>`).join('')}<div id="overlay"></div></div><div class="rank" id="rank">${ranks.map((r,i)=>`<div>${i+1}위 ${r.team} · ${r.d.toFixed(1)}m</div>`).join('')}</div></div>`;syncCrew();
}
function playerRender(){if(!auth){$('#root').innerHTML=`<div class="shell">${commonHeader()}<section class="panel"><h2>레이스 참가</h2><form id="join"><input class="field" id="name" maxlength="16" placeholder="이름 또는 별명" required><select class="field" id="team">${teams.map(t=>`<option>${t}</option>`).join('')}</select><button class="btn" style="width:100%">참가하기</button></form></section></div>`;$('#join').onsubmit=async e=>{e.preventDefault();try{auth=await api('join',{name:$('#name').value,team:$('#team').value});localStorage.setItem('sail_auth',JSON.stringify(auth));playerRender();}catch(err){alert(err.message);}};return;}
$('#root').innerHTML=`<div class="shell mobile-compact"><section class="panel mobile-panel"><div class="eyebrow mobile-eyebrow">PERFECT 100 · GREAT 70 · GOOD 40</div><h2 class="mobile-sail-title">중앙 황금 구간 터치!</h2><div class="gauge"><div class="needle" id="needle"></div></div><div class="feedback" id="feedback"></div><button class="btn hit mobile-hit-btn" id="hit">⛵ 지금 전진!</button><p class="info mobile-status" id="status"></p></section></div>`;$('#hit').addEventListener('pointerdown',async e=>{e.preventDefault();navigator.vibrate?.(15);try{const j=await api('tap',auth);feedback=j.result;state=j.snapshot;$('#feedback').textContent=feedback+' · +'+j.gained.toFixed(1)+'m';$('#feedback').className='feedback '+(feedback==='PERFECT'?'gold':'blue');}catch(err){if(err.message!=='잠시 후 다시 눌러주세요.')$('#feedback').textContent=err.message;}});}
async function act(action,more={}){try{state=await api(action,{key,...more});hostRender();}catch(err){alert(err.message);}}
function animate(){if(!state)return;const now=Date.now()+offset;const elapsed=Math.max(0,(now-state.startedAt)/1000);const e=$('#elapsed');if(e)e.textContent=(state.phase==='waiting'?'0.0':elapsed.toFixed(1))+'초';if(host){teams.forEach((t,i)=>{const b=$('#b'+i),d=$('#d'+i);if(b){const lane=b.parentElement;const max=Math.max(0,lane.clientWidth-b.clientWidth-35);b.style.left=(max*Math.min(1,(state.distance[t]||0)/1000))+'px';}if(d)d.textContent=Math.max(0,1000-(state.distance[t]||0)).toFixed(1)+'m 남음';});const rank=$('#rank');if(rank)rank.innerHTML=order().map((r,i)=>`<div>${i===0?'👑 ':''}${i+1}위 ${r.team} · ${r.d.toFixed(1)}m</div>`).join('');}else{const needle=$('#needle');if(needle){const player=state.entrants.find(p=>p.id===auth?.id);const phase=((Math.max(0,(now-(player?.epoch||state.startedAt))/1000)*(player?.speed||1.25))%2+2)%2;needle.style.left=((phase<=1?phase:2-phase)*100)+'%';}const btn=$('#hit');if(btn)btn.disabled=state.phase!=='playing'&&!(state.phase==='countdown'&&now>=state.startedAt);const st=$('#status');if(st)st.textContent=state.phase==='ended'?`🏆 ${state.winner}팀 우승!`:state.phase==='waiting'?'사회자의 시작을 기다리는 중':state.phase==='countdown'?'잠시 후 출발!':'터치 간격 0.42초 · 정확하게 누르세요';}
const overlay=$('#overlay');if(overlay){let html='';if(state.phase==='countdown'&&now<state.startedAt){const cn=Math.ceil((state.startedAt-now)/1000);html=`<div class="overlay">${cn}</div>`;if(host&&window._sailCd!==cn){window._sailCd=cn;window.parent?.ArcadeSFX?.countdown(cn);}}else if(host&&window._sailCd>0&&state.phase==='playing'){window._sailCd=0;window.parent?.ArcadeSFX?.countdown(0);}if(state.phase==='ended')html=`<div class="overlay"><div class="confetti"></div><div class="winner">🏆 ${esc(state.winner)}팀 우승!<div style="font-size:28px">${order().map((r,i)=>`${i+1}위 ${r.team} ${r.d.toFixed(1)}m`).join(' · ')}</div></div></div>`;overlay.innerHTML=html;}const oc=$('#ocean');if(oc)oc.classList.toggle('rowing',state.phase==='playing');requestAnimationFrame(animate);}
async function poll(){try{const s=await api('state');offset=s.serverNow-Date.now();state=s;if(s.version!==lastVersion){lastVersion=s.version;if(host){
 if(!$('#ocean'))hostRender();
 syncCrew();
 if(s.phase==='playing'&&Array.isArray(s.events)){
  const lastAt=window._lastSailEvAt||0;
  let maxAt=lastAt;
  for(const ev of s.events){
   if(ev.at>lastAt){
    if(ev.at>maxAt)maxAt=ev.at;
    window.parent?.ArcadeSFX?.sailTap(ev.result);
   }
  }
  window._lastSailEvAt=maxAt;
 }else if(s.phase==='waiting'||s.phase==='countdown'){window._lastSailEvAt=0;}
}else if(!$('#needle'))playerRender();}}catch(e){console.warn(e.message);}}
(async()=>{await poll();if(!host){const old=JSON.parse(localStorage.getItem('arcade_player')||'null');if(old){try{auth=await api('sync',old);localStorage.setItem('sail_auth',JSON.stringify(auth));}catch(e){console.warn(e.message);}}playerRender();}requestAnimationFrame(animate);setInterval(poll,180);})();

// Participant countdown: synced to server time, without rebuilding the input buttons.
function playerCountdown(){
 if(host||!state)return;const start=(state.phase==='countdown' ? state.startedAt : 0);const now=Date.now()+offset;
 let el=document.getElementById('player-game-countdown');
 const show=state.phase==='countdown' && start>now;
 if(!show){if(el)el.remove();return;}
 if(!el){el=document.createElement('div');el.id='player-game-countdown';el.style.cssText='position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(4,18,39,.92);color:#fff;font:900 clamp(100px,30vw,220px) system-ui;pointer-events:auto;';document.body.appendChild(el);}
 el.textContent=String(Math.max(1,Math.ceil((start-now)/1000)));
}
setInterval(playerCountdown,60);
