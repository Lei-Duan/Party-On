const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createStore}=require('../storage.cjs');
const {segment,sources}=require('../prepare.cjs');
test('Segment timestamps start at the chosen audio offset and stop before the end',()=>{
 assert.deepEqual(segment('[00:01]A\n[00:21.22]B\n[00:50]C',{start:20,end:50,confirmed:true}),[{time:1.22,content:'B'}]);
 assert.throws(()=>segment('test',{start:1,end:62,confirmed:true}));
 assert.throws(()=>segment('[00:12]A',{start:1,end:50,confirmed:false}));
 assert.throws(()=>segment('[00:12]A',{start:40,end:80,confirmed:true}));
 assert.throws(()=>sources(new Map([['a',['one','two']]]),{audioKey:'a'}));
});
test('Local object service accepts scoped tickets only and returns requested ranges',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'party-test-'));const store=createStore(dir);
 t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true})});await store.start('127.0.0.1');
 assert.deepEqual(store.catalog('127.0.0.1'),[]);
 // Inert bytes for transport checks. Never decode these as audio.
 const blob='a'.repeat(32);
 fs.writeFileSync(path.join(dir,blob+'.m4a'),'0123456789');
 fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify([{id:'GN001',blob,title:'Test',duration:45,lines:[{time:1,content:'A'}]}]));
 const [entry]=store.catalog('127.0.0.1');let url=entry.url;
 assert(!url.includes('GN001')&&!url.includes(blob));
 const r=await fetch(url,{headers:{range:'bytes=2-5'}});assert.equal(r.status,206);assert.equal(await r.text(),'2345');assert.equal(r.headers.get('content-range'),'bytes 2-5/10');
 assert.equal((await fetch(url,{headers:{range:'bytes=12-'}})).status,416);
 assert.equal((await fetch(url+'0')).status,404);
 assert.equal((await fetch(url,{headers:{range:'bytes=-2'}})).status,206);
});

test('The same local GBK or UTF-8 timing file is readable during review and export',()=>{
 const {decode}=require('../prepare.cjs');
 assert.equal(decode(Buffer.from('b2e2cad4','hex')),'测试');
 assert.equal(decode(Buffer.from('测试')),'测试');
});
test('WAVN is a candidate, never proof of the container. Do not select partial files.',t=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'party-index-'));
 t.after(()=>fs.rmSync(directory,{recursive:true,force:true}));
 const {indexFiles,encoding}=require('../prepare.cjs');
 for (const name of ['A.WAVN','B.WAV','C.WAVE','D.wav.crdownload','E.wav.part','F.lrc'])fs.writeFileSync(path.join(directory,name),'placeholder');
 assert.equal(indexFiles(directory).size,4);
 assert.deepEqual(encoding({format:{format_name:'wav',duration:'211'},streams:[{codec_name:'pcm_s24le',sample_rate:'96000'}]},45),['-c:a','aac','-profile:a','aac_low','-ar','44100','-ac','2','-b:a','128k']);
 assert.throws(()=>encoding({format:{format_name:'unknown',duration:'230'},streams:[]},45));
 assert.throws(()=>encoding({format:{format_name:'wav',duration:'15'},streams:[{codec_name:'pcm_s16le'}]},45));
});
