'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {createParty} = require('../server.cjs');

(async () => {
  const party = createParty({port:0, bind:'127.0.0.1', media:false});
  await party.start();
  let browser;
  try {
    const origin = 'http://127.0.0.1:' + party.server.address().port;
    browser = await chromium.launch({executablePath:process.env.BROWSER_PATH});
    const page = await browser.newPage({viewport:{width:1360,height:820}});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('dialog', d => d.accept());
    page.setDefaultTimeout(4500);
    await page.clock.install();
    await page.goto(origin);
    await page.waitForSelector('#launch:enabled');

    const scores = () => page.evaluate(() => JSON.parse(localStorage.getItem('gn-scores') || '[]'));
    const press = selector => page.locator(selector).evaluate(b => b.click());
    const settle = page.locator('#record');
    const close = () => press('[data-host=close]');
    async function launch(size) {
      await press('[data-size="'+size+'"]');
      await press('[data-pick=reverse]');
      await press('#launch');
      await page.waitForSelector('.rewindPage');
      await page.clock.runFor(250);
    }
    async function answer(elapsed) {
      for (const key of ['expose','hideWord','go']) await press('[data-a='+key+']');
      // Skip the three-second preview and a controlled part of the eight-second answer clock.
      await page.clock.fastForward(3000 + elapsed);
      await press('[data-a=stop]');
      await press('[data-a=correct]');
      await page.clock.runFor(250);
    }

    for (let session=1; session<=2; session++) {
      await launch(4);
      await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()+250)));
      assert.equal((await settle.innerText()).trim(),'结束并入榜');
      assert(await settle.isVisible() && await settle.isDisabled(),'zero rounds cannot be settled');
      await answer(1000);
      assert.match(await page.innerText('.scorecards'),/红队\s*5/);
      assert(await settle.isDisabled(),'both sides must play before the first settlement');
      assert.equal((await scores()).length,session-1);
      await answer(6500);
      assert.match(await page.innerText('.scorecards'),/蓝队\s*4/);
      assert(await settle.isEnabled(),'settlement is available after one matched pair');
      await page.clock.resume();
      await settle.click();
      if(session===1){
        await page.waitForSelector('#sheet[open] [data-winner=red]');
        await close();
        assert.deepEqual(await scores(),[],'dismissing the decision must not record a winner');
        assert(await settle.isEnabled(),'GM can resume the same short game');
        assert.match(await page.innerText('.rewindPage .scorecards'),/红队\s*5.*蓝队\s*4/s);
        await settle.click();
      }
      await page.click('[data-winner=red]');
      await page.waitForSelector('#launch:enabled');
      await page.waitForSelector('#sheet[open]');
      const sheet = await page.innerText('#sheet');
      assert.match(sheet,/今晚总榜/);
      await page.locator('#sheet .boardNote').filter({hasText:'嘴巴倒带机'}).waitFor();
      const ledger = await scores();
      assert.equal(ledger.length,session);
      for (const row of ledger) {
        assert.equal(row.title,'嘴巴倒带机');
        assert.equal(row.rounds,1);
        assert.deepEqual(row.raw,[5,4]);
        assert.deepEqual(row.pts,[1,0]);
      }
      if (session===2 && process.env.SCORE_SHOTS) await page.screenshot({path:process.env.SCORE_SHOTS});
      await close();
    }
    const saved = await scores();
    await page.reload();
    await page.waitForSelector('#launch:enabled');
    assert.deepEqual(await scores(),saved);
    assert.match(await page.innerText('#ranks'),/★\s*2\s*:\s*0/);
    await launch(2);
    assert(await settle.isHidden(),'trial must not expose a team settlement');
    await press('#back');
    await page.waitForSelector('#launch:enabled');
    await press('#ranks');
    await press('[data-host=solo]');
    await page.fill('#soloName','圣诞队长');
    await press('[data-host=addName]');
    await press('[data-star="1"]');
    assert.deepEqual(await scores(),saved);
    await press('[data-host=ranks]');
    const manage=page.locator('#sheet details:not([open]):has([data-host=clear]) > summary');
    if(await manage.count())await manage.click();
    await page.click('[data-host=clear]');
    assert.deepEqual(await scores(),[]);
    await page.reload();
    await page.waitForSelector('#launch:enabled');
    assert.deepEqual(await scores(),[]);
    await press('#ranks');
    await press('[data-host=solo]');
    assert.match(await page.innerText('.individual'),/圣诞队长.*1/s);
    await close();
    await launch(4);
    await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()+250)));
    await answer(1000);
    await answer(6500);
    await answer(1000);
    await page.clock.resume();
    await page.reload();
    await page.waitForSelector('#launch:enabled');
    assert.match(await page.innerText('#ranks'),/1 场待入榜/);
    await press('#ranks');
    assert.equal((await page.innerText('[data-settle]')).trim(),'结束并入榜');
    await page.click('[data-settle]');
    await page.click('[data-winner=none]');
    assert.equal(await page.locator('[data-settle]').count(),0);
    assert.deepEqual((await scores())[0].pts,[0,0]);
    assert.equal((await scores()).length,1);
    assert.deepEqual((await scores())[0].raw,[5,4],'ignore unmatched turn after recovery');
    await close();
    await launch(4);
    await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+250)));
    await answer(1000);
    await press('#manual');
    assert.equal(await page.inputValue('#redScore'),'5','show the unpaired live score');
    assert.equal(await page.inputValue('#blueScore'),'0');
    await press('[data-field=redScore][data-step="-1"]');
    await press('[data-field=blueScore][data-step="1"]');
    await press('#saveManual');
    assert.match(await page.innerText('.rewindPage .scorecards'),/红队\s*4.*蓝队\s*1/s);
    await answer(6500);
    await press('#manual');
    assert.equal(await page.inputValue('#redScore'),'4');
    assert.equal(await page.inputValue('#blueScore'),'5','count new automatic points once');
    await press('#saveManual');
    await page.clock.resume();
    await settle.click();
    await page.click('[data-winner=blue]');
    await page.waitForSelector('#launch:enabled');
    assert.equal((await scores()).length,2);
    assert.deepEqual((await scores()).at(-1).raw,[4,5]);
    assert.deepEqual((await scores()).at(-1).pts,[0,1]);
    assert.deepEqual(errors,[]);
    console.log('Settlement: fair pair, team stars, automatic standings, repeated games, persistence, trials and independent personal stars passed.');
  } finally {
    await browser?.close();
    party.close();
  }
})().catch(e => {console.error(e);process.exitCode=1});
