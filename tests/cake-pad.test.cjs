'use strict'
const assert=require('node:assert/strict')
const test=require('node:test')
const {join}=require('node:path')
const {chromium}=require('playwright')

test('cake phones show seat and force share, release on role changes, and wait for a handle',async t=>{
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH})
  t.after(()=>browser.close())
  const page=await browser.newPage({hasTouch:true,viewport:{width:360,height:640}})
  page.setDefaultTimeout(2500)
  const pub=file=>join(__dirname,'../public',file)
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><body class="remote"><header class="phonebar">今晚开局</header><main><div id="control"></div></main></body>')
  for(const file of ['base.css','cake.css','app.css']) await page.addStyleTag({path:pub(file)})
  await page.addScriptTag({content:'const sent=[],Party={send:data=>sent.push(data)}'})
  await page.addScriptTag({path:pub('cake-phone.js')})
  const card={team:1,token:'start',seat:1,n:3,active:true,hint:'取草莓',level:'零点前的最后一单'}
  const deal=patch=>page.evaluate(data=>cakePhone.update(data),{...card,...patch})
  const text=()=>page.innerText('.cakeRemote')
  for(const [n,positions] of [
    [2,['左侧','右侧']], [3,['上侧','右下','左下']],
    [4,['左上','左下','右上','右下']], [5,['上侧','右上','右下','左下','左上']]
  ]) {
    for(const [i,position] of positions.entries()){
      await deal({seat:i+1,n,position})
      const description=await text()
      assert.ok(description.includes((i+1)+' 号把手'))
      assert.match(description,new RegExp('起始.*'+position))
      assert.ok(description.includes('1/'+n)&&description.includes(Math.round(100/n)+'%'),description)
      if(n%2) assert.match(description,/绕.*推/)
      assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth &&
        document.querySelector('.cakeRemote footer').getBoundingClientRect().bottom<=innerHeight))
    }
  }
  await deal({position:'上侧'})
  const stick=page.locator('[data-cake-stick]')
  const power=page.locator('.ckPower output')
  const r=await stick.boundingBox()
  await page.mouse.move(r.x+r.width*.86,r.y+r.height/2)
  await page.mouse.down()
  assert.equal(await power.innerText(),'33%')
  assert.equal(await page.evaluate(()=>sent.at(-1).x),1,'only the host divides by team size')
  await page.mouse.move(r.x+r.width*.67,r.y+r.height/2)
  assert.match(await power.innerText(),/^1[456]%$/)
  await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
  assert.equal(await power.innerText(),'0%')
  assert.equal(await page.evaluate(()=>sent.at(-1).x),0)
  await page.mouse.up()
  await page.mouse.down()
  await deal({token:'next',seat:0,n:5,active:false,hint:'下一轮加入'})
  assert.equal(await stick.isVisible(),false)
  assert.match(await text(),/等候下一轮/)
  assert.doesNotMatch(await text(),/0 号把手|上限|undefined/)
  assert.deepEqual(await page.evaluate(()=>sent.at(-1)),{token:'start',x:0,y:0,turn:0})
  await page.mouse.up()
  await page.setViewportSize({width:320,height:568})
  await deal({n:1,position:'上侧'})
  assert.equal(await page.locator('[data-cake-turn="1"]').isVisible(),true)
  assert.equal(await stick.isVisible(),true)
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth))
  for(const [width,height] of [[568,320],[640,360],[844,390]]){
    await page.setViewportSize({width,height})
    for(const n of [3,1,7]){
      await deal({n,seat:n,hint:'1 · 取烛芯　松手停 0.3 秒'})
      const controls=await page.locator('[data-cake-stick], [data-cake-turn]:visible')
        .evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().toJSON()))
      assert.equal(controls.length,n===1?3:1)
      assert(controls.every(r=>r.top>=0 && r.left>=0 && r.bottom<=height && r.right<=width),
        'Keep the joystick and turn buttons in the '+width+'×'+height+' viewport')
      const thumb=await stick.locator('div').boundingBox()
      assert(Math.abs(thumb.height-thumb.width)<1,'Thumb should remain circular')
    }
  }
  await page.evaluate(()=>cakePhone.leave())
})
