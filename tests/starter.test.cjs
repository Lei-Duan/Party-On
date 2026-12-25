'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createParty}=require('../server.cjs');
const {chromium}=require('playwright');
test('fresh install has real tracks, timed words and an audible relay as the first game',async t=>{
  const app=createParty({port:0,bind:'127.0.0.1'});
  await app.start();t.after(()=>app.close());
  const root='http://127.0.0.1:'+app.server.address().port;
  const lib=await (await fetch(root+'/library')).json();
  assert.ok(lib.length>=24,'at least 20 choices and four lounge songs');
  assert.equal(new Set(lib.map(t=>t.title)).size,lib.length);
  const info=await (await fetch(root+'/inventory')).json();
  for(const track of lib){
    assert.ok(info.entries.some(item=>item.id===track.id && item.title===track.title));
    assert.ok(track.lines.length>=3 && track.duration>=30 && track.duration<=60);
    assert.ok(track.lines.every((line,i)=>line.content && line.time>=0 && line.time<track.duration && (!i||track.lines[i-1].time<line.time)));
    const response=await fetch(track.url,{headers:{Range:'bytes=0-31'}});
    assert.equal(response.status,206);
    assert.equal(Buffer.from(await response.arrayBuffer()).subarray(4,8).toString(),'ftyp');
  }
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
  t.after(()=>browser.close());
  const page=await browser.newPage();page.setDefaultTimeout(4500);
  await page.goto(root);
  await page.waitForSelector('#launch:enabled');
  assert.equal(await page.innerText('.headline h1'),'A 歌 B 调 2.0');
  await page.click('#launch');
  await page.waitForSelector('#song-host');
  assert.doesNotMatch(await page.innerText('#song-host'),/模拟|无声|试跑/);
});

test('inventory keeps the import state of the personal library',t=>{
  const fs=require('node:fs'),path=require('node:path');
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'party-user-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const info={stopped:false,entries:[{id:'GN001',status:'missing'}]};
  fs.writeFileSync(path.join(dir,'inventory.json'),JSON.stringify(info));
  const store=require('../storage.cjs').createStore(dir);
  assert.deepEqual(store.inventory(),info);
});
