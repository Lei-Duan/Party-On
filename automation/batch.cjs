'use strict';
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash,randomBytes}=require('node:crypto');
const {songs}=require('../catalog.json');
const archive=require('./archive.cjs'),section=require('./section.cjs');
const {decode,identify,chooseFile,lyricSource,trim,quality}=require('./match.cjs');
const {align}=require('./align.cjs');
const join=path.join;
const key=()=>randomBytes(16).toString('hex');
const read=name=>JSON.parse(fs.readFileSync(name,'utf8'));
function save(name,value){
 const tmp=name+'.'+key();
 fs.writeFileSync(tmp,JSON.stringify(value),{mode:0o600});
 fs.renameSync(tmp,name);
}
function verifyDisk(bytes){
 if(!Number.isFinite(bytes)||bytes<300*1024*1024)throw Error('剩余空间不足，请腾出空间再运行');
}
function transcript(rows,duration){
 if(!Array.isArray(rows))throw Error('本机没有识别到文字');
 const lines=[];
 for(const r of rows){
  if(!(r.time>=0&&r.time<duration)||typeof r.content!=='string'||!r.content.trim()||r.confidence<.15)continue;
  const prev=lines.at(-1);
  if(prev&&r.time-prev.time<3.2&&r.content.length<=3&&prev.content.length<14)prev.content+=r.content.trim();
  else lines.push({time:r.time,content:r.content.trim()});
 }
 if(!quality(lines,duration))throw Error('有效唱词不足');
 return lines;
}
function recognize(file,dest){
 const config=join(dest,'transcriber.path');
 if(fs.existsSync(config)){
  // The local worker path is set in the private installation, never by music tags or uploads.
  const worker=fs.readFileSync(config,'utf8').trim();
  if(!path.isAbsolute(worker))throw Error('请使用绝对路径');
  if(fs.existsSync(worker))return JSON.parse(execFileSync(worker,[],{
   input:JSON.stringify({file})+'\n',timeout:150000,stdio:['pipe','pipe','pipe'],encoding:'utf8'}));
 }
 const binary=join(dest,'.speech');
 if(!fs.existsSync(binary))execFileSync('/usr/bin/clang',['-fobjc-arc','-fno-modules','-framework','Foundation','-framework','Speech',join(__dirname,'Speech.m'),'-Wl,-sectcreate,__TEXT,__info_plist,'+join(__dirname,'Info.plist'),'-o',binary],{timeout:60000});
 return JSON.parse(execFileSync(binary,[file],{timeout:135000,encoding:'utf8'}));
}
function walk(root,out=[]){
 for(const e of fs.readdirSync(root,{withFileTypes:true})){
  if(e.name.startsWith('.')||/\.(crdownload|download|part|tmp)$/i.test(e.name))continue;
  const file=join(root,e.name);
  if(e.isDirectory())walk(file,out);
  else if(e.isFile())out.push(file);
 }
 return out;
}
function selectFolder(files,probe){
 const known=new Map();
 for(const f of files.filter(f=>archive.audioFile.test(f))){
  let ref=identify(f);
  if(!ref)try{ref=identify(f,probe(f).tags)}catch{}
  if(!ref)continue;
  if(!known.has(ref.id))known.set(ref.id,{ref,files:[]});
  known.get(ref.id).files.push(f);
 }
 return [...known.values()].map(item=>({...item,file:item.files.length===1?item.files[0]:null}));
}
function artistFor(file,ref){
 const stem=path.parse(file).name;
 if(ref.title==='一万个舍不得'&&stem.includes('祁隆'))return '庄心妍 / 祁隆';
 return ref.artist||stem.replace(ref.title,'').replace(/^[\s_–—-]+|[\s_–—-]+$/g,'').replaceAll('&',' / ')||'';
}
function stat(file){
 const info=fs.statSync(file);
 return [file,info.size,info.mtimeMs];
}
function metadata({id,title,artist,source,method,flags,confidence,start,end,coverage,selection}){
 return {id,title,artist,source,method,flags,confidence,start,end,coverage,selection};
}
function lock(dir){
 const file=join(dir,'.batch.lock');
 try{fs.writeFileSync(file,String(process.pid),{flag:'wx'})}
 catch(e){
  if(e.code!=='EEXIST')throw e;
  const pid=Number(fs.readFileSync(file,'utf8'));
  if(pid>0)try{process.kill(pid,0);throw Error('已有整理任务在运行')}catch(err){if(err.code!=='ESRCH')throw err}
  fs.unlinkSync(file);return lock(dir);
 }
 return ()=>fs.rmSync(file,{force:true});
}
function run(src,opts={}){
 src=path.resolve(src);
 const dest=path.resolve(opts.dest||join(__dirname,'../media'));
 fs.mkdirSync(dest,{recursive:true,mode:0o700});
 const unlock=lock(dest);
 try{return processSources(src,dest,opts)}finally{unlock()}
}
function processSources(src,dest,opts){
 const {probe=archive.probe,analyze=section.analyze,choose=section.choose,encode=archive.encode,
   speech=recognize,log=console.log,preselected,transcripts}=opts;
 const disk=opts.disk||(()=>{const s=fs.statfsSync(dest);return s.bavail*s.bsize});
 const rar=fs.statSync(src).isFile();
 if(rar&&!/\.rar$/i.test(src))throw Error('请选择曲库文件夹或 RAR 文件');
 const files=rar?archive.archiveList(src):walk(src);
 const groups=rar?archive.resolveEntries(files):selectFolder(files,probe);
 const sidecars=rar?[]:files.filter(f=>/\.(?:lrc|vtt|srt|txt)$/i.test(f)).map(file=>({file,ref:identify(file)}));
 const manifest=join(dest,'manifest.json'),inventory=join(dest,'inventory.json');
 const tracks=new Map((fs.existsSync(manifest)?read(manifest):[]).filter(t=>/^[a-f0-9]{32}$/.test(t.blob)&&fs.existsSync(join(dest,t.blob+'.m4a'))).map(t=>[t.id,t]));
 const entries=songs.map(({id,title,artist})=>tracks.has(id)?{id,title,artist,...metadata(tracks.get(id)),status:'cached'}:{id,title,artist,status:'missing'});
 const report={entries,stopped:false};
 log('匹配到 '+groups.length+' 首候选，逐首处理。');
 for(const {ref,file} of groups){
  const id=ref.id,entry=entries.find(e=>e.id===id),prev=tracks.get(id);
  if(prev&&!prev.signature)continue; // A manually reviewed clip takes precedence.
  if(!file){if(!prev)entry.status='ambiguous';continue}
  const side=chooseFile({file,ref},sidecars)?.file;
  const part=join(dest,'.pending-'+key()),tmp=part+'.m4a',unpacked=part+path.extname(file);
  try{
   const signature=createHash('sha256').update(JSON.stringify([2,stat(rar?src:file),file,side&&stat(side)])).digest('hex');
   if(prev?.signature===signature&&!opts.refresh?.includes(id))continue;
   if(preselected&&(!fs.existsSync(join(preselected,id+'.json'))||!fs.existsSync(join(transcripts,id+'.json')))){entry.status='pending';continue}
   try{verifyDisk(disk())}catch(e){report.stopped=true;log(e.message);break}
   let duration,lyrics='',lines,cut,source;
   if(preselected){
    const staged=read(join(preselected,id+'.json'));
    if(staged.id!==id)throw Error('选段编号不一致');
    ({duration,lyrics,lines,cut}=staged);source='embedded';
    fs.copyFileSync(join(preselected,id+'.m4a'),tmp,fs.constants.COPYFILE_EXCL);
   }else{
    if(rar)archive.extract(src,file,unpacked);
    const input=rar?unpacked:file,info=probe(input);duration=info.duration;
    if(!rar&&identify(file,info.tags)?.id!==id)throw Error('文件名和标签不一致');
    const raw=side&&fs.statSync(side).size<1e6?decode(fs.readFileSync(side)):'';
    ({source,lines}=lyricSource(info.tags,raw?[{source:'sidecar',value:raw}]:[],duration,ref));
    lyrics=Object.entries(info.tags).filter(([k])=>/lyric|uslt/i.test(k)).sort((a,b)=>b[1].length-a[1].length)[0]?.[1]||(/\.txt$/i.test(side||'')?raw:'');
    cut=choose(duration,lines,analyze(input,duration));
    encode(input,tmp,cut);
    if(rar)fs.unlinkSync(unpacked);
   }
   // Cue timestamps use milliseconds. Decimal subtraction can turn 30 into 29.999999999999996.
   const length=+(cut.end-cut.start).toFixed(3);
   if(!(length>=30&&length<=60&&cut.start>=0&&cut.end<=duration+.01))throw Error('无有效选段');
   let cues=trim(lines,cut),method=source,flags=[],confidence=1,coverage;
   if(!quality(cues,length)){
    const rec=preselected?read(join(transcripts,id+'.json')):speech(tmp,dest);
    if(Array.isArray(rec)){
     cues=transcript(rec,length);method='speech';confidence=null;
    }else{
     const result=align(lyrics,rec,cut,duration,{markGaps:true});
     ({lines:cues,method,confidence,coverage}=result);
     flags=[...new Set([...(rec.flags||[]),...result.flags])];
     if(!quality(cues,length)||rec.confidence<.18)throw Error('有效唱词不足');
    }
    source=method==='speech'?'speech':'embedded';
   }
   if(Buffer.byteLength(JSON.stringify(cues))>26500)throw Error('歌词超过单轮可用长度');
   const blob=key();
   const next={id,title:ref.title,artist:artistFor(file,ref),duration:length,blob,lines:cues,source,method,confidence,flags,coverage,selection:cut.method,start:cut.start,end:cut.end,signature};
   fs.renameSync(tmp,join(dest,blob+'.m4a'));
   tracks.set(id,next);
   save(manifest,[...tracks.values()]);
   Object.assign(entry,metadata(next),{status:'ready'});
   log(id+' '+ref.title+' · '+length+' 秒 · '+cues.length+' 行');
  }catch(e){
   entry.reason='本次导入失败，请检查音频及本机语音识别';
   if(!prev)entry.status='failed';
   log(id+' '+ref.title+' · '+entry.reason);
   if(opts.debug)log(e.message.split('\n')[0].slice(0,120));
   if(e.code==='ENOSPC'){report.stopped=true;break}
  }finally{
   for(const f of [unpacked,tmp])fs.rmSync(f,{force:true});
  }
 }
 save(inventory,report);
 return report;
}
if(require.main===module){
 try{
  if(!process.argv[2])throw Error('请提供文件夹或 RAR 路径');
  const r=run(process.argv[2]);
  const count=status=>r.entries.filter(x=>x.status===status).length;
  console.log('新增 '+count('ready')+' 首，保留 '+count('cached')+' 首，待补 '+count('missing')+' 首，冲突 '+count('ambiguous')+' 首，失败 '+count('failed')+' 首。');
  if(r.stopped||count('failed')||!count('ready')&&!count('cached'))process.exitCode=1;
 }catch(e){console.error(e.message.split('\n')[0]);process.exitCode=1}
}
module.exports={run,transcript,verifyDisk};
