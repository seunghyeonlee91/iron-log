let dbPromise;
function db(){
 return dbPromise??=new Promise((resolve,reject)=>{
  const req=indexedDB.open('workout-coach-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('kv');
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
export async function get(key){
 const database=await db();return new Promise((resolve,reject)=>{let req=database.transaction('kv','readonly').objectStore('kv').get(key);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)})
}
export async function put(key,val){
 const database=await db();return new Promise((resolve,reject)=>{const tx=database.transaction('kv','readwrite');tx.objectStore('kv').put(val,key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})
}
export async function putMany(values){
 const database=await db();return new Promise((resolve,reject)=>{const tx=database.transaction('kv','readwrite'),store=tx.objectStore('kv');for(const [key,val] of Object.entries(values))store.put(val,key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})
}

// Atomic optimistic concurrency across tabs. A stale tab can never overwrite a newer draft.
export async function putManyChecked(values,expected){
 const database=await db();
 return new Promise((resolve,reject)=>{
  const tx=database.transaction('kv','readwrite'),store=tx.objectStore('kv'),read=store.get('localRev');
  let conflict=false;
  read.onsuccess=()=>{
   const value=read.result??0;
   if(value!==expected){conflict=true;tx.abort();return}
   for(const [key,val] of Object.entries(values))store.put(val,key);
   store.put(expected+1,'localRev');
  };
  tx.oncomplete=()=>resolve(expected+1);
  tx.onerror=()=>reject(tx.error||Error('기기 저장 실패'));
  tx.onabort=()=>reject(conflict?Object.assign(Error('다른 앱 창에서 먼저 변경했습니다. 최신 기록을 다시 불러오세요.'),{code:'STALE_LOCAL'}):tx.error||Error('기기 저장 취소'));
 });
}
export async function getMany(keys){
 const database=await db();
 return new Promise((resolve,reject)=>{
  const tx=database.transaction('kv','readonly'),store=tx.objectStore('kv'),result={};
  let left=keys.length;
  for(const key of keys){const request=store.get(key);request.onsuccess=()=>{result[key]=request.result;if(--left===0)resolve(result)};request.onerror=()=>reject(request.error)}
  tx.onerror=()=>reject(tx.error);
 });
}
