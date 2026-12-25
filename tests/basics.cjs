const {chromium}=require('playwright'),assert=require('node:assert/strict'),{createParty}=require('../server.cjs');
(async()=>{
 const srv=createParty({port:0,bind:'127.0.0.1',media:false});await srv.start();const b=await chromium.launch({executablePath:process.env.BROWSER_PATH});
 try{
  const p=await b.newPage({viewport:{width:1360,height:800}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(2600);
  await p.goto('http://127.0.0.1:'+srv.server.address().port);
  await p.waitForSelector('#launch:enabled');
  await p.click('[data-pick=voices]');
  assert.equal(await p.innerText('.headline h1'),'全员异口不同声');
  const legacy=[{title:'全员一口不同声',raw:[3,2],pts:[6,4]}];
  await p.evaluate(rows=>{
    localStorage.setItem('gn-scores',JSON.stringify(rows));
    const ledger=Scorebook.open(localStorage);
    ledger.stage('new-game',rows[0].title,{rounds:1,raw:[3,2]});
    ledger.settle('new-game');
  },legacy);
  await p.reload();
  await p.waitForSelector('#launch:enabled');
  assert.match(await p.innerText('#ranks'),/★\s*1\s*:\s*0/,'legacy points do not inflate team stars');
  await p.click('#ranks');
  await p.locator('#sheet details:has(.scoreline) > summary').first().click();
  assert.match(await p.innerText('.scoreline'),/全员异口不同声/);
  assert.deepEqual(await p.evaluate(()=>Scorebook.open(localStorage).legacy()),legacy);
  await p.click('[data-host=solo]');await p.fill('#soloName','圣诞队长');await p.click('[data-host=addName]');
  await p.click('[data-star="1"]');await p.reload();await p.click('#ranks');await p.click('[data-host=solo]');
  assert.match(await p.innerText('.individual'),/圣诞队长.*1/s);await p.click('[data-host=close]');
  const cmd=async a=>p.locator('[data-a='+a+']').click();
  await p.click('[data-pick=reverse]');await p.click('#launch');await cmd('expose');await cmd('hideWord');await cmd('go');
  const stop=p.locator('#stopper');await p.waitForSelector('#stopper:enabled',{timeout:4900});
  const r=await stop.boundingBox();await p.mouse.dblclick(r.x+r.width/2,r.y+r.height/2);
  assert.equal(await p.locator('[data-a=correct]').count(),1);await p.waitForTimeout(400);await cmd('correct');
  assert.match(await p.innerText('.scorecards'),/红队\s*5/);
  assert.equal(await p.locator('[data-a=word]').count(),0);
  assert.deepEqual(errors,[]);console.log('Private scoreboard, stop double-click and hidden next round passed');
 }finally{await b.close();srv.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
