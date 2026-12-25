'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createParty}=require('../server.cjs');
const {chromium}=require('playwright');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createStore}=require('../storage.cjs');
function temp(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'party-catalog-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('a small or empty library never draws from a second directory',async t=>{
  const dir=temp(t),other=temp(t);
  const write=(base,id,blob)=>{
    fs.writeFileSync(path.join(base,blob+'.m4a'),'inert test bytes');
    fs.writeFileSync(path.join(base,'manifest.json'),JSON.stringify([{id,blob}]));
    fs.writeFileSync(path.join(base,'inventory.json'),JSON.stringify({entries:[{id}]}));
  };
  write(other,'unrelated','a'.repeat(32));
  const store=createStore(dir,other);
  await store.start('127.0.0.1');
  t.after(()=>store.close());
  assert.deepEqual(store.catalog('127.0.0.1'),[]);
  assert.deepEqual(store.inventory().entries,[]);
  write(dir,'chosen','b'.repeat(32));
  assert.deepEqual(store.catalog('127.0.0.1').map(track=>track.id),['chosen']);
  assert.deepEqual(store.inventory().entries,[{id:'chosen'}]);
});

test('an empty installation keeps the song entrance and offers library setup or another game',async t=>{
  const app=createParty({port:0,bind:'127.0.0.1',mediaDir:temp(t)});
  await app.start();t.after(()=>app.close());
  const root='http://127.0.0.1:'+app.server.address().port;
  assert.deepEqual(await (await fetch(root+'/library')).json(),[]);
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
  t.after(()=>browser.close());
  const page=await browser.newPage();page.setDefaultTimeout(4500);
  await page.goto(root);
  await page.waitForSelector('#launch:enabled');
  assert.equal(await page.innerText('.headline h1'),'A 歌 B 调 2.0');
  await page.click('#launch');
  await page.waitForSelector('#song-host');
  const panel=page.locator('#song-host');
  assert.match(await panel.innerText(),/可播放歌曲不足/);
  assert.doesNotMatch(await panel.innerText(),/内置|模拟|无声|试跑/);
  assert.equal(await panel.locator('a[href="ready.html"]').count(),1);
  page.once('dialog',dialog=>dialog.accept());
  await page.click('#back');
  await page.click('[data-pick=cake]');
  await page.click('#launch');
  await page.waitForSelector('[data-cake=practice]');
});

test('inventory keeps the import state of the personal library',t=>{
  const dir=temp(t);
  const info={stopped:false,entries:[{id:'GN001',status:'missing'}]};
  fs.writeFileSync(path.join(dir,'inventory.json'),JSON.stringify(info));
  const store=createStore(dir);
  assert.deepEqual(store.inventory(),info);
});
