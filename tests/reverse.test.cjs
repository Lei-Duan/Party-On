const fs=require('fs'), path=require('path'), assert=require('node:assert/strict'),{chromium}=require('playwright');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const base=read('../public/reverse.js').split('const reverseGame=(()=>{')[1].split('return {html:()=>{tab=3;')[0];
const html='<meta charset="utf-8"><style>'+read('../public/base.css')+read('../public/screens.css')+'</style><main id="stage"></main><script>'+read('../public/helpers.js')+'\n'+base+'\ntab=3;render();</script>';
(async()=>{
const b=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--mute-audio']});
try{
 const p=await b.newPage({viewport:{width:1360,height:950}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(5000);
 if(process.argv[2]){await p.goto('file://'+path.resolve(process.argv[2]));await p.locator('[data-a="tab"][data-i="3"]').first().click()}
 else await p.setContent(html);
 await p.evaluate(()=>document.fonts.ready);
 const action=(a,i)=>p.locator('[data-a="'+a+'"]'+(i!=null?'[data-i="'+i+'"]':'')).first().click();
 const fits=async()=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('.rewindPage,.rewindPage *')].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth&&e.getBoundingClientRect().width).map(e=>e.tagName+' '+e.className)),[]);
 assert.equal(await p.locator('h1').first().textContent(),'嘴巴倒带机');
 assert.deepEqual(await p.evaluate(()=>rewindDecks.map((d,i)=>[d.secs,d.lines.length,d.lines.every(l=>/^\p{Script=Han}+$/u.test(l)&&[...l].length===6+i)])),[[8,40,true],[10,40,true],[12,32,true]]);
 assert.match(await p.innerText('.timerboard'),/6 字句.*题库 56 题/);
 const current=()=>p.evaluate(()=>standing());
 assert.deepEqual(await current(),{rounds:0,raw:[0,0],pending:false,early:true});
 await action('expose');
 await p.evaluate(()=>{
     Object.defineProperty(document,'hidden',{configurable:true,value:true});
     document.dispatchEvent(new Event('visibilitychange'));
     delete document.hidden;
     document.dispatchEvent(new Event('visibilitychange'));
   });
 assert.equal(await p.locator('.wordchoices').count(),0,'hide secret choices when returning to the projector');
 const dealt=await p.evaluate(()=>rounds.flatMap(r=>r.words));
 assert.equal(new Set(dealt).size,24);
 await fits();await action('toggleJudge');await action('expose');await action('word',1);await action('hideWord');
 assert(!(await p.locator('.timerboard').textContent()).includes(dealt[1]));
 await p.evaluate(()=>{const modal=document.createElement('dialog');document.body.appendChild(modal);modal.showModal()});
 await p.keyboard.press('Space');assert.equal(await p.evaluate(()=>phase),'armed');
 await p.evaluate(()=>document.querySelector('dialog').close());
 await p.keyboard.press('Space');
 assert.equal(await p.locator('#reveal').textContent(),dealt[1]);
 assert.equal(await p.locator('#stopper').isDisabled(),true);
 await p.keyboard.press('Space');assert.equal(await p.evaluate(()=>phase),'preview');
 await p.waitForFunction(()=>phase==='running');
 assert.equal(await p.locator('#reveal').textContent(),'请倒着念！');
 assert(!(await p.locator('.timerboard').textContent()).includes(dealt[1]));
 assert(await p.locator('#stopper').isEnabled());
 await p.keyboard.press('Space');assert.equal(await p.locator('.rewindAnswer div:nth-child(2) strong').textContent(),[...dealt[1]].reverse().join(''));
 await p.evaluate(()=>document.querySelector('[data-a=wrong]').dispatchEvent(new MouseEvent('click',{bubbles:true,detail:2})));
 assert.equal(await p.evaluate(()=>phase),'rule');
 await action('correct');assert.deepEqual(await p.evaluate(()=>pts()),[5,0]);
 assert.deepEqual(await current(),{rounds:0,raw:[0,0],pending:true,early:true});
 await action('undo');
 assert.deepEqual(await current(),{rounds:0,raw:[0,0],pending:false,early:true});
 await action('wrong');assert.deepEqual(await p.evaluate(()=>pts()),[0,0]);
 assert.deepEqual(await current(),{rounds:0,raw:[0,0],pending:true,early:true});
 async function simulate(i){
 const ok=await p.evaluate(i=>{
 const r=activeRound(),sec=[8,10,12][Math.floor(i/4)];
 if(r.team!==i%2||r.secs!==sec)return false;
 callRef('expose');callRef('hideWord');callRef('go');cancelAnimationFrame(handle);
 advanceClock(zeroTime-1);callRef('stop');
 if(phase!=='preview'||!document.getElementById('stopper').disabled||document.getElementById('reveal').textContent!==r.words[0])return false;
 advanceClock(zeroTime);
 if(phase!=='running'||remain!==sec*1000||document.getElementById('reveal').textContent!=='请倒着念！'||document.getElementById('stopper').disabled)return false;
 zeroTime=performance.now()-sec*1000+(i===1?-100:1480);advanceClock(performance.now());if(phase==='running')checkTime();
 return phase==='rule' && document.querySelector('.rewindAnswer div:nth-child(2) strong').textContent===rev(r.words[0]);
 },i);
 assert(ok);
 }
 for(let i=1;i<12;i++){
 if(i===8){
 for(const w of [320,375,390,768,1024,1360]){
 await p.setViewportSize({width:w,height:900});await fits();await action('expose');await fits();await action('cover');
 }
 }
 await simulate(i);
 if(i===8){
 for(const w of [320,375,390,768,1024,1360]){
 await p.setViewportSize({width:w,height:900});await fits();
 if([390,1360].includes(w))if(process.env.TEST_SHOTS)await p.screenshot({path:path.join(__dirname,'answer-'+w+'.png')});
 }
 }
 if(i===1)assert.deepEqual(await current(),{rounds:0,raw:[0,0],pending:true,early:true});
 await p.evaluate(()=>{callRef('correct');callRef('correct')});
 if(i===1){
   assert.deepEqual(await current(),{rounds:1,raw:[0,3],pending:false,early:true});
   await action('undo');
   assert.deepEqual(await current(),{rounds:0,raw:[0,0],pending:true,early:true});
   await action('correct');
 }
 if(i===2)assert.deepEqual(await current(),{rounds:1,raw:[0,3],pending:true,early:true});
 }
 assert.deepEqual(await p.evaluate(()=>[pts(),ledger[1].manual,ledger.length]),[[20,23],true,12]);
 assert.deepEqual(await current(),{rounds:6,raw:[20,23],pending:false,early:false});
 assert.match(await p.innerText('.timerboard'),/局内分.*右上角「结束并入榜」/);
 assert.equal(await p.locator('[data-a=restart]').count(),0);
 await p.evaluate(()=>{window.saved=[];window.Party={bankSet:()=>saved.push(standing())};callRef('restart')});
 assert.deepEqual(await p.evaluate(()=>saved),[]);
 assert.deepEqual(await current(),{rounds:6,raw:[20,23],pending:false,early:false});
 await action('undo');
 assert.deepEqual(await current(),{rounds:5,raw:[16,19],pending:true,early:true});
 await action('correct');
 assert.deepEqual(await current(),{rounds:6,raw:[20,23],pending:false,early:false});
 const next=await p.evaluate(()=>[...dealRewind(),...dealRewind(),...dealRewind(),...dealRewind().slice(0,8)].flatMap(r=>r.words));
 assert.equal(new Set([...dealt,...next]).size,112,'56 two-choice turns before any repeats');
 assert(await p.evaluate(()=>Array.from({length:20},(_,i)=>dealRewind(i%2===0)).every((deal,i)=>{
   const size=i%2===0?6:12;
   return deal.length===size&&deal.every(r=>r.words.length===2)&&new Set(deal.flatMap(r=>r.words)).size===size*2;
 })));
 const solo=await b.newPage({viewport:{width:1280,height:720}});
 solo.on('pageerror',e=>errors.push(e.message));
 await solo.setContent('<main id="stage"></main>');
 await solo.addScriptTag({content:read('../public/helpers.js')});
 await solo.addScriptTag({content:read('../public/reverse.js')});
 await solo.evaluate(()=>{
   window.Party={trial:()=>true,bankSet:()=>{throw Error('trial must not be banked')},players:()=>[{team:0,name:'初一'},{team:0,name:'<img src=x>第二'}],esc:s=>s.replaceAll('<','&lt;')};
   window.tick=0;performance.now=()=>tick;
   window.requestAnimationFrame=cb=>{window.step=cb;return 1};
   window.cancelAnimationFrame=()=>{};
   stage.innerHTML=reverseGame.html();
 });
 const trialClick=a=>solo.evaluate(a=>document.querySelector('[data-a="'+a+'"]').click(),a);
 for(let i=0;i<6;i++){
   const bar=await solo.innerText('.timerboard .linehead');
   assert.match(bar,/共 6 题|\/ 6/);
   assert(bar.includes(i%2?'第二':'初一'));
   assert.equal(await solo.locator('img,[data-a=toggleJudge]').count(),0);
   assert.equal(await solo.evaluate(()=>reverseGame.result()),null);
   await trialClick('expose');
   const options=await solo.locator('.wordchoices button').allTextContents();
   assert(options.every(word=>word.length===6+Math.floor(i/2)));
   await trialClick('hideWord');
   assert(!(await solo.innerText('.timerboard')).includes(options[0]));
   await trialClick('go');
   assert.equal(await solo.innerText('#reveal'),options[0]);
   await solo.evaluate(()=>{tick+=2999;step()});
   assert.equal(await solo.innerText('#reveal'),options[0]);
   assert(await solo.isDisabled('#stopper'));
   await solo.evaluate(()=>{tick+=1;step()});
   assert.equal(await solo.innerText('#reveal'),'请倒着念！');
   assert.equal(await solo.innerText('#clockNum'),(8+2*Math.floor(i/2))+'.00');
   assert(await solo.isEnabled('#stopper'));
   await trialClick('stop');await trialClick('correct');
 }
 assert.deepEqual(await solo.evaluate(()=>reverseGame.result()),[30,0]);
 assert.equal(await solo.evaluate(()=>reverseGame.standing()),null);
 assert.equal(await solo.innerText('[data-a=restart]'),'再来一场');
 assert(!/计入总榜|蓝队获胜|红队获胜|平局/.test(await solo.innerText('main')));
 await trialClick('undo');await trialClick('wrong');
 assert.deepEqual(await solo.evaluate(()=>reverseGame.result()),[25,0]);
 await trialClick('restart');assert.equal(await solo.evaluate(()=>reverseGame.result()),null);
 assert.match(await solo.innerText('.timerboard'),/共 6 题/);
 await solo.evaluate(()=>{reverseGame.leave();delete window.Party;stage.innerHTML=reverseGame.html()});
 assert.match(await solo.innerText('.timerboard'),/共 12 题/);
 assert.deepEqual(await solo.evaluate(()=>reverseGame.standing()),{rounds:0,raw:[0,0],pending:false,early:true});
 assert.equal(await solo.evaluate(()=>{reverseGame.leave();return reverseGame.standing()}),null);
 assert.deepEqual(errors,[]);
 console.log('PASS 56 pairs of 6–8 character lines, separate 3s preview and 8/10/12s timers, 320–1360px including mobile, GM, countdown, freeze, undo, bonus, manual timeout, scoreboard, restart');
} finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
