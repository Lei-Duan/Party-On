'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path');

test('Lounge playback, lost Ready packets, promotion, reconnect and individual recovery',async t=>{
  const b=await chromium.launch({executablePath:process.env.BROWSER_PATH});
  t.after(()=>b.close());
  const p=await b.newPage();
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(3600);
  await p.setContent('<main id="stage"></main><main id="control"></main>');
  for(const f of ['song.js','song-phone.js'])await p.addScriptTag({path:path.join(__dirname,'../public',f)});
  await p.evaluate(()=>{
    window.people=Array.from({length:5},(_,i)=>({id:i+'',name:'N'+i,online:true,team:i>1?1:0}));
    window.out={};
    window.lost='free';
    window.Party={testMedia:()=>true,players:()=>people,catalog:()=>[],esc:String,me:()=>people[2],send:(id,data)=>{
      if(!data){
        if(id.op===lost){lost=null;return}
        songGame.input('2',id);
      }else{
        out[id]=data;
        if(id==='2'){
          if(lost==='ack'&&data.mode==='wait'){lost=null;return}
          songPhone.update(data);
        }
      }
    }};
    window.act=(id,op)=>songGame.input(id,{op,token:out[id].token});
    document.querySelector('#stage').innerHTML=songGame.html();songGame.start();
    act('0','ready');
  });
  const host=op=>p.click('[data-song="'+op+'"]');
  const tap=op=>p.click('[data-song-phone="'+op+'"]');
  const ready=()=>p.evaluate(()=>[out[2].mode,out[2].seat,out[2].ready]);
  await tap('free');
  await p.waitForSelector('#song-phone[data-mode=wait]');
  assert.deepEqual(await ready(),['wait',0,true]);
  assert.match(await p.innerText('.song-lounge'),/N2.*已就绪/);
  assert(await p.isDisabled('[data-song=start]'));
  const token=await p.evaluate(()=>out[2].token);
  await p.evaluate(()=>{people[1].team=1;people[2].team=0;songGame.roster()});
  assert.deepEqual(await ready(),['wait',2,true]);
  assert.equal(await p.evaluate(()=>out[2].token),token);
  assert(await p.isEnabled('[data-song=start]'));
  await p.evaluate(()=>{people[2].online=false;songGame.roster()});
  assert(await p.isDisabled('[data-song=start]'));
  assert.match(await p.innerText('#stage .relayview'),/1\s*\/\s*2/);
  await p.evaluate(()=>{people[2].online=true;songGame.roster()});
  assert(await p.isEnabled('[data-song=start]'));
  const other=await p.evaluate(()=>out[0].token);
  await tap('resync');
  assert.equal(await p.evaluate(()=>out[2].token),token);
  await tap('unready');
  assert.deepEqual(await ready(),['check',2,false]);
  assert(await p.isDisabled('[data-song=start]'));
  await p.evaluate(()=>lost='ack');
  await tap('ready');
  await p.waitForSelector('#song-phone[data-mode=wait]');
  assert(await p.isEnabled('[data-song=start]'));
  await host('reset-1');
  assert.deepEqual(await ready(),['check',2,false]);
  await p.evaluate(token=>songGame.input('2',{token,op:'free'}),token);
  assert(await p.isDisabled('[data-song=start]'));
  assert.equal(await p.evaluate(()=>out[0].token),other);
  await tap('ready');await host('start');
  await p.evaluate(()=>act('2','unready'));
  assert.equal(await p.evaluate(()=>out[0].mode),'memory');
  assert(await p.locator('[data-song-phone=unready]').isHidden());
  const first=await p.evaluate(()=>out[0].token);
  await host('restart');
  assert.equal(await p.evaluate(()=>out[0].mode),'memory');
  assert.notEqual(await p.evaluate(()=>out[0].token),first);
  assert.deepEqual(errors,[]);
});
