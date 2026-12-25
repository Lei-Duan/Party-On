'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {join}=require('node:path');
const {chromium}=require('playwright');

test('convoy reserves drivers on disconnect, rejects outsiders and rotates a spare after timeout',async t=>{
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1360,height:820}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(2500);
  await page.setContent('<main id="stage"></main>');
  for(const file of ['base.css','convoy.css'])await page.addStyleTag({path:join(__dirname,'../public',file)});
  for(const file of ['art.js','helpers.js','convoy-art.js','convoy-engine.js','convoy.js']) {
    await page.addScriptTag({path:join(__dirname,'../public',file)});
  }
  await page.addScriptTag({content:`
    const players=Array.from({length:9},(_,i)=>({
      id:'p'+i,name:'Driver '+i,team:i<4?0:1,online:true
    }));
    const cards=new Map();
    const Party={
      players:()=>players,esc:String,trial:()=>false,
      send:(id,card)=>cards.set(id,structuredClone(card))
    };
    let tick=1000, serial=0;
    const frames=new Map();
    performance.now=()=>tick;
    window.requestAnimationFrame=fn=>{frames.set(++serial,fn);return serial};
    window.cancelAnimationFrame=id=>frames.delete(id);
    const advance=ms=>{
      for(let left=ms;left>0;left-=40){
        tick+=Math.min(left,40);
        const due=[...frames.values()];
        frames.clear();
        for(const frame of due) frame(tick);
      }
    };
    const connected=(id,online)=>{
      players.find(p=>p.id===id).online=online;
      convoyGame.roster();
    };
    const pushRight=(id,token,ms)=>{
      for(let time=0;time<ms;time+=80){
        convoyGame.input(id,{token,x:1,y:0});
        advance(80);
      }
    };
    document.getElementById('stage').innerHTML=convoyGame.html();
    convoyGame.start();
  `});
  const button=action=>page.locator('[data-convoy="'+action+'"]').first();
  const click=action=>button(action).click();
  const roster=()=>page.evaluate(()=>Object.fromEntries(cards));
  const standing=()=>page.evaluate(()=>convoyGame.standing());
  const positions=team=>page.locator('#cvGame [data-cv-team="'+team+'"] .cvCar')
    .evaluateAll(cars=>cars.map(car=>car.getAttribute('transform')));
  function checkLineup(list) {
    for(const team of [0,1]){
      const row=Object.values(list).filter(c=>c.team===team && c.seat);
      assert.deepEqual(row.map(c=>c.seat).sort(),[1,2,3,4]);
      assert.ok(row.every(c=>c.n===4 && c.active && c.phase==='running'));
    }
    const spare=Object.keys(list).filter(id=>!list[id].seat);
    assert.equal(spare.length,1);
    assert.equal(list[spare[0]].team,1);
    assert.equal(list[spare[0]].active,false);
    return spare[0];
  }

  assert.deepEqual(await standing(),{rounds:0,raw:[0,0],early:true});
  await click('go');
  await page.evaluate(()=>advance(80));
  const first=await roster();
  const spare=checkLineup(first);
  const driver=team=>Object.keys(first).find(id=>first[id].team===team && first[id].seat===1);
  const red=driver(0),blue=driver(1);
  const initial=await positions(1);
  assert.equal(initial.length,4);
  assert.ok(initial.every(p=>p?.includes('translate')));
  // Even a current driver's token cannot turn an unassigned phone into a driver.
  await page.evaluate(([id,token])=>pushRight(id,token,800),[spare,first[blue].token]);
  assert.deepEqual(await positions(1),initial);
  await page.evaluate(id=>connected(id,false),blue);
  assert.equal((await roster())[red].phase,'paused');
  assert.equal((await roster())[spare].seat,0);
  await page.evaluate(()=>advance(40000));
  assert.deepEqual(await standing(),{rounds:0,raw:[0,0],early:true},'both clocks must freeze');
  await page.evaluate(id=>connected(id,true),blue);
  await click('resume');
  const restored=await roster();
  assert.equal(checkLineup(restored),spare);
  for(const id of Object.keys(first)) assert.equal(restored[id].seat,first[id].seat);
  await page.evaluate(id=>pushRight(id,cards.get(id).token,10000),red);
  const progress=await roster();
  assert.equal(progress[red].finished,true);
  assert.equal(progress[red].done,1);
  assert.equal(progress[red].active,false);
  assert.deepEqual(await standing(),{rounds:0,raw:[0,0],early:true},'one arrival cannot finish a team');
  await page.evaluate(()=>advance(20000));
  assert.deepEqual(await standing(),{rounds:1,raw:[1,0],early:true});

  await click('next');
  const setup=await roster();
  assert.equal(setup[red].phase,'setup');
  assert.notEqual(setup[red].level,first[red].level);
  await click('go');
  await page.evaluate(()=>advance(80));
  const second=await roster();
  assert.notEqual(checkLineup(second),spare);
  assert.ok(second[spare].active,'the spare should drive in the second race');
  assert.notEqual(second[red].token,restored[red].token);
  const start=await positions(0);
  assert.equal(start.length,4);
  await page.evaluate(([id,token])=>pushRight(id,token,800),[red,restored[red].token]);
  assert.deepEqual(await positions(0),start,'a previous race token must be ignored');
  await page.evaluate(()=>advance(36000));
  assert.deepEqual(await standing(),{rounds:2,raw:[1,0],early:true},'no arrivals award zero to both teams');
  await page.evaluate(()=>convoyGame.leave());
  // A new full room must send seven independent cards per side, including the last driver.
  await page.evaluate(()=>{
    players.splice(0,players.length,...Array.from({length:14},(_,i)=>({
      id:'p'+i,name:'长名字的车手'+i,online:true,team:i%2
    })));
    convoyGame.start();
  });
  assert.equal(await page.locator('.cvDriver').count(),14);
  assert.equal(await page.locator('.cvCar').count(),14);
  const drivers=page.locator('.cvDrivers').first();
  assert.ok(await drivers.evaluate(el=>new Set([...el.children].map(c=>c.offsetTop)).size===2));
  assert.ok(await drivers.evaluate(el=>[...el.children].every(c=>c.querySelector('span').clientWidth>=40)));
  await click('go');
  const all=Object.values(await roster());
  for(const team of [0,1]){
    const group=all.filter(c=>c.team===team);
    assert.deepEqual(group.map(c=>c.seat).sort(),[1,2,3,4,5,6,7]);
    assert.ok(group.every(c=>c.n===7 && c.active));
  }
  await page.evaluate(()=>{
    for(let i=0;i<120;i++){
      for(const {id} of players)convoyGame.input(id,{token:cards.get(id).token,x:1,y:0});
      advance(80);
    }
  });
  assert.deepEqual(await standing(),{rounds:1,raw:[3,3],early:true});
  assert.ok(Object.values(await roster()).every(c=>c.done===7 && c.finished));
  await page.evaluate(()=>convoyGame.leave());
  assert.deepEqual(errors,[]);
});
