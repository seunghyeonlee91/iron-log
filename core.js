export const DAYS=['가','등','어','팔','하'];
export const GROUPS={
 '가':[['인클라인',6,6,10],['플랫',5,8,12],['플라이',4,10,15],['측면 어깨',5,12,20]],
 '등':[['등상부 로우',9,8,12],['광배 풀다운',4,8,12],['광배 로우',4,8,12]],
 '어':[['측면 어깨',10,12,20],['후면 어깨',5,12,20],['숄더프레스',2,8,12]],
 '팔':[['이두',8,8,15],['삼두',8,10,15]],
 '하':[['레그프레스',5,8,12],['힙쓰러스트',4,8,12],['레그컬',6,10,15],['레그익스텐션',4,10,15],['힙어브덕션',3,12,20],['힙어덕션',2,12,20]]
};
export const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
export function dateNow(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export const fmt=n=>Number(n).toLocaleString('ko-KR',{maximumFractionDigits:3});
export function emptyState(){
 return {schemaVersion:1,settings:{rules:{successes:2,downGap:2,compareOrder:true},day:'가',cycle:1},groups:structuredClone(GROUPS),exercises:[],starts:{},prev:{},pr:{},streaks:{},sessions:[],body:[],draft:null,lastSettlement:null};
}
export function contextKey(id,day){return id+'@'+day}
export function startWeight(state,ex,day){return state.starts[contextKey(ex.id,day)]??ex.weight??0}
export function target(state,ex,day){let g=(state.groups[day]||[]).find(x=>x[0]===ex.groups[day]);return {min:ex.min??g?.[2]??8,max:ex.max??g?.[3]??12}}
export function currentExercises(state,day){return state.exercises.filter(e=>e.groups[day]!=null)}
export function makeDraft(state,day=state.settings.day,date=dateNow()){return{id:uid(),date,day,cycle:state.settings.cycle,sets:[],orderOverrides:{},weights:{},note:''}}
export function summarize(state,session){
 const ids=[...new Set(session.sets.map(s=>s.exerciseId))];const original=Object.fromEntries(ids.map((id,i)=>[id,i+1]));
 const order=ids.sort((a,b)=>(Number(session.orderOverrides?.[a])||original[a])-(Number(session.orderOverrides?.[b])||original[b])||original[a]-original[b]);
 return order.map((id,i)=>{
  let ex=state.exercises.find(e=>e.id===id);let sets=session.sets.filter(s=>s.exerciseId===id).map(s=>({weight:Number(s.weight),reps:Number(s.reps)}));
  const idx=session.sets.findIndex(s=>s.exerciseId===id);
  let preceding=session.orderOverrides&&Object.keys(session.orderOverrides).length?order.slice(0,i).reduce((a,x)=>a+session.sets.filter(s=>s.exerciseId===x).length,0):idx;
  return {exerciseId:id,name:ex?.name||id,group:ex?.groups[session.day]||'',day:session.day,date:session.date,cycle:session.cycle,order:i+1,preceding,sets};
 });
}
export function recordText(rec){
 if(!rec?.sets?.length)return '—';
 const chunks=[];let last;
 for(let s of rec.sets){if(last!==s.weight){chunks.push([s.weight,s.reps]);last=s.weight}else chunks.at(-1).push(s.reps)}
 return chunks.map(c=>c.join(' ')).join('. ');
}
export function groupCounts(state,session){
 return (state.groups[session.day]||[]).map(([name,planned])=>({name,planned,actual:session.sets.filter(s=>state.exercises.find(e=>e.id===s.exerciseId)?.groups[session.day]===name).length}));
}
function performance(prev,rec,rules){
 if(!prev?.sets?.length)return {status:'신규',note:'비교할 이전 기록이 없습니다.'};
 const a=prev.sets[0],b=rec.sets[0],delta=b.reps-a.reps;
 let comparable=a.weight===b.weight;
 let reasons=[];
 if(!comparable)reasons.push('첫 세트 중량 변경');
 if(rules.compareOrder){
  if(prev.order==null||prev.preceding==null){comparable=false;reasons.push('이전 운동 순서 미확인')}
  else if(prev.order!==rec.order||Math.abs(prev.preceding-rec.preceding)>2){comparable=false;reasons.push('선행 운동량/순서 변경')}
 }
 if(!comparable)return {status:'비교 제한',note:reasons.join(' · '),delta,raw:a.weight===b.weight?delta:null};
 const common=Math.min(prev.sets.length,rec.sets.length);let sum=0,count=0;
 for(let i=0;i<common;i++){if(prev.sets[i].weight===rec.sets[i].weight){sum+=rec.sets[i].reps-prev.sets[i].reps;count++}}
 const meaningful=Math.abs(delta)>=2||Math.abs(delta)/Math.max(1,a.reps)>=0.15;
 const status=meaningful?(delta>0?'상승':'하락'):(delta===0&&count>1&&Math.abs(sum)>=2?(sum>0?'상승':'하락'):'유지');
 return {status,delta,note:'동일 첫 중량·유사 순서. 첫 세트 '+a.reps+' → '+b.reps+'회'+(count>1?' · 비교 가능한 '+count+'세트 합계 '+(sum>0?'+':'')+sum+'회':'')};
}
function bestAtWeight(state,rec){
 let w=rec.sets[0].weight, prior=state.pr[rec.exerciseId]?.[String(w)];
 if(!prior)return true;
 const a=prior.sets.filter(x=>x.weight===w),b=rec.sets.filter(x=>x.weight===w);
 if(b[0].reps!==a[0].reps)return b[0].reps>a[0].reps;
 const n=Math.min(a.length,b.length);
 const tot=x=>x.slice(0,n).reduce((s,y)=>s+y.reps,0);
 return tot(b)>tot(a)||(tot(b)===tot(a)&&b.length>a.length);
}
export function previewSettlement(state,session){
 const records=summarize(state,session);
 const counts=groupCounts(state,session);
 const rules=state.settings.rules||emptyState().settings.rules;
 const results=records.map(rec=>{
  const ex=state.exercises.find(e=>e.id===rec.exerciseId);
  const key=contextKey(rec.exerciseId,session.day),prev=state.prev[key]||null;
  const first=rec.sets[0],t=target(state,ex,session.day),p=performance(prev,rec,rules);
  let next=first.weight,advice='유지',streak=0;
  const threshold=ex.increaseAt??t.max;
  const success=first.reps>=threshold;
  // A second qualifying exposure must be comparable to the preceding qualifying session.
  const old=state.streaks[key];
  if(success){
   streak=1;
   if(old?.count&&old.weight===first.weight&&p.status!=='비교 제한'&&prev?.sets?.[0]?.reps>=threshold)streak=old.count+1;
   if(streak>=rules.successes){next=Number((first.weight+(Number(ex.step)||0)).toFixed(3));if(next>first.weight){advice='증량';streak=0}else advice='증량 후보(단위 확인)'}
   else advice='상단 충족 '+streak+'/'+rules.successes;
  } else if(first.reps<=t.min-rules.downGap){
   const lower=rec.sets.filter(x=>x.weight<first.weight&&x.reps>=t.min).sort((a,b)=>b.weight-a.weight)[0];
   next=lower?.weight??Math.max(0,Number((first.weight-(Number(ex.step)||0)).toFixed(3)));
   advice=next<first.weight?'중량 하향':'하한 미달 · 중량 검토';
  } else if(first.reps<t.min){advice='하한 1회 미달 · 다음 기록 확인'}
  return {rec,prev,p,pr:bestAtWeight(state,rec),next,advice,streak,key,target:t};
 });
 let comparable=results.filter(r=>['상승','유지','하락'].includes(r.p.status));
 let up=comparable.filter(r=>r.p.status==='상승').length,down=comparable.filter(r=>r.p.status==='하락').length;
 let verdict=up>down?'상':down>up?'하':'유';
 // When comparisons are sparse, avoid a broad verdict derived from one exercise.
 if(results.length>1&&comparable.length<Math.ceil(results.length/2))verdict='유';
 const notes=results.filter(r=>(r.p.raw>0&&r.pr)||r.p.status==='상승').map(r=>r.rec.name+'상');
 return {records,results,counts,planned:counts.reduce((s,x)=>s+x.planned,0),actual:session.sets.length,verdict,notes};
}
export function commitSettlement(state,session,preview,overrides={}){
 if(!session.sets.length)throw Error('기록이 없습니다.');
 if(state.sessions.some(x=>x.id===session.id))throw Error('이미 결산한 운동입니다.');
 let selected=overrides.verdict||preview.verdict;
 let note=overrides.note??preview.notes.join('·');
 const date=session.date, day=session.day;
 let settled={...structuredClone(session),records:preview.records,result:{verdict:selected,note,planned:preview.planned,actual:preview.actual,details:preview.results.map(r=>({exerciseId:r.rec.exerciseId,name:r.rec.name,status:r.p.status,note:r.p.note,pr:r.pr,next:overrides.weights?.[r.key]??r.next,advice:r.advice}))},settledAt:new Date().toISOString()};
 for(let r of preview.results){
  state.prev[r.key]=r.rec;
  if(r.pr){state.pr[r.rec.exerciseId]??={};state.pr[r.rec.exerciseId][String(r.rec.sets[0].weight)]=r.rec}
  let next=Number(overrides.weights?.[r.key]??r.next);state.starts[r.key]=next;
  state.streaks[r.key]={count:next===r.rec.sets[0].weight?r.streak:0,weight:r.rec.sets[0].weight};
 }
 state.sessions.push(settled);state.lastSettlement=settled.id;
 let body=state.body.find(x=>x.date===date);if(!body){body={date};state.body.push(body)}
 body.activity=day+selected+(note?'('+note+')':'')+(body.running?'런':'');
 const index=DAYS.indexOf(day);state.settings.day=DAYS[(index+1)%DAYS.length];
 if(day==='하')state.settings.cycle=session.cycle+1;else state.settings.cycle=session.cycle;
 state.draft=null;
 return settled;
}
export function meanWeight(state,date){
 const end=new Date(date+'T12:00:00');const start=new Date(end);start.setDate(start.getDate()-6);
 const data=state.body.filter(x=>typeof x.weight==='number'&&x.weight>0&&new Date(x.date+'T12:00:00')>=start&&new Date(x.date+'T12:00:00')<=end);
 return data.length?{value:data.reduce((s,x)=>s+x.weight,0)/data.length,n:data.length}:null;
}
export function validateState(s){
 if(!s||s.schemaVersion!==1||!Array.isArray(s.exercises)||!Array.isArray(s.sessions)||!Array.isArray(s.body)||!s.settings||!s.groups||!s.prev||!s.pr||!s.starts||!s.streaks)throw Error('지원하지 않는 백업 형식입니다.');
 if(!DAYS.includes(s.settings.day)||!Number.isInteger(s.settings.cycle)||s.settings.cycle<1)throw Error('루틴 설정이 올바르지 않습니다.');
 let ids=new Set();
 for(let e of s.exercises){if(!e.id||typeof e.name!=='string'||!e.groups||ids.has(e.id))throw Error('종목 데이터 오류');ids.add(e.id)}
 for(let x of [...s.sessions,...(s.draft?[s.draft]:[])]){if(!DAYS.includes(x.day)||!Array.isArray(x.sets)||x.sets.some(t=>!ids.has(t.exerciseId)||!Number.isFinite(t.weight)||t.weight<0||!Number.isInteger(t.reps)||t.reps<0))throw Error('세트 데이터 오류')}
 return s;
}
export function exportText(state,period='all'){
 let sessions=[...state.sessions].sort((a,b)=>a.date.localeCompare(b.date));
 if(period==='last')sessions=sessions.slice(-1);
 if(period==='3')sessions=sessions.filter(s=>s.cycle>=Math.max(1,state.settings.cycle-2));
 const lines=['운동 기록 분석용','블라인드 반복수 기록 · 규칙 기반 결산 · 같은 조건에서 첫 세트 상단 '+state.settings.rules.successes+'회 연속 도달 시 증량. 선행 피로 차이가 크면 비교 제한.','루틴: '+DAYS.map(d=>d+' '+state.groups[d].map(g=>g[0]+' '+g[1]+'×'+g[2]+'~'+g[3]).join(', ')).join(' / '),''];
 for(let s of sessions){lines.push(s.date+' '+s.day+' '+s.cycle+'사이클 '+(s.result?s.result.verdict+' '+(s.result.note||''):''));
 if(s.note)lines.push('메모: '+s.note);
 for(let r of s.records||summarize(state,s))lines.push((r.order??'?')+'. '+r.name+' '+recordText(r)+' (선행 '+(r.preceding??'?')+'세트)');
 if(s.result?.details)for(let r of s.result.details)lines.push(' - '+r.name+' '+r.status+' '+r.note+' · 다음 중량 '+r.next);
 lines.push('')}
 lines.push('[체중·운동일지]');
 for(let b of [...state.body].sort((a,b)=>b.date.localeCompare(a.date)))lines.push([b.date,b.weight,b.fatPct==null?'':b.fatPct+'%',b.muscle,b.fatMass,b.activity,b.note].filter(x=>x!==undefined&&x!==null&&x!=='').join(' '));
 lines.push('','[종목별 최근 기록]');
 for(let r of Object.values(state.prev))lines.push(r.name+' '+recordText(r)+' ('+r.day+'·순'+(r.order??'?')+')');
 lines.push('','[중량별 PR]');
 for(let weights of Object.values(state.pr))for(let r of Object.values(weights))lines.push(r.name+' '+recordText(r));
 return lines.join('\n');
}
