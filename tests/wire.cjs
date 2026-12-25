'use strict';
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const {createParty} = require(process.cwd() + '/server.cjs');

async function hold(page, selector, check, fraction = 0.5) {
  const el = page.locator(selector);
  await el.scrollIntoViewIfNeeded();
  const rect = await el.boundingBox();
  const driver = await page.context().newCDPSession(page);
  const point = {x: rect.x + fraction * rect.width, y: rect.y + rect.height / 2};
  await driver.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[point]});
  try { await check(); }
  finally {
    await driver.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
    await driver.detach();
  }
}

async function main() {
  const room = createParty({bind:'127.0.0.1',port:0,media:false});
  await room.start();
  const base = 'http://127.0.0.1:' + room.server.address().port;
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.BROWSER_PATH,args:['--mute-audio']});
    const errors = [];
    async function page(phone) {
      const p = await browser.newPage({hasTouch:phone,
        viewport:phone ? {width:390,height:844} : {width:1410,height:880}});
      p.setDefaultTimeout(8000);
      p.on('pageerror', e => errors.push(e.message));
      p.on('dialog', d => d.accept());
      await p.route('**/*', route => new URL(route.request().url()).origin === base ? route.continue() : route.abort());
      return p;
    }
    const host = await page(false);
    await host.goto(base);
    const {join} = await (await fetch(base + '/setup')).json();
    async function connect(i) {
      const p = await page(true);
      const cards = [];
      if (i===7) await p.addInitScript(() => {
        window.WebSocket = class extends WebSocket {
          constructor(...args) { super(...args); window.dropConnection = () => this.close(); }
        };
      });
      p.on('websocket', ws => ws.on('framereceived', frame => {
        const message = JSON.parse(frame.payload);
        if (message.type === 'card') cards.push(message.data);
      }));
      await p.goto(base + '/join#' + join);
      await p.fill('#nickname','玩家' + (i+1));
      await p.tap('#enter');
      await p.waitForSelector('#identity:not(:empty)');
      const team = await p.evaluate(() => Party.me().team);
      return {p,team,cards};
    }
    const seats = await Promise.all(Array.from({length:6}, (_,i) => connect(i)));
    async function launch(game) {
      await host.waitForFunction(n => Party.players().filter(p => p.online).length === n,seats.length);
      await host.click('[data-pick=' + game + ']');
      await host.click('#launch');
      await host.waitForSelector('#back:not([hidden])');
    }
    // Inspect actual private frames as well as what each player sees.
    async function phase(name, round = 1) {
      await Promise.all(seats.map(async seat => {
        const stop = Date.now()+5000;
        while (seat.cards.at(-1)?.phase !== name || seat.cards.at(-1)?.round !== round) {
          assert(Date.now()<stop, 'Missing card for ' + name + ' round ' + round);
          await new Promise(resolve => setTimeout(resolve,20));
        }
        seat.card = seat.cards.at(-1);
      }));
    }
    await launch('pen');
    const board = team => '[data-pen-team="'+team+'"] .pen-board';
    const tip = team => board(team)+' .pen-tip';
    const pen = action => host.click('[data-pen='+action+']');
    const penScore = () => host.evaluate(() => penGame.standing());
    const point = team => host.locator(tip(team)).evaluate(el =>
      ['cx','cy'].map(key => Number(el.getAttribute(key))));
    // Join requests run concurrently, so obtain the seat order from the GM.
    const roster = await host.evaluate(() => Party.players());
    const groups = [0,1].map(team => roster.filter(p=>p.team===team)
      .map(p => seats[Number(p.name.slice(2))-1]));
    const guessed = new Set();
    const hiddenWords = () => assert(seats.every(s=>!('word' in s.card)));
    await phase('setup');
    for (const team of [0,1]) {
      assert.equal(await host.locator('select[data-pen-guess="'+team+'"]').count(),1,
        'Each team has its own guesser selector');
    }
    await pen('practice');
    await phase('practice');
    hiddenWords();
    const scoresByRound = [[1,0],[1,1],[2,1]];
    for (let round=1; round<=3; round++) {
      await pen('start');
      await phase('draw',round);
      const artists = groups.map(group => group.filter(s=>s.card.role==='artist')
        .sort((a,b)=>a.card.dir-b.card.dir));
      assert.deepEqual(artists.map(group=>group.length),[2,2]);
      const words = artists.map(group => group[0].card.word);
      assert(words.every(Boolean) && words[0]!==words[1], 'Independent secret prompts');
      const stage = await host.innerText('#stage');
      for (const team of [0,1]) {
        const group = groups[team], drawers = artists[team];
        assert.equal(await host.locator(tip(team)).count(),1);
        assert.deepEqual(drawers.map(s=>s.card.dirs),[[0,1],[2,3]]);
        const guessers = group.filter(s=>s.card.role==='guesser');
        assert.equal(guessers.length,1);
        if (round===1) assert.equal(guessers[0],group.at(-1),'Last teammate guesses first');
        assert(!guessed.has(guessers[0]),'Rotate the guesser each round');
        guessed.add(guessers[0]);
        assert(!stage.includes(words[team]),'Do not project either answer');
        for (const {p,card} of group) {
          assert.equal(card.team,team);
          assert.equal(card.dir,card.dirs[0] ?? -1);
          const ui = await p.innerText('#control');
          assert(!JSON.stringify(card).includes(words[1-team]) && !ui.includes(words[1-team]));
          const controls = p.locator('.pen-hand button');
          if (card.role==='guesser') {
            assert.deepEqual(card.dirs,[]);
            assert(!('word' in card) && !JSON.stringify(card).includes(words[team]));
            assert(!ui.includes(words[team]));
            assert.equal(await controls.count(),0);
          } else {
            assert.equal(card.word,words[team]);
            assert.equal(await p.innerText('.pen-secret'),words[team]);
            assert.deepEqual(await controls.evaluateAll(buttons=>buttons.map(b=>Number(b.dataset.axis))),card.dirs);
          }
        }
      }
      if (round===1) {
        // Exercise every real touch button, checking the idle team's pen stays put.
        for (const team of [0,1]) {
          const idle = await point(1-team);
          for (const {p,card} of artists[team]) for (const dir of card.dirs) {
            const axis = dir<2 ? 'cy' : 'cx';
            const initial = Number(await host.getAttribute(tip(team),axis));
            const sign = dir%2 ? 1 : -1;
            await hold(p,'[data-axis="'+dir+'"]',()=>host.waitForFunction(({selector,axis,initial,sign}) =>
              (Number(document.querySelector(selector).getAttribute(axis))-initial)*sign>5,
              {selector:tip(team),axis,initial,sign}));
            assert.deepEqual(await point(1-team),idle,'Cross-team movement');
          }
          assert((await host.getAttribute(board(team)+' polyline','points')).split(' ').length>=5);
        }
        // Simultaneous red vertical and blue horizontal holds must drive separate pens.
        const [rx,ry] = await point(0), [bx,by] = await point(1);
        await hold(artists[0][0].p,'[data-axis="1"]',()=>
          hold(artists[1][1].p,'[data-axis="3"]',()=>host.waitForFunction(({red,blue,ry,bx})=>
            +document.querySelector(red).getAttribute('cy')>ry+5 &&
            +document.querySelector(blue).getAttribute('cx')>bx+5,
          {red:tip(0),blue:tip(1),ry,bx})));
        assert.equal((await point(0))[0],rx);
        assert.equal((await point(1))[1],by);
        await artists[0][0].p.reload();
        await phase('paused');
        hiddenWords();
        const paused = await Promise.all([point(0),point(1)]);
        await pen('resume');
        await phase('draw');
        assert.deepEqual(await Promise.all([point(0),point(1)]),paused);
        for (const team of [0,1]) {
          for (const seat of artists[team]) assert.equal(seat.card.word,words[team]);
        }
        await host.dblclick('[data-pen=red]');
        await phase('frozen');
        hiddenWords();
        assert.match(await host.innerText('#pen-game .linehead'), /红(?:队)?\s*1\s*蓝(?:队)?\s*0/);
        assert.deepEqual(await penScore(),{rounds:1,raw:[1,0],early:true});
        await pen('undo');
        await phase('draw');
        assert.deepEqual(await penScore(),{rounds:0,raw:[0,0],early:true});
      }
      await pen(round===2?'blue':'red');
      await phase('frozen',round);
      hiddenWords();
      assert.deepEqual(await penScore(),{rounds:round,raw:scoresByRound[round-1],early:round<3});
      // Include transient cards received during reconnect, pause, or undo.
      for (const {cards,team} of seats) {
        for (const frame of cards.filter(c=>c.round===round)) {
          const privateWord = frame.phase==='draw' && frame.role==='artist';
          assert.equal('word' in frame,privateWord);
          if (privateWord) assert.equal(frame.word,words[team]);
          const payload = JSON.stringify(frame);
          assert(!payload.includes(words[1-team]));
          if (!privateWord) assert(!payload.includes(words[team]));
        }
      }
      await pen('next');
      if (round<3) await phase('setup',round+1);
    }
    await phase('done',3);
    hiddenWords();
    assert.deepEqual(await host.evaluate(()=>penGame.result()),[2,1]);
    await host.click('#back');
    console.log('Pen: six phones, separate prompts and boards, eight touch buttons, concurrent drawing, reconnect, guesser rotation and score undo passed');

    await launch('cake');
    await host.click('[data-cake=go]');
    const red = seats.find(s => s.team === 0);
    await red.p.waitForSelector('.cakeRemote:not(.ckIdle)');
    const trays = host.locator('.ckTray');
    const x = i => trays.nth(i).evaluate(el => el.transform.baseVal[0].matrix.e);
    const start = await x(0), other = await x(1);
    await hold(red.p,'[data-cake-stick]', () => host.waitForFunction(start =>
      document.querySelector('.ckTray').transform.baseVal[0].matrix.e > start + 2, start), 0.83);
    assert.equal(await x(1),other);
    await host.click('#back');
    console.log('Cake: phone joystick moved the red tray independently');

    await host.waitForSelector('#launch:enabled');
    seats.push(...await Promise.all([connect(6),connect(7)]));
    await launch('scenes');
    for (let round=1; round<=2; round++) {
      await host.click('[data-scenes=start]');
      await phase('write',round);
      const answers = seats.map((_,i) => '你听我解释'+round+'号'+i);
      assert(seats.every(s => s.card.role === 'writer'));
      const writer = seats[7].p;
      assert.equal(await writer.inputValue('#sc-text'),'','a new question never inherits a draft');
      await Promise.all(seats.map(({p},i) => p.fill('#sc-text',answers[i])));
      if (round === 1) {
        // A peer reconnect alone does not exercise local transport teardown.
        await writer.evaluate(() => window.dropConnection());
        await writer.waitForSelector('#sc-text',{state:'detached'});
        assert.equal(await writer.inputValue('#sc-text'),answers[7],'private draft survives a brief socket loss');
        assert.equal(await writer.locator('.sc-sent').count(),0,'draft recovery never submits an answer');
      }
      // Other submissions must neither leak nor wipe an in-progress draft.
      await seats[0].p.tap('#scenes-pad form button');
      await seats[0].p.waitForSelector('.sc-sent');
      assert(!(await host.innerText('#stage')).includes(answers[0]));
      for (const [i,{p,cards}] of seats.entries()) {
        if (!i) continue;
        assert(!JSON.stringify(cards.at(-1)).includes(answers[0]));
        assert.equal(await p.inputValue('#sc-text'),answers[i]);
        await p.tap('#scenes-pad form button');
      }
      await phase('vote',round);
      const stage = await host.innerText('#stage');
      assert(answers.every(a => stage.includes(a)));
      assert.equal(await host.locator('.sc-by').count(),0);
      const labels = new Map();
      for (const [i,{p,card}] of seats.entries()) {
        assert.equal(card.role,'judge');
        assert.deepEqual([...card.options].sort(),answers.filter((_,j)=>j!==i).sort());
        assert(!/玩家|红队|蓝队/.test(JSON.stringify(card)));
        assert(!('results' in card) && !('team' in card));
        assert.equal(new Set(card.labels).size,7);
        card.options.forEach((a,j)=>{
          if (labels.has(a)) assert.equal(card.labels[j],labels.get(a));
          labels.set(a,card.labels[j]);
        });
        const buttons = p.locator('#scenes-pad button[data-scenes]');
        await buttons.nth(6).waitFor();
        assert.equal(await buttons.count(),7);
        const text = await buttons.allTextContents();
        assert(text.every((line,j) => line.includes(card.options[j]) && !line.includes(answers[i])));
      }
      assert.equal(new Set(labels.values()).size,8);
      if (round===1) {
        // Keep an unsaved adjustment open while the last phone finishes the vote.
        await host.click('#manual');
        await host.click('[data-field=redScore][data-step="1"]');
        assert.equal(await host.inputValue('#redScore'),'1');
      }
      // Pick red in round one, blue in round two. The favorite cannot vote for themself.
      for (const [i,{p}] of seats.entries()) {
        const choice = seats.findIndex((s,j) => j!==i && s.team===round-1);
        await p.locator('button[data-scenes]').filter({hasText:answers[choice]}).tap();
      }
      await phase('reveal',round);
      if (round===1) {
        await host.waitForFunction(()=>document.querySelector('#redScore')?.value==='9');
        assert.equal(await host.inputValue('#blueScore'),'0');
        await host.click('[data-host=close]');
        assert.deepEqual(await host.evaluate(()=>scenesGame.standing().raw),[8,0],'cancel drops only the GM edit');
      }
      assert(await host.isEnabled('#record'),'GM can settle as soon as the last vote arrives');
      for (const {card} of seats) {
        assert.deepEqual(card.score,[8,round===2?8:0]);
        assert.deepEqual([...card.options].sort(),answers);
        assert.deepEqual(card.results.map(r=>r.count).sort(),[0,0,0,0,0,0,1,7]);
      }
      if (round === 1) await host.click('[data-scenes=next]');
    }
    await host.click('#record');
    await host.waitForSelector('[data-pick=scenes]');
    assert.equal(await host.locator('[data-winner]').count(),0,'a completed tie settles without GM arbitration');
    const scores = () => host.evaluate(() => JSON.parse(localStorage.getItem('gn-scores')).map(({title,raw,pts,rounds})=>({title,raw,pts,rounds})));
    const expected = [{title:'一句话救两个场',raw:[8,8],pts:[0,0],rounds:2}];
    assert.deepEqual(await scores(),expected);
    await host.reload();
    await host.waitForFunction(() => Party.players().filter(p => p.online).length === 8);
    await host.click('#ranks');
    await host.click('#sheet details:has(.scoreline) > summary');
    assert.match(await host.innerText('.scoreline'), /一句话救两个场/);
    assert.match(await host.innerText('#ranks'), /★\s*0\s*:\s*0/);
    assert.deepEqual(await scores(),expected);
    assert.deepEqual(errors,[]);
    console.log('Scenes: eight writers, seven anonymous choices each, two voting rounds, leaderboard and reload passed');
  } finally {
    await browser?.close();
    room.close();
  }
}
main().catch(e => {console.error(e); process.exitCode=1;});
