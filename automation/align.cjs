'use strict';
const {spawnSync} = require('node:child_process');

const han = /^\p{Script=Han}$/u;
const wordRE = /\p{Script=Han}|[\p{Script=Latin}\p{M}\d]+(?:['’\-][\p{Script=Latin}\p{M}\d]+)*|[\p{L}\p{N}]/gu;
const roles = /^(?:作[曲词詞]|词曲|词|曲|編曲|编曲|制作人?|製作人?|演唱|原唱|歌手|歌名|歌曲|专辑|專輯|发行.*?|發行.*?|录音.*?|录制|混音.*?|和[声聲].*?|[词歌]词.*?|出品.*?|版权.*?|监制|artist|singer|composer|album|title|written by|music by|lyrics(?: by)?|producer|vocals?|arranged by)\s*[:：]/iu;
function clean(s) {
  return String(s ?? '').replace(/[\u200b\ufeff]/g,'').trim().replace(/\s+/g,' ');
}
function readable(rows) {
  const result=[];
  for (const {time,content} of rows) {
    const prev=result.at(-1);
    if(prev && time-prev.time<.6 && prev.content.length+content.length<=26) {
      const space=/[\p{Script=Latin}\d,.!?]$/u.test(prev.content) && /^[\p{Script=Latin}\d]/u.test(content);
      prev.content+= (space?' ':'')+content;
    }else result.push({time,content});
  }
  return result;
}
function sourceRows(raw) {
  const rows=String(raw ?? '').split(/[\n\r]+/).map(s=>clean(s)
    .replace(/^(?:\[[^\]]*\]\s*)+/g,'').replace(/^(?:男|女|合|合唱|独白|旁白)\s*[:：]\s*/u,''))
    .filter(s=>s && !roles.test(s) && !/^(?:纯音乐|純音樂|此歌曲为没有填词|instrumental\b|copyright|©|℗|www\.|https?:|[^:：]{1,25}\s+[:：]\s+|(?:verse|chorus|bridge|intro|outro|hook)\s*\d*$)/iu.test(s));
  const label=/^([\p{L}\d]{1,28})\s*[:：]\s*/u;
  const labels=new Map();
  for (const row of rows) {
    const name=row.match(label)?.[1];
    if(name)labels.set(name,(labels.get(name)||0)+1);
  }
  const english=/^([\p{Script=Latin}\d\p{P} ]+?) +\p{Script=Han}/u;
  const japanese=/^(.*?[\p{Script=Hiragana}\p{Script=Katakana}].*?) +[\p{Script=Han} ，。！？]+$/u;
  const threshold=Math.max(2,rows.length*.55);
  const parallel=[english,japanese].find(re=>rows.filter(s=>re.test(s)).length>=threshold);
  return rows.flatMap((s,i)=>{
    if(i===0 && /\s+[-—–]\s+/u.test(s))return [];
    const name=s.match(label)?.[1];
    if(name) {
      // Repeating labels usually mark alternating speakers. Other headers are credits.
      if(labels.get(name)<2)return [];
      s=s.replace(label,'');
    }
    return [parallel && s.match(parallel)?.[1]?.trim() || s];
  });
}
function split(text) {
  const parts=[...text.matchAll(wordRE)];
  return parts.map((m,i)=>({
    text:m[0], key:m[0].normalize('NFKC').toLowerCase().replace(/[’'\-]/g,''),
    pre:i===0?text.slice(0,m.index):'',
    tail:text.slice(m.index+m[0].length,parts[i+1]?.index??text.length)
  }));
}
function scriptMix(tokens) {
  const ratio=re=>tokens.filter(t=>re.test(t.key)).length/Math.max(tokens.length,1);
  return {
    han:ratio(han),
    kana:ratio(/[\p{Script=Hiragana}\p{Script=Katakana}]/u),
    latin:ratio(/\p{Script=Latin}/u),
    hangul:ratio(/\p{Script=Hangul}/u)
  };
}
function conflictingScripts(source,observed) {
  if(source.length<6 || observed.length<12)return false;
  const a=scriptMix(source),b=scriptMix(observed);
  // Ignore short code-switches. An occasional shared English phrase does not
  // authenticate an entire track's embedded text against a Han transcript.
  return (a.latin>.8 && b.han>.7) || (b.latin>.8 && a.han>.7) ||
    ['kana','hangul'].some(k=>(a[k]>.2 && b[k]===0) || (b[k]>.2 && a[k]===0));
}
function isCantonese(rec,tokens) {
  if(/^(?:yue|cantonese|zh[-_]HK|zh[-_]yue|粤语|粵語)(?:\b|$)/iu.test(rec.language??''))return true;
  const markers=tokens.filter(t=>/^[唔喺嘅佢啲嗰畀咗嘢乜喎俾啱睇哋攞冇咩諗噃嬲瞓]$/u.test(t.key));
  return markers.length>=3 || new Set(markers.map(t=>t.key)).size>=2;
}
const sound = new Map(), simple = new Map();
function phonetics(tokens,literalOnly) {
  const cache=literalOnly ? simple : sound;
  const transform=literalOnly ? 'Traditional-Simplified' : 'Han-Latin; Latin-ASCII; Lower';
  const missing=[...new Set(tokens.map(t=>t.key).filter(k=>han.test(k) && !cache.has(k)))];
  if(missing.length) {
    // Local ICU data only. Without uconv the matcher still supports literal anchors.
    for(const file of ['uconv','/opt/homebrew/opt/icu4c/bin/uconv','/usr/local/opt/icu4c/bin/uconv']) {
      const proc=spawnSync(file,['-x',transform],{input:missing.join('\n'),encoding:'utf8',timeout:3500});
      if(proc.status!==0)continue;
      const result=proc.stdout.split('\n');
      if(result.length!==missing.length)continue;
      missing.forEach((k,i)=>cache.set(k,result[i]));
      break;
    }
  }
  for(const t of tokens) {
    if(literalOnly) {
      // Mandarin homophones are unsafe evidence for a Cantonese performance.
      t.canonical=simple.get(t.key) || t.key;
      continue;
    }
    t.sound=sound.get(t.key);
    t.approx=t.sound?.replace(/^([zcs])h/,'$1').replace(/ng$/,'n').replace(/^l/,'n');
  }
}
function score(a,b) {
  if(a.key===b.key || (a.canonical && a.canonical===b.canonical))return 4;
  if(a.sound && a.sound===b.sound)return 2.6;
  if(a.approx && a.approx===b.approx)return 1.2;
  return -2.5;
}

// Local paths can re-use a printed section when the performance repeats it.
// Only diagonal observations can contribute text. Skipped source tokens never surface.
function match(tokens,source,position,literalOnly) {
  const width=source.length+1, mapping=Array(tokens.length).fill(null);
  const ranges=[[0,tokens.length]];
  while(ranges.length) {
    const [lo,hi]=ranges.pop();
    if(hi-lo<2)continue;
    const trace=new Uint8Array((hi-lo+1)*width);
    let prev=new Float64Array(width), next=new Float64Array(width);
    let best=0,ri=0,rj=0;
    for(let i=lo;i<hi;i++) {
      for(let j=1;j<width;j++) {
        const diag=prev[j-1]+score(tokens[i],source[j-1]);
        const up=prev[j]-3.1, left=next[j-1]-3.1;
        const val=next[j]=Math.max(0,diag,up,left);
        trace[(i-lo+1)*width+j]=!val?0:val===diag?1:val===up?2:3;
        const rank=val-.1*Math.abs(j/width-position);
        if(rank>best){best=rank;ri=i+1;rj=j;}
      }
      [prev,next]=[next,prev];
    }
    if(best<6.25)continue;
    let i=ri,j=rj;
    const path=[];
    while(i>lo && j>0){
      const direction=trace[(i-lo)*width+j];
      if(!direction)break;
      if(direction===1) {
        i--;j--;
        path.push({a:i,b:j,weight:score(tokens[i],source[j])});
      } else if(direction===2)i--;
      else j--;
    }
    path.reverse();
    for(let k=0;k<path.length;k++) {
      const p=path[k], ref=source[p.b];
      const nearby=path.slice(Math.max(k-3,0),k+4).filter(q=>q!==p && q.weight>=2.6 &&
        Math.abs(q.a-p.a)<=3 && Math.abs(q.b-p.b)<=3);
      if(!nearby.length || (literalOnly && p.weight<4))continue;
      if(p.weight<0) {
        // Correct only an isolated substitution with direct evidence on both sides.
        if(tokens[p.a].conf>=.8 || nearby.length<3 || ![-1,1].every(d=>nearby.some(q=>q.a===p.a+d && q.b===p.b+d &&
              source[q.b].row===ref.row)))continue;
      }
      if(p.weight<2.6 && nearby.length<2)continue;
      mapping[p.a]={...ref,weight:p.weight};
    }
    ranges.push([lo,i],[ri,hi]);
  }
  return mapping;
}
function measuredGaps(input,stop) {
  const gaps=[];
  let latestEnd=0;
  for(let i=0;i<input.length;i++) {
    const row=input[i];
    if(!Number.isFinite(row.end) || row.end<=row.time)continue;
    latestEnd=Math.max(latestEnd,row.end);
    const next=input[i+1]?.time ?? stop;
    if(Number.isFinite(next) && next-latestEnd>6)
      gaps.push({time:Math.round(latestEnd*1000)/1000,content:'♪',next});
  }
  return gaps;
}
function align(rawLyricsString, recognitionObject={}, cut={}, originalDuration=0, options={}) {
  const rec=recognitionObject??{}, length=Number(cut.end)-Number(cut.start);
  const stop=length>0?length:Infinity;
  const valid=rows=>(Array.isArray(rows)?rows:[]).filter(r=>Number.isFinite(r?.time)&&r.time>=0&&r.time<stop&&clean(r.content))
    .slice().sort((a,b)=>a.time-b.time);
  const rows=valid(rec.lines), words=valid(rec.words);
  const input=words.length?words:rows;
  const gaps=options.markGaps?measuredGaps(input,stop):[];
  const finish=rows=>{
    const cues=readable(rows);
    for(const {time,content} of gaps) {
      if(cues.length && time>cues[0].time && !cues.some(c=>c.time===time))cues.push({time,content});
    }
    return cues.sort((a,b)=>a.time-b.time);
  };
  const source=sourceRows(rawLyricsString).flatMap((s,row)=>split(s).map(t=>({...t,row})));
  source.forEach((t,i)=>t.index=i);
  const observed=[];
  let row=0;
  for(let k=0;k<input.length;k++){
    const r=input[k],parts=split(clean(r.content));
    if(words.length){
      while(row+1<rows.length && rows[row+1].time<=r.time+.06)row++;
    } else row=k;
    const span=Math.max(0,Math.min(r.end??r.time,stop,input[k+1]?.time??Infinity)-r.time);
    parts.forEach((p,i)=>observed.push({...p,row,time:r.time+span*i/parts.length,
      end:r.time+span*(i+1)/parts.length,conf:Number.isFinite(r.confidence)?Math.min(1,Math.max(0,r.confidence)):.65}));
  }
  const flags=[];
  const lines=[];
  if(!observed.length)return {lines,coverage:0,confidence:0,method:'speech',flags:['no-speech']};
  const conflict=conflictingScripts(source,observed);
  const cantonese=isCantonese(rec,observed)||isCantonese(rec,source);
  if(conflict)flags.push('source-script-conflict');
  if(cantonese)flags.push('cantonese-conservative');
  const canAlign=source.length>0 && !conflict;
  const literalOnly=cantonese || scriptMix(observed).kana>0;
  if(canAlign)phonetics([...observed,...source],literalOnly);
  const map=canAlign?match(observed,source,(Number(cut.start)||0)/(originalDuration||1),literalOnly):Array(observed.length).fill(null);
  // A handful of isolated matches in an unrelated document should have no
  // influence on spelling, punctuation or line breaks.
  const minimumCoverage=literalOnly ? .5 : .28;
  if((observed.length>=12 || literalOnly) && map.filter(Boolean).length<minimumCoverage*observed.length)map.fill(null);
  const count=map.filter(Boolean).length;
  const coverage=count/observed.length;
  const confidence=observed.reduce((sum,t,i)=>sum+(map[i]?t.conf*.35+.65*Math.max(.3,map[i].weight/4):t.conf),0)/observed.length;
  if(!count && rows.length && rows.every((r,i)=>clean(r.content).length<=70 && (!i || r.time>rows[i-1].time))) {
    const hasSameWords=!words.length || rows.flatMap(r=>split(clean(r.content))).map(t=>t.key).join('')===observed.map(t=>t.key).join('');
    const spansGap=words.length && gaps.some(g=>g.next<stop && !rows.some(r=>Math.abs(r.time-g.next)<.15));
    if(hasSameWords && !spansGap) {
      for(const r of rows)lines.push({time:r.time,content:clean(r.content)});
      if(source.length)flags.push('low-overlap');
      if(confidence<.5)flags.push('low-confidence');
      return {lines:finish(lines),coverage,confidence,method:'speech',flags};
    }
  }
  let current,previous,previousRef=null,previousIndex=0;
  for(let i=0;i<observed.length;i++){
    const token=observed[i],ref=map[i],piece=ref??token;
    const gap=previous?token.time-previous.end:0;
    const newSource=ref && previousRef && (ref.row!==previousRef.row || ref.index<=previousRef.index);
    const newAsr=previous && token.row!==previous.row && (!ref||!map[i-1]||!source.length);
    const shouldBreak=newSource||newAsr||gap>1.55||i-previousIndex>=21||
      (previous && token.time-current.time>7.5 && gap>.2);
    if(!current || (shouldBreak && token.time-current.time>=.18)){
      current={time:Math.round(token.time*1000)/1000,content:''};
      lines.push(current);
      previousIndex=i;
      previousRef=null;
    }
    if(/[\p{Script=Latin}\d]$/u.test(current.content) && /^[\p{Script=Latin}\d]/u.test(piece.text))current.content+=' ';
    current.content+=piece.pre+piece.text+piece.tail;
    previous=token;
    if(ref)previousRef=ref;
  }
  for(const line of lines)line.content=clean(line.content);
  if(source.length && coverage<.5)flags.push('low-overlap');
  if(confidence<.5)flags.push('low-confidence');
  return {lines:finish(lines),coverage,confidence,method:count?'embedded-aligned':'speech',flags};
}
module.exports={align};
