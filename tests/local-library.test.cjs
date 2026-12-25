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

test('a broken catalog leaves the lobby usable and can recover without replacing the host',async t=>{
  const dir=temp(t),manifest=path.join(dir,'manifest.json');
  fs.writeFileSync(manifest,'[');
  const app=createParty({port:0,bind:'127.0.0.1',mediaDir:dir});
  await app.start();t.after(()=>app.close());
  const root='http://127.0.0.1:'+app.server.address().port;
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
  t.after(()=>browser.close());
  const page=await browser.newPage();page.setDefaultTimeout(3500);
  const failure=page.waitForResponse(r=>new URL(r.url()).pathname==='/library');
  await page.goto(root);
  assert.equal((await failure).ok(),false);
  await page.waitForSelector('#launch:enabled');
  await page.click('[data-pick=reverse]');
  assert.match(await page.innerText('.under a'),/曲库.*失败/);
  await page.click('#launch');
  await page.waitForSelector('.rewindPage');
  page.once('dialog',d=>d.accept());
  await page.click('#back');
  await page.click('[data-pick=song]');
  fs.writeFileSync(manifest,'[]');
  await page.click('#launch');
  await page.waitForSelector('#song-host');
  assert.match(await page.innerText('#song-host'),/可播放歌曲不足/);
  page.once('dialog',d=>d.accept());
  await page.click('#back');
  await page.waitForSelector('.under a');
  assert.match(await page.innerText('.under a'),/派对曲库.*0 首/);
});

test('slow initial catalog reads cannot block setup or replace a later refresh',async t=>{
  const app=createParty({port:0,bind:'127.0.0.1',mediaDir:temp(t)});
  await app.start();t.after(()=>app.close());
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
  t.after(()=>browser.close());
  const page=await browser.newPage();page.setDefaultTimeout(3500);
  const first=Promise.withResolvers();
  await page.route('**/library?*',route=>first.resolve(route),{times:1});
  const started=page.waitForRequest(r=>new URL(r.url()).pathname==='/library');
  await page.goto('http://127.0.0.1:'+app.server.address().port);
  await started;
  await page.waitForSelector('#launch:enabled');
  await page.evaluate(()=>Party.refresh());
  const delivered=page.waitForResponse(r=>new URL(r.url()).pathname==='/library');
  await (await first.promise).fulfill({json:[{id:'stale'}]});
  await (await delivered).finished();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  assert.deepEqual(await page.evaluate(()=>Party.catalog()),[]);
  assert.match(await page.innerText('.under a'),/派对曲库.*0 首/);
});

test('an empty file cannot count as playable until it contains data',async t=>{
  const dir=temp(t),blob='b'.repeat(32),file=path.join(dir,blob+'.m4a');
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify([{id:'new',blob}]));
  fs.writeFileSync(file,'');
  const store=createStore(dir);
  await store.start('127.0.0.1');t.after(()=>store.close());
  assert.deepEqual(store.catalog('127.0.0.1').map(x=>x.id),[]);
  fs.writeFileSync(file,'nonempty fixture');
  assert.deepEqual(store.catalog('127.0.0.1').map(x=>x.id),['new']);
});
