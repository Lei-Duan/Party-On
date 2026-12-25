const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const get=name=>fs.readFileSync(path.join(__dirname,'../public',name),'utf8');
const shared=get('helpers.js').split('const num=')[0];
const local=get('voices.css');
const page='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+get('base.css')+local+'</style><body><main></main><script>'+shared+'\n'+get('voices.js')+'\n'+
'document.querySelector("main").innerHTML=voicesGame.html();</script></body></html>';
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--mute-audio']});
 try{
 const p=await browser.newPage({viewport:{width:1360,height:860}});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.clock.install({time:new Date('2026-12-24T00:00:00Z')});
 await p.clock.pauseAt(new Date('2026-12-24T00:00:01Z'));
 await p.setContent(page);
 assert.match(await p.innerText('#voices-stage'),/全员异口不同声/);
 const btn=a=>p.locator('[data-voices="'+a+'"]');
 const click=a=>btn(a).evaluate(el=>el.click());
 const result=()=>p.evaluate(()=>voicesGame.result());
 const standing=()=>p.evaluate(()=>voicesGame.standing());
 const run=n=>p.clock.runFor(n);
 const width=async w=>{await p.setViewportSize({width:w,height:820});assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),'layout overflow '+w)};
 const text=()=>p.locator('.vc-stage h2').innerText();
 const checkCards=(cards,callers)=>{
   const sizes=callers===2?[2,2]:callers===3?[2,1,1]:[1,1,1,1];
   assert.deepEqual(cards.map(c=>[...c].length),sizes);
   assert.equal(new Set(cards.join('')).size,4);
 };
 const stage=async ()=>{
   const n=4;
   await click('show');
   assert.equal(await p.locator('.vc-card').count(),n);
   const letters=await p.locator('.vc-card strong').allTextContents();
   checkCards(letters,n);
   for(let beat=1;beat<=3;beat++){
     assert.equal(await p.locator('.vc-muted').count(),0);
     if(beat>1){
       assert.equal(await btn('count').isDisabled(),true);
       await click('mute1');await click('mute'+(n-1));await click('mute2');
       assert.equal(await p.locator('.vc-muted').count(),2);
       await click('mute1');assert(await btn('count').isDisabled());
       await click('mute2');assert(!(await btn('count').isDisabled()));
       if(beat===2)for(const w of [320,390,970,1360])await width(w);
     }
     await click('count');
     await run(2999);assert.equal(await text(),'1');
     await run(1);assert.equal(await text(),'喊！');
     await run(1300);
   }
   assert.equal(await p.locator('.vc-card').count(),0);
   await p.evaluate(()=>{
     Object.defineProperty(document,'hidden',{configurable:true,value:true});
     document.dispatchEvent(new Event('visibilitychange'));
     delete document.hidden;
     document.dispatchEvent(new Event('visibilitychange'));
   });
   await run(7999);assert.equal(await btn('reveal').count(),0);
   await run(1);assert.equal(await btn('reveal').count(),1);
   await click('reveal');
   const solution=await text();
   assert.equal(solution.length,n);
   assert.equal([...solution].sort().join(''),letters.sort().join(''));
   return solution;
 };
 assert.deepEqual(errors,[]);
 assert.equal(await p.evaluate(()=>typeof voicesGame.result),'function','shared scoreboard needs voicesGame.result()');
 assert.equal(await result(),null);
 assert.deepEqual(await standing(),{rounds:0,raw:[0,0],early:true});
 // Lobby counts lock seats independently of online phones and allow each team to rotate.
 const mount=async(total,trial=false)=>p.evaluate(({total,trial})=>{
   window.saved=[];
   window.Party={players:()=>[],headcount:()=>total,trial:()=>trial,bankSet:()=>saved.push(voicesGame.standing())};
   voicesGame.leave();document.querySelector('main').innerHTML=voicesGame.html();
 },{total,trial});
 for(const total of [8,4,5,6,7,9,10,11,12,13,14]){
   await mount(total);
   const rounds=Math.max(3,Math.ceil(total/2));
   assert.equal(await p.locator('.vc-setup').count(),0);
   assert((await p.innerText('.linehead')).includes(total+' 人 · 2 人猜 · '+Math.min(4,total-2)+' 人喊 · 四字成语'));
   for(let i=0;i<rounds;i++){
     assert.equal(await result(),null);
     assert((await p.innerText('.linehead')).includes((i+1)+' / '+rounds+' 题'));
     await click('show');
     const letters=await p.locator('.vc-card strong').allTextContents();
     checkCards(letters,total-2);
     await click('count');await p.clock.fastForward(3000);await p.clock.fastForward(1300);
     await click('quick1');
   }
   assert.deepEqual(await result(),[rounds*4,0]);
   assert.match(await p.innerText('.vc-stage'),/局内分.*右上角「结束并入榜」/);
   assert.equal(await btn('again').count(),0);
   await p.evaluate(()=>{
     const stale=document.createElement('button');
     stale.dataset.voices='again';
     document.querySelector('#voices-stage').append(stale);stale.click();stale.remove();
   });
   assert.deepEqual(await p.evaluate(()=>saved),[]);
   assert.deepEqual(await standing(),{rounds,raw:[rounds*4,0],early:false});
 }
 await mount(3,true);await click('show');
 assert.equal(await standing(),null);
 assert.deepEqual((await p.locator('.vc-card strong').allTextContents()).map(s=>s.length),[2,2]);
 await mount(null);
 // Score directly after each shout, without showing the answer or leaving a timer behind.
 const beatEnd=async n=>{
   if(n===1)await click('show');else await click('mute0');
   await click('count');await run(4300);
   assert.equal(await btn('quick1').count(),1);
   assert.match(await btn('quick1').innerText(),new RegExp('\\+'+(5-n)));
 };
 assert.equal(await p.innerText('.vc-setup button.selected'),'8 人');
 for(let n=2;n<=12;n++){
   await click('size'+n);
   assert((await p.innerText('.vc-setup span')).startsWith((n+2)+' 人 · 2 人猜 · '+Math.min(4,n)+' 人喊 · 四字成语'));
   assert.equal(await p.locator('.vc-hidden').count(),Math.min(4,n));
 }
 await click('size2');
 await beatEnd(1);
 const assignment=await p.locator('.vc-card strong').allTextContents();
 await btn('quick1').evaluate(b=>{b.click();b.click()});
 assert.match(await p.innerText('.vc-score'),/红队\s+4 分/);
 assert.equal(await p.locator('.vc-answer').count(),0);
 assert.deepEqual(await standing(),{rounds:1,raw:[4,0],early:true});
 await click('undo');
 assert.deepEqual(await standing(),{rounds:0,raw:[0,0],early:true});
 assert.deepEqual(await p.locator('.vc-card strong').allTextContents(),assignment);
 await click('quick1');
 await beatEnd(1);await beatEnd(2);await click('quick2');
 await beatEnd(1);await beatEnd(2);await beatEnd(3);await run(2500);await click('quick3');
 assert.deepEqual(await result(),[6,5]);
 await run(9500);assert.deepEqual(await result(),[6,5]);
 await click('undo');await run(5499);assert.equal(await btn('reveal').count(),0);
 await run(1);assert.equal(await btn('quick3').count(),0);await click('reveal');
 await click('verdict3');assert.deepEqual(await result(),[5,4]);
 await mount(4);await beatEnd(1);await click('quick2');await click('verify');
 assert.deepEqual(await standing(),{rounds:0,raw:[0,0],early:true});
 assert.equal(await p.locator('.vc-answer').count(),1);
 assert.equal(await btn('quick1').count(),0);
 await click('verdict1');assert.match(await p.innerText('.vc-score'),/红队\s+4 分/);
 const smallGroup=async n=>{
   await p.evaluate(n=>{
     window.Party={players:()=>Array.from({length:8},(_,i)=>({online:i<n+2}))};
     voicesGame.leave();document.querySelector('main').innerHTML=voicesGame.html();
   },n);
   assert.equal((await p.innerText('.vc-setup button.selected')).trim(),(n+2)+' 人');
   assert.equal(await p.locator('.vc-hidden').count(),n);
   await click('size6');await click('size'+n);
   const words=new Set();
   for(const verdict of [1,2,1]){
     await click('show');
     const letters=await p.locator('.vc-card strong').allTextContents();
     checkCards(letters,n);
     for(let beat=1;beat<=3;beat++){
       assert.equal(await p.locator('.vc-muted').count(),0);
       if(beat>1){
         assert(await btn('count').isDisabled());
         await click('mute1');
         assert(await btn('mute0').isDisabled());
         assert.equal(await p.locator('.vc-muted').count(),1);
         assert(!(await btn('count').isDisabled()));
         await click('mute1');assert(await btn('count').isDisabled());
         await click('mute0');
       }
       if(beat===2&&verdict===2){
         for(const w of [320,375,970,1360])await width(w);
         await p.evaluate(()=>{
           Object.defineProperty(document,'hidden',{configurable:true,value:true});
           document.dispatchEvent(new Event('visibilitychange'));
           delete document.hidden;
         });
         assert.equal(await p.locator('.vc-hidden').count(),n);
         await click('show');
         assert.deepEqual(await p.locator('.vc-card strong').allTextContents(),letters);
       }
       await click('count');await run(3000);
       assert.equal(await p.locator('.vc-live').count(),n-(beat>1?1:0));
       await run(1300);
     }
     assert.equal(await p.locator('.vc-card').count(),0);
     await run(7999);assert.equal(await btn('reveal').count(),0);
     await run(1);await click('reveal');
     const answer=await text();
     assert.equal(answer.length,4);
     assert.equal([...answer].sort().join(''),[...letters.join('')].sort().join(''));
     const owners=await p.locator('.vc-answer small').allTextContents();
     assert.deepEqual(owners,[...answer].map(c=>(letters.findIndex(pair=>pair.includes(c))+1)+' 号'));
     words.add(answer);
     await click('verdict'+verdict);
   }
   assert.equal(words.size,3);
   assert.deepEqual(await result(),[2,1]);
 };
 await smallGroup(2);await smallGroup(3);
 await p.evaluate(()=>{delete window.Party;voicesGame.leave();document.querySelector('main').innerHTML=voicesGame.html()});
 await click('size6');
 const words=new Set();
 for(const verdict of [1,2,3]){
   words.add(await stage());
   assert.equal(await result(),null);
   await btn('verdict'+verdict).evaluate(el=>{el.click();el.click()});
 }
 assert.equal(words.size,3);
 assert.deepEqual(await result(),[2,2]);
 await click('undo');assert.equal(await result(),null);
 await click('verdict1');assert.deepEqual(await result(),[2,1]);
 await p.evaluate(()=>{voicesGame.leave();document.querySelector('main').innerHTML=voicesGame.html()});
 assert.equal(await result(),null);assert.equal(await result(),null);
 for(const n of [8,7]){
   await p.evaluate(n=>{
     window.Party={players:()=>Array.from({length:n+2},()=>({online:true}))};
     voicesGame.leave();document.querySelector('main').innerHTML=voicesGame.html();
   },n);
   assert.equal(await p.innerText('.vc-setup button.selected'),(n+2)+' 人');
   for(const w of [320,390,700,970,1360])await width(w);
   await stage();
 }
 await p.evaluate(()=>{
   window.Party={players:()=>[{online:true},{online:true}]};
   voicesGame.leave();document.querySelector('main').innerHTML=voicesGame.html();
 });
 assert.equal(await p.innerText('.vc-setup button.selected'),'8 人');
 await click('size4');
 await p.evaluate(()=>{window.Party.players=()=>Array.from({length:8},()=>({online:true}));voicesGame.roster()});
 assert.equal(await p.innerText('.vc-setup button.selected'),'6 人');
 await stage();await click('verdict0');assert.equal(await result(),null);
 await p.reload();await p.setContent(page);await click('size5');await stage();await click('verdict2');
 await click('show');await click('count');
 await p.evaluate(()=>{voicesGame.leave();document.querySelector('main').innerHTML=voicesGame.html()});
 await run(9000);assert.equal(await p.locator('.vc-hidden').count(),4);
 await click('show');assert.equal(await p.locator('.vc-hidden').count(),0);
 assert.deepEqual(errors,[]);
 await p.setViewportSize({width:1280,height:720});
 await p.evaluate(()=>{voicesGame.leave();document.querySelector('main').innerHTML=voicesGame.html()});
 await p.evaluate(()=>{document.querySelector('[data-voices=size6]')?.click();window.Party={players:()=>Array.from({length:7},()=>({online:true}))};voicesGame.leave();document.querySelector('main').innerHTML=voicesGame.html()});
 assert.equal((await p.innerText('.vc-setup button.selected')).trim(),'7 人');
 await p.evaluate(()=>{document.querySelector('main').style.marginTop='66px'});
 assert.ok((await btn('show').boundingBox()).y+(await btn('show').boundingBox()).height<720);
 console.log('PASS voices: 4–14 participants, four characters shared by two to four callers, 3–7 rounds, caller changes, one- or two-seat mute and reset, 3s/8s timers, hidden cards, duplicate scoring, [2,2] → undo → [2,1], replay and leave, 320–1360px.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
