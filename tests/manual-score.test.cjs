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
    assert.equal((await page.innerText('#manual')).trim(),'改分');
    await page.click('#manual');
    assert.equal((await page.innerText('#settleManual')).trim(),'结束并入榜');
    await page.fill('#redScore','3');
    await page.fill('#blueScore','1');
    await page.click('#saveManual');
    await page.waitForSelector('#sheet[open]',{state:'hidden'});
  };
  let count=0;
  const choose=async winner=>{
    const before=await scores();
    const options=page.locator('#sheet[open] [data-winner]:visible');
    assert.deepEqual((await options.evaluateAll(list=>list.map(el=>el.dataset.winner))).sort(),['blue','none','red']);
    await page.click('[data-winner='+winner+']');
    assert.equal((await scores()).length,before.length+1);
  };
  const checkPayout=async winner=>{
    assert.equal((await scores()).length,count,'only an explicit choice ends a short session');
    await choose(winner);
    await page.waitForSelector('#sheet[open] .scorecards');
    assert(await page.isHidden('#sheet .scoreline'),'the board opens with history collapsed');
    const rows=await scores();
    assert.equal(rows.length,++count);
    assert.equal(new Set(rows.map(row=>row.id)).size,count,'each session is credited once');
    await page.locator('#sheet .boardNote').filter({hasText:rows.at(-1).title}).waitFor();
    assert.deepEqual(rows.at(-1).raw,[3,1]);
    assert.deepEqual(rows.at(-1).pts,{red:[1,0],blue:[0,1],none:[0,0]}[winner]);
    assert.equal(await page.locator('[data-settle]').count(),0);
    await page.click('[data-host=close]');
  };

  for(const game of ['song','voices','pen','cake','scenes','reverse','convoy']){
    await launch(game);
    assert(await page.isDisabled('#record'),'an untouched game cannot be ended for a star');
    await save();
    assert(await page.isEnabled('#record'));
    assert((await page.innerText('#settleHint')).trim());
    if(game==='voices'){
      await page.click('#ranks');
      assert.equal(await page.locator('#sheet [data-settle], #sheet [data-host=record]').count(),0,'no duplicate action for the live game');
      await page.click('[data-host=close]');
    }
    assert.equal((await scores()).length,count,game+' should only stage the edit');
    await page.click('#manual');
    assert.equal(await page.inputValue('#redScore'),'3');
    assert.equal(await page.inputValue('#blueScore'),'1');
    await page.click('#settleManual');
    // A GM may override the raw lead, or end without a star for either team.
    await checkPayout(game==='pen'?'blue':game==='cake'?'none':'red');
  }
  await launch('reverse');
  await save();
  await page.reload();
  await page.waitForSelector('#launch:enabled');
  await page.click('#ranks');
  await page.click('[data-settle]');
  await checkPayout('red');

  // Undo reopens exactly one draft. Correct it, publish again and verify after reload.
  await page.click('#ranks');
  const history=page.locator('#sheet details:has(.scoreline) > summary');
  await history.click();
  assert.equal(await page.locator('#sheet .scoreline:visible').count(),count);
  const paid=await scores();
  await page.click('[data-host=undo]');
  assert.deepEqual(await scores(),paid.slice(0,-1));
  assert.equal(await page.locator('[data-settle]').count(),1);
  await page.click('[data-edit]');
  assert.equal(await page.inputValue('#redScore'),'3');
  assert.equal(await page.inputValue('#blueScore'),'1');
  await page.fill('#redScore','1');
  await page.fill('#blueScore','3');
  await page.click('#settleManual');
  await choose('blue');
  await page.waitForSelector('#sheet[open] .scorecards');
  assert.equal(await page.locator('[data-settle]').count(),0);
  await page.reload();
  await page.waitForSelector('#launch:enabled');
  const corrected=await scores();
  assert.equal(corrected.length,count);
  assert.deepEqual(corrected.slice(0,-1),paid.slice(0,-1));
  assert.equal(corrected.at(-1).title,paid.at(-1).title);
  assert.deepEqual(corrected.at(-1).raw,[1,3]);
  assert.deepEqual(corrected.at(-1).pts,[0,1]);
  assert.match(await page.innerText('#ranks'),/★\s*5\s*:\s*2/);

  await launch('reverse',2);
  await page.waitForSelector('.rewindPage');
  assert(await page.isHidden('#manual'));
  assert.equal((await scores()).length,count);
  assert.deepEqual(errors,[]);
});
