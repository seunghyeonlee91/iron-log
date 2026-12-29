export const DAYS=['가','등','어','팔','하'];
export const DAY_TITLES={가:'Chest',등:'Back',어:'Shoulders',팔:'Arms',하:'Legs'};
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
// Display preferences never change the logged order or delete exercise history.
export function isExerciseHidden(state,day,id){return Boolean(state.settings.hiddenExercises?.[day]?.includes(id))}
export function currentExercises(state,day){
 const order=state.settings.panelOrder?.[day]||[];
 const rank=new Map(order.map((id,index)=>[id,index]));
 return state.exercises.filter(e=>e.groups[day]!=null&&!isExerciseHidden(state,day,e.id))
 .sort((a,b)=>(rank.get(a.id)??Infinity)-(rank.get(b.id)??Infinity));
}
export function hiddenExercises(state,day,group){
 return state.exercises.filter(e=>e.groups[day]!=null&&(group==null||e.groups[day]===group)&&isExerciseHidden(state,day,e.id));
}
export function setExerciseHidden(state,day,id,hidden){
 const e=state.exercises.find(e=>e.id===id);
 if(!e||e.groups[day]==null)throw Error('이 루틴에서 사용 중인 종목이 아닙니다.');
 if(hidden&&state.draft?.day===day&&state.draft.sets.some(t=>t.exerciseId===id))throw Error('오늘 기록한 세트가 있어 제거할 수 없습니다. 운동을 확정하거나 해당 세트를 먼저 삭제하세요.');
 state.settings.hiddenExercises??={};const ids=new Set(state.settings.hiddenExercises[day]||[]);
 if(hidden)ids.add(id);else ids.delete(id);
 state.settings.hiddenExercises[day]=[...ids];
}
export function reorderExercise(state,day,id,targetId){
 if(id===targetId)return false;
 const all=currentExercises(state,day),from=all.find(e=>e.id===id),to=all.find(e=>e.id===targetId);
 if(!from||!to||from.groups[day]!==to.groups[day])throw Error('같은 부위의 종목끼리만 순서를 바꿀 수 있습니다.');
 const group=all.filter(e=>e.groups[day]===from.groups[day]).map(e=>e.id);
 const at=group.indexOf(targetId);group.splice(group.indexOf(id),1);group.splice(at,0,id);
 // Replace only this group's slots. Keep other groups and exercise definitions unchanged.
 let j=0;const next=all.map(e=>e.groups[day]===from.groups[day]?group[j++]:e.id);
 state.settings.panelOrder??={};state.settings.panelOrder[day]=next;
 return true;
}
export function updateExercise(state,input){
 const name=String(input.name||'').trim();
 if(!name)throw Error('종목 이름을 입력하세요.');
 const number=(value,label,min,integer=false)=>{
  if(value==null||String(value).trim()==='')throw Error(label+'을(를) 입력하세요.');
  const x=Number(value);if(!Number.isFinite(x)||x<min||(integer&&!Number.isInteger(x)))throw Error(label+'은(는) '+min+' 이상'+(integer?'의 정수':'의 숫자')+'로 입력하세요.');
  return x;
 };
 const optional=(v,label)=>v==null||String(v).trim()===''?null:number(v,label,1,true);
 const weight=number(input.weight,'시작 중량',0),step=number(input.step,'중량 증가 단위',0.001);
 const min=optional(input.min,'반복 하한'),max=optional(input.max,'반복 상단'),increaseAt=optional(input.increaseAt,'증량 기준 반복수');
 if(min!=null&&max!=null&&min>max)throw Error('반복 하한은 반복 상단보다 클 수 없습니다.');
 const groups=Object.fromEntries(DAYS.filter(day=>input.groups?.[day]).map(day=>[day,input.groups[day]]));
 if(!Object.keys(groups).length)throw Error('사용할 운동일을 하나 이상 선택하세요. (모두 미사용이면 저장할 수 없습니다.)');
 for(const [day,group] of Object.entries(groups))if(!state.groups[day]?.some(g=>g[0]===group))throw Error('운동일 분류를 다시 선택하세요.');
 const old=input.id?state.exercises.find(x=>x.id===input.id):null;
 if(input.id&&!old)throw Error('종목 정보를 찾을 수 없습니다. 다시 열어 주세요.');
 if(old&&state.draft?.sets.some(t=>t.exerciseId===old.id)&&groups[state.draft.day]!==old.groups[state.draft.day])throw Error('오늘 이미 기록한 종목의 부위는 운동을 확정한 뒤 수정하세요.');
 if(!old&&state.exercises.some(e=>e.name.trim().toLocaleLowerCase()===name.toLocaleLowerCase()))throw Error('같은 이름의 종목이 이미 있습니다. 기존 종목 설정에서 루틴을 변경하거나 숨긴 종목을 복원하세요.');
 const id=old?.id||uid(),oldWeight=old?.weight,ex={id,name,weight,step,min,max,increaseAt,groups};
 if(old)Object.assign(old,ex);else state.exercises.push(ex);
 for(const day of Object.keys(groups))if(!old||weight!==oldWeight||state.starts[contextKey(id,day)]==null)state.starts[contextKey(id,day)]=weight;
 return ex;
}
export function makeDraft(state,day=state.settings.day,date=dateNow()){return{id:uid(),date,day,cycle:state.settings.cycle,sets:[],orderOverrides:{},weights:{},note:''}}
// Log actual completion-entry time, never manufacture timestamps for legacy sets.
export function addRecordedSet(draft,exerciseId,weight,reps,recordedAt=new Date().toISOString()){
 const set={id:uid(),exerciseId,weight,reps,recordedAt};
 draft.sets.push(set);draft.weights[exerciseId]=weight;return set;
}
function stamp(value){if(typeof value!=='string'||!value)return null;const n=Date.parse(value);return Number.isFinite(n)?n:null}
export function formatGap(seconds){
 if(seconds==null||!Number.isFinite(seconds))return '—';
 let s=Math.max(0,Math.round(seconds)),h=Math.floor(s/3600),m=Math.floor(s%3600/60),r=s%60;
 return (h?h+'시간 ':'')+(m?m+'분 ':'')+r+'초';
}
export function intervalStats(values){
 const v=values.filter(x=>Number.isFinite(x)&&x>=0).sort((a,b)=>a-b);
 if(!v.length)return {count:0,average:null,median:null,min:null,max:null};
 const i=Math.floor(v.length/2);
 return {count:v.length,average:v.reduce((a,b)=>a+b,0)/v.length,median:v.length%2?v[i]:(v[i-1]+v[i])/2,min:v[0],max:v.at(-1)};
}
export function timingAnalysis(session){
 const sets=session.sets||[], rows=sets.map((s,i)=>{
  const previous=sets[i-1],time=stamp(s.recordedAt),before=stamp(previous?.recordedAt);
  const gap=time!=null&&before!=null&&time>=before?(time-before)/1000:null;
  return {id:s.id,exerciseId:s.exerciseId,weight:s.weight,reps:s.reps,recordedAt:time!=null?s.recordedAt:null,sequence:i+1,gap,type:!previous?'first':previous.exerciseId===s.exerciseId?'same':'transition',previousExerciseId:previous?.exerciseId??null};
 });
 let same=rows.filter(r=>r.type==='same'),transition=rows.filter(r=>r.type==='transition');
 const first=stamp(rows[0]?.recordedAt),last=stamp(rows.at(-1)?.recordedAt);
 const span=first!=null&&last!=null&&last>=first? (last-first)/1000:null;
 return {rows,same:intervalStats(same.map(r=>r.gap)),transition:intervalStats(transition.map(r=>r.gap)),span,timed:rows.filter(r=>r.recordedAt).length};
}
export function intervalFeedback(previous,record){
 const comparisons=[];
 for(let i=1;i<record.sets.length;i++){
  const current=record.sets[i],prior=record.sets[i-1];
  // Only compare consecutive same-exercise, same-weight sets with measured intervals.
  if(current.gapType!=='same'||prior.gapType!=='same'||current.weight!==prior.weight||current.gapSeconds==null||prior.gapSeconds==null)continue;
  const delta=current.gapSeconds-prior.gapSeconds,repDelta=current.reps-prior.reps;
  if(Math.abs(delta)>=30&&delta*repDelta>0)comparisons.push('종목 '+(i+1)+'세트: 직전 간격 '+formatGap(prior.gapSeconds)+' → '+formatGap(current.gapSeconds)+', '+prior.reps+' → '+current.reps+'회');
 }
 if(previous?.sets?.length){
  for(let i=0;i<Math.min(previous.sets.length,record.sets.length);i++){
   const a=previous.sets[i],b=record.sets[i];
   if(a.gapType!==b.gapType||!['same','transition'].includes(a.gapType)||a.previousExerciseId!==b.previousExerciseId||a.weight!==b.weight||a.gapSeconds==null||b.gapSeconds==null)continue;
   if(Math.abs(b.gapSeconds-a.gapSeconds)>=30&&(b.gapSeconds-a.gapSeconds)*(b.reps-a.reps)>0)comparisons.push('PREV 대비 '+(i+1)+'세트: 간격 '+formatGap(a.gapSeconds)+' → '+formatGap(b.gapSeconds)+', '+a.reps+' → '+b.reps+'회');
  }
 }
 return comparisons;
}
// Drafts are local work-in-progress; committed cloud state never includes them.
export function cloudSnapshot(state){return {...structuredClone(state),draft:null}}
export function mergeRemoteState(remote,localDraft=null){
 const s=structuredClone(validateState(remote));
 s.draft=localDraft&&!s.sessions.some(x=>x.id===localDraft.id)?structuredClone(localDraft):null;
 return s;
}
export function discardDraft(state){state.draft=null}
export function bodyRunning(body){return body?.runningEdited?!!body.running:!!body?.running||String(body?.activity||'').includes('런')}
export function activityLabel(state,date){
 const body=state.body.find(x=>x.date===date)||{};
 const settled=state.sessions.filter(x=>x.date===date&&x.result?.verdict);
 let label=settled.length?settled.map(x=>x.day+x.result.verdict+(x.result.note?'('+x.result.note+')':'')).join(' · '):String(body.activity||'').trim();
 if(!settled.length&&body.runningEdited)label=label.replaceAll('런','').trim();
 if(bodyRunning(body)&&!label.includes('런'))label=label&&label!=='휴'?label+' · 런':'런';
 return label||'미기록';
}
export function summarize(state,session){
 const timed=timingAnalysis(session);
 const ids=[...new Set(session.sets.map(s=>s.exerciseId))];const original=Object.fromEntries(ids.map((id,i)=>[id,i+1]));
 const order=ids.sort((a,b)=>(Number(session.orderOverrides?.[a])||original[a])-(Number(session.orderOverrides?.[b])||original[b])||original[a]-original[b]);
 return order.map((id,i)=>{
  let ex=state.exercises.find(e=>e.id===id);let sets=timed.rows.filter(s=>s.exerciseId===id).map(s=>({weight:Number(s.weight),reps:Number(s.reps),sequence:s.sequence,...(s.recordedAt?{recordedAt:s.recordedAt}:{}),...(s.gap!=null?{gapSeconds:s.gap,gapType:s.type,previousExerciseId:s.previousExerciseId}:{})}));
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
  return {rec,prev,p,previousPR:state.pr[rec.exerciseId]?.[String(first.weight)]||null,pr:bestAtWeight(state,rec),next,advice,streak,key,target:t,intervalNotes:intervalFeedback(prev,rec)};
 });
 let comparable=results.filter(r=>['상승','유지','하락'].includes(r.p.status));
 let up=comparable.filter(r=>r.p.status==='상승').length,down=comparable.filter(r=>r.p.status==='하락').length;
 let verdict=up>down?'상':down>up?'하':'유';
 // When comparisons are sparse, avoid a broad verdict derived from one exercise.
 if(results.length>1&&comparable.length<Math.ceil(results.length/2))verdict='유';
 const notes=results.filter(r=>(r.p.raw>0&&r.pr)||r.p.status==='상승').map(r=>r.rec.name+'상');
 return {records,results,counts,timing:timingAnalysis(session),planned:counts.reduce((s,x)=>s+x.planned,0),actual:session.sets.length,verdict,notes};
}
export function commitSettlement(state,session,preview,overrides={}){
 if(!session.sets.length)throw Error('기록이 없습니다.');
 if(state.sessions.some(x=>x.id===session.id))throw Error('이미 결산한 운동입니다.');
 let selected=overrides.verdict||preview.verdict;
 let note=overrides.note??preview.notes.join('·');
 const date=session.date, day=session.day;
 let settled={...structuredClone(session),records:preview.records,result:{verdict:selected,note,planned:preview.planned,actual:preview.actual,counts:preview.counts,details:preview.results.map(r=>({exerciseId:r.rec.exerciseId,name:r.rec.name,status:r.p.status,note:r.p.note,previous:r.prev?structuredClone(r.prev):null,previousPR:r.previousPR?structuredClone(r.previousPR):null,intervalNotes:r.intervalNotes,pr:r.pr,next:overrides.weights?.[r.key]??r.next,advice:r.advice}))},settledAt:new Date().toISOString()};
 for(let r of preview.results){
  state.prev[r.key]=r.rec;
  if(r.pr){state.pr[r.rec.exerciseId]??={};state.pr[r.rec.exerciseId][String(r.rec.sets[0].weight)]=r.rec}
  let next=Number(overrides.weights?.[r.key]??r.next);state.starts[r.key]=next;
  state.streaks[r.key]={count:next===r.rec.sets[0].weight?r.streak:0,weight:r.rec.sets[0].weight};
 }
 state.sessions.push(settled);state.lastSettlement=settled.id;
 let body=state.body.find(x=>x.date===date);if(!body){body={date};state.body.push(body)}
 // Keep historical activity text intact. New verdicts are derived from committed sessions.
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
export function sessionText(state,s,preview=null,overrides={}){
 const t=timingAnalysis(s), recs=preview?.records||s.records||summarize(state,s);
 const verdict=overrides.verdict??preview?.verdict??s.result?.verdict??'';
 const note=overrides.note??(preview?preview.notes.join('·'):s.result?.note??'');
 const lines=[preview?'[미확정 결산 미리보기 — 정식 기록 아님]':'[운동 결산 기록]',s.date+' '+s.day+'('+DAY_TITLES[s.day]+') '+s.cycle+'사이클 · '+s.sets.length+'세트'+(verdict?' · '+verdict:'')+(note?' · '+note:''),'계획 '+(preview?.planned??s.result?.planned??'미기록')+'세트 / 수행 '+s.sets.length+'세트'];
 const counts=preview?.counts||s.result?.counts;
 if(counts)lines.push('부위별: '+counts.map(c=>c.name+' '+c.actual+'/'+c.planned).join(' / '));
 if(s.note)lines.push('운동 메모: '+s.note);
 const body=state.body.find(b=>b.date===s.date);
 if(body)lines.push('일지: '+[body.weight>0?body.weight+'kg':'',body.fatPct!=null?body.fatPct+'%':'',body.muscle!=null?'골격근량 '+body.muscle+'kg':'',body.fatMass!=null?'체지방량 '+body.fatMass+'kg':'',bodyRunning(body)?'러닝':'',body.note].filter(Boolean).join(' · '));
 for(let r of recs)lines.push((r.order??'?')+'. '+r.name+' '+recordText(r)+' (선행 '+(r.preceding??'?')+'세트)');
 const details=preview?preview.results.map(r=>({name:r.rec.name,status:r.p.status,note:r.p.note,previous:r.prev,previousPR:r.previousPR,pr:r.pr,next:overrides.weights?.[r.key]??r.next,advice:r.advice,intervalNotes:r.intervalNotes})):s.result?.details||[];
 for(let r of details){
  lines.push(' - '+r.name+' | PREV '+recordText(r.previous)+' | '+(r.previousPR?'기존 PR '+recordText(r.previousPR)+' | ':'')+r.status+' · '+r.note+' | '+(r.pr?(preview?'PR 갱신 예정':'PR 갱신')+' | ':'')+'다음 중량 '+r.next+'kg ('+r.advice+')');
  for(let n of r.intervalNotes||[])lines.push('   시간 참고: '+n);
 }
 if(t.timed){
  lines.push('','[기록 시간 분석]','첫~마지막 기록 경과: '+formatGap(t.span),'동일 종목 연속 기록 간격 평균 '+formatGap(t.same.average)+' / 중앙값 '+formatGap(t.same.median)+' (n='+t.same.count+')','종목 전환 기록 간격 평균 '+formatGap(t.transition.average)+' / 중앙값 '+formatGap(t.transition.median)+' (n='+t.transition.count+')','기록 간격은 실제 휴식시간이 아니라 다음 세트 수행 및 입력 시간을 포함함. 인과관계 단정 금지.','기록 순서 (UTC ISO 시각 · 직전 기록과 간격):');
  for(let row of t.rows)lines.push(row.sequence+'. '+(state.exercises.find(e=>e.id===row.exerciseId)?.name||row.exerciseId)+' '+row.weight+'kg × '+row.reps+'회 | '+(row.recordedAt||'시각 미기록')+' | '+({same:'동일 종목',transition:'종목 전환',first:'첫 기록'}[row.type])+' '+formatGap(row.gap));
 }else lines.push('기록 시간: 이전 버전 또는 과거 기록으로 미기록');
 return lines.join('\n');
}
export function exportText(state,period='all'){
 let sessions=[...state.sessions].sort((a,b)=>a.date.localeCompare(b.date));
 if(period==='last')sessions=sessions.slice(-1);
 if(period==='3')sessions=sessions.filter(s=>s.cycle>=Math.max(1,state.settings.cycle-2));
 const lines=['운동 기록 분석용','블라인드 반복수 기록 · 규칙 기반 결산 · 같은 조건에서 첫 세트 상단 '+state.settings.rules.successes+'회 연속 도달 시 증량. 선행 피로 차이가 크면 비교 제한.','루틴: '+DAYS.map(d=>d+' '+state.groups[d].map(g=>g[0]+' '+g[1]+'×'+g[2]+'~'+g[3]).join(', ')).join(' / '),''];
 for(let s of sessions)lines.push(sessionText(state,s),'');
 lines.push('[체중·운동일지]');
 for(let b of [...state.body].sort((a,b)=>b.date.localeCompare(a.date)))lines.push([b.date,b.weight,b.fatPct==null?'':b.fatPct+'%',b.muscle,b.fatMass,activityLabel(state,b.date),b.note].filter(x=>x!==undefined&&x!==null&&x!=='').join(' '));
 lines.push('','[종목별 최근 기록]');
 for(let r of Object.values(state.prev))lines.push(r.name+' '+recordText(r)+' ('+r.day+'·순'+(r.order??'?')+')');
 lines.push('','[중량별 PR]');
 for(let weights of Object.values(state.pr))for(let r of Object.values(weights))lines.push(r.name+' '+recordText(r));
 return lines.join('\n');
}
