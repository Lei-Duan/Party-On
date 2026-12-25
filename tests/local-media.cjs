'use strict';
// Dedicated loopback game with eight isolated browser contexts. Keep all evidence local.
// Run explicitly on an authorized local library via npm run check:media.
const path = require('node:path');
const fs = require('node:fs');
const {chromium} = require('playwright');
const root = path.resolve(__dirname,'..');
const output = path.resolve(__dirname,'../test-results');
fs.mkdirSync(output,{recursive:true});
const count = Number(process.env.PHONES || 8);
const report = {phones:count,tracks:0,ready:0,waitSwitches:0,autoSwitches:0,memories:0,
  transfers:0,reviews:0,shortlists:0,hits:0,aligned:0,scrolls:0,stops:0,completed:0,mediaResponses:0,hostMedia:0,
  blocked:0,errors:0,maxSkewMs:0};
let phase = 'boot';
const check = (condition,key) => { if(!condition) {phase+=' / '+key;throw new Error('check');} };
const shot = (page,name) => page.screenshot({
  path:path.join(output,'real-'+name+'.png'),
  // Keep the line positions and colors without storing lyric text.
  style:'.song-reference>div,.song-tape>div,.song-lines>*{background:linear-gradient(currentColor,currentColor) 50% 50%/60% 5px no-repeat;-webkit-text-fill-color:transparent!important}'
});
function instrument() {
  const audio = new Set();
  window.Audio = new Proxy(window.Audio,{construct(ctor,args) {
    const node = Reflect.construct(ctor,args);
    audio.add(node);
    return node;
  }});
  window._heard = new Set();
  window.WebSocket = new Proxy(window.WebSocket,{construct(ctor,args) {
    const socket = Reflect.construct(ctor,args);
    socket.addEventListener('message',event=>{
      const {type,data}=JSON.parse(event.data);
      if(type==='card') {
        window._card=data;
        if(['wait','sing'].includes(data.mode)) window._heard.add(data.track.title);
      }
    });
    return socket;
  }});
  window._audio = ()=>[...audio].find(node=>node.hasAttribute('src'));
  window._stopped = ()=>[...audio].every(a=>a.paused && !a.hasAttribute('src'));
  window._paused = ()=>[...audio].every(a=>a.paused);
  // The wire keeps a private review separate from an active playback assignment.
  window._clip = ()=>window._card?.mode==='quiet'?window._card.review:window._card?.track;
  window._playing = (mode,previous)=>{
    const a = window._audio();
    const assigned=mode==='review'?window._card?.mode==='quiet' && !!window._card.review:window._card?.mode===mode;
    return assigned && !window._card.demo && a && a.readyState>=2 && !a.paused &&
      a.currentSrc===window._clip()?.url && a.currentSrc!==previous && a.currentTime>.15 &&
      document.querySelector('#song-phone progress')?.value>0;
  };
}
async function run() {
  check(root && [4,6,8,10,12,14].includes(count),'configuration');
  const mediaDir = process.env.GNMEDIA || path.join(root,fs.existsSync(path.join(root,'media','manifest.json'))?'media':'starter');
  check(fs.existsSync(path.join(mediaDir,'manifest.json')),'missing manifest');
  const {createParty}=require(path.join(root,'server.cjs'));
  const room=createParty({port:0,bind:'127.0.0.1',media:true,mediaDir});
  let browser;
  try {
    await room.start();
    const origin='http://127.0.0.1:'+room.server.address().port;
    const setup=await (await fetch(origin+'/setup')).json();
    check(new URL(setup.codes[0].link).hostname==='127.0.0.1','loopback setup');
    browser=await chromium.launch({executablePath:process.env.BROWSER_PATH,args:[
      '--mute-audio','--disable-background-networking','--disable-background-timer-throttling',
      '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'
    ]});
    const client = async(host=false)=>{
      const page=await browser.newPage({viewport:host?{width:1300,height:840}:{width:375,height:812},
        serviceWorkers:'block',...(host?{}:{isMobile:true,hasTouch:true})});
      page.setDefaultTimeout(18000);
      page.on('pageerror',()=>report.errors++);
      await page.addInitScript(instrument);
      await page.route('**/*',route=>{
        const url=new URL(route.request().url());
        if(url.origin===origin) return route.continue();
        if(url.protocol==='http:' && url.hostname==='127.0.0.1' && /^\/clip\/[a-f0-9]{48}$/.test(url.pathname)){
          if(host) report.hostMedia++;
          return route.continue();
        }
        report.blocked++;
        return route.abort();
      });
      page.on('response',r=>{
        if(new URL(r.url()).pathname.startsWith('/clip/') && [200,206].includes(r.status())) report.mediaResponses++;
      });
      return page;
    };
    phase='host';
    const gm=await client(true);
    await gm.goto(origin);
    await gm.waitForFunction(()=>window.document.querySelector('#launch:enabled') && Party.catalog().length>=4);
    report.tracks=await gm.evaluate(()=>Party.catalog().length);
    check(await gm.evaluate(()=>Party.catalog().every(t=>new URL(Party.url(t.id)).hostname==='127.0.0.1')),'loopback store');
    phase='join';
    const phones=await Promise.all(Array.from({length:count},async(_,i)=>{
      const p=await client();
      await p.goto(origin+'/join#'+setup.join);
      await p.fill('#nickname','Seat'+i);
      await p.locator('#enter').tap();
      await p.waitForSelector('#identity:not(:empty)');
      return p;
    }));
    await gm.waitForFunction(n=>Party.players().filter(p=>p.online).length===n,count);
    const teams=await gm.evaluate(()=>[0,1].map(n=>Party.players().filter(p=>p.team===n).map(p=>Number(p.name.slice(4)))));
    check(teams.every(team=>team.length===count/2),'teams');
    phase='launch';
    await gm.click('[data-pick=song]');
    await gm.click('#launch');
    await gm.waitForSelector('#song-host');
    const host=async op=>{
      const button=gm.locator('[data-song="'+op+'"]:enabled');
      await button.waitFor();
      await button.press('Enter');
    };
    const tap=(p,op)=>p.locator('[data-song-phone="'+op+'"]:enabled').tap();
    const playing=(p,mode,previous)=>p.waitForFunction(([m,u])=>window._playing(m,u),[mode,previous],{polling:70});
    const stopped=async(p,mode)=>{
      await p.waitForFunction(m=>(!m || window._card?.mode===m) && window._stopped(),mode,{polling:60});
      report.stops++;
    };
    const review=async(p,clip)=>{
      await p.waitForSelector('#song-phone[data-mode=review] .song-seek');
      await p.waitForFunction(()=>window._paused());
      check(await p.evaluate(({url,title,duration,lines})=>{
        const {mode,position,review,track,melody}=window._card;
        return mode==='quiet' && !track && !melody && Number.isFinite(position) &&
          review?.url===url && review.title===title && review.duration===duration &&
          JSON.stringify(review.lines)===JSON.stringify(lines) &&
          document.querySelector('#song-phone').textContent.includes(title) &&
          !!document.querySelector('[data-song-phone=play]') && !document.querySelector('[data-song-phone=next]');
      },clip),'private paused review');
    };
    const src=p=>p.evaluate(()=>window._audio().currentSrc);
    const waitNext=async(p,automatic)=>{
      const before=await src(p);
      if(automatic){
        await p.evaluate(()=>{const a=window._audio();a.currentTime=a.duration-.45});
      } else await tap(p,'next');
      await playing(p,'wait',before);
      check(await src(p)!==before,'same track');
      if(automatic) report.autoSwitches++;
      else report.waitSwitches++;
    };
    async function measure(p,mode,destination) {
      const index = await p.evaluate(i=>{
        const lines=window._clip().lines;
        const a=window._audio();
        const candidates=lines.map((line,k)=>({k,time:line.time,length:(lines[k+1]?.time??a.duration)-line.time})).filter(line=>line.time>=0 && line.length>1);
        const line=i===0?candidates[0]:candidates.at(-1);
        if(!line) return -1;
        const seek=document.querySelector('input.song-seek');
        seek.value=String(line.time+.08);
        seek.dispatchEvent(new Event('input',{bubbles:true}));
        return line.k;
      },destination);
      check(index>=0,'no timed line');
      await p.waitForFunction(row=>{
        const box=document.querySelector('.song-window'), current=document.querySelector('.song-current');
        if(!box || !current || Number(current.parentNode.dataset.line)!==row) return false;
        const a=window._audio(), lines=window._clip().lines;
        if(!a || a.paused || a.seeking || lines.findLastIndex(l=>l.time<=a.currentTime)!==row) return false;
        const screen=box.getBoundingClientRect(), highlight=current.getBoundingClientRect();
        return Math.abs(highlight.top+highlight.height/2-screen.top-screen.height/2)<3 &&
          current.textContent===lines[row].content;
      },index,{polling:35,timeout:5000});
      const result=await p.evaluate(()=>{
        const a=window._audio(), bar=document.querySelector('#song-phone progress');
        const stage=document.querySelector('.song-tape');
        const row=window._clip().lines.findLastIndex(l=>l.time<=bar.value);
        return {offset:stage.style.transform,row,url:a.currentSrc,skew:Math.abs(bar.value-a.currentTime),
          match:Number(stage.dataset.line)===row, fits:document.body.scrollWidth<=innerWidth};
      });
      check(result.fits && result.match && result.skew<1,'phone sync');
      report.maxSkewMs=Math.max(report.maxSkewMs,Math.round(result.skew*1000));
      if(mode==='sing') {
        await gm.waitForFunction(({url,row})=>{
          const track=Party.catalog().find(t=>Party.url(t.id)===url);
          const t=document.querySelector('#song-host progress')?.value;
          return track && track.lines.findLastIndex(l=>l.time<=t)===row &&
            document.querySelector('.song-lines')?.dataset.line===String(row) &&
            document.querySelector('.song-current')?.textContent===track.lines[row].content;
        },{url:result.url,row:result.row},{polling:50,timeout:4000});
      }
      report.aligned++;
      return result;
    }
    async function scroll(p,mode) {
      const first=await measure(p,mode,0);
      const last=await measure(p,mode,1);
      check(first.row<last.row && first.offset!==last.offset,'not scrolling');
      report.scrolls++;
    }
    const answers = new Set();
    for(let turn=0;turn<4;turn++){
      const ids=teams[turn%2].slice();
      if(turn>=2) ids.push(ids.shift());
      const team=ids.map(i=>phones[i]);
      phase='turn '+turn+' checks';
      await Promise.all(team.map(async p=>{
        await tap(p,'ready');
        await playing(p,'wait');
        report.ready++;
      }));
      const excluded=new Set(await Promise.all(team.map(src)));
      const last=team.at(-1);
      if(!turn) {
        phase='wait skip';
        await waitNext(last,false);
        excluded.add(await src(last));
        phase='wait automatic next';
        await waitNext(last,true);
        excluded.add(await src(last));
        phase='wait scroll';
        await scroll(last,'wait');
        await shot(last,'waiting');
      }
      phase='turn '+turn+' private answer';
      await host('start');
      await playing(team[0],'memory');
      const answer=await src(team[0]);
      check(!excluded.has(answer) && !answers.has(answer),'answer reused');
      const title=await team[0].evaluate(()=>window._card.track.title);
      check(await team[0].evaluate(()=>window._card.track.lines.length>0 && !!document.querySelector('.song-tape')),'first singer can read the original');
      check(title && await gm.evaluate(t=>!document.querySelector('#song-host').textContent.includes(t) && !document.querySelector('.song-lines'),title),'private title and lyrics during memory');
      for(const p of team.slice(1))check(await p.evaluate(t=>!window._card.melody && window._card.track?.title!==t,title),'waiting players must not see the original');
      answers.add(answer);
      report.memories++;
      if (!turn) await measure(team[0],'memory',0);
      await tap(team[0],'memorized');
      const distractors=new Set(),reviews=new Map();
      for(let i=0;i<team.length-1;i++){
        phase='turn '+turn+' handoff '+i;
        const singer=team[i], receiver=team[i+1];
        // A new singer hears their distractor immediately. Keep the next phone
        // in the music lounge until the singer explicitly asks them to listen.
        await Promise.all([playing(singer,'sing'),playing(receiver,'wait')]);
        const token=await singer.evaluate(()=>window._card.token);
        await tap(singer,'invite');
        await stopped(receiver,'receiver');
        check(await receiver.evaluate(()=>!window._card.track && !window._card.melody && !window._card.review),'no answer in invitation');
        if(!turn&&!i) await shot(receiver,'invite');
        await tap(receiver,'listen');
        await stopped(receiver,'listen');
        await singer.waitForFunction(()=>window._card.listening);
        check(await singer.evaluate(t=>window._card.token===t && window._playing('sing'),token),'invite interrupted singer');
        const clip=await src(singer);
        const assigned=await singer.evaluate(()=>window._card.track);
        reviews.set(singer,assigned);
        const now=assigned.title;
        check(await gm.evaluate(t=>!document.querySelector('#song-host').textContent.includes(t),title),'hidden original during transmission');
        check(now && now!==title && await gm.evaluate(t=>document.querySelector('.song-now')?.textContent.includes(t),now),'audience sees the active track');
        check(await singer.evaluate(({title,i})=>i===0?window._card.melody===title:!window._card.melody,{title,i}),'only first singer sees source name');
        check(await receiver.evaluate(()=>!window._card.track && !window._card.melody && !window._card.review),'no answer on receiver');
        check(answer!==clip && !distractors.has(clip),'invalid distractor');
        distractors.add(clip);
        phase='turn '+turn+' timed lines '+i;
        if(!turn&&!i) {
          await scroll(singer,'sing');
          await Promise.all([shot(gm,'host'),shot(singer,'phone')]);
        } else await measure(singer,'sing',0);
        if(!turn && i>0 && receiver===last){
          await tap(team[0],'play');
          await playing(team[0],'review');
        }
        await tap(receiver,'heard');
        await review(singer,assigned);
        report.reviews++;
        if(receiver!==last) {
          await playing(receiver,'sing');
          if(!turn&&!i) {
            phase='private replay';
            await tap(singer,'play');
            await playing(singer,'review');
            await scroll(singer,'review');
            await tap(singer,'play');
            await review(singer,assigned);
            const activeTitle=await receiver.evaluate(()=>window._card.track.title);
            check(await gm.evaluate(t=>document.querySelector('.song-now')?.textContent.includes(t),activeTitle),'replay replaced active track');
          }
        } else await stopped(last,'guess');
        report.transfers++;
      }
      phase='turn '+turn+' guess';
      check(await gm.evaluate(()=>!document.querySelector('.song-source,.song-now')),'hide both tracks before guess');
      await Promise.all(phones.map(async p=>{
        if(reviews.has(p))await review(p,reviews.get(p));
        else {
          await stopped(p);
          check(await p.evaluate(()=>!window._card.review),'review leaked to another seat');
        }
      }));
      check((await Promise.all(phones.map(p=>p.evaluate(()=>!window._card.track && !window._card.melody)))).every(Boolean),'private data survived guessing transition');
      const heard=new Set((await Promise.all(phones.map(p=>p.evaluate(()=>[...window._heard])))).flat());
      const options=await last.evaluate(()=>window._card.options);
      check(Array.isArray(options) && options.length===20 && new Set(options).size===20 &&
        options.every(t=>typeof t==='string' && t.trim() && !heard.has(t)) &&
        options.includes(title),'invalid shortlist or repeated lounge/distractor title');
      check(await last.evaluate(()=>!Object.keys(window._card).some(k=>/correct|answer|target|solution/i.test(k)) &&
        document.body.scrollWidth<=innerWidth),'answer marker or horizontal overflow');
      check((await Promise.all(phones.filter(p=>p!==last).map(p=>p.evaluate(()=>!window._card.options)))).every(Boolean),'shortlist leaked');
      const choice=i=>last.locator('[data-song-choice="'+i+'"]');
      const toggle=async i=>{
        const previous=await choice(i).getAttribute('aria-pressed');
        await choice(i).tap();
        await last.waitForSelector('[data-song-choice="'+i+'"][aria-pressed="'+(previous!=='true')+'"]');
      };
      const selected=last.locator('[data-song-choice][aria-pressed=true]');
      const submit=last.locator('[data-song-phone=submit]');
      check(await last.locator('[data-song-choice]').count()===20 && await submit.isDisabled(),'initial shortlist controls');
      const hit=options.indexOf(title);
      const other=options.map((_,i)=>i).filter(i=>i!==hit);
      if(!turn){
        for(const i of other.slice(0,3))await toggle(i);
        check(await selected.count()===3 && await choice(hit).isDisabled(),'three-choice limit');
        await toggle(other[1]);
        check(await selected.count()===2 && await choice(hit).isEnabled(),'reselect after cancelling');
        await toggle(hit);
      }else if(turn===2){
        for(const i of other.slice(0,3))await toggle(i);
      }else await toggle(hit);
      const phonePicks=await selected.evaluateAll(nodes=>nodes.map(n=>+n.dataset.songChoice));
      await gm.waitForFunction(expected=>Array.from(document.querySelectorAll('[data-live-choice][data-chosen=true]'),n=>+n.dataset.liveChoice).join(',')===expected,phonePicks.join(','));
      check(await gm.evaluate(({options,title})=>{
        const projected=Array.from(document.querySelectorAll('[data-live-choice] span'),n=>n.textContent);
        return JSON.stringify(options)===JSON.stringify(projected) && !document.querySelector('[data-answer]') &&
          !document.querySelector('#song-host h2').textContent.includes(title);
      },{options,title}),'unmarked live choices out of sync');
      if (!turn) {
        await shot(gm,'picks');
        await shot(last,'picker');
      }
      await tap(last,'submit');
      await gm.waitForSelector('[data-song=next]');
      check(await gm.evaluate(url=>{
        const track=Party.catalog().find(t=>Party.url(t.id)===url);
        return track && document.querySelector('#song-host h2')?.textContent===track.title &&
          document.querySelector('[data-live-choice][data-answer] span')?.textContent===track.title;
      },answer),'wrong revealed answer');
      if (!turn) await shot(gm,'submitted');
      await stopped(last,'quiet');
      await Promise.all([...reviews].map(([p,clip])=>review(p,clip)));
      report.shortlists++;
      if(turn!==2)report.hits++;
      await Promise.all(phones.map(p=>p.evaluate(()=>window._heard.clear())));
      await host('next');
      await Promise.all(phones.map(async p=>{
        await p.waitForFunction(m=>window._card?.mode===m,turn===3?'done':team.includes(p)?'standby':'check');
        check(await p.evaluate(()=>!window._card.review && !document.querySelector('#song-phone[data-mode=review]')),'review survived scoring');
      }));
      report.completed++;
    }
    phase='finish';
    await Promise.all(phones.map(p=>stopped(p,'done')));
    await gm.waitForFunction(()=>songGame.result()?.join(',')==='1,2');
    await shot(gm,'finished');
    check(report.errors===0 && report.blocked===0 && report.hostMedia===0 && report.mediaResponses>0,'network errors');
    phase='passed';
  } finally {
    await browser?.close();
    room.close();
  }
}
run().catch(e=>{report.failure=e.name;process.exitCode=1;}).finally(()=>console.log(JSON.stringify({phase,...report})));
