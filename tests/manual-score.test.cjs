'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createParty}=require('../server.cjs');

test('GM manual totals persist, settle once across all seven games and stay out of trials',async t=>{
  const room=createParty({port:0,bind:'127.0.0.1',media:false});
  await room.start();
  t.after(()=>room.close());
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>d.accept());
  page.setDefaultTimeout(4500);
  await page.goto('http://127.0.0.1:'+room.server.address().port);
  const scores=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('gn-scores')||'[]'));
  const launch=async(game,size=8)=>{
    await page.waitForSelector('#launch:enabled');
    await page.click('[data-size="'+size+'"]');
    await page.click('[data-pick="'+game+'"]');
    await page.click('#launch');
    await page.waitForSelector('#back:visible');
  };
  const save=async()=>{
    await page.click('#manual');
    await page.fill('#redScore','3');
    await page.fill('#blueScore','1');
    await page.click('#saveManual');
    await page.waitForSelector('#sheet[open]',{state:'hidden'});
  };
  let count=0;
  const checkPayout=async()=>{
    await page.waitForSelector('#sheet[open] .scoreline');
    const rows=await scores();
    assert.equal(rows.length,++count);
    assert.deepEqual(rows.at(-1).raw,[3,1]);
    assert.deepEqual(rows.at(-1).pts,[7.5,2.5]);
    assert.equal(await page.locator('[data-settle]').count(),0);
    await page.click('[data-host=close]');
  };

  for(const game of ['song','voices','pen','cake','scenes','reverse','convoy']){
    await launch(game);
    await save();
    assert.equal((await scores()).length,count,game+' should only stage the edit');
    await page.click('#manual');
    assert.equal(await page.inputValue('#redScore'),'3');
    assert.equal(await page.inputValue('#blueScore'),'1');
    await page.click('#settleManual');
    await checkPayout();
  }
  await launch('reverse');
  await save();
  await page.reload();
  await page.waitForSelector('#launch:enabled');
  await page.click('#ranks');
  await page.click('[data-settle]');
  await checkPayout();

  await launch('reverse',2);
  await page.waitForSelector('.rewindPage');
  assert(await page.isHidden('#manual'));
  assert.equal((await scores()).length,count);
  assert.deepEqual(errors,[]);
});
