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
