// ROPE_IMAGE_STATIC_FIX_V1
// Serve only the eight known character PNGs from the local public folder.
(() => {
  const http = require('http');
  const fs = require('fs');
  const path = require('path');
  const originalEmit = http.Server.prototype.emit;
  http.Server.prototype.emit = function(event, req, res) {
    if (event === 'request' && req && res) {
      let pathname;
      try { pathname = new URL(req.url, 'http://localhost').pathname; } catch (_) {}
      if (req.method === 'GET' && /^\/rope_friend_(?:[0-9]|1[0-7])\.png$/.test(pathname || '')) {
        const imagePath = path.join(__dirname, 'public', pathname.slice(1));
        fs.readFile(imagePath, (error, bytes) => {
          if (error) { res.writeHead(404, {'Content-Type':'text/plain; charset=utf-8'}); res.end('Character PNG missing'); return; }
          res.writeHead(200, {'Content-Type':'image/png', 'Cache-Control':'no-store', 'Content-Length':bytes.length});
          res.end(bytes);
        });
        return true;
      }
    }
    return originalEmit.apply(this, arguments);
  };
})();
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const QRCode = require('./vendor/QRCode');
const sail = require('./sail-server');
const rope = require('./rope-server');
const relay = require('./relay-server');
const bak = require('./bak-server');
const { TOWER_WIDTH, towerPosition, towerPoints } = require('./public/game-math');

const PORT = Number(process.env.PORT || 3000);
const LIMIT = Number(process.env.MAX_PLAYERS || 18);
const HOST_KEY = process.env.HOST_KEY || crypto.randomBytes(18).toString('hex');
const DURATIONS = { tap: null, mole: 30, bomb: null, sail: null, rope: null, relay: null, marble: 12 }; // null = 사회자가 종료할 때까지
const LABELS = { tap: '박터트리기', mole: '두더지 잡기', tower: '탑 쌓기', bomb: '폭탄 해체', sail: '돛단배 레이스', rope: '점프! 점프! 단체 줄넘기 챌린지', relay:'단체 이어달리기 : RELAY RACE', marble: '마블룰렛' };
const WIRE_COLORS = ['빨강','노랑','보라','초록','파랑'];
const LEMON_MAX_MS = 2500;
const LEMON_FILL_MS = 2500;
const LEMON_DRAIN_MS = 1900;
const LEMON_TARGETS = [0.9, 1.25, 1.55, 1.05, 1.85, 1.4, 0.8, 1.7];
const shuffle = a => {for(let i=a.length-1;i>0;i--){const j=rand(i+1);[a[i],a[j]]=[a[j],a[i]];}return a;};
function bombTime(count){
  const times = [
    12000,
    10500,
    9000,
    7500,
    6000,
    5000,
    4000,
    3200,
    2500,
    2000
  ];

  return count >= 10 ? 1600 : times[Math.max(0,count)];
}
function newBomb(count=0,now=Date.now()){
 const wires=shuffle([...WIRE_COLORS]).slice(0,Math.min(5,3+Math.floor(count/3)));
 const chosen=rand(wires.length),color=wires[chosen];
 const hints=[{text:`${color} 전선을 끊어!`,word:color,answer:chosen},{text:`위에서 ${chosen+1}번째 선!`,answer:chosen},
  {text:`아래에서 ${wires.length-chosen}번째 선!`,answer:chosen}];
 if(chosen>0)hints.push({text:`${wires[chosen-1]} 선 바로 아래!`,word:wires[chosen-1],answer:chosen});
 if(chosen<wires.length-1)hints.push({text:`${wires[chosen+1]} 선 바로 위!`,word:wires[chosen+1],answer:chosen});
 const hint=count<2 ? hints[0] : hints[rand(hints.length)];
 // Only the ink is deceptive; the literal word always determines the correct wire.
 const fake=hint.word && count>=4 && rand(100)<Math.min(80,20+count*5);
 const ink=fake ? WIRE_COLORS.filter(c=>c!==hint.word)[rand(WIRE_COLORS.length-1)] : hint.word;
 return {count,dead:false,wires,hint:hint.text,hintWord:hint.word||'',hintInk:ink||'',answer:hint.answer,deadline:now+bombTime(count),limit:bombTime(count),last:''};
}
function lemonWindow(now=Date.now()){
 const index=Math.max(0,Math.min(3,Math.floor((now-state.startedAt)/5000)));
 const targets=state.lemonTargets;
 return {index,target:targets[index],tolerance:[.30,.23,.17,.12][index],changesAt:state.startedAt+(index+1)*5000};
}
function updateLemons(now=Date.now()) {
 if(state.phase!=='playing'||state.game!=='lemon') return false;
 const until=Math.min(now,state.endsAt);
 let changed=false;
 for(const p of players.values()) {
  const l=p.stats.lemon;
  if(until<=l.updatedAt)continue;
  const elapsed=until-l.updatedAt, old=l.level;
  const delta=elapsed/(l.pressed?LEMON_FILL_MS:LEMON_DRAIN_MS)*(l.pressed?1:-1);
  l.level=Math.max(0,Math.min(1,old+delta));
  l.updatedAt=until;
  const window=lemonWindow(until);
  const low=(window.target-window.tolerance)/LEMON_MAX_MS*1000;
  const high=(window.target+window.tolerance)/LEMON_MAX_MS*1000;
  // Credit only the portion of this tick actually spent inside the moving zone.
  const from=Math.min(old,l.level),to=Math.max(old,l.level);
  let timeInZone=0;
  if(to>from)timeInZone=elapsed*Math.max(0,Math.min(to,high)-Math.max(from,low))/(to-from);
  else if(old>=low&&old<=high)timeInZone=elapsed;
  const prior=Math.floor(l.zoneMs/100);
  l.zoneMs+=timeInZone;
  l.inZone=l.level>=low && l.level<=high;
  p.stats.score+=Math.floor(l.zoneMs/100)-prior; // +1 point per 0.1 s maintained
  changed=true;
 }
 return changed;
}
function expireBombs(now=Date.now()) {
 if(state.phase!=='playing'||state.game!=='bomb')return false;
 let changed=false;
 for(const p of players.values()) {const b=p.stats.bomb;if(!b.dead&&now>=Math.max(b.deadline,state.countdownUntil||0)+250){b.dead=true;b.last='시간 초과';changed=true;}}
 return changed;
}
const rand = n => crypto.randomInt(n);
const code = () => crypto.randomBytes(16).toString('hex');
const players = new Map();
const listeners = new Set();
const state = { game: 'tap', phase:'waiting', round:0, endsAt:0, startedAt:0, lemonTargets:[], winners:{}, marbleDrawn:[], marbleEntrants:[], marbleWinner:null };
let nextId = 1;

const safeName = s => String(s || '').replace(/[<>\x00-\x1F]/g,'').trim().slice(0,16);
function newStats() { return { score:0, mole:{hole:-1,holes:[],next:0,combo:0,lastHit:0,lastHitHole:-1,serial:0,level:1,lastFeedback:null},tower:{level:0,x:.32,width:TOWER_WIDTH,blocks:[],last:0},bomb:newBomb(0),tap:{last:0},lemon:{pressed:false,level:0,updatedAt:Date.now(),zoneMs:0,inZone:false,attempts:0} }; }
// Authoritative 4-stage progressive mole schedule with 'do-not-press' trap bombs.
function updateMoles(now=Date.now()) {
 if(state.game!=='mole'||state.phase!=='playing')return false;
 const until=Math.min(now,state.endsAt||now);
 const elapsed=Math.max(0,until-state.startedAt);
 const stage=elapsed>=23000?4:elapsed>=16000?3:elapsed>=8000?2:1;
 const capacity=stage===4?4:stage===3?3:stage===2?2:1;
 const ttl=stage===4?820:stage===3?980:stage===2?1180:1450;
 const trapChance=stage===4?36:stage===3?30:stage===2?24:0;
 const maxTraps=stage===4?2:stage>=2?1:0;
 const goldChance=stage===4?28:stage===3?22:stage===2?15:0;
 let changed=false;
 for(const p of players.values()){
  const m=p.stats.mole;
  if(m.level!==stage){m.level=stage;changed=true;}
  const expired=m.holes.filter(h=>h.expiresAt<=until);
  m.holes=m.holes.filter(h=>h.expiresAt>until);
  if(expired.length){
   if(expired.some(h=>h.kind!=='trap'))m.combo=0;
   changed=true;
  }
  while(m.holes.length<capacity){
   const occupied=new Set(m.holes.map(h=>h.hole));
   const recentlyHit=(now-(m.lastHit||0)<450)?m.lastHitHole:-1;
   const options=Array.from({length:9},(_,i)=>i).filter(i=>!occupied.has(i)&&(i!==m.hole||occupied.size>=7));
   if(!options.length)break;
   const trapCount=m.holes.filter(h=>h.kind==='trap').length;
   const moleCount=m.holes.filter(h=>h.kind!=='trap').length;
   const canSpawnTrap=trapChance>0 && trapCount<maxTraps && (moleCount>=1 || m.holes.length<capacity-1);
   const roll=rand(100);
   let kind='normal';
   if(canSpawnTrap && roll<trapChance) kind='trap';
   else if(roll<trapChance+goldChance) kind='gold';
   let pool=kind==='trap'?options.filter(i=>i!==recentlyHit):options;
   if(!pool.length)pool=options;
   const hole=pool[rand(pool.length)];
   const itemTtl=kind==='trap'?Math.round(ttl*1.12):ttl;
   m.holes.push({hole,id:++m.serial,kind,bornAt:until,expiresAt:until+itemTtl});
   m.hole=hole;changed=true;
  }
 }
 return changed;
}
function marbleCandidates(){
 const excluded=new Set(Object.entries(state.winners).filter(([game])=>game!=='tap'&&game!=='marble').flatMap(([,ids])=>ids));
 return [...players.values()].filter(p=>!excluded.has(p.id)).map(p=>({id:p.id,name:p.name}));
}
function saveWinners(){
 if(!['mole','tower','bomb','lemon'].includes(state.game)||!players.size)return;
 const max=Math.max(...[...players.values()].map(p=>p.stats.score));
 // A zero-score round does not declare a first-place finisher.
 state.winners[state.game]=max>0?[...players.values()].filter(p=>p.stats.score===max).map(p=>p.id):[];
}
function endRound(when=Date.now()){
 if(state.phase!=='playing')return;
 state.phase='ended';state.endsAt=when;
 if(state.game==='marble'&&state.marbleWinner&&!state.marbleDrawn.includes(state.marbleWinner.id))state.marbleDrawn.push(state.marbleWinner.id);
 saveWinners();notify();
}
function resetStats() { for(const p of players.values()) p.stats = newStats(); }
function publicPlayers() { return [...players.values()].map(p=>({id:p.id,name:p.name,team:p.team,score:p.stats.score,level:p.stats.tower.level,blocks:p.stats.tower.blocks,
  defused:p.stats.bomb.count,bombDead:p.stats.bomb.dead,bombDeadline:p.stats.bomb.deadline,
  lemonLevel:p.stats.lemon.level,lemonPressed:p.stats.lemon.pressed,lemonUpdatedAt:p.stats.lemon.updatedAt,
  lemonZoneMs:p.stats.lemon.zoneMs,lemonInZone:p.stats.lemon.inZone})).sort((a,b)=>b.score-a.score||a.id-b.id); }
function publicState() { return {serverNow:Date.now(),game:state.game,label:LABELS[state.game],phase:state.phase,round:state.round,endsAt:state.endsAt,startedAt:state.startedAt,countdownUntil:state.countdownUntil||0,
  limit:LIMIT,lemonTargets:state.lemonTargets,winners:state.winners,marbleEligible:marbleCandidates(),marbleDrawn:state.marbleDrawn,marbleEntrants:state.marbleEntrants,marbleWinner:state.phase==='ended'&&state.game==='marble'?state.marbleWinner:null,players:publicPlayers()}; }
function ownState(p) { if(!p) return null; updateMoles();const s=p.stats; return {id:p.id,name:p.name,team:p.team,score:s.score,mole:{hole:s.mole.hole,holes:s.mole.holes,combo:s.mole.combo,level:s.mole.level||1,lastFeedback:s.mole.lastFeedback||null},
 tower:{level:s.tower.level,x:s.tower.x,width:s.tower.width,blocks:s.tower.blocks},
  bomb:{count:s.bomb.count,dead:s.bomb.dead,wires:s.bomb.wires,hint:s.bomb.hint,hintWord:s.bomb.hintWord,hintInk:s.bomb.hintInk,deadline:s.bomb.deadline,limit:s.bomb.limit,last:s.bomb.last},
  lemon:{pressed:s.lemon.pressed,level:s.lemon.level,updatedAt:s.lemon.updatedAt,zoneMs:s.lemon.zoneMs,inZone:s.lemon.inZone,attempts:s.lemon.attempts}}; }
function notify() { const body=`data: ${JSON.stringify({type:'state',state:publicState()})}\n\n`; for(const res of listeners) { try {res.write(body);} catch {listeners.delete(res);} } }
function finishIfNeeded() { if(state.phase==='playing' && state.endsAt && Date.now()>=state.endsAt) {updateLemons(state.endsAt);if(state.phase==='playing')endRound(state.endsAt);} }
function localIP() { for(const iface of Object.values(os.networkInterfaces())) for(const address of iface||[]) if(address.family==='IPv4' && !address.internal) return address.address; return 'localhost'; }
function origin(req) {
 if(process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/,'');
 const forwarded = req.headers['x-forwarded-host'];
 const host = String(forwarded || req.headers.host || `localhost:${PORT}`).replace(/[\r\n]/g,'');
 const proto = req.headers['x-forwarded-proto'] || (forwarded ? 'https' : 'http');
 if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return `http://${localIP()}:${PORT}`;
 return `${proto}://${host}`;
}
function json(res, status, body) {res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(body));}
function err(res,status,message){json(res,status,{error:message});}
function getPlayer(body){const p=players.get(Number(body.id));return p && p.secret===body.secret ? p : null;}
async function readJson(req){return await new Promise((resolve,reject)=>{let data='';req.on('data',c=>{data+=c;if(data.length>8192){reject(new Error('요청이 너무 큽니다.'));req.destroy();}});req.on('end',()=>{try{resolve(JSON.parse(data||'{}'));}catch{reject(new Error('잘못된 JSON'));}});req.on('error',reject);});}
function changeGame(game){bak.reset();rope.reset();sail.reset();relay.reset();if(game==='marble')throw Error('마블룰렛은 비활성화되었습니다.');state.game=game;state.phase='waiting';state.endsAt=0;state.marbleEntrants=[];state.marbleWinner=null;state.lemonTargets=[];resetStats();notify();}
function start(){if(state.game==='marble'){if(!['mole','tower','bomb','lemon'].every(g=>Object.hasOwn(state.winners,g)))throw Error('두더지·탑·폭탄·레몬 게임의 결과가 모두 있어야 추첨할 수 있습니다.');const available=marbleCandidates().filter(p=>!state.marbleDrawn.includes(p.id));if(!available.length)throw Error(marbleCandidates().length?'남은 추첨 대상자가 없습니다.':'추첨 대상자가 없습니다. 게임 결과를 확인하세요.');state.marbleEntrants=available;state.marbleWinner=available[rand(available.length)];}state.round++;state.phase='playing';state.startedAt=Date.now();state.countdownUntil =
  ['mole','bomb'].includes(state.game)
    ? state.startedAt
    : state.startedAt + 3000;state.endsAt=DURATIONS[state.game] ? state.countdownUntil+DURATIONS[state.game]*1000 : 0;
 state.lemonTargets=shuffle([...LEMON_TARGETS]).slice(0,4);resetStats();if(state.game==='bomb'){for(const p of players.values())p.stats.bomb=newBomb(0,state.countdownUntil);}updateMoles();notify();}
function qrSvg(str){
 const qr=new QRCode(-1,1);qr.addData(str);qr.make();
 const size=qr.getModuleCount(),cell=7,quiet=4,dim=(size+quiet*2)*cell;
 const rects=[];for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(qr.isDark(y,x))rects.push(`<rect x="${(x+quiet)*cell}" y="${(y+quiet)*cell}" width="${cell}" height="${cell}"/>`);
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${dim}" height="${dim}"><rect width="100%" height="100%" fill="white"/><g fill="#101a35">${rects.join('')}</g></svg>`;
}
function manage(action,body) {
 if(action==='select') { if(!Object.hasOwn(DURATIONS,body.game)||body.game==='lemon'||body.game==='tower'||body.game==='marble') throw Error('게임 종류가 올바르지 않습니다.');changeGame(body.game); }
 else if(action==='start') {if(state.phase==='playing') throw Error('이미 게임이 진행 중입니다.');if(state.game==='tap')bak.start([...players.values()]);else if(state.game==='rope')rope.begin([...players.values()]);else if(state.game==='relay')relay.start([...players.values()]);else if(state.game==='sail'){sail.clear();for(const p of players.values())sail.sync({id:p.id,name:p.name,team:p.team});sail.start();}start();}
 else if(action==='finish') {if(state.game==='tap')bak.stop();if(state.game==='rope')rope.reset();if(state.game==='relay')relay.stop();if(state.game==='sail')sail.reset();updateLemons();endRound();}
 else if(action==='reset') changeGame(state.game);
 else if(action==='clear') {players.clear();nextId=1;state.winners={};state.marbleDrawn=[];changeGame(state.game);}
 else if(action==='kick') {const id=Number(body.playerId);if(players.delete(id))notify();}
 else if(action==='setTeam') {const id=Number(body.playerId);const p=players.get(id);if(p&&['재무','세무','내부'].includes(body.team)){p.team=body.team;notify();}}
 else throw Error('지원하지 않는 작업입니다.');
}
function play(p,action,body) {
 const now=Date.now(),s=p.stats;
 if(state.phase!=='playing' || (state.endsAt && now>=state.endsAt)){finishIfNeeded();throw Error('진행 중인 게임이 아닙니다.');}
 if(now < (state.countdownUntil||0)) throw Error('카운트다운 중입니다.');
 if(action!==state.game||action==='lemon'||action==='tower') throw Error('현재 선택된 게임이 아닙니다.');
 if(action==='mole') {
  updateMoles(now);
  const m=s.mole;
  const target=m.holes.find(h=>h.hole===body.hole && (body.targetId===undefined||body.targetId===h.id));
  if(!target)throw Error('두더지가 이동했습니다!');
  if(now-m.lastHit<95)throw Error('잠깐 기다려주세요.');
  const prevHit=m.lastHit;
  m.lastHit=now;
  m.lastHitHole=target.hole;
  if(target.kind==='trap'){
   m.combo=0;
   s.score=Math.max(0,s.score-20);
   m.lastFeedback={type:'trap',delta:-20,at:now,hole:target.hole};
  }else{
   const reaction=Math.max(0,now-target.bornAt);
   const speedBonus=Math.max(0,Math.floor((target.expiresAt-target.bornAt-reaction)/125));
   m.combo=(now-prevHit<=2100)?m.combo+1:1;
   const gained=(target.kind==='gold'?25:10)+speedBonus+Math.min(16,(m.combo-1)*2);
   s.score+=gained;
   m.lastFeedback={type:target.kind,delta:gained,at:now,hole:target.hole};
  }
  m.holes=m.holes.filter(h=>h.id!==target.id);
  updateMoles(now);
 } else if(action==='tower') {
  if(now-s.tower.last<240) throw Error('조금 기다려주세요.');
  const t=s.tower;t.last=now;
  const center=towerPosition(now-state.startedAt-45,t.level);
  const target=t.level===0?.32:t.x;
  const overlap=Math.max(0,TOWER_WIDTH-Math.abs(center-target));
  if(overlap<TOWER_WIDTH*.25){t.level=0;t.x=.32;t.blocks=[];s.score=Math.max(0,s.score-15);}
  else {t.x=t.level===0?center:(center+t.x)/2;t.blocks.push({x:Number(t.x.toFixed(3))});t.level++;s.score+=towerPoints(t.level);}
 } else if(action==='bomb') {
  const b=s.bomb;
  if(b.dead) throw Error('한 번 실패하면 종료됩니다. 다음 라운드를 기다려 주세요.');
  if(body.count!==undefined && body.count!==b.count) return;
  if(now>=b.deadline+250){b.dead=true;b.last='시간 초과';notify();throw Error('시간 초과! 해체 실패');}
  if(!Number.isInteger(body.wire)||body.wire<0||body.wire>=b.wires.length) throw Error('잘못된 전선입니다.');
  if(body.wire===b.answer){const next=b.count+1;s.score+=20+Math.min(30,next*3);s.bomb=newBomb(next,now);}
  else {b.dead=true;b.last='잘못된 전선';}
 } else if(action==='tap') {
  if(now-s.tap.last<45) return;
  s.tap.last=now;s.score++;
 } else if(action==='lemon') {
  updateLemons(now);
  const l=s.lemon;
  if(body.phase==='start') {
   if(!l.pressed){l.pressed=true;l.attempts++;}
  } else if(body.phase==='release') {
   l.pressed=false;
  } else throw Error('레몬 게이지를 올리거나 내리는 동작이 올바르지 않습니다.');

 }
 notify();
}
const PUBLIC=path.join(__dirname,'public');
const files={'/rope_wait_finance.png':'rope_wait_finance.png','/rope_wait_tax.png':'rope_wait_tax.png','/rope_wait_internal.png':'rope_wait_internal.png','/icons/bak.svg':'icons/bak.svg','/icons/rope.svg':'icons/rope.svg','/bak':'bak.html','/bak/play':'bak.html','/bak.js':'bak.js','/bak.css':'bak.css','/relay':'relay.html','/relay/play':'relay.html','/relay.js':'relay.js','/relay.css':'relay.css','/rope':'rope.html','/rope/play':'rope.html','/rope.js':'rope.js','/rope.css':'rope.css','/sail':'sail.html','/sail/play':'sail.html','/sail.css':'sail.css','/sail.js':'sail.js','/':'index.html','/host':'index.html','/play':'index.html','/app.css':'app.css','/app.js':'app.js','/game-math.js':'game-math.js',...Object.fromEntries(['tap','mole','tower','bomb','lemon','marble'].map(x=>['/icons/'+x+'.svg','icons/'+x+'.svg']))};
const types={'.png':'image/png','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.mp4':'video/mp4','.webm':'video/webm','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg','.m4a':'audio/mp4'};
const server=http.createServer(async(req,res)=>{
 try {
  const url=new URL(req.url,'http://local');const pathname=url.pathname;
  if(pathname.startsWith('/api/bak/')){if(state.game!=='tap')return err(res,409,'현재 선택된 게임이 아닙니다.');
   const action=pathname.split('/').pop();
   try{
    if(req.method==='GET'&&action==='state')return json(res,200,bak.tick());
    if(req.method!=='POST')return err(res,405,'허용되지 않은 요청');
    const body=await readJson(req);
    if(['start','stop','reset','configure'].includes(action)&&body.key!==HOST_KEY)return err(res,403,'사회자 인증 실패');
    const result=action==='start'?(()=>{throw Error('통합 사회자 화면에서 시작하세요.');})():action==='stop'?bak.stop():action==='reset'?bak.reset():action==='configure'?bak.configure(body):action==='click'?(()=>{const p=getPlayer(body);if(!p)throw Error('참가자 인증 실패');return bak.click(p);})():null;
    if(!result)return err(res,404,'지원하지 않는 동작');
    return json(res,200,result);
   }catch(e){return err(res,400,e.message);}
  }
  if(pathname.startsWith('/api/relay/')){if(state.game!=='relay')return err(res,409,'현재 선택된 게임이 아닙니다.');const action=pathname.split('/').pop();try{if(req.method==='GET'&&action==='state'){relay.roster([...players.values()]);return json(res,200,relay.tick());}if(req.method!=='POST')return err(res,405,'허용되지 않은 요청');const body=await readJson(req);if(['configure','skip','reset'].includes(action)&&body.key!==HOST_KEY)return err(res,403,'사회자 인증 실패');if(action==='input'||action==='heartbeat'){const p=getPlayer(body);if(!p)throw Error('참가자 인증 실패');return json(res,200,action==='input'?relay.input(p,body.foot,body.requestId):relay.heartbeat(p));}if(action==='configure')return json(res,200,relay.configure(body));if(action==='skip')return json(res,200,relay.skip(body.team));if(action==='reset')return json(res,200,relay.reset());return err(res,404,'지원하지 않는 동작');}catch(e){return err(res,400,e.message);}}
    if(pathname.startsWith('/api/rope/')){if(state.game!=='rope')return err(res,409,'현재 선택된 게임이 아닙니다.');
   const action=pathname.split('/').pop();
   try{
    if(req.method==='GET'&&action==='state'){rope.syncWaiting([...players.values()]);return json(res,200,rope.tick());}
    if(req.method!=='POST')return err(res,405,'잘못된 요청');
    const body=await readJson(req);
    if(['start','reset','configure','next'].includes(action)&&body.key!==HOST_KEY)return err(res,403,'사회자 인증 실패');
    const result=action==='start'?(()=>{throw Error('통합 사회자 화면에서 시작하세요.');})():action==='reset'?rope.reset():action==='configure'?rope.configure(body.value):action==='next'?rope.proceed():action==='jump'?(()=>{const p=getPlayer(body);if(!p)throw Error('참가자 인증 실패');return rope.jump(p,body.clientAt);})():null;
    if(!result)return err(res,404,'지원하지 않는 동작');
    return json(res,200,result);
   }catch(e){return err(res,400,e.message);}
  }
  if(pathname.startsWith('/api/sail/')){if(state.game!=='sail')return err(res,409,'현재 선택된 게임이 아닙니다.');
   const action=pathname.split('/').pop();
   try {
    if(req.method==='GET'&&action==='state')return json(res,200,sail.snapshot());
    if(req.method!=='POST')return err(res,405,'허용되지 않은 요청');
    const body=await readJson(req);
    if(['start','reset','configure'].includes(action)&&body.key!==HOST_KEY)return err(res,403,'사회자 인증 필요');
    if(!['join','sync','start','reset','configure','tap'].includes(action))return err(res,404,'없는 기능');
    const result=action==='sync'?(()=>{const p=getPlayer(body);if(!p)throw Error('기존 참가자 인증 실패');return sail.sync({id:p.id,name:p.name,team:p.team});})():action==='join'?sail.register(body):action==='start'?(()=>{throw Error('통합 사회자 화면에서 시작하세요.');})():action==='reset'?sail.reset():action==='configure'?sail.configure(body.factor):sail.tap(body);
    return json(res,200,result);
   }catch(e){return err(res,e.status||400,e.message);}
  }
  if(req.method==='GET' && pathname==='/api/config') return json(res,200,{state:publicState(),duration:DURATIONS[state.game],durations:DURATIONS,joinUrl:origin(req)+'/play',host: url.searchParams.get('key')===HOST_KEY});
  if(req.method==='GET' && pathname==='/api/state') return json(res,200,publicState());
  if(req.method==='GET' && pathname==='/api/qr.svg') {const svg=qrSvg(origin(req)+'/play');res.writeHead(200,{'Content-Type':'image/svg+xml','Cache-Control':'no-store'});return res.end(svg);}
  if(req.method==='GET' && pathname==='/api/events') {
   res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'});res.write(`data: ${JSON.stringify({type:'state',state:publicState()})}\n\n`);listeners.add(res);req.on('close',()=>listeners.delete(res));return;
  }
  if(req.method==='POST' && pathname.startsWith('/api/')) {
   const body=await readJson(req);
   if(pathname==='/api/join'){
    const existing=getPlayer(body);
    if(existing) return json(res,200,{id:existing.id,secret:existing.secret,name:existing.name});
    if(players.size>=LIMIT) return err(res,409,'참가 인원 18명이 모두 찼습니다. 사회자에게 문의하세요.');
    if(state.phase==='playing'&&state.game==='marble')return err(res,409,'마블룰렛 추첨 중에는 새 참가자가 입장할 수 없습니다.');
    const name=safeName(body.name);
    if(!name) return err(res,400,'이름을 입력하세요.');
    const team=['재무','세무','내부'].includes(body.team)?body.team:'재무';const p={id:nextId++,secret:code(),name,team,stats:newStats()};players.set(p.id,p);notify();return json(res,200,{id:p.id,secret:p.secret,name:p.name});
   }
   if(pathname==='/api/me'){const p=getPlayer(body);if(!p)return err(res,401,'참가 등록을 다시 해주세요.');return json(res,200,{state:publicState(),me:ownState(p)});}
   if(pathname==='/api/admin'){
    if(body.key!==HOST_KEY) return err(res,403,'사회자 인증에 실패했습니다.');
    try{manage(body.action,body);}catch(e){return err(res,400,e.message);}
    return json(res,200,publicState());
   }
   if(pathname==='/api/react'){
    const p=getPlayer(body);if(!p)return err(res,401,'다시 참가해주세요.');
    const allowed=['🔥','👏','😂','❤️','🎉'];
    const emoji=allowed.includes(body.emoji)?body.emoji:'🔥';
    const now=Date.now();
    if(now-(p.lastReact||0)<280)return json(res,200,{ok:true});
    p.lastReact=now;
    const msg=`data: ${JSON.stringify({type:'react',emoji,name:p.name})}

`;
    for(const l of listeners){try{l.write(msg);}catch{listeners.delete(l);}}
    return json(res,200,{ok:true});
   }
   if(pathname==='/api/action'){
    const p=getPlayer(body);if(!p)return err(res,401,'다시 참가해주세요.');
    try{play(p,body.action,body);}catch(e){return err(res,400,e.message);}
    return json(res,200,{me:ownState(p)});
   }
  }
  if((req.method==='GET'||req.method==='HEAD') && /^\/audio\/[a-zA-Z0-9_-]+\.(mp3|wav|ogg|m4a)$/.test(pathname)) {
   const file=path.join(PUBLIC,pathname.slice(1));
   if(!fs.existsSync(file)) return err(res,404,'오디오를 찾을 수 없습니다.');
   const ext=path.extname(file);
   const stat=fs.statSync(file);
   const total=stat.size;
   const range=req.headers.range;
   const baseHeaders={'Content-Type':types[ext],'Accept-Ranges':'bytes','Cache-Control':'public, max-age=3600'};
   if(range){
    const m=/^bytes=(\d*)-(\d*)$/.exec(range);
    if(!m){res.writeHead(416,{'Content-Range':`bytes */${total}`});return res.end();}
    const start=m[1]?parseInt(m[1],10):0;
    const end=m[2]?Math.min(parseInt(m[2],10),total-1):total-1;
    if(Number.isNaN(start)||Number.isNaN(end)||start>end||start>=total){res.writeHead(416,{'Content-Range':`bytes */${total}`});return res.end();}
    res.writeHead(206,{...baseHeaders,'Content-Range':`bytes ${start}-${end}/${total}`,'Content-Length':end-start+1});
    if(req.method==='HEAD')return res.end();
    return fs.createReadStream(file,{start,end}).pipe(res);
   }
   res.writeHead(200,{...baseHeaders,'Content-Length':total});
   if(req.method==='HEAD')return res.end();
   return fs.createReadStream(file).pipe(res);
  }
  if(req.method==='GET' && /^\/videos\/[a-zA-Z0-9_-]+\.(mp4|webm)$/.test(pathname)) {
   const file=path.join(PUBLIC,pathname.slice(1));
   if(!fs.existsSync(file)) return err(res,404,'영상을 찾을 수 없습니다.');
   const ext=path.extname(file);
   res.writeHead(200,{'Content-Type':types[ext],'Cache-Control':'public, max-age=3600'});
   return fs.createReadStream(file).pipe(res);
  }
  if(req.method==='GET' && files[pathname]) {const file=path.join(PUBLIC,files[pathname]);const ext=path.extname(file);res.writeHead(200,{'Content-Type':types[ext],'Cache-Control':'no-cache'});return fs.createReadStream(file).pipe(res);}
  err(res,404,'페이지를 찾을 수 없습니다.');
 }catch(e){ if(!res.headersSent)err(res,400,e.message||'요청 오류'); }
});
setInterval(()=>{if(state.phase==='playing'&&state.game==='tap'&&bak.state.phase==='ended'&&Date.now()-(bak.state.endsAt||0)>=1000){endRound();}if(state.phase==='playing'&&state.game==='rope'&&rope.state.phase==='ended'){endRound();}if(state.phase==='playing'&&state.game==='relay'&&relay.state.phase==='ended'){endRound();}if(state.phase==='playing'&&state.game==='sail'&&sail.snapshot().phase==='ended'){endRound();}finishIfNeeded();for(const r of listeners){try{r.write(': ping\n\n');}catch{listeners.delete(r);}}},2000).unref();
setInterval(()=>{if(expireBombs())notify();updateMoles();},150).unref();
let lastLemonBroadcast=0;
setInterval(()=>{if(state.game==='rope'&&state.phase==='playing')rope.tick();if(state.game==='tap'&&state.phase==='playing')bak.tick();if(updateLemons()){const now=Date.now();if(now-lastLemonBroadcast>=200){lastLemonBroadcast=now;notify();}}finishIfNeeded();},50).unref();
if(require.main===module){server.listen(PORT,'0.0.0.0',()=>{console.log('\n🎉 송년회 아케이드 서버 실행 중');console.log('사회자: http://localhost:'+PORT+'/host?key='+HOST_KEY);console.log('참가자: http://'+localIP()+':'+PORT+'/play');console.log('사회자 URL은 참가자에게 공유하지 마세요.\n');});}
module.exports={server,players,state,DURATIONS,HOST_KEY,updateLemons,updateMoles,marbleCandidates,finishIfNeeded};
