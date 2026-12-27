'use strict';
const names=['재무','세무','내부'];
const bands=[{max:2,width:.36,period:3300},{max:4,width:.28,period:2650},{max:6,width:.21,period:2150},{max:8,width:.15,period:1750},{max:10,width:.11,period:1450},{max:Infinity,width:.08,period:1250}];
const state={phase:'waiting',index:0,team:null,successes:{재무:0,세무:0,내부:0},status:{재무:'waiting',세무:'waiting',내부:'waiting'},members:[],answers:{},round:0,roundStart:0,deadline:0,period:3300,width:.36,bonusPerMember:.012,counts:{},version:0,finishedAt:0,notice:'',events:[],eventSeq:0};
const snap=()=>({...state,events:state.events.slice(-80),answers:{...state.answers},members:state.members.map(({secret,...p})=>p),serverNow:Date.now()});
function err(s){throw Error(s);}
function reset(){Object.assign(state,{phase:'waiting',index:0,team:null,successes:{재무:0,세무:0,내부:0},status:{재무:'waiting',세무:'waiting',내부:'waiting'},members:[],answers:{},round:0,roundStart:0,deadline:0,period:3300,width:.36,counts:{},finishedAt:0,notice:'',events:[],eventSeq:0});state.version++;return snap();}
function configure(v){if(state.phase!=='waiting'&&state.phase!=='ended')err('경기 중 변경 불가');v=Number(v);if(!Number.isFinite(v)||v<0||v>.025)err('인원 보정은 0~0.025 범위');state.bonusPerMember=v;state.version++;return snap();}
function begin(players){state.events=[];state.eventSeq=0;if(state.phase==='playing'||state.phase==='countdown')err('진행 중');const all=players.filter(p=>names.includes(p.team));if(!all.length)err('참가자가 없습니다');state.members=all.map(p=>({id:p.id,name:p.name,team:p.team}));state.counts=Object.fromEntries(names.map(t=>[t,all.filter(p=>p.team===t).length]));state.index=0;state.successes=Object.fromEntries(names.map(t=>[t,0]));state.status=Object.fromEntries(names.map(t=>[t,state.counts[t]?'waiting':'absent']));state.phase='countdown';state.team=names[0];state.round=0;state.notice='첫 번째 팀 준비';state.version++;nextTeam();return snap();}
function nextTeam(){while(state.index<names.length&&!state.counts[names[state.index]])state.index++;if(state.index>=names.length){state.phase='ended';state.team=null;state.finishedAt=Date.now();state.notice='최종 결과 발표';state.version++;return;}state.team=names[state.index];state.status[state.team]='playing';state.round=0;newRound(true);}
function newRound(first=false){const now=Date.now();const successes=state.successes[state.team];const b=bands.find(x=>successes<x.max);state.period=b.period;state.width=Math.min(.48,b.width+Math.min(.08,(state.counts[state.team]-Math.min(...Object.values(state.counts).filter(Boolean)))*state.bonusPerMember));state.answers={};state.round++;state.roundStart=now+(first?3000:1150);state.deadline=state.roundStart+state.period;state.phase=first?'countdown':'playing';state.notice=first?'3초 후 시작':`${state.round}번째 점프`;state.version++;}
function position(time){const t=Math.max(0,(time-state.roundStart)/state.period);return Math.min(1,t);}
function fail(reason){state.status[state.team]='failed';state.notice=`${state.team}팀 ${state.successes[state.team]}회 성공 · ${reason}`;state.index++;state.phase='intermission';state.deadline=0;state.version++;}
function proceed(){if(state.phase!=='intermission')err('다음 팀 대기 상태가 아닙니다');nextTeam();return snap();}
function tick(now=Date.now()){if(state.phase==='countdown'&&now>=state.roundStart){state.phase='playing';state.version++;}if(state.phase==='playing'&&now>=state.deadline){const teamMembers=state.members.filter(p=>p.team===state.team);const missing=teamMembers.filter(p=>!state.answers[p.id]);if(missing.length){const at=Date.now();for(const p of missing){state.answers[p.id]={pass:false,result:'MISS',at,timeout:true};state.events.push({seq:++state.eventSeq,id:p.id,team:state.team,round:state.round,pass:false,result:'MISS',timeout:true,at});}if(state.events.length>80)state.events=state.events.slice(-80);}const failed=teamMembers.filter(p=>!state.answers[p.id]?.pass);if(failed.length){fail(`${failed.length}명 실패`);}else{state.successes[state.team]++;state.notice=`${state.team}팀 ${state.successes[state.team]}회 성공!`;newRound();}}return snap();}
function jump(player,clientAt){
 tick();
 const member=state.members.find(p=>String(p.id)===String(player.id));
 if(!member)err('시작 당시 참가자가 아닙니다');
 if(member.team!==state.team)err(`현재 ${state.team||'다른'}팀 차례입니다`);
 if(state.phase==='intermission')err('이번 라운드가 종료되었습니다');
 if(state.phase==='waiting'||state.phase==='ended')err('점프 진행 중이 아닙니다');
 const now=Date.now();
 if(state.phase==='countdown'||now<state.roundStart)err('잠시 후 점프하세요!');
 if(state.answers[member.id])err('이번 점프는 이미 판정되었습니다');
 const adjusted=Math.max(state.roundStart,now-55);
 const p=position(adjusted);
 const dev=Math.abs(p-.5);
 const pass=dev<=state.width/2;
 const result=dev<=.05?'PERFECT':pass?'GOOD':'MISS';
 state.answers[member.id]={pass,result,at:now};
 state.events.push({seq:++state.eventSeq,id:member.id,team:state.team,round:state.round,pass,result,at:now});
 if(state.events.length>80)state.events.shift();
 state.version++;
 const members=state.members.filter(m=>m.team===state.team);
 if(pass&&members.every(m=>state.answers[m.id]?.pass)){
  state.successes[state.team]++;
  state.notice=`${state.team}팀 ${state.successes[state.team]}회 성공!`;
  newRound();
 }
 return {result,pass,state:snap()};
}
function syncWaiting(players){
 if(state.phase!=='waiting')return snap();
 const next=players.filter(p=>names.includes(p.team)).map(p=>({id:p.id,name:p.name,team:p.team}));
 if(JSON.stringify(next)!==JSON.stringify(state.members)){state.members=next;state.counts=Object.fromEntries(names.map(t=>[t,next.filter(p=>p.team===t).length]));state.version++;}
 return snap();
}
module.exports={state,snap,reset,configure,begin,tick,jump,position,syncWaiting,proceed};
