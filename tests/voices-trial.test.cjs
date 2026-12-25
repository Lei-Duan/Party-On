const {test}=require('node:test');
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=name=>fs.readFileSync(path.join(__dirname,'../public',name),'utf8');

test('Two-player voices trial keeps two cards, one guesser, private correction and no scoreboard',async t=>{
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--mute-audio']});
  t.after(()=>browser.close());
  const p=await browser.newPage({viewport:{width:1280,height:720}});
  p.setDefaultTimeout(2400);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.clock.install({time:new Date('2026-12-24T13:00:00Z')});
  await p.clock.pauseAt(new Date('2026-12-24T13:00:01Z'));
  await p.setContent('<!doctype html><meta charset="utf-8"><style>'+source('base.css')+source('voices.css')+'</style><main style="margin-top:66px"></main><script>'+
    source('helpers.js').split('const num=')[0]+'\n'+source('voices.js')+
    '\nwindow.Party={trial:()=>true,players:()=>[{online:true,team:0},{online:true,team:0}]};document.querySelector("main").innerHTML=voicesGame.html()</script>');
  assert.match(await p.innerText('#voices-stage'),/全员异口不同声/);
  const btn=k=>p.locator('[data-voices="'+k+'"]');
  const click=k=>btn(k).evaluate(b=>b.click());
  const score=()=>p.locator('.vc-score b').evaluateAll(bs=>bs.map(b=>Number(b.innerText.match(/(\d+)\s*分/)[1])));
  const step=ms=>p.clock.fastForward(ms);
  async function shout(i){
    if(i===1)await click('show');
    else{
      assert(await btn('count').isDisabled());
      await click(i===2?'mute0':'mute1');
      assert.equal(await p.locator('.vc-muted').count(),1);
      assert(!(await btn('count').isDisabled()));
    }
    await click('count');await step(3000);
    assert.equal(await p.locator('.vc-live').count(),i===1?2:1);
    await step(1300);
    assert.match(await btn('quick1').innerText(),new RegExp('\\+'+(5-i)));
    const b=await btn('quick1').boundingBox();
    assert(b.y+b.height<=720);
    assert.equal(await p.locator('[data-voices=quick2],[data-voices=quick3]').count(),0);
  }
  assert.equal(await p.locator('.vc-hidden').count(),2);
  assert.equal(await p.locator('[data-voices^=size]').count(),0);
  assert.doesNotMatch(await p.innerText('main'),/蓝队|两队|两位猜手/);
  await shout(1);
  const cards=await p.locator('.vc-card strong').allTextContents();
  assert.equal(cards.length,2);assert(cards.every(c=>c.length===2));assert.notEqual(cards[0],cards[1]);
  await p.evaluate(()=>voicesGame.roster());await click('quick1');assert.deepEqual(await score(),[4]);
  await click('undo');assert.deepEqual(await score(),[0]);
  assert.deepEqual(await p.locator('.vc-card strong').allTextContents(),cards);
  await click('quick1');const hidden=await p.innerText('main');await click('verify');
  const word=await p.innerText('.vc-stage h2');
  assert.equal(word.length,4);assert(!hidden.includes(word));
  assert.equal([...word].sort().join(''),[...cards.join('')].sort().join(''));
  assert.equal(await p.locator('[data-voices=verdict2],[data-voices=verdict3]').count(),0);
  await click('verdict0');await click('undo');await click('verdict1');assert.deepEqual(await score(),[4]);
  await shout(1);await shout(2);await click('quick1');assert.deepEqual(await score(),[7]);
  await shout(1);await shout(2);await shout(3);await step(2000);await click('quick1');
  assert.deepEqual(await score(),[9]);
  assert.equal(await p.evaluate(()=>voicesGame.result()),null);
  await click('undo');await step(5999);assert.equal(await btn('reveal').count(),0);await step(1);
  await click('reveal');await click('verdict1');
  assert.deepEqual(await score(),[8]);assert.match(await p.innerText('.vc-stage h2'),/8 分/);
  assert.equal(await p.evaluate(()=>voicesGame.result()),null);
  await click('again');assert.deepEqual(await score(),[0]);
  await p.evaluate(()=>{voicesGame.leave();delete window.Party;document.querySelector('main').innerHTML=voicesGame.html()});
  assert.equal(await p.locator('.vc-hidden').count(),4);assert.deepEqual(await score(),[0,0]);
  assert.deepEqual(errors,[]);
});
