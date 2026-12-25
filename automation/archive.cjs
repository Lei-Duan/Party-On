'use strict';
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {identify}=require('./match.cjs');
const {inspect,encoding}=require('../prepare.cjs');
const {choose,analyze}=require('./section.cjs');
const tool=(name,args,options={})=>execFileSync(name,args,{maxBuffer:8e6,timeout:120000,stdio:['ignore','pipe','pipe'],...options});
const audioFile=/\.(mp3|m4a|mp4|wav|wave|wavn|flac|ogg|aiff|aac|ape|opus|weba|webm)$/i;
const preferred={'突然的自我':'伍佰','套马杆':'乌兰托娅'};
function resolveEntries(entries){
 const byId=new Map();
 for(const name of entries){
  if(!audioFile.test(name))continue;
  const ref=identify(name);
  if(!ref)continue;
  if(!byId.has(ref.id))byId.set(ref.id,{ref,files:[]});
  byId.get(ref.id).files.push(name);
 }
 return [...byId.values()].map(({ref,files})=>{
  const narrowed=files.length>1&&preferred[ref.title]?files.filter(n=>path.basename(n).includes(preferred[ref.title])):files;
  return {ref,files,file:narrowed.length===1?narrowed[0]:null}
 }).sort((a,b)=>a.ref.id.localeCompare(b.ref.id));
}
function archiveList(src){
 return tool('/usr/bin/bsdtar',['-tf',path.resolve(src)],{encoding:'utf8'}).split(/\r?\n/).filter(Boolean)
}
function extract(src,entry,tmp){
 // Read only the explicitly matched member to a generated filename. Never extract a tree.
 if(!audioFile.test(entry)||!identify(entry)||/[\x00-\x1f*?]/.test(entry)||entry.split(/[\\/]/).includes('..'))throw Error('未选中的压缩包条目');
 const literal=entry.replace(/([\[\]])/g,'\\$1');
 const fd=fs.openSync(tmp,'wx',0o600);
 try{tool('/usr/bin/bsdtar',['-xOf',path.resolve(src),'--',literal],{stdio:['ignore',fd,'pipe']})}finally{fs.closeSync(fd)}
}
function probe(input){
 const meta=JSON.parse(tool('ffprobe',['-v','error','-protocol_whitelist','file','-select_streams','a:0','-show_entries','format=format_name,duration:stream=codec_name:format_tags:stream_tags','-of','json',input]));
 const tags={};
 for(const [key,v] of Object.entries({...meta.format?.tags,...meta.streams[0]?.tags})){
  if(typeof v==='string'&&!v.includes('\uFFFD')&&v.length<500000)tags[key.toLowerCase()]=v;
 }
 encoding(meta,30);
 return {duration:+meta.format.duration,tags}
}
function encode(input,out,cut){
 const profile=encoding(inspect(input),cut.end);
 tool('ffmpeg',['-nostdin','-v','error','-n','-protocol_whitelist','file','-ss',String(cut.start),'-i',input,'-t',String(cut.end-cut.start),'-map','0:a:0','-map_metadata','-1','-vn',...profile,'-movflags','+faststart',out]);
 const actual=+inspect(out).format.duration;
 if(!Number.isFinite(actual)||Math.abs(actual-(cut.end-cut.start))>.16)throw Error('裁剪时长不符');
}
module.exports={archiveList,extract,probe,encode,resolveEntries,audioFile};
