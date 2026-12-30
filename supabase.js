// No secret/service-role keys. RLS protects each user's row.
import {get,put} from './storage.js?v=1.3.0';
let config=null, session=null;
export async function loadCloud(){config=await get('cloudConfig')||null;session=await get('cloudSession')||null;return {config,session}}
export function info(){return {config,session}}
export async function configure(url,key){
 url=url.trim().replace(/\/$/,'');key=key.trim();
 if(!/^https:\/\/[a-zA-Z0-9-]+\.supabase\.co$/.test(url))throw Error('Supabase 프로젝트 HTTPS URL을 확인하세요.');
 if(!key||key.startsWith('sb_secret_'))throw Error('공개용 publishable 또는 anon key만 입력하세요.');
 if(key.split('.').length===3){try{const token=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));if(token.role==='service_role')throw Error('관리자 키는 사용할 수 없습니다.')}catch(e){if(e.message.includes('관리자'))throw e}}
 if(config?.url!==url||config?.key!==key){session=null;await put('cloudSession',null);await put('cloudRev',null)}
 config={url,key};await put('cloudConfig',config);
}
async function auth(path,body){if(!config)throw Error('클라우드 설정이 필요합니다.');let r=await fetch(config.url+'/auth/v1/'+path,{method:'POST',headers:{apikey:config.key,'Content-Type':'application/json'},body:JSON.stringify(body)});let j=await r.json();if(!r.ok)throw Error(j.msg||j.message||'로그인 실패');session={access_token:j.access_token,refresh_token:j.refresh_token,expires_at:Math.floor(Date.now()/1000)+(j.expires_in||3600),user:j.user};await put('cloudSession',session);return session}
export async function signIn(email,password){const previous=session?.user?.id;let s=await auth('token?grant_type=password',{email,password});if(previous!==s.user.id)await put('cloudRev',null);return s}
export async function signOut(){session=null;await put('cloudSession',null);await put('cloudRev',null)}
async function token(){if(!session)throw Error('로그인 필요');if(session.expires_at<Date.now()/1000+60)await auth('token?grant_type=refresh_token',{refresh_token:session.refresh_token});return session.access_token}
async function req(query,opts={}){
 let r=await fetch(config.url+'/rest/v1/workout_state'+query,{...opts,headers:{apikey:config.key,Authorization:'Bearer '+await token(),'Content-Type':'application/json',Prefer:'return=representation',...(opts.headers||{})}});
 let j=await r.json().catch(()=>null);if(!r.ok)throw Error(j?.message||'동기화 요청 실패: '+r.status);return j;
}
export async function pull(){let rows=await req('?select=state,revision,updated_at&user_id=eq.'+encodeURIComponent(session.user.id));return rows[0]||null}
export async function push(state,expectedRev){
 let body={state,revision:(expectedRev??0)+1,updated_at:new Date().toISOString()};
 let rows;
 if(expectedRev==null){rows=await req('',{method:'POST',body:JSON.stringify({...body,user_id:session.user.id})})}
 else rows=await req('?user_id=eq.'+encodeURIComponent(session.user.id)+'&revision=eq.'+expectedRev,{method:'PATCH',body:JSON.stringify(body)});
 if(!rows?.length)throw Error('다른 기기에서 먼저 수정했습니다. 덮어쓰지 않았습니다. 클라우드 상태를 확인하세요.');
 return rows[0];
}
