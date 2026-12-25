'use strict';
const {chromium}=require('playwright');
const path=require('node:path');
const assert=require('node:assert/strict');

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--mute-audio']});
 try{
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(2500);
  await p.setContent('<meta charset="utf-8"><main id="control"></main>');
  await p.evaluate(()=>{
   window.events=[];
   window.Party={esc:String,send:event=>events.push(event)};
   window.Audio=class{
    constructor(){window.device=this;this.currentTime=0;this.paused=true}
    getAttribute(){return this.src}
    removeAttribute(){this.src=''}
    load(){this.currentTime=0}
    pause(){this.paused=true;this.onpause?.()}
    async play(){this.paused=false;this.onplaying?.()}
   };
   let token=0;
   window.loadCard=(mode,demo=false,extra={})=>{
    events.length=0;
    window.card={token:++token,mode,seat:1,team:'红队',role:'接唱',round:1,demo,
     track:{title:'播放器测试',url:'mock',duration:40,lines:[0,10,20,30].map((time,i)=>({time,content:'测试段'+i}))},...extra};
    songPhone.update(card);
   };
  });
  await p.addScriptTag({path:path.resolve(__dirname,'../public/song-phone.js')});
  const seek=p.locator('#song-phone input[type=range]');
  const play=p.locator('[data-song-phone=play]');
  const progress=()=>p.locator('#song-phone progress').evaluate(e=>e.value);
  const last=()=>p.evaluate(()=>events.at(-1));
  const tap=key=>p.locator('[data-song-phone='+key+']').tap();
  for(const mode of ['check','standby']){
   await p.evaluate(mode=>loadCard(mode,false,{canListen:mode==='standby'}),mode);
   assert.equal(await p.locator('#song-phone button').count(),1,'one gesture to start listening');
   const action=mode==='check'?'ready':'free';
   await p.evaluate(()=>{window.Audio.prototype.play=async function(){this.paused=false}});
   await tap(action);
   assert.equal(await p.evaluate(()=>events.length),0,'readiness requires real playback');
   await p.evaluate(()=>{device.onplaying();device.onplaying();device.currentTime=5});
   assert.deepEqual(await p.evaluate(()=>events.map(e=>e.op)),[action],'send readiness once');
   await p.evaluate(()=>loadCard('wait',false,{autoplay:true}));
   assert.equal(await p.evaluate(()=>device.currentTime),5,'wait reuses the playing stream');
   assert.equal((await last()).playing,true);
   assert.equal(await p.locator('[data-song-phone=lock]').count(),0);
   await play.click();
   assert.equal((await last()).paused,true);
   await seek.press('ArrowRight');
   assert.equal((await last()).paused,true,'scrubbing in a paused lobby respects the player pause');
   await p.evaluate(()=>{window.Audio.prototype.play=async function(){this.paused=false;this.onplaying?.()}});
  }
  await p.evaluate(()=>{
   window.Audio.prototype.play=async()=>{throw new DOMException('Blocked','NotAllowedError')};
   loadCard('check');
  });
  await tap('ready');
  assert.equal(await p.evaluate(()=>events.length),0);
  assert.equal(await p.isEnabled('[data-song-phone=ready]'),true);
  await p.evaluate(()=>{window.Audio.prototype.play=async function(){this.paused=false;this.onplaying?.()}});
  await tap('ready');
  assert.equal((await last()).op,'ready');
  await p.evaluate(()=>loadCard('memory',false,{autoplay:true}));
  assert.equal((await last()).playing,true);
  await tap('memorized');
  assert.equal((await last()).op,'memorized');
  await p.evaluate(()=>loadCard('sing',false,{autoplay:true,peer:'乙'}));
  assert.equal((await last()).playing,true);
  await tap('invite');
  assert(await p.evaluate(()=>events.some(e=>e.op==='invite')));
  await p.evaluate(()=>{device.currentTime=7;songPhone.update({...card,invited:true})});
  assert.equal(await p.locator('[data-song-phone=invite]:visible').count(),0);
  await p.evaluate(()=>songPhone.update({...card,invited:true,listening:true}));
  assert.match(await p.innerText('#song-phone h2'),/开唱/);
  assert.equal(await p.evaluate(()=>device.currentTime),7);
  await p.evaluate(()=>loadCard('receiver',false,{track:null,peer:'甲'}));
  assert.equal(await p.evaluate(()=>device.paused),true);
  assert.equal(await p.locator('#song-phone button').count(),1);
  await tap('listen');
  assert.equal((await last()).op,'listen');
  await p.evaluate(()=>loadCard('listen',false,{track:null,peer:'甲'}));
  assert.equal(await p.isDisabled('[data-song-phone=heard]'),true,'second tap must not immediately finish listening');
  await tap('heard');
  assert.equal((await last()).op,'heard');
  await p.evaluate(()=>{
   window.Audio.prototype.play=async()=>{throw new DOMException('Blocked','NotAllowedError')};
   loadCard('sing',false,{autoplay:true});
  });
  assert.equal(await p.isDisabled('[data-song-phone=invite]'),true);
  await p.evaluate(()=>{window.Audio.prototype.play=async function(){this.paused=false;this.onplaying?.()}});
  await tap('play');
  assert.equal((await last()).playing,true);
  for(const mode of ['wait','memory','sing']){
   await p.evaluate(mode=>loadCard(mode),mode);
   assert.equal(await seek.count(),1,mode+' has a scrubber');
   if(mode==='wait')await play.click();
   const rect=await seek.boundingBox();
   await p.touchscreen.tap(rect.x+rect.width*.6,rect.y+rect.height/2);
   const target=await progress();
   assert(target>20&&target<30);
   if(mode==='sing'||mode==='memory'){
    assert.equal((await last()).playing,false);
    assert.equal((await last()).time,target);
   }
   if(mode==='sing'||mode==='wait')assert.equal(await p.innerText('.song-current'),'测试段2');
   await play.click();
   assert.equal(await p.evaluate(()=>device.currentTime),target);
   await seek.press('ArrowLeft');
   assert((await progress())<target);
   assert.equal(await p.evaluate(()=>device.currentTime),await progress());
   await p.mouse.move(rect.x+rect.width*.4,rect.y+rect.height/2);
   await p.mouse.down();
   await p.mouse.move(rect.x+rect.width*.88,rect.y+rect.height/2,{steps:10});
   if(mode==='wait')await p.evaluate(()=>device.onended());
   await p.waitForTimeout(260);
   assert((await progress())>30,'clock must not snap back during drag');
   await p.mouse.up();
   assert.equal(await p.evaluate(()=>device.currentTime),await progress());
   assert.equal(await p.evaluate(()=>device.paused),false);
   assert(!await p.evaluate(()=>events.some(x=>x.op==='next')));
   if(mode==='sing'||mode==='memory'){
    assert.equal((await last()).time,await progress());
    assert.equal((await last()).playing,true);
   }
   await play.click();
   await seek.press('Home');
   assert.equal(await p.evaluate(()=>device.currentTime),0);
   assert.equal(await p.evaluate(()=>device.paused),true);
  }
  await p.evaluate(()=>loadCard('sing',true));
  await play.click();
  await seek.press('End');
  assert((await progress())>39);
  await seek.press('Home');
  await p.waitForTimeout(260);
  assert((await progress())>0&&(await progress())<1);
  await p.evaluate(()=>{
   const old=document.querySelector('.song-seek');
   old.dispatchEvent(new PointerEvent('pointerdown'));
   loadCard('memory',true);
   old.value=20;old.dispatchEvent(new Event('input'));
   old.dispatchEvent(new PointerEvent('pointerup'));
  });
  assert.equal(await progress(),0);
  assert.equal(await p.evaluate(()=>events.length),0);
  assert.deepEqual(errors,[]);
  console.log('Phone readiness, automatic handoffs, seeking for three playable roles, paused and playing, touch, keyboard, drag, lyrics, timing and stale controls.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
