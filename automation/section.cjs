'use strict';

const { execFileSync } = require('node:child_process');
const { resolve } = require('node:path');
const { preferredSeconds } = require('../catalog.json').clipPolicy;

function checkDuration(duration) {
  if (!Number.isFinite(duration) || duration < 30 || duration > 720)
    throw new Error('只支持时长 30 秒至 12 分钟的文件');
}

const clamp = x => Math.max(0, Math.min(1, x));
function edge(start, end, duration) {
  return clamp((15-start)/15) + clamp((end+10-duration)/10);
}

// A diagonal of the similarity matrix compares all frames with the same lag.
// Sliding sums score long, non-overlapping passages without storing the matrix.
function measure(frames) {
  const n = frames.length;
  checkDuration(n/2);
  const power = frames.map(f => f.power).sort((a,b)=>a-b);
  const ceiling = power[Math.floor(.90*n)];
  if (!(ceiling > 1e-10)) throw new Error('有效声音不足');
  const level = new Float64Array(n+1);
  const mean = new Float64Array(frames[0].v.length);
  for (let i=0;i<n;i++) {
    level[i+1] = level[i] + Math.sqrt(clamp(frames[i].power/ceiling));
    for (let k=0;k<mean.length;k++) mean[k] += frames[i].v[k]/n;
  }
  function energy(start,end) {
    const a = Math.round(start*2), b = Math.round(end*2);
    return (level[b]-level[a])/(b-a);
  }
  // Subtract the track's average spectral color so steady timbre is not a repeat.
  const vectors = frames.map(({power,v}) => {
    const row = Float64Array.from(v,(x,k)=>x-mean[k]);
    const norm = Math.hypot(...row);
    if (norm < 1e-6 || power < ceiling*.001) return row.fill(0);
    for (let k=0;k<row.length;k++) row[k] /= norm;
    return row;
  });
  const width = 60; // 30 s at two frames per second
  const similarity = new Float64Array(n+1);
  const repeats = new Float64Array(n);
  for (let lag=width;lag<=n-width;lag++) {
    for (let i=0;i<n-lag;i++) {
      const a = vectors[i], b = vectors[i+lag];
      let dot = 0;
      for (let k=0;k<a.length;k++) dot += a[k]*b[k];
      similarity[i+1] = similarity[i]+dot;
      if (i+1<width) continue;
      const j = i+1-width;
      const score = (similarity[i+1]-similarity[j])/width;
      repeats[j] = Math.max(repeats[j],score);
      repeats[j+lag] = Math.max(repeats[j+lag],score);
    }
  }
  function recurrence(start,end) {
    return (repeats[Math.round(2*start)]+repeats[Math.round(2*end)-width])/2;
  }
  return {energy,recurrence};
}

function choose(duration, lines=[], features=null) {
  checkDuration(duration);
  const evidence = features && measure(features);
  if (features) duration = Math.min(duration,features.length/2);
  const cues = lines.map(({time,content}) => ({
    time, key:String(content || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
  })).filter(c => c.key && c.time>=0 && c.time<duration).sort((a,b)=>a.time-b.time);
  const starts = new Map();
  for (let i=0;i<cues.length;i++) {
    const key = cues[i].key;
    if (!starts.has(key)) starts.set(key,[]);
    starts.get(key).push(i);
  }
  function repeatedCount(i) {
    let best = 0;
    for (const j of starts.get(cues[i].key)) {
      if (j===i || Math.abs(cues[i].time-cues[j].time)<24) continue;
      let k = 0;
      const keys = new Set();
      while (k<Math.abs(j-i) && cues[i+k] && cues[j+k] && cues[i+k].key===cues[j+k].key) {
        if (k && [i,j].some(p => cues[p+k].time-cues[p+k-1].time>12)) break;
        if (cues[i+k].time-cues[i].time>=preferredSeconds) break;
        keys.add(cues[i+k].key);
        k++;
      }
      if (keys.size>=3) best = Math.max(best,k);
    }
    return best;
  }

  let result, high = -Infinity;
  function consider(start,end,count,repeated) {
    const energy = evidence?.energy(start,end) || 0;
    if (evidence && energy<.12) return;
    const recurrence = evidence?.recurrence(start,end) || 0;
    const matched = Math.min(count,repeated);
    const score = energy + .95*recurrence - .26*edge(start,end,duration)
      + .18*Math.min(count/10,1)
      + (matched>=3 ? 1.6 - .18*start/duration + .08*Math.min(matched,12) : 0);
    if (score<=high) return;
    high = score;
    let method, confidence;
    if (matched>=3) {
      method = 'repeated-lyrics';
      confidence = Math.min(.97,.58+.03*matched+.1*recurrence+.06*energy);
    } else if (recurrence>=.36) {
      method = 'repeated-audio';
      confidence = Math.min(.91,.44+.42*recurrence+.07*energy);
    } else {
      method = evidence ? 'energy' : 'cue-density';
      confidence = evidence ? .25+.22*energy : .3;
    }
    result = {start,end,method,confidence};
  }
  for (let i=0;i<cues.length;i++) {
    // A pre-cut source may have a short lead-in before its first lyric.
    // Keep it playable even when exactly 30 seconds remain in the file.
    const start = Math.min(cues[i].time, duration-preferredSeconds);
    const end = +(start+preferredSeconds).toFixed(3);
    let j = i;
    while (j<cues.length && cues[j].time<end) j++;
    if (j-i>=3) consider(start,end,j-i,repeatedCount(i));
    if (end>=duration) break;
  }
  if (!result && evidence && !cues.length) {
    for (let start=0;start<=duration-preferredSeconds;start+=.5)
      consider(start,start+preferredSeconds,0,0);
  }
  if (!result) throw new Error('缺少可用于选段的时间轴或有效声音依据');
  return result;
}

function signal(frames) {
  return choose(frames.length/2,[],frames);
}

// Average seven short Hann-windowed spectra per half-second. Log-bands
// retain harmonic and timbral changes separately from overall loudness.
function extract(samples) {
  const size = 512;
  const re = new Float64Array(size), im = new Float64Array(size);
  const phase = Array.from({length:size},(_,k)=>-2*Math.PI*k/size);
  const cos = phase.map(Math.cos), sin = phase.map(Math.sin);
  const reverse = phase.map((_,k)=>parseInt(k.toString(2).padStart(9,'0').split('').reverse().join(''),2));
  const band = phase.map((_,k)=>Math.floor(4*Math.log2(k+1)));
  const frames = [];
  for (let base=0;base+4000<=samples.length;base+=4000) {
    const v = new Float64Array(32);
    let power = 0;
    for (let p=base;p<base+4000;p++) power += samples[p]**2;
    power /= 4000;
    for (let offset=0;offset+size<=4000;offset+=size) {
      im.fill(0);
      for (let k=0;k<size;k++)
        re[reverse[k]]=samples[base+offset+k]*(.5-.5*cos[k]);
      for (let step=1;step<size;step*=2) {
        for (let i=0;i<size;i+=2*step) {
          for (let j=0;j<step;j++) {
            const angle=j*size/(2*step), a=i+j, b=a+step;
            const x=re[b]*cos[angle]-im[b]*sin[angle];
            const y=re[b]*sin[angle]+im[b]*cos[angle];
            re[b]=re[a]-x;
            im[b]=im[a]-y;
            re[a]+=x;
            im[a]+=y;
          }
        }
      }
      for (let k=2;k<size/2;k++) v[band[k]]+=re[k]**2+im[k]**2;
    }
    for (let k=0;k<v.length;k++) v[k]=Math.log1p(v[k]/(power*100+1e-10));
    frames.push({power,v});
  }
  return frames;
}

// Decode only a user-selected local file, and keep PCM in this call's memory.
function analyze(file,duration) {
  checkDuration(duration);
  const pcm = execFileSync('ffmpeg', [
    '-nostdin','-v','error','-protocol_whitelist','file',
    '-i',resolve(file),'-map','0:a:0','-t',String(duration),
    '-ac','1','-ar','8000','-f','f32le','pipe:1'
  ], {timeout:90000,maxBuffer:Math.ceil(duration*32000)+65536,stdio:['ignore','pipe','pipe']});
  if (pcm.length < (duration-1)*32000) throw new Error('解码长度不足，请检查文件');
  return extract(new Float32Array(pcm.buffer,pcm.byteOffset,Math.floor(pcm.length/4)));
}

module.exports = {choose,signal,analyze};
