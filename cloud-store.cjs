'use strict';

// Use Application Default Credentials from the runtime. Only small JSON documents
// enter this process. Clients request the selected media directly from Cloud Storage.
const minute=60_000;
const unavailable=()=>Object.assign(new Error('The private song library is temporarily unavailable.'),{code:'LIBRARY_UNAVAILABLE'});
function createCloudStore(bucketName,{bucket:provided,now=Date.now}={}){
 if(!bucketName)throw unavailable();
 const bucket=provided || new (require('@google-cloud/storage').Storage)().bucket(bucketName);
 const tickets=new Map();
 let closed=false;
 function cached(load){
  let pending,until=0,result;
  return async()=>{
   if(closed)throw unavailable();
   if(now()<until)return result;
   if(!pending){
    pending=load().then(value=>{
     if(closed)throw unavailable();
     result=value;
     until=now()+30_000;
     return value;
    }).catch(()=>{throw unavailable()}).finally(()=>{pending=null});
   }
   return pending;
  };
 }
 async function read(name){
  const [bytes]=await bucket.file(name).download();
  return JSON.parse(bytes.toString('utf8'));
 }
 async function sign(blob){
  const prior=tickets.get(blob);
  if(prior && prior.expires-now()>5*minute)return prior.url;
  const expires=now()+90*minute;
  const [url]=await bucket.file(blob+'.m4a').getSignedUrl({version:'v4',action:'read',expires});
  if(closed || !url?.startsWith('https://'))throw unavailable();
  tickets.set(blob,{url,expires});
  return url;
 }
 const catalog=cached(async()=>{
  const tracks=await read('manifest.json');
  if(!Array.isArray(tracks)||!tracks.length)throw unavailable();
  const ids=new Set(),blobs=new Set();
  for(const {id,title,duration,blob,lines} of tracks){
   if(!id||ids.has(id)||!title||blobs.has(blob)||typeof blob!=='string'||!/^[a-f0-9]{32}$/.test(blob)||
      !Number.isFinite(duration)||duration<30||duration>60||!Array.isArray(lines)||!lines.length||
      lines.some(l=>!Number.isFinite(l.time)||l.time<0||l.time>=duration||!l.content))throw unavailable();
   ids.add(id);blobs.add(blob);
  }
  for(const blob of tickets.keys())if(!blobs.has(blob))tickets.delete(blob);
  // Limit concurrent IAM calls on a cold start. Keep successful signatures if
  // a sibling failed, and finish the in-flight requests before accepting a retry.
  const output=[];
  let cursor=0,failed=false;
  async function worker(){
   while(!closed&&!failed&&cursor<tracks.length){
    const i=cursor++;
    const {id,title,artist,duration,lines,source,method,confidence,flags,blob}=tracks[i];
    try{
     output[i]={id,title,artist,duration,lines,source,method,confidence,flags,url:await sign(blob)};
    }catch{failed=true}
   }
  }
  await Promise.all(Array.from({length:Math.min(10,tracks.length)},worker));
  if(failed||closed)throw unavailable();
  return output;
 });
 const inventory=cached(async()=>{
  const {entries}=await read('inventory.json');
  if(!Array.isArray(entries)||!entries.length)throw unavailable();
  return {entries:entries.map(({id,title,artist,status,source,method,confidence,flags,start,end,coverage,selection})=>
    ({id,title,artist,status,source,method,confidence,flags,start,end,coverage,selection}))};
 });
 return {catalog,inventory,close(){closed=true;tickets.clear()}};
}
module.exports={createCloudStore};
