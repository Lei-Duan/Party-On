const {chromium} = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const local=fs.existsSync(path.join(__dirname,'song.js'));
const shared=path.resolve(__dirname,local?'../../../outputs/GameNight/public':'../public');
const source=local?__dirname:shared;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
 try {
 const p=await browser.newPage({hasTouch:true,viewport:{width:1180,height:850}});
 p.setDefaultTimeout(2600);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.setContent('<meta charset="utf-8"><main id="stage"></main><div id="control"></div>');
 await p.evaluate(()=>{
    window.people=Array.from({length:7},(_,i)=>({id:'p'+i,team:i<4?0:1,online:i!==3,name:i?'队员'+i:'<em>首棒</em>'}));
    window.pool=[];
    window.out={};
    window.Party={testMedia:()=>true,players:()=>people,catalog:()=>pool,url:id=>'/test/'+id,me:()=>people.find(x=>x.id===window.current),esc:t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
      send:(id,d)=>{if(d){out[id]=d;if(id===window.current)songPhone.update(d)}else songGame.input(window.current,id)}
    };
    window.as=id=>{if(window.current)songPhone.leave();window.current=id;songPhone.update(out[id])};
    window.mount=()=>{document.querySelector('#stage').innerHTML=songGame.html();songGame.start()};
    window.doOp=(id,op,extra={})=>songGame.input(id,{op,token:out[id].token,...extra});
    window.h=(a)=>document.querySelector('[data-song="'+a+'"]')?.click();
    window.f=(a)=>document.querySelector('[data-song-phone="'+a+'"]')?.click();
 });
 for(const f of ['song.js','song-phone.js']) {
   await p.addScriptTag({path:path.join(source,f)});
 }
 assert.equal(await p.evaluate(()=>typeof songGame==='object'&&typeof songPhone==='object'),true,'The host and phone entry points are available');
 await p.addStyleTag({path:path.join(shared,'base.css')});
 await p.addScriptTag({path:path.join(shared,'art.js')});
 await p.addStyleTag({path:path.join(source,'song.css')});
 await p.addStyleTag({path:path.join(shared,'app.css')});
 const standing=()=>p.evaluate(()=>songGame.standing());
 assert.equal(await standing(),null);
 await p.evaluate(()=>mount());
 assert.deepEqual(await standing(),{rounds:0,raw:[0,0],pending:false,early:true});
 if(process.env.SONG_SHOTS) await p.locator('#stage').screenshot({path:path.join(__dirname,'host.png')});
 assert.equal(await p.locator('#stage .relayview svg').count(),1);
 assert.match(await p.innerText('#stage'),/无声/);
 assert.equal(await p.locator('#stage em').count(),0);
 const seatName=i=>p.locator('.song-seat b').nth(i);
 const order=()=>p.evaluate(()=>Object.keys(out).filter(id=>out[id].seat).sort((a,b)=>out[a].seat-out[b].seat));
 // Dragging onto the planned vacancy appends a singer without inserting a phantom player.
 assert.equal(await p.locator('.song-empty').count(),1);
 await seatName(0).dragTo(seatName(3));
 assert.deepEqual(await order(),['p1','p2','p0']);
 assert.equal(await p.evaluate(()=>out.p0.role),'猜手');
 await seatName(2).dragTo(seatName(0));
 assert.deepEqual(await order(),['p0','p1','p2']);
 await seatName(2).dragTo(seatName(0));
 assert.deepEqual(await order(),['p2','p0','p1']);
 await p.setViewportSize({width:390,height:844});
 const touch=await p.context().newCDPSession(p);
 const point=async i=>{
   const box=await seatName(i).boundingBox();
   return {x:box.x+box.width/2,y:box.y+box.height/2};
 };
 const drag=async type=>{
   await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[await point(0)]});
   await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[await point(2)]});
   await touch.send('Input.dispatchTouchEvent',{type,touchPoints:[]});
 };
 await drag('touchCancel');
 assert.deepEqual(await order(),['p2','p0','p1']);
 await drag('touchEnd');
 assert.deepEqual(await order(),['p0','p1','p2']);
 await touch.detach();
 await p.setViewportSize({width:1180,height:850});
 assert.equal(await p.evaluate(()=>{as('p0');h('seat-0');return document.querySelector('#control .song-brief small').textContent.includes('第 2 棒')}),true,'swap seats updates private role');
 await p.evaluate(()=>{songPhone.leave();songGame.leave();mount()});
 assert.equal(await p.evaluate(()=>{h('start');return out.p0.mode}),'check');
 const phoneTap=op=>p.click('[data-song-phone="'+op+'"]:enabled');
 assert.deepEqual(await p.evaluate(()=>{as('p0');return [out.p0.demo,document.querySelector('[data-song-phone="ready"]').disabled]}),[true,false]);
 await phoneTap('ready');
 assert.equal(await p.evaluate(()=>out.p0.mode),'wait');
 assert.equal(await p.locator('[data-song-phone=lock]').count(),0);
 await p.evaluate(()=>{doOp('p1','ready');doOp('p2','ready');h('start')});
 assert.equal(await p.evaluate(()=>out.p0.mode),'memory');
 assert.equal(await p.locator('[data-song=prepare],[data-song=sing],[data-song=pass]').count(),0);
 await phoneTap('memorized');
 await p.evaluate(()=>f('invite'));
 assert.deepEqual(await p.evaluate(()=>[out.p0.mode,out.p1.mode]),['sing','wait']);
 await p.evaluate(()=>doOp('p1','listen'));
 assert.equal(await p.evaluate(()=>out.p1.mode),'wait','the receiver cannot advance without an invitation');
 const singerToken=await p.evaluate(()=>out.p0.token);
 await phoneTap('invite');
 assert.deepEqual(await p.evaluate(()=>[out.p0.invited,out.p1.mode,out.p1.track]),[true,'receiver',undefined]);
 await p.evaluate(()=>{doOp('p0','listen');doOp('p2','listen');doOp('p1','heard')});
 assert.equal(await p.evaluate(()=>out.p1.mode),'receiver','wrong seat or premature acknowledgement must not advance');
 await p.evaluate(()=>doOp('p1','listen'));
 assert.deepEqual(await p.evaluate(()=>[out.p0.token,out.p0.listening,out.p1.mode]),[singerToken,true,'listen']);
 await p.waitForFunction(()=>document.querySelector('#stage progress').value>0);
 assert.equal(await p.evaluate(()=>document.querySelector('#stage .song-current').textContent===document.querySelector('#control .song-current').textContent),true);
 if(process.env.SONG_SHOTS) await p.locator('#stage').screenshot({path:path.join(__dirname,'sing.png')});
 await p.setViewportSize({width:375,height:812});
 await p.evaluate(()=>{document.body.className='remote';document.querySelector('#stage').hidden=true;document.querySelector('#control').style.width='94%';document.querySelector('#control').style.margin='auto'});
 assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
 if(process.env.SONG_SHOTS) await p.screenshot({path:path.join(__dirname,'phone.png')});
 await p.setViewportSize({width:1180,height:850});
 await p.evaluate(()=>{document.body.className='';document.querySelector('#stage').hidden=false});
 await p.evaluate(()=>{people[1].online=false;songGame.roster();doOp('p1','heard')});
 assert.equal(await p.evaluate(()=>out.p0.mode),'sing','never advance past a disconnected receiver');
 await p.evaluate(()=>{people[1].online=true;songGame.roster()});
 await p.evaluate(()=>{
   window.firstClip=out.p0.track;
   window.stale=out.p1.token;
   doOp('p0','time',{time:1,playing:false});doOp('p1','heard');
   songGame.input('p1',{op:'heard',token:stale});
 });
 assert.deepEqual(await p.evaluate(()=>[out.p0.mode,out.p1.mode,out.p1.autoplay,out.p2.mode]),['quiet','sing',true,'wait']);
 assert.deepEqual(await p.evaluate(()=>out.p0.review),await p.evaluate(()=>firstClip));
 assert.equal(await p.evaluate(()=>out.p0.position),1);
 assert.equal(await p.locator('#song-phone').getAttribute('data-mode'),'review');
 assert.equal(await p.locator('[data-song-phone=next],[data-song-phone=invite]').count(),0);
 assert.equal(await p.locator('.song-seek').inputValue(),'1');
 await p.evaluate(()=>{
   const seek=document.querySelector('.song-seek');
   seek.value='12';
   seek.dispatchEvent(new Event('input'));
   doOp('p0','next');doOp('p0','invite');
 });
 assert.equal(await p.locator('#stage progress').evaluate(el=>el.value),0);
 assert.equal(await p.locator('.song-seek').inputValue(),'12');
 assert.equal(await p.evaluate(()=>out.p2.mode),'wait');
 await phoneTap('replay');
 await p.waitForFunction(()=>document.querySelector('#control progress').value>0 && document.querySelector('#control progress').value<2);
 assert.equal(await p.locator('#stage progress').evaluate(el=>el.value),0);
 assert.equal(await p.evaluate(()=>out.p1.melody),undefined);
 await p.evaluate(()=>{doOp('p1','time',{time:1,playing:true});doOp('p1','invite');doOp('p2','listen')});
 assert.equal(await p.evaluate(()=>out.p2.track),undefined);
 await p.evaluate(()=>doOp('p2','heard'));
 assert.equal(await p.evaluate(()=>out.p2.mode),'guess');
 assert.deepEqual(await p.evaluate(()=>out.p0.review),await p.evaluate(()=>firstClip));
 assert.notEqual(await p.innerText('[data-song-phone=play]'),'暂停');
 assert.equal(await p.evaluate(()=>out.p2.review),undefined);
 assert.equal(await p.evaluate(()=>songGame.result()),null);
 await p.evaluate(()=>h('reveal'));
 assert.equal(await p.locator('#stage .song-source,#stage .song-now').count(),0);
 assert.equal(await p.evaluate(()=>out.p2.melody||out.p2.track),undefined);
 assert.equal(await p.evaluate(()=>out.p2.mode),'guess','a second tap on the final acknowledgement must not expose the title');
 await p.click('[data-song=reveal]');
 await p.evaluate(()=>h('yes'));
 assert.equal(await p.evaluate(()=>out.p2.mode),'quiet','a second tap on reveal must not score');
 assert.deepEqual(await standing(),{rounds:0,raw:[0,0],pending:false,early:true});
 await p.click('[data-song=yes]');
 assert.deepEqual(await standing(),{rounds:0,raw:[0,0],pending:true,early:true});
 assert.equal(await p.evaluate(()=>out.p4.mode),'check');
 assert.equal(await p.evaluate(()=>Object.values(out).some(c=>c.review)),false);
 await p.evaluate(()=>{songPhone.leave();window.current=null});
 const sing=async ids=>p.evaluate(ids=>{
   ids.forEach(id=>doOp(id,'ready'));h('start');
   window.answer=out[ids[0]].track.title;
   doOp(ids[0],'time',{time:1,playing:true});doOp(ids[0],'memorized');
   const urls=[];
   ids.slice(1).forEach((id,i)=>{
     urls.push(out[ids[i]].track.url);
     doOp(ids[i],'time',{time:1,playing:true});doOp(ids[i],'invite');
     doOp(id,'listen');doOp(id,'heard');
   });
   return [out[ids.at(-1)].mode,new Set(urls).size];
 },ids);
 for(const team of [['p4','p5','p6'],['p1','p2','p0'],['p5','p6','p4']]){
    assert.equal(await p.evaluate(id=>out[id].mode,team[0]),'check');
    assert.equal((await sing(team))[0],'guess');
    await p.click('[data-song=reveal]');
    const before=team[0]==='p4'?0:1;
    assert.deepEqual(await standing(),{rounds:before,raw:[before,0],pending:team[0]!=='p1',early:true});
    await p.click(team[0]==='p1'?'[data-song=yes]':'[data-song=no]');
    if(team[0]==='p4'){
      assert.match(await p.innerText('.relayview'),/红蓝各答一题.*右上角「结束并入榜」/);
      assert.equal(await p.innerText('[data-song=next]'),'继续加赛');
      assert.equal(await p.locator('[data-song=restart],.song-live').count(),0);
      assert.deepEqual(await standing(),{rounds:1,raw:[1,0],pending:false,early:false});
      await p.click('[data-song=next]');
    }else assert.equal(await p.locator('[data-song=next]').count(),0);
    const after=team[0]==='p5'?2:1;
    assert.deepEqual(await standing(),{rounds:after,raw:[after,0],pending:team[0]==='p1',early:team[0]!=='p5'});
 }
 assert.deepEqual(await p.evaluate(()=>songGame.result()),[2,0]);
 assert.match(await p.innerText('#stage'),/局内分.*右上角「结束并入榜」/s);
 await p.evaluate(()=>{
    songPhone.leave();window.current=null;songGame.leave();
    people[3].online=true;
    people.push({id:'p7',name:'队员7',team:1,online:true});
    pool=Array.from({length:7},(_,i)=>({id:i,title:'保密'+i,artist:'未知',duration:32,lines:[{time:0,content:'操作提示 '+i},{time:12,content:'说明 '+i}]}));
    mount();doOp('p0','ready');h('start');
 });
 assert.equal(await p.evaluate(()=>out.p0.mode),'wait');
 assert.equal(await p.evaluate(()=>out.p0.canLock),undefined);
 await p.evaluate(()=>{['p1','p2','p3'].forEach(id=>doOp(id,'ready'));doOp('p0','lock')});
 assert.equal(await p.evaluate(()=>out.p0.mode),'wait','a phone cannot start the relay');
 assert.equal(await p.locator('.song-source').count(),0);
 assert(await p.evaluate(()=>out.p4.canListen));
 await p.evaluate(()=>doOp('p4','free'));
 assert(await p.evaluate(()=>{const u=out.p4.track.url;doOp('p4','next');return out.p4.track.url!==u&&!out.p4.canLock}));
 await p.evaluate(()=>{doOp('p0','next');window.oldCard=out.p0;h('start')});
 assert.equal(await p.evaluate(()=>out.p0.autoplay),true);
 assert.equal(await p.evaluate(()=>out.p0.track.title===oldCard.track.title),false);
 assert.equal(await p.evaluate(()=>{const current=out.p0;songGame.input('p0',{op:'next',token:oldCard.token});doOp('p0','next');doOp('p0','lock');return current.token===out.p0.token}),true);
 assert.equal(await p.evaluate(()=>out.p0.mode),'memory');
 const target=await p.evaluate(()=>out.p0.track.url);
 const waits=await p.evaluate(()=>Array.from({length:6},(_,i)=>{if(i)doOp('p2','next');return out.p2.track.url}));
 assert.equal(new Set(waits).size,6);
 assert.ok(!waits.includes(target));
 const melody=await p.evaluate(()=>out.p0.track.title);
 assert.match(melody,/^保密/);
 assert(await p.evaluate(()=>out.p0.track.lines.length===2));
 assert(await p.evaluate(title=>Object.values(out).slice(1).every(x=>!JSON.stringify(x).includes(title)),melody));
 assert(!(await p.innerText('#stage')).includes(melody));
 assert.equal(await p.locator('#stage .song-lines').count(),0);
 await p.evaluate(()=>h('cover'));
 assert((await p.innerText('#stage .song-source')).includes(melody));
 await p.evaluate(()=>h('cover'));
 assert(!(await p.innerText('#stage')).includes(melody));
 await p.evaluate(()=>h('cover'));
 assert.equal(await p.evaluate(()=>Object.values(out).filter(x=>x.track && x.mode!=='standby').length),5);
 await p.evaluate(()=>doOp('p0','memorized'));
 assert.equal(await p.evaluate(()=>out.p0.mode),'memory','cannot confirm before playback');
 await p.evaluate(()=>{doOp('p0','time',{time:1,playing:true});doOp('p0','memorized');doOp('p1','time',{time:13,playing:true})});
 assert.equal(await p.locator('#stage progress').evaluate(el=>el.value),0);
 assert.equal(await p.evaluate(()=>out.p0.melody),melody);
 assert.notEqual(await p.evaluate(()=>out.p0.track.title),melody);
 await p.evaluate(()=>doOp('p0','invite'));
 assert.equal(await p.evaluate(()=>out.p1.mode),'wait','no invitation while the distractor is still loading');
 await p.evaluate(()=>{doOp('p0','time',{time:13,playing:true});doOp('p0','invite')});
 assert.equal(await p.evaluate(()=>out.p1.track),undefined);
 assert(!(await p.evaluate(()=>JSON.stringify(out.p1))).includes(melody));
 assert.match(await p.innerText('#stage .song-current'),/说明/);
 assert((await p.innerText('#stage .song-source')).includes(melody));
 assert((await p.innerText('#stage .song-now')).includes(await p.evaluate(()=>out.p0.track.title)));
 assert.notEqual(await p.evaluate(()=>out.p0.track.url),target);
 assert.equal(await p.evaluate(()=>{let token=out.p0.token;people[0].online=false;songGame.roster();people[0].online=true;songGame.roster();return out.p0.token===token}),true);
 await p.evaluate(()=>{window.obsolete=out.p1.token;h('restart');songGame.input('p1',{op:'listen',token:obsolete})});
 assert.deepEqual(await p.evaluate(()=>[out.p0.mode,out.p0.autoplay,out.p1.mode]),['memory',true,'wait']);
 assert.notEqual(await p.evaluate(()=>out.p0.track.url),target);
 assert.equal(await p.locator('#stage .song-lines').count(),0);
 assert(!(await p.innerText('#stage')).includes(await p.evaluate(()=>out.p0.track.title)));
 await p.evaluate(()=>{doOp('p0','time',{time:1,playing:true});doOp('p0','memorized')});
 assert.equal(await p.evaluate(()=>out.p0.mode),'sing');
 assert.equal(await p.evaluate(()=>{people[0].team=1;songGame.roster();return out.p0.mode}),'standby');
 assert.equal(await p.evaluate(()=>out.p0.melody),undefined);
 assert.equal(await p.evaluate(()=>{songGame.leave();songGame.roster();return songGame.result()}),null);
 // Replace only the browser media boundary. No audio bytes are loaded, synthesized or played.
 await p.evaluate(()=>{
   window.denied=true;
   window.Audio=class {
     constructor(){window.device=this;this.currentTime=0;this.paused=true}
     getAttribute(){return this.src}
     removeAttribute(){this.src=''}
     load(){this.currentTime=0}
     pause(){this.paused=true;this.onpause?.()}
     async play(){
       if(window.denied){window.denied=false;throw new DOMException('gesture','NotAllowedError')}
       this.paused=false;this.onplaying?.();
     }
   };
   people[0].team=0;mount();as('p0');f('ready');
 });
 assert.equal(await p.evaluate(()=>out.p0.mode),'check','failed initial playback cannot mark a phone ready');
 await phoneTap('ready');
 await p.waitForFunction(()=>out.p0.mode==='wait' && !device.paused);
 await p.evaluate(()=>{['p1','p2','p3'].forEach(id=>doOp(id,'ready'));denied=true;f('next')});
 assert.equal(await p.isDisabled('[data-song="start"]'),true,'Blocked waiting audio must invalidate readiness');
 assert.match(await p.innerText('#stage .song-seat:first-child'),/继续/);
 await phoneTap('play');
 assert.equal(await p.isEnabled('[data-song="start"]'),true,'Playback restores readiness without confirming twice');
 await phoneTap('play');
 assert.equal(await p.evaluate(()=>device.paused),true);
 assert.equal(await p.isEnabled('[data-song="start"]'),true,'An intentional pause is not a loading failure');
 await phoneTap('next');
 assert.equal(await p.isEnabled('[data-song="start"]'),true,'A successful track change must clear the waiting warning');
 await p.evaluate(()=>device.onerror());
 assert.equal(await p.isDisabled('[data-song="start"]'),true);
 await phoneTap('play');
 await p.evaluate(()=>{denied=true;h('start')});
 assert.deepEqual(await p.evaluate(()=>[out.p0.mode,device.paused]),['memory',true]);
 await phoneTap('play');
 assert.deepEqual(await p.evaluate(()=>[device.loop,device.paused]),[true,false]);
 const reconnect = async action => {
   await p.evaluate(()=>{device.currentTime=13.75});
   await p.waitForFunction(()=>document.querySelector('#stage progress').value===13.75);
   const old=await p.evaluate(op=>{
     const card=out.p0;
     songPhone.leave();people[0].online=false;songGame.roster();doOp('p0',op);
     return [card.mode,card.token];
   },action);
   await p.evaluate(()=>{people[0].online=true;songGame.roster()});
   assert.deepEqual(await p.evaluate(()=>[out.p0.mode,out.p0.token]),old,'Disconnected phones cannot advance');
   assert.equal(await p.locator('#control progress').evaluate(bar=>bar.value),13.75);
   if(await p.evaluate(()=>device.paused)) await phoneTap('play');
   assert.equal(await p.evaluate(()=>device.currentTime),13.75);
 };
 await reconnect('memorized');
 await phoneTap('memorized');
 await p.waitForFunction(()=>out.p0.mode==='sing' && !device.paused);
 await p.evaluate(()=>{device.currentTime=14});
 await p.waitForFunction(()=>document.querySelector('#stage progress').value===14);
 assert.match(await p.innerText('#control .song-current'),/说明/);
 assert.match(await p.innerText('#stage .song-current'),/说明/);
 await reconnect('invite');
 await p.evaluate(()=>{device.onwaiting();doOp('p0','invite')});
 assert.match(await p.innerText('#stage .song-status'),/已暂停/);
 assert.match(await p.innerText('#stage .song-current'),/说明/);
 assert.equal(await p.evaluate(()=>out.p1.mode),'wait');
 await p.evaluate(()=>{device.onplaying();device.currentTime=0.3});
 await p.waitForFunction(()=>document.querySelector('#stage progress').value===0.3);
 assert.match(await p.innerText('#stage .song-current'),/操作提示/);
 await p.evaluate(()=>{songGame.roster()});
 assert.equal(await p.evaluate(()=>device.currentTime),0.3);
 await p.evaluate(()=>{Party.refresh=async()=>{Party.url=id=>'/new/'+id};doOp('p0','retry')});
 await p.waitForFunction(()=>out.p0.track.url.startsWith('/new/'));
 await p.evaluate(()=>songPhone.leave());
 assert.deepEqual(await p.evaluate(()=>[device.paused,device.src]),[true,'']);
 // A waiting song that fails at a track boundary must not prevent the receiver from listening.
 await p.evaluate(()=>{as('p1');denied=true;device.onended()});
 assert.match(await p.innerText('#stage .song-seat:nth-child(2)'),/继续/);
 assert.equal(await p.evaluate(()=>device.loop),false);
 assert.deepEqual(await p.evaluate(()=>{doOp('p0','invite');return [device.paused,device.src,out.p1.mode]}),[true,'','receiver']);
 await phoneTap('listen');
 assert.equal(await p.evaluate(()=>{f('heard');return out.p1.mode}),'listen','an accidental second tap must not accept the handoff');
 await phoneTap('heard');
 assert.deepEqual(await p.evaluate(()=>[out.p1.mode,device.loop,device.paused]),['sing',true,false]);
 assert.equal(await p.evaluate(()=>out.p1.melody),undefined);
 await p.evaluate(()=>songPhone.leave());
 // The selected size allocates visible slots, but only connected people sing.
 await p.evaluate(()=>{
   window.current=null;
   window.people=Array.from({length:10},(_,i)=>({id:'p'+i,team:i<5?0:1,online:i!==9,name:'队员'+i}));
   Party.headcount=()=>9;
   mount();
 });
 const roster=()=>p.evaluate(()=>people.filter(p=>p.online&&out[p.id]?.mode==='check')
   .sort((a,b)=>out[a.id].seat-out[b.id].seat).map(p=>[p.id,out[p.id].role]));
 assert.deepEqual(await roster(),[['p0','首唱'],['p1','接唱'],['p2','接唱'],['p3','接唱'],['p4','猜手']]);
 assert.equal(await p.locator('.song-empty').count(),0);
 for(const ids of [['p0','p1','p2','p3','p4'],['p5','p6','p7','p8']]){
   assert.deepEqual(await order(),ids);
   assert.deepEqual(await sing(ids),['guess',ids.length-1]);
   await p.evaluate(id=>doOp(id,'submit',{picks:[out[id].options.indexOf(answer)]}),ids.at(-1));
   assert.equal(await p.innerText('[data-song=next]'),ids[0]==='p0'?'下一题':'继续加赛');
   if(ids[0]==='p5'){
     assert.equal(await p.locator('[data-live-choice][data-answer][data-chosen=true]').count(),1);
     assert.match(await p.innerText('.relayview'),/红蓝各答一题.*右上角「结束并入榜」/);
     assert.deepEqual(await standing(),{rounds:1,raw:[1,1],pending:false,early:false});
   }
   await p.click('[data-song=next]');
 }
 assert.deepEqual(await standing(),{rounds:1,raw:[1,1],pending:false,early:true});
 assert.deepEqual(await roster(),[['p1','首唱'],['p2','接唱'],['p3','接唱'],['p4','接唱'],['p0','猜手']]);
 await p.evaluate(()=>{['p1','p2','p3','p4','p0'].forEach(id=>doOp(id,'ready'));h('start');h('restart')});
 assert.equal(await p.evaluate(()=>out.p1.mode),'memory');
 assert.deepEqual(await standing(),{rounds:1,raw:[1,1],pending:false,early:true},'restarting a relay must preserve completed scores');
 await p.evaluate(()=>{songGame.leave();Party.headcount=()=>10;people[4].online=false;mount()});
 assert.equal(await p.locator('.song-empty').count(),1);
 await p.evaluate(()=>{people[9].online=true;songGame.roster()});
 assert.equal(await p.locator('.song-empty').count(),1,'a blue arrival must not fill a red vacancy');
 await p.evaluate(()=>{people[4].online=true;songGame.roster()});
 assert.equal(await p.locator('.song-empty').count(),0);
 assert.deepEqual(await roster(),[['p0','首唱'],['p1','接唱'],['p2','接唱'],['p3','接唱'],['p4','猜手']]);
 assert.deepEqual(await sing(['p0','p1','p2','p3','p4']),['guess',4]);
 await p.evaluate(()=>songGame.leave());
 assert.equal(await standing(),null);
 await p.evaluate(()=>{people=people.slice(0,2);Party.trial=()=>true;mount()});
 assert.equal(await standing(),null);
 assert.doesNotMatch(await p.innerText('#stage'),/「结束并入榜」|红蓝各答/);
 await p.evaluate(()=>songGame.leave());
 assert.deepEqual(errors,[]);
 console.log('Song checks passed');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
