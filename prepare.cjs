'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const book=require('./catalog.json');
const media=path.join(__dirname,'media');
const unique=()=>randomBytes(16).toString('hex');
function parseLrc(source){
 let lines=[];let off=Number(source.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)/1000;
 for(let row of source.split(/\r?\n/)){
  let marks=Array.from(row.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g));
  if(!marks.length)continue;
  let content=row.replace(/\[[^\]]*\]|<\d+:\d+(?:\.\d+)?>/g,'').trim();
  for(let m of marks){let time=Math.max(0,+m[1]*60+(+m[2])+Number('0.'+(m[3]||0))-off);if(+m[2]<60)lines.push({time,content})}
 }
 lines.sort((a,b)=>a.time-b.time);let clean=[];
 for(let l of lines){
 let prev=clean.at(-1);if(prev&&prev.time===l.time){if(l.content&&!prev.content)prev.content=l.content;continue}
 clean.push(l)}
 return clean;
}
// Use the same fallback as the browser for legacy Chinese LRC files.
function decode(buffer){
 const value=buffer.toString('utf8');
 return value.includes('\uFFFD')?new TextDecoder('gb18030',{fatal:true}).decode(buffer):value
}
function segment(lrc,c){
 if(!c?.confirmed||!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.end-c.start<29.9999||c.end-c.start>60.0001)throw Error('请先确认 30–60 秒片段');
 const lines=parseLrc(lrc).filter(l=>l.time>=c.start&&l.time<c.end).map(l=>({time:+(l.time-c.start).toFixed(3),content:l.content}));
 if(!lines.some(l=>l.content)||Buffer.byteLength(JSON.stringify(lines))>26500)throw Error('片段内没有可用同步歌词，或时间轴过大');
 return lines
}
function indexFiles(folder,files=new Map()){
 for(const item of fs.readdirSync(folder,{withFileTypes:true})){
  const p=path.join(folder,item.name);
  if(item.name.startsWith('.')||item.isSymbolicLink()||p===media)continue;
  if(item.isDirectory()){indexFiles(p,files);continue}
  if(!item.isFile()||!item.name.match(/\.(mp3|m4a|wav|wave|wavn|aac|flac|oga|ogg|opus|aiff|mp4|lrc|webm|weba)$/i))continue;
  const s=fs.statSync(p),key=[item.name,s.size,Math.floor(s.mtimeMs)].join('|').normalize('NFC');
  if(!files.has(key))files.set(key,[]);
  files.get(key).push(p);
 }
 return files
}
function sources(files,t){
 return [t.audioKey,t.lyricKey].map((key,i)=>{
  const a=files.get(String(key).normalize('NFC'));
  if(a?.length!==1||(/\.lrc$/i.test(a[0])!==!!i))throw Error('请重新匹配'+(i?'歌词':'录音')+'，文件缺失、已修改或重复');
  return a[0]
 })
}
const ff=(program,args)=>execFileSync(program,args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
function encoding(info,end){
 const source=info?.streams?.[0], format=info?.format;
 // Trust the inspected audio stream, not the suffix (e.g. .wavn).
 if(!source?.codec_name||!format?.format_name||source.codec_name==='unknown'||!Number.isFinite(+format.duration)||+format.duration+.1<end)
  throw Error('格式无法识别或下载尚未完成');
 return ['-c:a','aac','-profile:a','aac_low','-ar','44100','-ac','2','-b:a','128k']
}
function inspect(audio){
 return JSON.parse(ff('ffprobe',['-v','error','-protocol_whitelist','file','-select_streams','a:0','-show_entries','format=format_name,duration:stream=codec_name,sample_rate','-of','json',audio]));
}
function prepare(dir,json){
 if(!dir||!json)throw Error('用法  node prepare.cjs 歌曲文件夹 导出的曲库进度.json');
 const data=JSON.parse(fs.readFileSync(json)),todo=data.songs.filter(t=>t.clip?.confirmed);
 if(!todo.length)throw Error('进度文件没有已确认的片段，原库未修改。');
 const files=indexFiles(path.resolve(dir));fs.mkdirSync(media,{recursive:true,mode:0o700});
 const dest=path.join(media,'manifest.json');
 const old=fs.existsSync(dest)?JSON.parse(fs.readFileSync(dest)):[];
 const out=new Map(old.map(t=>[t.id,t]));let n=0;
 for(const t of todo){
  const ref=book.songs.find(s=>s.id===t.id&&s.title===t.title);if(!ref)continue;
  const blob=unique(),clip=path.join(media,blob+'.m4a');
  try{
   const [audio,lrc]=sources(files,t);
   if(fs.statSync(lrc).size>2e6)throw Error('歌词文件过大');
   const profile=encoding(inspect(audio),t.clip.end);
   const lines=segment(decode(fs.readFileSync(lrc)),t.clip);
   const duration=+(t.clip.end-t.clip.start).toFixed(3);
   // Accept only a selected file and the confirmed interval. No remote inputs or embedded covers.
   ff('ffmpeg',['-nostdin','-v','error','-n','-protocol_whitelist','file','-ss',String(t.clip.start),'-i',audio,'-t',String(duration),'-map','0:a:0','-map_metadata','-1','-vn',...profile,'-movflags','+faststart',clip]);
   if(!files.has(t.audioKey.normalize('NFC'))||Math.floor(fs.statSync(audio).mtimeMs)!==Number(t.audioKey.split('|').at(-1)))throw Error('音频仍在变化，请等下载完成');
   const actual=Number(ff('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',clip]));
   if(!actual||Math.abs(actual-duration)>.15)throw Error('选段长度与音频不符');
   out.set(t.id,{id:t.id,title:ref.title,artist:ref.artist,duration,lines,blob});n++;console.log('已准备',t.title,duration,'秒')
  }catch(e){fs.rmSync(clip,{force:true});console.error('跳过',t.title,e.message.split('\n')[0])}
 }
 if(!n)throw Error('没有新增可用片段，原库未修改。');
 const tmp=dest+'.'+unique();fs.writeFileSync(tmp,JSON.stringify([...out.values()]),{mode:0o600});fs.renameSync(tmp,dest);
 for(const t of old)if(out.get(t.id)?.blob!==t.blob&&/^[a-f0-9]{32}$/.test(t.blob))fs.rmSync(path.join(media,t.blob+'.m4a'),{force:true});
 console.log('本次导入',n,'首，未能更新',todo.length-n,'首。现有',out.size,'首。回大厅重新进入 A 歌 B 调即可。')
}
if(require.main===module){try{prepare(process.argv[2],process.argv[3])}catch(e){console.error(e.message);process.exitCode=1}}
module.exports={indexFiles,encoding,inspect,decode,segment,sources,prepare};
