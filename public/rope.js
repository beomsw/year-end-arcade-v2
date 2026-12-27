
const $=s=>document.querySelector(s),host=location.pathname==='/rope',key=new URLSearchParams(location.search).get('key')||'',teams=['재무','세무','내부'],colors=['#fa5c69','#56a6ff','#ffdc63'];let s=null,offset=0,last=-1,identity=JSON.parse(localStorage.getItem('arcade_player')||'null'),notice='';
async function api(action,data){const r=await fetch('/api/rope/'+action,{method:data?'POST':'GET',headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,cache:'no-store'});const v=await r.json();if(!r.ok)throw Error(v.error||'요청 오류');return v;}
const ranked=()=>teams.map((team,i)=>({team,i,n:s.successes[team]||0})).sort((a,b)=>b.n-a.n||a.i-b.i);
function friendColor(id){
 const text=String(id||'');let h=2166136261;for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,16777619);}
 h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;return (h>>>0)%18;
}
function header(){return `<header class="top"><div><div class="kicker">YEAR-END SPORTS ARCADE · TEAM CHALLENGE</div><h1>🏆 점프! 점프! 단체 줄넘기 챌린지</h1></div><div class="score">${s.phase==='ended'?'경기 종료':s.team?s.team+'팀 도전 중':'대기 중'}</div></header>`;}
function board(){return `<div class="board compact-board">${teams.map((t,i)=>`<div class="team compact-team ${s.team===t?'active':''}" style="--c:${colors[i]}"><span class="ct-name">${t}팀 <small>(${s.counts[t]??0}명)</small></span><span class="ct-score">${s.successes[t]||0}회</span><span class="ct-rank">${ranked().findIndex(r=>r.team===t)+1}위</span></div>`).join('')}</div>`;}
const escapeName=v=>String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let displayedTeam='',displayedRound=-1,rosterSignature='';
function arena(){
 const waiting=!s.team || s.phase==='waiting' || s.phase==='idle';
 if(waiting){
  return `<div style="display:grid;place-items:center;min-height:220px;text-align:center;padding:24px;background:#0e2542;border:1px solid #355d87;border-radius:18px"><div><div style="font-size:28px;font-weight:900;color:#ffdf7a;margin-bottom:8px">준비 완료!</div><p style="font-size:18px;color:#cde4ff;margin:0">아래 <b>▶ 게임 시작</b> 버튼을 누르면 첫 번째 팀부터 순서대로 도전합니다.</p></div></div>`;
 }
 const members=s.members.filter(p=>p.team===s.team);return `<div class="arena ${s.phase==='intermission'?'fail':''}" id="arena" style="--period:${s.period}ms"><div class="spotlight"></div><div class="rope-wrap" id="ropeWrap"><svg class="rope-svg" viewBox="0 0 1000 320" preserveAspectRatio="none" aria-hidden="true"><path id="ropeShadow" class="rope-shadow" d="M 80 185 Q 500 285 920 185"/><path id="ropeBase" class="rope-base" d="M 80 155 Q 500 25 920 155"/><path id="ropeStripe" class="rope-stripe" d="M 80 155 Q 500 25 920 155"/><rect class="rope-handle" x="62" y="143" width="22" height="24" rx="7"/><rect class="rope-handle" x="916" y="143" width="22" height="24" rx="7"/></svg></div><div class="characters" id="ropePeople">${members.map((p,i)=>`<div class="rope-friend" data-id="${escapeName(p.id)}"><span class="rope-name">${escapeName(p.name)}</span><div class="rope-body"><img draggable="false" src="/rope_friend_${friendColor(p.id)}.png" alt=""/><em class="rope-sweat">💦</em></div><span class="rope-result"></span></div>`).join('')}</div><div id="overlay"></div></div><div class="status" id="status">${escapeName(s.notice)}</div>`;}
  let lastEventSeq=0,seenEvents=new Set();
  function syncFriends(){
   if(!host||!s)return;const box=document.getElementById('ropePeople');if(!box)return;
   for(const e of (s.events||[])){
    if(seenEvents.has(e.seq))continue;seenEvents.add(e.seq);if(seenEvents.size>200)seenEvents=new Set([...seenEvents].slice(-100));
    if(e.team!==s.team)continue;
    const el=[...box.children].find(x=>x.dataset.id===String(e.id));if(!el)continue;
    const body=el.querySelector('.rope-body'),label=el.querySelector('.rope-result');if(!body)continue;
    body.classList.remove('rope-jump','rope-fall','rope-motion-up','rope-motion-down','rope-v3-hop','rope-v3-fall');void body.offsetWidth;
    window.parent?.ArcadeSFX?.ropeJump(!!e.pass);body.classList.add(e.pass?'rope-v3-hop':'rope-v3-fall');if(label)label.textContent=e.pass?'PASS!':'꽈당!';
   }
  }
function hostRender(){if(s.phase==='waiting'||s.phase==='countdown')seenEvents=new Set((s.events||[]).map(e=>e.seq));$('#root').innerHTML=`<div class="wrap">${board()}<section class="panel">${arena()}</section></div>`;}
const myMember=()=>s?.members?.find(p=>String(p.id)===String(identity?.id));
let lastPlayerKey='';
function playerRender(){const team=myMember()?.team;if(!identity){$('#root').innerHTML='<div class="wrap"><h2>기존 게임 QR코드로 참가해 주세요.</h2></div>';return;}$('#root').innerHTML=`<div class="wrap mobile-compact"><section class="panel mobile-panel"><h2 id="title" class="mobile-rope-title">${team||'대기'} 팀</h2><div class="gauge" id="gauge"><div class="needle" id="needle"></div></div><div class="notice" id="notice"></div><button class="btn jumpbtn mobile-jump-btn" id="jump">🦘 점프!</button><p class="small" id="help"></p></section></div>`;$('#jump').addEventListener('pointerdown',async e=>{e.preventDefault();if(e.currentTarget.disabled)return;navigator.vibrate?.(15);try{const r=await api('jump',{...identity,clientAt:Date.now()+offset});notice=r.result==='PERFECT'?'✦ PERFECT PASS ✦':r.result==='GOOD'?'GOOD PASS':'MISS (꽈당!)';s=r.state;const n=$('#notice');if(n)n.textContent=notice;}catch(err){notice=err.message;const n=$('#notice');if(n)n.textContent=notice;}});}
async function act(action,rest={}){try{s=await api(action,{key,...rest});last=-1;hostRender();}catch(e){alert(e.message);}}
function frame(){if(!s){requestAnimationFrame(frame);return;}const now=Date.now()+offset;const countdown=s.phase==='countdown'&&now<s.roundStart;const ov=$('#overlay');if(ov){let content='';if(countdown){const cn=Math.ceil((s.roundStart-now)/1000);content=`<div class="overlay">${cn}</div>`;if(host&&window._ropeCd!==cn){window._ropeCd=cn;window.parent?.ArcadeSFX?.countdown(cn);}}else if(host&&window._ropeCd>0&&s.phase==='playing'){window._ropeCd=0;window.parent?.ArcadeSFX?.countdown(0);}if(s.phase==='intermission'){const hasNext=teams.slice(s.index).some(t=>s.counts[t]>0);content=`<div class="overlay" style="font-size:clamp(26px,4vw,56px);line-height:1.4;text-align:center;padding:24px"><div>${s.team}팀 ${s.successes[s.team]||0}회 성공!<br><small style="font-size:.42em;display:block;margin:8px 0 20px;color:#cde4ff">${escapeName(s.notice)}</small>${host?`<button class="btn" id="ropeNextBtn" style="font-size:24px;padding:14px 32px;cursor:pointer">${hasNext?'▶ 다음 팀 시작':'🏆 최종 결과 보기'}</button>`:''}</div></div>`;}if(s.phase==='ended'){const winner=ranked()[0];content=`<div class="overlay"><div class="confetti"></div><div class="winner">🏆 ${winner.team}팀 우승!<p style="font-size:26px">${ranked().map((r,i)=>`${i+1}위 ${r.team} ${r.n}회`).join(' · ')}</p></div></div>`;}if(ov.dataset.lastHtml!==content){ov.innerHTML=content;ov.dataset.lastHtml=content;const nb=document.getElementById('ropeNextBtn');if(nb)nb.onclick=()=>act('next');}}const ropeWrap=document.getElementById('ropeWrap');
  if(ropeWrap){
    const f=Math.max(0,Math.min(1,(now-s.roundStart)/(s.period||4300)));
    const active=s.phase==='playing' && now>=s.roundStart && now<s.deadline;
    if(typeof window._ropeLastRound==='undefined'){window._ropeLastRound=-1;window._ropeLastVis=0;window._ropeCarry=0;}
    if(s.round!==window._ropeLastRound){
      if(window._ropeLastRound>=0 && window._ropeLastVis>=0.35 && window._ropeLastVis<0.95){
        window._ropeCarry=window._ropeLastVis;
      }else{
        window._ropeCarry=0;
      }
      window._ropeLastRound=s.round;
    }
    let visPhase=active?f:0;
    if(active && window._ropeCarry>0 && f<0.28){
      const t=f/0.28;
      visPhase=(window._ropeCarry + (1.28 - window._ropeCarry)*t) % 1;
    }else if(f>=0.28){
      window._ropeCarry=0;
    }
    window._ropeLastVis=visPhase;
    const distance=Math.abs((active?f:0)-.5);
    const cosA=Math.cos(visPhase*Math.PI*2); // 1=top, -1=bottom(feet)
    const cy=155 - cosA*140; // 15 (overhead) to 295 (feet)
    const inFront=(visPhase>=0.15 && visPhase<=0.62);
    ropeWrap.style.zIndex=inFront?'8':'2';
    const d=`M 80 155 Q 500 ${cy.toFixed(1)} 920 155`;
    const base=document.getElementById('ropeBase');
    const stripe=document.getElementById('ropeStripe');
    const shadow=document.getElementById('ropeShadow');
    const color=distance<=.105?'#ff5263':distance<=.32?'#ffd166':'#e6b87d';
    if(base){base.setAttribute('d',d);base.style.stroke=color;}
    if(stripe){stripe.setAttribute('d',d);}
    if(shadow){
      const sOp=Math.max(0,(-cosA)*0.45);
      shadow.style.opacity=sOp.toFixed(2);
    }
    const stage=document.getElementById('arena');
    if(stage){stage.classList.toggle('rope-cross-active',active&&distance<=.105);}
  }const needle=$('#needle'),gauge=$('#gauge'),jump=$('#jump');if(needle&&gauge){const mine=myMember();const ttl=$('#title');if(ttl)ttl.textContent=(mine?.team||'대기')+' 팀';const isMyTeam=!!(mine&&s.team&&mine.team===s.team);const pKey=`${s.team||''}-${s.round}-${s.phase}`;if(pKey!==lastPlayerKey){lastPlayerKey=pKey;notice='';const n=$('#notice');if(n)n.textContent=isMyTeam?(s.phase==='playing'?`${s.round}번째 점프!`:s.notice||''):(s.team?`${s.team}팀 도전 관전 중`:'사회자 시작 대기 중');}const roundLive=isMyTeam&&(s.phase==='playing'||(s.phase==='countdown'&&now>=s.roundStart))&&now>=s.roundStart&&now<s.deadline;const pos=roundLive?Math.max(0,Math.min(1,(now-s.roundStart)/s.period)):0;needle.style.left=(pos*100)+'%';gauge.style.setProperty('--left',((.5-s.width/2)*100)+'%');gauge.style.setProperty('--right',((.5+s.width/2)*100)+'%');const can=roundLive&&!s.answers[mine.id];jump.disabled=!can;jump.textContent=s.phase==='waiting'?'게임 시작 대기 중':s.phase==='ended'?'경기 종료':!mine?'참가자 등록 확인 중':!isMyTeam?`👀 ${s.team}팀 관전 중`:s.phase==='intermission'?`도전 종료 (${s.successes[mine.team]||0}회 성공)`:s.phase==='countdown'&&now<s.roundStart?'곧 시작합니다!':s.answers[mine.id]?'✓ 이번 점프 판정 완료':now<s.roundStart?'⏳ 다음 줄 준비...':'🦘 점프!';const h=$('#help');if(h)h.textContent=!mine?'참가자 등록 확인 중':s.phase==='waiting'?'사회자가 시작할 때까지 기다려 주세요.':s.phase==='ended'?'경기가 종료되었습니다.':!isMyTeam?`${s.team}팀 도전 중입니다. 내 팀 차례까지 잠시 기다려 주세요!`:s.phase==='intermission'?'사회자가 다음 팀으로 넘길 때까지 기다려 주세요.':s.answers[mine.id]?'이번 점프 판정 완료':now<s.roundStart?'다음 줄이 내려올 준비 중...':`PASS 구간 ${(s.width*100).toFixed(0)}% · 남은 시간 ${Math.max(0,(s.deadline-now)/1000).toFixed(1)}초`;}syncFriends();requestAnimationFrame(frame);}
async function poll(){identity=JSON.parse(localStorage.getItem('arcade_player')||'null');try{const v=await api('state');offset=v.serverNow-Date.now();s=v;if(v.version!==last){last=v.version;if(host){if(displayedTeam!==v.team || !document.querySelector('#ropePeople') && v.team || (v.phase==='waiting'||!v.team) && rosterSignature!==v.members.map(p=>p.id+':'+p.team).join('|')){hostRender();displayedTeam=v.team;rosterSignature=v.members.map(p=>p.id+':'+p.team).join('|');}syncFriends();}else if(!$('#needle'))playerRender();else{const n=$('#notice');if(n&&!notice)n.textContent=s.notice;}}}catch(e){console.warn(e.message);}}
(async()=>{await poll();if(!host)playerRender();requestAnimationFrame(frame);setInterval(poll,120);})();


// Participant countdown: synced to server time, without rebuilding the input buttons.
function playerCountdown(){
 if(host||!s)return;
 const mine=myMember();
 const isMyTeam=!!(mine&&s.team&&mine.team===s.team);
 const start=(s.phase==='countdown'?s.roundStart:0);
 const now=Date.now()+offset;
 let el=document.getElementById('player-game-countdown');
 const show=isMyTeam&&s.phase==='countdown'&&start>now;
 if(!show){if(el)el.remove();return;}
 if(!el){el=document.createElement('div');el.id='player-game-countdown';el.style.cssText='position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(4,18,39,.92);color:#fff;font:900 clamp(100px,30vw,220px) system-ui;pointer-events:auto;';document.body.appendChild(el);}
 el.textContent=String(Math.max(1,Math.ceil((start-now)/1000)));
}
setInterval(playerCountdown,60);
