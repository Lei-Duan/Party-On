'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');

test('The GM can move any teammate on a short-handed night without opposing byes',async t=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
 t.after(()=>browser.close());
 const p=await browser.newPage({viewport:{width:1160,height:820},hasTouch:true});
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.setContent('<main id="stage"></main>');
 for(const file of ['base.css','song.css','app.css'])await p.addStyleTag({path:path.join(__dirname,'../public',file)});
 await p.addScriptTag({path:path.join(__dirname,'../public/song.js')});
 await p.evaluate(()=>{
   window.people=Array.from({length:7},(_,i)=>({id:'p'+i,name:'N'+i,online:i!==6,team:i<5?0:1}));
   window.cards={};
   window.Party={testMedia:()=>true,players:()=>people,headcount:()=>9,catalog:()=>[],esc:String,send:(id,data)=>cards[id]=data};
   document.querySelector('#stage').innerHTML=songGame.html();
   songGame.start();
   window.ready=i=>songGame.input('p'+i,{op:'ready',token:cards['p'+i].token});
   for(let i=0;i<4;i++)ready(i);
 });
 const order=()=>p.evaluate(()=>Object.keys(cards).filter(id=>cards[id].seat).sort((a,b)=>cards[a].seat-cards[b].seat));
 assert.deepEqual(await order(),['p0','p1','p2','p3','p4']);
 const slots=p.locator('[data-baton]');
 assert.equal(await slots.count(),5);
 assert.equal(await p.locator('.song-empty').count(),0);
 assert(!/轮空/.test(await p.innerText('#stage')));
 assert(await p.isDisabled('[data-song=start]'));
 const r=await slots.last().locator('[data-song=reset-4]').boundingBox();
 const first=await slots.first().boundingBox();
 await p.mouse.move(r.x+r.width/2,r.y+r.height/2);
 await p.mouse.down();
 await p.mouse.move(first.x+16,first.y+12,{steps:6});
 await p.evaluate(()=>ready(4));
 await p.mouse.up();
 assert.deepEqual(await order(),['p4','p0','p1','p2','p3']);
 assert(await p.isEnabled('[data-song=start]'));
 await p.evaluate(()=>{people[5].online=false;songGame.roster()});
 assert.deepEqual(await order(),['p4','p0','p1','p2','p3']);
 await slots.nth(2).locator('b').tap();
 await slots.first().locator('b').tap();
 assert.deepEqual(await order(),['p1','p4','p0','p2','p3']);
 await slots.last().dragTo(slots.first());
 assert.deepEqual(await order(),['p3','p1','p4','p0','p2']);
 await p.click('[data-song=start]');
 assert.equal(await p.evaluate(()=>cards.p3.mode),'memory');
 // A full lineup must still be draggable with the longest allowed names.
 await p.evaluate(()=>{
   people=Array.from({length:14},(_,i)=>({id:'p'+i,name:'ABCDEFGHIJ',online:true,team:i<7?0:1}));
   Party.headcount=()=>14;
   cards={};songGame.start();
   for(let i=0;i<7;i++)ready(i);
 });
 assert.equal(await slots.count(),7);
 for(const width of [320,390,768,1160,1360]){
   await p.setViewportSize({width,height:850});
   assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth&&
     [...document.querySelectorAll('[data-baton]')].every(el=>el.scrollWidth<=el.clientWidth+1)),'seven seats fit at '+width);
 }
 await slots.last().dragTo(slots.first());
 assert.deepEqual(await order(),['p6','p0','p1','p2','p3','p4','p5']);
 await p.click('[data-song=start]');
 assert.equal(await p.evaluate(()=>cards.p6.mode),'memory');
 assert.deepEqual(errors,[]);
});
