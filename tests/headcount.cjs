'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {createParty}=require('../server.cjs');
const path=require('node:path');
(async()=>{
 const app=createParty({bind:'127.0.0.1',port:0,media:false});
 await app.start();
 const origin='http://127.0.0.1:'+app.server.address().port;
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--mute-audio']});
 const errors=[];
 const page=async (width,height)=>{
   const p=await browser.newPage({viewport:{width,height},hasTouch:width<500});
   p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
   p.setDefaultTimeout(4500);return p;
 };
 try{
  const h=await page(1360,850);await h.goto(origin);
  await h.waitForSelector('#launch:enabled');
  const choose=async count=>h.click('[data-size="'+count+'"]');
  const play=async key=>{
    await h.click('[data-pick="'+key+'"]');await h.click('#launch');
    await h.waitForSelector('#back:visible');
    assert(await h.evaluate(()=>document.body.scrollWidth<=innerWidth),key);
  };
  const back=async()=>{await h.click('#back');await h.waitForSelector('#launch:enabled')};
  const shot=async name=>{if(process.env.PARTY_SHOTS)await h.screenshot({path:path.join(process.env.PARTY_SHOTS,name+'.png')})};
  assert.equal(await h.locator('[data-size]').count(),14);
  await choose(14);await h.reload();await h.waitForSelector('#launch:enabled');
  assert.equal(await h.evaluate(()=>Party.headcount()),14);
  await h.click('[data-pick=voices]');await shot('人数设置');
  for(const width of [320,390,768,1280,1360]){
    await h.setViewportSize({width,height:850});
    assert(await h.evaluate(()=>document.body.scrollWidth<=innerWidth),'lobby '+width);
  }
  for(const n of [4,5,6,7,8,9,10,11,12,13,14]){
    await choose(n);await play('voices');
    const rounds=Math.max(3,Math.ceil(n/2));
    assert.equal(await h.locator('.vc-card').count(),Math.min(4,n-2));
    assert((await h.innerText('#voices-stage')).includes('四字成语'));
    assert((await h.innerText('#voices-stage')).includes('/ '+rounds+' 题'));
    await h.click('[data-voices=show]');
    const cards=await h.locator('.vc-card strong').allTextContents();
    assert.deepEqual(cards.map(x=>[...x].length),n===4?[2,2]:n===5?[2,1,1]:[1,1,1,1]);
    if(n===8)await shot('四人齐喊');
    await back();await play('reverse');
    assert((await h.innerText('.timerboard')).includes('共 '+(2*rounds)+' 题'));
    if(n===8){
      const act=key=>h.click('[data-a='+key+']');
      await act('expose');await act('hideWord');await act('go');
      assert(await h.isDisabled('#stopper'));
      await h.waitForTimeout(450);await shot('看原句');
      await h.waitForSelector('#stopper:enabled');
      assert((await h.innerText('.timerboard')).includes('请倒着念'));
      await shot('倒念计时');await act('stop');await act('correct');
      assert.match(await h.innerText('.scorecards'),/红队\s*5/);
    }
    await back();
  }
  const {join}=await(await fetch(origin+'/setup')).json();
  const phones=[];
  for(let i=0;i<14;i++){
    const p=await page(375,790);phones.push(p);await p.goto(origin+'/join#'+join);
    await p.fill('#nickname','来客'+(i+1));await p.click('#enter');await p.waitForSelector('#identity:not(:empty)');
  }
  await h.waitForFunction(()=>Party.players().length===14);
  await h.click('#guests');
  const teams=h.locator('[data-team]');
  assert.equal(await teams.count(),14);
  assert.match(await h.innerText('.guests h3'),/14 . 14/);
  await teams.first().click();
  assert.equal(await teams.first().getAttribute('aria-pressed'),'true');
  await teams.first().click();
  assert.equal(await teams.first().getAttribute('aria-pressed'),'false');
  await teams.first().click();await teams.nth(1).click();
  await h.waitForFunction(()=>Party.players()[0].team===1&&Party.players()[1].team===0);
  await teams.first().click();await teams.nth(1).click();
  await h.waitForFunction(()=>Party.players()[0].team===0&&Party.players()[1].team===1);
  await h.keyboard.press('Escape');
  for(const n of [2,3,4,5,6,7,8,9,10,11,12,13,14]){
   await choose(n);
   for(const key of ['song','pen','scenes','cake','convoy']){
    await play(key);
    const trial=n<4,expected=trial?2:n;
    assert.equal(await h.evaluate(()=>Party.trial()),trial);
    assert.equal(await h.evaluate(()=>Party.players().length),expected);
    if(n<14)await phones[13].waitForFunction(()=>document.querySelector('#identity').textContent.includes('旁观'));
    if(key==='convoy'){
      const fleet=trial?2:Math.min(7,Math.floor(n/2));
      assert.equal(await h.locator('#cvGame .cvCar').count(),fleet*(trial?1:2));
      assert(await h.isEnabled('[data-convoy=go]'));
    }
    if(key==='cake'){
      assert.equal(await h.locator('.ckTray').count(),trial?1:2);
      assert.equal(await h.locator('.ckSeat').count(),expected);
      assert.equal(await h.locator('.ckVacant').count(),0);
    }
    if(key==='song'){
      const red=await h.evaluate(()=>Party.players().filter(p=>p.online && p.team===0).length);
      assert.equal(await h.locator('.song-seat:not(.song-empty)').count(),red);
      assert.doesNotMatch(await h.innerText('#song-host'),/本题轮空/);
    }
    if(key==='pen')assert(await h.isEnabled('[data-pen=practice]'));
    if(key==='scenes')assert(await h.isEnabled('[data-scenes]'));
    await back();
    await h.waitForFunction(()=>Party.players().length===14);
   }
  }
  assert.deepEqual(errors,[]);
  console.log('Headcount persisted. Tested 4–14 offline, two/three-person trials, fourteen connected phones, live roles, observer isolation and return across all seven games.');
 }finally{await browser.close();app.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
