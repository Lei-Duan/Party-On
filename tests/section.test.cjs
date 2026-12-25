const test = require('node:test');
const assert = require('node:assert/strict');
const { choose, signal } = require('../automation/section.cjs');

function group(start, count = 8) {
  return Array.from({ length: count }, (_, i) => ({ time: start + 5*i, content: '组'+i }));
}
function sequence() {
  return Array.from({length:400}, (_,i) => {
    const part = (i>=84 && i<168) || (i>=260 && i<344);
    const n = part ? i>=260 ? i-260 : i-84 : i*3+8;
    const v = Array.from({length:20}, (_,k) => Math.sin(.023*(n+1)*(k+1)));
    return {power:i===35 ? 20 : part ? 6 : 1,v};
  });
}

test('Select the first complete repeated block at exact cue boundaries', () => {
  const lines = [{time:9, content:'序'}, ...group(42), {time:82,content:'间'}, ...group(131), {time:175,content:'尾'}];
  const cut = choose(201, lines, null);
  assert.equal(cut.method,'repeated-lyrics');
  assert.deepEqual([cut.start,cut.end],[42,82]);
  assert(cut.confidence > .5 && cut.confidence <= 1);
});

test('A repeated filler or pair alone cannot establish a chorus', () => {
  const lines = group(16,22).map(({time},i) => ({time,content:String(i%2)}));
  const cut = choose(160, lines);
  assert.equal(cut.method,'cue-density');
  assert.equal(cut.end-cut.start,45);
  assert(lines.some(l => l.time===cut.start));
  assert(lines.some(l => l.time===cut.end));
});

test('Recurrence outweighs an isolated power spike', () => {
  const cut = signal(sequence());
  assert.equal(cut.method,'repeated-audio');
  assert(Math.abs(cut.start-42)<6 || Math.abs(cut.start-130)<6,JSON.stringify(cut));
  assert(cut.end-cut.start>=30 && cut.end-cut.start<=60);
});

test('Audio corroboration favors the louder of two repeated blocks', () => {
  const frames = sequence();
  for(let i=84;i<168;i++) frames[i].power=.2;
  const cut = choose(200, [...group(42), ...group(130)], frames);
  assert.equal(cut.method,'repeated-lyrics');
  assert.equal(cut.start,130);
});

test('Sustained energy without spectral changes is low confidence', () => {
  const frames = Array.from({length:400},(_,i) => ({power:i===40 ? 500 : i>=152 && i<242 ? 6 : 1,v:[1,1]}));
  const cut = choose(200,[],frames);
  assert.equal(cut.method,'energy');
  assert(Math.abs(cut.start-76)<4);
  assert(cut.confidence<.6);
});

test('No guess from missing evidence, silence, one burst or invalid duration', () => {
  for (const duration of [29,80,721,NaN]) assert.throws(()=>choose(duration,[]),/时长|依据/);
  const frames = Array.from({length:120}, () => ({power:0,v:[0,0]}));
  assert.throws(()=>signal(frames),/有效声音/);
  frames[22].power=200;
  assert.throws(()=>choose(60,[...group(1),...group(21)],frames),/有效声音/);
});

test('Synchronous extraction is available to the local importer', () => {
  assert.equal(typeof require('../automation/section.cjs').analyze,'function');
});
