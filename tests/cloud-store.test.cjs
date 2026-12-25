'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createCloudStore}=require('../cloud-store.cjs');
const minute=60000;
function item(i){
 return {id:'GN'+String(i).padStart(3,'0'),title:'Item '+i,artist:'Sample',duration:45,
  blob:i.toString(16).padStart(32,'0'),lines:[{time:0,content:'Subtitle'}],signature:'private local fingerprint'};
}
function fixture(count=1){
 const data={
  'manifest.json':Array.from({length:count},(_,i)=>item(i+1)),
  'inventory.json':{entries:[{id:'GN001',status:'ready',reason:'/unsafe/file/path'}],stopped:false}
 };
 const state={time:1700000000000,reads:[],signed:[],data,fail:false,current:0,peak:0};
 const bucket={file(name){return {
  async download(){
   state.reads.push(name);
   if(!data[name])throw Error('do not leak key');
   return [Buffer.from(JSON.stringify(data[name]))];
  },
  async getSignedUrl(options){
   state.signed.push({name,...options});
   state.peak=Math.max(++state.current,state.peak);
   await new Promise(resolve=>setImmediate(resolve));
   state.current--;
   if(state.fail)throw Error('secret document reference');
   return ['https://storage.googleapis.com/demo/'+name+'?temporary='+options.expires];
  }
 }}};
 state.store=createCloudStore('demo',{bucket,now:()=>state.time});
 return state;
}
test('private catalog reads JSON only and signs opaque audio names, deduplicates concurrent requests',async()=>{
 const s=fixture(76);
 const [a,b]=await Promise.all([s.store.catalog(),s.store.catalog()]);
 assert.deepEqual(a,b);
 assert.equal(a.length,76);
 assert.equal(s.signed.length,76);
 assert.ok(s.peak>1 && s.peak<=12);
 assert.deepEqual(s.signed[0],{name:item(1).blob+'.m4a',version:'v4',action:'read',expires:s.time+90*minute});
 assert.deepEqual(s.reads,['manifest.json']);
 assert.equal(a[0].id,'GN001');
 assert.equal(a[0].blob,undefined);
 assert.equal(a[0].signature,undefined);
 assert.deepEqual(a[0].lines,item(1).lines);
 assert.ok(a[0].url.startsWith('https://'));
 const info=await s.store.inventory();
 assert.equal(info.entries[0].status,'ready');
 assert.equal(info.entries[0].reason,undefined);
 assert.deepEqual(s.reads,['manifest.json','inventory.json']);
});
test('refresh near expiry and reuse tickets for unchanged tracks across manifest updates',async()=>{
 const s=fixture();
 const [old]=await s.store.catalog();
 s.time+=2*minute;
 s.data['manifest.json'].push(item(2));
 const list=await s.store.catalog();
 assert.equal(list.length,2);
 assert.equal(s.signed.length,2);
 assert.equal(list[0].url,old.url);
 s.time+=83*minute;
 const next=await s.store.catalog();
 assert.equal(s.signed.length,3);
 assert.notEqual(next[0].url,old.url);
 assert.equal(next[1].url,list[1].url);
});
test('reject malformed records before signing, and do not poison retries',async()=>{
 const s=fixture();
 for(const data of [[],[item(1),item(1)],[{...item(1),blob:'../private'}],[{...item(1),lines:[]}],null]){
  s.data['manifest.json']=data;
  await assert.rejects(s.store.catalog(),err=>err.code==='LIBRARY_UNAVAILABLE'&&!/secret|leak/.test(err.message));
 }
 assert.equal(s.signed.length,0);
 s.data['manifest.json']=[item(1)];
 s.fail=true;
 await assert.rejects(s.store.catalog(),err=>err.code==='LIBRARY_UNAVAILABLE'&&!/secret|leak/.test(err.message));
 s.fail=false;
 assert.equal((await s.store.catalog()).length,1);
 s.store.close();
 await assert.rejects(s.store.catalog(),{code:'LIBRARY_UNAVAILABLE'});
});
