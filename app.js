import {prCatalog,needsMigration,migrateState,sessionAnalysis,prLabel,comparisonText,captureExercise,alternatingBlocks,supersetLabels,WEEKDAYS,validDayKey,weekdayLabel,calendarCells,shiftMonth,diaryWorkouts,workoutFrequency,setLocker,isValidLocker,bodyAutoFill,assistGroups,DAYS,DAY_TITLES,addRecordedSet,timingAnalysis,intervalStats,formatGap,activityLabel,bodyRunning,sessionText,cloudSnapshot,mergeRemoteState,discardDraft,emptyState,uid,dateNow,fmt,contextKey,startWeight,target,currentExercises,hiddenExercises,isExerciseHidden,setExerciseHidden,reorderExercise,updateExercise,makeDraft,groupCounts,previewSettlement,commitSettlement,recordText,meanWeight,validateState,exportText,summarize} from './core.js?v=1.6.0';
import {get,getMany,putManyChecked} from './storage.js?v=1.6.0';
import * as cloud from './supabase.js?v=1.6.0';
const el=(q,root=document)=>root.querySelector(q);
const root=el('#app'),dlg=el('#dialog'),toastEl=el('#toast');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullDay={가:'가슴',등:'등',어:'어깨',팔:'팔',하:'하체'};
const readJSON=(key,fallback)=>{try{return JSON.parse(globalThis.localStorage?.getItem(key)||'null')??fallback}catch{return fallback}};
const writeJSON=(key,value)=>{try{globalThis.localStorage?.setItem(key,JSON.stringify(value))}catch{}};
const UI_KEY='iron-log-v13-view',SIGNAL='iron-log-v13-revision';
let ui=readJSON(UI_KEY,{}),entryMemory={};
const touchKeypad=!!globalThis.matchMedia?.('(pointer: coarse)').matches;
let padSelection=ui.pad||null,activeRep=ui.activeRep||ui.pad||ui.focus||null,calendarMonth=validDayKey(ui.month+'-01')?ui.month:dateNow().slice(0,7),bodyDate=dateNow(),suspendedView=null,interactionEpoch=0;
try{if(globalThis.history)globalThis.history.scrollRestoration='manual'}catch{}
let initial=await getMany(['state','syncMeta','localRev','preV13Backup','preV13CloudBackup']);
let state=initial.state||emptyState(),localRev=initial.localRev??0,meta=initial.syncMeta||{linked:false,revision:null,dirty:false,account:null};
let backup12=initial.preV13Backup||null,cloudBackup12=initial.preV13CloudBackup||null;
let page=['today','history','trends','body','settings'].includes(ui.page)?ui.page:'today',historyTab=ui.historyTab||'sessions',trendId=ui.trendId||'',period=ui.period||'all',toastTimer,saveQueue=Promise.resolve(),syncTimer,cloudBusy=false,reloading=false;
await cloud.loadCloud();
if(meta.account&&meta.account!==cloud.info().session?.user?.id)meta={linked:false,revision:null,dirty:false,account:null};
if(needsMigration(state)){
 const original=structuredClone(state);backup12??=original;
 migrateState(state);
 try{localRev=await putManyChecked({state,syncMeta:meta,preV13Backup:backup12},localRev);writeJSON(SIGNAL,localRev)}
 catch(e){if(e.code!=='STALE_LOCAL')throw e;initial=await getMany(['state','syncMeta','localRev','preV13Backup','preV13CloudBackup']);state=initial.state||emptyState();meta=initial.syncMeta||meta;localRev=initial.localRev??0;backup12=initial.preV13Backup;cloudBackup12=initial.preV13CloudBackup;if(needsMigration(state))migrateState(state)}
}
function entryKey(d=state.draft){return 'iron-log-v13-input-'+(d?.id||'none')}
function entries(d=state.draft){const key=entryKey(d);return readJSON(key,entryMemory[key]||{})}
function rememberEntry(id,field,value){const key=entryKey(),current=entries();current[id]??={};current[id][field]=value;entryMemory[key]=current;writeJSON(key,current)}
function clearEntries(d){const key=entryKey(d);delete entryMemory[key];try{globalThis.localStorage?.removeItem(key)}catch{}}
function rememberView(force=false){
 if(document.visibilityState==='hidden'&&suspendedView&&!force)return;
 const focus=document.activeElement?.dataset;
 ui={page,historyTab,trendId,period,month:calendarMonth,scroll:window.scrollY||0,pad:padSelection,activeRep,focus:focus?.reps?{draftId:state.draft?.id,id:focus.reps}:null};
 writeJSON(UI_KEY,ui);
}
// Selection is a logical exercise identity, not a transient DOM focus state.
function validRepSelection(selection){
 return !!(selection&&page==='today'&&state.draft&&selection.draftId===state.draft.id&&isValidLocker(state.draft.locker)&&currentExercises(state,state.draft.day).some(e=>e.id===selection.id));
}
function applyRepHighlight(){
 if(!validRepSelection(activeRep))activeRep=null;
 document.querySelectorAll('#app input.rep-active').forEach(input=>input.classList?.remove('rep-active'));
 if(activeRep)el('#r-'+CSS.escape(activeRep.id))?.classList?.add('rep-active');
}
function selectRep(id){
 const selection={draftId:state.draft?.id,id};
 if(!validRepSelection(selection))return false;
 activeRep=selection;applyRepHighlight();rememberView();return true;
}
function padInput(){return validRepSelection(padSelection)?el('#r-'+CSS.escape(padSelection.id)):null}
function renderRepPad(){
 const pad=el('#repPad');if(!pad)return;
 const input=touchKeypad?padInput():null;
 if(!input){pad.hidden=true;padSelection=null;document.body?.classList?.remove('rep-pad-open');applyRepHighlight();return}
 const id=padSelection.id,ex=state.exercises.find(e=>e.id===id);
 pad.hidden=false;activeRep=padSelection;applyRepHighlight();document.body?.classList?.add('rep-pad-open');
 pad.innerHTML='<div class="rep-pad-head"><div class="grow"><div class="muted">반복수 입력</div><b>'+esc(ex?.name||'')+'</b></div><strong id="repPadValue">'+esc(input.value||'—')+'</strong><button type="button" class="small" data-act="repClose" aria-label="반복수 입력창 닫기">닫기</button></div><div class="rep-keys">'+[1,2,3,4,5,6,7,8,9,'clear',0,'del'].map(k=>'<button type="button" data-act="repKey" data-key="'+k+'" '+(k==='del'?'aria-label="한 자리 지우기"':k==='clear'?'aria-label="모두 지우기"':'')+'>'+(k==='clear'?'C':k==='del'?'⌫':k)+'</button>').join('')+'</div><button type="button" class="primary wide rep-submit" data-act="repSave" data-id="'+esc(id)+'">+ 기록</button>';
}
function keepPadInputVisible(){
 const input=padInput(),pad=el('#repPad');if(!input||pad?.hidden||!input.getBoundingClientRect||!pad.getBoundingClientRect)return;
 const r=input.getBoundingClientRect(),limit=pad.getBoundingClientRect().top-12;
 const quick=el('#todayQuickNav'),topLimit=(quick&&!quick.hidden?quick.getBoundingClientRect?.().bottom:el('.top')?.getBoundingClientRect?.().bottom)||0;
 const delta=r.bottom>limit?r.bottom-limit:r.top<topLimit+8?r.top-topLimit-8:0;
 if(delta)window.scrollTo({top:Math.max(0,(window.scrollY||0)+delta),behavior:'instant'});
}
function openRepPad(id){
 if(!touchKeypad||page!=='today'||!isValidLocker(state.draft?.locker))return;
 padSelection={draftId:state.draft.id,id};renderRepPad();
 if(!padInput())return;keepPadInputVisible();rememberView();
}
function closeRepPad(){padSelection=null;activeRep=null;renderRepPad();rememberView()}
function updateRepPadValue(){const input=padInput(),v=el('#repPadValue');if(input&&v)v.textContent=input.value||'—'}
function repKey(key){
 const input=padInput();if(!input)return;
 let value=input.value||'';
 if(key==='clear')value='';else if(key==='del')value=value.slice(0,-1);else if(/^[0-9]$/.test(key)&&value.length<3)value=(value==='0'?'':value)+key;
 input.value=value;rememberEntry(padSelection.id,'reps',value);updateRepPadValue();rememberView();
}
// All four InBody measures use fixed-point input: 322 is 32.2, 650 is 65.0.
const BODY_FIELDS={weight:['체중','kg'],fatPct:['체지방률','%'],muscle:['골격근량','kg'],fatMass:['체지방량','kg']};
let bodyPadEntry=null;
function bodyPadForm(){return bodyPadEntry&&page==='body'&&el('#bodyForm')===bodyPadEntry.form?bodyPadEntry.form:null}
function bodyFieldValue(value){const n=Number(value);return value==null||value===''?'':Number.isFinite(n)&&Math.abs(n*10-Math.round(n*10))<1e-8?n.toFixed(1):String(value)}
function bodyDigitsValue(digits){if(!digits)return '';const padded=digits.padStart(2,'0');return Number(padded.slice(0,-1))+'.'+padded.slice(-1)}
function closeBodyPad(){
 bodyPadEntry=null;const pad=el('#bodyPad');if(pad)pad.hidden=true;
 document.body?.classList?.remove('body-pad-open');
}
function openBodyPad(input){
 if(page!=='body'||input?.form?.id!=='bodyForm'||!Object.hasOwn(BODY_FIELDS,input.name))return;
 if(bodyPadForm()&&bodyPadEntry.field===input.name)return;
 const form=input.form,pad=el('#bodyPad');if(!pad)return;
 const field=input.name,[label,unit]=BODY_FIELDS[field],value=input.value;
 bodyPadEntry={form,field,digits:value===''?'':String(Math.round(Number(value)*10)),replace:true};
 pad.hidden=false;document.body?.classList?.add('body-pad-open');
 const next=Object.keys(BODY_FIELDS)[Object.keys(BODY_FIELDS).indexOf(field)+1];
 pad.innerHTML='<div class="rep-pad-head"><div class="grow"><b>'+label+' 입력</b><div class="muted">'+esc(form.elements.date.value)+'</div></div><strong id="bodyPadValue">'+esc(bodyFieldValue(value)||'—')+'</strong><span class="muted">'+unit+'</span><button type="button" class="small" data-act="bodyPadClose" aria-label="입력창 닫기">닫기</button></div><div class="body-pad-hint">마지막 숫자는 자동으로 소수점 첫째 자리</div><div class="rep-keys">'+[1,2,3,4,5,6,7,8,9,'clear',0,'del'].map(k=>'<button type="button" data-act="bodyPadKey" data-key="'+k+'" '+(k==='del'?'aria-label="한 자리 지우기"':k==='clear'?'aria-label="모두 지우기"':'')+'>'+(k==='del'?'⌫':k==='clear'?'C':k)+'</button>').join('')+'</div><div class="body-pad-actions">'+(next?'<button type="button" class="rep-submit" data-act="bodyPadNext" data-field="'+next+'">다음 항목</button>':'')+'<button type="button" class="primary rep-submit" data-act="bodyPadSave">일지 저장</button></div>';
 input.focus?.({preventScroll:true});
 const r=input.getBoundingClientRect?.(),limit=pad.getBoundingClientRect?.().top-12;
 if(r&&r.bottom>limit)window.scrollTo({top:Math.max(0,(window.scrollY||0)+r.bottom-limit),behavior:'instant'});
}
function bodyPadKey(key){
 const form=bodyPadForm();if(!form||committing||configSaving)return;
 let digits=bodyPadEntry.digits;
 if(key==='clear')digits='';
 else if(key==='del')digits=digits.slice(0,-1);
 else if(/^[0-9]$/.test(key)){
  if(bodyPadEntry.replace)digits='';
  if(digits.length<8)digits=(digits+key).replace(/^0+(?=\d)/,'');
 }else return;
 bodyPadEntry.replace=false;bodyPadEntry.digits=digits;
 const value=bodyDigitsValue(digits),input=form.elements[bodyPadEntry.field];
 if(input.value!==value){input.value=value;updateBodyAuto(input)}
 el('#bodyPadValue').textContent=value||'—';
}
function saveBodyPad(){
 const form=bodyPadForm();if(!form||committing||configSaving)return;
 // Request the regular form submission: validation, diary saving, and cloud sync are shared.
 if(typeof form.requestSubmit==='function')form.requestSubmit();
 else form.querySelector('[type="submit"]')?.click();
}
let scrollSaveTimer;
window.addEventListener('scroll',()=>{clearTimeout(scrollSaveTimer);if(document.visibilityState!=='hidden')scrollSaveTimer=setTimeout(()=>rememberView(),80)},{passive:true});
function freezeView(){
 if(suspendedView)return;
 clearTimeout(scrollSaveTimer);rememberView(true);
 suspendedView={...ui,draftId:state.draft?.id,epoch:interactionEpoch};
}
function restoreView(snapshot){
 if(!snapshot||snapshot.page!==page||snapshot.draftId!==state.draft?.id||snapshot.epoch!==interactionEpoch)return;
 activeRep=snapshot.activeRep||snapshot.pad||snapshot.focus||null;
 if(touchKeypad){padSelection=snapshot.pad||null;renderRepPad()}else applyRepHighlight();
 if(!touchKeypad&&snapshot.focus?.draftId===state.draft?.id&&snapshot.focus?.id){el('#r-'+CSS.escape(snapshot.focus.id))?.focus?.({preventScroll:true})}
 window.scrollTo({top:Math.max(0,Number(snapshot.scroll)||0),behavior:'instant'});
 if(touchKeypad)keepPadInputVisible();
 rememberView();
}
window.addEventListener('pagehide',freezeView);
window.addEventListener('pageshow',()=>{if(suspendedView){const snapshot=suspendedView;suspendedView=null;restoreView(snapshot)}});
document.addEventListener('pointerdown',()=>{interactionEpoch++},{passive:true});
const previewRef={value:null,signature:null};
const signature=()=>JSON.stringify(state);
let committing=false,configSaving=false,suppressClickUntil=0;
function notice(s,kind='error'){
 const box=el('#dialogNotice',dlg);if(!box)return;box.textContent=s;box.className='dialog-notice '+kind;box.hidden=!s;
}
function toast(s){clearTimeout(toastTimer);if(dlg.open){notice(s,/완료|성공/.test(s)?'success':'error');return}toastEl.textContent=s;toastEl.style.display='block';toastTimer=setTimeout(()=>toastEl.style.display='none',2000)}
function status(){const b=el('#cloudBadge'),has=cloud.info().session;let label=!has?'로컬 저장':!navigator.onLine?'오프라인':!meta.linked?'연결 대기':meta.dirty?'동기화 대기':'동기화 완료';b.innerHTML='<i></i> '+label}
function persist(mark=true,extra={}){
 if(mark&&meta.linked)meta.dirty=true;
 let snapshot=structuredClone(state),m=structuredClone(meta);
 saveQueue=saveQueue.catch(()=>{}).then(async()=>{
  localRev=await putManyChecked({state:snapshot,syncMeta:m,...extra},localRev);writeJSON(SIGNAL,localRev);
  if(mark&&meta.linked){clearTimeout(syncTimer);syncTimer=setTimeout(()=>syncCloud(false),1600)}
 }).catch(e=>{toast('저장 실패: '+e.message);if(e.code==='STALE_LOCAL')setTimeout(()=>refreshLocal(true),0);throw e});
 status();return saveQueue;
}
async function refreshLocal(show=false){
 if(reloading||committing||configSaving||cloudBusy)return false;
 reloading=true;
 try{
  await saveQueue.catch(()=>{});
  const latest=await getMany(['state','syncMeta','localRev']);
  if((latest.localRev??0)===localRev)return false;
  state=latest.state||emptyState();meta=latest.syncMeta||meta;localRev=latest.localRev??0;
  if(needsMigration(state))migrateState(state);
  if(dlg.open)close();render();if(show)toast('다른 창의 최신 기록을 불러왔습니다.');return true;
 }finally{reloading=false}
}
window.addEventListener('storage',e=>{if(e.key===SIGNAL)refreshLocal(true).catch(e=>toast(e.message))});
async function saveConfig(change){
 if(configSaving||committing)throw Error('저장 중입니다. 잠시 기다려 주세요.');
 configSaving=true;let before=state,dirty=meta.dirty;
 try{let next=structuredClone(state),result=change(next);state=next;await persist();return result}
 catch(e){state=before;meta.dirty=dirty;status();throw e}
 finally{configSaving=false}
}
async function acceptCloudState(remote){
 const raw=structuredClone(remote.state),migration=needsMigration(raw);
 if(migration)cloudBackup12??=structuredClone(raw);
 state=mergeRemoteState(raw,state.draft);migrateState(state);
 meta.revision=remote.revision;meta.dirty=migration;
 await persist(false,migration?{preV13CloudBackup:cloudBackup12}:{});
 return migration;
}
async function syncCloud(manual=true){
 if(cloudBusy||!meta.linked||!cloud.info().session||!navigator.onLine){if(manual)toast('클라우드 연결 또는 인터넷 상태 확인');return}
 await refreshLocal(false);
 if(cloudBusy||!meta.linked||!cloud.info().session)return;
 cloudBusy=true;
 try{
  await saveQueue.catch(()=>{});
  if(!meta.dirty){
   const res=await cloud.pull();
   if(res&&(res.revision!==meta.revision||needsMigration(res.state))){
    if(meta.dirty)throw Error('동기화 중 입력이 변경되어 다시 시도하세요.');
    await acceptCloudState(res);if(dlg.open)close();render();
   }
  }
  if(meta.dirty){
   const snapshot=cloudSnapshot(state),res=await cloud.push(snapshot,meta.revision);
   meta.revision=res.revision;meta.dirty=JSON.stringify(snapshot)!==JSON.stringify(cloudSnapshot(state));
   await persist(false);if(meta.dirty){clearTimeout(syncTimer);syncTimer=setTimeout(()=>syncCloud(false),800)}
  }
  if(manual)toast('동기화 완료');return true;
 }catch(e){toast('동기화 보류: '+e.message);if(manual)render();return false}
 finally{cloudBusy=false;status()}
}
window.addEventListener('online',()=>{status();syncCloud(false)});window.addEventListener('offline',status);
document.addEventListener('visibilitychange',()=>{
 if(document.visibilityState==='visible'){
  const snapshot=suspendedView;suspendedView=null;restoreView(snapshot);
  return refreshLocal(false).then(()=>syncCloud(false)).then(()=>restoreView(snapshot)).catch(e=>toast(e.message));
 }
 freezeView();
});
window.addEventListener('focus',()=>refreshLocal(false).catch(e=>toast(e.message)));
function nav(p){closeBodyPad();closeRepPad();page=p;if(p==='body'){bodyDate=dateNow();calendarMonth=bodyDate.slice(0,7)}render({reset:true});rememberView()}
function draw(title,sub,extra=''){return '<div class="hero"><div><div class="eyebrow">IRON LOG</div><h1>'+esc(title)+'</h1><div class="sub">'+esc(sub)+'</div></div>'+extra+'</div>'}
function chip(t,kind=''){return '<span class="chip '+kind+'">'+esc(t)+'</span>'}
function dialog(html){
 closeBodyPad();closeRepPad();dlg.innerHTML='<div class="dialog-heading"><div id="dialogNotice" class="dialog-notice" role="status" aria-live="polite" hidden></div><button type="button" class="dialog-x" data-act="close" aria-label="창 닫기" title="닫기">×</button></div><div class="dialog-content">'+html+'</div>';
 if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
}
function close(){if(committing||configSaving)return;dlg.close();dlg.innerHTML='';previewRef.value=null;previewRef.signature=null}
function empty(msg){return '<div class="panel empty">'+esc(msg)+'</div>'}
const quickGroupLabels={'측면 어깨':'측면','후면 어깨':'후면','숄더프레스':'숄프','등상부 로우':'등상부','광배 풀다운':'풀다운','광배 로우':'광배로우','레그프레스':'레그프','힙쓰러스트':'힙쓰','레그익스텐션':'렉익스','힙어브덕션':'어브덕','힙어덕션':'어덕'};
function renderQuickNav(){
 const nav=el('#todayQuickNav');if(!nav)return;
 if(page!=='today'){nav.hidden=true;nav.innerHTML='';document.body?.classList?.remove('today-nav-open');return}
 const d=state.draft,day=d?.day||state.settings.day;
 const counts=d?groupCounts(state,d):(state.groups[day]||[]).map(g=>({name:g[0],planned:g[1],actual:0}));
 nav.hidden=!counts.length;document.body?.classList?.toggle('today-nav-open',counts.length>0);
 nav.innerHTML='<div class="quick-group-grid" style="--group-count:'+Math.max(1,Math.min(counts.length,6))+'">'+counts.map(c=>'<button type="button" class="quick-group '+(c.planned!=null&&c.actual>=c.planned?'complete':'')+'" data-act="jumpGroup" data-group="'+esc(c.name)+'" aria-label="'+esc(c.name)+' '+c.actual+'/'+(c.planned??'?')+'세트, 이동" title="'+esc(c.name)+'"><span>'+esc(quickGroupLabels[c.name]||c.name)+'</span><b>'+c.actual+'/'+(c.planned??'?')+'</b></button>').join('')+'</div>';
}
function todayMarkup(){
 let d=state.draft,day=d?.day||state.settings.day,cycle=d?.cycle||state.settings.cycle,gs=d?.groupPlan||state.groups[day]||[];
 let counts=d?groupCounts(state,d):gs.map(g=>({name:g[0],planned:g[1],actual:0})),actual=d?.sets.length||0,planned=counts.reduce((s,c)=>s+c.planned,0);
 let order=d?summarize(state,d):[];
 return draw(DAY_TITLES[day],cycle+'사이클 · '+(d?.date||dateNow()),'<button class="small" data-act="chooseDay">운동 선택</button>')+
 '<section class="panel locker-panel"><form id="lockerForm" class="row locker-form" autocomplete="off"><div class="grow"><label for="lockerNumberV14">락커번호 · 기기 임시 보관</label><input id="lockerNumberV14" name="lockerNumberV14" type="text" inputmode="numeric" pattern="[0-9]{1,24}" maxlength="24" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" value="'+esc(isValidLocker(d?.locker)?d.locker:'')+'" placeholder="예: 73" required></div><button class="'+(isValidLocker(d?.locker)?'':'primary')+'" type="submit">'+(isValidLocker(d?.locker)?'변경':'운동 시작')+'</button></form>'+(isValidLocker(d?.locker)?'<div class="muted locker-ok">락커 '+esc(d.locker)+' · 기록 가능</div>':'<div class="muted">'+(d?.locker?'기존 락커번호가 올바르지 않습니다. ':'')+'숫자로 된 락커번호를 저장한 뒤 세트를 기록할 수 있습니다.</div>')+'</section>'+

 '<section class="panel" data-day-progress><div class="row between"><div><div class="muted">오늘 완료</div><span class="number">'+actual+'</span> <span class="muted">/ '+planned+'세트</span></div>'+chip(actual===planned&&planned?'완료':'블라인드 모드',actual===planned?'good':'')+'</div><div class="progress"><div style="width:'+Math.min(100,planned?actual/planned*100:0)+'%"></div></div><div class="row wrap">'+counts.map(c=>'<button type="button" class="chip group-jump '+(c.actual>=c.planned?'good':'')+'" data-act="jumpGroup" data-group="'+esc(c.name)+'" aria-label="'+esc(c.name)+'으로 이동">'+esc(c.name)+' '+c.actual+'/'+c.planned+' <span aria-hidden="true">↓</span></button>').join('')+'</div>'+(d?'<div class="draft-state"><span>임시 기록 · 이 기기에 저장</span><button class="small plain danger" data-act="discard">폐기</button></div>':'')+'</section>'+
 (!state.exercises.length?'<section class="panel"><h2>첫 운동을 준비하세요</h2><p class="muted">기존 기록을 가져오거나 운동 종목을 직접 추가하세요. 이전 반복수는 이 화면에 표시되지 않습니다.</p><button class="primary wide" data-act="import">개인 기록 불러오기</button><button class="wide" style="margin-top:8px" data-act="addExercise">종목 추가</button></section>':'')+
 gs.map(g=>{
  let exercises=currentExercises(state,day).filter(e=>e.groups[day]===g[0]);let c=counts.find(x=>x.name===g[0]),hidden=hiddenExercises(state,day,g[0]);
  return '<div class="group-title" data-group-title="'+esc(g[0])+'"><h2>'+esc(g[0])+' · '+g[2]+'~'+g[3]+'회</h2><div class="row">'+chip(c.actual+'/'+c.planned,c.actual>=c.planned?'good':'')+'<button class="group-add" data-act="addExercise" data-group="'+esc(g[0])+'" aria-label="'+esc(g[0])+' 종목 추가">+</button></div></div><div class="exgrid" data-group-grid="'+esc(g[0])+'" data-day="'+day+'">'+exercises.map(e=>exerciseCard(e,day,d,order,c)).join('')+'</div>'+(hidden.length?'<button class="small plain restore-hidden" data-act="showHidden" data-group="'+esc(g[0])+'">숨긴 종목 복원 ('+hidden.length+')</button>':'')
 }).join('')+
 '<div class="row wrap" style="margin-top:16px"><button class="small" data-act="addExercise">+ 종목 추가</button>'+(d?'<button class="small" data-act="note">운동 · 통증 메모</button>':'')+'</div>'+
 '<div class="sticky today-bottom-actions"><button type="button" class="top-jump" data-act="jumpTop" aria-label="맨 위로 바로 이동">↑ 맨 위</button><button class="primary wide" data-act="settle" '+(!actual?'disabled':'')+'>결산 미리보기 ('+actual+'/'+planned+')</button></div>';
}
function showToday(){root.innerHTML=todayMarkup()}
function patchRecordedSet(id){
 if(page!=='today'){render();return}
 // Preserve the live input elements rather than rebuild the entire screen after each set.
 // The DOM mock/fallback still uses scroll-anchored rendering.
 if(!document.createElement||!root.querySelectorAll){render({anchor:'#r-'+CSS.escape(id)});return}
 const input=el('#r-'+CSS.escape(id)),y=window.scrollY||0,top=input?.getBoundingClientRect().top;
 const template=document.createElement('template');template.innerHTML=todayMarkup();const next=template.content;
 for(const selector of ['[data-day-progress]','.sticky']){
  const old=el(selector,root),fresh=el(selector,next);if(old&&fresh)old.replaceWith(fresh);
 }
 for(const title of root.querySelectorAll('[data-group-title]')){
  const fresh=el('[data-group-title="'+CSS.escape(title.dataset.groupTitle)+'"]',next);if(fresh)title.replaceWith(fresh);
 }
 for(const card of root.querySelectorAll('.exercise[data-ex]')){
  const fresh=el('.exercise[data-ex="'+CSS.escape(card.dataset.ex)+'"]',next);if(!fresh)continue;
  const oldHeader=el('.exercise-header',card),newHeader=el('.exercise-header',fresh);if(oldHeader&&newHeader)oldHeader.replaceWith(newHeader);
  if(card.dataset.ex===id){
   const oldSets=el('.sets',card),newSets=el('.sets',fresh);
   if(oldSets&&newSets)oldSets.replaceWith(newSets);else if(newSets)el('.entry',card)?.before(newSets);
   const reps=el('#r-'+CSS.escape(id),card);if(reps)reps.value='';
   const button=el('[data-act="addSet"]',card);if(button)button.disabled=false;
  }
 }
 if(top!=null&&input)window.scrollTo({top:Math.max(0,y+input.getBoundingClientRect().top-top),behavior:'instant'});
 renderQuickNav();applyRepHighlight();updateRepPadValue();keepPadInputVisible();rememberView();
}
function exerciseCard(e,day,d,order,c){
 const id=esc(e.id),sets=(d?.sets||[]).filter(s=>s.exerciseId===e.id),r=order.find(x=>x.exerciseId===e.id),input=entries(d)[e.id]||{},w=input.weight??d?.weights?.[e.id]??sets.at(-1)?.weight??startWeight(state,e,day),t=d?.exerciseConfig?.[e.id]?.target||target(state,e,day);
 return '<article class="panel exercise" data-ex="'+id+'"><div class="row between exercise-header"><div class="grow"><h3><button type="button" class="exercise-name" data-act="editExercise" data-id="'+id+'">'+esc(e.name)+'</button></h3><div class="muted">'+t.min+'~'+t.max+'회 · 이 종목 '+sets.length+'세트</div><div class="group-progress">'+esc(c.name)+' '+c.actual+'/'+c.planned+' · <b>'+Math.max(0,c.planned-c.actual)+'세트 남음</b></div></div>'+(r?chip('순 '+r.order,'good'):chip('미수행'))+'<button type="button" class="drag-handle" data-act="panelPosition" data-id="'+id+'" aria-label="패널 순서 변경" title="길게 눌러 이동">⠿</button></div>'+
 (sets.length?'<div class="sets">'+sets.map((s,i)=>'<button class="set" data-act="editSet" data-id="'+esc(s.id)+'">'+(i+1)+'. '+fmt(s.weight)+'kg · <b>'+s.reps+'</b>회</button>').join('')+'</div>':'')+
 '<div class="entry"><div><label for="w-'+id+'">중량 kg</label><div class="weightfield"><input id="w-'+id+'" data-weight="'+id+'" type="number" inputmode="decimal" min="0" step="any" value="'+esc(w)+'" '+(!isValidLocker(d?.locker)?'disabled':'')+'></div></div><div><label for="r-'+id+'">반복수</label><input id="r-'+id+'" data-reps="'+id+'" '+(validRepSelection(activeRep)&&activeRep.id===e.id?'class="rep-active" ':'')+(touchKeypad?'type="text" inputmode="none" readonly aria-controls="repPad"':'type="number" inputmode="numeric" min="0" max="999" step="1"')+' placeholder="횟수" value="'+esc(input.reps??'')+'" '+(!isValidLocker(d?.locker)?'disabled':'')+'></div><button class="primary" data-act="addSet" data-id="'+id+'" '+(!isValidLocker(d?.locker)?'disabled':'')+'>+ 기록</button></div>'+
 '<div class="row between" style="margin-top:6px"><div class="row"><button class="small" data-act="weightStep" data-id="'+id+'" data-dir="-1" '+(!isValidLocker(d?.locker)?'disabled':'')+'>− '+fmt(e.step||0)+'</button><button class="small" data-act="weightStep" data-id="'+id+'" data-dir="1" '+(!isValidLocker(d?.locker)?'disabled':'')+'>+ '+fmt(e.step||0)+'</button></div><button class="small plain" data-act="editExercise" data-id="'+id+'">종목 설정</button></div></article>';
}
function showHistory(){
 root.innerHTML=draw('운동 기록','이전 기록과 최고 기록은 운동 후 확인')+
 '<div class="toolbar">'+[['sessions','결산 이력'],['prev','PREV'],['pr','PR']].map(([id,name])=>'<button class="small '+(historyTab===id?'active':'')+'" data-history="'+id+'">'+name+'</button>').join('')+'</div>'+
 (historyTab==='sessions'?([...state.sessions].sort((a,b)=>b.date.localeCompare(a.date)).map(s=>'<button class="panel wide" data-act="session" data-id="'+esc(s.id)+'" style="text-align:left"><div class="row between"><div><h3>'+esc(s.date)+' · '+fullDay[s.day]+'</h3><div class="muted">'+(s.cycle===0?'적응':s.cycle+'사이클')+' · '+s.sets.length+'세트</div></div>'+chip(s.day+sessionAnalysis(state,s).verdict,sessionAnalysis(state,s).verdict==='상'?'good':'')+'</div></button>').join('')||empty('아직 결산 기록이 없습니다.')):historyTab==='prev'?DAYS.map(day=>'<section class="panel"><h2>'+fullDay[day]+'</h2>'+Object.values(state.prev).filter(r=>r.day===day).map(r=>'<div class="listline"><div><b>'+esc(r.name)+'</b><div class="muted">'+esc(r.date||'')+' · 순 '+esc(r.order??'?')+'</div></div><div>'+esc(recordText(r))+'</div></div>').join('')+'</section>').join(''):
 prCatalog(state).map(b=>'<section class="panel"><h3>'+esc(b.name)+' · '+fmt(b.weight)+'kg</h3><div class="listline"><span>첫 세트 최고</span><b>'+b.first.sets[0].reps+'회</b></div><div class="muted">'+esc(recordText(b.first))+' · '+esc(b.first.date||'날짜 미기록')+'</div>'+(b.prefixes.length?'<details><summary>동일 중량 패턴별 합계 최고</summary>'+b.prefixes.map(x=>'<div class="listline"><div><b>'+x.n+'세트 · '+x.total+'회</b><div class="muted">'+esc(x.pattern.join(' / '))+'kg · '+x.count+'개 기록</div></div><span>'+esc(x.record.date||'날짜 미기록')+'</span></div>').join('')+'</details>':'<p class="muted">동일 패턴의 반복 기록이 쌓이면 합계 최고를 표시합니다.</p>')+'</section>').join('')||empty('아직 최고 기록이 없습니다.'))+
 '<section class="panel"><h2>AI 분석용 내보내기</h2><label>기간</label><select id="period"><option value="all" '+(period==='all'?'selected':'')+'>전체 기록</option><option value="3" '+(period==='3'?'selected':'')+'>최근 3사이클</option><option value="last" '+(period==='last'?'selected':'')+'>최근 결산 1회</option></select><div class="grid2" style="margin-top:10px"><button data-act="copyExport">텍스트 복사</button><button data-act="txtExport">TXT 다운로드</button></div><p class="muted">기록과 판단 기준을 ChatGPT·클로드에 직접 전달합니다.</p></section>';
}
function graph(values,unit){
 if(!values.length)return '<div class="empty">표시할 데이터 없음</div>';
 let w=340,h=155,pad=26,ys=values.map(v=>v.y),min=Math.min(...ys),max=Math.max(...ys);if(min===max){min-=1;max+=1}let margin=(max-min)*.15;min-=margin;max+=margin;
 const X=i=>pad+(w-2*pad)*(values.length>1?i/(values.length-1):.5),Y=y=>h-pad-(h-2*pad)*(y-min)/(max-min);
 return '<svg class="chart" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="추세 그래프"><g stroke="#36473c" stroke-width="1">'+[0,.5,1].map(a=>'<line x1="'+pad+'" y1="'+(pad+a*(h-pad*2))+'" x2="'+(w-pad)+'" y2="'+(pad+a*(h-pad*2))+'"/>').join('')+'</g><polyline points="'+values.map((v,i)=>X(i)+','+Y(v.y)).join(' ')+'" fill="none" stroke="#c5f475" stroke-width="2.5" stroke-linejoin="round"/>'+values.map((v,i)=>'<circle cx="'+X(i)+'" cy="'+Y(v.y)+'" r="3" fill="#c5f475"><title>'+esc(v.x+': '+v.y+unit)+'</title></circle>').join('')+'<text x="'+pad+'" y="'+(h-4)+'" fill="#a4b6ab" font-size="10">'+esc(values[0].x)+'</text><text x="'+(w-pad)+'" y="'+(h-4)+'" text-anchor="end" fill="#a4b6ab" font-size="10">'+esc(values.at(-1).x)+'</text></svg>';
}
function showTrends(){
 let exs=state.exercises;if(!exs.some(e=>e.id===trendId))trendId=exs[0]?.id||'';
 let points=state.sessions.flatMap(s=>summarize(state,s).filter(r=>r.exerciseId===trendId).map(r=>({...r,first:r.sets[0]}))).sort((a,b)=>a.date.localeCompare(b.date));
 const lastSession=[...state.sessions].filter(s=>s.sets.some(t=>t.exerciseId===trendId)).sort((a,b)=>a.date.localeCompare(b.date)).at(-1),trend=lastSession?sessionAnalysis(state,lastSession).results.find(r=>r.rec.exerciseId===trendId):null;
 let latest=[...state.body].filter(b=>b.weight>0).sort((a,b)=>a.date.localeCompare(b.date)),m=latest.length?meanWeight(state,latest.at(-1).date):null;
 root.innerHTML=draw('장기 추세',state.settings.cycle+'사이클 진행 중')+'<section class="panel"><h2>대표 종목 첫 세트</h2><select id="trendSelect">'+exs.map(e=>'<option value="'+esc(e.id)+'" '+(trendId===e.id?'selected':'')+'>'+esc(e.name)+'</option>').join('')+'</select>'+
 (points.length?'<div class="grid2" style="margin-top:12px"><div class="stat"><small>최근 첫 세트</small><strong>'+points.at(-1).first.reps+'회</strong></div><div class="stat"><small>최근 중량</small><strong>'+fmt(points.at(-1).first.weight)+'kg</strong></div></div>'+graph(points.filter(r=>r.first.weight===points.at(-1).first.weight).map(r=>({x:r.date.slice(5),y:r.first.reps})),'회')+points.slice(-12).reverse().map(r=>'<div class="listline"><span>'+esc(r.date)+' · '+(r.cycle===0?'적응':r.cycle+'사이클')+' '+r.day+'</span><b>'+fmt(r.first.weight)+'kg × '+r.first.reps+' · 순'+(r.order??'?')+'</b></div>').join(''):'<div class="empty">첫 세트 기록이 없습니다.</div>')+
 (trend?'<hr class="section-divider"><h3>최초 대비 장기 추세</h3><p class="muted">BASE '+esc(recordText(trend.base))+' · '+esc(trend.base?.date||'미기록')+'</p><p>'+esc(comparisonText(trend.baseComparison))+(trend.baseComparison.pct!=null?' · '+trend.baseComparison.pct.toFixed(1)+'%':'')+'</p><p class="muted">PREV '+esc(recordText(trend.prev))+' · '+esc(comparisonText(trend.p))+'</p>':'')+'<p class="muted">중량·운동 순서가 다르면 반복수만으로 진전 여부를 판단하지 않습니다.</p>'+trendIntervals(points)+'</section><section class="panel"><h2>체중 추세</h2><div class="grid2"><div class="stat"><small>최근 체중</small><strong>'+(latest.length?latest.at(-1).weight+'kg':'—')+'</strong></div><div class="stat"><small>7일 평균</small><strong>'+(m?m.value.toFixed(2)+'kg':'—')+'</strong><small>'+(m?m.n+'/7일 기록':'')+'</small></div></div>'+graph(latest.slice(-30).map(b=>({x:b.date.slice(5),y:b.weight})),'kg')+'</section><section class="panel"><h2>사이클 점검</h2><p>'+((state.settings.cycle-1)>=10?'10사이클 평가 시점입니다.':(state.settings.cycle-1)>=3?'3사이클 이상 완료. 기록과 회복 상태를 점검하세요.':'초기 사이클 관찰 중. 하루의 변동만으로 루틴을 변경하지 않습니다.')+'</p><button class="wide" data-act="copyExport">심층 분석용 기록 복사</button></section>';
}
function calendarMarkup(){
 const today=dateNow(),workouts=diaryWorkouts(state),frequency=workoutFrequency(state,today,workouts),month=calendarMonth;
 const info=frequency.weekly==null?'<div class="muted">정식 5분할 시작일을 선택하세요.</div>':'<div class="frequency-number"><strong>'+frequency.weekly.toFixed(1)+'</strong><span> 회 / 주</span></div><div class="muted">'+frequency.start+' ~ '+today+' · '+frequency.elapsed+'일 중 '+frequency.days+'일 운동</div>';
 const breakdown='<div class="frequency-caption">부위별 주당 평균</div><div class="frequency-by-day">'+DAYS.map((day,i)=>{
  const f=frequency.byDay[day],value=f.weekly==null?'—':f.weekly.toFixed(1);
  return '<div class="frequency-day" aria-label="'+fullDay[day]+' 주당 평균 '+(f.weekly==null?'미계산':value+'회')+'"><span class="frequency-day-label mark-'+i+'">'+fullDay[day]+'</span><div><strong>'+value+'</strong>'+(f.weekly==null?'':'<small>회</small>')+'</div></div>';
 }).join('')+'</div>';
 return '<section class="panel diary-calendar" id="diaryCalendar"><div class="row between"><h2>운동 달력</h2><button class="small" data-act="calendarToday">이번 달</button></div><div class="frequency-box">'+info+breakdown+'<form id="splitStartForm" class="row"><div class="grow"><label for="splitStart">5분할 시작일</label><input id="splitStart" name="start" type="date" max="'+today+'" value="'+esc(frequency.start||'')+'" required></div><button class="small" type="submit">적용</button></form><div class="muted">정식 1사이클부터 · 같은 날 여러 부위는 전체 1회, 부위별 각각 1회 · 러닝만 한 날 제외</div></div><div class="row between calendar-nav"><button class="small" type="button" data-act="calendarPrev" aria-label="이전 달">‹</button><b>'+month.slice(0,4)+'년 '+Number(month.slice(5))+'월</b><button class="small" type="button" data-act="calendarNext" aria-label="다음 달">›</button></div><div class="calendar-grid">'+WEEKDAYS.map((day,i)=>'<div class="calendar-weekday weekday-'+i+'">'+day+'</div>').join('')+calendarCells(month).map(date=>{
  if(!date)return '<div class="calendar-empty" aria-hidden="true"></div>';
  const workout=workouts.get(date),day=Number(date.slice(-2)),marks=workout?.days||[],label=date+' '+weekdayLabel(date)+(marks.length?' · '+marks.map(d=>fullDay[d]).join(', '):' · 운동 기록 없음');
  return '<button type="button" class="calendar-cell '+(date===today?'calendar-today ':'')+(date===bodyDate?'calendar-selected ':'')+(marks.length?'has-workout':'')+'" data-act="editBody" data-id="'+date+'" aria-label="'+esc(label)+'"><span class="calendar-date">'+day+'</span><span class="calendar-marks">'+marks.map(d=>'<span class="calendar-mark mark-'+DAYS.indexOf(d)+'">'+d+'</span>').join('')+'</span></button>';
 }).join('')+'</div><div class="legend row wrap">'+DAYS.map((d,i)=>'<span class="legend-item"><span class="calendar-mark mark-'+i+'">'+d+'</span>'+fullDay[d]+'</span>').join('')+'</div></section>';
}
function refreshCalendar(){const old=el('#diaryCalendar');if(old&&typeof old.outerHTML==='string')old.outerHTML=calendarMarkup();else if(page==='body')render()}
function loadBodyDate(date,{scroll=false}={}){
 if(!validDayKey(date))return;
 closeBodyPad();bodyDate=date;calendarMonth=date.slice(0,7);
 const b=state.body.find(x=>x.date===date)||{date},form=el('#bodyForm');
 if(form?.elements){for(const k of ['date','weight','fatPct','muscle','fatMass','note'])form.elements[k].value=Object.hasOwn(BODY_FIELDS,k)?bodyFieldValue(b[k]):b[k]??'';form.elements.running.checked=bodyRunning(b);resetBodyAuto(form);el('#autoActivity').textContent=activityLabel(state,date);if(scroll)form.scrollIntoView?.({behavior:'smooth',block:'start'})}
 refreshCalendar();rememberView();
}
function showBody(){
 let date=bodyDate,b=state.body.find(x=>x.date===date)||{},today=dateNow();
 const workoutMap=diaryWorkouts(state);let items=[...state.body];for(let date of workoutMap.keys())if(!items.some(b=>b.date===date))items.push({date});for(let i=0;i>=-6;i--){let t=new Date(today+'T12:00:00');t.setDate(t.getDate()+i);let key=[t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-');if(!items.some(b=>b.date===key))items.push({date:key,placeholder:true})}items.sort((a,c)=>c.date.localeCompare(a.date));
 root.innerHTML=draw('체중·운동일지','매일 체중과 선택적인 인바디 기록')+
 '<section class="panel"><form id="bodyForm" class="formStack"><div><label>날짜</label><input name="date" type="date" value="'+date+'" required></div><div class="grid2">'+[['weight','체중 kg'],['fatPct','체지방률 %'],['muscle','골격근량 kg'],['fatMass','체지방량 kg']].map(([k,l])=>'<div><label for="body-'+k+'">'+l+'</label><input id="body-'+k+'" name="'+k+'" type="number" inputmode="none" readonly aria-controls="bodyPad" min="0" '+(k==='fatPct'?'max="100" ':'')+'step="0.1" value="'+esc(bodyFieldValue(b[k]))+'"></div>').join('')+'</div><div class="muted" id="bodyAutoHint" aria-live="polite">체중과 체지방량 또는 체지방률 입력 시 나머지를 자동 계산합니다. 직접 입력한 값은 유지합니다.</div><div class="auto-activity"><label>운동 내역 · 기록 확정 시 자동 반영</label><b id="autoActivity">'+esc(activityLabel(state,date))+'</b></div><label class="row"><input name="running" type="checkbox" '+(bodyRunning(b)?'checked':'')+'>러닝</label><div><label>메모</label><input name="note" value="'+esc(b.note||'')+'"></div><button class="primary" type="submit">일지 저장</button></form></section>'+
 calendarMarkup()+
 '<section class="panel"><h2>최근 일지</h2>'+items.map(b=>'<div class="listline diary-row"><div class="diary-detail"><b class="diary-date">'+esc(b.date)+' ('+weekdayLabel(b.date)+')</b> <b class="diary-activity">'+esc(activityLabel(state,b.date)==='미기록'?(workoutMap.get(b.date)?.days.join(' · ')||'미기록'):activityLabel(state,b.date))+'</b><div class="muted diary-meta">'+[b.fatPct!=null?b.fatPct+'%':'',b.muscle!=null?'근육 '+b.muscle:'',b.fatMass!=null?'지방 '+b.fatMass:'',b.note].filter(Boolean).map(esc).join(' · ')+'</div></div><b class="diary-weight">'+(b.weight>0?Number(b.weight).toLocaleString('ko-KR',{minimumFractionDigits:1,maximumFractionDigits:3})+'kg':'—')+'</b><button class="small diary-edit" data-act="editBody" data-id="'+esc(b.date)+'">수정</button></div>').join('')+'</section>';
}
function showSettings(){
 let c=cloud.info();
 root.innerHTML=draw('설정','루틴 및 결산 기준 · 백업 · 클라우드')+
 '<section class="panel"><h2>결산 기준</h2><form id="ruleForm" class="formStack"><div class="grid2"><div><label>증량 연속 충족 횟수</label><input name="successes" type="number" min="1" max="5" value="'+state.settings.rules.successes+'"></div><div><label>하향 판단 하한 미달 횟수</label><input name="downGap" type="number" min="1" max="5" value="'+state.settings.rules.downGap+'"></div></div><label class="row"><input name="compareOrder" type="checkbox" '+(state.settings.rules.compareOrder?'checked':'')+'> 운동 순서와 선행 피로 고려</label><button type="submit">기준 저장</button></form></section>'+
 '<section class="panel"><div class="row between"><h2>종목 및 루틴</h2><button class="small" data-act="addExercise">+ 종목</button></div><div class="row wrap">'+DAYS.map(d=>'<button class="small" data-act="editRoutine" data-day="'+d+'">'+fullDay[d]+' 루틴</button>').join('')+'</div>'+state.exercises.map(e=>'<div class="listline"><div><b>'+esc(e.name)+'</b><div class="muted">'+Object.keys(e.groups).join(' · ')+' / 증감 단위 '+fmt(e.step||0)+'kg</div></div><button class="small" data-act="editExercise" data-id="'+esc(e.id)+'">수정</button></div>').join('')+'</section>'+
 '<section class="panel"><h2>데이터 백업</h2><div class="grid2"><button data-act="backup">JSON 다운로드</button><button data-act="import">JSON 불러오기</button></div><p class="muted">백업에는 개인 운동 데이터가 포함됩니다. 공개 GitHub 저장소에 올리지 마세요.</p>'+((backup12||cloudBackup12)?'<div class="row wrap">'+(backup12?'<button class="small" data-act="backupV12">업데이트 전 기기 원본</button>':'')+(cloudBackup12?'<button class="small" data-act="backupCloudV12">업데이트 전 클라우드 원본</button>':'')+'</div>':'')+(c.session?'<button class="wide" data-act="backupCloud" style="margin-top:8px">현재 클라우드 JSON 다운로드</button>':'')+'</section>'+
 '<section class="panel"><h2>Supabase 동기화</h2><p class="muted">계정별 데이터는 Supabase의 RLS 정책으로 보호합니다. DB 비밀번호나 service_role 키는 입력하지 않습니다.</p><form id="cloudForm" class="formStack"><div><label>Project URL</label><input name="url" type="url" value="'+esc(c.config?.url||'')+'" placeholder="https://...supabase.co" required></div><div><label>Publishable key (또는 anon key)</label><input name="key" value="'+esc(c.config?.key||'')+'" autocomplete="off" required></div><button type="submit">연결 설정 저장</button></form>'+
 (c.session?'<p class="muted">로그인: '+esc(c.session.user?.email)+'</p><div class="grid2"><button data-act="linkCloud">'+(meta.linked?'클라우드 상태 확인':'클라우드 연결 시작')+'</button><button data-act="sync">지금 동기화</button><button data-act="logout">로그아웃</button><button data-act="cloudPull">클라우드에서 복원</button></div>':'<form id="loginForm" class="formStack" style="margin-top:14px"><div><label>앱 사용자 이메일</label><input name="email" type="email" required></div><div><label>앱 사용자 비밀번호(대시보드/DB 비밀번호 아님)</label><input name="password" type="password" required></div><button class="primary" type="submit">로그인</button></form>')+'<p class="muted">'+(meta.linked?'확정 기록 자동 동기화 · 임시 운동은 이 기기에만 저장':'연결 전에는 기기 내부에만 저장')+'</p></section><section class="panel"><h2>설치 및 버전</h2><p class="muted">Chrome 메뉴에서 앱 설치. 최초 온라인 실행 후 오프라인 사용 가능.</p><button class="wide" data-act="persistStorage">기기 저장 보존 요청</button><p class="muted">v1.6 · 규칙 기반 · AI API 미사용</p></section>';
}
function render({reset=false,anchor=null,restore=null}={}){
 closeBodyPad();
 const y=window.scrollY||0,old=anchor?el(anchor):null,top=old?.getBoundingClientRect?.().top;
 status();if(page==='today')showToday();else if(page==='history')showHistory();else if(page==='trends')showTrends();else if(page==='body')showBody();else showSettings();
 renderQuickNav();renderRepPad();
 document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.nav===page));
 const next=anchor?el(anchor):null,after=next?.getBoundingClientRect?.().top;
 const destination=reset?0:restore!=null?restore:top!=null&&after!=null?y+after-top:y;
 window.scrollTo({top:Math.max(0,destination),behavior:'instant'});
 rememberView();
}
function exerciseEditor(id,group){
 let e=state.exercises.find(x=>x.id===id),day=state.draft?.day||state.settings.day,gs=e?.groups||{};
 const days=[day,...DAYS.filter(d=>d!==day)];
 const hidden=e&&isExerciseHidden(state,day,e.id);
 dialog('<h2>'+(e?'종목 수정':'새 운동 종목')+'</h2><form id="exerciseForm" class="formStack" novalidate><input type="hidden" name="exerciseId" value="'+esc(e?.id||'')+'"><div><label>종목 이름 <span class="required">*</span></label><input name="name" value="'+esc(e?.name||'')+'" required></div><div class="grid2"><div><label>시작 중량(kg) <span class="required">*</span></label><input name="weight" type="number" inputmode="decimal" step="any" min="0" value="'+(e?.weight??0)+'" required></div><div><label>중량 증감 단위(kg) <span class="required">*</span></label><input name="step" type="number" inputmode="decimal" step="any" min="0.001" value="'+(e?.step??5)+'" required></div></div><div class="grid2"><div><label>반복 하한(선택)</label><input name="min" type="number" inputmode="numeric" min="1" value="'+(e?.min??'')+'"></div><div><label>반복 상단(선택)</label><input name="max" type="number" inputmode="numeric" min="1" value="'+(e?.max??'')+'"></div></div><div><label>증량 기준 반복수(선택)</label><input name="increaseAt" type="number" inputmode="numeric" min="1" value="'+(e?.increaseAt??'')+'"></div><div class="muted">최소 한 운동일에서 사용하는 부위를 선택하세요. 미사용은 해당 루틴에 표시하지 않는다는 뜻입니다.</div>'+days.map(d=>'<div><label>'+DAY_TITLES[d]+' 루틴 내 분류'+(d===day?' · 현재 운동일':'')+'</label><select name="group_'+d+'"><option value="">미사용</option>'+state.groups[d].map(g=>'<option '+((gs[d]??(!e&&d===day?group:null))===g[0]?'selected':'')+' value="'+esc(g[0])+'">'+esc(g[0])+'</option>').join('')+'</select><details class="assist-options"><summary>보조 사용 부위 (선택)</summary>'+state.groups[d].map((g,i)=>'<label class="row"><input type="checkbox" name="assist_'+d+'_'+i+'" '+(assistGroups(state,e||{groups:{[d]:gs[d]||group}},d).includes(g[0])?'checked':'')+'>'+esc(g[0])+'</label>').join('')+'</details></div>').join('')+'<div id="exerciseError" class="form-error" role="alert" hidden></div><div class="row"><button type="button" data-act="close" class="grow">취소</button><button id="exerciseSubmit" type="submit" class="primary grow">저장</button></div>'+(e&&e.groups[day]&&page==='today'?'<button type="button" class="wide '+(hidden?'':'danger')+'" data-act="'+(hidden?'restoreExercise':'hideExercise')+'" data-id="'+esc(e.id)+'">'+(hidden?'이 루틴에 복원':'이 루틴에서 제거')+'</button><div class="muted">기존 수행 이력과 PREV·PR은 그대로 보존됩니다.</div>':'')+'</form>')
}
function hiddenEditor(group){
 const day=state.draft?.day||state.settings.day,items=hiddenExercises(state,day,group);
 dialog('<h2>'+esc(group)+' · 숨긴 종목</h2><p class="muted">복원해도 이전 기록이 유지됩니다.</p>'+items.map(e=>'<div class="listline"><b>'+esc(e.name)+'</b><button class="small" data-act="restoreExercise" data-id="'+esc(e.id)+'">복원</button></div>').join('')+(items.length?'':'<p>숨긴 종목이 없습니다.</p>'));
}
function positionEditor(id){
 const day=state.draft?.day||state.settings.day,e=state.exercises.find(x=>x.id===id);if(!e)return;
 const all=currentExercises(state,day).filter(x=>x.groups[day]===e.groups[day]),i=all.findIndex(x=>x.id===id);
 dialog('<h2>'+esc(e.name)+' · 표시 순서</h2><p class="muted">패널 표시 순서만 변경됩니다. 수행 기록 순서에는 영향이 없습니다.</p><div class="grid2"><button type="button" data-act="movePanel" data-id="'+esc(id)+'" data-target="'+esc(all[i-1]?.id||'')+'" '+(i<=0?'disabled':'')+'>↑ 위로</button><button type="button" data-act="movePanel" data-id="'+esc(id)+'" data-target="'+esc(all[i+1]?.id||'')+'" '+(i===all.length-1?'disabled':'')+'>↓ 아래로</button></div><p class="muted">'+(i+1)+' / '+all.length+'</p>');
}
async function movePanel(id,targetId){
 const day=state.draft?.day||state.settings.day;if(!targetId||id===targetId)return;
 await saveConfig(next=>reorderExercise(next,day,id,targetId));
 // Only reorder existing nodes so unsubmitted reps and weights remain in the inputs.
 const card=el('.exercise[data-ex="'+CSS.escape(id)+'"]');
 if(card?.parentElement){const grid=card.parentElement,group=grid.dataset.groupGrid;
  for(const e of currentExercises(state,day).filter(x=>x.groups[day]===group)){const child=el('.exercise[data-ex="'+CSS.escape(e.id)+'"]',grid);if(child)grid.appendChild(child)}
 }
 toast('표시 순서 저장 완료');
}
function exerciseError(msg){const b=el('#exerciseError',dlg);if(b){b.textContent=msg;b.hidden=false}notice(msg,'error')}
function trendIntervals(points){
 const data=points.map(r=>({r,stats:intervalStats(r.sets.filter(t=>t.gapType==='same').map(t=>t.gapSeconds))})).filter(x=>x.stats.count);
 if(!data.length)return '<p class="muted">기록 간격 추세: 시간 기록이 쌓이면 표시됩니다.</p>';
 return '<hr class="section-divider"><h3>동일 종목 기록 간격</h3>'+data.slice(-8).reverse().map(({r,stats})=>'<div class="listline"><span>'+esc(r.date)+' · '+esc(r.day)+'</span><b>'+formatGap(stats.median)+' (중앙값, '+stats.count+'회)</b></div>').join('');
}
function localClock(iso){return iso?new Date(iso).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}):'—'}
function timingPanel(d){
 const t=timingAnalysis(d);if(!t.timed)return '<p class="muted">세트 시각 미기록 · 이전 기록은 시간을 추정하지 않습니다.</p>';
 const exName=id=>state.exercises.find(e=>e.id===id)?.name||id;
 const metric=(name,x)=>'<div class="stat"><small>'+name+'</small><strong class="time-number">'+formatGap(x.average)+'</strong><small>중앙값 '+formatGap(x.median)+' · '+x.count+'회</small></div>';
 return '<section class="panel time-panel"><h2>기록 간격 분석</h2><div class="stat"><small>첫~마지막 기록 경과</small><strong class="time-number">'+formatGap(t.span)+'</strong><small>시각 '+t.timed+'/'+d.sets.length+'세트 기록</small></div><div class="grid2" style="margin-top:8px">'+metric('동일 종목 연속',t.same)+metric('종목 전환',t.transition)+'</div>'+Object.entries(t.byExercise).map(([id,v])=>'<div class="listline"><div><b>'+esc(exName(id))+'</b><div class="muted">연속 '+v.same.count+'회'+(v.resume.count?' · 복귀 '+v.resume.count+'회':'')+'</div></div><div class="time-value">평균 '+formatGap(v.same.average)+'<br><span class="muted">중앙값 '+formatGap(v.same.median)+(v.resume.count?' · 복귀 '+formatGap(v.resume.average):'')+'</span></div></div>').join('')+'<p class="muted">기록 버튼 사이의 간격입니다. 다음 세트 수행·입력 시간을 포함하며 실제 휴식시간과 다릅니다.</p><details><summary>자동 기록된 세트 순서 및 간격 보기</summary><div class="time-list">'+t.rows.map(row=>'<div class="listline"><div><b>'+row.sequence+'. '+esc(exName(row.exerciseId))+' '+row.exerciseSequence+'세트'+'</b><div class="muted">'+localClock(row.recordedAt)+' · '+fmt(row.weight)+'kg × '+row.reps+'회</div></div><div class="time-value"><b>'+formatGap(row.gap)+'</b><div class="muted">'+(row.resumed?'종목 재개 · 복귀 '+formatGap(row.resumeGap):({same:'동일 종목',transition:'종목 전환',first:'첫 기록'}[row.type]))+'</div></div></div>').join('')+'</div></details></section>';
}
function lockerMarkup(locker){return isValidLocker(locker)?'<div class="settlement-locker"><span>락커번호</span><strong>'+esc(locker)+'</strong></div>':''}
function supersetPanel(session,preview=false){
 const blocks=supersetLabels(session);if(!blocks.length)return '';
 const name=id=>session.exerciseConfig?.[id]?.name||state.exercises.find(e=>e.id===id)?.name||id;
 return '<section class="panel superset-panel"><h2>교대 수행 · 슈퍼세트</h2>'+blocks.map(b=>'<div class="superset-line"><b>'+esc(b.exerciseIds.map(name).join(' ↔ '))+'</b><div class="muted">전체 '+b.start+'~'+b.end+'세트 · '+b.pairs+'회 교대</div>'+(preview?'<label class="row"><input type="checkbox" name="superset_'+b.key+'" '+(b.confirmed?'checked':'')+'>슈퍼세트로 수행했음</label>':chip(b.confirmed?'슈퍼세트 확인':'교대 수행 감지 · 미확인',b.confirmed?'good':''))+'</div>').join('')+'<div class="muted">기록 순서 기반 표시 · 수행력 판정 및 PR·증량 기준 미반영</div></section>';
}
function getPreviewOverrides(form,p){let fd=new FormData(form);return {verdict:fd.get('verdict'),note:fd.get('note'),supersets:alternatingBlocks(state.draft).filter(b=>fd.has('superset_'+b.key)).map(b=>b.key),weights:Object.fromEntries(p.results.map(r=>[r.key,fd.get('next_'+r.key)==null||fd.get('next_'+r.key)===''?r.next:Number(fd.get('next_'+r.key))]))}}
function finishDialog(){
 let d=state.draft;if(!d?.sets.length)return;let p=previewSettlement(state,d);previewRef.value=p;previewRef.signature=signature();
 dialog('<h2>결산 미리보기 · '+DAY_TITLES[d.day]+'</h2>'+lockerMarkup(d.locker)+'<p class="muted">아직 확정하지 않았습니다. 연습은 기록 폐기, 실제 운동은 기록 확정을 누르세요.</p><div class="row between"><b>'+p.actual+' / '+p.planned+'세트</b>'+chip(p.actual===p.planned?'완료':'세트수 확인',p.actual===p.planned?'good':'warn')+'</div><div class="row wrap" style="margin:10px 0">'+p.counts.map(c=>chip(c.name+' '+c.actual+'/'+c.planned,c.actual===c.planned?'good':'warn')).join('')+'</div><form id="settleForm" class="formStack">'+supersetPanel(d,true)+p.results.map(r=>'<div class="panel" style="margin:0"><div class="row wrap"><h3 class="grow">'+esc(r.rec.name)+'</h3>'+chip(r.p.status,r.p.status==='상승'?'good':r.p.status==='하락'?'bad':'warn')+(prLabel(r)?chip(prLabel(r),r.pr?'good':'warn'):'')+'</div><p class="muted">PREV '+esc(recordText(r.prev))+' / 오늘 '+esc(recordText(r.rec))+'</p><p class="muted">기존 첫 세트 PR '+esc(recordText(r.previousPR))+'</p><p>'+esc(comparisonText(r.p))+'</p><p class="muted">BASE '+esc(recordText(r.base))+' · '+esc(comparisonText(r.baseComparison))+(r.baseComparison.pct!=null?' · '+r.baseComparison.pct.toFixed(1)+'%':'')+'</p><p class="muted">선행 전체 '+(r.rec.preceding??'?')+' · 직접 '+(r.rec.directPreceding??'?')+' · 간접 '+(r.rec.indirectPreceding??'?')+'세트</p>'+(r.intervalNotes.length?'<div class="interval-note">'+r.intervalNotes.map(n=>'<p>'+esc(n)+'</p>').join('')+'<div class="muted">간격 영향 가능성 · 다른 변수도 고려</div></div>':'')+'<label>다음 시작 중량 · '+esc(r.advice)+'</label><input name="next_'+esc(r.key)+'" type="number" min="0" step="any" value="'+r.next+'" required></div>').join('')+timingPanel(d)+'<div><label>종합 판정(수정 가능) · 신뢰도 '+esc(p.confidence)+'</label><select name="verdict">'+[['상','상승'],['유','유지'],['하','하락'],['보류','판정 보류']].map(([v,l])=>'<option value="'+v+'" '+(p.verdict===v?'selected':'')+'>'+l+'</option>').join('')+'</select></div><div><label>특이사항</label><input name="note" value="'+esc(p.notes.join('·'))+'"></div><button class="wide" type="button" data-act="copyPreview">AI 분석용 결산 복사</button>'+(p.actual!==p.planned||p.counts.some(c=>c.actual!==c.planned)?'<label class="row"><input type="checkbox" name="confirmIncomplete" required> 미달/초과 세트가 있는 상태로 확정</label>':'')+'<div class="settle-actions"><div class="grid2"><button type="button" data-act="close">수정하기</button><button class="danger" type="button" data-act="discard">기록 폐기</button></div><button class="primary wide" type="submit">기록 확정 · PREV/PR 갱신</button></div></form>');
}
function showSession(s,locker=''){
 if(!s)return;const a=sessionAnalysis(state,s),old=a.original;
 dialog('<h2>'+esc(s.date)+' · '+fullDay[s.day]+'</h2>'+lockerMarkup(locker)+'<p class="muted">'+s.sets.length+'세트 · '+esc(a.verdict)+' '+esc(a.note)+' · 신뢰도 '+esc(a.confidence)+'</p>'+
 (old?.verdict&&(old.verdict!==a.verdict||(old.note||'')!==a.note)?'<p class="muted">당시 저장 판정: '+esc(old.verdict+' '+(old.note||''))+' (보존)</p>':'')+
 (s.note?'<p>운동 메모: '+esc(s.note)+'</p>':'')+(s.painNote?'<p>통증 메모: '+esc(s.painNote)+'</p>':'')+
 supersetPanel(s)+a.results.map(r=>'<section class="panel"><div class="row wrap"><h3 class="grow">'+esc(r.rec.name)+'</h3>'+chip(r.p.status,r.p.status==='상승'?'good':r.p.status==='하락'?'bad':'')+(prLabel(r)?chip(prLabel(r),r.pr?'good':'warn'):'')+'</div><p>'+esc(recordText(r.rec))+'</p><div class="muted">선행 전체 '+(r.rec.preceding??'?')+' · 직접 '+(r.rec.directPreceding??'?')+' · 간접 '+(r.rec.indirectPreceding??'?')+'세트'+(r.rec.configInferred?' · 과거 분류 추정':'')+'<br>목표 '+(r.target?r.target.min+'~'+r.target.max+'회':'미기록')+'</div><p class="muted">PREV '+esc(recordText(r.prev))+'</p><p>'+esc(comparisonText(r.p))+'</p><p class="muted">BASE '+esc(recordText(r.base))+' · '+esc(comparisonText(r.baseComparison))+(r.baseComparison.pct!=null?' · '+r.baseComparison.pct.toFixed(1)+'%':'')+'</p><p class="muted">기존 첫 세트 최고 '+esc(recordText(r.previousPR))+'</p><div class="muted">다음 '+fmt(r.next)+'kg · '+esc(r.advice)+'</div></section>').join('')+
 timingPanel(s)+'<button class="wide" data-act="copySession" data-id="'+esc(s.id)+'">AI 분석용 결산 복사</button><button class="wide plain" data-act="close">닫기</button>');
}
function download(name,data,type){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
async function copy(text){try{await navigator.clipboard.writeText(text);toast('복사 완료')}catch{
 const t=document.createElement('textarea');t.value=text;t.setAttribute('readonly','');t.style.cssText='position:fixed;left:0;top:0;opacity:0';(dlg.open?dlg:document.body).append(t);t.select();let ok=false;try{ok=document.execCommand('copy')}catch{}t.remove();
 if(ok){toast('복사 완료');return}
 if(dlg.open){let old=el('#manualCopy',dlg);if(old)old.remove();const box=document.createElement('div');box.id='manualCopy';box.className='panel';box.innerHTML='<label>전체 선택 후 복사하세요.</label><textarea rows="7"></textarea>';box.querySelector('textarea').value=text;dlg.append(box);box.scrollIntoView();box.querySelector('textarea').select()}else dialog('<h2>텍스트 복사</h2><textarea rows="12">'+esc(text)+'</textarea><p class="muted">전체 선택 후 복사하세요.</p><button data-act="close">닫기</button>');
 }}
async function connectCloud(){
 let remote=await cloud.pull();let existing=state.exercises.length||state.sessions.length||state.body.length;
 if(remote&&existing&&JSON.stringify(cloudSnapshot(remote.state))!==JSON.stringify(cloudSnapshot(state))){
  dialog('<h2>클라우드와 로컬 기록이 다릅니다</h2><p>자동 덮어쓰지 않습니다. 먼저 JSON 백업 후 저장할 쪽을 선택하세요. 클라우드 복원은 현재 기기의 기록을 교체합니다.</p><button class="wide" data-act="backup">로컬 백업</button><button class="wide" data-act="acceptRemote">클라우드에서 복원</button><button class="wide" data-act="replaceRemote">내 로컬 기록을 클라우드에 저장</button><button class="wide plain" data-act="close">취소</button>');return
 }
 if(remote){meta={linked:true,dirty:false,revision:remote.revision,account:cloud.info().session.user.id};await acceptCloudState(remote);if(meta.dirty)await syncCloud(false)}
 else {if(existing&&!confirm('이 계정의 클라우드에 현재 기기 운동 기록을 저장할까요?'))return;meta={linked:true,dirty:true,revision:null,account:cloud.info().session.user.id};await persist(false);if(!await syncCloud()){render();return}}
 render();toast('클라우드 연결 완료');
}
document.addEventListener('focusin',e=>{if(!touchKeypad&&e.target.dataset?.reps)selectRep(e.target.dataset.reps)});
document.addEventListener('click',async e=>{
 if(e.target.form?.id==='bodyForm'&&Object.hasOwn(BODY_FIELDS,e.target.name)){openBodyPad(e.target);return}
 if(e.target.form?.id==='bodyForm'&&e.target.matches?.('input:not([readonly]),textarea,select'))closeBodyPad();
 if(touchKeypad&&e.target.dataset?.reps){openRepPad(e.target.dataset.reps);return}
 let btn=e.target.closest('button');if(!btn)return;if(Date.now()<suppressClickUntil){e.preventDefault();return;}let a=btn.dataset.act;if(btn.dataset.nav){nav(btn.dataset.nav);return}if(btn.dataset.history){historyTab=btn.dataset.history;render();return}if(!a)return;e.preventDefault();
 try{
 if(a==='bodyPadKey'){bodyPadKey(btn.dataset.key);return}
 if(a==='bodyPadClose'){closeBodyPad();return}
 if(a==='bodyPadSave'){saveBodyPad();return}
 if(a==='bodyPadNext'){const form=bodyPadForm();if(form)openBodyPad(form.elements[btn.dataset.field]);return}
 if(a==='jumpTop'){closeRepPad();document.activeElement?.blur?.();window.scrollTo({top:0,behavior:'instant'});rememberView();return}
 if(a==='jumpGroup'){closeRepPad();document.activeElement?.blur?.();const group=el('[data-group-title="'+CSS.escape(btn.dataset.group)+'"]');group?.scrollIntoView?.({behavior:'instant',block:'start'});rememberView();return}
 if(a==='repKey'){repKey(btn.dataset.key);return}
 if(a==='repClose'){closeRepPad();return}
 if(a==='repSave'){const input=padInput();if(input&&padSelection.id===btn.dataset.id)el('button[data-act="addSet"][data-id="'+CSS.escape(padSelection.id)+'"]')?.click?.();return}
 let id=btn.dataset.id,d=state.draft;
 if(committing||configSaving)return;
 if(await refreshLocal(true)||committing||configSaving)return;d=state.draft;
 if(a==='close'){close();return}
 if(a==='calendarPrev'||a==='calendarNext'||a==='calendarToday'){calendarMonth=a==='calendarToday'?dateNow().slice(0,7):shiftMonth(calendarMonth,a==='calendarPrev'?-1:1);refreshCalendar();rememberView();return}

 if(a==='addSet'){
  if(!isValidLocker(d?.locker)){toast('먼저 TODAY 상단에서 숫자로 된 락커번호를 저장하세요.');return}
  let w=el('#w-'+CSS.escape(id)),r=el('#r-'+CSS.escape(id)),weight=Number(w.value),reps=Number(r.value);
  if(w.value===''||r.value===''||!Number.isFinite(weight)||weight<0||!Number.isInteger(reps)||reps<0||reps>999){toast('중량과 반복수를 올바르게 입력하세요.');return}
  const old=structuredClone(state);committing=true;btn.disabled=true;
  try{captureExercise(state,d,id);addRecordedSet(d,id,weight,reps);await persist(false)}
  catch(err){state=old;btn.disabled=false;throw err}
  finally{committing=false}
  rememberEntry(id,'weight',String(weight));rememberEntry(id,'reps','');
  if(padSelection&&padSelection.id!==id)closeRepPad();selectRep(id);
  patchRecordedSet(id);updateRepPadValue();toast('세트 임시 저장 완료');return
 }
 if(a==='weightStep'){if(!isValidLocker(d?.locker))return;let w=el('#w-'+CSS.escape(id)),ex=state.exercises.find(x=>x.id===id);w.value=Math.max(0,Number((Number(w.value)+Number(btn.dataset.dir)*ex.step).toFixed(3)));rememberEntry(id,'weight',String(w.value));return}
 if(a==='editSet'){let s=d.sets.find(x=>x.id===id);dialog('<h2>세트 수정</h2><form id="setForm" class="formStack"><input type="hidden" name="setId" value="'+esc(id)+'"><div><label>중량</label><input name="weight" type="number" min="0" step="any" value="'+s.weight+'" required></div><div><label>반복수</label><input name="reps" type="number" min="0" max="999" step="1" value="'+s.reps+'" required></div><button type="submit" class="primary">수정 저장</button><button type="button" class="danger" data-act="deleteSet" data-id="'+esc(id)+'">세트 삭제</button><button type="button" data-act="close">취소</button></form>');return}
 if(a==='deleteSet'){if(confirm('이 세트를 삭제할까요?')){d.sets=d.sets.filter(s=>s.id!==id);await persist(false);close();render()}return}
 if(a==='chooseDay'){if(d?.sets.length){toast('진행 중인 운동을 확정하거나 폐기하세요.');return}dialog('<h2>운동 선택</h2><form id="dayForm" class="formStack"><label>운동 날짜</label><input type="date" name="date" value="'+(d?.date||dateNow())+'" required><label>사이클</label><input type="number" name="cycle" min="1" value="'+(d?.cycle||state.settings.cycle)+'" required><label>부위</label><select name="day">'+DAYS.map(x=>'<option value="'+x+'" '+((d?.day||state.settings.day)===x?'selected':'')+'>'+fullDay[x]+'</option>').join('')+'</select><button class="primary">선택</button><button type="button" data-act="close">취소</button></form>');return}
 if(a==='addExercise'||a==='editExercise'){exerciseEditor(id,btn.dataset.group);return}
 if(a==='showHidden'){hiddenEditor(btn.dataset.group);return}
 if(a==='panelPosition'){positionEditor(id);return}
 if(a==='movePanel'){await movePanel(id,btn.dataset.target);positionEditor(id);return}
 if(a==='hideExercise'||a==='restoreExercise'){
  const day=d?.day||state.settings.day,hide=a==='hideExercise';
  if(hide&&!confirm('이 루틴에서 종목을 제거할까요? 기존 운동 기록은 그대로 남습니다.'))return;
  await saveConfig(next=>setExerciseHidden(next,day,id,hide));close();render();toast(hide?'종목 제거 완료 · 기존 기록 보존':'종목 복원 완료');return;
 }
 if(a==='editOrder'){dialog('<h2>실제 종목 수행 순서</h2><p class="muted">종목 순서는 세트 입력 순서로 자동 계산됩니다. 실제 수행과 입력 순서가 다를 때만 수정하세요. 동일 숫자는 입력하지 마세요.</p><form id="orderForm" class="formStack">'+summarize(state,d).map(r=>'<div class="row"><label class="grow">'+esc(r.name)+'</label><input style="width:90px" name="'+esc(r.exerciseId)+'" type="number" min="1" max="99" value="'+r.order+'" required></div>').join('')+'<button class="primary">저장</button><button type="button" data-act="close">취소</button></form>');return}
 if(a==='note'){dialog('<h2>운동 메모</h2><form id="noteForm" class="formStack"><label>운동 특이사항 (선택)</label><textarea name="note" rows="3">'+esc(d.note)+'</textarea><label>통증·불편함 (선택)</label><textarea name="painNote" rows="3">'+esc(d.painNote||'')+'</textarea><button class="primary wide">저장</button></form>');return}
 if(a==='discard'){if(!d)return;if(confirm('이 임시 운동을 폐기할까요? 확정 기록과 PREV/PR은 변경되지 않습니다.')){discardDraft(state);await persist(false);clearEntries(d);closeRepPad();close();render();toast('임시 운동 폐기 완료')}return}
 if(a==='settle'){finishDialog();return}
 if(a==='copyPreview'){if(!previewRef.value||previewRef.signature!==signature()){toast('데이터가 변경되었습니다. 결산을 다시 열어 주세요.');return}let f=el('#settleForm');copy(sessionText(state,d,previewRef.value,getPreviewOverrides(f,previewRef.value)));return}
 if(a==='session'){showSession(state.sessions.find(s=>s.id===id));return}
 if(a==='copySession'){let s=state.sessions.find(x=>x.id===id);copy(sessionText(state,s));return}
 if(a==='copyExport'){copy(exportText(state,period));return}
 if(a==='txtExport'){download('운동_분석_'+dateNow()+'.txt',exportText(state,period),'text/plain;charset=utf-8');return}
 if(a==='backupV12'||a==='backupCloudV12'){const b=a==='backupV12'?backup12:cloudBackup12;if(!b){toast('업데이트 전 원본 없음');return}download('iron-log-pre-v13-'+(a==='backupV12'?'local':'cloud')+'.json',JSON.stringify(b,null,2),'application/json');return}
 if(a==='backupCloud'){const remote=await cloud.pull();if(!remote){toast('클라우드 기록 없음');return}download('iron-log-cloud-'+dateNow()+'.json',JSON.stringify(remote.state,null,2),'application/json');return}
 if(a==='backup'){download('iron-log-backup-'+dateNow()+'.json',JSON.stringify(state,null,2),'application/json');return}
 if(a==='import'){let f=document.createElement('input');f.type='file';f.accept='.json,application/json';f.onchange=async()=>{try{let s=validateState(JSON.parse(await f.files[0].text()));if((state.sessions.length||state.exercises.length)&&!confirm('현재 기기의 기록을 파일 데이터로 교체할까요? 먼저 백업을 권장합니다.'))return;state=migrateState(s).state;await persist();nav('today');toast('기록 불러오기 완료')}catch(err){toast(err.message)}};f.click();return}
 if(a==='editBody'){loadBodyDate(id,{scroll:true});return}
 if(a==='editRoutine'){let day=btn.dataset.day;dialog('<h2>'+fullDay[day]+' 루틴</h2><form id="routineForm" class="formStack"><input type="hidden" name="day" value="'+day+'">'+state.groups[day].map((g,i)=>'<div><label>'+esc(g[0])+' · 세트 / 최소 반복 / 최대 반복</label><div class="grid3">'+g.slice(1).map((v,j)=>'<input name="g'+i+'_'+j+'" type="number" min="1" max="99" value="'+v+'" required>').join('')+'</div></div>').join('')+'<button class="primary">루틴 저장</button><button type="button" data-act="close">취소</button></form>');return}
 if(a==='linkCloud'){await connectCloud();return}
 if(a==='sync'){await syncCloud(true);return}
 if(a==='logout'){await cloud.signOut();meta={linked:false,dirty:false,revision:null,account:null};await persist(false);render();toast('로그아웃');return}
 if(a==='cloudPull'||a==='acceptRemote'||a==='replaceRemote'){
  let remote=await cloud.pull();
  if(a==='replaceRemote'){if(!confirm('클라우드 기록을 현재 로컬 기록으로 교체할까요?'))return;meta={linked:true,dirty:true,revision:remote?.revision??null,account:cloud.info().session.user.id};await persist(false);close();await syncCloud(true)}
  else{if(!remote){toast('클라우드 기록이 없습니다.');return}if(!confirm('현재 로컬 기록을 클라우드 기록으로 교체할까요?'))return;meta={linked:true,dirty:false,revision:remote.revision,account:cloud.info().session.user.id};await acceptCloudState(remote);if(meta.dirty)await syncCloud(false);close();render();toast('클라우드 복원 완료')}return
 }
 if(a==='persistStorage'){let ok=await navigator.storage?.persist?.();toast(ok?'영구 저장 권한 요청 성공. 백업은 계속 권장합니다.':'브라우저가 요청을 승인하지 않았습니다. 백업을 권장합니다.');return}
 }catch(err){toast(err.message)}
});
document.addEventListener('submit',async e=>{
 e.preventDefault();if(committing||configSaving)return;let f=e.target,formId=f.getAttribute('id'),fd=new FormData(f),v=k=>fd.get(k),n=k=>Number(v(k)),d=state.draft;
 try{
 if(await refreshLocal(true)||committing||configSaving)return;d=state.draft;
 if(!['lockerForm','exerciseForm','setForm','dayForm','orderForm','noteForm','settleForm','bodyForm','splitStartForm','ruleForm','routineForm','cloudForm','loginForm'].includes(formId))throw Error('저장할 화면을 확인하지 못했습니다. 창을 닫고 다시 열어 주세요.');
 if(formId==='lockerForm'){
  const old=structuredClone(state);committing=true;
  try{if(!d)state.draft=d=makeDraft(state);setLocker(d,v('lockerNumberV14'));await persist(false)}
  catch(e){state=old;throw e}finally{committing=false}
  render();toast('락커번호 저장 완료');return;
 }
 if(formId==='exerciseForm'){
  const btn=f.querySelector('[type=submit]'),errBox=el('#exerciseError',dlg);
  if(errBox)errBox.hidden=true;notice('저장 중…','progress');if(btn){btn.disabled=true;btn.textContent='저장 중…'}
  try{
   // FormData with explicit checks handles locale/number errors rather than silent native form rejection.
   const input={id:v('exerciseId'),name:v('name'),weight:v('weight'),step:v('step'),min:v('min'),max:v('max'),increaseAt:v('increaseAt'),groups:Object.fromEntries(DAYS.map(day=>[day,v('group_'+day)])),assists:Object.fromEntries(DAYS.map(day=>[day,state.groups[day].filter((g,i)=>fd.has('assist_'+day+'_'+i)).map(g=>g[0])]))};
   for(const k of ['weight','step','min','max','increaseAt'])if(f.elements?.[k]?.validity?.badInput)throw Error('숫자 형식을 확인해 주세요: '+({weight:'시작 중량',step:'증감 단위',min:'반복 하한',max:'반복 상단',increaseAt:'증량 기준'}[k]));
   await saveConfig(next=>updateExercise(next,input));
  }catch(err){exerciseError(err.message);if(btn){btn.disabled=false;btn.textContent='저장'}return}
  close();render();toast('종목 저장 완료');return;
 }
 if(formId==='setForm'){let s=d.sets.find(x=>x.id===v('setId'));s.weight=n('weight');s.reps=n('reps');await persist(false);close();render();toast('세트 수정 완료')}
 if(formId==='dayForm'){const locker=isValidLocker(d?.locker)?d.locker:'';if(d)clearEntries(d);state.draft=makeDraft(state,v('day'),v('date'));state.draft.cycle=n('cycle');state.draft.locker=locker;await persist(false);close();render();toast('운동 선택 완료')}
 if(formId==='orderForm'){let vals=[...fd.values()].map(Number);if(new Set(vals).size!==vals.length)throw Error('순서 숫자가 중복됩니다.');d.orderOverrides=Object.fromEntries([...fd.entries()].map(([k,val])=>[k,Number(val)]));await persist(false);close();render();toast('실제 순서 수정 완료')}
 if(formId==='noteForm'){d.note=v('note');d.painNote=v('painNote')||'';await persist(false);close();render();toast('메모 저장 완료')}
 if(formId==='settleForm'){
  if(committing)return;if(!d||!previewRef.value||previewRef.signature!==signature())throw Error('데이터가 변경되었습니다. 수정하기를 누른 뒤 다시 결산하세요.');
  committing=true;const submit=f.querySelector('[type=submit]');submit.disabled=true;
  const old=state,oldDirty=meta.dirty;let s;
  try{const next=structuredClone(state);s=commitSettlement(next,next.draft,previewRef.value,getPreviewOverrides(f,previewRef.value));state=next;await persist()}
  catch(err){state=old;meta.dirty=oldDirty;clearTimeout(syncTimer);submit.disabled=false;throw err}finally{committing=false}
  const locker=d.locker;clearEntries(d);close();historyTab='sessions';nav('history');showSession(s,locker);toast('기록 확정 · PREV·PR 갱신')
 }
 if(formId==='splitStartForm'){const date=v('start');if(!validDayKey(date)||date>dateNow())throw Error('시작일을 올바르게 선택하세요.');await saveConfig(next=>{next.settings.fiveSplitStart=date});refreshCalendar();toast('5분할 시작일 저장 완료');return}
 if(formId==='bodyForm'){const date=v('date');if(!validDayKey(date))throw Error('날짜를 올바르게 선택하세요.');for(const [k,[label]] of Object.entries(BODY_FIELDS)){const value=v(k);if(value!==''&&(!Number.isFinite(Number(value))||Number(value)<0||(k==='fatPct'&&Number(value)>100)))throw Error(label+' 입력값을 확인하세요.')}await saveConfig(next=>{let b=next.body.find(x=>x.date===date)||{date};if(!next.body.includes(b))next.body.push(b);for(let k of ['weight','fatPct','muscle','fatMass']){if(v(k)==='')delete b[k];else b[k]=n(k)}b.running=fd.has('running');b.runningEdited=true;b.note=v('note')});bodyDate=date;calendarMonth=date.slice(0,7);render();toast('일지 저장 완료')}
 if(formId==='ruleForm'){state.settings.rules={successes:n('successes'),downGap:n('downGap'),compareOrder:fd.has('compareOrder')};await persist();render();toast('규칙 저장')}
 if(formId==='routineForm'){let day=v('day');state.groups[day]=state.groups[day].map((g,i)=>{let a=n('g'+i+'_1'),b=n('g'+i+'_2');if(a>b)throw Error('반복수 범위를 확인하세요.');return[g[0],n('g'+i+'_0'),a,b]});await persist();close();render();toast('루틴 저장')}
 if(formId==='cloudForm'){let c=cloud.info().config;await cloud.configure(v('url'),v('key'));if(c?.url!==v('url').trim().replace(/\/$/,'')||c?.key!==v('key').trim()){meta={linked:false,dirty:false,revision:null,account:null};await persist(false)}render();toast('연결 설정 저장')}
 if(formId==='loginForm'){await cloud.signIn(v('email'),v('password'));meta={linked:false,dirty:false,revision:null,account:cloud.info().session.user.id};await persist(false);render();await connectCloud()}
 }catch(err){toast(err.message)}
});
// Touch: wait for a held header/card without blocking ordinary scrolling.
// Mouse: the same hold gesture; quick taps on the title open the editor.
let panelDrag=null;
function dragStart(target,x,y,pointer){
 if(page!=='today'||dlg.open||configSaving||committing)return;
 const card=target.closest('.exercise');if(!card)return;
 if(target.closest('input,select,textarea,label')||(target.closest('button')&&!target.closest('.exercise-name,.drag-handle')))return;
 if(target.closest('.sets,.entry'))return;
 if(panelDrag)dragEnd(false);
 const drag={card,grid:card.parentElement,id:card.dataset.ex,x,y,originX:x,originY:y,pointer,active:false,target:null,timer:null,raf:null};
 panelDrag=drag;drag.timer=setTimeout(()=>{
  if(panelDrag!==drag||!card.isConnected)return;
  drag.active=true;card.classList.add('drag-source');document.body.classList.add('panel-dragging');
  const frame=()=>{
   if(panelDrag!==drag||!drag.active)return;
   const edge=85;let delta=drag.y<edge?-9:drag.y>window.innerHeight-edge?9:0;
   if(delta){window.scrollBy(0,delta);dragTarget(drag.x,drag.y)}
   drag.raf=requestAnimationFrame(frame);
  };drag.raf=requestAnimationFrame(frame);
 },420);
}
function dragTarget(x,y){
 if(!panelDrag?.active)return;
 const d=panelDrag,c=document.elementFromPoint(x,y)?.closest('.exercise');
 const target=c&&c!==d.card&&c.parentElement===d.grid?c:null;
 if(d.target!==target){d.target?.classList.remove('drag-target');d.target=target;target?.classList.add('drag-target')}
}
function dragMove(x,y,e){
 const d=panelDrag;if(!d)return;d.x=x;d.y=y;
 if(!d.active){if(Math.hypot(x-d.originX,y-d.originY)>9)dragEnd(false);return}
 if(e.cancelable)e.preventDefault();dragTarget(x,y);
}
function dragEnd(commit){
 const d=panelDrag;if(!d)return;panelDrag=null;clearTimeout(d.timer);if(d.raf!=null)cancelAnimationFrame(d.raf);
 d.card.classList.remove('drag-source');d.target?.classList.remove('drag-target');document.body.classList.remove('panel-dragging');
 if(d.active){suppressClickUntil=Date.now()+450;if(commit&&d.target)movePanel(d.id,d.target.dataset.ex).catch(e=>toast(e.message))}
}
document.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'&&e.button===0)dragStart(e.target,e.clientX,e.clientY,'mouse')});
document.addEventListener('pointermove',e=>{if(panelDrag?.pointer==='mouse')dragMove(e.clientX,e.clientY,e)});
document.addEventListener('pointerup',()=>{if(panelDrag?.pointer==='mouse')dragEnd(true)});
document.addEventListener('pointercancel',()=>{if(panelDrag?.pointer==='mouse')dragEnd(false)});
document.addEventListener('touchstart',e=>{if(e.touches.length!==1){dragEnd(false);return}const t=e.touches[0];dragStart(e.target,t.clientX,t.clientY,'touch')},{passive:true});
document.addEventListener('touchmove',e=>{if(panelDrag?.pointer==='touch'){if(e.touches.length!==1){dragEnd(false);return}const t=e.touches[0];dragMove(t.clientX,t.clientY,e)}},{passive:false});
document.addEventListener('touchend',()=>{if(panelDrag?.pointer==='touch')dragEnd(true)});
document.addEventListener('touchcancel',()=>{if(panelDrag?.pointer==='touch')dragEnd(false)});
document.addEventListener('contextmenu',e=>{if(panelDrag?.active||e.target.closest('.exercise-header'))e.preventDefault()});
window.addEventListener('blur',()=>dragEnd(false));
document.addEventListener('invalid',e=>{
 if(e.target.id==='lockerNumberV14'){toast('락커번호는 숫자만 입력하세요. (1~24자리)');return}
 if(!dlg.open||!dlg.contains?.(e.target))return;
 const item=e.target,name=item.labels?.[0]?.textContent||item.previousElementSibling?.textContent||item.name||'입력값';
 notice(name+' : '+(item.validationMessage||'입력값을 확인하세요.'),'error');
},true);
document.addEventListener('cancel',e=>{if(e.target===dlg){e.preventDefault();close()}},true);
const bodyAutoHint='체중과 체지방량 또는 체지방률 입력 시 나머지를 자동 계산합니다. 직접 입력한 값은 유지합니다.';
function resetBodyAuto(form){delete form.dataset.autoFat;el('#bodyAutoHint').textContent=bodyAutoHint}
function checkLockerInput(t){
 if(t.value!==''&&!isValidLocker(t.value)){t.value='';toast('락커번호는 숫자만 입력하세요. (1~24자리)')}
}
document.addEventListener('beforeinput',e=>{
 if(e.target.id==='lockerNumberV14'&&!e.isComposing&&typeof e.data==='string'&&/[^0-9]/.test(e.data)){
  e.preventDefault();toast('락커번호는 숫자만 입력하세요.');
 }
});
document.addEventListener('compositionend',e=>{if(e.target.id==='lockerNumberV14')checkLockerInput(e.target)});
function updateBodyAuto(t){
 if(t.form?.id==='bodyForm'&&['weight','fatPct','fatMass'].includes(t.name)){
  const f=t.form,keys=['weight','fatPct','fatMass'],input=Object.fromEntries(keys.map(k=>[k,f.elements[k].value]));
  const a=bodyAutoFill(input,t.name,f.dataset.autoFat||null);
  for(const k of keys)if(f.elements[k].value!==a.values[k])f.elements[k].value=a.values[k];
  if(a.derived)f.dataset.autoFat=a.derived;else delete f.dataset.autoFat;
  el('#bodyAutoHint').textContent=a.derived?(a.derived==='fatPct'?'체지방률':'체지방량')+' 자동 계산 · 직접 수정 가능':bodyAutoHint;
 }
}
document.addEventListener('input',e=>{
 const t=e.target;
 if(t.id==='lockerNumberV14'&&!e.isComposing)checkLockerInput(t);
 updateBodyAuto(t);
 if(t.dataset?.weight)rememberEntry(t.dataset.weight,'weight',t.value);if(t.dataset?.reps){if(!touchKeypad)selectRep(t.dataset.reps);rememberEntry(t.dataset.reps,'reps',t.value)}
});
document.addEventListener('change',async e=>{let t=e.target;if(t.name?.startsWith('group_')&&t.value==='숄더프레스'){const day=t.name.slice(6),i=state.groups[day]?.findIndex(g=>g[0]==='측면 어깨');if(i>=0&&t.form?.elements?.['assist_'+day+'_'+i])t.form.elements['assist_'+day+'_'+i].checked=true}if(t.id==='period')period=t.value;if(t.id==='trendSelect'){trendId=t.value;render()}if(t.dataset.weight)rememberEntry(t.dataset.weight,'weight',t.value);if(t.dataset.reps)rememberEntry(t.dataset.reps,'reps',t.value);if(t.name==='date'&&t.form?.id==='bodyForm')loadBodyDate(t.value)});
document.addEventListener('keydown',e=>{interactionEpoch++;
 if(e.target.form?.id==='bodyForm'&&Object.hasOwn(BODY_FIELDS,e.target.name)){if(e.key==='Enter'||e.key===' '){e.preventDefault();if(bodyPadForm()&&bodyPadEntry.field===e.target.name)saveBodyPad();else openBodyPad(e.target);return}if(e.key==='Escape'){closeBodyPad();return}if(/^[0-9]$/.test(e.key)||e.key==='Backspace'||e.key==='Delete'){e.preventDefault();openBodyPad(e.target);bodyPadKey(e.key==='Backspace'?'del':e.key==='Delete'?'clear':e.key);return}}
 if(touchKeypad&&padInput()&&e.target.dataset?.reps===padSelection.id&&(/^[0-9]$/.test(e.key)||e.key==='Backspace'||e.key==='Delete')){e.preventDefault();repKey(e.key==='Backspace'?'del':e.key==='Delete'?'clear':e.key);return}if(e.key==='Enter'&&e.target.id?.startsWith('r-')){e.preventDefault();let id=e.target.id.slice(2);el('button[data-act="addSet"][data-id="'+CSS.escape(id)+'"]')?.click()}});
const initialScroll=Number(ui.scroll)||0;render({restore:initialScroll});if(touchKeypad&&padSelection)keepPadInputVisible();if(meta.linked)syncCloud(false);
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(r=>r.update()).catch(console.warn);
