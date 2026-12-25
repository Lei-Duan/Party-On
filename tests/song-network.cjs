const {chromium} = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const local=fs.existsSync(path.join(__dirname,'song.js'));
const base=path.resolve(__dirname,local?'../../../outputs/GameNight':'..');
const {createParty}=require(path.join(base,'server.cjs'));

(async()=>{
  const size=process.argv.includes('--pairs')?4:8;
  const room=createParty({bind:'127.0.0.1',port:0,media:false});
  await room.start();
  const origin='http://127.0.0.1:'+room.server.address().port;
  const {join}=await (await fetch(origin+'/setup')).json();
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
  const errors=[];
  async function page(width) {
    const p=await browser.newPage({viewport:{width,height:820}});
    p.on('pageerror',err=>errors.push(err.message));
    p.setDefaultTimeout(3800);
    if(local) for(const file of ['song.js','song.css','song-phone.js']) {
      await p.route(origin+'/'+file,route=>route.fulfill({path:path.resolve(__dirname,file)}));
    }
    return p;
  }
  try {
    const gm=await page(1280);
    await gm.goto(origin);
    const clients=await Promise.all(Array.from({length:size},async(_,i)=>{
      const p=await page(360);
      // Observe the private cards on the wire so a hidden answer is caught even if never rendered.
      await p.addInitScript(()=>{
        window.WebSocket=new Proxy(window.WebSocket,{construct(ctor,args){
          const socket=Reflect.construct(ctor,args);
          window.relaySocket=socket;
          socket.addEventListener('message',event=>{
            const {type,data}=JSON.parse(event.data);
            if(type==='card') window._card=data;
          });
          return socket;
        }});
      });
      await p.goto(origin+'/join#'+join);
      await p.fill('#nickname','队员'+i);
      await p.click('#enter');
      await p.waitForSelector('#identity:not(:empty)');
      return p;
    }));
    await gm.waitForFunction(n=>Party.players().length===n,size);
    const teams=await gm.evaluate(()=>[0,1].map(n=>Party.players().filter(p=>p.team===n).map(p=>Number(p.name.slice(-1)))));
    await gm.click('[data-pick=song]');
    await gm.click('#launch');
    await gm.waitForSelector('#song-host .song-seat');
    if(size===4){
      assert.equal(await gm.locator('#song-host .song-seat:not(.song-empty)').count(),2);
      assert.equal(await gm.locator('#song-host .song-empty').count(),2);
      assert.equal(await gm.locator('#song-host .song-seat small').allTextContents().then(a=>a.filter(t=>t.includes('猜手')).length),1);
    }
    const host=key=>gm.click('[data-song="'+key+'"]');
    const phone=(id,key)=>clients[id].click('[data-song-phone="'+key+'"]');
    const card=id=>clients[id].evaluate(()=>window._card);
    const mode=(id,key)=>clients[id].waitForFunction(k=>window._card?.mode===k,key);
    const playing=(id,key)=>clients[id].waitForFunction(k=>window._card?.mode===k &&
      document.querySelector('#song-phone progress')?.value>0 &&
      document.querySelector('[data-song-phone=play]')?.textContent.includes('暂停'),key);
    const fits=id=>clients[id].locator('#song-phone .song-actions').evaluate(el=>
      el.getBoundingClientRect().bottom+scrollY<=innerHeight && document.body.scrollWidth<=innerWidth);
    const hidden=async(id,answer)=>assert.ok(!JSON.stringify(await card(id)).includes(answer),'A receiver must never get the answer');
    const silent=async(id,key)=>{
      await mode(id,key);
      const data=await card(id);
      assert.equal(data.track,undefined);
      assert.equal(data.review,undefined);
      assert.equal(data.melody,undefined);
      assert.equal(await clients[id].locator('#song-phone .song-tape,[data-song-phone=play]').count(),0);
    };
    // The phone renders a private replay, but the GM still sends a quiet card.
    const review=async(id,clip)=>{
      const p=clients[id];
      await p.waitForSelector('#song-phone[data-mode=review] .song-seek');
      const data=await card(id);
      assert.equal(data.mode,'quiet');
      assert.equal(data.track,undefined);
      assert.equal(data.melody,undefined);
      assert(Number.isFinite(data.position));
      for(const key of ['title','url','duration','lines'])assert.deepEqual(data.review[key],clip[key]);
      assert((await p.innerText('#song-phone')).includes(clip.title));
      assert.equal(await p.locator('[data-song-phone=next]').count(),0);
      assert(!(await p.innerText('[data-song-phone=play]')).includes('暂停'));
    };
    const replay=async(id,clip)=>{
      const p=clients[id];
      await phone(id,'play');
      await playing(id,'quiet');
      await p.locator('.song-seek').evaluate(slider=>{
        slider.value='17';
        slider.dispatchEvent(new Event('input',{bubbles:true}));
      });
      await p.waitForFunction(()=>document.querySelector('#song-phone progress').value>=17);
      assert.equal(await p.innerText('#song-phone .song-current'),clip.lines.findLast(line=>line.time<=17).content);
      await phone(id,'play');
      await review(id,clip);
    };
    for(let turn=0;turn<4;turn++){
      const clips=new Map();
      const ids=teams[turn%2];
      if(turn>=2)ids.push(ids.shift());
      await Promise.all(ids.map(async id=>{await phone(id,'ready');await playing(id,'wait')}));
      if(turn===2){
        // Move a Ready guesser to the front and play the actual chain in this order.
        const before=await Promise.all(clients.map(async (p,id)=>{
          await p.evaluate(()=>{window.originalPanel=document.querySelector('#song-phone')});
          return card(id);
        }));
        const seats=gm.locator('.song-seat:not(.song-empty) b');
        await seats.last().dragTo(seats.first());
        ids.unshift(ids.pop());
        for(const [i,id] of ids.entries()){
          await clients[id].waitForFunction(n=>window._card.seat===n,i+1);
          assert.equal((await card(id)).role,i===0?'首唱':i===ids.length-1?'猜手':'接唱');
          assert((await clients[id].innerText('.song-brief small')).includes('第 '+(i+1)+' 棒'));
          assert(await clients[id].evaluate(()=>originalPanel.isConnected));
          await playing(id,'wait');
        }
        for(const [id,old] of before.entries())assert.equal((await card(id)).token,old.token);
        assert(await gm.isEnabled('[data-song=start]'));
      }
      const first=ids[0];
      if(!turn){
        const small=clients[first];
        await small.setViewportSize({width:320,height:568});
        assert.ok(await fits(first),'Standby controls fit a small screen');
        assert.equal(await small.locator('[data-song-phone=lock]').count(),0);
        const before=await card(first);
        await phone(first,'next');
        await small.waitForFunction(token=>window._card?.token!==token,before.token);
        await playing(first,'wait');
        assert.notEqual((await card(first)).track.title,before.track.title);
        await phone(first,'play');
        await small.waitForFunction(()=>!document.querySelector('[data-song-phone=play]').textContent.includes('暂停'));
        await phone(first,'play');
        await playing(first,'wait');
      }
      if(size===8 && !turn){
        // A teammate dropping Wi-Fi or an opponent locking their phone must
        // not send anyone else back through Ready or change their music.
        const listener=teams[1][0];
        await phone(listener,'free');
        await playing(listener,'wait');
        const waiting=[first,ids[1],listener];
        const state=async id=>{
          const {token,mode,seat,role,track}=await card(id);
          return {token,mode,seat,role,title:track?.title};
        };
        const before=await Promise.all(waiting.map(state));
        for(const id of waiting)await clients[id].locator('.song-seek').evaluate(slider=>{
          slider.value='10';
          slider.dispatchEvent(new Event('input',{bubbles:true}));
        });
        // Even the phone whose socket drops should keep its own audio element.
        await clients[first].evaluate(()=>{
          window.waitingPanel=document.querySelector('#song-phone');
          window.relaySocket.close();
        });
        await gm.waitForFunction(()=>Party.players().filter(p=>p.online).length===7);
        assert.equal(await gm.isDisabled('[data-song=start]'),true);
        await gm.waitForFunction(()=>Party.players().filter(p=>p.online).length===8);
        await clients[first].waitForFunction(()=>!document.querySelector('#wire').textContent);
        assert.ok(await clients[first].evaluate(()=>waitingPanel.isConnected),'A short drop keeps the player mounted');
        for(const absent of [ids.at(-1),teams[1].at(-1)]){
          await clients[absent].goto('about:blank');
          await gm.waitForFunction(()=>Party.players().filter(p=>p.online).length===7);
          await clients[absent].goto(origin+'/join#'+join);
          await gm.waitForFunction(()=>Party.players().filter(p=>p.online).length===8);
          assert.deepEqual(await Promise.all(waiting.map(state)),before,'Reconnect preserves all other Ready cards');
          await mode(absent,ids.includes(absent)?'wait':'standby');
          await gm.waitForSelector('[data-song=start]:enabled');
          for(const id of waiting){
            await playing(id,'wait');
            assert.ok(await clients[id].locator('#song-phone progress').evaluate(el=>el.value>=10),'Waiting playback continues');
          }
        }
      }
      // All four automated Ready taps can finish in the same 320 ms window
      // as Next. Wait for the GM's same-position double-tap guard to expire.
      if(turn)await gm.waitForFunction(()=>!lastTap||performance.now()-lastTap.t>=320);
      await host('start');
      await playing(first,'memory');
      assert.equal(await gm.locator('[data-song=prepare],[data-song=sing],[data-song=pass]').count(),0);
      if(turn===2){
        // Restart an outstanding invitation after one fair round. It must not reset either score.
        const before=await card(first);
        await phone(first,'memorized');
        await phone(first,'invite');
        await silent(ids[1],'receiver');
        await host('restart');
        await playing(first,'memory');
        const after=await card(first);
        assert.notEqual(after.token,before.token);
        assert.notEqual(after.track.title,before.track.title);
        await playing(ids[1],'wait');
        assert.deepEqual(await gm.evaluate(()=>songGame.standing().raw),[1,1]);
      }
      const answer=(await card(first)).track.title;
      await Promise.all(clients.map((_,id)=>id!==first?hidden(id,answer):null));
      await phone(first,'memorized');
      for(let i=0;i<ids.length-1;i++){
        const from=ids[i],to=ids[i+1],singer=clients[from];
        await playing(from,'sing');
        await playing(to,'wait');
        if(!turn&&!i)assert.ok(await fits(from),'Singing controls fit a small screen');
        const distractor=await card(from);
        clips.set(from,distractor.track);
        assert.notEqual(distractor.track.title,answer);
        if(i>0)await hidden(from,answer);
        await gm.waitForSelector('.song-current:has-text("高亮")');
        if(!turn&&!i){
          await singer.locator('.song-seek').evaluate(slider=>{
            slider.value='10';
            slider.dispatchEvent(new Event('input',{bubbles:true}));
          });
          await gm.waitForFunction(()=>document.querySelector('#song-host progress')?.value>=10);
        }
        // A locked first phone must not strand the two middle singers.
        const firstAway=size===8 && turn===1 && i===1;
        if(firstAway){
          await clients[first].goto('about:blank');
          await gm.waitForFunction(()=>Party.players().filter(p=>p.online).length===7);
        }
        assert(!((await gm.innerText('#song-host')).includes(answer)));
        await phone(from,'invite');
        await silent(to,'receiver');
        await hidden(to,answer);
        await clients[to].waitForSelector('[data-song-phone=listen]');
        assert.equal(await clients[to].locator('#song-phone button:visible').count(),1);
        await phone(to,'listen');
        await silent(to,'listen');
        await hidden(to,answer);
        await singer.waitForFunction(()=>window._card?.listening);
        assert.equal((await card(from)).token,distractor.token,'Invitation keeps the active track');
        if(!turn&&!i)assert.ok(await singer.locator('#song-phone progress').evaluate(el=>el.value>=10),
          'Invitation and listening preserve the playback position');
        if(!turn&&i===(size===4?0:1)){
          await gm.waitForFunction(()=>document.querySelector('#song-host progress').value>0.4);
          const previous=await gm.locator('#song-host progress').evaluate(el=>el.value);
          await singer.reload();
          await mode(from,'sing');
          const resumed=await card(from);
          assert.equal(resumed.token,distractor.token);
          assert.ok(resumed.position>=previous,'Song position survives a reconnect');
          assert.ok(resumed.listening);
          if(!(await singer.innerText('[data-song-phone=play]')).includes('暂停'))await phone(from,'play');
          await playing(from,'sing');
          await gm.waitForFunction(t=>document.querySelector('#song-host progress').value>t,resumed.position);
        }
        if(!turn&&i>0&&i+2===ids.length){
          // Leave a replay running to prove the final acknowledgement stops it.
          await phone(first,'play');
          await playing(first,'quiet');
        }
        // The human receiver is authoritative after listening, even when the
        // singer pauses, locks the screen or drops the connection entirely.
        const disconnected=size===8 && turn===2 && i===1;
        if(disconnected){
          await singer.goto('about:blank');
          await gm.waitForFunction(()=>Party.players().filter(p=>p.online).length===7);
        }else if(!turn){
          if(i===1)await singer.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
          else await phone(from,'play');
        }
        if(!turn||disconnected)await gm.waitForSelector('.song-status:has-text("直接点")');
        await phone(to,'heard');
        if(disconnected){
          await playing(to,'sing');
          await singer.goto(origin+'/join#'+join);
        }
        await review(from,distractor.track);
        await hidden(from,answer);
        if(i+2<ids.length){
          await playing(to,'sing');
          assert.notEqual((await card(to)).track.title,distractor.track.title);
          if(!turn&&!i){
            const active=await card(to);
            // Freeze the current singer's progress so replay seeks cannot hide in normal drift.
            await phone(to,'play');
            await gm.waitForSelector('#song-host .song-status:has-text("已暂停")');
            const position=await gm.locator('#song-host progress').evaluate(el=>el.value);
            await singer.reload();
            await review(from,distractor.track);
            await replay(from,distractor.track);
            assert.equal((await card(to)).token,active.token);
            assert((await gm.innerText('.song-now')).includes(active.track.title));
            assert.equal(await gm.locator('#song-host progress').evaluate(el=>el.value),position,'Review seeks must stay local');
            await phone(to,'play');
            await playing(to,'sing');
          }
          if(firstAway){
            await clients[first].goto(origin+'/join#'+join);
            await review(first,clips.get(first));
            await playing(to,'sing');
          }
        }else{
          await silent(to,'guess');
          await Promise.all(ids.slice(0,-1).map(id=>review(id,clips.get(id))));
          for(const id of teams[1-turn%2])assert.equal((await card(id)).review,undefined);
          const {options,...rest}=await card(to);
          assert.equal(new Set(options).size,20);
          assert.equal(options.filter(t=>t===answer).length,1);
          assert(!JSON.stringify(rest).includes(answer));
          assert(options.every(t=>![...clips.values()].some(c=>c.title===t)));
          const p=clients[to], hit=options.indexOf(answer);
          const pick=turn===2?(hit+1)%20:hit;
          const board=gm.locator('[data-live-choice]');
          assert.deepEqual(await board.locator('span').allTextContents(),options);
          const mirrored=async()=>{
            const selected=await p.locator('[data-song-choice][aria-pressed=true]').evaluateAll(nodes=>nodes.map(n=>+n.dataset.songChoice));
            await gm.waitForFunction(expected=>Array.from(document.querySelectorAll('[data-live-choice][data-chosen=true]'),n=>+n.dataset.liveChoice).join(',')===expected,selected.join(','));
            assert.equal(await gm.locator('[data-answer]').count(),0);
            assert(!(await gm.innerText('#song-host h2')).includes(answer));
          };
          const choose=async i=>{await p.click('[data-song-choice="'+i+'"]');await mirrored()};
          await choose(pick);
          if(!turn){
            await choose((pick+1)%20);
            await choose((pick+2)%20);
            await choose((pick+1)%20);
            await choose((pick+2)%20);
          }
          await gm.waitForSelector('.song-status:has-text("已选 1")');
          if(!turn){
            await p.reload();
            await p.waitForSelector('[data-song-choice="'+pick+'"][aria-pressed=true]');
            assert.deepEqual((await card(to)).options,options);
            await mirrored();
          }
          await phone(to,'submit');
          await gm.waitForSelector('[data-song=next]');
          assert.equal(await gm.innerText('[data-answer] span'),answer);
          assert.equal(await gm.innerText('[data-live-choice][data-chosen=true] span'),options[pick]);
        }
      }
      assert.equal(await gm.locator('.song-source,.song-now').count(),0);
      await silent(ids.at(-1),'quiet');
      await Promise.all(ids.slice(0,-1).map(id=>review(id,clips.get(id))));
      await gm.waitForSelector('[data-song=next]');
      assert.equal(await gm.innerText('#song-host h2'),answer);
      if(turn===1){
        await gm.waitForSelector('#record:enabled');
        assert.equal(await gm.evaluate(()=>songGame.standing().early),false,'a full first pair can finish normally');
      }
      await host('next');
      await Promise.all(clients.map(async(p,id)=>{
        await mode(id,turn===3?'done':ids.includes(id)?'standby':'check');
        assert.equal((await card(id)).review,undefined);
        assert.equal(await p.locator('#song-phone[data-mode=review]').count(),0);
      }));
      if(size===8 && !turn){
        // An unpaired red verdict is resumable but must never pay out alone.
        gm.once('dialog',dialog=>dialog.accept());
        await gm.click('#back');
        await gm.waitForSelector('#launch:enabled');
        await gm.reload();
        await gm.waitForFunction(()=>Party.players().filter(p=>p.online).length===8);
        await gm.click('[data-pick=song]');
        await gm.click('#launch');
        await gm.waitForSelector('#song-host .song-seat');
        assert.match(await gm.innerText('#song-host .linehead'),/蓝队.*红 1\s+蓝 0/s);
        assert.equal(await gm.isDisabled('#record'),true);
        assert.equal(await gm.evaluate(()=>songGame.standing().pending),true);
        await gm.click('#manual');
        assert.equal(await gm.inputValue('#redScore'),'1');
        assert.equal(await gm.inputValue('#blueScore'),'0');
        await gm.click('[data-host=close]');
        assert.equal(await gm.isDisabled('#record'),true,'diverting to the editor must not settle a half-pair');
        await Promise.all(teams[1].map(id=>mode(id,'check')));
      }
    }
    assert.deepEqual(await gm.evaluate(()=>songGame.result()),[1,2]);
    await gm.waitForSelector('#record:not([hidden])');
    // Lose the lobby acknowledgement after saving the score. Reconnect must not replay the scored game.
    await gm.evaluate(()=>{
      const original=WebSocket.prototype.send;
      WebSocket.prototype.send=function(payload){
        const message=JSON.parse(payload);
        if(message.type==='switch'&&message.game==='lobby'){
          WebSocket.prototype.send=original;
          this.close();
          return;
        }
        return original.call(this,payload);
      };
    });
    await gm.click('#record');
    await gm.waitForSelector('#launch:enabled',{timeout:6500});
    assert.deepEqual(await gm.evaluate(()=>JSON.parse(localStorage.getItem('gn-scores')).map(({rounds,raw,pts})=>({rounds,raw,pts}))),[{rounds:2,raw:[1,2],pts:[0,1]}]);
    assert.deepEqual(errors,[]);
    console.log(size+' connected phones, phone-only handoffs, mid-song reconnect, restart and single team star passed.');
  } finally {
    await browser.close();
    room.close();
  }
})().catch(e=>{console.error(e);process.exit(1)});
