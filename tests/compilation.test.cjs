'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {initialize, readPlan} = require('../automation/compilation.cjs');
const checksum = 'd'.repeat(64);
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'party-collection-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const input = path.join(root,'imports'), media = path.join(root,'media');
  fs.mkdirSync(input);
  const plan = {version:1, audioHash:checksum, tracks:['Alpha','Beta'].map((title,i)=>({
    title,artist:'Test',duration:30,lines:[.15,3.11,29.9].map(time=>({time,content:'cue '+i+' '+time}))
  }))};
  const calls = [];
  const tools = {
    inspect:()=>({duration:60,tag:JSON.stringify(plan)}),
    digest:()=>checksum,
    encode:(source,cuts)=>{for(const {start,duration,out} of cuts){calls.push([start,start+duration]);fs.writeFileSync(out,'local fixture')}}
  };
  const file = path.join(input,'合集.m4a');
  return {root,input,media,plan,tools,calls,file,run:(extra={})=>initialize({root,tools,log:()=>{},...extra})};
}

test('No source does not require FFmpeg or touch the starter pack',t=>{
  const {run,media}=fixture(t);
  assert.equal(run({tools:{}}).state,'absent');
  assert(!fs.existsSync(media));
});

test('Local compilation maps exact boundaries and relative cues, then skips repeated starts',t=>{
  const {run,media,calls,file,plan}=fixture(t);
  fs.writeFileSync(file,'fixture');
  assert.equal(run().count,2);
  const tracks=JSON.parse(fs.readFileSync(path.join(media,'manifest.json')));
  assert.deepEqual(calls,[[0,30],[30,60]]);
  assert.deepEqual(tracks[1].lines,plan.tracks[1].lines);
  for (const x of tracks) {
    assert.match(x.blob,/^[a-f0-9]{32}$/);
    assert.equal(x.duration,30);
    assert(fs.existsSync(path.join(media,x.blob+'.m4a')));
  }
  assert.equal(new Set(tracks.map(x=>x.id)).size,2);
  assert.equal(run({tools:{}}).state,'preserved');
  assert.equal(calls.length,2);
});

test('The matching local index works for an older video and rejects an unrelated recording',t=>{
  const {run,file,plan,tools,media}=fixture(t);
  const mp4=file.replace('.m4a','.mp4');
  fs.writeFileSync(mp4,'video');
  fs.writeFileSync(mp4+'.songbook.json',JSON.stringify(plan));
  tools.inspect=()=>({duration:60});
  tools.digest=()=>'e'.repeat(64);
  assert.throws(()=>run(),/不匹配/);
  assert(!fs.existsSync(path.join(media,'manifest.json')));
  tools.digest=()=>checksum;
  assert.equal(run().count,2);
});

test('Bare files, remote locations, symlinks and ambiguous local inputs are never guessed',t=>{
  const {run,input,file,root,tools}=fixture(t);
  tools.inspect=()=>({duration:60});
  assert.throws(()=>run({file:'https://example.invalid/track.mp4'}),/本地/);
  fs.writeFileSync(file,'media');
  assert.throws(()=>run(),/曲目清单/);
  fs.writeFileSync(path.join(input,'other.mp4'),'media');
  assert.throws(()=>run(),/多份/);
  if(process.platform!=='win32'){
    const link=path.join(root,'link.mp4');
    fs.symlinkSync(file,link);
    assert.throws(()=>run({file:link}),/本地/);
  }
});

test('A failed cut publishes no partial library and the next startup can retry',t=>{
  const {run,file,tools,media}=fixture(t);
  fs.writeFileSync(file,'fixture');
  const ok=tools.encode;
  tools.encode=(source,cuts)=>{ok(source,cuts.slice(0,1));throw Error('interrupted')};
  assert.throws(()=>run(),/interrupted/);
  assert(!fs.existsSync(media)||!fs.readdirSync(media).length);
  tools.encode=ok;
  assert.equal(run().state,'ready');
});

test('Untrusted indexes cannot pick output paths, repeat titles, overrun clips or silently truncate',t=>{
  const {plan}=fixture(t);
  const read=()=>readPlan(plan,60);
  assert.throws(()=>readPlan(plan,59));
  const first=plan.tracks[0];
  first.blob='../escape';
  assert(!read()[0].blob);
  first.lines[2].time=30;
  assert.throws(read);
  first.lines[2].time=3;
  assert.throws(read);
  first.lines[2].time=29.9;
  first.title='beta';
  assert.throws(read);
});

test('A pre-existing personal library always wins without reading the input',t=>{
  const {run,file,media}=fixture(t);
  fs.writeFileSync(file,'fixture');
  fs.mkdirSync(media);
  const prev='[{"id":"personal"}]';
  fs.writeFileSync(path.join(media,'manifest.json'),prev);
  assert.equal(run({tools:{}}).state,'preserved');
  assert.equal(fs.readFileSync(path.join(media,'manifest.json'),'utf8'),prev);
});

test('The last short batch cannot shift or lose a song',t=>{
  const {file,run,calls,tools,plan}=fixture(t);
  fs.writeFileSync(file,'fixture');
  plan.tracks=Array.from({length:7},(_,i)=>({...plan.tracks[0],title:'Example '+i}));
  tools.inspect=()=>({duration:210,tag:JSON.stringify(plan)});
  assert.equal(run().count,7);
  assert.deepEqual(calls,Array.from({length:7},(_,i)=>[i*30,(i+1)*30]));
});
