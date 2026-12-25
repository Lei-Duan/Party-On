'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {join}=require('node:path')
test('team handles show distinct live pushes and return to rest when stale',async t=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH})
 t.after(()=>browser.close())
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 await page.setContent('<main id="stage"></main><div id="control"></div>')
 const pub=f=>join(__dirname,'../public',f)
 for(const f of ['base.css','screens.css','cake.css','app.css'])await page.addStyleTag({path:pub(f)})
 for(const f of ['art.js','helpers.js','levels.js','cake.js','cake-phone.js'])await page.addScriptTag({path:pub(f)})
 await page.addScriptTag({content:`
 const players=Array.from({length:8},(_,i)=>({id:'p'+i,name:'一起努力的队员'+i,online:true,team:i%2}))
 const cards={},Party={players:()=>players,send:(id,data)=>{cards[id]=data;if(id==='p0')cakePhone.update(data)},esc:String}
 let tick=0,raf
 window.requestAnimationFrame=f=>{raf=f;return 1};window.cancelAnimationFrame=()=>{raf=null};performance.now=()=>tick
 const advance=ms=>{for(let i=0;i<ms;i+=20){tick+=20;raf?.(tick)}}
 stage.innerHTML=cakeGame.html();cakeGame.start();
 `})
 const arrows=page.locator('.ckSeatPush')
 assert.equal(await arrows.count(),8)
 assert.deepEqual(await page.locator('.ckSeatPosition').allTextContents(),['左上','左下','右上','右下','左上','左下','右上','右下'])
 assert.match(await page.innerText('.cakeRemote'),/1 号把手[\s\S]*左上/)
 assert.match(await page.innerText('.cakeRemote'),/反向/)
 await page.evaluate(()=>{document.querySelector('[data-cake=go]').click();advance(40)
  cakeGame.input('p0',{token:cards.p0.token,x:1,y:0,turn:0})
  cakeGame.input('p2',{token:cards.p2.token,x:-1,y:-1,turn:0});advance(40)})
 const meters=page.locator('.ckForce span');
 assert.deepEqual(await meters.allTextContents(),['出力 2/4','合力 19%','出力 0/4','合力 0%'])
 assert.equal(await page.locator('.ckForce i').first().evaluate(el=>el.style.width),'19%')
 assert.deepEqual((await arrows.allTextContents()).slice(0,4),['→','↖','停','停'])
 assert(await page.evaluate(()=>Array.from(document.querySelectorAll('.ckSeats')).every(e=>e.scrollWidth<=e.clientWidth)))
 await page.evaluate(()=>advance(450))
 assert((await arrows.allTextContents()).every(x=>x==='停'))
 assert.deepEqual((await meters.allTextContents()).slice(0,2),['出力 0/4','合力 0%'])
 await page.evaluate(()=>{
   cakeGame.input('p4',{token:cards.p4.token,x:1,y:0,turn:0})
   players[4].online=players[6].online=false
   cakeGame.roster()
   for(const id of ['p0','p2','p6']) cakeGame.input(id,{token:cards[id].token,x:1,y:0,turn:1})
   advance(20)
 })
 assert.equal(await page.locator('.ckSeat.ckOffline').count(),2)
 assert.deepEqual((await arrows.allTextContents()).slice(0,4),['→','→','离线','离线'])
 assert.deepEqual((await meters.allTextContents()).slice(0,2),['出力 2/4','合力 50%'])
 assert.equal(await page.evaluate(()=>cards.p0.n),4)
 await page.evaluate(()=>{players.splice(6,1);players.splice(4,1);cakeGame.roster();stage.hidden=true})
 assert.equal(await page.evaluate(()=>cards.p0.n),2)
 await page.setViewportSize({width:360,height:640})
 assert.match(await page.innerText('.cakeRemote'),/起始.*左侧/)
 assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth&&document.querySelector('.cakeRemote footer').getBoundingClientRect().bottom<=innerHeight))
 await page.setViewportSize({width:1360,height:820})
 await page.evaluate(()=>{
   cakeGame.leave()
   stage.hidden=false
   players.splice(0,players.length,...Array.from({length:14},(_,i)=>({
     id:'p'+i,name:'一起努力的队员'+i,online:true,team:i%2
   })))
   cakeGame.start()
   document.querySelector('[data-cake=go]').click()
   advance(40)
   cakeGame.input('p0',{token:cards.p0.token,x:1,y:0,turn:0})
   advance(40)
 })
 assert.equal(await page.locator('.ckHandle').count(),14)
 assert.match(await page.innerText('.cakeRemote'),/上限 14%（1\/7）/)
 assert.deepEqual((await meters.allTextContents()).slice(0,2),['出力 1/7','合力 14%'])
 const seats=page.locator('.ckSeats').first()
 assert.equal(await seats.evaluate(el=>new Set([...el.children].map(c=>c.offsetTop)).size),2)
 assert.ok(await seats.evaluate(el=>[...el.children].every(c=>c.querySelector('span').clientWidth>=40)))
 await page.evaluate(()=>{
   for(let i=0;i<14;i+=2)cakeGame.input('p'+i,{token:cards.p0.token,x:1,y:0,turn:0})
   advance(40)
 })
 assert.deepEqual((await meters.allTextContents()).slice(0,2),['出力 7/7','合力 100%'])
})
