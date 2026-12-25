const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {run,transcript,verifyDisk}=require('../automation/batch.cjs');
const cues=Array.from({length:10},(_,i)=>({time:i*4,content:'识别测试'+i,confidence:.86}));
test('No invented text for empty or uncertain transcription. Preserve observed start times.',()=>{
 assert.throws(()=>transcript([],45));
 assert.throws(()=>transcript(cues.map(s=>({...s,confidence:.01})),45));
 const lines=transcript(cues,45);assert.equal(lines.length,10);assert.equal(lines[1].time,4);
 assert.throws(()=>verifyDisk(20*1024*1024));
});
function setup(t){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'gn-test-'));
 t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
 const src=path.join(tmp,'source'),dest=path.join(tmp,'store');
 fs.mkdirSync(src);fs.mkdirSync(dest);
 const write=(f,data='inert')=>{let a=path.join(src,f);fs.mkdirSync(path.dirname(a),{recursive:true});fs.writeFileSync(a,data)};
 const timed=cues.map((l,i)=>'[00:'+String(i*4).padStart(2,'0')+']'+l.content).join('\n');
 const hooks={dest,probe:()=>({tags:{},duration:180}),analyze:()=>null,choose:()=>({start:0,end:43,confidence:.9,method:'repeated-lyrics'}),
  encode:(_,out)=>fs.writeFileSync(out,'inert test bytes'),speech:()=>cues,disk:()=>1e9,log:()=>{}};
 return {src,write,timed,hooks,dest,read:()=>JSON.parse(fs.readFileSync(path.join(dest,'manifest.json')))}
}
test('One selected folder > all matched titles > partial checkpoint > resume and skip. No real audio.',t=>{
 const {src,write,timed,hooks,read}=setup(t);
 const {songs}=require('../catalog.json');
 for(const s of songs){
  write('WAV/'+s.title+'.WAVN');write('歌词/'+s.title+'.lrc',timed);
 }
 write('黄昏.wav.download');write('demo/十年(Live).wav');
 let n=0;
 const part=run(src,{...hooks,disk:()=>++n>4?0:1e9});assert(part.stopped);assert(read().length>0);
 const result=run(src,hooks);
 assert.equal(read().length,songs.length);
 assert.equal(result.entries.filter(e=>e.source==='sidecar').length,songs.length);
 assert.equal(result.entries.length,songs.length);
 assert.equal(new Set(read().map(e=>e.id)).size,songs.length);
 const again=run(src,{...hooks,encode:()=>{throw Error('unnecessary encode')}});
 assert.equal(again.entries.filter(e=>e.status==='cached').length,songs.length);
});
test('Tags, duplicate recordings, confirmed manual records, native fallback and failure isolation',t=>{
 const {src,write,timed,hooks,dest,read}=setup(t);
 for(const name of ['黄昏','十年','青花瓷','稻香','童话','old/童话'])write(name+'.wav');
 const prev={id:'GN001',blob:'a'.repeat(32),duration:38,lines:cues};
 fs.writeFileSync(path.join(dest,'manifest.json'),JSON.stringify([prev]));
 fs.writeFileSync(path.join(dest,prev.blob+'.m4a'),'manual');
 let calls=0;
 const report=run(src,{...hooks,probe:file=>({duration:180,tags:file.includes('十年')?{lyrics:timed}:{}}),
  speech:()=>{calls++;if(calls===2)throw Error('no speech');return cues}});
 assert.equal(calls,2);
 assert.deepEqual(read().find(x=>x.id==='GN001'),prev);
 assert.equal(report.entries.find(x=>x.title==='十年').source,'embedded');
 assert.equal(report.entries.find(x=>x.title==='童话').status,'ambiguous');
 assert.equal(read().length,3);assert(!fs.readdirSync(dest).some(f=>f.startsWith('.pending-')));
 assert.equal(report.entries.filter(e=>e.source==='speech').length,1);
});

test('A fractional first cue cannot make a 30-second import too short',t=>{
 const {src,write,hooks,read}=setup(t);
 write('黄昏.wav');
 run(src,{...hooks,choose:()=>({start:8.3,end:38.3,method:'repeated-audio'})});
 assert.equal(read()[0].duration,30);
});
