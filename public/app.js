'use strict';
const $ = id => document.getElementById(id);
const qs = new URLSearchParams(location.search);
const isPlayer = location.pathname === '/play';
const key = qs.get('key');
const games = [
 {id:'tap',emoji:'<img class="art-icon" src="/icons/bak.svg" alt="">',title:'박터트리기',sub:'먼저 박을 터뜨리는 팀이 승리!',time:'결승까지',guide:'팀원 모두 빠르게 연타하여 박을 터뜨리세요.',video:'/videos/tap.webm',detail:['화면의 박을 최대한 빠르게 연타하세요.','팀원 전체의 연타 횟수가 합산됩니다.','가장 먼저 박을 터뜨리는 팀이 승리합니다!']},
 {id:'mole',emoji:'<img class="art-icon" src="/icons/mole.svg" alt="">',title:'두더지 잡기',sub:'두더지는 잡고! 💣함정은 피하세요!',time:'30초',guide:'두더지만 빠르게 터치! 빨간 💣함정은 절대 누르지 마세요.',video:'/videos/mole.webm',detail:['일반 두더지 +10점, 황금 두더지 +25점! (빠를수록 보너스)','빨간 💣함정 폭탄을 누르면 -20점 감점 & 콤보 초기화! 절대 누르지 마세요.','뒤로 갈수록 속도가 빨라지고 최대 4칸까지 동시에 등장합니다!']},
 {id:'bomb',emoji:'<img class="art-icon" src="/icons/bomb.svg" alt="">',title:'폭탄 해체',sub:'맞힐수록 빨라지는 무한 해체!',time:'무제한',guide:'매번 달라지는 힌트로 전선을 골라요. 한 번 틀리거나 시간이 지나면 끝!',video:'/videos/bomb.webm',detail:['글씨의 색깔에 속지 말고, 글자로 적힌 색상의 전선을 누르세요.','폭탄을 해체할수록 제한 시간이 점점 짧아집니다.','한 번이라도 틀리거나 시간이 초과되면 즉시 탈락합니다.']},
 {id:'relay',emoji:'🏃',title:'단체 이어달리기 : RELAY RACE',sub:'3개 팀 동시 출발 · 1,200m 릴레이',time:'약 1분',guide:'왼발과 오른발을 번갈아 눌러 달리세요.',video:'/videos/relay.webm',detail:['화면의 왼발과 오른발 버튼을 번갈아 빠르게 누르세요.','같은 발을 연속으로 누르면 속도가 줄어듭니다.','1,200m 결승선에 가장 먼저 도착하는 팀이 우승!']},
 {id:'rope',emoji:'<img class="art-icon" src="/icons/rope.svg" alt="">',title:'점프! 점프! 단체 줄넘기 챌린지',sub:'3개 팀이 순서대로 전원 PASS 도전!',time:'팀별 도전',guide:'중앙 초록색 PASS 구간에서 모두 함께 점프하세요.',video:'/videos/rope.webm',detail:['줄이 내려오는 타이밍에 맞춰 중앙 초록색 PASS 구간에서 점프!','팀원 전원이 타이밍을 맞춰야 성공합니다.']},
 {id:'sail',emoji:'⛵',title:'돛단배 레이스',sub:'3개 팀이 바다 위 1,000m 결승까지!',time:'결승까지',guide:'가운데 타이밍 게이지에 맞춰 터치하세요.',video:'/videos/sail.webm',detail:['왕복하는 화살표가 가운데 황금 구간에 올 때 터치하세요.','PERFECT(100) / GREAT(70) / GOOD(40)에 따라 배가 전진합니다.','1,000m 결승선에 가장 먼저 도달하는 팀이 승리합니다!']},
];
const COLOR_HEX={빨강:'#ff5664',노랑:'#ffdf40',보라:'#a66aff',초록:'#45d89a',파랑:'#54acff'};
const {towerPosition} = window.ArcadeMath;
function bombHintHtml(b){const text=b.hint||'';if(!b.hintWord||!text.includes(b.hintWord))return esc(text);const at=text.indexOf(b.hintWord);return esc(text.slice(0,at))+`<span class="bomb-hint-color" style="color:${COLOR_HEX[b.hintInk]||'inherit'}">${esc(b.hintWord)}</span>`+esc(text.slice(at+b.hintWord.length));}

// --- Sound Effects & Arcade BGM Engine (Web Audio API, 0 latency) ---
let soundOn=true, bgmOn=true, masterVol=Number(localStorage.getItem('arcade_vol')??0.7), audioCtx=null;
if(!Number.isFinite(masterVol)||masterVol<0||masterVol>1)masterVol=0.7;

const BGM_TRACKS=['/audio/track1.mp3','/audio/track2.mp3','/audio/track3.mp3','/audio/track4.mp3','/audio/track5.mp3'];
const BGM_DUCK_RATIO=0.25; // 게임 진행 중 배경음악 음량 비율 (25%)
let playlistAudio=null, playlistIdx=0, playlistStarted=false, bgmFadeRaf=null, lastBgmDuck=null;

function getPlaylistAudio(){
 if(isPlayer)return null;
 if(!playlistAudio){
  playlistAudio=new Audio(BGM_TRACKS[playlistIdx]);
  playlistAudio.preload='auto';
  playlistAudio.volume=masterVol;
  playlistAudio.addEventListener('ended',()=>{
   playlistIdx=(playlistIdx+1)%BGM_TRACKS.length;
   playlistAudio.src=BGM_TRACKS[playlistIdx];
   playlistAudio.volume=targetBgmVol();
   if(bgmOn&&playlistStarted)playlistAudio.play().catch(()=>{});
  });
 }
 return playlistAudio;
}
let guideOpen=false;
function targetBgmVol(){
 const ducked=state?.phase==='playing'||guideOpen;
 return Math.max(0,Math.min(1,masterVol*(ducked?BGM_DUCK_RATIO:1)));
}
function fadeBgmTo(target,duration=1000){
 if(!playlistAudio)return;
 if(bgmFadeRaf)cancelAnimationFrame(bgmFadeRaf);
 const startVol=playlistAudio.volume;
 const startTime=performance.now();
 const step=now=>{
  const t=Math.min(1,(now-startTime)/duration);
  playlistAudio.volume=Math.max(0,Math.min(1,startVol+(target-startVol)*t));
  if(t<1)bgmFadeRaf=requestAnimationFrame(step);
  else bgmFadeRaf=null;
 };
 bgmFadeRaf=requestAnimationFrame(step);
}
function applyMasterVolume(){
 if(bgmFadeRaf){cancelAnimationFrame(bgmFadeRaf);bgmFadeRaf=null;}
 if(playlistAudio)playlistAudio.volume=targetBgmVol();
}
function tryPlayPlaylist(){
 const aud=getPlaylistAudio();
 if(!aud||!bgmOn||!playlistStarted)return;
 if(aud.paused){
  aud.volume=targetBgmVol();
  aud.play().catch(()=>{});
 }
}
if(!isPlayer){
 const unlockBgm=()=>{ensureAudio();tryPlayPlaylist();};
 document.addEventListener('pointerdown',unlockBgm);
 document.addEventListener('keydown',unlockBgm);
}
const sfxThrottle={};
function ensureAudio(){
 if(isPlayer)return null;
 try{
  if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();
  if(audioCtx.state==='suspended')audioCtx.resume();
  return audioCtx;
 }catch{return null;}
}
function playTone(freq,dur,type='sine',vol=0.12,delay=0,slideTo=null,force=false){
 if((!soundOn&&!force)||isPlayer)return;
 const ctx=ensureAudio();if(!ctx)return;
 try{
  const t0=ctx.currentTime+delay;
  const osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type=type;osc.frequency.setValueAtTime(freq,t0);
  if(slideTo)osc.frequency.exponentialRampToValueAtTime(Math.max(40,slideTo),t0+dur);
  gain.gain.setValueAtTime(Math.max(0.0001,vol*masterVol),t0);
  gain.gain.exponentialRampToValueAtTime(0.0008,t0+dur);
  osc.connect(gain);gain.connect(ctx.destination);
  osc.start(t0);osc.stop(t0+dur+0.01);
 }catch{}
}
function canPlay(tag,ms){
 const now=Date.now();
 if(now-(sfxThrottle[tag]||0)<ms)return false;
 sfxThrottle[tag]=now;return true;
}
function sfxStart(){playTone(523,0.12,'triangle',0.14,0);playTone(659,0.12,'triangle',0.14,0.11);playTone(784,0.22,'triangle',0.16,0.22);}
function sfxEnd(){playTone(523,0.14,'sine',0.14,0);playTone(659,0.14,'sine',0.14,0.12);playTone(784,0.14,'sine',0.14,0.24);playTone(1046,0.4,'sine',0.16,0.36);}

function syncBgm(){
 if(isPlayer)return;
 const hasPlayer=(state?.players?.length||0)>=1;
 if(hasPlayer&&!playlistStarted)playlistStarted=true;
 const aud=getPlaylistAudio();
 if(!aud)return;
 if(!bgmOn||!playlistStarted){
  if(bgmFadeRaf){cancelAnimationFrame(bgmFadeRaf);bgmFadeRaf=null;}
  if(!aud.paused)aud.pause();
  return;
 }
 const ducked=state?.phase==='playing'||guideOpen;
 if(aud.paused){
  aud.volume=targetBgmVol();
  aud.play().catch(()=>{});
  lastBgmDuck=ducked;
 }else if(lastBgmDuck!==ducked){
  lastBgmDuck=ducked;
  fadeBgmTo(targetBgmVol(),1000);
 }
}

window.ArcadeSFX={
 countdown(n){
  if(n>0)playTone(587,0.13,'triangle',0.16,0,540);
  else{playTone(880,0.12,'triangle',0.18,0);playTone(1175,0.26,'triangle',0.18,0.09);}
 },
 bakThrow(){
  if(!canPlay('bak',70))return;
  const f=280+Math.random()*130;
  playTone(f,0.065,'triangle',0.11,0,f*1.7);
 },
 ropeJump(pass){
  if(!canPlay(pass?'ropeP':'ropeF',65))return;
  if(pass)playTone(460,0.13,'triangle',0.13,0,820);
  else playTone(240,0.24,'sawtooth',0.11,0,95);
 },
 relayStep(){
  if(!canPlay('relayS',95))return;
  const f=300+Math.random()*70;
  playTone(f,0.045,'triangle',0.08,0,170);
 },
 relayBaton(){
  if(!canPlay('relayB',200))return;
  playTone(659,0.09,'triangle',0.14,0);
  playTone(880,0.09,'triangle',0.14,0.08);
  playTone(1046,0.16,'triangle',0.15,0.16);
 },
 sailTap(res){
  if(!canPlay('sail',75))return;
  if(res==='PERFECT'){playTone(880,0.13,'triangle',0.13,0);playTone(1108,0.15,'triangle',0.12,0.05);}
  else if(res==='GREAT')playTone(659,0.11,'triangle',0.11,0,740);
  else if(res==='GOOD')playTone(440,0.08,'sine',0.09,0,520);
  else playTone(180,0.1,'sawtooth',0.07,0,120);
 },
 reactPop(){
  if(!canPlay('react',130))return;
  playTone(520,0.06,'sine',0.05,0,780);
 }
};

// --- Team Overall Scoreboard (stored in localStorage for host) ---
let teamPoints=JSON.parse(localStorage.getItem('arcade_team_pts')||'{"재무":0,"세무":0,"내부":0}');
function saveTeamPoints(){localStorage.setItem('arcade_team_pts',JSON.stringify(teamPoints));}
function openScoreboardModal(){
 document.getElementById('score-modal')?.remove();
 const modal=document.createElement('div');
 modal.id='score-modal';modal.className='guide-modal';
 const renderInner=()=>{
  const list=['재무','세무','내부'].map(t=>({team:t,pts:teamPoints[t]||0})).sort((a,b)=>b.pts-a.pts);
  modal.innerHTML=`<div class="guide-box" style="width:min(620px,94vw)"><div class="guide-head"><h2>🏆 팀별 종합 스코어보드</h2><button class="btn secondary" id="close-score">✕ 닫기</button></div><div class="team-score-list">${list.map((r,i)=>`<div class="team-score-row"><div class="ts-rank">${i===0?'🥇':i===1?'🥈':'🥉'} ${r.team}팀</div><div class="ts-stars">${'★'.repeat(Math.min(10,r.pts))||'<span style="opacity:.4">0점</span>'} <b>${r.pts}점</b></div><div class="ts-btns"><button class="btn secondary" data-pt-team="${r.team}" data-pt-delta="-1">-1</button><button class="btn" data-pt-team="${r.team}" data-pt-delta="1">+1</button></div></div>`).join('')}</div><div style="margin-top:16px;text-align:right"><button class="btn danger" id="reset-team-pts">점수 초기화</button></div></div>`;
  modal.querySelector('#close-score')?.addEventListener('click',()=>modal.remove());
  modal.querySelector('#reset-team-pts')?.addEventListener('click',()=>{if(confirm('팀 종합 점수를 초기화할까요?')){teamPoints={재무:0,세무:0,내부:0};saveTeamPoints();renderInner();}});
  modal.querySelectorAll('[data-pt-team]').forEach(b=>b.addEventListener('click',()=>{
   const t=b.dataset.ptTeam,d=Number(b.dataset.ptDelta);
   teamPoints[t]=Math.max(0,(teamPoints[t]||0)+d);saveTeamPoints();renderInner();
  }));
 };
 renderInner();
 modal.addEventListener('click',e=>{if(e.target===modal)modal.remove();});
 document.body.appendChild(modal);
}

// --- Wake Lock for Player Smartphones (prevent screen sleep) ---
let wakeLock=null;
async function requestWakeLock(){
 if(!isPlayer||!('wakeLock' in navigator))return;
 try{wakeLock=await navigator.wakeLock.request('screen');}catch{}
}
if(isPlayer){
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')requestWakeLock();});
 document.addEventListener('pointerdown',()=>{if(!wakeLock)requestWakeLock();},{once:true});
}


function spawnReaction(emoji, name){
 if(isPlayer)return;window.ArcadeSFX?.reactPop();
 let layer=document.getElementById('reaction-layer');
 if(!layer){layer=document.createElement('div');layer.id='reaction-layer';layer.className='reaction-layer';document.body.appendChild(layer);}
 if(layer.children.length>24)return;
 const el=document.createElement('div');
 el.className='float-react';
 el.style.left=(12+Math.random()*76).toFixed(1)+'%';
 el.innerHTML=`<span class="fr-emoji">${esc(emoji)}</span><span class="fr-name">${esc(name)}</span>`;
 layer.appendChild(el);
 setTimeout(()=>el.remove(),2300);
}
async function sendReact(emoji){
 if(!identity)return;
 navigator.vibrate?.(12);
 try{await api('/api/react',{...identity,emoji});}catch{}
}

let marbleFrame=null;
let state=null, config=null, me=null, identity=null, busy=false, lastGame='', toastTimer=null, clockTimer=null, refreshTimer=null, bounce=0, lemonHeld=false, lemonPending=null;
let serverOffset=0, showLobby=true;
const serverNow=()=>Date.now()+serverOffset;
function syncOffset(st){if(st&&typeof st.serverNow==='number')serverOffset=st.serverNow-Date.now();}
function friendColor(id){const text=String(id||'');let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;return (h>>>0)%18;}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const remaining=()=>{
  if(!state || state.phase!=='playing')return 0;

  if(state.game==='mole'){
    return Math.max(
      0,
      Math.ceil((state.endsAt-serverNow())/1000)
    );
  }

  return state.endsAt
    ? Math.max(
        0,
        Math.ceil(
          (state.endsAt-Math.max(serverNow(),state.countdownUntil||0))/1000
        )
      )
    : '∞';
};
const rankHtml=(list=state?.players||[],max=5)=>{const topScore=Math.max(1,...list.map(p=>p.score||0));return list.slice(0,max).map((p,i)=>{const rank=list.findIndex(q=>q.score===p.score)+1;const tied=list.filter(q=>q.score===p.score).length>1;const medal=rank===1?'🥇 ':rank===2?'🥈 ':rank===3?'🥉 ':'';const pct=Math.max(4,Math.round((p.score/topScore)*100));return `<div class="rank rank-bar-item"><div class="rank-bar-fill" style="width:${pct}%"></div><span class="rank-left">${medal}${tied?'공동 ':''}${rank}위 ${esc(p.name)}</span><b class="rank-right">${p.score.toLocaleString()}점</b></div>`;}).join('')||'<p class="tiny">아직 점수가 없어요.</p>';};
function toast(message){const t=$('toast');t.textContent=message;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2500);}
async function api(url,body){const init=body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{};const r=await fetch(url,init);const data=await r.json();if(!r.ok)throw Error(data.error||'요청에 실패했습니다.');return data;}
function titleBlock(title,desc){return `<div class="hero"><div class="eyebrow">✦ THE MINI GAME COLLECTION ✦</div><h1>${title}</h1><p>${desc}</p></div>`;}
function updateClock(){for(const el of document.querySelectorAll('[data-clock]'))el.textContent=remaining()==='∞'?'무제한':remaining()+'초';}
function setConnection(ok){$('connection').textContent=ok?'실시간 연결':'연결 확인 중';$('connection').classList.toggle('online',ok);}
function tileHtml(g,i){const shortName={tap:'박터트리기',relay:'단체 이어달리기',rope:'단체 줄넘기',sail:'돛단배 레이스',mole:'두더지 잡기',bomb:'폭탄 해체'}[g.id]||g.title;return `<button class="game-tile text-only-tile ${state.game===g.id?'active':''}" data-select="${g.id}" ${state.phase==='playing'?'disabled title="진행 중에는 변경할 수 없습니다"':''} aria-pressed="${state.game===g.id}"><span class="tile-name">${shortName}</span></button>`;}
function hostLemon(){return `<div class="host-lemon"><div class="eyebrow">LEMON CHALLENGE · LIVE</div><h2>레몬 짜기</h2><div class="lemon-tanks">${state.players.map(p=>`<div class="lemon-column"><div class="lemon-tank-meta"><b data-lemon-score="${p.id}">${p.score}점</b></div><div class="lemon-tank" data-lemon-tank="${p.id}"><div class="lemon-liquid"></div><div class="lemon-mark"></div></div><div class="lemon-label">${esc(p.name)}</div></div>`).join('')||'<p>참가자 입장 대기 중</p>'}</div></div>`;}
// Keep gauge DOM nodes mounted during broadcasts to avoid projector flicker.
function syncHostLemonScores(){if(isPlayer||state?.game!=='lemon')return;
 for(const p of state.players){const label=document.querySelector(`[data-lemon-score="${p.id}"]`);if(label)label.textContent=p.score+'점';}
}
function hostTower(){return `<div class="host-tower"><div class="eyebrow">탑 쌓기 · 같은 크기의 블록을 어긋나지 않게 쌓기</div><h2>가장 높이 쌓은 분은?</h2><div class="tower-lanes">${state.players.map(p=>`<div class="tower-lane"><b>${p.level}층</b><div class="tower-lane-well">${(p.blocks||[]).slice(-9).map((b,i,arr)=>`<span class="tower-lane-block" style="left:${(b.x/.64*50).toFixed(1)}%;bottom:${i*19}px;background:hsl(${215+i*17},80%,64%)"></span>`).join('')}</div><small>${esc(p.name)}</small></div>`).join('')}</div></div>`;}
function hostBomb(){const total=state.players.length,alive=state.players.filter(p=>!p.bombDead).length;return `<div class="host-bomb"><div class="bomb-survivor-bar"><span>💣 무한 폭탄 해체</span><strong class="survivor-count">생존 ${alive} / ${total}명</strong></div><div class="bomb-scoreboard">${state.players.map(p=>`<div class="bomb-player ${p.bombDead?'is-dead':''}"><strong>${esc(p.name)}</strong><span>${p.defused}개 해체</span><b class="${p.bombDead?'bomb-dead':'bomb-live'}">${p.bombDead?'✖ 탈락':'● 생존'}</b></div>`).join('')}</div></div>`;}
function marbleStage(){
 const entrants=state.marbleEntrants||[],eligible=state.marbleEligible||[],remaining=eligible.filter(p=>!(state.marbleDrawn||[]).includes(p.id));
 const finished=state.phase==='ended',winner=state.marbleWinner;
 return `<div class="marble-stage"><div class="eyebrow">MARBLE ROULETTE · LUCKY DRAW</div><h2>🎱 마블룰렛 <span class="glow">${state.phase==='playing'?'구슬 레이스!':finished?'추첨 완료':'최종 행운의 추첨'}</span></h2><p class="marble-rule">연타왕 제외 · 두더지/탑/폭탄/레몬 게임의 공동 1등까지 제외 · 중복 당첨 제외</p><div class="marble-info"><span>추첨 자격 ${eligible.length}명</span><span>이번 회차 ${entrants.length}명</span><span>남은 인원 ${remaining.length}명</span></div>
 ${state.phase==='waiting'?`<p class="marble-guide">${eligible.length?'추첨 시작을 누르면 대상자 중 한 명이 무작위로 선정됩니다.':'앞선 4개 게임을 종료하면 추첨할 수 있습니다.'}</p>`:''}
 <div class="marble-board"><canvas id="marble-canvas" width="920" height="490" role="img" aria-label="핀과 갈림길을 따라 구슬이 움직이는 마블룰렛"></canvas></div>
 ${finished&&winner?`<div class="marble-winner">🎉 당첨! <strong>${esc(winner.name)}</strong> 🎉</div>`:state.phase==='playing'?'<p class="marble-guide">누구의 구슬이 끝까지 내려올까요?</p>':''}
 <div class="marble-entry-list">${(entrants.length?entrants:remaining).map((p,i)=>`<span style="--marble-hue:${i*57%360}">${esc(p.name)}</span>`).join('')||'<span>대상자 없음</span>'}</div></div>`;
}
const MOLE_STAGE_LABEL={1:'LV.1 워밍업',2:'LV.2 💣함정 주의',3:'LV.3 ⚡스피드업',4:'LV.4 🔥피버!'};
function moleHoleHtml(target){
 if(!target)return '·';
 if(target.kind==='trap')return '<img src="/icons/bomb.svg" alt="누르지 마세요"><span class="trap-x">✕</span>';
 return `<img src="/icons/mole.svg" alt="${target.kind==='gold'?'황금 두더지':'두더지'}">`;
}
function showMoleFeedback(fb){
 if(!fb||!fb.at||window._lastMoleFbAt===fb.at)return;
 window._lastMoleFbAt=fb.at;
 const board=document.querySelector('.moles');
 const holeEl=document.querySelector(`[data-hole="${fb.hole}"]`);
 if(fb.type==='trap'){
  navigator.vibrate?.([60,40,80]);
  if(board){board.classList.remove('mole-hit-trap');void board.offsetWidth;board.classList.add('mole-hit-trap');}
 }
 if(holeEl){
  const pop=document.createElement('span');
  pop.className='mole-pop '+(fb.type==='trap'?'trap':fb.type==='gold'?'gold':'normal');
  pop.textContent=fb.type==='trap'?'💥 -20':`+${fb.delta}`;
  holeEl.appendChild(pop);
  setTimeout(()=>pop.remove(),520);
 }
}
function syncPlayerMoles(){
 if(!me||state?.game!=='mole')return;
 const holes=me.mole.holes||[];
 document.querySelectorAll('[data-hole]').forEach(el=>{
  const target=holes.find(h=>h.hole===Number(el.dataset.hole));
  const nextId=target?String(target.id):'';
  if(el.dataset.targetId!==nextId){
   el.classList.toggle('hot',!!target&&target.kind!=='trap');
   el.classList.toggle('gold-mole',target?.kind==='gold');
   el.classList.toggle('trap-mole',target?.kind==='trap');
   el.dataset.targetId=nextId;
   const keepPop=el.querySelector('.mole-pop');
   el.innerHTML=moleHoleHtml(target);
   if(keepPop)el.appendChild(keepPop);
  }
 });
 const score=document.querySelector('.score-big');if(score)score.textContent='★ '+me.score;
 const combo=$('mole-combo');if(combo)combo.textContent=`${me.mole.combo||0} 콤보`;
 const st=$('mole-stage');
 const lv=me.mole.level||1;
 if(st){st.className=`stage-pill lv-${lv}`;st.textContent=MOLE_STAGE_LABEL[lv]||`LV.${lv}`;}
 showMoleFeedback(me.mole.lastFeedback);
}
function marbleDraw(){
 const canvas=$('marble-canvas');if(!canvas)return;
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const w=canvas.width,h=canvas.height,entrants=state.marbleEntrants?.length?state.marbleEntrants:state.marbleEligible||[];
 const now=Date.now(),active=state.phase==='playing',ended=state.phase==='ended',seconds=state.startedAt?(Math.max(0,now-state.startedAt)/1000):0;
 ctx.clearRect(0,0,w,h);ctx.fillStyle='#050e1b';ctx.fillRect(0,0,w,h);
 ctx.strokeStyle='#2ffce7';ctx.shadowColor='#2dfddd';ctx.shadowBlur=17;ctx.lineWidth=7;ctx.lineCap='round';
 const rail=(pts)=>{ctx.beginPath();ctx.moveTo(...pts[0]);for(const [x,y] of pts.slice(1))ctx.lineTo(x,y);ctx.stroke();};
 rail([[12,0],[12,487],[908,487],[908,0]]);
 rail([[35,26],[355,145],[355,195],[460,265],[460,485]]);
 rail([[885,26],[565,145],[565,195],[460,265]]);
 rail([[35,220],[248,275],[355,335],[460,400]]);
 rail([[885,220],[672,275],[565,335],[460,400]]);
 ctx.shadowBlur=0;
 const dots=[];for(let row=0;row<5;row++)for(let col=0;col<8;col++)dots.push([110+col*100+(row%2)*49,80+row*67]);
 for(const [x,y] of dots){ctx.beginPath();ctx.fillStyle='#37fae7';ctx.shadowColor='#4effec';ctx.shadowBlur=9;ctx.arc(x,y,3.4,0,2*Math.PI);ctx.fill();}
 ctx.shadowBlur=0;
 const cap=Math.max(1,entrants.length),cols=Math.min(18,cap),speed=Math.min(1,seconds/10.8);
 entrants.forEach((p,i)=>{
  const baseX=76+(i%cols)*(768/Math.max(1,cols-1));
  const delay=(i%7)*.16,progress=Math.max(0,Math.min(1,(speed-delay*.1)/(1-delay*.1)));
  const wave=Math.sin(progress*23+i*2.13)*Math.min(54,progress*75);
  const isWinner=state.marbleWinner?.id===p.id;const destination=isWinner?460:60+(i%cols)*(800/Math.max(1,cols-1));
  const x=baseX+(destination-baseX)*Math.max(0,(progress-.26)/.74)+wave*(1-progress);
  const y=35+progress*420+Math.sin(progress*32+i)*5;
  const hue=(i*57)%360;
  if(ended&&state.marbleWinner?.id!==p.id){ctx.globalAlpha=.26;}
  ctx.beginPath();ctx.arc(Math.max(35,Math.min(885,x)),Math.min(454,y),Math.max(8,13-cols*.13),0,Math.PI*2);
  ctx.fillStyle=`hsl(${hue} 94% 72%)`;ctx.shadowColor=`hsl(${hue} 95% 60%)`;ctx.shadowBlur=19;ctx.fill();ctx.shadowBlur=0;ctx.globalAlpha=1;
 });
 if(ended&&state.marbleWinner){
  ctx.fillStyle='#ffe27c';ctx.font='bold 28px sans-serif';ctx.textAlign='center';ctx.shadowColor='#ffc040';ctx.shadowBlur=15;
  ctx.fillText('🏆 '+state.marbleWinner.name+' 당첨!',460,452);ctx.shadowBlur=0;
 }
 if(!entrants.length){ctx.fillStyle='#9bb4c6';ctx.font='24px sans-serif';ctx.textAlign='center';ctx.fillText('추첨 대기 중',460,235);}
}
function scheduleMarble(){if(marbleFrame!==null)cancelAnimationFrame(marbleFrame);marbleFrame=null;if(!$('marble-canvas'))return;const draw=()=>{marbleDraw();if($('marble-canvas'))marbleFrame=requestAnimationFrame(draw);else marbleFrame=null;};draw();}
function hostLobby(){
 const teams=['재무','세무','내부'];
 const groups=teams.map(t=>{
  const members=(state.players||[]).filter(p=>p.team===t);
  return `<div class="lobby-wait-team"><div class="lobby-wait-title">${t}팀 · ${members.length}명 대기</div><div class="lobby-wait-people">${members.map(p=>`<div class="lobby-friend"><span class="lobby-name">${esc(p.name)}</span><div class="lobby-body"><img src="/rope_friend_${friendColor(p.id)}.png" alt="" draggable="false"></div></div>`).join('')||'<span class="lobby-wait-empty">접속 대기 중</span>'}</div></div>`;
 }).join('');
 return `<div class="lobby-wait-board"><div class="lobby-wait-heading">참가자 대기실 · 접속 순서대로 입장 (${(state.players||[]).length} / ${state.limit}명)</div>${groups}</div>`;
}
function hostStage(){if(state.game==='marble')return marbleStage();const g=games.find(g=>g.id===state.game);if(state.phase==='waiting')return `<div class="stage-icon">${g.emoji}</div><h2>준비 완료! 시작해 볼까요?</h2><p>${g.guide}</p><div class="visual-row"><span class="visual-chip">${g.time}</span><span class="visual-chip">${state.players.length} / ${state.limit}명</span><span class="visual-chip">ROUND ${state.round+1}</span></div>`;
 if(state.phase==='playing' && state.game==='lemon')return hostLemon();
 if(state.phase==='playing' && state.game==='tower')return hostTower();
 if(state.phase==='playing' && state.game==='bomb')return hostBomb();
 if(state.phase==='playing')return `<div class="host-stage-game"><div class="eyebrow">ROUND ${state.round} · NOW PLAYING</div><div class="stage-icon">${g.emoji}</div><h2>${g.title} <span class="glow">진행 중!</span></h2><div class="timer" data-clock>${remaining()}초</div><div class="subhead">각자 스마트폰에서 플레이해 주세요</div><div class="rankings">${rankHtml()}</div></div>`;
 return `<div class="stage-icon">★</div><h2>라운드 결과 발표!</h2><p>${g.title} · ROUND ${state.round}</p><div class="rankings">${rankHtml(state.players,8)}</div>`;}
function hostControls(){return `<button class="btn" data-admin="start" ${state.phase==='playing'?'disabled':''}>${state.phase==='ended'?'다시 시작':'▶ 게임 시작'}</button><button class="btn secondary" id="toggle-lobby">${showLobby?'🎮 게임 화면':'🏠 대기실'}</button><button class="btn secondary" id="open-guide">📖 게임 방법</button><button class="btn secondary" id="open-qr">📱 참가 QR (${state.players.length}/${state.limit})</button><button class="btn secondary" data-admin="finish" ${state.phase!=='playing'?'disabled':''}>종료하기</button><button class="btn secondary" id="open-score">🏆 종합 순위</button><button class="btn secondary" id="toggle-sound">${soundOn?'🔊 효과음 켬':'🔇 효과음 끔'}</button><button class="btn secondary" id="toggle-bgm">${bgmOn?'🎵 BGM 켬':'🔇 BGM 끔'}</button><div class="vol-control" title="전체 음량 조절"><span>🔉</span><input type="range" id="vol-slider" min="0" max="100" value="${Math.round(masterVol*100)}" aria-label="음량 조절"><b id="vol-val">${Math.round(masterVol*100)}%</b></div><button class="btn secondary" id="fullscreen">전체 화면</button>`;}

function guideSailSvg(color){
 return `<svg viewBox="0 0 150 116" xmlns="http://www.w3.org/2000/svg"><path d="M72 6 L72 82" stroke="#f5e6d3" stroke-width="5" stroke-linecap="round"/><path d="M72 7 L96 14 L72 21 Z" fill="${color}"/><path d="M68 18 C28 34, 24 62, 66 77 Z" fill="${color}" stroke="#ffffffbb" stroke-width="2"/><path d="M77 20 C118 38, 122 64, 77 77 Z" fill="#fffdf5" stroke="#ffffff" stroke-width="2"/><path d="M12 79 Q75 94 140 77 L122 103 Q75 114 26 101 Z" fill="#8b4f2b" stroke="#f0c896" stroke-width="3.5" stroke-linejoin="round"/><path d="M19 88 Q75 100 131 86" fill="none" stroke="${color}" stroke-width="4.5" stroke-linecap="round"/><circle cx="52" cy="95" r="4.5" fill="#9be8ff" stroke="#fff" stroke-width="1.8"/><circle cx="75" cy="97" r="4.5" fill="#9be8ff" stroke="#fff" stroke-width="1.8"/><circle cx="98" cy="95" r="4.5" fill="#9be8ff" stroke="#fff" stroke-width="1.8"/></svg>`;
}
function mountGuideDemo(gameId, box){
 const timers=[], rafs=[];
 let alive=true;
 const addInt=(fn,ms)=>{const id=setInterval(()=>{if(alive)fn();},ms);timers.push(['i',id]);return id;};
 const addTo=(fn,ms)=>{const id=setTimeout(()=>{if(alive)fn();},ms);timers.push(['t',id]);return id;};
 const addRaf=fn=>{const loop=now=>{if(!alive)return;fn(now);const id=requestAnimationFrame(loop);rafs.push(id);};const id=requestAnimationFrame(loop);rafs.push(id);};
 const cleanup=()=>{
  alive=false;
  timers.forEach(([k,id])=>k==='i'?clearInterval(id):clearTimeout(id));
  rafs.forEach(id=>cancelAnimationFrame(id));
 };
 const pulseBtn=(el,ms=130)=>{
  if(!el)return;
  el.classList.add('gd-pressed');
  const ring=document.createElement('span');
  ring.className='gd-tap-ring';
  el.appendChild(ring);
  addTo(()=>{el.classList.remove('gd-pressed');ring.remove();},ms);
 };

 // 1) 박터트리기
 if(gameId==='tap'){
  const tms=[{n:'재무팀',c:'#fa5966',f:[0,3]},{n:'세무팀',c:'#62a9fa',f:[5,8]},{n:'내부팀',c:'#ffdb60',f:[11,14]}];
  box.innerHTML=`<div class="gd-grid">
   <div class="gd-pane gd-host"><div class="gd-label">🖥️ 사회자 화면</div><div class="gd-bak-teams">${tms.map((t,i)=>`<div class="gd-bak-col" style="--c:${t.c}"><div class="gd-bak-tname">${t.n}</div><div class="gd-bak-arena"><div class="gd-bak-balls" data-gb="${i}"></div><div class="gd-gourd" data-gg="${i}"><div class="gd-crack"></div></div><div class="gd-bak-crew">${t.f.map(fi=>`<div class="gd-mini-char" data-gc="${i}"><img src="/rope_friend_${fi}.png" alt=""><em class="gd-sweat">💦</em></div>`).join('')}</div></div><div class="gd-bar"><div data-gp="${i}"></div></div><div class="gd-bak-pct" data-gt="${i}">0%</div></div>`).join('')}</div><div class="gd-win-banner" data-gwin style="display:none">🏆 재무팀 승리!</div></div>
   <div class="gd-pane gd-phone"><div class="gd-label">📱 내 스마트폰</div><div class="gd-phone-body"><div class="gd-phone-top"><b style="color:#ffdf7a">재무팀</b><b data-gpp>0%</b></div><div class="gd-bar"><div data-gpf></div></div><button type="button" class="gd-big-btn gd-gold-btn" data-gbtn>💥 터뜨려라! 💥</button><div class="gd-phone-tip">손가락으로 빠르게 연타!</div></div></div>
  </div>`;
  let vals=[18,12,10], won=false, tick=0;
  const sync=()=>{
   vals.forEach((v,i)=>{
    const g=box.querySelector(`[data-gg="${i}"]`),p=box.querySelector(`[data-gp="${i}"]`),t=box.querySelector(`[data-gt="${i}"]`);
    if(g){g.style.setProperty('--p',v);g.classList.toggle('cracked',v>=60);g.classList.toggle('burst',v>=100);}
    if(p)p.style.width=Math.min(100,v)+'%';
    if(t)t.textContent=Math.min(100,Math.round(v))+'%';
   });
   const pp=box.querySelector('[data-gpp]'),pf=box.querySelector('[data-gpf]');
   if(pp)pp.textContent=Math.min(100,Math.round(vals[0]))+'%';
   if(pf)pf.style.width=Math.min(100,vals[0])+'%';
  };
  const throwBall=(ti)=>{
   const layer=box.querySelector(`[data-gb="${ti}"]`);
   const chars=box.querySelectorAll(`[data-gc="${ti}"]`);
   const ch=chars[tick%chars.length];
   if(ch){ch.classList.remove('hop');void ch.offsetWidth;ch.classList.add('hop');}
   if(layer&&layer.children.length<6){
    const b=document.createElement('span');
    b.className='gd-ball';
    b.style.background=tms[ti].c;
    b.style.left=(tick%2===0?'35%':'65%');
    layer.appendChild(b);
    addTo(()=>b.remove(),380);
   }
  };
  sync();
  addInt(()=>{
   if(won)return;
   tick++;
   pulseBtn(box.querySelector('[data-gbtn]'),120);
   throwBall(0);
   if(tick%2===0)throwBall(1);
   if(tick%3===0)throwBall(2);
   vals[0]=Math.min(100,vals[0]+7.5);
   vals[1]=Math.min(92,vals[1]+4.8);
   vals[2]=Math.min(86,vals[2]+3.6);
   sync();
   if(vals[0]>=100){
    won=true;
    const wb=box.querySelector('[data-gwin]');
    if(wb)wb.style.display='grid';
    addTo(()=>{vals=[15,10,8];won=false;if(wb)wb.style.display='none';sync();},1500);
   }
  },240);
  return cleanup;
 }

 // 2) 두더지 잡기
 if(gameId==='mole'){
  box.innerHTML=`<div class="gd-grid">
   <div class="gd-pane gd-host"><div class="gd-label">🖥️ 사회자 화면</div><div class="gd-mole-host"><div class="gd-mole-clock">⏱ <span data-mc>18초</span></div><div class="gd-rank-list" data-mr></div></div></div>
   <div class="gd-pane gd-phone"><div class="gd-label">📱 내 스마트폰</div><div class="gd-phone-body"><div class="gd-phone-top"><span class="gd-pill-mint" data-mstage>LV.2 💣함정 주의</span><b style="color:#ffd968" data-mscore>★ 80</b></div><div class="gd-moles">${Array.from({length:9},(_,i)=>`<div class="gd-hole" data-mh="${i}">·</div>`).join('')}</div><div class="gd-phone-tip">두더지 터치! <b style="color:#ff7b8a">빨간 💣함정(-20) 금지!</b></div></div></div>
  </div>`;
  let myScore=80, sec=18, step=0;
  const order=[4,1,7,2,8,0,5,3,6];
  const stages=['LV.1 워밍업','LV.2 💣함정 주의','LV.3 ⚡스피드업','LV.4 🔥피버!'];
  const renderRanks=()=>{
   const list=[{n:'김대리(나)',s:myScore},{n:'이과장',s:125},{n:'박사원',s:95}].sort((a,b)=>b.s-a.s);
   const top=Math.max(1,...list.map(x=>x.s));
   const mr=box.querySelector('[data-mr]');
   if(mr)mr.innerHTML=list.map((p,i)=>`<div class="gd-rank-row"><div class="gd-rank-fill" style="width:${Math.round(p.s/top*100)}%"></div><span>${['🥇','🥈','🥉'][i]} ${p.n}</span><b>${p.s}점</b></div>`).join('');
   const sc=box.querySelector('[data-mscore]'),st=box.querySelector('[data-mstage]'),mc=box.querySelector('[data-mc]');
   if(sc)sc.textContent=`★ ${myScore}`;
   if(st)st.textContent=stages[Math.min(3,Math.floor((step%8)/2))];
   if(mc)mc.textContent=`${sec}초`;
  };
  const spawn=()=>{
   box.querySelectorAll('[data-mh]').forEach(el=>{el.className='gd-hole';el.innerHTML='·';});
   const idx=order[step%order.length];
   const trapIdx=order[(step+3)%order.length];
   const isGold=(step%3===2);
   const showTrap=(step%2===1);
   const el=box.querySelector(`[data-mh="${idx}"]`);
   if(showTrap){
    const tr=box.querySelector(`[data-mh="${trapIdx}"]`);
    if(tr){tr.classList.add('trap-mole');tr.innerHTML='<img src="/icons/bomb.svg" alt=""><span class="trap-x">✕</span>';}
   }
   if(el){
    el.classList.add('hot');
    if(isGold)el.classList.add('gold-mole');
    el.innerHTML=`<img src="/icons/mole.svg" alt="">`;
    addTo(()=>{
     if(!el)return;
     pulseBtn(el,180);
     const pop=document.createElement('span');
     pop.className='gd-score-pop'+(isGold?' gold':'');
     pop.textContent=isGold?'+25 황금!':'+10';
     el.appendChild(pop);
     myScore+=isGold?25:10;
     sec=sec<=4?28:sec-2;
     if(myScore>240)myScore=80;
     renderRanks();
     addTo(()=>{el.className='gd-hole';el.innerHTML='·';},240);
    },420);
   }
   step++;
  };
  renderRanks();
  spawn();
  addInt(spawn,960);
  return cleanup;
 }

 // 3) 폭탄 해체
 if(gameId==='bomb'){
  const puzzles=[
   {word:'빨강',ink:'#54acff',ans:0},
   {word:'파랑',ink:'#ffdf40',ans:1},
   {word:'초록',ink:'#ff5664',ans:2},
   {word:'노랑',ink:'#45d89a',ans:3}
  ];
  const wireDefs=[{n:'빨강',c:'#ff5664'},{n:'파랑',c:'#54acff'},{n:'초록',c:'#45d89a'},{n:'노랑',c:'#ffdf40'}];
  box.innerHTML=`<div class="gd-grid">
   <div class="gd-pane gd-host"><div class="gd-label">🖥️ 사회자 화면</div><div class="gd-bomb-host"><div class="gd-surv-bar"><img src="/icons/bomb.svg" class="gd-bomb-ico" alt=""><span>무한 폭탄 해체</span><b style="color:#67e5be">생존 14/18명</b></div><div class="gd-bomb-cards" data-bc></div></div></div>
   <div class="gd-pane gd-phone"><div class="gd-label">📱 내 스마트폰</div><div class="gd-phone-body"><div class="gd-bomb-t" data-bt>9.0</div><div class="gd-bomb-hint" data-bh></div><div class="gd-wires">${wireDefs.map((w,i)=>`<div class="gd-wire" data-bw="${i}" style="--w:${w.c}"><span class="gd-we"></span><span class="gd-wl"></span><span class="gd-we"></span></div>`).join('')}</div><div class="gd-phone-tip" data-bmsg>글씨 색 X → 적힌 글자의 색을 터치!</div></div></div>
  </div>`;
  let pi=0, defused=2, tLeft=9.0;
  const renderCards=()=>{
   const bc=box.querySelector('[data-bc]');
   const list=[{n:'김대리(나)',d:defused,dead:false},{n:'이과장',d:defused+1,dead:false},{n:'박사원',d:3,dead:true},{n:'최대리',d:defused,dead:false}];
   if(bc)bc.innerHTML=list.map(p=>`<div class="gd-bcard ${p.dead?'dead':''}"><b>${p.n}</b><span>${p.d}개 해체</span><small>${p.dead?'✖ 탈락':'● 생존'}</small></div>`).join('');
  };
  const showPuzzle=()=>{
   const pz=puzzles[pi%puzzles.length];
   tLeft=Math.max(4.0,9.5-(pi%4)*1.5);
   const bh=box.querySelector('[data-bh]'),bm=box.querySelector('[data-bmsg]');
   if(bh)bh.innerHTML=`<span style="color:${pz.ink};text-shadow:0 0 10px ${pz.ink}">${pz.word}</span> 전선을 끊어!`;
   if(bm){bm.textContent='글씨 색 X → 적힌 글자의 색을 터치!';bm.style.color='';}
   box.querySelectorAll('[data-bw]').forEach(w=>w.classList.remove('cut'));
   renderCards();
   addTo(()=>{
    const w=box.querySelector(`[data-bw="${pz.ans}"]`);
    if(w){pulseBtn(w,220);w.classList.add('cut');}
    defused=(defused>=9)?1:defused+1;
    if(bm){bm.textContent='✓ 해체 성공! 다음 폭탄으로!';bm.style.color='#67e5be';}
    renderCards();
   },1150);
   pi++;
  };
  showPuzzle();
  addInt(showPuzzle,2100);
  addInt(()=>{
   tLeft=Math.max(0.5,tLeft-0.1);
   const bt=box.querySelector('[data-bt]');
   if(bt)bt.textContent=tLeft.toFixed(1);
  },100);
  return cleanup;
 }

 // 4) 단체 이어달리기
 if(gameId==='relay'){
  box.innerHTML=`<div class="gd-grid">
   <div class="gd-pane gd-host"><div class="gd-label">🖥️ 사회자 화면</div><div class="gd-relay-field"><svg viewBox="0 0 500 285" class="gd-track-svg"><rect width="500" height="285" rx="14" fill="#173d30"/><ellipse cx="250" cy="142" rx="212" ry="125" fill="#a9443c" stroke="#fff" stroke-width="2.5"/><ellipse cx="250" cy="142" rx="188" ry="108" fill="none" stroke="#f9d8c9" stroke-width="1.5"/><ellipse cx="250" cy="142" rx="164" ry="91" fill="none" stroke="#f9d8c9" stroke-width="1.5"/><ellipse cx="250" cy="142" rx="140" ry="74" fill="#397a48"/><path d="M250 16 V70" stroke="#ff333b" stroke-width="6"/><path d="M250 16 V70" stroke="#fff" stroke-width="2" stroke-dasharray="5 5"/></svg><div class="gd-runner" data-rr="0"><img src="/rope_friend_1.png" alt=""><em class="gd-sweat on">💦</em></div><div class="gd-runner" data-rr="1"><img src="/rope_friend_5.png" alt=""><em class="gd-sweat on">💦</em></div><div class="gd-runner" data-rr="2"><img src="/rope_friend_12.png" alt=""><em class="gd-sweat on">💦</em></div><div class="gd-relay-badge" data-rdist>1위 재무팀 · 0m / 1,200m</div></div></div>
   <div class="gd-pane gd-phone"><div class="gd-label">📱 내 스마트폰</div><div class="gd-phone-body"><div class="gd-relay-status">🏃 지금 달리세요!</div><div class="gd-feet"><button type="button" class="gd-foot gd-foot-l" data-fl>👟 왼발</button><button type="button" class="gd-foot gd-foot-r" data-fr>👟 오른발</button></div><div class="gd-phone-tip">왼발 · 오른발 번갈아 빠르게 터치!</div></div></div>
  </div>`;
  let leftTurn=true, startT=performance.now();
  addInt(()=>{
   pulseBtn(box.querySelector(leftTurn?'[data-fl]':'[data-fr]'),150);
   leftTurn=!leftTurn;
  },220);
  const lanes=[{rx:176,ry:100,spd:0.24},{rx:152,ry:83,spd:0.20},{rx:200,ry:116,spd:0.17}];
  addRaf(now=>{
   const el=(now-startT)/1000;
   lanes.forEach((ln,i)=>{
    const prog=(el*ln.spd)%1;
    const ang=prog*Math.PI*2-Math.PI/2;
    const x=250+ln.rx*Math.cos(ang), y=142+ln.ry*Math.sin(ang);
    const r=box.querySelector(`[data-rr="${i}"]`);
    if(r){r.style.left=(x/500*100)+'%';r.style.top=(y/285*100)+'%';}
    if(i===0){
     const rd=box.querySelector('[data-rdist]');
     if(rd)rd.textContent=`1위 재무팀 · ${Math.round(prog*1200)}m / 1,200m`;
    }
   });
  });
  return cleanup;
 }

 // 5) 단체 줄넘기
 if(gameId==='rope'){
  box.innerHTML=`<div class="gd-grid">
   <div class="gd-pane gd-host"><div class="gd-label">🖥️ 사회자 화면</div><div class="gd-rope-arena"><div class="gd-rope-count" data-rcnt>재무팀 · 0회 성공</div><svg class="gd-rope-svg" viewBox="0 0 400 220" preserveAspectRatio="none" data-rsvg><path class="gd-rope-shadow" data-rsh d="M 30 120 Q 200 185 370 120"/><path class="gd-rope-base" data-rba d="M 30 105 Q 200 20 370 105"/><path class="gd-rope-stripe" data-rst d="M 30 105 Q 200 20 370 105"/></svg><div class="gd-rope-chars">${[2,6,10].map(fi=>`<div class="gd-rchar" data-rch><img src="/rope_friend_${fi}.png" alt=""><em class="gd-sweat">💦</em><span class="gd-rres">PASS!</span></div>`).join('')}</div></div></div>
   <div class="gd-pane gd-phone"><div class="gd-label">📱 내 스마트폰</div><div class="gd-phone-body"><div class="gd-rope-gauge"><div class="gd-pass-zone">PASS</div><div class="gd-needle" data-rn></div></div><div class="gd-rope-fb" data-rfb>초록 구간에 들어올 때 터치!</div><button type="button" class="gd-big-btn gd-gold-btn" data-rj>🦘 점프!</button></div></div>
  </div>`;
  const period=2200;
  let startT=performance.now(), jumpedCycle=-1, succ=0;
  addRaf(now=>{
   const elapsed=now-startT;
   const cycle=Math.floor(elapsed/period);
   const phase=(elapsed%period)/period;
   const cosA=Math.cos(phase*Math.PI*2);
   const cy=105-cosA*82;
   const d=`M 30 105 Q 200 ${cy.toFixed(1)} 370 105`;
   const ba=box.querySelector('[data-rba]'),st=box.querySelector('[data-rst]'),sh=box.querySelector('[data-rsh]'),svg=box.querySelector('[data-rsvg]');
   if(ba){ba.setAttribute('d',d);ba.style.stroke=Math.abs(phase-0.5)<0.12?'#ff5263':'#ffd166';}
   if(st)st.setAttribute('d',d);
   if(sh)sh.style.opacity=Math.max(0,-cosA*0.45).toFixed(2);
   if(svg)svg.style.zIndex=(phase>=0.15&&phase<=0.62)?'6':'2';
   const nd=box.querySelector('[data-rn]');
   if(nd)nd.style.left=(phase*100)+'%';
   if(phase>=0.45&&jumpedCycle!==cycle){
    jumpedCycle=cycle;
    succ=(succ%9)+1;
    pulseBtn(box.querySelector('[data-rj]'),190);
    const fb=box.querySelector('[data-rfb]'),cnt=box.querySelector('[data-rcnt]');
    if(fb){fb.textContent='✦ PERFECT PASS ✦';fb.style.color='#67e5be';}
    if(cnt)cnt.textContent=`재무팀 · ${succ}회 성공`;
    box.querySelectorAll('[data-rch]').forEach(ch=>{
     ch.classList.remove('jump');void ch.offsetWidth;ch.classList.add('jump');
    });
    addTo(()=>{if(fb){fb.textContent='초록 구간에 들어올 때 터치!';fb.style.color='';}},750);
   }
  });
  return cleanup;
 }

 // 6) 돛단배 레이스
 if(gameId==='sail'){
  const tms=[{n:'재무팀',c:'#f05b64',f:[0,4]},{n:'세무팀',c:'#4c9ff7',f:[6,9]},{n:'내부팀',c:'#f4d34f',f:[12,15]}];
  box.innerHTML=`<div class="gd-grid">
   <div class="gd-pane gd-host"><div class="gd-label">🖥️ 사회자 화면</div><div class="gd-ocean"><div class="gd-sun"></div><div class="gd-finish"></div>${tms.map((t,i)=>`<div class="gd-slane"><span>${t.n}</span><div class="gd-boat" data-sb="${i}"><div class="gd-bcrew">${t.f.map(fi=>`<div class="gd-bmem"><img src="/rope_friend_${fi}.png" alt=""><em class="gd-sweat on">💦</em></div>`).join('')}</div>${guideSailSvg(t.c)}</div></div>`).join('')}</div></div>
   <div class="gd-pane gd-phone"><div class="gd-label">📱 내 스마트폰</div><div class="gd-phone-body"><div class="gd-sail-gauge"><div class="gd-gold-zone"></div><div class="gd-needle" data-sn></div></div><div class="gd-rope-fb" data-sfb>중앙 황금 구간을 노려 터치!</div><button type="button" class="gd-big-btn gd-gold-btn" data-sj>⛵ 지금 전진!</button></div></div>
  </div>`;
  let startT=performance.now(), pos=[6,4,3], lastHitHalf=-1;
  addRaf(now=>{
   const el=(now-startT)/1000;
   const wave=(el*1.15)%2;
   const pct=wave<=1?wave:2-wave;
   const nd=box.querySelector('[data-sn]');
   if(nd)nd.style.left=(pct*100)+'%';
   const halfIdx=Math.floor(el*1.15);
   if(Math.abs(pct-0.5)<0.045&&lastHitHalf!==halfIdx){
    lastHitHalf=halfIdx;
    pulseBtn(box.querySelector('[data-sj]'),170);
    pos[0]+=14;pos[1]+=10;pos[2]+=8.5;
    if(pos[0]>76)pos=[6,4,3];
    const fb=box.querySelector('[data-sfb]');
    if(fb){fb.textContent='✦ PERFECT · +18.5m ✦';fb.style.color='#ffdf60';}
    addTo(()=>{if(fb){fb.textContent='중앙 황금 구간을 노려 터치!';fb.style.color='';}},520);
   }
   pos.forEach((p,i)=>{
    const b=box.querySelector(`[data-sb="${i}"]`);
    if(b)b.style.left=p+'%';
   });
  });
  return cleanup;
 }
 return cleanup;
}

function openGuideModal(){
 const g=games.find(x=>x.id===state.game);
 if(!g)return;
 window._closeGuide?.();
 const modal=document.createElement('div');
 modal.id='guide-modal';
 modal.className='guide-modal';
 modal.innerHTML=`<div class="guide-box guide-demo-box"><div class="guide-head"><h2>${g.emoji} ${g.title} — 게임 방법</h2><button class="btn secondary" id="close-guide">✕ 닫기</button></div><div class="guide-demo-stage" id="guide-demo-stage"></div><ul class="guide-steps">${(g.detail||[g.guide]).map(line=>`<li>${esc(line)}</li>`).join('')}</ul></div>`;
 let demoCleanup=null;
 const closeGuide=()=>{
  if(demoCleanup){demoCleanup();demoCleanup=null;}
  document.removeEventListener('keydown',onKey);
  window._closeGuide=null;
  modal.remove();
  guideOpen=false;
  syncBgm();
 };
 const onKey=e=>{if(e.key==='Escape')closeGuide();};
 window._closeGuide=closeGuide;
 modal.addEventListener('click',e=>{if(e.target===modal)closeGuide();});
 document.addEventListener('keydown',onKey);
 document.body.appendChild(modal);
 document.getElementById('close-guide')?.addEventListener('click',closeGuide);
 const stageEl=document.getElementById('guide-demo-stage');
 if(stageEl)demoCleanup=mountGuideDemo(g.id,stageEl);
 guideOpen=true;
 syncBgm();
}
function qrModalInner(){
 const nextTeam={재무:'세무',세무:'내부',내부:'재무'};
 return `<div class="qr-drawer-head"><h2>📱 스마트폰 참가</h2><button class="btn secondary" id="close-qr">✕ 닫기</button></div><div class="qrbody"><div class="qrbox"><img src="/api/qr.svg" alt="참가자 입장 QR코드"></div><a class="join-link" target="_blank" rel="noopener" href="${esc(config.joinUrl)}">${esc(config.joinUrl)}</a><p class="join-hint">팀 배지를 누르면 팀 변경 · ✕를 누르면 내보내기</p><div class="countline"><span>참가자 관리</span><b>${state.players.length} / ${state.limit}명</b></div><div class="roster-manage">${state.players.map(p=>`<div class="roster-item"><span class="roster-name">${esc(p.name)}</span><div class="roster-actions"><button class="team-pill team-${p.team==='재무'?'fin':p.team==='세무'?'tax':'int'}" data-set-team="${p.id}" data-next-team="${nextTeam[p.team]||'재무'}" title="클릭하여 팀 변경">${esc(p.team||'재무')}</button><button class="kick-btn" data-kick="${p.id}" data-kick-name="${esc(p.name)}" title="참가자 내보내기">✕</button></div></div>`).join('')||'<div class="tiny" style="text-align:center;padding:8px">첫 참가자를 기다리고 있어요</div>'}</div></div><div class="note">🔒 사회자 전용 링크는 공유하지 마세요.</div>`;
}
function bindQrDrawer(drawer){
 drawer.querySelector('#close-qr')?.addEventListener('click',()=>{drawer.classList.remove('open');setTimeout(()=>drawer.remove(),260);});
 drawer.querySelectorAll('[data-set-team]').forEach(btn=>btn.addEventListener('click',()=>{
  adminAction({action:'setTeam',playerId:Number(btn.dataset.setTeam),team:btn.dataset.nextTeam});
 }));
 drawer.querySelectorAll('[data-kick]').forEach(btn=>btn.addEventListener('click',()=>{
  if(confirm(`'${btn.dataset.kickName}' 참가자를 내보낼까요?`)){
   adminAction({action:'kick',playerId:Number(btn.dataset.kick)});
  }
 }));
}
async function adminAction(payload){
 if(!key){toast('사회자 인증 키가 필요합니다.');return;}
 try{const data=await api('/api/admin',{key,...payload});state=data;syncOffset(state);renderHost();}catch(e){toast(e.message);}
}
function openQrModal(){
 const existing=document.getElementById('qr-modal');
 if(existing){existing.classList.remove('open');setTimeout(()=>existing.remove(),260);return;}
 const drawer=document.createElement('aside');
 drawer.id='qr-modal';
 drawer.className='qr-drawer';
 drawer.innerHTML=qrModalInner();
 document.body.appendChild(drawer);
 requestAnimationFrame(()=>drawer.classList.add('open'));
 bindQrDrawer(drawer);
}
function syncQrModal(){
 const drawer=document.getElementById('qr-modal');
 if(!drawer)return;
 drawer.innerHTML=qrModalInner();
 bindQrDrawer(drawer);
}

function renderHost(){document.body.classList.remove('player');const g=games.find(g=>g.id===state.game);$('app').innerHTML=titleBlock('스마트폰으로 함께 즐기는 재무부문만의 송년회 미니게임','')+`<div class="five-games-row"><div class="game-group team-section"><div class="game-group-title">팀전</div><div class="game-grid">${games.filter(g=>['tap','rope','sail','relay'].includes(g.id)).map((g,i)=>tileHtml(g,i)).join('')}</div></div><div class="game-group solo-section"><div class="game-group-title">개인전</div><div class="game-grid">${games.filter(g=>['mole','bomb'].includes(g.id)).map((g,i)=>tileHtml(g,i)).join('')}</div></div></div><div class="layout"><section class="panel"><div class="panel-head"><div><div class="panel-kicker">GAME CONTROL CENTER</div><div class="panel-title">${g.title}</div></div><span class="badge">${state.phase==='waiting'?'● 대기 중':state.phase==='playing'?'● 게임 중':'게임 종료'}</span></div><div class="stage ${state.game==='mole'?'mole-host-stage':''}">${(showLobby&&state.phase==='waiting')?hostLobby():state.game==='tap'?`<iframe title="박터트리기 사회자" src="/bak?key=${encodeURIComponent(key)}" class="host-iframe" style="width:100%;height:650px;border:0;border-radius:14px"></iframe>`:state.game==='rope'?`<iframe title="단체 줄넘기 사회자" src="/rope?key=${encodeURIComponent(key)}" class="host-iframe" style="width:100%;height:650px;border:0;border-radius:14px"></iframe>`:state.game==='relay'?`<iframe title="단체 이어달리기 사회자" src="/relay?key=${encodeURIComponent(key)}" class="host-iframe" style="width:100%;height:650px;border:0;border-radius:14px"></iframe>`:state.game==='sail'?`<iframe title="돛단배 레이스 사회자" src="/sail?key=${encodeURIComponent(key)}" class="host-iframe" style="width:100%;height:650px;border:0;border-radius:14px"></iframe>`:hostStage()}</div><div class="controls">${hostControls()}</div></section></div>`;bindHost();scheduleMarble();syncQrModal();}
function bindHost(){document.querySelectorAll('[data-select]').forEach(el=>el.addEventListener('click',()=>admin('select',el.dataset.select)));
 document.querySelectorAll('[data-admin]').forEach(el=>el.addEventListener('click',()=>admin(el.dataset.admin)));
 $('toggle-lobby')?.addEventListener('click',()=>{showLobby=!showLobby;renderHost();});
 $('open-guide')?.addEventListener('click',openGuideModal);
 $('open-qr')?.addEventListener('click',openQrModal);
 $('open-score')?.addEventListener('click',openScoreboardModal);
 $('toggle-sound')?.addEventListener('click',()=>{soundOn=!soundOn;if(soundOn)ensureAudio();renderHost();});
 $('toggle-bgm')?.addEventListener('click',()=>{bgmOn=!bgmOn;syncBgm();renderHost();});
 $('vol-slider')?.addEventListener('input',e=>{
  masterVol=Math.max(0,Math.min(1,Number(e.target.value)/100));
  localStorage.setItem('arcade_vol',String(masterVol));
  applyMasterVolume();
  const vv=$('vol-val');if(vv)vv.textContent=Math.round(masterVol*100)+'%';
 });
 $('fullscreen')?.addEventListener('click',async()=>{try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();else await document.exitFullscreen();}catch{toast('이 브라우저에서는 전체 화면을 사용할 수 없습니다.');}});
}
async function admin(action,game){if(!key){toast('사회자 주소의 인증 키가 필요합니다.');return;}if(action==='clear'&&!confirm('참가자 전원과 모든 점수를 삭제할까요?'))return;if(action==='select'||action==='start'){showLobby=false;ensureAudio();}
 try{const data=await api('/api/admin',{key,action,game});state=data;syncOffset(state);renderHost();}catch(e){toast(e.message);}}
function saveIdentity(data){identity={id:data.id,secret:data.secret};localStorage.setItem('arcade_player',JSON.stringify(identity));}
function joinForm(){const g=games.find(g=>g.id===state.game);return `<div class="player-wrap compact-player-wrap"><section class="player-box compact-player-box" style="justify-content:center;gap:12px"><div class="player-top compact-top"><b>✦ 참가 등록</b><span class="player-tag">${state.players.length} / ${state.limit}명 접속</span></div><div class="waiting-status" style="text-align:center;padding:8px 0"><div class="waiting-icon compact-icon">${g.emoji}</div><h2 style="margin:6px 0 4px">${g.title}</h2><p class="tiny" style="margin:0">${g.guide}</p></div><form id="join-form" class="join-form" style="margin-top:4px"><input id="nickname" class="field" maxlength="16" placeholder="이름 또는 별명을 입력하세요" aria-label="참가 이름" required autocomplete="nickname"><select id="team-choice" class="field"><option value="재무">재무</option><option value="세무">세무</option><option value="내부">내부</option></select><button class="btn" type="submit">입장하기 →</button></form></section></div>`;}
function reactBarHtml(msg='화면에 리액션 보내기'){return `<div class="react-bar"><p class="tiny react-label">${esc(msg)}</p><div class="react-btns">${['🔥','👏','😂','❤️','🎉'].map(e=>`<button class="react-btn" data-react="${e}" type="button">${e}</button>`).join('')}</div></div>`;}
function playerContent(){if(!me)return '';const isIdle=(state.phase==='waiting'||state.phase==='ended');const idleReact=isIdle?reactBarHtml(state.phase==='ended'?'결과를 보며 리액션을 보내보세요!':'대기 중 리액션을 보내보세요!'):'';const frameCls=`player-iframe${isIdle?' has-react':''}`;if(state.game==='tap')return idleReact+`<iframe title="박터트리기 참가" class="${frameCls}" src="/bak/play"></iframe>`;if(state.game==='rope')return idleReact+`<iframe title="단체 줄넘기 참가" class="${frameCls}" src="/rope/play"></iframe>`;if(state.game==='relay')return idleReact+`<iframe title="이어달리기 참가" class="${frameCls}" src="/relay/play"></iframe>`;if(state.game==='sail')return idleReact+`<iframe title="돛단배 레이스 참가" class="${frameCls}" src="/sail/play"></iframe>`;
 const g=games.find(g=>g.id===state.game),timer=`<div class="clock" data-clock>${remaining()}초</div>`;
 if(state.phase==='waiting')return `<div class="waiting-icon compact-icon">${g.emoji}</div><h2>${g.title}</h2><p class="tiny">사회자 시작 대기 중</p><div class="visual-chip compact-chip">${g.guide}</div>${reactBarHtml('대기 중 리액션을 보내보세요!')}`;
 if(state.game==='marble')return `<div class="waiting-icon compact-icon">🔮</div><h2>${state.phase==='ended'?'추첨 완료!':state.phase==='playing'?'마블룰렛 추첨 중!':'마블룰렛 준비 중'}</h2><p>${state.phase==='ended'&&state.marbleWinner?'🎉 당첨: '+esc(state.marbleWinner.name):'사회자 화면을 확인하세요'}</p>`;
 if(state.phase==='ended')return `<div class="waiting-icon compact-icon">★</div><h2>라운드 종료</h2><p>나의 점수 <b class="glow">${me.score}점</b></p>${reactBarHtml('결과를 보며 리액션을 보내보세요!')}<p class="tiny">전체 순위는 사회자 화면을 확인하세요</p>`;
 if(state.game==='mole'){const lv=me.mole.level||1;return `<div class="solo-hud">${timer}<span id="mole-stage" class="stage-pill lv-${lv}">${MOLE_STAGE_LABEL[lv]||'LV.1 워밍업'}</span><span id="mole-combo" class="combo-pill">${me.mole.combo||0} 콤보</span></div><div class="moles">${Array.from({length:9},(_,i)=>{const target=me.mole.holes?.find(h=>h.hole===i);return `<button class="hole ${target&&target.kind!=='trap'?'hot':''} ${target?.kind==='gold'?'gold-mole':''} ${target?.kind==='trap'?'trap-mole':''}" data-hole="${i}" data-target-id="${target?.id||''}" aria-label="${i+1}번 구멍">${moleHoleHtml(target)}</button>`;}).join('')}</div><p class="tiny mole-legend">일반 +10 · 황금 +25 · <b style="color:#ff7b8a">💣함정 -20 (금지!)</b></p>`;}
 if(state.game==='tower')return `${timer}<div class="tower-wrap"><div class="tower-stack" id="tower-stack"></div><div class="moving-block" id="moving-block"></div></div><div class="tower-level">${me.tower.level}층</div><button class="btn wide" id="stack-btn">✋ 지금 쌓기!</button>`;
 if(state.game==='bomb')return `<div class="bomb-header"><span class="player-tag">${me.bomb.count}개 해체</span><span>${me.bomb.dead?'💥 탈락':'⏱ 남은 시간'}</span></div><div class="bomb-timer" id="bomb-timer">${me.bomb.dead?'0.0':((me.bomb.deadline-serverNow())/1000).toFixed(1)}</div><div class="bomb-bar"><div id="bomb-bar-fill" style="width:${Math.max(0,Math.min(100,(me.bomb.deadline-serverNow())/Math.max(1,me.bomb.limit)*100))}%"></div></div><p class="bomb-hint">${me.bomb.dead?'탈락 · '+me.bomb.count+'개 해체':bombHintHtml(me.bomb)}</p><div class="bomb-wires">${me.bomb.wires.map((c,i)=>`<button class="bomb-wire" data-wire="${i}" style="--wire:${({빨강:'#ff5664',노랑:'#ffdf40',보라:'#a66aff',초록:'#45d89a',파랑:'#54acff'})[c]}" ${me.bomb.dead?'disabled':''} aria-label="위에서 ${i+1}번째 ${c} 전선"><span class="wire-end"></span><span class="wire-line"></span><span class="wire-end"></span></button>`).join('')}</div>${me.bomb.dead?reactBarHtml('관전 중 리액션을 보내보세요!'):'<p class="tiny">글자로 적힌 색상의 전선을 누르세요</p>'}`;
 if(state.game==='tap')return `${timer}<button class="tap-button" id="tap-btn">TAP!</button>`;
 return `${timer}<div class="lemon-game"><div class="lemon-hold-meter"><div id="lemon-fill" class="lemon-hold-fill"></div><div class="lemon-target-band" id="lemon-target-band"></div></div><div class="lemon-main"><div class="lemon-time" id="lemon-time">0%</div><div id="lemon-feedback" class="lemon-feedback">목표 구간 유지</div></div></div><button class="btn wide lemon-press" id="lemon-press">꾹 누르면 상승 ↑ · 떼면 하강 ↓</button><p class="tiny"><span id="lemon-target-text">목표 확인 중</span></p>`;
}
function renderPlayer(){document.body.classList.add('player');if(!identity||!me){document.getElementById('player-countdown')?.remove();$('app').innerHTML=joinForm();$('join-form')?.addEventListener('submit',join);return;}
 const g=games.find(g=>g.id===state.game);
 const shortTitle={tap:'박터트리기',relay:'이어달리기',rope:'단체 줄넘기',sail:'돛단배 레이스',mole:'두더지 잡기',bomb:'폭탄 해체'}[g.id]||g.title;
 const phaseText=state.phase==='waiting'?'대기 중':state.phase==='playing'?'진행 중':'종료';
 $('app').innerHTML=`<div class="player-wrap compact-player-wrap"><section class="player-box compact-player-box"><div class="player-top compact-top"><div class="player-id-group"><span class="player-tag">${esc(me.name)}</span><span class="player-game-name">${esc(shortTitle)}</span></div><div class="player-stat-group"><span class="phase-pill">${phaseText}</span>${['mole','bomb'].includes(state.game)?`<span class="score-big">★ ${me.score}</span>`:''}</div></div><div class="gameplay compact-gameplay">${playerContent()}</div></section></div>`;
 document.querySelectorAll('[data-hole]').forEach(el=>el.addEventListener('pointerdown',e=>{e.preventDefault();navigator.vibrate?.(15);act('mole',{hole:Number(el.dataset.hole),targetId:Number(el.dataset.targetId)});}));
 document.querySelectorAll('[data-wire]').forEach(el=>el.addEventListener('pointerdown',e=>{e.preventDefault();navigator.vibrate?.(15);act('bomb',{wire:Number(el.dataset.wire),count:me?.bomb?.count});}));
 $('lemon-press')?.addEventListener('pointerdown',e=>{e.preventDefault();beginLemon(e);});
 $('stack-btn')?.addEventListener('click',()=>act('tower',{}));
 $('tap-btn')?.addEventListener('pointerdown',e=>{e.preventDefault();act('tap',{});});
 document.querySelectorAll('[data-react]').forEach(el=>el.addEventListener('pointerdown',e=>{e.preventDefault();sendReact(el.dataset.react);}));

}
function beginLemon(e){if(lemonHeld||busy||state?.phase!=='playing')return;lemonHeld=true;
 const btn=$('lemon-press');if(btn){btn.classList.add('holding');if(e?.pointerId!==undefined)try{btn.setPointerCapture(e.pointerId);}catch{}}
 lemonPending=api('/api/action',{...identity,action:'lemon',phase:'start'}).then(data=>{me=data.me;}).catch(err=>{lemonHeld=false;toast(err.message);});
}
async function endLemon(){if(!lemonHeld)return;lemonHeld=false;$('lemon-press')?.classList.remove('holding');try{await lemonPending;const data=await api('/api/action',{...identity,action:'lemon',phase:'release'});me=data.me;renderPlayer();}catch(err){toast(err.message);await refreshMe();}}
document.addEventListener('pointerup',()=>{if(lemonHeld)endLemon();});
document.addEventListener('pointercancel',()=>{if(lemonHeld)endLemon();});
window.addEventListener('blur',()=>{if(lemonHeld)endLemon();});
async function join(e){e.preventDefault();const name=$('nickname')?.value?.trim();if(!name)return toast('이름을 입력하세요.');const button=e.target.querySelector('button');button.disabled=true;
 try{const data=await api('/api/join',{name,team:$('team-choice')?.value||'재무'});saveIdentity(data);await refreshMe();toast('입장 완료!');}catch(e){button.disabled=false;toast(e.message);}}
async function refreshMe(){if(!identity)return;try{const prevBombKey=me?.bomb?`${me.bomb.count}-${me.bomb.deadline}-${me.bomb.dead}`:'';const data=await api('/api/me',identity);const wasMole=state?.game==='mole'&&state?.phase==='playing';const wasLemon=state?.game==='lemon'&&state?.phase==='playing';const wasBomb=state?.game==='bomb'&&state?.phase==='playing';me=data.me;state=data.state;syncOffset(state);const nextBombKey=me?.bomb?`${me.bomb.count}-${me.bomb.deadline}-${me.bomb.dead}`:'';if(wasMole&&state.game==='mole'&&state.phase==='playing'&&document.querySelector('[data-hole]')){syncPlayerMoles();}else if(wasLemon&&state.game==='lemon'&&state.phase==='playing'&&$('lemon-fill')){const score=document.querySelector('.score-big');if(score)score.textContent='★ '+me.score+'점';}else if(wasBomb&&state.game==='bomb'&&state.phase==='playing'&&prevBombKey===nextBombKey&&document.querySelector('[data-wire]')){}else if(['sail','rope','tap','relay'].includes(state.game)&&state.phase==='playing'&&document.querySelector('iframe')&&document.querySelector('iframe').getAttribute('src')?.startsWith(state.game==='tap'?'/bak/play':`/${state.game}/play`)){}else {renderPlayer();}}catch(e){if(e.message.includes('다시')||e.message.includes('재')){identity=null;me=null;localStorage.removeItem('arcade_player');renderPlayer();}else setConnection(false);}}
async function act(action,payload){if(!identity||state.phase!=='playing'||busy)return;busy=true;
 try{const data=await api('/api/action',{...identity,action,...payload});me=data.me;if(action==='mole'&&document.querySelector('[data-hole]'))syncPlayerMoles();else renderPlayer();}catch(e){if(!e.message.includes('기다려')&&!e.message.includes('이동')&&!e.message.includes('진행 중'))toast(e.message);await refreshMe();}finally{busy=false;}}
function subscribe(){const events=new EventSource('/api/events');events.onopen=()=>setConnection(true);events.onmessage=e=>{try{
 const msg=JSON.parse(e.data);
 if(msg.type==='react'){spawnReaction(msg.emoji,msg.name);return;}
 const next=msg.state;
 const needsUpdate=!state||next.game!==state.game||next.phase!==state.phase||next.round!==state.round||next.players.length!==state.players.length;
 state=next;syncOffset(state);
 if(!isPlayer){
  if(needsUpdate){if(next.phase==='playing'){sfxStart();}else if(next.phase==='ended'){sfxEnd();}syncBgm();renderHost();}
  else if(state.game==='lemon'&&state.phase==='playing')syncHostLemonScores();
  else if(['tower','bomb'].includes(state.game)&&state.phase==='playing'){const stage=document.querySelector('.stage');if(stage)stage.innerHTML=hostStage();}
  else if(state.game!=='marble'){const ranks=document.querySelector('.stage .rankings');if(ranks)ranks.innerHTML=rankHtml(state.players,state.phase==='ended'?8:5);}
 } else if(identity&&needsUpdate){renderPlayer();if(state.phase==='ended')window.scrollTo({top:0,behavior:'smooth'});refreshMe();}else if(!identity)renderPlayer();
 }catch(e){console.error(e);}};events.onerror=()=>setConnection(false);}
function towerAnimation(){if(!isPlayer||state?.phase!=='playing'||state.game!=='tower'||!me)return;
 const wrap=$('tower-stack'),moving=$('moving-block');if(!wrap||!moving)return;
 const t=me.tower, elapsed=serverNow()-state.startedAt;
 const x=towerPosition(elapsed,t.level);
 moving.style.left=(x*100)+'%';moving.style.width='36%';moving.style.bottom=(Math.min(t.level,7)*27+10)+'px';
 wrap.innerHTML=(t.blocks||[]).slice(-7).map((b,i)=>`<div class="tower-block" style="bottom:${i*27+10}px;left:${b.x*100}%;width:36%;background:hsl(${215+i*18},80%,70%)"></div>`).join('');
}
function playerCountdown(){
  document.getElementById('player-countdown')?.remove();
}
function liveAnimation(){
  document.getElementById('player-countdown')?.remove();
  if(!state||state.phase!=='playing')return;
 if(state.game==='bomb' && isPlayer && me && !me.bomb.dead){
  const left=Math.max(0,me.bomb.deadline-serverNow()),timer=$('bomb-timer'),bar=$('bomb-bar-fill');
  if(timer)timer.textContent=(left/1000).toFixed(1);
  if(bar){const deadline=String(me.bomb.deadline);const pct=Math.max(0,Math.min(100,left/Math.max(1,me.bomb.limit)*100));if(window.bombBarDeadline!==deadline){window.bombBarDeadline=deadline;window.bombBarLast=100;}const next=Math.min(window.bombBarLast,pct);window.bombBarLast=next;bar.style.width=next+'%';}
  if(left===0 && !busy && !window.bombExpiryRefresh){window.bombExpiryRefresh=true;refreshMe().finally(()=>window.bombExpiryRefresh=false);}
 }
 if(state.game==='lemon'){
  const index=Math.max(0,Math.min(3,Math.floor((serverNow()-state.startedAt)/5000)));
  const target=state.lemonTargets?.[index]||1,tolerance=[.30,.23,.17,.12][index];
  const low=(target-tolerance)/2.5,high=(target+tolerance)/2.5;
  const levelNow=(level,pressed,updatedAt)=>Math.max(0,Math.min(1,level+(serverNow()-updatedAt)/(pressed?2500:1900)*(pressed?1:-1)));
  if(isPlayer && me){
   const level=levelNow(me.lemon.level,me.lemon.pressed,me.lemon.updatedAt);
   const fill=$('lemon-fill'),band=$('lemon-target-band'),txt=$('lemon-time'),label=$('lemon-target-text'),feedback=$('lemon-feedback');
   if(fill)fill.style.height=(level*100)+'%';
   if(band&&band.dataset.windowIndex!==String(index)){band.style.bottom=(low*100)+'%';band.style.height=((high-low)*100)+'%';band.dataset.windowIndex=String(index);}
   if(txt)txt.textContent=(level*100).toFixed(0)+'%';
   if(feedback){const inside=level>=low&&level<=high;feedback.textContent=inside?'✓ 목표 구간! 계속 유지하세요 (+점수)':'목표 구간에 게이지를 유지해 주세요';feedback.classList.toggle('in-zone',inside);}
   if(label)label.textContent=`목표 ${(low*100).toFixed(0)}~${(high*100).toFixed(0)}% · ${5-Math.floor(((serverNow()-state.startedAt)%5000)/1000)}초 후 변경`;
  }else if(!isPlayer){
   for(const player of state.players){
    const el=document.querySelector(`[data-lemon-tank="${player.id}"]`);
    if(!el)continue;
    const level=levelNow(player.lemonLevel,player.lemonPressed,player.lemonUpdatedAt);
    const liquid=el.querySelector('.lemon-liquid'),mark=el.querySelector('.lemon-mark');
    if(liquid)liquid.style.height=(level*100)+'%';
    if(mark&&mark.dataset.windowIndex!==String(index)){mark.style.bottom=(low*100)+'%';mark.style.height=((high-low)*100)+'%';mark.dataset.windowIndex=String(index);}
   }
  }
 }
}
async function init(){try{config=await api('/api/config'+(key?'?key='+encodeURIComponent(key):''));state=config.state;syncOffset(state);if(isPlayer){try{identity=JSON.parse(localStorage.getItem('arcade_player')||'null');}catch{identity=null;}if(identity)await refreshMe();else renderPlayer();refreshTimer=setInterval(()=>{if(identity&&state.phase==='playing'&&!busy&&!lemonHeld)refreshMe();},200);}else{renderHost();syncBgm();}subscribe();clockTimer=setInterval(()=>{updateClock();towerAnimation();liveAnimation();},60);}catch(e){$('app').innerHTML=`<div class="loading"><h2>서버 연결 오류</h2><p>${esc(e.message)}</p><button class="btn" onclick="location.reload()">다시 시도</button></div>`;}}
init();
