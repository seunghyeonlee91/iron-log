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
 return {schemaVersion:1,analysisVersion:3,historyRefs:[],settings:{rules:{successes:2,downGap:2,compareOrder:true},day:'가',cycle:1},groups:structuredClone(GROUPS),exercises:[],starts:{},prev:{},pr:{},streaks:{},sessions:[],body:[],draft:null,lastSettlement:null};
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
 if(input.assists){ex.assists={};for(const day of Object.keys(groups))ex.assists[day]=[...new Set(input.assists[day]||[])].filter(g=>g!==groups[day]&&state.groups[day].some(x=>x[0]===g));}
 if(old)Object.assign(old,ex);else state.exercises.push(ex);
 for(const day of Object.keys(groups))if(!old||weight!==oldWeight||state.starts[contextKey(id,day)]==null)state.starts[contextKey(id,day)]=weight;
 return ex;
}
export function assistGroups(state,ex,day){
 const group=ex?.groups?.[day],available=(state.groups[day]||[]).map(g=>g[0]);
 // Defaults are a configurable assumption, not a measured fatigue estimate.
 return (ex?.assists?.[day]??(group==='숄더프레스'?['측면 어깨']:[])).filter(g=>g!==group&&available.includes(g));
}
export function makeDraft(state,day=state.settings.day,date=dateNow()){
 return {id:uid(),date,day,cycle:state.settings.cycle,sets:[],orderOverrides:{},weights:{},note:'',painNote:'',locker:'',captureVersion:3,groupPlan:structuredClone(state.groups[day]||[]),rulesSnapshot:structuredClone(state.settings.rules),exerciseConfig:{}};
}
export function captureExercise(state,session,id){
 session.exerciseConfig??={};if(session.exerciseConfig[id])return session.exerciseConfig[id];
 const ex=state.exercises.find(e=>e.id===id);if(!ex)return null;
 const g=(session.groupPlan||state.groups[session.day]||[]).find(g=>g[0]===ex.groups[session.day]);
 const t={min:ex.min??g?.[2]??8,max:ex.max??g?.[3]??12};
 return session.exerciseConfig[id]={name:ex.name,group:ex.groups[session.day]||'',assists:assistGroups(state,ex,session.day),target:t,step:ex.step,increaseAt:ex.increaseAt??t.max,startWeight:startWeight(state,ex,session.day)};
}
export const isValidLocker=value=>typeof value==='string'&&value.length>=1&&value.length<=24&&!/[^0-9]/.test(value);
export function setLocker(draft,value){
 if(!isValidLocker(value))throw Error('락커번호는 숫자만 입력하세요. (1~24자리)');
 draft.locker=value;return draft;
}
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
 const sets=session.sets||[], lastById=new Map(),ordinal=new Map();
 const rows=sets.map((s,i)=>{
  const previous=sets[i-1],time=stamp(s.recordedAt),before=stamp(previous?.recordedAt),prior=lastById.get(s.exerciseId),priorTime=stamp(prior?.recordedAt);
  const gap=time!=null&&before!=null&&time>=before?(time-before)/1000:null;
  const resumed=!!prior&&previous?.exerciseId!==s.exerciseId;
  const resumeGap=resumed&&time!=null&&priorTime!=null&&time>=priorTime?(time-priorTime)/1000:null;
  const exerciseSequence=(ordinal.get(s.exerciseId)||0)+1;ordinal.set(s.exerciseId,exerciseSequence);lastById.set(s.exerciseId,s);
  return {id:s.id,exerciseId:s.exerciseId,weight:s.weight,reps:s.reps,recordedAt:time!=null?s.recordedAt:null,sequence:i+1,exerciseSequence,gap,resumed,resumeGap,type:!previous?'first':previous.exerciseId===s.exerciseId?'same':'transition',previousExerciseId:previous?.exerciseId??null};
 });
 const same=rows.filter(r=>r.type==='same'),transition=rows.filter(r=>r.type==='transition'),byExercise={};
 for(const id of ordinal.keys()){const own=rows.filter(r=>r.exerciseId===id);byExercise[id]={same:intervalStats(own.filter(r=>r.type==='same').map(r=>r.gap)),resume:intervalStats(own.filter(r=>r.resumed).map(r=>r.resumeGap))}}
 const first=stamp(rows[0]?.recordedAt),last=stamp(rows.at(-1)?.recordedAt);
 const span=first!=null&&last!=null&&last>=first? (last-first)/1000:null;
 return {rows,same:intervalStats(same.map(r=>r.gap)),transition:intervalStats(transition.map(r=>r.gap)),byExercise,span,timed:rows.filter(r=>r.recordedAt).length};
}
// Display-only alternating-set detection. Do not infer actual rest or change comparison rules.
// Two full A/B pairs in recorded order are required; isolated returns are not supersets.
export function alternatingBlocks(session){
 const sets=session?.sets||[],out=[];
 for(let i=0;i+3<sets.length;){
  const a=sets[i]?.exerciseId,b=sets[i+1]?.exerciseId;
  if(!a||!b||a===b){i++;continue}
  let j=i;
  while(j<sets.length&&sets[j].exerciseId===((j-i)%2?b:a)){
   const time=stamp(sets[j].recordedAt),prior=j>i?stamp(sets[j-1].recordedAt):null;
   if(time==null||(j>i&&(prior==null||time<prior)))break;
   j++;
  }
  const pairs=Math.floor((j-i)/2);
  if(pairs<2){i++;continue}
  const end=i+pairs*2,key=(i+1)+'-'+end;
  out.push({key,start:i+1,end,exerciseIds:[a,b],pairs});
  i=end;
 }
 return out;
}
export function supersetLabels(session,confirmed=session?.supersetConfirmed||[]){
 const keys=new Set(Array.isArray(confirmed)?confirmed:[]);
 return alternatingBlocks(session).map(block=>({...block,confirmed:keys.has(block.key)}));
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
// Auto-fill only a missing or previously calculated value; manually entered measurements win.
export function bodyAutoFill(input,changed,derived=null){
 const values={...input};
 const nonempty=v=>v!=null&&String(v).trim()!=='';
 const valid=v=>nonempty(v)&&Number.isFinite(Number(v));
 if(changed===derived)return {values,derived:null}; // editing a calculated value makes it manual
 if(['fatPct','fatMass'].includes(changed)&&!nonempty(values[changed])){
  if(derived)values[derived]='';
  return {values,derived:null};
 }
 const w=Number(values.weight);
 if(!valid(values.weight)||w<=0){
  if(derived)values[derived]='';
  return {values,derived:null};
 }
 const from=derived==='fatPct'?'fatMass':derived==='fatMass'?'fatPct':
  !nonempty(values.fatPct)&&nonempty(values.fatMass)?'fatMass':
  !nonempty(values.fatMass)&&nonempty(values.fatPct)?'fatPct':null;
 if(!from)return {values,derived:null};
 const to=from==='fatMass'?'fatPct':'fatMass',x=Number(values[from]),max=from==='fatMass'?w:100;
 if(!valid(values[from])||x<0||x>max){
  if(derived)values[to]='';
  return {values,derived:null};
 }
 values[to]=(from==='fatMass'?x/w*100:x/100*w).toFixed(1);
 return {values,derived:to};
}
export function bodyRunning(body){return body?.runningEdited?!!body.running:!!body?.running||String(body?.activity||'').includes('런')}
export function activityLabel(state,date){
 const body=state.body.find(x=>x.date===date)||{};
 const settled=state.sessions.filter(x=>x.date===date);
 let label=settled.length?settled.map(x=>{const a=sessionAnalysis(state,x);return x.day+(a.verdict==='보류'?'?':a.verdict)+(a.note?'('+a.note+')':'')}).join(' · '):String(body.activity||'').trim();
 if(!settled.length&&body.runningEdited)label=label.replaceAll('런','').trim();
 if(bodyRunning(body)&&!label.includes('런'))label=label&&label!=='휴'?label+' · 런':'런';
 return label||'미기록';
}
// Diary calendar: dates are local day keys; UTC arithmetic prevents DST/week boundary errors.
export const WEEKDAYS=['일','월','화','수','목','금','토'];
function dayMs(key){
 if(typeof key!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(key))return null;
 const n=Date.parse(key+'T00:00:00Z');
 return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===key?n:null;
}
export const validDayKey=key=>dayMs(key)!=null;
export function weekdayLabel(key){const n=dayMs(key);return n==null?'':WEEKDAYS[new Date(n).getUTCDay()]}
export function calendarCells(month){
 const first=dayMs(month+'-01');if(first==null)return [];
 const d=new Date(first),offset=d.getUTCDay(),last=new Date(first);last.setUTCMonth(last.getUTCMonth()+1);
 const count=Math.round((last-first)/86400000),cells=Array(offset).fill(null);
 for(let i=0;i<count;i++)cells.push(new Date(first+i*86400000).toISOString().slice(0,10));
 while(cells.length%7)cells.push(null);
 return cells;
}
export function shiftMonth(month,offset){
 const first=dayMs(month+'-01');if(first==null)return dateNow().slice(0,7);
 const d=new Date(first);d.setUTCMonth(d.getUTCMonth()+offset);return d.toISOString().slice(0,7);
}
function legacyDiaryDays(activity){
 // Only recognized short activity codes, not Korean words in free-form notes.
 const clean=String(activity||'').replace(/\([^)]*\)/g,'').trim();
 return [...new Set(clean.split(/[\s·,;/+]+/).filter(v=>/^[가등어팔하](?:[상유하?])?(?:런|측|삼|이)*$/.test(v)).map(v=>v[0]))];
}
export function diaryWorkouts(state){
 const result=new Map(),add=(date,day,source)=>{
  if(!validDayKey(date)||!DAYS.includes(day))return;
  if(!result.has(date))result.set(date,{days:[],sources:[]});
  const entry=result.get(date);if(!entry.days.includes(day))entry.days.push(day);if(!entry.sources.includes(source))entry.sources.push(source);
 };
 for(const s of state.sessions||[])if(s.sets?.length)add(s.date,s.day,'확정');
 for(const r of state.historyRefs||[])if(r.sets?.length)add(r.date,r.day,'과거 참조');
 for(const b of state.body||[])if(!result.has(b.date))for(const d of legacyDiaryDays(b.activity))add(b.date,d,'기존 일지');
 return result;
}
export function workoutFrequency(state,end=dateNow(),workouts=diaryWorkouts(state)){
 const endMs=dayMs(end);
 const dates=[...(state.sessions||[]),...(state.historyRefs||[])].filter(r=>r.sets?.length&&DAYS.includes(r.day)&&Number.isInteger(r.cycle)&&r.cycle>=1&&validDayKey(r.date)&&r.date<=end).map(r=>r.date).sort();
 const inferred=dates[0]||null,custom=state.settings?.fiveSplitStart;
 const start=validDayKey(custom)&&custom<=end?custom:inferred;
 if(!start||endMs==null)return {start:null,end,days:0,elapsed:0,weekly:null,manual:false,byDay:Object.fromEntries(DAYS.map(day=>[day,{days:0,weekly:null}]))};
 const elapsed=Math.round((endMs-dayMs(start))/86400000)+1;
 const entries=[...workouts.entries()].filter(([date])=>date>=start&&date<=end);
 const days=entries.length;
 const byDay=Object.fromEntries(DAYS.map(day=>{
  const n=entries.filter(([,entry])=>entry.days.includes(day)).length;
  return [day,{days:n,weekly:n*7/elapsed}];
 }));
 return {start,end,days,elapsed,weekly:days*7/elapsed,manual:start===custom,byDay};
}
function historicalConfig(state,session,id){
 const snap=session.exerciseConfig?.[id];if(snap)return snap;
 const prev=session.records?.find(r=>r.exerciseId===id);
 const ex=state.exercises.find(e=>e.id===id);
 if(session.captureVersion===3&&!session.settledAt&&ex){
  const plan=session.groupPlan||state.groups[session.day]||[],g=plan.find(x=>x[0]===ex.groups[session.day]),t={min:ex.min??g?.[2]??8,max:ex.max??g?.[3]??12};
  return {name:ex.name,group:ex.groups[session.day]||'',assists:assistGroups(state,ex,session.day),target:t,step:ex.step,increaseAt:ex.increaseAt??t.max,startWeight:startWeight(state,ex,session.day)};
 }
 const group=prev?.group??ex?.groups?.[session.day]??'';
 return {name:prev?.name||ex?.name||id,group,assists:group==='숄더프레스'?['측면 어깨']:[],inferred:true,target:null};
}
// Planning categories remain separate. Fatigue categories estimate shared muscle involvement.
function muscleGroup(day,group){
 if(day==='가'&&['인클라인','플랫','플라이'].includes(group))return '가슴';
 if(day==='등'){
  if(['광배 풀다운','광배 로우'].includes(group))return '광배';
  if(group==='등상부 로우')return '등상부';
 }
 if(day==='하'&&['레그프레스','레그익스텐션'].includes(group))return '대퇴사두';
 return group;
}
function fatigueConfig(day,config){
 const group=muscleGroup(day,config.group);
 // A category-level approximation, not an anatomy/technique measurement.
 const defaults=day==='하'&&config.group==='레그프레스'?['힙쓰러스트']:
  day==='등'&&group==='등상부'?['광배 로우','광배 풀다운']:
  day==='등'&&group==='광배'?['등상부 로우']:[];
 const assists=[...(config.assists||[]),...defaults].map(g=>muscleGroup(day,g)).filter(g=>g!==group);
 return {...config,fatigueGroup:group,fatigueAssists:[...new Set(assists)]};
}
export function summarize(state,session){
 const timed=timingAnalysis(session),ids=[...new Set(session.sets.map(s=>s.exerciseId))];
 const configs=new Map(ids.map(id=>[id,fatigueConfig(session.day,historicalConfig(state,session,id))]));
 const chronological=session.captureVersion===3||timed.timed===session.sets.length&&timed.timed>0;
 return ids.map((id,i)=>{
  const config=configs.get(id),old=session.records?.find(r=>r.exerciseId===id),idx=session.sets.findIndex(s=>s.exerciseId===id);
  // Old grouped imports did not capture actual interleaving. Do not infer their order.
  const order=chronological?i+1:old?.order??null,preceding=chronological?idx:old?.preceding??null;
  const sets=timed.rows.filter(s=>s.exerciseId===id).map(s=>{
   const prior=chronological?session.sets.slice(0,s.sequence-1):null;
   const direct=prior?prior.filter(x=>configs.get(x.exerciseId)?.fatigueGroup===config.fatigueGroup).length:null;
   const indirect=prior?prior.filter(x=>{const c=configs.get(x.exerciseId);return c?.fatigueGroup!==config.fatigueGroup&&c?.fatigueAssists?.includes(config.fatigueGroup)}).length:null;
   return {weight:Number(s.weight),reps:Number(s.reps),sequence:chronological?s.sequence:null,exerciseSequence:s.exerciseSequence,preceding:prior?.length??null,directPreceding:direct,indirectPreceding:indirect,...(s.recordedAt?{recordedAt:s.recordedAt}:{}),...(s.gap!=null?{gapSeconds:s.gap,gapType:s.type,previousExerciseId:s.previousExerciseId}:{}),...(s.resumed&&chronological?{resumed:true,resumeGap:s.resumeGap}:{})};
  });
  return {exerciseId:id,name:config.name,group:config.group,assists:config.assists,fatigueGroup:config.fatigueGroup,fatigueAssists:config.fatigueAssists,configInferred:!!config.inferred,target:config.target,increaseAt:config.increaseAt??null,day:session.day,date:session.date,cycle:session.cycle,sessionId:session.id,order,preceding,directPreceding:sets[0]?.directPreceding??null,indirectPreceding:sets[0]?.indirectPreceding??null,sets};
 });
}
export function recordText(rec){
 if(!rec?.sets?.length)return '—';
 const chunks=[];let last;
 for(let s of rec.sets){if(last!==s.weight){chunks.push([s.weight,s.reps]);last=s.weight}else chunks.at(-1).push(s.reps)}
 return chunks.map(c=>c.join(' ')).join('. ');
}
export function groupCounts(state,session){
 const plan=session.groupPlan||state.groups[session.day]||[];
 if(!session.groupPlan&&session.settledAt&&session.result?.counts)return structuredClone(session.result.counts);
 const unknown=!session.groupPlan&&state.sessions.some(s=>s.id===session.id)&&!session.result?.counts;
 return plan.map(([name,planned])=>({name,planned:unknown?null:planned,actual:session.sets.filter(s=>historicalConfig(state,session,s.exerciseId).group===name).length}));
}
const sumReps=(sets,n=sets.length)=>sets.slice(0,n).reduce((sum,s)=>sum+s.reps,0);
const recordKey=r=>JSON.stringify([r.exerciseId,r.day,r.date||null,r.sets.map(s=>[s.weight,s.reps])]);
function validRecord(r){return r&&r.exerciseId&&Array.isArray(r.sets)&&r.sets.length&&r.sets.every(s=>Number.isFinite(s.weight)&&Number.isInteger(s.reps))}
function allRecords(state,session=null){
 const stop=session?state.sessions.findIndex(s=>s.id===session.id):-1;
 const actual=state.sessions.map((s,i)=>({s,i})).filter(({s,i})=>!session||s.date<session.date||s.date===session.date&&(stop<0||i<stop)).sort((a,b)=>a.s.date.localeCompare(b.s.date)||a.i-b.i).flatMap(({s})=>summarize(state,s));
 const keys=new Set(actual.map(recordKey));
 const refs=(state.historyRefs||[]).filter(r=>validRecord(r)&&(!session||((r.date||r.knownBefore)&& (r.date||r.knownBefore)<=session.date||!session.settledAt&&!r.date&&!r.knownBefore))&&!keys.has(recordKey(r)));
 return [...refs,...actual].sort((a,b)=>(a.date||a.knownBefore||'').localeCompare(b.date||b.knownBefore||''));
}
export function matchedPrefix(a,b){
 if(!a?.sets?.length||!b?.sets?.length)return 0;
 // Same exercise-local ordinal AND same prior weight pattern. Never shift a later lighter set into set 1.
 let i=0;while(i<Math.min(a.sets.length,b.sets.length)&&a.sets[i].weight===b.sets[i].weight)i++;
 return i;
}
export function compareRecords(prev,rec,rules={}){
 const count=matchedPrefix(prev,rec);
 if(!count)return {status:'새 기준',confidence:'없음',count:0,delta:null,note:prev?'첫 세트 중량 또는 중량 순서 변경 · 동일 조건 기준 새로 수집':'비교할 이전 기록 없음'};
 const before=sumReps(prev.sets,count),after=sumReps(rec.sets,count),delta=after-before;
 const status=Math.abs(delta)<=count?'유지':delta>0?'상승':'하락';
 let confidence='높음',reasons=[];
 if(rules.compareOrder!==false){
  if(prev.directPreceding==null||rec.directPreceding==null||prev.preceding==null||rec.preceding==null){confidence='낮음';reasons.push('이전 또는 현재 운동 순서/부위 선행 세트 미확인')}
  else {
   const directDiff=Math.abs(prev.directPreceding-rec.directPreceding),totalDiff=Math.abs(prev.preceding-rec.preceding),indirectDiff=Math.abs((prev.indirectPreceding??0)-(rec.indirectPreceding??0));
   if(directDiff>1||totalDiff>3||indirectDiff>1){confidence='낮음';reasons.push('선행 운동 조건 차이')}
   else if(directDiff||totalDiff||indirectDiff||prev.order!==rec.order||prev.configInferred||rec.configInferred){confidence='보통';reasons.push('선행 조건 차이 또는 과거 부위 분류 추정')}
   // A return after intervening exercises is not equivalent to continuous work.
   if(rec.sets.slice(0,count).some((s,i)=>s.resumed!==prev.sets[i]?.resumed&&(s.resumed||prev.sets[i]?.resumed)||s.directPreceding!=null&&prev.sets[i]?.directPreceding!=null&&Math.abs(s.directPreceding-prev.sets[i].directPreceding)>1||s.preceding!=null&&prev.sets[i]?.preceding!=null&&Math.abs(s.preceding-prev.sets[i].preceding)>3)){confidence='낮음';reasons.push('종목 재개 조건 차이')}
  }
 }else{confidence='보통';reasons.push('선행 조건 비교 설정 해제')}
 if(count<Math.min(prev.sets.length,rec.sets.length))reasons.push('중량 패턴이 달라 이후 세트 제외');
 return {status,confidence,count,before,after,delta,averageDelta:delta/count,firstDelta:rec.sets[0].reps-prev.sets[0].reps,pct:before?100*delta/before:null,note:count+'세트 '+before+' → '+after+'회 ('+(delta>0?'+':'')+delta+'회)'+(reasons.length?' · '+reasons.join(' · '):' · 유사 선행 조건')};
}
function prInfo(history,rec){
 const matched=history.filter(r=>r.exerciseId===rec.exerciseId&&matchedPrefix(r,rec)>0);
 const firstBest=matched.reduce((best,r)=>!best||r.sets[0].reps>best.sets[0].reps?r:best,null);
 const n=matched.reduce((max,r)=>Math.max(max,matchedPrefix(r,rec)),0);
 const setBest=n>=2?matched.filter(r=>matchedPrefix(r,rec)>=n).reduce((best,r)=>!best||sumReps(r.sets,n)>sumReps(best.sets,n)?r:best,null):null;
 const firstPR=!!firstBest&&rec.sets[0].reps>firstBest.sets[0].reps;
 const matchedDelta=setBest?sumReps(rec.sets,n)-sumReps(setBest.sets,n):null;
 // The raw sum maximum is preserved; the aggregate PR badge requires a change outside the ±1/set band.
 const matchedPR=matchedDelta!=null&&matchedDelta>n;
 return {firstPR,matchedPR,pr:firstPR||matchedPR,previousPR:firstBest,matchedBest:setBest,matchedCount:n,matchedDelta,baseline:!firstBest};
}
function prPreferred(prior,r){
 if(!prior)return true;
 if(r.sets[0].reps!==prior.sets[0].reps)return r.sets[0].reps>prior.sets[0].reps;
 const n=matchedPrefix(prior,r);return n>=2&&sumReps(r.sets,n)>sumReps(prior.sets,n);
}
export function prCatalog(state){
 const buckets=new Map();
 for(const r of allRecords(state)){
  const id=r.exerciseId,w=String(r.sets[0].weight),key=id+'@'+w;
  if(!buckets.has(key))buckets.set(key,{id,weight:r.sets[0].weight,name:r.name,first:r,prefixes:new Map()});
  const b=buckets.get(key);
  if(prPreferred(b.first,r))b.first=r;
  for(let n=2;n<=r.sets.length;n++){
   const pattern=r.sets.slice(0,n).map(x=>x.weight),k=pattern.join(','),total=sumReps(r.sets,n);
   const old=b.prefixes.get(k);
   if(!old)b.prefixes.set(k,{n,pattern,total,record:r,count:1});
   else{old.count++;if(total>old.total){old.total=total;old.record=r}}
  }
 }
 return [...buckets.values()].map(b=>({...b,prefixes:[...b.prefixes.values()].filter(x=>x.count>=2).sort((a,b)=>b.n-a.n||b.total-a.total)}));
}
export function refreshRecordCaches(state){
 const prev={},pr={};
 for(const rec of allRecords(state)){
  if(rec.referenceKind!=='pr')prev[contextKey(rec.exerciseId,rec.day)]=rec;
  const w=String(rec.sets[0].weight);pr[rec.exerciseId]??={};
  if(prPreferred(pr[rec.exerciseId][w],rec))pr[rec.exerciseId][w]=rec;
 }
 state.prev=prev;state.pr=pr;return state;
}
// One-time migration: only keep reference records that are not already present as raw sessions.
// Earlier erroneous cached PRs derived from sessions are deliberately discarded and recalculated.
export function needsMigration(state){return state.analysisVersion!==3||!Array.isArray(state.historyRefs)||state.sessions.some(s=>s.result?.details?.length&&s.result.analysisVersion!==3)}
export function migrateState(input){
 const state=validateState(input);if(!needsMigration(state))return {state,changed:false};
 const actual=state.sessions.flatMap(s=>summarize(state,s)),actualKeys=new Set(actual.map(recordKey)),refs=new Map();
 function add(r,before=null,kind='prev'){
  if(!validRecord(r)||!state.exercises.some(e=>e.id===r.exerciseId))return;
  const key=recordKey(r);if(actualKeys.has(key))return;
  if(!r.date&&actual.some(a=>a.exerciseId===r.exerciseId&&a.day===r.day&&JSON.stringify(a.sets.map(t=>[t.weight,t.reps]))===JSON.stringify(r.sets.map(t=>[t.weight,t.reps]))))return;
  const old=refs.get(key);if(!old||kind==='prev'&&old.referenceKind==='pr'||before&&(!old.knownBefore||before<old.knownBefore))refs.set(key,{...structuredClone(r),legacyReference:true,referenceKind:old?.referenceKind==='prev'?'prev':kind,...(before?{knownBefore:before}:{})});
 }
 for(const r of state.historyRefs||[])add(r,r.knownBefore||null,r.referenceKind||'prev');
 for(const s of state.sessions)for(const d of (s.legacyResult||s.result)?.details||[]){add(d.previous,s.date);add(d.previousPR,s.date,'pr')}
 for(const r of Object.values(state.prev||{}))add(r);
 for(const w of Object.values(state.pr||{}))for(const r of Object.values(w||{}))add(r,null,'pr');
 state.historyRefs=[...refs.values()];state.analysisVersion=3;refreshRecordCaches(state);
 // Correct v1.x auto-derived session caches, retain the exact prior result for audit.
 const corrections=state.sessions.filter(s=>s.result?.details?.length&&s.result.analysisVersion!==3).map(s=>({s,p:previewSettlement(state,s)}));
 for(const {s,p} of corrections){
  s.legacyResult=structuredClone(s.result);
  s.result={...s.result,analysisVersion:3,verdict:p.verdict,note:p.notes.join('·'),details:p.results.map(r=>{
   const old=s.legacyResult.details.find(d=>d.exerciseId===r.rec.exerciseId);
   return {...old,exerciseId:r.rec.exerciseId,name:r.rec.name,status:r.p.status,note:r.p.note,previous:r.prev,previousPR:r.previousPR,firstPR:r.firstPR,matchedPR:r.matchedPR,pr:r.pr,next:old?.next??r.next,advice:old?.advice??r.advice};
  })};
 }
 return {state,changed:true};
}
export function previewSettlement(state,session){
 const records=summarize(state,session),counts=groupCounts(state,session);
 const rules=session.rulesSnapshot||state.settings.rules||emptyState().settings.rules,history=allRecords(state,session);
 const results=records.map(rec=>{
  const config=historicalConfig(state,session,rec.exerciseId),key=contextKey(rec.exerciseId,session.day);
  const own=history.filter(r=>r.exerciseId===rec.exerciseId&&r.day===session.day);
  const comparableHistory=own.filter(r=>r.referenceKind!=='pr'),prev=comparableHistory.at(-1)||null;
  const firstOfficial=comparableHistory.find(r=>r.cycle>=1&&validDayKey(r.date)&&matchedPrefix(r,rec)>0)||null;
  // First official same-pattern session is its own baseline; adaptation still informs PREV/PR.
  const base=firstOfficial||(rec.cycle>=1?rec:null);
  const p=compareRecords(prev,rec,rules),baseComparison=firstOfficial?compareRecords(base,rec,rules):{status:'새 기준',confidence:'없음',count:0,delta:null,note:base?'정식 사이클 첫 동일 중량 기준':'적응기 · 정식 BASE 미등록'},prs=prInfo(history,rec);
  const first=rec.sets[0],t=config.target,oldDetail=session.result?.details?.find(r=>r.exerciseId===rec.exerciseId);
  let next=first.weight,advice='유지',streak=0;
  const threshold=config.increaseAt??t?.max;
  if(!t){next=oldDetail?.next??first.weight;advice='당시 목표 범위 미기록 · '+(oldDetail?'당시 적용 중량 표시':'추천 보류')}
  else if(first.reps>=threshold){
   streak=1;let current=rec;
   for(let i=comparableHistory.length-1;i>=0;i--){const prior=comparableHistory[i],cmp=compareRecords(prior,current,rules);if(!cmp.count||cmp.confidence!=='높음'||prior.sets[0].reps<threshold||!prior.target||prior.target.max!==t.max||(prior.increaseAt??prior.target.max)!==threshold)break;streak++;current=prior}
   if(streak>=rules.successes){next=Number((first.weight+(Number(config.step)||0)).toFixed(3));if(next>first.weight){advice='증량';streak=0}else advice='증량 후보(단위 확인)'}
   else advice='상단 충족 '+streak+'/'+rules.successes;
  }else if(first.reps<=t.min-rules.downGap){
   const lower=rec.sets.filter(x=>x.weight<first.weight&&x.reps>=t.min).sort((a,b)=>b.weight-a.weight)[0];
   next=lower?.weight??Math.max(0,Number((first.weight-(Number(config.step)||0)).toFixed(3)));
   advice=next<first.weight?'중량 하향':'하한 미달 · 중량 검토';
  }else if(first.reps<t.min){advice='하한 미달 · 다음 기록 확인'}
  return {rec,prev,base,baseComparison,p,...prs,next,advice,streak,key,target:t,intervalNotes:intervalFeedback(prev,rec)};
 });
 const compared=results.filter(r=>r.p.count),trusted=compared.filter(r=>r.p.confidence!=='낮음');
 const enough=trusted.length>=Math.ceil(results.length/2),pool=enough?trusted:compared;
 const up=pool.filter(r=>r.p.status==='상승').length,down=pool.filter(r=>r.p.status==='하락').length;
 const verdict=!pool.length||compared.length<Math.ceil(results.length/2)?'보류':up>pool.length/2?'상':down>pool.length/2?'하':'유';
 const notes=trusted.filter(r=>r.p.status==='상승').map(r=>r.rec.name+'상');
 return {records,results,counts,timing:timingAnalysis(session),planned:counts.some(x=>x.planned==null)?session.result?.planned??null:counts.reduce((s,x)=>s+x.planned,0),actual:session.sets.length,verdict,notes,confidence:!pool.length?'없음':compared.length<Math.ceil(results.length/2)?'낮음 · 비교 부족':enough?'보통 이상':'낮음 · 잠정'};
}
export function sessionAnalysis(state,session){
 const p=previewSettlement(state,session),r=session.result||{};
 // Imported human annotations without analysis details are historical, not algorithm outputs.
 const legacyManual=!session.captureVersion&&!r.details?.length;
 const verdict=r.manualVerdict??(legacyManual?r.verdict||p.verdict:p.verdict);
 const note=r.manualNote??(legacyManual?r.note||'':p.notes.join('·'));
 return {...p,verdict,note,legacyManual,original:session.legacyResult||r};
}
export function commitSettlement(state,session,preview,overrides={}){
 if(!session.sets.length)throw Error('기록이 없습니다.');
 if(state.sessions.some(x=>x.id===session.id))throw Error('이미 결산한 운동입니다.');
 if(needsMigration(state))migrateState(state);
 for(const id of new Set(session.sets.map(t=>t.exerciseId)))if(session.captureVersion===3)captureExercise(state,session,id);
 const selected=overrides.verdict||preview.verdict,note=overrides.note??preview.notes.join('·'),date=session.date,day=session.day;
 const settled=structuredClone(session);delete settled.locker;delete settled.weights;
 const confirmed=supersetLabels(session,overrides.supersets||[]).filter(b=>b.confirmed).map(b=>b.key);
 if(confirmed.length)settled.supersetConfirmed=confirmed;else delete settled.supersetConfirmed;
 settled.records=preview.records;settled.result={analysisVersion:3,verdict:selected,note,planned:preview.planned,actual:preview.actual,counts:preview.counts,
  ...(selected!==preview.verdict?{manualVerdict:selected}:{}),...(note!==preview.notes.join('·')?{manualNote:note}:{}),
  details:preview.results.map(r=>({exerciseId:r.rec.exerciseId,name:r.rec.name,status:r.p.status,note:r.p.note,previous:r.prev?structuredClone(r.prev):null,previousPR:r.previousPR?structuredClone(r.previousPR):null,pr:r.pr,firstPR:r.firstPR,matchedPR:r.matchedPR,next:overrides.weights?.[r.key]??r.next,advice:r.advice}))};
 settled.settledAt=new Date().toISOString();
 for(const r of preview.results){
  const next=Number(overrides.weights?.[r.key]??r.next);state.starts[r.key]=next;
  state.streaks[r.key]={count:next===r.rec.sets[0].weight?r.streak:0,weight:r.rec.sets[0].weight};
 }
 state.sessions.push(settled);state.lastSettlement=settled.id;refreshRecordCaches(state);
 if(!state.body.some(x=>x.date===date))state.body.push({date});
 state.settings.day=DAYS[(DAYS.indexOf(day)+1)%DAYS.length];
 state.settings.cycle=day==='하'?session.cycle+1:session.cycle;state.draft=null;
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
export function prLabel(r){return [r.firstPR?'첫 세트 PR':null,r.matchedPR?r.matchedCount+'세트 합계 PR':null,r.baseline?'새 중량 기준':null].filter(Boolean).join(' · ')}
export function comparisonText(c){return c?.count?c.status+' · '+c.note+' · 신뢰도 '+c.confidence:'새 기준 · '+(c?.note||'비교 자료 없음')}
export function sessionText(state,s,preview=null,overrides={}){
 const a=preview||sessionAnalysis(state,s),t=a.timing,recs=a.records;
 const verdict=overrides.verdict??a.verdict,note=overrides.note??(preview?a.notes.join('·'):a.note);
 const lines=[preview?'[미확정 결산 미리보기 — 정식 기록 아님]':'[운동 결산 기록]',s.date+' '+s.day+'('+DAY_TITLES[s.day]+') '+s.cycle+'사이클 · '+s.sets.length+'세트 · '+verdict+(note?' · '+note:''),'계획 '+(a.planned??'미기록')+'세트 / 수행 '+s.sets.length+'세트 · 종합 비교 신뢰도 '+a.confidence,'부위별: '+a.counts.map(c=>c.name+' '+c.actual+'/'+(c.planned??'?')).join(' / ')];
 const blocks=supersetLabels(s,preview?(overrides.supersets||[]):s.supersetConfirmed);
 for(const b of blocks){
  const names=b.exerciseIds.map(id=>recs.find(r=>r.exerciseId===id)?.name||s.exerciseConfig?.[id]?.name||state.exercises.find(e=>e.id===id)?.name||id);
  lines.push((b.confirmed?'슈퍼세트 확인':'교대 수행 감지 (슈퍼세트 미확인)')+': '+names.join(' ↔ ')+' · 전체 '+b.start+'~'+b.end+'세트 · '+b.pairs+'회 교대 (판정/PR/증량 규칙 미반영)');
 }
 if(s.day==='하')lines.push('선행 부위 분류: 레그프레스/레그익스텐션 = 대퇴사두 직접, 레그프레스 = 힙쓰러스트 부위 간접 (계획 세트수와 분리한 추정 분류)');
 if(s.note)lines.push('운동 메모: '+s.note);if(s.painNote)lines.push('통증 메모: '+s.painNote);
 if(!preview&&a.original?.verdict&&(a.original.verdict!==verdict||(a.original.note||'')!==note))lines.push('당시 저장 판정: '+a.original.verdict+(a.original.note?' · '+a.original.note:'')+' (현재 로직 재계산과 구분)');
 const body=state.body.find(b=>b.date===s.date);
 if(body)lines.push('일지: '+[body.weight>0?body.weight+'kg':'',body.fatPct!=null?body.fatPct+'%':'',body.muscle!=null?'골격근량 '+body.muscle+'kg':'',body.fatMass!=null?'체지방량 '+body.fatMass+'kg':'',bodyRunning(body)?'러닝':'',body.note].filter(Boolean).join(' · '));
 for(let r of recs)lines.push((r.order??'?')+'. '+r.name+' '+recordText(r)+' (선행 전체 '+(r.preceding??'?')+'세트 · 직접 '+(r.directPreceding??'?')+' · 간접 '+(r.indirectPreceding??'?')+(r.configInferred?' · 과거 부위 추정':'')+' · 목표 '+(r.target?r.target.min+'~'+r.target.max+'회':'미기록')+')');
 for(const r of a.results){
  const applied=s.result?.details?.find(d=>d.exerciseId===r.rec.exerciseId)?.next;
  lines.push(' - '+r.rec.name+' | BASE '+recordText(r.base)+(r.base?' ('+(r.base.date||'날짜 미기록')+')':'')+' | PREV '+recordText(r.prev)+(r.prev?' ('+(r.prev.date||'날짜 미기록')+')':'')+' | 기존 첫세트 PR '+recordText(r.previousPR)+' | '+comparisonText(r.p)+' | '+(prLabel(r)?prLabel(r)+' | ':'')+'다음 중량 '+(overrides.weights?.[r.key]??r.next)+'kg ('+r.advice+')'+(!preview&&applied!=null&&applied!==r.next?' · 당시 적용 '+applied+'kg':''));
  if(r.baseComparison.count)lines.push('   최초 대비: '+comparisonText(r.baseComparison)+(r.baseComparison.pct!=null?' · '+r.baseComparison.pct.toFixed(1)+'% 반복수 변화':''));else if(r.base)lines.push('   최초 대비: '+r.baseComparison.note);
  if(r.matchedBest)lines.push('   동일 '+r.matchedCount+'세트 기존 합계 최고: '+sumReps(r.matchedBest.sets,r.matchedCount)+'회'+(r.matchedDelta>0&&!r.matchedPR?' · 오늘 합계 +'+r.matchedDelta+'회 (유지 범위)':''));
  const time=t.byExercise[r.rec.exerciseId];if(time?.same.count)lines.push('   동일 종목 연속 간격: 평균 '+formatGap(time.same.average)+' / 중앙값 '+formatGap(time.same.median)+' (n='+time.same.count+')');
  if(time?.resume.count)lines.push('   중단 후 복귀 간격: 평균 '+formatGap(time.resume.average)+' (다른 종목 수행 포함, n='+time.resume.count+')');
  for(let n of r.intervalNotes||[])lines.push('   시간 참고: '+n);
 }
 if(t.timed){
  lines.push('','[기록 시간 분석]','첫~마지막 기록 경과: '+formatGap(t.span),'동일 종목 연속 기록 간격 평균 '+formatGap(t.same.average)+' / 중앙값 '+formatGap(t.same.median)+' (n='+t.same.count+')','종목 전환 기록 간격 평균 '+formatGap(t.transition.average)+' / 중앙값 '+formatGap(t.transition.median)+' (n='+t.transition.count+')','기록 간격은 실제 휴식시간이 아니라 다음 세트 수행 및 입력 시간을 포함함. 인과관계 단정 금지.','기록 순서 (UTC ISO 시각 · 직전 기록과 간격):');
  for(let row of t.rows){const r=recs.find(r=>r.exerciseId===row.exerciseId),v=r?.sets[row.exerciseSequence-1];lines.push(row.sequence+'. '+(r?.name||row.exerciseId)+' '+row.weight+'kg × '+row.reps+'회 | 종목 '+row.exerciseSequence+'세트 | 선행 전체 '+(v?.preceding??'?')+' · 직접 '+(v?.directPreceding??'?')+' · 간접 '+(v?.indirectPreceding??'?')+' | '+(row.recordedAt||'시각 미기록')+' | '+(row.resumed?'종목 재개 (복귀 '+formatGap(row.resumeGap)+')':({same:'동일 종목',transition:'종목 전환',first:'첫 기록'}[row.type]))+' '+formatGap(row.gap))}
 }else lines.push('기록 시간: 이전 버전 또는 과거 기록으로 미기록');
 return lines.join('\n');
}
export function exportText(state,period='all'){
 let sessions=[...state.sessions].sort((a,b)=>a.date.localeCompare(b.date));
 if(period==='last')sessions=sessions.slice(-1);
 if(period==='3')sessions=sessions.filter(s=>s.cycle>=Math.max(1,state.settings.cycle-2));
 const lines=['운동 기록 분석용','블라인드 반복수 기록 · 규칙 기반 결산 · 동일 종목·세트 순서 및 중량 패턴의 공통 세트 합계 비교. 세트당 ±1회 이내 유지. 선행 피로 차이는 신뢰도에 반영. 다음 중량은 당시 규칙 기반.','루틴: '+DAYS.map(d=>d+' '+state.groups[d].map(g=>g[0]+' '+g[1]+'×'+g[2]+'~'+g[3]).join(', ')).join(' / '),''];
 for(let s of sessions)lines.push(sessionText(state,s),'');
 lines.push('[체중·운동일지]');
 for(let b of [...state.body].sort((a,b)=>b.date.localeCompare(a.date)))lines.push([b.date,b.weight,b.fatPct==null?'':b.fatPct+'%',b.muscle,b.fatMass,activityLabel(state,b.date),b.note].filter(x=>x!==undefined&&x!==null&&x!=='').join(' '));
 lines.push('','[종목별 최근 기록]');
 for(let r of Object.values(state.prev))lines.push(r.name+' '+recordText(r)+' ('+r.day+'·순'+(r.order??'?')+')');
 lines.push('','[중량별 첫 세트 최고 기록]');
 for(let weights of Object.values(state.pr))for(let r of Object.values(weights))lines.push(r.name+' '+recordText(r));
 return lines.join('\n');
}
