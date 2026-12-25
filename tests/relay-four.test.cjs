'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');

test('Four-seat relays only need the active pair online and keep the answer private through judging',async t=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 page.setDefaultTimeout(3000);
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.setContent('<main id="stage"></main>');
 await page.evaluate(()=>{
  const people=Array.from({length:8},(_,i)=>({id:'p'+i,team:i<4?0:1,name:'Player '+i,online:true}));
  const tracks=people.map((p,i)=>({id:i,title:'Title-'+i,artist:'Artist-'+i,duration:40,lines:[{time:0,content:'Line-'+i}]}));
  window.cards={};
  window.historyBySeat=[];
  window.Party={players:()=>people,catalog:()=>tracks,url:i=>'/fixture/'+i,esc:String,
   send:(id,card)=>{cards[id]=card;historyBySeat.push({id,card})}};
  window.connect=(id,online)=>{people.find(p=>p.id===id).online=online;songGame.roster()};
  window.op=(id,op,extra={})=>songGame.input(id,{op,token:cards[id].token,...extra});
  window.play=id=>op(id,'time',{time:1,playing:true});
 });
 await page.addScriptTag({path:path.resolve(__dirname,'../public/song.js')});
 await page.evaluate(()=>{document.querySelector('#stage').innerHTML=songGame.html();songGame.start()});
 const host=op=>page.click('[data-song='+op+']');
 const card=id=>page.evaluate(id=>cards[id],id);
 const online=(id,value)=>page.evaluate(([id,value])=>connect(id,value),[id,value]);
 const standing=()=>page.evaluate(()=>songGame.standing());
 for(const team of [['p0','p1','p2','p3'],['p4','p5','p6','p7']]){
  const first=team[0],last=team[3],red=first==='p0';
  await page.evaluate(ids=>{historyBySeat.length=0;ids.forEach(id=>op(id,'ready'))},team);
  await host('start');
  const original=await card(first);
  assert.equal(original.mode,'memory');
  assert.equal(await page.locator('[data-song=cover]').innerText(),'显示原曲');
  const covered=async()=>{
   const text=await page.innerText('#stage');
   assert(!text.includes(original.track.title)&&!text.includes(original.track.lines[0].content));
  };
  await covered();
  await page.evaluate(id=>{play(id);op(id,'memorized')},first);
  const sung=[];
  for(let i=0;i<3;i++){
   const from=team[i],to=team[i+1];
   if(red&&i===1)await online(first,false);
   if(!red&&i===0)await online(last,false);
   await page.evaluate(id=>op(id,'invite'),from);
   assert.equal((await card(from)).invited,false,'invitation needs playback');
   await page.evaluate(id=>{play(id);op(id,'invite')},from);
   sung.push((await card(from)).track);
   const invite=await card(to);
   assert.equal(invite.mode,'receiver',from+' should reach '+to+' with an unrelated seat offline');
   await page.evaluate(([from,to,other])=>{
    op(other,'listen',{token:cards[to].token});
    op(from,'listen');op(to,'heard');
   },[from,to,red?'p4':'p0']);
   assert.equal((await card(to)).mode,'receiver');
   await page.evaluate(id=>op(id,'listen'),to);
   assert.equal((await card(to)).mode,'listen');
   if(red&&i===1){
    await online(to,false);
    await page.evaluate(id=>op(id,'heard'),to);
    assert.equal((await card(from)).mode,'sing');
    await online(to,true);
    assert.equal((await card(to)).mode,'listen');
   }
   await page.evaluate(([id,token])=>op(id,'heard',{token}),[to,invite.token]);
   assert.equal((await card(to)).mode,'listen','stale invitation cannot acknowledge listening');
   await covered();
   if(red && i===1)await online(from,false);
   else await page.evaluate(id=>op(id,'time',{time:1,playing:false}),from);
   assert.match(await page.innerText('.song-status'),/直接点「听清楚了」/);
   await page.evaluate(id=>op(id,'heard'),to);
   if(red && i===1)await online(from,true);
   assert.equal((await card(to)).mode,i===2?'guess':'sing');
   const review=await card(from);
   assert.deepEqual(review.review,sung[i]);
   assert(!review.autoplay && !review.track && !review.melody);
   assert.equal(review.position,1);
   assert(!(await card(to)).review);
   if(!red&&i===0)await online(last,true);
  }
  const guesses=await card(last);
  const list=page.locator('[data-live-choice]');
  const chosen=()=>page.locator('[data-live-choice][data-chosen=true]').evaluateAll(rows=>rows.map(r=>+r.dataset.liveChoice));
  assert.deepEqual(await list.locator('span').allTextContents(),guesses.options);
  assert.equal(await page.locator('[data-answer]').count(),0);
  assert(!((await page.innerText('.relayview')).includes(original.track.title)));
  assert(!((await page.innerText('#stage')).includes(original.track.lines[0].content)));
  assert.deepEqual(await chosen(),[]);
  const select=(id,picks)=>page.evaluate(([id,picks])=>op(id,'choose',{picks}),[id,picks]);
  await select(first,[0]);
  await select(last,[0,0]);
  await select(last,[1,2,3,4]);
  assert.deepEqual(await chosen(),[]);
  await select(last,[3,1,19]);
  assert.deepEqual(await chosen(),[1,3,19]);
  await select(last,[19,1]);
  assert.deepEqual(await chosen(),[1,19]);
  await online(last,false);
  assert.deepEqual(await chosen(),[1,19]);
  await online(last,true);
  assert.deepEqual(await chosen(),[1,19]);
  await select(last,[]);
  assert.deepEqual(await chosen(),[]);
  assert.equal(await page.locator('[data-answer]').count(),0);
  assert.equal(guesses.track,undefined);
  assert.equal(guesses.melody,undefined);
  const delivered=await page.evaluate(first=>historyBySeat.filter(m=>m.id!==first),first);
  for(const {id,card} of delivered){
   // Only the unmarked shortlist may include the original title.
   if(card.options){
    assert.equal(id,last);
    assert.equal(card.mode,'guess');
    assert.equal(card.options.length,20);
    assert.equal(card.options.filter(title=>title===original.track.title).length,1);
   }
   const payload=JSON.stringify({...card,options:undefined});
   for(const secret of [original.track.title,original.track.url,original.track.lines[0].content]){
    assert(!payload.includes(secret),id+' received the original in '+card.mode);
   }
  }
  if(red)await online(first,true);
  for(const i of [0,1,2])assert.deepEqual((await card(team[i])).review,sung[i]);
  await host('reveal');
  for(const i of [0,1,2])assert.deepEqual((await card(team[i])).review,sung[i]);
  assert.equal(await page.innerText('.relayview h2'),original.track.title);
  await host(red?'yes':'no');
  assert.deepEqual(await standing(),red?{rounds:0,raw:[0,0],pending:true,early:true}:{rounds:1,raw:[1,0],pending:false,early:false});
  if(!red){
   for(const i of [0,1,2])assert.deepEqual((await card(team[i])).review,sung[i]);
   assert.equal(await page.innerText('[data-song=next]'),'继续加赛');
   await host('next');
   assert.deepEqual(await standing(),{rounds:1,raw:[1,0],pending:false,early:true});
  }
  assert(await page.evaluate(()=>Object.values(cards).every(c=>!c.review)));
 }
 assert.deepEqual(errors,[]);
});
