'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {createParty}=require('../server.cjs');
(async()=>{
 const app=createParty({bind:'127.0.0.1',port:0,media:false});
 await app.start();
 const origin='http://127.0.0.1:'+app.server.address().port;
 const {join}=await(await fetch(origin+'/setup')).json();
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--mute-audio']});
 const errors=[];
 const page=async w=>{
  const p=await browser.newPage({viewport:{width:w,height:w>800?720:784}});
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  p.setDefaultTimeout(4800);return p;
 };
 try{
  const h=await page(1280);await h.goto(origin);
  await h.waitForSelector('#launch:enabled');
  assert.equal(await h.locator('#trial').count(),1);
  const phones=[];
  for(const name of ['安安','多多']){
   const p=await page(375);phones.push(p);
   await p.goto(origin+'/join#'+join);await p.fill('#nickname',name);await p.click('#enter');await p.waitForSelector('#identity:not(:empty)');
  }
  await h.waitForFunction(()=>Party.players().length===2);
  const start=async key=>{
   await h.click('[data-pick='+key+']');await h.click('#trial');
   await h.waitForSelector('#back:visible');
   assert.deepEqual(await h.evaluate(()=>Party.players().map(p=>p.team)),[0,0]);
   assert(await h.evaluate(()=>Party.trial()));
   for(const p of phones)await p.waitForFunction(()=>document.getElementById('identity').textContent.includes('试测'));
  };
  const back=async()=>{
   await h.click('#back');await h.waitForSelector('#trial');
   assert.deepEqual(await h.evaluate(()=>Party.players().map(p=>p.team)),[0,1]);
   assert.equal(await h.evaluate(()=>Party.trial()),false);
   assert.match(await phones[1].innerText('#identity'),/蓝队/);
  };
  await start('song');
  const host=op=>h.click('[data-song='+op+']');
  const tap=(n,op)=>phones[n].click('[data-song-phone='+op+']');
  for(let i=0;i<2;i++){
   await Promise.all([0,1].map(j=>tap(j,'ready')));
   await host('start');
   await tap(i,'memorized');
   await phones[1-i].waitForSelector('[data-song-phone=next]');
   await tap(i,'invite');
   await tap(1-i,'listen');
   await tap(1-i,'heard');
   await phones[1-i].waitForSelector('[data-song-phone=heard]',{state:'detached'});
   await h.waitForSelector('[data-song=reveal]');
   assert.equal(await h.locator('.song-source,.song-now').count(),0);
   await host('reveal');await host('yes');
  }
  await h.waitForFunction(()=>songGame.result()?.[0]===2);
  await h.waitForTimeout(220);
  assert(await h.isHidden('#record'));
  await h.evaluate(()=>document.querySelector('#record').click());
  assert.deepEqual(await h.evaluate(()=>JSON.parse(localStorage.getItem('gn-scores')||'[]')),[]);
  await back();
  for(const [name,selector] of [['pen','[data-pen=practice]'],['scenes','[data-scenes]'],['cake','[data-cake=go]'],['convoy','[data-convoy=go]'],['voices','#voices-stage'],['reverse','.rewindPage']]){
   await start(name);await h.waitForSelector(selector);
   assert(await h.evaluate(()=>document.body.scrollWidth<=innerWidth),name);
   if(name==='scenes'){
    await h.click('[data-scenes=start]');
    const answers=['我先走一步','等我回来'];
    for(const [i,p] of phones.entries()){
     await p.fill('#sc-text',answers[i]);
     await p.click('#scenes-pad form button');
    }
    for(const [i,p] of phones.entries()){
     const choice=p.locator('#scenes-pad button[data-scenes]');
     await choice.waitFor();
     assert((await choice.innerText()).includes(answers[1-i]));
     await choice.click();
    }
    await h.waitForSelector('[data-scenes=next]');
    assert.equal(await h.evaluate(()=>scenesGame.standing()),null);
    assert(await h.isHidden('#record'));
   }
   if(name==='convoy'){
    assert.equal(await h.locator('#cvGame .cvCar').count(),2);
    await h.click(selector);
    for(const p of phones) await p.waitForSelector('[data-convoy-stick]');
    assert.equal(await h.evaluate(()=>convoyGame.standing()),null);
   }
   if(name==='cake'){
    assert.equal(await h.locator('.ckTray').count(),1);
    await h.click(selector);
    for(const p of phones) await p.waitForSelector('.cakeRemote');
   }
   await back();
  }
  assert.deepEqual(errors,[]);
  console.log('Two independent phones tested seven trial entrances, roles, control handoff, no score writes and original teams restored.');
 }finally{await browser.close();app.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
