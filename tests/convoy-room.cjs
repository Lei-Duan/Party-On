'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');
const {chromium} = require('playwright');
const {createParty} = require('../server.cjs');

const names = ['冬青','雪松','橙子','可可','铃铛','栗子','姜饼','冰糖'].map(name => '试车·'+name);
const shots = process.env.CONVOY_SHOTS;
let stage = 'checking isolated room configuration';

async function waitForCards(test) {
  const end = Date.now()+12000;
  while (!test()) {
    assert(Date.now()<end, 'Timed out waiting for private cards');
    await delay(25);
  }
}

async function shot(page, name) {
  if (!shots) return;
  // Never export a room invitation or its QR code with the screenshots.
  assert.equal(await page.locator('.pairing:visible, #roomurl:visible').count(),0);
  assert(!/https?:\/\/|[a-f0-9]{32,}/i.test(await page.innerText('body')));
  await page.screenshot({path:path.join(shots,name+'.png')});
}

async function holdRight(group, verify) {
  const touches = await Promise.all(group.map(async ({p}) => {
    const stick = p.locator('[data-convoy-stick]');
    await stick.scrollIntoViewIfNeeded();
    const box = await stick.boundingBox();
    const point = {x:box.x+box.width*.88, y:box.y+box.height*.5};
    return {driver:await p.context().newCDPSession(p), point};
  }));
  try {
    await Promise.all(touches.map(({driver,point}) =>
      driver.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})));
    await verify();
  } finally {
    await Promise.all(touches.map(async ({driver}) => {
      await driver.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await driver.detach();
    }));
  }
}

// Cloud Run retains disconnected seats. Only remove this script's offline test players.
async function clearTestSeats(host) {
  await host.click('#guests');
  const seats = await host.evaluate(() => Party.players());
  assert(seats.every(s => names.includes(s.name) && !s.online));
  for (const {id} of seats) {
    const remove = host.locator('[data-out="'+id+'"]');
    host.once('dialog', d => d.accept());
    await remove.click();
    await remove.waitFor({state:'detached'});
  }
  await host.click('[data-host=close]');
}

async function main() {
  const {CONVOY_QA_URL:url, CONVOY_QA_HOST:key, CONVOY_QA_INVITE:invite} = process.env;
  const online = [url,key,invite].some(v => v!==undefined);
  if (online) {
    // A second host takes over a room. Never allow a generic live service URL.
    assert(/^https:\/\/convoy-qa-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.run\.app\/?$/.test(url));
    assert(/^[a-f0-9]{64}$/.test(key) && /^[a-f0-9]{36}$/.test(invite));
  }
  const room = online ? null : createParty({bind:'127.0.0.1',port:0,media:false});
  let browser;
  try {
    if (shots) await fs.mkdir(shots,{recursive:true});
    await room?.start();
    const origin = online ? new URL(url).origin : 'http://127.0.0.1:'+room.server.address().port;
    stage = 'opening Chromium';
    browser = await chromium.launch({executablePath:process.env.BROWSER_PATH,headless:true,
      args:['--mute-audio','--disable-background-timer-throttling','--disable-renderer-backgrounding',
        '--disable-backgrounding-occluded-windows']});
    let errors = 0;
    async function page(phone) {
      const p = await browser.newPage({hasTouch:phone,isMobile:phone,
        viewport:phone ? {width:390,height:844} : {width:1440,height:900}});
      p.setDefaultTimeout(15000);
      p.on('pageerror', () => errors++);
      await p.route('**/*', r => new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
      return p;
    }
    stage = 'authenticating the isolated host';
    const host = await page(false);
    if (online) {
      const response = await host.request.post(origin+'/claim',{maxRedirects:0,
        headers:{Origin:origin,Authorization:'Bearer '+key}});
      assert.equal(response.status(),204);
    }
    const setup = await host.request.get(origin+'/setup',{maxRedirects:0});
    const {join,cloud} = await setup.json();
    assert(cloud===online && (!online || join===invite));
    await host.goto(origin+(online?'/host':'/'));
    await host.waitForSelector('#launch:enabled');
    if (online) await clearTestSeats(host);

    stage = 'joining eight independent phones';
    const seats = await Promise.all(names.map(async name => {
      const p = await page(true);
      const seat = {p};
      p.on('websocket', socket => socket.on('framereceived', ({payload}) => {
        const m = JSON.parse(payload);
        if (m.type==='card') seat.card = m.data;
      }));
      await p.goto(origin+'/join#'+join);
      await p.fill('#nickname',name);
      await p.tap('#enter');
      await p.waitForSelector('#identity:not(:empty)');
      seat.team = await p.evaluate(() => Party.me().team);
      return seat;
    }));
    await host.waitForFunction(() => Party.players().filter(s => s.online).length===8);
    stage = 'launching level one with four cars on each side';
    await host.click('[data-size="8"]');
    await host.click('[data-pick=convoy]');
    await host.click('#launch');
    await host.waitForSelector('#cvGame [data-convoy=go]:enabled');
    await host.click('#cvGame [data-convoy=go]');
    await waitForCards(() => seats.every(s => s.card?.active && s.card.phase==='running'));
    await host.evaluate(() => window.scrollTo(0,0));
    const board = team => host.locator('#cvGame [data-cv-team="'+team+'"]');
    // Join order is deliberately concurrent. Use private seat assignments to pick the drivers.
    const [red,blue] = [0,1].map(team => seats.filter(s => s.team===team)
      .sort((a,b) => a.card.seat-b.card.seat));
    for (const [team,group] of [red,blue].entries()) {
      assert.deepEqual(group.map(s => s.card.seat),[1,2,3,4]);
      assert(group.every(({card:c}) => c.team===team && c.n===4 && c.done===0 && c.token));
      assert.equal(await board(team).locator('.cvCar').count(),4);
    }
    const standing = () => host.evaluate(() => convoyGame.standing());
    const unfinished = async () => {
      assert.deepEqual(await standing(),{rounds:0,raw:[0,0],early:true});
      assert(await host.isDisabled('#record'));
    };
    const arrived = (group,n) => group.every(({card:c},i) =>
      c.done===n && c.finished===(i<n) && c.active===(i>=n));

    stage = 'holding red seats 1–3 through the gates';
    await holdRight(red.slice(0,3),async () => {
      if (shots) {
        await delay(600);
        await Promise.all([shot(host,'convoy-race'),shot(red[2].p,'convoy-phone')]);
      }
      await waitForCards(() => arrived(red,3));
    });
    assert(arrived(blue,0));
    await unfinished();
    stage = 'checking blue 4/4 while red still needs the last driver';
    await holdRight(blue,() => waitForCards(() => arrived(blue,4)));
    assert(arrived(red,3));
    await board(0).locator('.cvProgress').filter({hasText:/3\s*\/\s*4/}).waitFor();
    await board(1).locator('.cvProgress').filter({hasText:/4\s*\/\s*4/}).waitFor();
    await red[3].p.locator('[data-convoy-stick]:visible').waitFor();
    await blue[3].p.locator('[data-convoy-stick]').waitFor({state:'hidden'});
    await unfinished();
    await shot(host,'convoy-blue-first');

    stage = 'finishing red seat 4 and checking the round score';
    await holdRight([red[3]],() => host.waitForSelector('#cvGame [data-convoy=next]:enabled'));
    assert.deepEqual(await standing(),{rounds:1,raw:[2,3],early:true});
    await host.waitForSelector('#record:enabled');
    await shot(host,'convoy-result');
    stage = 'checking settlement on the leaderboard';
    await host.click('#record');
    await host.click('[data-winner=blue]');
    await host.locator('#sheet[open] .boardNote').filter({hasText:'一个都不能少'}).waitFor();
    assert.match(await host.innerText('#ranks'),/★\s*0\s*:\s*1/);
    const scores = await host.evaluate(() => JSON.parse(localStorage.getItem('gn-scores'))
      .map(({title,raw,pts,rounds}) => ({title,raw,pts,rounds})));
    assert.deepEqual(scores,[{title:'一个都不能少',raw:[2,3],pts:[0,1],rounds:1}]);
    await shot(host,'convoy-leaderboard');
    if (online) {
      stage = 'clearing the eight QA seats';
      await host.click('[data-host=close]');
      await Promise.all(seats.map(s => s.p.close()));
      await host.waitForFunction(() => Party.players().every(s => !s.online));
      await clearTestSeats(host);
    }
    stage = 'checking for page errors';
    assert.equal(errors,0);
    console.log('PASS Convoy: 8 touch phones, red 3/4, blue first, red last, round 2:3, leaderboard 4:6.');
  } finally {
    try { await browser?.close(); } finally { room?.close(); }
  }
}

main().catch(err => {
  // Playwright exceptions may contain invitation fragments, headers or signed URLs.
  const line = err.stack?.match(/convoy-room\.cjs:(\d+)/)?.[1];
  console.error('Convoy failed while '+stage+(line?' (line '+line+')':''));
  process.exitCode = 1;
});
