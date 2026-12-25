const {chromium}=require('playwright'),assert=require('node:assert/strict'),{createParty}=require('../server.cjs');
const path=require('node:path'),fs=require('node:fs');
const loc=process.env.CHECK_SHOTS||path.resolve(__dirname,'../test-results');
fs.mkdirSync(loc,{recursive:true});
(async()=>{
 const room=createParty({bind:'127.0.0.1',port:0,media:false});await room.start();
 const base='http://127.0.0.1:'+room.server.address().port;
 const b=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--mute-audio']});const errors=[];
 const see=p=>{p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());return p};
 try{
 const host=see(await b.newPage({viewport:{width:1410,height:880}}));host.setDefaultTimeout(3000);
 await host.goto(base);
 await host.waitForSelector('[data-pick=cake]');
 assert.equal(await host.locator('[data-pick]').count(),7);
 assert.equal(await host.innerText('#brand strong'),'party-on');
 assert(await host.locator('#brand strong').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=32));
 assert(await host.locator('.games button').evaluateAll(cards=>cards.every(card=>{
  const title=card.querySelector('b').getBoundingClientRect();
  const art=card.querySelector('svg').getBoundingClientRect();
  return title.top>=art.bottom-1 && title.bottom<=innerHeight && title.width>=card.clientWidth-1;
 })),'all seven titles fit below the illustrations on the desktop lobby');
 assert.equal(await host.locator('[data-pick=song].chosen').count(),1,'show A song B tune on a fresh visit');
 await host.click('[data-pick=cake]');
 await host.click('#launch');
 await host.waitForSelector('[data-cake=practice]');
 await host.click('[data-cake=practice]');
 await host.click('#back');
 const {join}=await (await fetch(base+'/setup')).json();
 let clients=await Promise.all(Array.from({length:8},async(_,i)=>{
   const p=see(await b.newPage({viewport:{width:390,height:844},hasTouch:true}));p.setDefaultTimeout(4000);
   await p.goto(base+'/join#'+join);await p.fill('#nickname','玩家'+(i+1));await p.click('#enter');await p.waitForSelector('#identity:not(:empty)');return p;
 }));
 await host.waitForFunction(()=>Party.players().length===8);
 await host.screenshot({path:path.join(loc,'home.png')});
 await clients[2].reload();await clients[2].waitForSelector('#identity:not(:empty)');
 await host.waitForFunction(()=>Party.players().length===8&&Party.players().every(p=>p.online));
 for(let name of ['reverse','voices','cake','pen','scenes','song','convoy']){
  await host.click('[data-pick='+name+']');await host.click('#launch');await host.waitForSelector('#back:not([hidden])');
  await host.waitForTimeout(240);
  await host.screenshot({path:path.join(loc,name+'.png'),fullPage:true});
  await clients[0].screenshot({path:path.join(loc,name+'-phone.png'),fullPage:true});
  assert(await host.locator('#stage').innerText().then(s=>s.length>20),name);
  assert(await host.evaluate(()=>document.body.scrollWidth<=innerWidth),name+' screen width');
  assert(await clients[0].evaluate(()=>document.body.scrollWidth<=innerWidth),name+' phone width');
  await host.click('#back');
 }
 console.log('Seven game screens and eight phone seats checked');assert.deepEqual(errors,[])
 }finally{await b.close();room.close()}
})().catch(e=>{console.error(e);process.exit(1)})
