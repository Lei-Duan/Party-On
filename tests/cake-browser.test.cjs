const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const {existsSync} = require('node:fs');
const {join}=require('node:path');
const pub = join(__dirname,existsSync(join(__dirname,'../public/base.css'))?'../public':'../../../outputs/GameNight/public');
const file = f => existsSync(join(__dirname,f))?join(__dirname,f):join(pub,f);
async function run(browser) {
  const page=await browser.newPage({viewport:{width:1360,height:820}});
  page.on('pageerror',err=>{throw err});
  await page.setContent('<main id="stage"></main><div id="control"></div>');
  for(const f of ['base.css','screens.css','cake.css','app.css']) if(existsSync(file(f))) await page.addStyleTag({path:file(f)});
  for(const f of ['art.js','helpers.js','levels.js','cake.js','cake-phone.js']) if(existsSync(file(f))) await page.addScriptTag({path:file(f)});
  await page.addScriptTag({content:`
    const players=[{id:'a',name:'<svg onload=x>',team:0,online:true}];
    const sent=[],cards=new Map();
    const Party={players:()=>players,esc:s=>String(s).replaceAll('<','&lt;'),send(id,d){
      if(!d){sent.push(id);cakeGame.input('a',id)}
      else {cards.set(id,d); if(id==='a') cakePhone.update(d)}
    },me:()=>players[0]};
    const mount=()=>{stage.innerHTML=cakeGame.html();cakeGame.start()};
    let tick=0, raf;
    window.requestAnimationFrame=f=>{raf=f;return 1};
    window.cancelAnimationFrame=()=>{raf=null};
    performance.now=()=>tick;
    const advance=ms=>{const step=ms>10000?125:20; for(let t=0;t<ms;t+=step){tick+=step;raf?.(tick)}};
  `});
  assert.ok(await page.evaluate(()=>typeof cakeGame.html==='function' && typeof cakePhone==='object'),'game and phone controllers must load');
  await page.evaluate(()=>mount());
  const standing=()=>page.evaluate(()=>cakeGame.standing());
  assert.deepEqual(await standing(),{rounds:0,raw:[0,0],early:true});
  const button=s=>page.locator('[data-cake="'+s+'"]').first().click({timeout:2000});
  assert.equal(await page.locator('#stage select').count(),1,'both teams use a single course picker');
  assert.equal(await page.locator('#stage svg[onload]').count(),0);
  const picker=page.locator('[data-cake-level]');
  assert.deepEqual(await picker.locator('optgroup').evaluateAll(list=>list.map(g=>g.children.length)),[8,8,8,12,12,12]);
  assert.equal(await page.locator('[data-cake=chapter]').count(),6);
  const sameCourse=async index=>{
    const info=await page.evaluate(i=>{
      const sides=Array.from(document.querySelectorAll('.ckBoards>section'));
      const equal=sel=>sides[0].querySelector(sel).isEqualNode(sides[1].querySelector(sel));
      return [sides.length,equal('.ckFloor'),equal('header span'),equal('header strong'),
        cards.get('a').level===cakeLevels[i].name,document.querySelector('header strong').textContent===cakeLevels[i].secs+' 秒'];
    },index);
    assert.deepEqual(info,[2,true,true,true,true,true],'both lanes start on course '+(index+1));
  };
  await picker.selectOption('25');
  await sameCourse(25);
  await button('go');
  await sameCourse(25);
  assert.equal(await picker.count(),0,'level is locked while playing');
  const lights=()=>page.locator('.ckBoards section:first-child .ckFloor').first().evaluate(el=>
    Array.from(el.querySelectorAll('.ckSignal'),bar=>Array.from(bar.parentNode.querySelectorAll('text')).some(t=>t.textContent==='通'&&t.getClientRects().length>0)));
  assert.deepEqual(await lights(),[true,false]);
  await page.evaluate(()=>advance(3000));
  assert.deepEqual(await lights(),[false,true]);
  await button('pause');await button('return');
  await page.click('[data-cake=chapter][data-start="48"]');
  assert.equal(await picker.inputValue(),'48');
  await sameCourse(48);
  await picker.selectOption('59');
  await sameCourse(59);
  await button('more');await sameCourse(0);
  await button('prev');await sameCourse(59);
  await button('go');await sameCourse(59);
  const tasks=await page.locator('.ckTasks').allTextContents();
  assert.equal(tasks.length,2);
  assert.equal(tasks[0],tasks[1]);
  assert((await page.locator('.ckTasks span').count())>=12);
  assert(!/NaN|undefined/.test(await page.innerText('#stage')));
  await page.evaluate(()=>advance(2000));
  await button('pause');await button('retry');await sameCourse(59);
  await button('pause');await button('return');await sameCourse(59);
  await picker.selectOption('23');
  assert.ok((await page.locator('#stage').innerText()).includes('零点前的最后一单'));
  await picker.selectOption('0');
  if(process.env.CAKE_SHOTS)await page.screenshot({path:'setup.png'});
  await button('go');
  await page.evaluate(()=>advance(40));
  if(process.env.CAKE_SHOTS)await page.screenshot({path:'race.png'});
  const stick=page.locator('[data-cake-stick]');
  await stick.scrollIntoViewIfNeeded();
  const b=await stick.boundingBox();
  await page.mouse.move(b.x+b.width*.85,b.y+b.height*.28);await page.mouse.down();
  assert.ok(await page.evaluate(()=>sent.at(-1)?.x>.4 && sent.at(-1).y<-.2));
  await page.evaluate(()=>{cakeGame.roster();window.dispatchEvent(new Event('blur'))});
  assert.ok(await page.evaluate(()=>sent.at(-1).x===0 && sent.at(-1).y===0));
  await page.mouse.up();
  // Phones can dispatch more than 65 moves per second. The dead zone must remain silent.
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
  const chatter=await page.evaluate(()=>{
    const pad=document.querySelector('[data-cake-stick]'),r=pad.getBoundingClientRect();
    const before=sent.length;
    for(let i=0;i<100;i++) pad.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,pointerId:1,clientX:r.left+r.width/2+i%4,clientY:r.top+r.height/2}));
    return sent.length-before;
  });
  await page.mouse.up();
  assert.equal(chatter,0);
  await button('pause');await page.evaluate(()=>advance(50000));
  assert.equal(await page.evaluate(()=>cakeGame.result()),null);
  await button('retry');
  const tray=page.locator('.ckTray').first();
  const start=await tray.getAttribute('transform');
  await page.keyboard.down('d');await page.evaluate(()=>advance(500));await page.keyboard.up('d');
  assert.equal(await tray.getAttribute('transform'),start,'keyboard cannot bypass a phone seat');
  await page.evaluate(()=>{
    const push=x=>cakeGame.input('a',{token:cards.get('a').token,x,y:0,turn:0});
    for(let i=0;i<45;i++){push(1);advance(100)}
    push(0);advance(1600);
  });
  assert.ok((await page.locator('#stage').innerText()).includes('送达'));
  assert.deepEqual(await standing(),{rounds:0,raw:[0,0],early:true},'one side still running');
  await page.evaluate(()=>advance(70000));
  assert.deepEqual(await standing(),{rounds:1,raw:[3,0],early:true});
  assert.equal(await page.evaluate(()=>cakeGame.result()),null);
  await button('next');await sameCourse(1);
  await picker.selectOption('59');
  await button('go');await page.evaluate(()=>advance(180000));
  await button('next');await sameCourse(0);
  await button('go');await page.evaluate(()=>advance(92000));
  assert.deepEqual(await page.evaluate(()=>cakeGame.result()),[3,0]);
  assert.deepEqual(await standing(),{rounds:3,raw:[3,0],early:false});
  await page.evaluate(()=>{cakeGame.leave();cakePhone.leave();mount()});
  assert.equal(await page.evaluate(()=>cakeGame.result()),null);
  await button('practice');
  await page.keyboard.down('d');await page.evaluate(()=>advance(4540));await page.keyboard.up('d');await page.evaluate(()=>advance(1600));
  assert.equal(await page.evaluate(()=>cakeGame.result()),null);
  assert.deepEqual(await standing(),{rounds:0,raw:[0,0],early:true},'keyboard practice does not count');
  // A disconnect on one side must never cancel another team's continuous push.
  await page.evaluate(()=>{
    cakeGame.leave();cakePhone.leave();
    for(let i=1;i<7;i++) players.push({id:'player'+i,name:'队员'+i,team:i<4?0:1,online:true});
    mount();
  });
  await picker.selectOption('37');
  await button('go');
  assert.ok(await page.evaluate(()=>players.every(p=>cards.get(p.id).active&&cards.get(p.id).level===cakeLevels[37].name)));
  await button('pause');await button('return');
  await picker.selectOption('0');
  await button('go');
  await page.evaluate(()=>advance(20));
  const group=await page.evaluate(()=> {
    const before=cards.get('a').token;
    players[6].online=false;
    cakeGame.roster();
    const after=cards.get('a').token;
    const seats=cards.get('player5').n;
    const position=cards.get('player5').position;
    players[6].online=true;
    cakeGame.roster();
    return [before===after,seats,cards.get('player6').seat,position];
  });
  assert.deepEqual(group,[true,3,3,'右下']);
  await page.evaluate(()=>{
    players.push({id:'late',name:'中途加入',team:0,online:true});
    players.slice(4,7).forEach(p=>p.online=false);
    cakeGame.roster();
  });
  assert.deepEqual(await page.evaluate(()=>[cards.get('late').seat,cards.get('late').active,cards.get('a').n]),[0,false,4]);
  assert.match(await page.innerText('#stage'),/全队离线/);
  assert.equal(await page.locator('[data-cake=resume]').isDisabled(),true);
  const clocks=page.locator('.ckBoards header strong');
  const frozen=await clocks.allTextContents();
  await page.evaluate(()=>advance(90000));
  assert.deepEqual(await clocks.allTextContents(),frozen);
  await page.evaluate(()=>{
    players.slice(4,7).forEach(p=>p.online=true);
    cakeGame.roster();
  });
  await button('resume');
  await page.evaluate(()=>{
    for(let i=0;i<45;i++) {
      for(const p of players) cakeGame.input(p.id,{token:cards.get(p.id).token,x:1,y:0,turn:1});
      advance(100);
    }
    for(const p of players) cakeGame.input(p.id,{token:cards.get(p.id).token,x:0,y:0,turn:0});
    advance(1600);
  });
  assert.equal(await page.locator('.ckBanner:visible').count(),2);
  assert.deepEqual(await standing(),{rounds:1,raw:[3,3],early:true},'3 vs 4 full crews deliver together');
  assert.equal(await page.evaluate(()=>cards.get('a').active),false);
  await button('next');
  assert.equal(await page.evaluate(()=>cards.get('late').n),5);
  await button('go');
  await page.evaluate(()=>{players.slice(4,7).forEach(p=>p.online=false);cakeGame.roster();players.splice(4,3);cakeGame.roster()});
  await button('resume');
  assert.match(await page.locator('.ckSeats').last().innerText(),/键盘/);
  // Restore the removed blue seats before verifying that the practice
  // notification reaches both teams. Removed ids only have stale cards.
  await page.evaluate(()=>{
    cakeGame.leave();cakePhone.leave();
    players.pop();
    for(let i=4;i<=6;i++) players.push({id:'player'+i,name:'队员'+i,team:1,online:true});
    cards.clear();
    mount();
  });
  await button('practice');
  await page.evaluate(()=>advance(100));
  assert.equal(await page.evaluate(()=>cards.get('player5').hint),'大屏正在练习');
  await page.evaluate(()=>{cakeGame.leave();cakePhone.leave()});
  await page.evaluate(()=>{
    players.splice(2); Party.trial=()=>true;
    mount();
  });
  assert.equal(await page.locator('#stage select').count(),1,'trial skips the empty blue lane');
  assert.equal(await page.locator('#stage select option').count(),60);
  await page.selectOption('#stage select','48');
  assert(await page.locator('.ckMap').evaluate(map=>{
    const bounds=map.getBoundingClientRect();
    return [...map.querySelectorAll('.ckHandle circle')].every(el=>{
      const r=el.getBoundingClientRect();
      return r.left>=bounds.left&&r.top>=bounds.top&&r.right<=bounds.right&&r.bottom<=bounds.bottom;
    });
  }),'the top-left start must keep both handle numbers visible');
  await page.selectOption('#stage select','0');
  await button('prev');
  assert.equal(await page.inputValue('#stage select'),'59');
  assert(!/NaN|undefined/.test(await page.innerText('#stage')));
  await button('more');
  assert.equal(await page.inputValue('#stage select'),'0');
  assert.equal(await page.locator('.ckHandle').count(),2);
  assert.match(await page.innerText('#stage'),/空位/);
  assert.equal(await page.locator('[data-cake=practice]').count(),0);
  for(let i=0;i<3;i++){
    await page.selectOption('#stage select','0');
    await button('go');
    assert.deepEqual(await page.evaluate(()=>players.map(p=>[cards.get(p.id).active,cards.get(p.id).n])),[[true,2],[true,2]]);
    if(!i){
      await button('pause');await button('retry');
      await page.evaluate(()=>{players[1].online=false;cakeGame.roster();players[1].online=true;cakeGame.roster()});
    }
    await page.evaluate(()=>{
      for(let i=0;i<45;i++){
        for(const p of players)cakeGame.input(p.id,{token:cards.get(p.id).token,x:1,y:0,turn:0});
        advance(100);
      }
      for(const p of players)cakeGame.input(p.id,{token:cards.get(p.id).token,x:0,y:0,turn:0});
      advance(1600);
    });
    assert.equal(await page.locator('.ckBanner:visible').count(),1);
    assert.equal(await page.evaluate(()=>cards.get('a').active),false);
    if(i<2)await button('next');
  }
  assert.deepEqual(await page.evaluate(()=>cakeGame.result()),[9,0]);
  assert.equal(await standing(),null);
  assert(!/计入总榜|蓝队获胜|平局|NaN|undefined/.test(await page.innerText('#stage')));
  await page.evaluate(()=>{cakeGame.leave();cakePhone.leave();delete Party.trial;mount()});
  assert.equal(await page.locator('#stage select').count(),1,'both teams use a single course picker');
  await page.evaluate(()=>{cakeGame.leave();cakePhone.leave()});
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>{document.querySelector('main').style.display='none';cakePhone.update({token:'play',seat:2,team:0,n:4,active:true,level:'那颗红草莓',hint:'取草莓'})});
  if(process.env.CAKE_SHOTS)await page.screenshot({path:'phone.png'});
  assert.ok(await page.evaluate(()=>document.body.scrollWidth<=390));
  console.log('Cake desktop and phone checks passed');
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,headless:true});try{await run(browser)}finally{await browser.close()}})();
