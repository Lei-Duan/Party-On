'use strict'
const assert=require('node:assert/strict')
const test=require('node:test')
const {join}=require('node:path')
const {readFileSync}=require('node:fs')
const {chromium}=require('playwright')

test('convoy phones keep steering across progress cards and stop on release or loss of control',async t=>{
  const pub=file=>join(__dirname,'../public',file)
  const script=readFileSync(pub('convoy-phone.js'),'utf8')
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH})
  t.after(()=>browser.close())
  const page=await browser.newPage({hasTouch:true,viewport:{width:320,height:568}})
  page.setDefaultTimeout(2500)
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><body class="remote"><header class="phonebar">今晚开局</header><main><div id="control"></div></main></body>')
  for(const file of ['base.css','convoy-phone.css','app.css']) await page.addStyleTag({path:pub(file)})
  await page.addScriptTag({content:'const sent=[],Party={send:data=>sent.push(data)}'})
  await page.addScriptTag({content:script})
  await page.clock.install({time:new Date(2026,11,24)})
  await page.clock.pauseAt(new Date(2026,11,24,0,1))
  const card={team:1,seat:2,n:4,token:'a',phase:'running',active:true,waiting:false,finished:false,done:0,level:'松林弯道',hint:'通过单车闸门'}
  const deal=patch=>page.evaluate(data=>convoyPhone.update(data),{...card,...patch})
  const text=()=>page.innerText('#cvPad')
  const drain=()=>page.evaluate(()=>sent.splice(0))
  const idle={token:'a',x:0,y:0}
  const stick=page.locator('[data-convoy-stick]')
  await deal()
  assert.match(await text(),/蓝队.*2 号车/)
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth && document.querySelector('#cvPad').getBoundingClientRect().bottom<=innerHeight))
  async function hold(){
    const r=await stick.boundingBox()
    await page.mouse.move(r.x+r.width*.82,r.y+r.height*.18)
    await page.mouse.down()
    const [first]=await drain()
    assert.equal(first.token,'a')
    assert.ok(first.x>.65 && first.y<-.65 && Math.hypot(first.x,first.y)<=1)
    return first
  }
  const first=await hold()
  await deal({done:1,waiting:true})
  assert.match(await text(),/1\s*\/\s*4/)
  assert.match(await text(),/让行/)
  await page.clock.runFor(95)
  assert.deepEqual(await drain(),[first])
  const r=await stick.boundingBox()
  await page.mouse.move(r.x+r.width*.33,r.y+r.height/2)
  await page.clock.runFor(95)
  const steer=(await drain()).at(-1)
  assert.ok(steer.x<-.35 && steer.x>-.6 && Math.abs(steer.y)<.02)
  await page.mouse.up()
  assert.deepEqual(await drain(),[idle])
  for(const stop of [
    ()=>page.evaluate(()=>window.dispatchEvent(new Event('blur'))),
    ()=>page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange'))),
    ()=>deal({active:false,phase:'paused'}),
    ()=>deal({seat:3}), ()=>deal({token:'b'}),
    ()=>deal({finished:true,done:2})
  ]) {
    await deal()
    await hold()
    await stop()
    assert.deepEqual(await drain(),[idle])
    await page.mouse.up()
    await page.clock.runFor(190)
    assert.deepEqual(await drain(),[])
  }
  assert.match(await text(),/加油/)
  assert.equal(await stick.isVisible(),false)
  await deal({seat:0,active:false})
  assert.match(await text(),/观战/)
  assert.doesNotMatch(await text(),/0 号车|undefined/)
  assert.equal(await stick.isVisible(),false)
  await deal({phase:'setup',active:false})
  assert.equal(await stick.getAttribute('aria-disabled'),'true')
  await page.touchscreen.tap(160,Math.round(r.y+r.height/2))
  assert.deepEqual(await drain(),[])
  await deal()
  await hold()
  await page.evaluate(()=>convoyPhone.leave())
  await page.clock.runFor(190)
  assert.deepEqual(await drain(),[idle])

  for(const file of ['art.js','convoy-art.js']) await page.addScriptTag({path:pub(file)})
  const art=await page.evaluate(()=>{
    const root=document.getElementById('control')
    root.innerHTML=convoyArt()
    const svg=root.querySelector('svg')
    const view=svg.getAttribute('viewBox')
    svg.innerHTML='<g>'+convoyCar(0,1)+'</g><g>'+convoyCar(1,4)+'</g>'
    const [red,blue]=svg.children
    const {x,y,width,height}=red.getBBox()
    return {view,x,y,width,height,distinct:red.innerHTML!==blue.innerHTML}
  })
  assert.equal(art.view,'0 0 560 332')
  assert.ok(art.distinct && Math.abs(art.x+art.width/2)<2 && Math.abs(art.y+art.height/2)<2)
  assert.ok(art.width>=41 && art.width<=47 && art.height>=28 && art.height<=32)
})
