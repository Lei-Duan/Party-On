const fs=require('node:fs'), assert=require('node:assert/strict'), path=require('node:path');
const {chromium}=require('playwright');
const files=fs.existsSync(path.join(__dirname,'scenes.js'))?__dirname:'public';
(async()=>{
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
try{
const host=await browser.newPage({viewport:{width:1280,height:720}}), phone=await browser.newPage({viewport:{width:390,height:844}});
const errors=[];
for(const tab of [host,phone]){
  tab.on('pageerror',e=>errors.push(e.message));
  await tab.setContent('<main id="stage"><div id="control"></div></main>');
  for(const file of ['base.css','screens.css','app.css','scenes.css']){
    const p=path.join(file==='scenes.css'?files:'public',file);
    if(fs.existsSync(p))await tab.addStyleTag({path:p});
  }
  await tab.evaluate(()=>{
    window.Party={esc:s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'),players:()=>people,
      send:(...args)=>{if(args.length===2)cards[args[0]]=structuredClone(args[1]);else window.packet=args[0]}};
    window.begin=n=>{
      window.people=Array.from({length:n},(_,i)=>({id:'u'+i,name:i?'玩家'+i:'<img src=x>',team:i%2,online:true}));
      window.cards={};window.scenesGame?.leave();
      if(window.scenesGame){stage.innerHTML=scenesGame.html();scenesGame.start()}
    };
  });
}
await host.addScriptTag({path:'public/helpers.js'});
for(const [tab,file,name] of [[host,'scenes.js','scenesGame'],[phone,'scenes-phone.js','scenesPhone']]){
  const p=path.join(files,file);
  if(fs.existsSync(p))await tab.addScriptTag({content:fs.readFileSync(p,'utf8')+'; window.'+name+'='+name});
}
await host.clock.install();
const begin=n=>host.evaluate(n=>begin(n),n), all=()=>host.evaluate(()=>cards);
const run=act=>host.evaluate(a=>document.querySelector('[data-scenes="'+a+'"]').click(),act);
const input=(id,x)=>host.evaluate(([id,x])=>scenesGame.input(id,x),[id,x]);
const role=(data,r)=>Object.keys(data).filter(id=>data[id].role===r);
const send=(id,round,text)=>input(id,{action:'write',round,text});
const vote=(id,round,index)=>input(id,{action:'vote',round,index});
const score=()=>host.evaluate(()=>scenesGame.result());
const standing=()=>host.evaluate(()=>scenesGame.standing());
const show=card=>phone.evaluate(c=>scenesPhone.update(c),card);
const trial=()=>host.evaluate(()=>{
 scenesGame.leave();Party.trial=()=>true;begin(2);
 people.forEach(person=>person.team=0);scenesGame.roster();
});
const online=(i,value)=>host.evaluate(([i,value])=>{people[i].online=value;scenesGame.roster()},[i,value]);
const cast=async(id,index)=>{
 await phone.click('[data-scenes="'+index+'"]');
 await input(id,await phone.evaluate(()=>packet));
};
await trial();
for(const round of [1,2]){
 assert.deepEqual(role(await all(),'writer'),['u0','u1']);
 await run('start');
 await send('u0',round,'我写甲');await send('u1',round,'我写乙');
 const cards=await all();
 assert.deepEqual(cards.u0.options,['我写乙']);
 assert.deepEqual(cards.u1.options,['我写甲']);
 for(const id of ['u0','u1']){
  await show(cards[id]);
  assert.equal(await phone.locator('[data-scenes]').count(),1);
  await cast(id,0);
 }
 assert.equal((await all()).u0.phase,'reveal');
 assert.deepEqual((await all()).u0.results.map(r=>r.count),[1,1]);
 assert.equal(await standing(),null);
 if(round===1)await run('next');
}
assert(!/计入总榜|蓝队获胜|两队平局/.test(await host.innerText('#stage')));
await host.evaluate(()=>{delete Party.trial});
for(const n of [4,5,6,7,8,9,10,11,12,13,14]){
 await begin(n);
 const seats=await all(), ids=Object.keys(seats);
 assert.equal(ids.length,n);
 assert.deepEqual(role(seats,'writer'),ids);
 assert(Object.values(seats).every(c=>!c.pair&&!c.options));
 assert.equal(await host.locator('img').count(),0);
 await run('start');
 const pair=(await all()).u0.pair;
 assert.equal(pair.length,2);
 for(const c of Object.values(await all()))assert.deepEqual(c.pair,pair);
 for(const invalid of ['  ','1234567890123456','有\n换行'])await send('u0',1,invalid);
 assert.equal((await all()).u0.mine,'');
 await show((await all()).u0);await phone.fill('#sc-text','<b>草稿</b>');
 await online(1,false);await show((await all()).u0);
 assert.equal(await phone.inputValue('#sc-text'),'<b>草稿</b>');
 assert(await phone.locator('#sc-text').evaluate(input=>input===document.activeElement));
 await online(1,true);
 await phone.click('form button');await input('u0',await phone.evaluate(()=>packet));
 assert.equal((await all()).u0.mine,'<b>草稿</b>');
 const lines=ids.map((id,i)=>i===1?'<img src=y>':'回答'+i);
 for(let i=0;i<n-1;i++)await send(ids[i],1,lines[i]);
 const before=await all();
 assert(!JSON.stringify(before[ids.at(-1)]).includes('回答0'));
 assert(!(await host.innerText('#stage')).includes('回答0'));
 assert.equal(before.u0.mine,'回答0');
 assert.equal(before.u0.phase,'write');
 await send(ids.at(-1),1,lines.at(-1));
 const ballots=await all(), labels=new Map();
 assert.deepEqual(role(ballots,'judge'),ids);
 for(const [i,id] of ids.entries()){
  const c=ballots[id];
  assert.equal(c.phase,'vote');
  assert.equal(c.results,undefined);
  assert.equal(c.locked,undefined);
  assert(!JSON.stringify(c).includes('玩家'));
  assert.deepEqual(c.options.slice().sort(),lines.filter((_,j)=>i!==j).sort());
  assert.equal(c.labels.length,n-1);
  c.options.forEach((line,j)=>{
   const label=c.labels[j];
   if(labels.has(line))assert.equal(label,labels.get(line));
   labels.set(line,label);
  });
 }
 assert.deepEqual([...labels.values()].sort(),Array.from('ABCDEFGHIJKLMN'.slice(0,n)));
 assert.equal(await host.locator('img').count(),0);
 await show(ballots.u0);
 assert.equal(await phone.locator('img').count(),0);
 assert.equal(await phone.locator('[data-scenes]').count(),n-1);
 assert.ok(await phone.evaluate(()=>document.body.scrollWidth<=390));
 for(const i of [-1,n-1,0.1,'0'])await vote('u0',1,i);
 assert.equal((await all()).u0.locked,undefined);
 // The same answer can have a different local index on each phone.
 const first=ballots.u0.options.indexOf(lines[1]);
 await cast('u0',first);
 await online(0,false);await online(0,true);
 assert.equal((await all()).u0.locked,first);
 assert.deepEqual((await all()).u0.options,ballots.u0.options);
 await vote('u0',1,(first+1)%(n-1));
 assert.equal((await all()).u0.locked,first);
 assert.equal((await all()).u1.locked,undefined);
 assert.deepEqual(await standing(),{rounds:0,raw:[0,0],early:true});
 for(const id of ids.slice(1))await vote(id,1,ballots[id].options.indexOf(lines[0]));
 const reveal=(await all()).u0;
 assert.equal(reveal.phase,'reveal');
 assert.equal(reveal.results.length,n);
 for(const [i,line] of lines.entries()){
  const r=reveal.results[reveal.options.indexOf(line)];
  assert.equal(r.count,i===0?n-1:i===1?1:0);
  assert.equal(r.team,i%2);
  assert.equal(r.by,i?'玩家'+i:'<img src=x>');
 }
 assert.deepEqual(reveal.score,[n-1,1]);
 assert.deepEqual(await standing(),{rounds:1,raw:[n-1,1],early:true});
 assert.equal(await score(),null);
 await show(reveal);assert.equal(await phone.locator('img').count(),0);
 await run('next');
 assert.deepEqual(role(await all(),'writer'),ids);
 assert(Object.values(await all()).every(c=>!c.pair&&!c.options&&!c.mine));
 await run('start');
 assert.notDeepEqual((await all()).u0.pair,pair);
 await send('u0',1,'stale');
 assert.equal((await all()).u0.mine,'');
 for(const id of ids.slice(1))await send(id,2,'第二题'+id);
 await host.clock.fastForward(30300);
 assert.equal((await all()).u0.phase,'missing');
 assert.equal(await host.textContent('[data-scenes=extend]'),'补交 20 秒');
 await run('extend');
 const extra=(await all()).u0;
 assert(extra.ms>19000&&extra.ms<=20000);
 await show(extra);
 assert.equal(await phone.textContent('.sc-time'),'20 秒');
 await host.clock.fastForward(11500);
 assert.equal((await all()).u0.phase,'write');
 if(n===8){
  await host.clock.fastForward(8800);
  assert.equal((await all()).u0.phase,'missing');
  await run('extend');
  await host.clock.fastForward(18000);
 }
 await send('u0',2,'补交');
 const ballot=(await all()).u0;
 assert.equal(ballot.phase,'vote');
 await vote('u0',1,0);
 assert.equal((await all()).u0.locked,undefined);
 await vote('u0',2,ballot.options.indexOf('第二题u1'));
 await host.clock.fastForward(16000);
 assert.equal((await all()).u1.phase,'vote');
 await host.clock.fastForward(14500);
 assert.deepEqual(await score(),[n-1,2]);
 assert.deepEqual(await standing(),{rounds:2,raw:[n-1,2],early:false});
}
// Completion must not wait on a removed seat. A disconnected seat can still return.
const remove=id=>host.evaluate(id=>{people=people.filter(p=>p.id!==id);scenesGame.roster()},id);
await begin(8);await run('start');
for(let i=0;i<7;i++)await send('u'+i,1,'第一轮'+i);
await online(7,false);
assert.equal((await all()).u0.phase,'write');
await remove('u7');
assert.equal((await all()).u0.phase,'vote');
for(let i=0;i<6;i++)await vote('u'+i,1,0);
await online(6,false);
assert.equal((await all()).u0.phase,'vote');
await remove('u6');
assert.equal((await all()).u0.phase,'reveal');
assert.equal((await all()).u0.results.reduce((sum,r)=>sum+r.count,0),6);
await host.clock.fastForward(32000);
assert.equal((await standing()).raw.reduce((a,b)=>a+b),6);
// A departure before the final tap must not make the completion threshold stale.
await begin(8);await run('start');
await remove('u7');
for(let i=0;i<7;i++)await send('u'+i,1,'独立回答'+i);
assert.equal((await all()).u0.phase,'vote');
await remove('u6');
for(let i=0;i<6;i++)await vote('u'+i,1,0);
assert.equal((await all()).u0.phase,'reveal');
// A spectator who arrives after Start cannot receive a prompt or vote until the next round.
await begin(9);await run('start');
await host.evaluate(()=>{people.push({id:'late',name:'候补',team:1,online:true});scenesGame.roster()});
const checkGuest=async()=>{
 const guest=(await all()).late;
 assert.equal(guest.role,'guest');
 assert(!guest.pair&&!guest.options&&!guest.results&&!guest.mine);
 await show(guest);
 assert.equal(await phone.locator('input,button,.sc-line,.sc-prompts').count(),0);
};
await checkGuest();await send('late',1,'无效答案');
for(let i=0;i<9;i++)await send('u'+i,1,'重复的句子');
await checkGuest();await vote('late',1,0);
for(const id of role(await all(),'judge')){
 assert.equal((await all())[id].options.length,8);
 await vote(id,1,0);
}
await checkGuest();
assert.equal((await all()).u0.score.reduce((a,b)=>a+b),9);
await run('next');assert.equal((await all()).late.role,'writer');
// A partial round only lists submitted lines. A sole author cannot vote for their own answer.
await begin(4);await run('start');await host.clock.fastForward(30300);await run('skip');
assert.deepEqual((await all()).u0.score,[0,0]);
await run('next');await run('start');await send('u1',2,'仅此一句');
await host.clock.fastForward(30300);await run('skip');
const partial=await all();
assert.deepEqual(partial.u1.options,[]);
await show(partial.u1);assert.equal(await phone.locator('[data-scenes]').count(),0);
await vote('u1',2,0);
for(const id of ['u0','u2','u3']){
 assert.deepEqual(partial[id].options,['仅此一句']);
 await vote(id,2,0);
}
assert.deepEqual(await score(),[0,3]);
// The first private card after a network interruption owns draft recovery.
const writing={role:'writer',phase:'write',round:1,pair:['场景甲','场景乙'],ms:20000};
const pauseEdit=async()=>{
 await show(writing);
 await phone.fill('#sc-text','未交草稿');
 assert(await phone.evaluate(()=>scenesPhone.suspendDraft()));
 assert.equal(await phone.locator('#sc-text').count(),0);
};
await pauseEdit();
await show({...writing,phase:'missing',ms:0});
await show(writing);
assert.equal(await phone.inputValue('#sc-text'),'未交草稿','carry through makeup time');
for(const change of [{round:2},{pair:['另一题','另一场']},{mine:'已确认'}]){
 await pauseEdit();
 await show({...writing,...change});
 assert.equal(await phone.inputValue('#sc-text'),change.mine||'','never import stale drafts');
}
await pauseEdit();
await phone.evaluate(()=>scenesPhone.leave());
await show(writing);
assert.equal(await phone.inputValue('#sc-text'),'','leaving drops even a matching draft');
await host.evaluate(()=>scenesGame.leave());
assert.equal(await standing(),null);
assert.equal(await score(),null);assert.deepEqual(errors,[]);
console.log('Scenes passed for two-phone practice and 4–14 players, private writing, N-1 ballots, timeouts, reconnects and 390px phone.');
}finally{await browser.close()}
})();
