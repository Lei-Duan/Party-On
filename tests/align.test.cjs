'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { align } = require('../automation/align.cjs');

const clip = { start: 60, end: 105 };
function recognize(strings) {
  return { words: strings.flatMap((s, i) => [...s].map((content, j) =>
    ({time: i * 5 + j * .35, end: i * 5 + j * .35 + .31, content, confidence: .91}))) };
}
const run = (source, input) => align(source, input, clip, 120);
test('uses phonetic support and preserves real clip-relative onsets', () => {
  const output = run('作词 : 示例\n图书馆开放\n大厅已消毒\n关闭所有门窗',
    recognize(['圖書管開放', '关闭所有门窗']));
  assert.equal(output.method, 'embedded-aligned');
  assert.deepEqual(output.lines, [{time: 0, content: '图书馆开放'}, {time: 5, content: '关闭所有门窗'}]);
  assert.equal(output.coverage, 1);
});
test('does not extend a fragment or insert unobserved internal material', () => {
  const output = run('请及时打开绿色包装盒盖', recognize(['打开包装盒']));
  assert.equal(output.lines.map(x=>x.content).join(''), '打开包装盒');
});
test('recovers repeated units even if written only once', () => {
  const output = run('核对件数\n清点库存', recognize(['核对件数', '核对件数', '清点库存']));
  assert.deepEqual(output.lines.map(x=>x.time), [0, 5, 10]);
  assert.equal(output.coverage, 1);
});
test('filters metadata and keeps unrelated speech intact', () => {
  const output = run('[ti:Book]\n作词 : 大礼堂\n发行公司：演示\n专辑：其他内容', recognize(['大礼堂']));
  assert.equal(output.method,'speech');
  assert.equal(output.coverage,0);
  assert.equal(output.lines[0].content,'大礼堂');
});
test('normalizes English using source casing, preserving only heard words', () => {
  const output = run('Written by: Anonymous\nPlease check the Inventory\nTry the New Printer',
    { lines: [{time: 2, content: 'check the inventory'}, {time: 12, content: 'try the new printer'}] });
  assert.deepEqual(output.lines, [{time:2,content:'check the Inventory'}, {time:12,content:'Try the New Printer'}]);
  assert.equal(output.coverage, 1);
});
test('speech fallback sorts, cleans, clips, and rejects empty or malformed rows', () => {
  assert.deepEqual(run('', { lines: [{time: 4,content:' Last one '},{time:2,content:'First one.'},
    {time:48,content:'overrun'},{time:3,content:' '},{time:NaN,content:'bad'}] }).lines,
    [{time:2,content:'First one.'},{time:4,content:'Last one'}]);
  assert.deepEqual(run('禁止入内', {}).lines, []);
});
test('a partial overlap must never insert an unrelated complete sentence',()=>{
  const output=run('下午检查管线\n打印报告', recognize(['下午安排演示','打印报告']));
  assert.equal(output.lines.map(x=>x.content).join(''),'下午安排演示打印报告');
  assert.ok(output.coverage > 0 && output.coverage < 1);
});
test('excludes parallel translations and handles speaker labels',()=>{
  const english=run('Send the report 发送报告\nClose all tabs 关闭标签\nOpen the package 打开包装',
    {lines:[{time:1,content:'发送报告'}]});
  assert.equal(english.coverage,0);
  const japanese=run('箱を開ける 打开箱子\n机に置く 放在桌上\n本を読む 开始阅读',
    {lines:[{time:1,content:'打开箱子'}]});
  assert.equal(japanese.coverage,0);
  const marked=run('Alice：库存清单\nBob：完成登记\nAlice：核对件数\nBob：关闭仓库',
    recognize(['完成登记','核对件数']));
  assert.equal(marked.coverage,1);
});
test('preserves punctuation and real boundaries when only recognized speech is available',()=>{
  const speech=recognize(['服务正常','稍后检查']);
  speech.lines=[{time:0,content:'服务正常。'},{time:5,content:'稍后检查！'}];
  assert.deepEqual(run('',speech).lines,[{time:0,content:'服务正常。'},{time:5,content:'稍后检查！'}]);
});
test('refuses metadata-like headings and ignores phonetic guesses across different scripts',()=>{
  const output=run('Sample Title - Example Artist\n作词：示例\n本周检查', {lines:[{time:0,content:'Sample Title'}]});
  assert.equal(output.coverage,0);
});
test('does not switch a high-confidence spoken word to an unsupported alternate',()=>{
  const output=run('本周报告已发送',recognize(['本月报告已发送']));
  assert.equal(output.lines[0].content,'本月报告已发送');
});
test('rejects a mismatched English file despite one shared English phrase',()=>{
  const heard={lines:[{time:0,content:'请在前台办理手续'},{time:4,content:'确认出发时间'},
    {time:9,content:'all set'}, {time:14,content:'车辆已经到站'}]};
  const output=run('All set 请确认\nWait outside 请等候\nCall support 联系支持',heard);
  assert.equal(output.method,'speech');
  assert.equal(output.coverage,0);
  assert.deepEqual(output.lines,heard.lines);
  assert.ok(output.flags.includes('source-script-conflict'));
});
test('rejects a Japanese document against a Han-only transcript',()=>{
  const output=run('駅に着く 到站\n車に乗る 上车\n手続き 办手续',recognize(['我已经在车站安检口','今天需要重新办理手续']));
  assert.equal(output.method,'speech');
  assert.ok(output.flags.includes('source-script-conflict'));
});
test('rejects very sparse accidental matches in unrelated material',()=>{
  const heard=recognize(['登记出入人员','核查门禁记录','关闭所有窗户','服务结束']);
  const output=run('登记库存\n放入纸箱\n分批运输',heard);
  assert.equal(output.method,'speech');
  assert.equal(output.coverage,0);
  assert.ok(output.flags.includes('low-overlap'));
});
test('Cantonese preserves trusted wording and accepts script variants, not Mandarin pinyin',()=>{
  const heard=recognize(['聽日要辦公','裏面有三張枱']);
  const output=run('听日要办公\n里面友三张枱',{...heard,language:'yue'});
  assert.equal(output.lines[1].content,'里面有三张枱');
  assert.ok(output.flags.includes('cantonese-conservative'));
});
test('preserves colloquial Cantonese observations without expanding the source',()=>{
  const output=run('请把文件交给他\n不在门口等候',recognize(['佢唔喺門口','聽日先交文件']));
  assert.ok(output.flags.includes('cantonese-conservative'));
  assert.equal(output.lines.map(l=>l.content).join(''),'佢唔喺門口聽日先交文件');
});
test('short initial fragments are grouped without shifting later onsets',()=>{
  const input={lines:[{time:0,content:'一楼'},{time:.22,content:'会议室'},{time:2.6,content:'已开放'}]};
  for(const source of ['一楼\n会议室\n已开放','']){
    const output=run(source,input);
    assert.deepEqual(output.lines,[{time:0,content:'一楼会议室'},{time:2.6,content:'已开放'}]);
  }
});
test('does not merge across a long recognition gap or add absent words',()=>{
  const input={lines:[{time:1,content:'到达现场'},{time:35,content:'检查结束'}]};
  const output=run('到达现场\n登记访客\n检查结束',input);
  assert.deepEqual(output.lines,input.lines);
});
test('optional silent markers use measured ends and never precede the first observation',()=>{
  const speech={lines:[{time:8,end:10.7,content:'第一项'},{time:20,end:23,content:'第二项'}]};
  const result=align('',speech,clip,120,{markGaps:true});
  assert.deepEqual(result.lines,[{time:8,content:'第一项'},{time:10.7,content:'♪'},
    {time:20,content:'第二项'},{time:23,content:'♪'}]);
  assert.equal(result.coverage,0);
});
test('markers require a measured gap strictly over six seconds',()=>{
  const speech={lines:[{time:0,end:3,content:'First'},{time:9,content:'Second'}]};
  assert.deepEqual(align('',speech,clip,120,{markGaps:true}).lines,[{time:0,content:'First'},{time:9,content:'Second'}]);
});
test('a long within-row speech gap splits at word boundaries',()=>{
  const speech={lines:[{time:0,content:'Wait here'}],words:[{time:0,end:1,content:'Wait'}, {time:22,end:44,content:'here'}]};
  const result=align('',speech,clip,120,{markGaps:true});
  assert.deepEqual(result.lines,[{time:0,content:'Wait'},{time:1,content:'♪'},{time:22,content:'here'}]);
});
