const {test}=require('node:test'),assert=require('node:assert/strict');
const {identify,lyricSource,chooseFile,parseText,trim,rank,decode,quality}=require('../automation/match.cjs');
const {choose,signal}=require('../automation/section.cjs');
test('Album folder names, Chinese punctuation, ID tags and genuine numeric titles',()=>{
 assert.equal(identify('011 - 周杰伦 - 稻香 [无损].WAVN').title,'稻香');
 assert.equal(identify('2002年的第一场雪.wav').title,'2002年的第一场雪');
 assert.equal(identify('F4《流星雨》.wav').title,'流星雨');
 assert.equal(identify('track17.flac',{title:'十年',artist:'陈奕迅'}).title,'十年');
 assert.equal(identify('GN001.wave').title,'黄昏');
 assert.equal(identify('S.H.E - Super Star.wav').title,'Super Star');
 for(const x of ['黄昏外传.wav','黄昏-翻唱.wav','某人-黄昏.mp3','十年 (Live).wav','十年伴奏.wav'])assert.equal(identify(x),null,x);
 assert.equal(identify('十年.wav',{title:'江南'}),null);
});
test('Prefer a single closest sidecar, refuse tied files and visibly wrong versions',()=>{
 const a={file:'/root/a/周杰伦 - 稻香.wav',duration:224,ref:identify('稻香.wav')};
 const candidates=['/root/x/稻香.lrc','/root/a/周杰伦 - 稻香.lrc'].map(file=>({file,ref:a.ref}));
 assert.equal(chooseFile(a,candidates).file,candidates[1].file);
 assert.equal(chooseFile(a,[...candidates.slice(0,1),{file:'/root/z/稻香.lrc',ref:a.ref}]),null);
 const meta={LYRICS:'[00:08]甲\n[00:13]乙\n[00:19]丙'};
 assert.equal(lyricSource(meta,[],224).lines.length,3);
 assert.equal(quality(parseText('[00:20]甲\n[00:24]乙\n[05:09]丙').lines,120),false);
 assert.equal(decode(Buffer.from('b2e2cad4','hex')),'测试');
 assert.deepEqual(parseText('[offset:500]\n[00:04][00:56]文本').lines.map(x=>x.time),[3.5,55.5]);
});
test('Two repeated cue groups prefer line boundaries, relative time and a bounded nonempty excerpt',()=>{
 const cue=['甲组','乙组','丙组','丁组','戊组','己组','庚组','辛组'];
 const lines=[{time:9,content:'引入'},...[42,131].flatMap(t=>cue.map((content,i)=>({time:t+5*i,content}))),{time:82,content:'间隔'},{time:175,content:'结束'}].sort((a,b)=>a.time-b.time);
 const cut=choose(201,lines,null);
 assert(cut.start>=40&&cut.start<=42,JSON.stringify(cut));assert(cut.end-cut.start>=30&&cut.end-cut.start<=60);
 assert(trim(lines,cut)[0].time<2);assert(trim(lines,cut).length>=6);
 assert.throws(()=>choose(29,[],null));assert.throws(()=>choose(80,[],null));
});
test('Acoustic recurrence beats an isolated burst and the quiet opening without a transcript',()=>{
 const frames=Array.from({length:400},(_,i)=>{
 const part=(i>=84&&i<168)||(i>=260&&i<344);
 const n=part?i>=260?i-260:i-84:i*3+8;
 const vec=Array.from({length:20},(_,k)=>Math.sin(.023*(n+1)*(k+1)));
 return {power:i===35?20:part?6:1,v:vec};
 });
 const region=signal(frames);assert(Math.abs(region.start-42)<6||Math.abs(region.start-130)<6,JSON.stringify(region));assert(region.end-region.start>=30);
 assert.throws(()=>signal(Array.from({length:120},()=>({power:0,v:[0,0]}))));
});
test('Two additional artist-space-title versions and accidental substring matches',()=>{
 assert.equal(identify('庄心妍&祁隆 一万个舍不得.wav').title,'一万个舍不得');
 assert.equal(identify('twins 下一站天后.wav').title,'下一站天后');
 assert.equal(identify('五月天-玫瑰少年.wav'),null);
 assert.equal(identify('蔡淳佳-等一个晴天.wav'),null);
});
