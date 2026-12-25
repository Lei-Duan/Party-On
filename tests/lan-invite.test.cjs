'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createParty}=require('../server.cjs');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

test('local clip tickets use the same LAN host that the player joined after roaming',()=>{
  const source=fs.readFileSync(path.join(__dirname,'../public/song-phone.js'),'utf8');
  const url='http://192.168.1.8:50000/clip/'+'f'.repeat(48);
  const resolve=(track,protocol='http:')=>vm.runInNewContext(source+'\nlocalClipURL(track)',{
    location:{protocol,hostname:'192.168.0.9'},track,URL
  });
  assert.equal(resolve(url),url.replace('192.168.1.8','192.168.0.9'));
  assert.equal(resolve(url,'https:'),url);
  for(const other of ['https://storage.example/music?signed=1','http://example.test/other','/audio.m4a'])assert.equal(resolve(other),other);
});

test('reopening an invite and leaving it open both refresh LAN addresses while retaining the room',async t=>{
  const app=createParty({bind:'127.0.0.1',port:0,media:false});
  await app.start();
  t.after(()=>app.close());
  const origin='http://127.0.0.1:'+app.server.address().port;
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
  t.after(()=>browser.close());
  const host=await browser.newPage();
  host.setDefaultTimeout(6500);
  let ip='192.168.1.8',requests=0;
  const setup=await(await fetch(origin+'/setup')).json();
  await host.route('**/setup',route=>{
    requests++;
    const codes=[{...setup.codes[0],link:setup.codes[0].link.replace('127.0.0.1',ip)}];
    return route.fulfill({json:{...setup,localOnly:ip==='127.0.0.1',codes}});
  });
  await host.goto(origin);
  await host.waitForSelector('#launch:enabled');
  const waitIP=addr=>host.waitForFunction(ip=>document.querySelector('#roomurl')?.value.includes(ip),addr);
  ip='192.168.0.9';
  await host.click('#guests');
  await waitIP(ip);
  assert((await host.inputValue('#roomurl')).endsWith('#'+setup.join));
  ip='10.0.1.3';
  await waitIP(ip);
  ip='127.0.0.1';
  await host.evaluate(()=>window.dispatchEvent(new Event('online')));
  await host.waitForFunction(()=>!document.querySelector('#roomurl')&&!document.querySelector('.pairing img'));
  ip='10.0.1.4';
  await host.evaluate(()=>window.dispatchEvent(new Event('online')));
  await waitIP(ip);
  assert(requests>=5);
  await host.click('[data-host=close]');
  assert(await host.isEnabled('#launch'));
});
