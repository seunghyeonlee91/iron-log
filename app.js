import {DAYS,DAY_TITLES,addRecordedSet,timingAnalysis,intervalStats,formatGap,activityLabel,bodyRunning,sessionText,cloudSnapshot,mergeRemoteState,discardDraft,emptyState,uid,dateNow,fmt,contextKey,startWeight,target,currentExercises,hiddenExercises,isExerciseHidden,setExerciseHidden,reorderExercise,updateExercise,makeDraft,groupCounts,previewSettlement,commitSettlement,recordText,meanWeight,validateState,exportText,summarize} from './core.js?v=1.2.0';
import {get,putMany} from './storage.js?v=1.2.0';
import * as cloud from './supabase.js?v=1.2.0';
const el=(q,root=document)=>root.querySelector(q);
const root=el('#app'),dlg=el('#dialog'),toastEl=el('#toast');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fullDay={가:'가슴',등:'등',어:'어깨',팔:'팔',하:'하체'};
let state=await get('state')||emptyState(),page='today',historyTab='sessions',trendId='',period='all',toastTimer,saveQueue=Promise.resolve(),syncTimer,cloudBusy=false;
let meta=await get('syncMeta')||{linked:false,revision:null,dirty:false,account:null};
await cloud.loadCloud();
if(meta.account&&meta.account!==cloud.info().session?.user?.id)meta={linked:false,revision:null,dirty:false,account:null};
const previewRef={value:null,signature:null};
const signature=()=>JSON.stringify(state);
let committing=false,configSaving=false,suppressClickUntil=0;
function notice(s,kind='error'){
 const box=el('#dialogNotice',dlg);if(!box)return;box.textContent=s;box.className='dialog-notice '+kind;box.hidden=!s;
}
function toast(s){clearTimeout(toastTimer);if(dlg.open){notice(s,/완료|성공/.test(s)?'success':'error');return}toastEl.textContent=s;toastEl.style.display='block';toastTimer=setTimeout(()=>toastEl.style.display='none',3800)}
function status(){const b=el('#cloudBadge'),has=cloud.info().session;let label=!has?'로컬 저장':!navigator.onLine?'오프라인':!meta.linked?'연결 대기':meta.dirty?'동기화 대기':'동기화 완료';b.innerHTML='<i></i> '+label}
function persist(mark=true){if(mark&&meta.linked)meta.dirty=true;let snapshot=structuredClone(state),m=structuredClone(meta);saveQueue=saveQueue.catch(()=>{}).then(async()=>{await putMany({state:snapshot,syncMeta:m});if(mark&&meta.linked){clearTimeout(syncTimer);syncTimer=setTimeout(()=>syncCloud(false),1600)}}).catch(e=>{toast('저장 실패: '+e.message);throw e});status();return saveQueue}
async function saveConfig(change){
 if(configSaving||committing)throw Error('저장 중입니다. 잠시 기다려 주세요.');
 configSaving=true;let before=state,dirty=meta.dirty;
 try{let next=structuredClone(state),result=change(next);state=next;await persist();return result}
 catch(e){state=before;meta.dirty=dirty;status();throw e}
 finally{configSaving=false}
}
async function syncCloud(manual=true){
 if(cloudBusy||!meta.linked||!cloud.info().session||!navigator.onLine){if(manual)toast('클라우드 연결 또는 인터넷 상태 확인');return}
 cloudBusy=true;
 try{
  await saveQueue;
  if(meta.dirty){
   let snapshot=cloudSnapshot(state),res=await cloud.push(snapshot,meta.revision);
   meta.revision=res.revision;meta.dirty=JSON.stringify(snapshot)!==JSON.stringify(cloudSnapshot(state));
   await persist(false);if(meta.dirty){clearTimeout(syncTimer);syncTimer=setTimeout(()=>syncCloud(false),800)}
  }else{
   let res=await cloud.pull();
   if(res&&res.revision!==meta.revision){if(meta.dirty)throw Error('동기화 중 입력이 변경되어 다시 시도하세요.');state=mergeRemoteState(res.state,state.draft);meta.revision=res.revision;await persist(false);render()}
  }
  if(manual)toast('동기화 완료');return true;
 }catch(e){toast('동기화 보류: '+e.message);if(manual)render();return false}
 finally{cloudBusy=false;status()}
}
window.addEventListener('online',()=>{status();syncCloud(false)});window.addEventListener('offline',status);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')syncCloud(false)});
function nav(p){page=p;render();window.scrollTo({top:0,behavior:'instant'})}
function draw(title,sub,extra=''){return '<div class="hero"><div><div class="eyebrow">IRON LOG</div><h1>'+esc(title)+'</h1><div class="sub">'+esc(sub)+'</div></div>'+extra+'</div>'}
function chip(t,kind=''){return '<span class="chip '+kind+'">'+esc(t)+'</span>'}
function dialog(html){
 dlg.innerHTML='<div class="dialog-heading"><div id="dialogNotice" class="dialog-notice" role="status" aria-live="polite" hidden></div><button type="button" class="dialog-x" data-act="close" aria-label="창 닫기" title="닫기">×</button></div><div class="dialog-content">'+html+'</div>';
 if(!dlg.open)dlg.showModal();dlg.scrollTop=0;
}
function close(){if(committing||configSaving)return;dlg.close();dlg.innerHTML='';previewRef.value=null;previewRef.signature=null}
function empty(msg){return '<div class="panel empty">'+esc(msg)+'</div>'}
function showToday(){
 let d=state.draft,day=d?.day||state.settings.day,cycle=d?.cycle||state.settings.cycle,gs=state.groups[day]||[];
 let counts=d?groupCounts(state,d):gs.map(g=>({name:g[0],planned:g[1],actual:0})),actual=d?.sets.length||0,planned=counts.reduce((s,c)=>s+c.planned,0);
 let order=d?summarize(state,d):[];
 root.innerHTML=draw(DAY_TITLES[day],cycle+'사이클 · '+(d?.date||dateNow()),'<button class="small" data-act="chooseDay">운동 선택</button>')+
 '<section class="panel"><div class="row between"><div><div class="muted">오늘 완료</div><span class="number">'+actual+'</span> <span class="muted">/ '+planned+'세트</span></div>'+chip(actual===planned&&planned?'완료':'블라인드 모드',actual===planned?'good':'')+'</div><div class="progress"><div style="width:'+Math.min(100,planned?actual/planned*100:0)+'%"></div></div><div class="row wrap">'+counts.map(c=>chip(c.name+' '+c.actual+'/'+c.planned,c.actual>=c.planned?'good':'')).join('')+'</div>'+(actual?'<div class="draft-state"><span>임시 기록 · 이 기기에 저장</span><button class="small plain danger" data-act="discard">폐기</button></div>':'')+'</section>'+
 (!state.exercises.length?'<section class="panel"><h2>첫 운동을 준비하세요</h2><p class="muted">기존 기록을 가져오거나 운동 종목을 직접 추가하세요. 이전 반복수는 이 화면에 표시되지 않습니다.</p><button class="primary wide" data-act="import">개인 기록 불러오기</button><button class="wide" style="margin-top:8px" data-act="addExercise">종목 추가</button></section>':'')+
 gs.map(g=>{
  let exercises=currentExercises(state,day).filter(e=>e.groups[day]===g[0]);let c=counts.find(x=>x.name===g[0]),hidden=hiddenExercises(state,day,g[0]);
  return '<div class="group-title"><h2>'+esc(g[0])+' · '+g[2]+'~'+g[3]+'회</h2><div class="row">'+chip(c.actual+'/'+c.planned,c.actual>=c.planned?'good':'')+'<button class="group-add" data-act="addExercise" data-group="'+esc(g[0])+'" aria-label="'+esc(g[0])+' 종목 추가">+</button></div></div><div class="exgrid" data-group-grid="'+esc(g[0])+'" data-day="'+day+'">'+exercises.map(e=>exerciseCard(e,day,d,order)).join('')+'</div>'+(hidden.length?'<button class="small plain restore-hidden" data-act="showHidden" data-group="'+esc(g[0])+'">숨긴 종목 복원 ('+hidden.length+')</button>':'')
 }).join('')+
 '<div class="row wrap" style="margin-top:16px"><button class="small" data-act="addExercise">+ 종목 추가</button>'+(d?'<button class="small" data-act="editOrder">자동 순서 수정</button><button class="small" data-act="note">메모</button>':'')+'</div>'+
 '<div class="sticky"><button class="primary wide" data-act="settle" '+(!actual?'disabled':'')+'>결산 미리보기 ('+actual+'/'+planned+')</button></div>';
}
function exerciseCard(e,day,d,order){
 const id=esc(e.id),sets=(d?.sets||[]).filter(s=>s.exerciseId===e.id),r=order.find(x=>x.exerciseId===e.id),w=d?.weights?.[e.id]??sets.at(-1)?.weight??startWeight(state,e,day),t=target(state,e,day);
 return '<article class="panel exercise" data-ex="'+id+'"><div class="row between exercise-header"><div class="grow"><h3><button type="button" class="exercise-name" data-act="editExercise" data-id="'+id+'">'+esc(e.name)+'</button></h3><div class="muted">'+t.min+'~'+t.max+'회 · '+sets.length+'세트 입력</div></div>'+(r?chip('순 '+r.order,'good'):chip('미수행'))+'<button type="button" class="drag-handle" data-act="panelPosition" data-id="'+id+'" aria-label="패널 순서 변경" title="길게 눌러 이동">⠿</button></div>'+
 (sets.length?'<div class="sets">'+sets.map(s=>'<button class="set" data-act="editSet" data-id="'+esc(s.id)+'">'+fmt(s.weight)+'kg · <b>'+s.reps+'</b>회</button>').join('')+'</div>':'')+
 '<div class="entry"><div><label for="w-'+id+'">중량 kg</label><div class="weightfield"><input id="w-'+id+'" data-weight="'+id+'" type="number" inputmode="decimal" min="0" step="any" value="'+w+'"></div></div><div><label for="r-'+id+'">반복수</label><input id="r-'+id+'" type="number" inputmode="numeric" min="0" max="999" step="1" placeholder="횟수"></div><button class="primary" data-act="addSet" data-id="'+id+'">+ 기록</button></div>'+
 '<div class="row between" style="margin-top:6px"><div class="row"><button class="small" data-act="weightStep" data-id="'+id+'" data-dir="-1">− '+fmt(e.step||0)+'</button><button class="small" data-act="weightStep" data-id="'+id+'" data-dir="1">+ '+fmt(e.step||0)+'</button></div><button class="small plain" data-act="editExercise" data-id="'+id+'">종목 설정</button></div></article>';
}
function showHistory(){
 root.innerHTML=draw('운동 기록','이전 기록과 최고 기록은 운동 후 확인')+
 '<div class="toolbar">'+[['sessions','결산 이력'],['prev','PREV'],['pr','PR']].map(([id,name])=>'<button class="small '+(historyTab===id?'active':'')+'" data-history="'+id+'">'+name+'</button>').join('')+'</div>'+
 (historyTab==='sessions'?([...state.sessions].sort((a,b)=>b.date.localeCompare(a.date)).map(s=>'<button class="panel wide" data-act="session" data-id="'+esc(s.id)+'" style="text-align:left"><div class="row between"><div><h3>'+esc(s.date)+' · '+fullDay[s.day]+'</h3><div class="muted">'+(s.cycle===0?'적응':s.cycle+'사이클')+' · '+s.sets.length+'세트</div></div>'+chip(s.result?.verdict?s.day+s.result.verdict:'기록',s.result?.verdict==='상'?'good':'')+'</div></button>').join('')||empty('아직 결산 기록이 없습니다.')):historyTab==='prev'?DAYS.map(day=>'<section class="panel"><h2>'+fullDay[day]+'</h2>'+Object.values(state.prev).filter(r=>r.day===day).map(r=>'<div class="listline"><div><b>'+esc(r.name)+'</b><div class="muted">'+esc(r.date||'')+' · 순 '+esc(r.order??'?')+'</div></div><div>'+esc(recordText(r))+'</div></div>').join('')+'</section>').join(''):
 Object.entries(state.pr).map(([id,weights])=>'<section class="panel"><h3>'+esc(state.exercises.find(e=>e.id===id)?.name||id)+'</h3>'+Object.values(weights).sort((a,b)=>b.sets[0].weight-a.sets[0].weight).map(r=>'<div class="listline"><span>'+esc(recordText(r))+'</span>'+chip('PR','good')+'</div>').join('')+'</section>').join('')||empty('아직 최고 기록이 없습니다.'))+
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
 let points=state.sessions.flatMap(s=>(s.records||summarize(state,s)).filter(r=>r.exerciseId===trendId).map(r=>({...r,first:r.sets[0]}))).sort((a,b)=>a.date.localeCompare(b.date));
 let latest=[...state.body].filter(b=>b.weight>0).sort((a,b)=>a.date.localeCompare(b.date)),m=latest.length?meanWeight(state,latest.at(-1).date):null;
 root.innerHTML=draw('장기 추세',state.settings.cycle+'사이클 진행 중')+'<section class="panel"><h2>대표 종목 첫 세트</h2><select id="trendSelect">'+exs.map(e=>'<option value="'+esc(e.id)+'" '+(trendId===e.id?'selected':'')+'>'+esc(e.name)+'</option>').join('')+'</select>'+
 (points.length?'<div class="grid2" style="margin-top:12px"><div class="stat"><small>최근 첫 세트</small><strong>'+points.at(-1).first.reps+'회</strong></div><div class="stat"><small>최근 중량</small><strong>'+fmt(points.at(-1).first.weight)+'kg</strong></div></div>'+graph(points.map(r=>({x:r.date.slice(5),y:r.first.reps})),'회')+points.slice(-12).reverse().map(r=>'<div class="listline"><span>'+esc(r.date)+' · '+(r.cycle===0?'적응':r.cycle+'사이클')+' '+r.day+'</span><b>'+fmt(r.first.weight)+'kg × '+r.first.reps+' · 순'+(r.order??'?')+'</b></div>').join(''):'<div class="empty">첫 세트 기록이 없습니다.</div>')+
 '<p class="muted">중량·운동 순서가 다르면 반복수만으로 진전 여부를 판단하지 않습니다.</p>'+trendIntervals(points)+'</section><section class="panel"><h2>체중 추세</h2><div class="grid2"><div class="stat"><small>최근 체중</small><strong>'+(latest.length?latest.at(-1).weight+'kg':'—')+'</strong></div><div class="stat"><small>7일 평균</small><strong>'+(m?m.value.toFixed(2)+'kg':'—')+'</strong><small>'+(m?m.n+'/7일 기록':'')+'</small></div></div>'+graph(latest.slice(-30).map(b=>({x:b.date.slice(5),y:b.weight})),'kg')+'</section><section class="panel"><h2>사이클 점검</h2><p>'+((state.settings.cycle-1)>=10?'10사이클 평가 시점입니다.':(state.settings.cycle-1)>=3?'3사이클 이상 완료. 기록과 회복 상태를 점검하세요.':'초기 사이클 관찰 중. 하루의 변동만으로 루틴을 변경하지 않습니다.')+'</p><button class="wide" data-act="copyExport">심층 분석용 기록 복사</button></section>';
}
function showBody(){
 let date=dateNow(),b=state.body.find(x=>x.date===date)||{};
 let items=[...state.body];for(let i=0;i>=-6;i--){let t=new Date(date+'T12:00:00');t.setDate(t.getDate()+i);let key=[t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-');if(!items.some(b=>b.date===key))items.push({date:key,placeholder:true})}items.sort((a,c)=>c.date.localeCompare(a.date));
 root.innerHTML=draw('체중·운동일지','매일 체중과 선택적인 인바디 기록')+
 '<section class="panel"><form id="bodyForm" class="formStack"><div><label>날짜</label><input name="date" type="date" value="'+date+'" required></div><div class="grid2">'+[['weight','체중 kg'],['fatPct','체지방률 %'],['muscle','골격근량 kg'],['fatMass','체지방량 kg']].map(([k,l])=>'<div><label>'+l+'</label><input name="'+k+'" type="number" inputmode="decimal" min="0" step="0.1" value="'+esc(b[k]??'')+'"></div>').join('')+'</div><div class="auto-activity"><label>운동 내역 · 기록 확정 시 자동 반영</label><b id="autoActivity">'+esc(activityLabel(state,date))+'</b></div><label class="row"><input name="running" type="checkbox" '+(bodyRunning(b)?'checked':'')+'>러닝</label><div><label>메모</label><input name="note" value="'+esc(b.note||'')+'"></div><button class="primary" type="submit">일지 저장</button></form></section>'+
 '<section class="panel"><h2>최근 일지</h2>'+items.map(b=>'<div class="listline"><div><b>'+esc(b.date)+' '+esc(activityLabel(state,b.date))+'</b><div class="muted">'+[b.fatPct!=null?b.fatPct+'%':'',b.muscle!=null?'근육 '+b.muscle:'',b.fatMass!=null?'지방 '+b.fatMass:'',b.note].filter(Boolean).map(esc).join(' · ')+'</div></div><b>'+(b.weight>0?fmt(b.weight)+'kg':'—')+'</b><button class="small" data-act="editBody" data-id="'+esc(b.date)+'">수정</button></div>').join('')+'</section>';
}
function showSettings(){
 let c=cloud.info();
 root.innerHTML=draw('설정','루틴 및 결산 기준 · 백업 · 클라우드')+
 '<section class="panel"><h2>결산 기준</h2><form id="ruleForm" class="formStack"><div class="grid2"><div><label>증량 연속 충족 횟수</label><input name="successes" type="number" min="1" max="5" value="'+state.settings.rules.successes+'"></div><div><label>하향 판단 하한 미달 횟수</label><input name="downGap" type="number" min="1" max="5" value="'+state.settings.rules.downGap+'"></div></div><label class="row"><input name="compareOrder" type="checkbox" '+(state.settings.rules.compareOrder?'checked':'')+'> 운동 순서와 선행 피로 고려</label><button type="submit">기준 저장</button></form></section>'+
 '<section class="panel"><div class="row between"><h2>종목 및 루틴</h2><button class="small" data-act="addExercise">+ 종목</button></div><div class="row wrap">'+DAYS.map(d=>'<button class="small" data-act="editRoutine" data-day="'+d+'">'+fullDay[d]+' 루틴</button>').join('')+'</div>'+state.exercises.map(e=>'<div class="listline"><div><b>'+esc(e.name)+'</b><div class="muted">'+Object.keys(e.groups).join(' · ')+' / 증감 단위 '+fmt(e.step||0)+'kg</div></div><button class="small" data-act="editExercise" data-id="'+esc(e.id)+'">수정</button></div>').join('')+'</section>'+
 '<section class="panel"><h2>데이터 백업</h2><div class="grid2"><button data-act="backup">JSON 다운로드</button><button data-act="import">JSON 불러오기</button></div><p class="muted">백업에는 개인 운동 데이터가 포함됩니다. 공개 GitHub 저장소에 올리지 마세요.</p></section>'+
 '<section class="panel"><h2>Supabase 동기화</h2><p class="muted">계정별 데이터는 Supabase의 RLS 정책으로 보호합니다. DB 비밀번호나 service_role 키는 입력하지 않습니다.</p><form id="cloudForm" class="formStack"><div><label>Project URL</label><input name="url" type="url" value="'+esc(c.config?.url||'')+'" placeholder="https://...supabase.co" required></div><div><label>Publishable key (또는 anon key)</label><input name="key" value="'+esc(c.config?.key||'')+'" autocomplete="off" required></div><button type="submit">연결 설정 저장</button></form>'+
 (c.session?'<p class="muted">로그인: '+esc(c.session.user?.email)+'</p><div class="grid2"><button data-act="linkCloud">'+(meta.linked?'클라우드 상태 확인':'클라우드 연결 시작')+'</button><button data-act="sync">지금 동기화</button><button data-act="logout">로그아웃</button><button data-act="cloudPull">클라우드에서 복원</button></div>':'<form id="loginForm" class="formStack" style="margin-top:14px"><div><label>앱 사용자 이메일</label><input name="email" type="email" required></div><div><label>앱 사용자 비밀번호(대시보드/DB 비밀번호 아님)</label><input name="password" type="password" required></div><button class="primary" type="submit">로그인</button></form>')+'<p class="muted">'+(meta.linked?'확정 기록 자동 동기화 · 임시 운동은 이 기기에만 저장':'연결 전에는 기기 내부에만 저장')+'</p></section><section class="panel"><h2>설치 및 버전</h2><p class="muted">Chrome 메뉴에서 앱 설치. 최초 온라인 실행 후 오프라인 사용 가능.</p><button class="wide" data-act="persistStorage">기기 저장 보존 요청</button><p class="muted">v1.2 · 규칙 기반 · AI API 미사용</p></section>';
}
function render(){status();if(page==='today')showToday();else if(page==='history')showHistory();else if(page==='trends')showTrends();else if(page==='body')showBody();else showSettings();document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('active',b.dataset.nav===page))}
function exerciseEditor(id,group){
 let e=state.exercises.find(x=>x.id===id),day=state.draft?.day||state.settings.day,gs=e?.groups||{};
 const days=[day,...DAYS.filter(d=>d!==day)];
 const hidden=e&&isExerciseHidden(state,day,e.id);
 dialog('<h2>'+(e?'종목 수정':'새 운동 종목')+'</h2><form id="exerciseForm" class="formStack" novalidate><input type="hidden" name="exerciseId" value="'+esc(e?.id||'')+'"><div><label>종목 이름 <span class="required">*</span></label><input name="name" value="'+esc(e?.name||'')+'" required></div><div class="grid2"><div><label>시작 중량(kg) <span class="required">*</span></label><input name="weight" type="number" inputmode="decimal" step="any" min="0" value="'+(e?.weight??0)+'" required></div><div><label>중량 증감 단위(kg) <span class="required">*</span></label><input name="step" type="number" inputmode="decimal" step="any" min="0.001" value="'+(e?.step??5)+'" required></div></div><div class="grid2"><div><label>반복 하한(선택)</label><input name="min" type="number" inputmode="numeric" min="1" value="'+(e?.min??'')+'"></div><div><label>반복 상단(선택)</label><input name="max" type="number" inputmode="numeric" min="1" value="'+(e?.max??'')+'"></div></div><div><label>증량 기준 반복수(선택)</label><input name="increaseAt" type="number" inputmode="numeric" min="1" value="'+(e?.increaseAt??'')+'"></div><div class="muted">최소 한 운동일에서 사용하는 부위를 선택하세요. 미사용은 해당 루틴에 표시하지 않는다는 뜻입니다.</div>'+days.map(d=>'<div><label>'+DAY_TITLES[d]+' 루틴 내 분류'+(d===day?' · 현재 운동일':'')+'</label><select name="group_'+d+'"><option value="">미사용</option>'+state.groups[d].map(g=>'<option '+((gs[d]??(!e&&d===day?group:null))===g[0]?'selected':'')+' value="'+esc(g[0])+'">'+esc(g[0])+'</option>').join('')+'</select></div>').join('')+'<div id="exerciseError" class="form-error" role="alert" hidden></div><div class="row"><button type="button" data-act="close" class="grow">취소</button><button id="exerciseSubmit" type="submit" class="primary grow">저장</button></div>'+(e&&e.groups[day]&&page==='today'?'<button type="button" class="wide '+(hidden?'':'danger')+'" data-act="'+(hidden?'restoreExercise':'hideExercise')+'" data-id="'+esc(e.id)+'">'+(hidden?'이 루틴에 복원':'이 루틴에서 제거')+'</button><div class="muted">기존 수행 이력과 PREV·PR은 그대로 보존됩니다.</div>':'')+'</form>')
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
 return '<section class="panel time-panel"><h2>기록 간격 분석</h2><div class="stat"><small>첫~마지막 기록 경과</small><strong class="time-number">'+formatGap(t.span)+'</strong><small>시각 '+t.timed+'/'+d.sets.length+'세트 기록</small></div><div class="grid2" style="margin-top:8px">'+metric('동일 종목 연속',t.same)+metric('종목 전환',t.transition)+'</div><p class="muted">기록 버튼 사이의 간격입니다. 다음 세트 수행·입력 시간을 포함하며 실제 휴식시간과 다릅니다.</p><details><summary>자동 기록된 세트 순서 및 간격 보기</summary><div class="time-list">'+t.rows.map(row=>'<div class="listline"><div><b>'+row.sequence+'. '+esc(exName(row.exerciseId))+'</b><div class="muted">'+localClock(row.recordedAt)+' · '+fmt(row.weight)+'kg × '+row.reps+'회</div></div><div class="time-value"><b>'+formatGap(row.gap)+'</b><div class="muted">'+({same:'동일 종목',transition:'종목 전환',first:'첫 기록'}[row.type])+'</div></div></div>').join('')+'</div></details></section>';
}
function getPreviewOverrides(form,p){let fd=new FormData(form);return {verdict:fd.get('verdict'),note:fd.get('note'),weights:Object.fromEntries(p.results.map(r=>[r.key,fd.get('next_'+r.key)===''?r.next:Number(fd.get('next_'+r.key))]))}}
function finishDialog(){
 let d=state.draft;if(!d?.sets.length)return;let p=previewSettlement(state,d);previewRef.value=p;previewRef.signature=signature();
 dialog('<h2>결산 미리보기 · '+DAY_TITLES[d.day]+'</h2><p class="muted">아직 확정하지 않았습니다. 연습은 기록 폐기, 실제 운동은 기록 확정을 누르세요.</p><div class="row between"><b>'+p.actual+' / '+p.planned+'세트</b>'+chip(p.actual===p.planned?'완료':'세트수 확인',p.actual===p.planned?'good':'warn')+'</div><div class="row wrap" style="margin:10px 0">'+p.counts.map(c=>chip(c.name+' '+c.actual+'/'+c.planned,c.actual===c.planned?'good':'warn')).join('')+'</div><form id="settleForm" class="formStack">'+p.results.map(r=>'<div class="panel" style="margin:0"><div class="row wrap"><h3 class="grow">'+esc(r.rec.name)+'</h3>'+chip(r.p.status,r.p.status==='상승'?'good':r.p.status==='하락'?'bad':'warn')+(r.pr?chip('PR 예정','good'):'')+'</div><p class="muted">PREV '+esc(recordText(r.prev))+' / 오늘 '+esc(recordText(r.rec))+'</p><p class="muted">기존 PR '+esc(recordText(r.previousPR))+'</p><p>'+esc(r.p.note)+'</p>'+(r.intervalNotes.length?'<div class="interval-note">'+r.intervalNotes.map(n=>'<p>'+esc(n)+'</p>').join('')+'<div class="muted">간격 영향 가능성 · 다른 변수도 고려</div></div>':'')+'<label>다음 시작 중량 · '+esc(r.advice)+'</label><input name="next_'+esc(r.key)+'" type="number" min="0" step="any" value="'+r.next+'" required></div>').join('')+timingPanel(d)+'<div><label>종합 판정(수정 가능)</label><select name="verdict">'+[['상','상승'],['유','유지'],['하','하락']].map(([v,l])=>'<option value="'+v+'" '+(p.verdict===v?'selected':'')+'>'+l+'</option>').join('')+'</select></div><div><label>특이사항</label><input name="note" value="'+esc(p.notes.join('·'))+'"></div><button class="wide" type="button" data-act="copyPreview">AI 분석용 결산 복사</button>'+(p.actual!==p.planned||p.counts.some(c=>c.actual!==c.planned)?'<label class="row"><input type="checkbox" name="confirmIncomplete" required> 미달/초과 세트가 있는 상태로 확정</label>':'')+'<div class="settle-actions"><div class="grid2"><button type="button" data-act="close">수정하기</button><button class="danger" type="button" data-act="discard">기록 폐기</button></div><button class="primary wide" type="submit">기록 확정 · PREV/PR 갱신</button></div></form>');
}
function showSession(s){
 const recs=s.records||summarize(state,s);dialog('<h2>'+esc(s.date)+' · '+fullDay[s.day]+'</h2><p class="muted">'+s.sets.length+'세트 · '+esc(s.result?.verdict||'')+' '+esc(s.result?.note||'')+'</p>'+recs.map(r=>'<div class="listline"><div><b>순'+r.order+' '+esc(r.name)+'</b><div class="muted">선행 '+(r.preceding??'?')+'세트</div></div><span>'+esc(recordText(r))+'</span></div>').join('')+(s.result?.details||[]).map(r=>'<div class="listline"><b>'+esc(r.name)+'</b><div>'+esc(r.status)+' · '+esc(r.note)+'<div class="muted">다음 '+fmt(r.next)+'kg · '+esc(r.advice)+(r.pr?' · PR 갱신':'')+'</div>'+((r.intervalNotes||[]).map(n=>'<div class="muted">'+esc(n)+'</div>').join(''))+'</div></div>').join('') +timingPanel(s)+'<button class="wide" data-act="copySession" data-id="'+esc(s.id)+'">AI 분석용 결산 복사</button><button class="wide plain" data-act="close">닫기</button>')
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
 if(remote){state=mergeRemoteState(remote.state,state.draft);meta={linked:true,dirty:false,revision:remote.revision,account:cloud.info().session.user.id};await persist(false)}
 else {if(existing&&!confirm('이 계정의 클라우드에 현재 기기 운동 기록을 저장할까요?'))return;meta={linked:true,dirty:true,revision:null,account:cloud.info().session.user.id};await persist(false);if(!await syncCloud()){render();return}}
 render();toast('클라우드 연결 완료');
}
document.addEventListener('click',async e=>{
 let btn=e.target.closest('button');if(!btn)return;if(Date.now()<suppressClickUntil){e.preventDefault();return;}let a=btn.dataset.act;if(btn.dataset.nav){nav(btn.dataset.nav);return}if(btn.dataset.history){historyTab=btn.dataset.history;render();return}if(!a)return;e.preventDefault();
 try{
 let id=btn.dataset.id,d=state.draft;
 if(committing||configSaving)return;
 if(a==='close'){close();return}
 if(a==='addSet'){
  let w=el('#w-'+CSS.escape(id)),r=el('#r-'+CSS.escape(id)),weight=Number(w.value),reps=Number(r.value);
  if(w.value===''||r.value===''||!Number.isFinite(weight)||weight<0||!Number.isInteger(reps)||reps<0||reps>999){toast('중량과 반복수를 올바르게 입력하세요.');return}
  if(!d)state.draft=d=makeDraft(state);addRecordedSet(d,id,weight,reps);btn.disabled=true;try{await persist(false)}catch(err){btn.disabled=false;throw err}render();el('#r-'+CSS.escape(id))?.focus();toast('세트 임시 저장 완료');return
 }
 if(a==='weightStep'){let w=el('#w-'+CSS.escape(id)),ex=state.exercises.find(x=>x.id===id);w.value=Math.max(0,Number((Number(w.value)+Number(btn.dataset.dir)*ex.step).toFixed(3)));if(d){d.weights[id]=Number(w.value);await persist(false)}return}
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
 if(a==='note'){dialog('<h2>운동 메모</h2><p class="muted">수면, 통증, 자세 변화, 휴식 시간 등을 필요할 때 기록하세요.</p><form id="noteForm"><textarea name="note" rows="4">'+esc(d.note)+'</textarea><button class="primary wide">저장</button></form>');return}
 if(a==='discard'){if(!d)return;if(confirm('이 임시 운동을 폐기할까요? 확정 기록과 PREV/PR은 변경되지 않습니다.')){discardDraft(state);await persist(false);close();render();toast('임시 운동 폐기 완료')}return}
 if(a==='settle'){finishDialog();return}
 if(a==='copyPreview'){if(!previewRef.value||previewRef.signature!==signature()){toast('데이터가 변경되었습니다. 결산을 다시 열어 주세요.');return}let f=el('#settleForm');copy(sessionText(state,d,previewRef.value,getPreviewOverrides(f,previewRef.value)));return}
 if(a==='session'){showSession(state.sessions.find(s=>s.id===id));return}
 if(a==='copySession'){let s=state.sessions.find(x=>x.id===id);copy(sessionText(state,s));return}
 if(a==='copyExport'){copy(exportText(state,period));return}
 if(a==='txtExport'){download('운동_분석_'+dateNow()+'.txt',exportText(state,period),'text/plain;charset=utf-8');return}
 if(a==='backup'){download('iron-log-backup-'+dateNow()+'.json',JSON.stringify(state,null,2),'application/json');return}
 if(a==='import'){let f=document.createElement('input');f.type='file';f.accept='.json,application/json';f.onchange=async()=>{try{let s=validateState(JSON.parse(await f.files[0].text()));if((state.sessions.length||state.exercises.length)&&!confirm('현재 기기의 기록을 파일 데이터로 교체할까요? 먼저 백업을 권장합니다.'))return;state=s;await persist();nav('today');toast('기록 불러오기 완료')}catch(err){toast(err.message)}};f.click();return}
 if(a==='editBody'){let b=state.body.find(x=>x.date===id)||{date:id},form=el('#bodyForm');for(let k of ['date','weight','fatPct','muscle','fatMass','note'])form.elements[k].value=b[k]??'';form.elements.running.checked=bodyRunning(b);el('#autoActivity').textContent=activityLabel(state,id);form.scrollIntoView({behavior:'smooth'});return}
 if(a==='editRoutine'){let day=btn.dataset.day;dialog('<h2>'+fullDay[day]+' 루틴</h2><form id="routineForm" class="formStack"><input type="hidden" name="day" value="'+day+'">'+state.groups[day].map((g,i)=>'<div><label>'+esc(g[0])+' · 세트 / 최소 반복 / 최대 반복</label><div class="grid3">'+g.slice(1).map((v,j)=>'<input name="g'+i+'_'+j+'" type="number" min="1" max="99" value="'+v+'" required>').join('')+'</div></div>').join('')+'<button class="primary">루틴 저장</button><button type="button" data-act="close">취소</button></form>');return}
 if(a==='linkCloud'){await connectCloud();return}
 if(a==='sync'){await syncCloud(true);return}
 if(a==='logout'){await cloud.signOut();meta={linked:false,dirty:false,revision:null,account:null};await persist(false);render();toast('로그아웃');return}
 if(a==='cloudPull'||a==='acceptRemote'||a==='replaceRemote'){
  let remote=await cloud.pull();
  if(a==='replaceRemote'){if(!confirm('클라우드 기록을 현재 로컬 기록으로 교체할까요?'))return;meta={linked:true,dirty:true,revision:remote?.revision??null,account:cloud.info().session.user.id};await persist(false);close();await syncCloud(true)}
  else{if(!remote){toast('클라우드 기록이 없습니다.');return}if(!confirm('현재 로컬 기록을 클라우드 기록으로 교체할까요?'))return;state=mergeRemoteState(remote.state,state.draft);meta={linked:true,dirty:false,revision:remote.revision,account:cloud.info().session.user.id};await persist(false);close();render();toast('클라우드 복원 완료')}return
 }
 if(a==='persistStorage'){let ok=await navigator.storage?.persist?.();toast(ok?'영구 저장 권한 요청 성공. 백업은 계속 권장합니다.':'브라우저가 요청을 승인하지 않았습니다. 백업을 권장합니다.');return}
 }catch(err){toast(err.message)}
});
document.addEventListener('submit',async e=>{
 e.preventDefault();if(committing||configSaving)return;let f=e.target,formId=f.getAttribute('id'),fd=new FormData(f),v=k=>fd.get(k),n=k=>Number(v(k)),d=state.draft;
 try{
 if(!['exerciseForm','setForm','dayForm','orderForm','noteForm','settleForm','bodyForm','ruleForm','routineForm','cloudForm','loginForm'].includes(formId))throw Error('저장할 화면을 확인하지 못했습니다. 창을 닫고 다시 열어 주세요.');
 if(formId==='exerciseForm'){
  const btn=f.querySelector('[type=submit]'),errBox=el('#exerciseError',dlg);
  if(errBox)errBox.hidden=true;notice('저장 중…','progress');if(btn){btn.disabled=true;btn.textContent='저장 중…'}
  try{
   // FormData with explicit checks handles locale/number errors rather than silent native form rejection.
   const input={id:v('exerciseId'),name:v('name'),weight:v('weight'),step:v('step'),min:v('min'),max:v('max'),increaseAt:v('increaseAt'),groups:Object.fromEntries(DAYS.map(day=>[day,v('group_'+day)]))};
   for(const k of ['weight','step','min','max','increaseAt'])if(f.elements?.[k]?.validity?.badInput)throw Error('숫자 형식을 확인해 주세요: '+({weight:'시작 중량',step:'증감 단위',min:'반복 하한',max:'반복 상단',increaseAt:'증량 기준'}[k]));
   await saveConfig(next=>updateExercise(next,input));
  }catch(err){exerciseError(err.message);if(btn){btn.disabled=false;btn.textContent='저장'}return}
  close();render();toast('종목 저장 완료');return;
 }
 if(formId==='setForm'){let s=d.sets.find(x=>x.id===v('setId'));s.weight=n('weight');s.reps=n('reps');await persist(false);close();render();toast('세트 수정 완료')}
 if(formId==='dayForm'){state.draft=makeDraft(state,v('day'),v('date'));state.draft.cycle=n('cycle');await persist(false);close();render();toast('운동 선택 완료')}
 if(formId==='orderForm'){let vals=[...fd.values()].map(Number);if(new Set(vals).size!==vals.length)throw Error('순서 숫자가 중복됩니다.');d.orderOverrides=Object.fromEntries([...fd.entries()].map(([k,val])=>[k,Number(val)]));await persist(false);close();render();toast('실제 순서 수정 완료')}
 if(formId==='noteForm'){d.note=v('note');await persist(false);close();render();toast('메모 저장 완료')}
 if(formId==='settleForm'){
  if(committing)return;if(!d||!previewRef.value||previewRef.signature!==signature())throw Error('데이터가 변경되었습니다. 수정하기를 누른 뒤 다시 결산하세요.');
  committing=true;const submit=f.querySelector('[type=submit]');submit.disabled=true;
  const old=state,oldDirty=meta.dirty;let s;
  try{const next=structuredClone(state);s=commitSettlement(next,next.draft,previewRef.value,getPreviewOverrides(f,previewRef.value));state=next;await persist()}
  catch(err){state=old;meta.dirty=oldDirty;clearTimeout(syncTimer);submit.disabled=false;throw err}finally{committing=false}
  close();historyTab='sessions';nav('history');showSession(s);toast('기록 확정 · PREV·PR 갱신')
 }
 if(formId==='bodyForm'){let date=v('date'),b=state.body.find(x=>x.date===date)||{date};if(!state.body.includes(b))state.body.push(b);for(let k of ['weight','fatPct','muscle','fatMass']){if(v(k)==='')delete b[k];else b[k]=n(k)}b.running=fd.has('running');b.runningEdited=true;b.note=v('note');await persist();render();toast('일지 저장 완료')}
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
 if(!dlg.open||!dlg.contains?.(e.target))return;
 const item=e.target,name=item.labels?.[0]?.textContent||item.previousElementSibling?.textContent||item.name||'입력값';
 notice(name+' : '+(item.validationMessage||'입력값을 확인하세요.'),'error');
},true);
document.addEventListener('cancel',e=>{if(e.target===dlg){e.preventDefault();close()}},true);
document.addEventListener('change',async e=>{let t=e.target;if(t.id==='period')period=t.value;if(t.id==='trendSelect'){trendId=t.value;render()}if(t.dataset.weight&&state.draft&&t.value!==''&&Number(t.value)>=0){state.draft.weights[t.dataset.weight]=Number(t.value);await persist(false)}if(t.name==='date'&&t.form?.id==='bodyForm'){let b=state.body.find(x=>x.date===t.value)||{};for(let k of ['weight','fatPct','muscle','fatMass','note'])t.form.elements[k].value=b[k]??'';t.form.elements.running.checked=bodyRunning(b);el('#autoActivity').textContent=activityLabel(state,t.value)}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.id?.startsWith('r-')){e.preventDefault();let id=e.target.id.slice(2);el('button[data-act="addSet"][data-id="'+CSS.escape(id)+'"]')?.click()}});
render();if(meta.linked)syncCloud(false);
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(r=>r.update()).catch(console.warn);
