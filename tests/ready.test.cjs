const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const publicDir = fs.existsSync(path.join(__dirname,'../public/base.css')) ? path.join(__dirname,'../public') : path.resolve('outputs/GameNight/public');
const html = fs.existsSync(path.join(__dirname,'ready.html')) ? path.join(__dirname,'ready.html') : path.join(publicDir,'ready.html');
test('owner catalog only uses intercepted fixtures and a mock clock', async () => {
  const browser = await chromium.launch({executablePath:process.env.BROWSER_PATH, args:['--mute-audio']});
  try {
    const page = await browser.newPage({viewport:{width:1240,height:790}});
    const errors = [], unexpected = [];
    page.on('pageerror', e=>errors.push(e.message));
    const entries = ['ready','cached','missing','ambiguous','failed'].map((status,i)=>({id:i+1,status,title:'Example '+i,artist:'Example Artist',reason:'/private/hidden',flags:i===1?['low-confidence']:[]}));
    const tracks = entries.slice(0,2).map((item,i)=>({...item,id:String(item.id),duration:24,source:i?'speech':'embedded',url:'http://127.0.0.1:58210/clip/fake',lines:[{time:1,content:'Instruction one'},{time:8,content:'Instruction two'}]}));
    let empty = false;
    await page.route('**/*', route=>{
      const url = new URL(route.request().url());
      if (url.pathname==='/ready.html') return route.fulfill({contentType:'text/html',body:fs.readFileSync(html,'utf8')});
      if (url.pathname==='/base.css'||url.pathname==='/app.css') return route.fulfill({contentType:'text/css',body:fs.readFileSync(path.join(publicDir,url.pathname),'utf8')});
      if (url.pathname==='/inventory') return route.fulfill({json:{entries:empty?[]:entries}});
      if (url.pathname+url.search==='/library?ip=127.0.0.1') return route.fulfill({json:empty?[]:tracks});
      unexpected.push(url.pathname);
      return route.abort();
    });
    await page.addInitScript(()=>{
      Object.defineProperties(HTMLMediaElement.prototype,{
        src:{set(url){this.mockUrl=url;}},
        currentTime:{get(){return this.time||0;},set(t){this.time=t;}},
        paused:{get(){return !this.running;}},
        play:{value:async function(){this.running=true;this.dispatchEvent(new Event('play'));}},
        pause:{value:function(){this.running=false;this.dispatchEvent(new Event('pause'));}},
        load:{value:function(){this.time=0;}}
      });
    });
    await page.goto('http://127.0.0.1:58210/ready.html');
    await page.waitForSelector('.track',{timeout:3000});
    const count = ()=>page.locator('.track').count();
    assert.equal(await count(),5);
    assert.equal(await page.locator('body').innerText().then(t=>t.includes('/private')),false);
    await page.click('[data-key="ready"]');
    assert.equal(await count(),2);
    await page.click('[data-key="auto"]');
    assert.equal(await count(),1);
    await page.click('.track');
    assert.equal(await page.locator('#audio').evaluate(a=>a.paused),false);
    await page.locator('#audio').evaluate(a=>{a.currentTime=11;a.dispatchEvent(new Event('timeupdate'));});
    assert.equal(await page.locator('#lines .on').textContent(),'Instruction two');
    await page.locator('#seek').evaluate(s=>{s.value=3;s.dispatchEvent(new Event('input'));});
    assert.equal(await page.locator('#lines .on').textContent(),'Instruction one');
    await page.click('#toggle');
    assert.equal(await page.locator('#audio').evaluate(a=>a.paused),true);
    await page.click('[data-key="review"]');
    assert.equal(await count(),3);
    await page.fill('#search','example 3');
    assert.equal(await count(),1);
    await page.click('.track');
    assert(await page.locator('#toggle').isDisabled());
    await page.fill('#search','');
    await page.click('[data-key="missing"]');
    assert.equal(await count(),1);
    await page.setViewportSize({width:360,height:780});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    empty = true;
    await page.click('#refresh');
    await page.waitForSelector('#list p');
    assert.equal(await count(),0);
    assert(await page.locator('#toggle').isDisabled());
    await page.goto('http://example.invalid/ready.html');
    assert.equal(await page.locator('#search').count(),0);
    assert.deepEqual(unexpected,[]);
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
