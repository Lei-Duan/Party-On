'use strict';
const path=require('node:path');
const {songs}=require('../catalog.json');
const {decode:defaultDecode}=require('../prepare.cjs');
const norm=s=>String(s||'').normalize('NFKC').replace(/[\p{Z}\p{C}\p{P}\p{S}]/gu,'').toLowerCase();
const stem=f=>path.parse(f).name.normalize('NFKC').trim();
const byTitle=new Map(songs.map(r=>[norm(r.title),r]));
const byId=new Map(songs.map(r=>[norm(r.id),r]));
const omit=/(?:\b(?:live|demo|remix|cover|instrumental|acoustic|karaoke|DJ|sped up)\b|演唱会|现场|伴奏|翻唱|变速|串烧|纯音乐|纯享版|混音|剪辑|重制版|加速版|慢速版)/iu;
const clean=s=>s.replace(/[《》]/g,' - ').replace(/[[【(（](?:无损(?:音质)?|高清|高音质|原版|原唱|HQ|SQ|Hi[- ]?Res|\d+[ -]?(?:bit|kbps)|FLAC|WAV)[\]】)）]/gi,'').trim();
const number=/^(?:(?:cd|disc)\s*\d+\s*[-_. ]+)?\d{1,3}(?:[._、-]|\s)+\s*/i;
const split=s=>s.split(/\s*[-–—_｜|]+\s*/).map(x=>x.trim()).filter(Boolean);
const artists=(name,s)=>!s||!name||name==='群星'||name.split(/\s*\/\s*/).map(norm).some(k=>norm(s)===k||norm(s).includes(k));
function identify(file,tags={}){
 const raw=stem(file);
 if(omit.test(raw)||omit.test(tags.title||''))return null;
 const base=clean(raw),bare=base.replace(number,'');
 const possible=new Set(),pairs=[];
 const lookup=s=>byTitle.get(norm(s))||byId.get(norm(s));
 for(const val of [base,bare]){
  const exact=lookup(val);
  if(exact){possible.add(exact);continue}
  let bits=split(val);
  if(bits.length===1&&/\s/.test(val)) {
   const tokens=val.trim().split(/\s+/);
   if(tokens.length>1&&lookup(tokens.slice(1).join(' ')))bits=[tokens[0],tokens.slice(1).join(' ')];
  }
  if(bits.length===2&&!/^\d+$/.test(bits[0])){
   const match=bits.map(lookup);
   if(match.filter(Boolean).length===1){
    const i=match[0]?0:1;
    possible.add(match[i]);pairs.push([match[i],bits[1-i]]);
   }
  }
 }
 const tagged=lookup(tags.title);
 if(tagged)possible.add(tagged);
 if(possible.size!==1)return null;
 const ref=[...possible][0];
 if(!artists(ref.artist,tags.artist)||pairs.some(([r,who])=>r===ref&&!artists(r.artist,who)))return null;
 return ref;
}
function rank(a,b){
 const same=norm(stem(a.file))===norm(stem(b.file));
 const near=path.dirname(a.file)===path.dirname(b.file);
 if(!same&&b.ref?.id!==a.ref?.id)return 0;
 return 1+(same?4:0)+(near?2:0);
}
function chooseFile(a,candidates){
 const choices=candidates.map(b=>[rank(a,b),b]).filter(([n])=>n).sort((x,y)=>y[0]-x[0]);
 return !choices.length||choices[0][0]===choices[1]?.[0]?null:choices[0][1];
}
function decode(buf){
 if(buf[0]===255&&buf[1]===254)return new TextDecoder('utf-16le').decode(buf);
 if(buf[0]===254&&buf[1]===255)return new TextDecoder('utf-16be').decode(buf);
 return defaultDecode(buf).replace(/^\uFEFF/,'');
}
function parseText(s){
 const src=String(s).replace(/\r/g,'').trim(),lines=[];
 const offset=Number(src.match(/\[offset\s*:\s*([+-]?\d+)\s*\]/i)?.[1]||0)/1000;
 const metadata={};
 for(const m of src.matchAll(/\[(ti|ar|length)\s*:\s*([^\]\n]+)\]/gi))metadata[m[1].toLowerCase()]=m[2].trim();
 const credit=/^(?:作[词曲]|词曲|词|曲|编曲|制作人|和声|混音|录音|演唱|监制|发行|版权|出品|歌词|翻译|原唱|歌手|专辑|歌名|by|lyrics|composer|producer)\s*[:：]/i;
 const push=(time,txt)=>{
  const content=txt.replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
  if(!Number.isFinite(time)||!content||credit.test(content)||/https?:\/\//i.test(content)||content.length>180)return;
  lines.push({time:Math.max(0,+(time-offset).toFixed(3)),content});
 };
 const rows=src.split('\n');
 for(let i=0;i<rows.length;i++){
  const row=rows[i], stamps=[...row.matchAll(/\[(\d{1,3}):(\d\d)(?:[.:](\d{1,3}))?\]/g)];
  for(const m of stamps)if(+m[2]<60)push((+m[1])*60+(+m[2])+Number('0.'+(m[3]||0)),row.replace(/\[[^\]]+\]/g,''));
  const cue=row.match(/^\s*(?:(\d\d):)?(\d\d):(\d\d)[,.](\d{1,3})\s*-->/);
  if(cue)push(+(cue[1]||0)*3600+Number(cue[2])*60+Number(cue[3])+Number('0.'+cue[4]),rows[i+1]||'');
 }
 lines.sort((a,b)=>a.time-b.time);
 return {metadata,lines:lines.filter((line,i)=>!i||line.time!==lines[i-1].time)};
}
function quality(lines,duration){
 return lines.length>=3&&lines.length<5000&&lines.at(-1).time<duration+2&&lines.at(-1).time-lines[0].time>=5&&new Set(lines.map(x=>norm(x.content))).size>=2;
}
function lyricSource(tags,candidates,duration,ref){
 const internal=Object.entries(tags||{}).filter(([key])=>/(?:^|[:_ ])(?:synced_?)?(?:lyrics?|sylt|uslt|unsyncedlyrics)(?:$|[.:_ -])/i.test(key)).map(([,value])=>({value,source:'embedded'}));
 for(const item of [...internal,...candidates]){
  const {metadata:m,lines}=parseText(item.value);
  if(ref&&m.ti&&norm(m.ti)!==norm(ref.title))continue;
  if(ref&&m.ar&&!artists(ref.artist,m.ar))continue;
  const len=m.length?.match(/^(\d+):(\d+)(?:\.\d+)?$/);
  if(len&&Math.abs(+len[1]*60+Number(len[2])-duration)>4)continue;
  if(quality(lines,duration))return {source:item.source,lines};
 }
 return {source:'none',lines:[]};
}
function trim(lines,{start,end}){
 return lines.filter(x=>x.time>=start&&x.time<end).map(l=>({time:+(l.time-start).toFixed(3),content:l.content}));
}
module.exports={norm,identify,lyricSource,chooseFile,parseText,trim,rank,decode,quality};
