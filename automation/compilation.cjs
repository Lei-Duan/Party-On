'use strict';

// Only host-selected local files. No player endpoint, network lookup or package-install hooks.
const fs = require('node:fs');
const path = require('node:path');
const {randomBytes} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {songs} = require('../catalog.json');
const extensions = /\.(m4a|mp4|mov|m4v|mp3|wav|flac|mkv|webm|ogg|aac)$/i;
const maxIndexBytes = 2*1024*1024;
const key = s=>s.normalize('NFKC').replace(/[\s\p{P}]/gu,'').toLowerCase();
const book = new Map(songs.map(s=>[key(s.title),s.id]));
const regular = p=>fs.lstatSync(p,{throwIfNoEntry:false})?.isFile();

function tool(name,args) {
  try {
    return execFileSync(name,['-v','error',...args],{
      encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:4*maxIndexBytes,timeout:120000
    }).trim();
  } catch(e) {
    if(e.code==='ENOENT') throw Error('本地合集导入需要 FFmpeg 和 ffprobe，请安装后重试。');
    throw Error('本地媒体处理失败，请检查文件完整性、可用空间和 FFmpeg。');
  }
}
// Reject playlists/links even if renamed with a media extension.
const inputOptions=['-protocol_whitelist','file','-format_whitelist','mov,mp4,m4a,3gp,3g2,mj2,mp3,wav,flac,matroska,webm,ogg,aac'];
const tools = {
  inspect(file) {
    const {streams,format}=JSON.parse(tool('ffprobe',[...inputOptions,'-select_streams','a:0',
      '-show_entries','stream=duration,codec_name:format=duration:format_tags=songbook','-of','json',file]));
    if(!streams?.[0]?.codec_name)throw Error('视频中没有可读取的音轨。');
    return {duration:Number(streams[0].duration||format?.duration),tag:format?.tags?.songbook};
  },
  digest(file) {
    // Hash the compressed audio packets, not the container. The same timing
    // sheet can serve a video and its matching audio-only export.
    return tool('ffmpeg',['-nostdin',...inputOptions,'-i',file,'-map','0:a:0','-c:a','copy',
      '-f','hash','-hash','SHA256','-']).split('=').at(-1);
  },
  encode(file,cuts) {
    // One seek per excerpt, several independent audio encoders per process.
    // Copying whole AAC packets can include a sliver of the next song.
    const inputs=cuts.flatMap(t=>[...inputOptions,'-vn','-sn','-dn','-ss',String(t.start),'-t',String(t.duration),'-i',file]);
    const outputs=cuts.flatMap((t,i)=>['-map',i+':a:0','-map_metadata','-1','-map_chapters','-1',
      '-vn','-t',String(t.duration),'-c:a','aac','-profile:a','aac_low','-ar','44100','-ac','2',
      '-b:a','160k','-aac_coder','fast','-movie_timescale','44100','-movflags','+faststart',t.out]);
    tool('ffmpeg',['-nostdin','-n','-xerror',...inputs,...outputs]);
    for (const t of cuts) {
      const actual=tools.inspect(t.out).duration;
      if(!Number.isFinite(actual)||Math.abs(actual-t.duration)>.002)throw Error('选段时长校验失败。');
    }
  }
};

function readPlan(plan,duration) {
  if(plan?.version!==1||!Array.isArray(plan.tracks)||!plan.tracks.length||plan.tracks.length>500)
    throw Error('曲目清单格式不正确。');
  const seen=new Set();
  let elapsed=0;
  const tracks=plan.tracks.map((track,i)=>{
    const bad=()=>Error('第 '+(i+1)+' 首的曲名、时长或歌词时间轴有误。');
    const {title, artist='', duration:span, lines}=track||{};
    if(typeof title!=='string'||!key(title)||title.length>120||typeof artist!=='string'||artist.length>180||
       !Number.isFinite(span)||span<30||span>60||!Array.isArray(lines)||lines.length<1||
       Buffer.byteLength(JSON.stringify(lines))>26500)throw bad();
    const id=book.get(key(title))||'GN'+(900000+i);
    if(seen.has(key(title)))throw bad();
    seen.add(key(title));
    let last=-1;
    const cues=lines.map(line=>{
      if(!Number.isFinite(line?.time)||line.time<=last||line.time<0||line.time>=span||
         typeof line.content!=='string'||!line.content.trim())throw bad();
      last=line.time;
      return {time:last,content:line.content};
    });
    const start=elapsed/1000;
    elapsed+=Math.round(span*1000);
    return {id,title:title.trim(),artist:artist.trim(),duration:span,start,end:elapsed/1000,lines:cues,
      source:'compilation',method:'compilation',flags:track.needsReview?['review-words']:[]};
  });
  if(!Number.isFinite(duration)||Math.abs(duration-elapsed/1000)>.08)throw Error('合集时长与曲目清单不匹配。');
  return tracks;
}

function select(root,file) {
  if(file) {
    if(!extensions.test(file)||!regular(file))throw Error('请指定本地音频或视频文件。');
    return path.resolve(file);
  }
  const dir=path.join(root,'imports');
  if(!fs.lstatSync(dir,{throwIfNoEntry:false})?.isDirectory())return;
  const files=fs.readdirSync(dir,{withFileTypes:true}).filter(d=>d.isFile()&&!d.name.startsWith('.')&&extensions.test(d.name));
  if(files.length>1)throw Error('检测到多份合集，请只保留一份或手动指定要使用的文件。');
  return files.length?path.join(dir,files[0].name):null;
}

function loadPlan(file,ops) {
  const {duration,tag}=ops.inspect(file);
  const sibling=file+'.songbook.json';
  const index=regular(sibling)?sibling:path.join(path.dirname(file),'collection.songbook.json');
  let raw=tag;
  if(!raw&&regular(index)&&fs.statSync(index).size<=maxIndexBytes)raw=fs.readFileSync(index,'utf8');
  if(!raw||Buffer.byteLength(raw)>maxIndexBytes)throw Error('未找到可用曲目清单。请使用含时间轴的合集，或提供配套的 .songbook.json。');
  let plan;
  try {plan=JSON.parse(raw);} catch {throw Error('曲目清单不是有效的 JSON。');}
  const tracks=readPlan(plan,duration);
  if(!/^[0-9a-f]{64}$/.test(plan.audioHash)||ops.digest(file)!==plan.audioHash)
    throw Error('音轨与曲目清单不匹配，请使用同一版合集。');
  return tracks;
}

function initialize({root=path.resolve(__dirname,'..'),file,tools:ops=tools,log=console.log}={}) {
  const dest=path.join(root,'media');
  const present=fs.lstatSync(dest,{throwIfNoEntry:false});
  if(present&&(!present.isDirectory()||fs.readdirSync(dest).length))return {state:'preserved'};
  const input=select(root,file);
  if(!input)return {state:'absent'};
  const stat=fs.statSync(input);
  const tracks=loadPlan(input,ops);
  // Publish the entire directory only when all cuts and both indexes are ready.
  // The same-volume rename will not replace another host's nonempty library.
  const staging=fs.mkdtempSync(path.join(root,'.media-init-'));
  try {
    log('首次整理本地合集，共 '+tracks.length+' 首。请保留此窗口。');
    const batchSize=6;
    for(let i=0;i<tracks.length;i+=batchSize) {
      const batch=tracks.slice(i,i+batchSize).map(t=>{
        t.blob=randomBytes(16).toString('hex');
        return {start:t.start,duration:t.duration,out:path.join(staging,t.blob+'.m4a')};
      });
      ops.encode(input,batch);
      log('已核对 '+(i+batch.length)+' / '+tracks.length+' 首');
    }
    const after=fs.statSync(input);
    if(stat.size!==after.size||stat.mtimeMs!==after.mtimeMs||stat.ino!==after.ino)
      throw Error('导入期间文件发生变化，请等待文件保存完毕后再启动。');
    const entries=new Map(songs.map(({id,title,artist})=>[id,{id,title,artist,status:'missing'}]));
    for(const {blob,lines,...meta} of tracks)entries.set(meta.id,{...meta,status:'ready'});
    for(const [name,data] of [['manifest',tracks],['inventory',{entries:[...entries.values()],stopped:false}]])
      fs.writeFileSync(path.join(staging,name+'.json'),JSON.stringify(data),{mode:0o600,flag:'wx'});
    if(present)fs.rmdirSync(dest);
    fs.renameSync(staging,dest);
    return {state:'ready',count:tracks.length};
  } finally {
    fs.rmSync(staging,{recursive:true,force:true});
  }
}

if(require.main===module){
  try {
    const result=initialize({file:process.argv[2]});
    if(result.state==='absent')throw Error('请把本地合集放入 imports 文件夹。');
    console.log(result.state==='ready'?'本地曲库已就绪。':'已保留原有 media 目录，未覆盖任何文件。');
  } catch(e){console.error(e.message);process.exitCode=1;}
}
module.exports={initialize,readPlan};
