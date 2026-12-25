// The laptop owns the draw and score. It never loads audio or forwards a catalogue.
const songGame = (() => {
  const esc = value => Party.esc(String(value));
  const trial = () => !!Party.trial?.();
  const team = () => trial()?0:turn%2;
  const lastTurn = () => trial()?1:3;
  const firstPair = () => !trial() && turn===1;
  const roundNumber = () => trial()?turn+1:Math.floor(turn/2)+1;
  const teamName = () => trial()?'试测队':team() ? '蓝队' : '红队';
  const label = i => i===0 ? '首唱' : i===seats.length-1 ? '猜手' : '接唱';
  const name = i => esc(player(seats[i])?.name || '未连接');
  const player = id => Party.players().find(p => p.id === id);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const action = (key, title, enabled = true, primary = false) =>
    '<button type="button" data-song="' + key + '"' + (enabled ? '' : ' disabled') +
    (primary ? ' class="song-primary"' : '') + '>' + title + '</button>';

  let root, turn, scores, paired, phase, seats, pool, demo, target, draws, index, voice;
  let checked, cards, played, distractors, invited, listening;
  let serial = 0, armAt = 0, armTimer, covered=true;
  let candidates, reviewPositions, enrolled, drag, picked;

  let reserved, bank, lounge, options, picks, matched;
  const judgedTurns=()=>turn+Number(phase==='done'||matched!==null);
  const key=title=>String(title||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu,'');
  function shuffle(list) {
    const copy=list.slice();
    for(let i=copy.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [copy[i],copy[j]]=[copy[j],copy[i]];
    }
    return copy;
  }
  // Title-only alternatives from the party songbook for small personal libraries.
  // No audio, artwork, answers, or lyric files are attached to these options.
  const extraTitles=["黄昏", "流星雨", "双截棍", "分手快乐", "他一定很爱你", "爱的主打歌", "Super Star", "十年", "遇见", "七里香", "江南", "老鼠爱大米", "童话", "夜曲", "暧昧", "千里之外", "隐形的翅膀", "舞娘", "日不落", "青花瓷", "自由飞翔", "北京欢迎你", "稻香", "小酒窝", "爱情买卖", "我叫小沈阳", "偏爱", "荷塘月色", "我很快乐", "素颜", "那些年", "后会无期", "爱的供养", "逆战", "最炫民族风", "有点甜", "致青春", "修炼爱情", "一万个舍不得", "小苹果", "平凡之路", "匆匆那年", "小幸运", "默", "演员", "告白气球", "成都", "刚好遇见你"];

  // A second tap can land on a newly rendered answer or score button at the same coordinates.
  function protectAnswer() {
    armAt = Date.now() + 500;
    clearTimeout(armTimer);
    armTimer = setTimeout(()=>{ if(root){ armAt=0; draw(); } },510);
  }

  function html() { return '<div id="song-host" class="song-ui"></div>'; }

  function start(saved) {
    leave();
    root = document.getElementById('song-host');
    root.onclick = handle;
    root.onpointerdown = beginDrag;
    root.onpointermove = moveDrag;
    root.onpointerup = dropSeat;
    root.onpointercancel = root.onlostpointercapture = cancelDrag;
    window.addEventListener('blur',cancelDrag);
    window.addEventListener('keydown',escapeDrag);
    // Only judged turns survive a fresh entry. Never resume a private card or a live timer.
    turn = saved?.relay.turn ?? 0;
    scores = saved?.relay.scores.slice() ?? [0, 0];
    paired = saved?.relay.paired?.slice() ?? saved?.raw.slice() ?? [0, 0];
    reserved=saved?.relay.reserved;
    draws=saved?.relay.draws?.slice()||[];
    cards = new Map();
    newQuestion();
  }

  function leave() {
    armAt = 0; clearTimeout(armTimer);
    cancelDrag();
    window.removeEventListener('blur',cancelDrag);
    window.removeEventListener('keydown',escapeDrag);
    if (root) {
      root.onclick = root.onpointerdown = root.onpointermove = root.onpointerup = null;
      root.onpointercancel = root.onlostpointercapture = null;
    }
    root = phase = paired = cards = seats = pool = checked = draws = played = target = voice = distractors = scores = reviewPositions = null;
  }

  function checkpoint(manual=false) {
    const next=judgedTurns();
    if (!root || trial() || (!next && !manual) || next>lastTurn()) return null;
    return {turn:next,scores:scores.slice(),paired:paired.slice(),reserved,draws:draws.slice()};
  }

  function standing() {
    if (!root || trial()) return null;
    const judged=judgedTurns();
    // A completed pair can finish the match until the GM opts into the next pair.
    return {rounds:Math.floor(judged/2),raw:paired.slice(),pending:judged%2===1,early:judged<roundNumber()*2};
  }

  function rosterIds(reserved=phase==='check') {
    // The room already applied the GM's headcount and observer boundary. Only this
    // team's roster controls its relay. A short disconnect still reserves the baton.
    const ids = Party.players().filter(p=>p.team===team() && (!reserved || enrolled.has(p.id))).map(p=>p.id);
    const count = Math.max(2,ids.length);
    if (roundNumber()===2 && ids.length) ids.push(ids.shift());
    return {count, ids};
  }

  function newQuestion(restart = false) {
    // A missing catalog may stop this draw before any card is sent. It is never a verdict.
    matched=null;options=[];picks=[];
    covered=true;
    picked=null;
    armAt = 0; clearTimeout(armTimer);
    enrolled = new Set(Party.players().filter(p=>p.online).map(p=>p.id));
    const {count, ids} = rosterIds(true);
    // A restart aborts just this chain. Keep the chosen order, readiness and banked rounds.
    restart = restart && connected() && seats.length===count;
    if (!restart) seats = ids.slice(0, count);
    const unique = new Map();
    for (const item of Party.catalog()) {
      if (!(item.duration >= 30 && item.duration <= 60) || !item.lines?.length) continue;
      // Bound private lyrics well below the transport limit, including JSON escaping.
      if (new TextEncoder().encode(JSON.stringify(item.lines)).length > 26500) continue;
      if (key(item.title)) unique.set(key(item.title), item);
    }
    pool = [...unique.values()];
    // An empty library is actionable in the app. Only loopback test fixtures can simulate playback.
    demo = pool.length < count && Party.testMedia?.()===true;
    if (!demo && pool.length < count) {
      phase='unavailable';
      checked=new Set();
      cards.clear();
      return draw();
    }
    if (demo) {
      const lines = ['当前行会随进度高亮', '请用记下的旋律开唱', '下一棒只听现场人声',
        '未接棒的队员请背屏', '片段结束后自动循环', '接棒人点听清后交棒'].map((content,i) => ({time:5*i,content}));
      pool = Array.from({length:48}, (_,i) => ({id:i, duration:30, lines, title:'试跑题 ' + String(i+1).padStart(2,'0')}));
    }
    // Reserve the answer titles BEFORE anyone gets a lounge card. Keep this
    // partition across both teams, restarts and recovered sessions. Even an
    // unlimited number of skips cannot pull a choice into the headphone mix.
    // A seven-singer relay needs six distinct distractions. Keep the same
    // answer bank for both teams even when the active lineups are uneven.
    const capacity=pool.length>=24?Math.min(40,Math.max(20,pool.length-6)):0;
    if(!reserved || reserved.length!==capacity || reserved.some(id=>!pool.some(t=>t.id===id)))
      reserved=shuffle(pool).slice(0,capacity).map(t=>t.id);
    bank=pool.filter(t=>reserved.includes(t.id));
    let choices=bank.length?bank:pool;
    candidates=choices.filter(t=>!draws.includes(t.id));
    if(!candidates.length){
      candidates=choices.filter(t=>t.id!==draws.at(-1));
      draws=[];
    }
    if(!bank.length)candidates=[pick(candidates)];
    lounge=pool.filter(t=>!reserved.includes(t.id)&&!candidates.includes(t));
    target=null;
    index = 0;
    phase = 'check';
    listening = invited = false;
    if (!restart) checked = new Set();
    played = new Map();
    distractors = [];
    reviewPositions = [];
    cards.clear();
    if (restart) return lockSong();
    publish();
  }

  function lockSong() {
    if (phase!=='check'||!eligible()) return;
    target=pick(candidates);
    draws.push(target.id);
    // Include the actual answer by construction, then shuffle all 20 equally.
    const decoys=bank.length?shuffle(bank.filter(t=>t!==target)).map(t=>t.title):
      shuffle(extraTitles.filter(title=>!pool.some(t=>key(t.title)===key(title))));
    options=shuffle([target.title,...decoys.slice(0,19)]);
    phase='memory';
    voice={time:0,started:false,playing:false};
    publish();
  }

  // Each phone consumes its own shuffled bag. The answer never enters any bag.
  function freeTrack(id) {
    const previous = cards.get(id)?.clip;
    let bag = played.get(id);
    if (!bag?.length) {
      bag = lounge.slice();
      played.set(id,bag);
    }
    const next = pick(bag.filter(t => t !== previous)) || bag[0];
    bag.splice(bag.indexOf(next),1);
    return next;
  }

  function modeFor(i) {
    if (phase === 'done') return 'done';
    if (i < 0) return 'standby';
    if (phase === 'check') return checked.has(seats[i]) ? 'wait' : 'check';
    if (phase === 'memory') return i === 0 ? 'memory' : 'wait';
    if (i < index) return 'quiet';
    if (phase === 'guess') return 'guess';
    if (phase === 'reveal') return 'quiet';
    if (i === index) return 'sing';
    if (i === index + 1 && invited) return listening ? 'listen' : 'receiver';
    return 'wait';
  }

  function sendCard(id, change = false) {
    const i = seats.indexOf(id);
    const mode = i<0 && checked.has(id) && !['guess','reveal','done'].includes(phase) ? 'wait' : modeFor(i);
    let card = cards.get(id);
    const free=mode==='standby'&&!['guess','reveal','done'].includes(phase);
    // A review is private to the finished singer. Give every reviewer a fresh
    // token when guessing begins so any manual playback pauses at that boundary.
    const review=mode==='quiet' && i>=0 && i<index;
    const stopReview=review && phase==='guess' && !card?.atGuess;
    if (!card || card.mode !== mode || card.free!==free || change || stopReview) {
      let clip;
      if (mode === 'wait' || mode === 'check' || free) {
        const keep = !change && mode==='wait' && (card?.mode==='check' || card?.free);
        clip = keep ? card.clip : freeTrack(id);
      } else if (mode === 'memory') clip = target;
      else if (mode === 'sing') clip = distractors[index];
      else if (review) clip = distractors[i];
      // Keep the waiting warning through a track change until the new clip actually plays.
      const ack=mode==='wait' && !change && (card?.free || card?.mode==='check') ? card.token : undefined;
      card = {mode, token:++serial, clip, free, ack, atGuess:phase==='guess', blocked:mode === 'wait' && !!card?.blocked};
      cards.set(id,card);
    }
    const data = {
      token:card.token, mode, demo, team:teamName(), round:roundNumber(),
      seat:i+1, role:i<0 ? '' : label(i), ready:mode==='wait' && ready(id),
      peer:['listen','receiver'].includes(mode) ? player(seats[index])?.name :
           mode==='sing' ? player(seats[index+1])?.name : ''
    };
    if (mode==='sing') Object.assign(data,{invited,listening});
    if (mode==='guess') Object.assign(data,{options:options.slice(),picks:picks.slice()});
    if (matched!==null && i===index) data.matched=matched;
    if (['wait','memory','sing'].includes(mode)) data.autoplay=true;
    data.preparing=phase==='check';
    if(free)data.canListen=true;
    // The same card is reissued after a disconnect. Only its owner gets the saved position.
    if (mode === 'memory' || mode === 'sing') data.position = voice.time;
    // Only the first singer gets the named original. The last seat gets
    // plain song titles without any answer flag, track IDs or media.
    if (i===0 && ['memory','sing'].includes(mode)) data.melody=target.title;
    if (review) data.position=reviewPositions[i];
    const t = card.clip;
    if (t) {
      // Legacy phones understand quiet and stop safely without starting a
      // random lounge track. Updated phones can opt into local replay.
      data[review?'review':'track'] = {title:t.title, artist:t.artist||'', duration:t.duration,
        url:demo ? '' : Party.url(t.id), lines:t.lines};
    }
    if (player(id)?.online) Party.send(id,data);
  }

  function publish() {
    for (const {id} of Party.players()) sendCard(id);
    draw();
  }

  function roster() {
    if (!root || phase==='unavailable') return;
    if (phase==='check') {
      for (const p of Party.players()) if (p.online) enrolled.add(p.id);
    }
    const {count,ids} = rosterIds();
    // Only a real transfer/removal invalidates roles. Late arrivals fill gaps
    // without reshuffling the chosen order or clearing anyone's playback.
    if (phase==='check') {
      if (pool.length<count) return newQuestion();
      // A substitution changes the lineup, not the listening session of every other phone.
      seats=seats.filter(id=>ids.includes(id)).slice(0,count);
      for (const id of ids) if (seats.length<count && !seats.includes(id)) seats.push(id);
      for (const id of checked) if (!player(id)) checked.delete(id);
    } else if (!['done','reveal'].includes(phase) && seats.some(id=>!ids.includes(id))) return newQuestion();
    if (['sing','memory'].includes(phase) && !player(seats[index])?.online) voice.playing = false;
    publish();
  }

  function resetReady(id) {
    if (phase!=='check' || !player(id)) return;
    checked.delete(id);
    // Invalidate delayed Ready packets, even when the phone never left its check screen.
    cards.delete(id);
    sendCard(id);
    draw();
  }

  function input(id,data) {
    if (!root || !data || !player(id)?.online) return;
    const card = cards.get(id);
    if (!card) return;
    // Sync only reissues the sender's current card, never a stale action or another player's data.
    if (data.op==='resync') return sendCard(id);
    if (card.token !== data.token) {
      if ((card.mode==='wait' && (data.op==='ready'||data.op==='free') && data.token===card.ack) ||
          (data.op==='waiting' && Number.isInteger(data.seat))) sendCard(id);
      return;
    }
    const mode = card.mode;
    if (data.op==='unready') return resetReady(id);
    if ((mode==='standby' && card.free && data.op==='free') || (mode==='check' && data.op==='ready')) {
      // A Ready listener can move between the bench and a baton without starting over.
      checked.add(id);
      sendCard(id);
      draw();
    } else if (mode === 'wait' && data.op === 'waiting' && typeof data.playing === 'boolean') {
      // Intentional pauses in the lounge are allowed. An audio failure still needs attention.
      const blocked = !data.playing && data.paused!==true;
      if (card.blocked !== blocked) {
        card.blocked = blocked;
        sendCard(id);
        draw();
      } else if (Number.isInteger(data.seat) && (data.seat!==seats.indexOf(id)+1 || data.ready!==ready(id))) {
        sendCard(id);
      }
    } else if (mode === 'wait' && data.op === 'next') {
      sendCard(id,true);
    } else if (mode==='memory' && data.op==='memorized' && voice.started) {
      beginSinging();
    } else if (mode==='sing' && data.op==='invite' && !invited && voice.playing) {
      // Keep the invitation for a receiver who briefly went offline.
      invited = true;
      publish();
    } else if (mode==='receiver' && data.op==='listen' && id===seats[index+1]) {
      listening = true;
      publish();
    } else if (mode==='listen' && data.op==='heard' && id===seats[index+1]) {
      // The invited receiver heard a live voice. The sender's headphones may
      // already be paused, or their phone asleep, when the acknowledgement arrives.
      // A fresh card token after each role change makes late acknowledgements harmless.
      reviewPositions[index]=voice.time;
      index++;
      if (index < seats.length-1) return beginSinging();
      phase='guess';
      protectAnswer();
      publish();
    } else if (mode==='guess' && phase==='guess' && id===seats[index] &&
               (data.op==='choose'||data.op==='submit')) {
      const list=data.picks;
      if(!Array.isArray(list)||list.length>3||new Set(list).size!==list.length||
        list.some(n=>!Number.isInteger(n)||n<0||n>=options.length))return;
      if(data.op==='submit'&&!list.length)return;
      picks=list.slice();
      if(data.op==='choose')return paintClock();
      matched=picks.some(n=>options[n]===target.title);
      phase='reveal';
      award(matched);
      protectAnswer();
      publish();
    } else if (mode==='quiet' && card.clip && data.op==='reviewTime') {
      // A scrub or replay must never move the current singer's projected lyrics.
      if (Number.isFinite(data.time) && data.time>=0 && data.time<=card.clip.duration)
        reviewPositions[seats.indexOf(id)]=data.time;
    } else if (data.op === 'retry' && card.clip) {
      // Expired object URLs must be renewed while keeping the current target and scores intact.
      const refresh=Party.refresh;
      if (!refresh || demo) return sendCard(id);
      if (card.refreshing) return;
      card.refreshing=true;
      refresh().catch(()=>{}).finally(()=>{
        card.refreshing=false;
        if (root && cards.get(id)===card) sendCard(id);
      });
    } else if ((mode === 'sing' || mode === 'memory') && data.op === 'time') {
      if (!Number.isFinite(data.time) || data.time < 0 || data.time > card.clip.duration + 0.5 ||
          typeof data.playing !== 'boolean') return;
      voice.time = Math.min(data.time,card.clip.duration);
      voice.playing = data.playing;
      voice.started ||= data.playing;
      paintClock();
    }
  }

  function beginSinging() {
    const remaining = lounge.filter(t => !distractors.includes(t));
    // A manually enlarged team may outgrow a small lounge. Keep the answer bank separate.
    distractors.push(pick(remaining) || pick(lounge.filter(t=>t!==distractors.at(-1))) || lounge[0]);
    voice = {time:0,started:false,playing:false};
    invited = listening = false;
    phase = 'sing';
    publish();
  }

  function award(hit) {
    if(hit)scores[team()]++;
    if(team()===1)paired=scores.slice();
  }

  function beginDrag(e) {
    if (phase!=='check' || drag || e.button!==0 || !e.isPrimary) return;
    const slot=e.target.closest('.song-seat');
    if (!slot || seats.length<2) return;
    const action=e.target.closest('button')?.dataset.song;
    if (slot.matches('.song-empty') && !picked) return;
    e.preventDefault();
    // Capture on a stable ancestor even over a button. A Ready message can replace the
    // whole card mid-gesture. Only a stationary release can invoke a button.
    root.setPointerCapture(e.pointerId);
    drag={pointer:e.pointerId,action,from:Number(slot.dataset.baton??seats.length-1),
      order:seats.slice(),x:e.clientX,y:e.clientY};
  }

  function showDrag() {
    const {from,x,y}=drag;
    const slots=[...root.querySelectorAll('.song-seat')];
    const under=document.elementFromPoint(x,y);
    let target=under?.closest('.song-seat');
    if (!target && under?.closest('.song-seats')) {
      // A drop in the gap between cards should go to the nearest slot.
      target=slots.find(slot=>{
        const r=slot.getBoundingClientRect();
        return x>=r.left-8 && x<=r.right+8 && y>=r.top-8 && y<=r.bottom+8;
      });
    }
    const to=target && root.contains(target) ? Number(target.dataset.baton??seats.length-1) : -1;
    slots.forEach((slot,i)=>{
      slot.classList.toggle('song-held',i===from);
      slot.classList.toggle('song-drop',slot===target && to!==from);
    });
    const badge=root.querySelector('.song-moving');
    badge.hidden=false;
    badge.textContent=player(seats[from]).name+(to<0?' · 松开取消':' → 第 '+(to+1)+' 棒');
    badge.style.left=Math.max(8,Math.min(x+12,innerWidth-badge.offsetWidth-8))+'px';
    badge.style.top=Math.max(8,y-badge.offsetHeight-10)+'px';
    return to;
  }

  function moveDrag(e) {
    if (drag?.pointer!==e.pointerId) return;
    if (!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5) return;
    drag.moved=true;
    drag.x=e.clientX;
    drag.y=e.clientY;
    return showDrag();
  }

  function escapeDrag(e) {
    if (e.key!=='Escape') return;
    cancelDrag();
    if (picked) {picked=null;draw()}
  }

  function cancelDrag(e) {
    if (!drag || (e?.pointerId!=null && e.pointerId!==drag.pointer)) return;
    const {pointer}=drag;
    drag=null;
    if (root.hasPointerCapture(pointer)) root.releasePointerCapture(pointer);
    root.querySelectorAll('.song-held,.song-drop').forEach(el=>el.classList.remove('song-held','song-drop'));
    const badge=root.querySelector('.song-moving');
    if (badge) badge.hidden=true;
  }

  function dropSeat(e) {
    if (drag?.pointer!==e.pointerId) return;
    const {action,from:origin}=drag;
    let from=origin, to=moveDrag(e);
    const moved=drag.moved;
    cancelDrag();
    if (phase!=='check') return;
    if (!moved) {
      if (action) {
        picked=null;
        root.querySelector('[data-song="'+action+'"]')?.click();
        return;
      }
      if (!picked || picked===seats[from]) {
        picked=picked?null:seats[from];
        return draw();
      }
      to=from;
      from=seats.indexOf(picked);
    }
    if (from<0 || !Number.isInteger(to) || to<0 || to===from) return;
    picked=null;
    // Reorder identities only. Ready, playback and private cards stay keyed by player.
    const [id]=seats.splice(from,1);
    seats.splice(to,0,id);
    publish();
  }

  function handle(e) {
    const button = e.target.closest('button[data-song]');
    if (!root || !button || button.disabled || !root.contains(button)) return;
    const op = button.dataset.song;
    if (op==='cover' && ['memory','sing'].includes(phase)) {
      covered=!covered;
      return draw();
    }
    if (op==='restart' && matched===null && ['memory','sing','guess','reveal'].includes(phase)) return newQuestion(true);
    if (phase === 'check') {
      if (op.startsWith('seat-')) {
        const i = Number(op.slice(5));
        const ids = rosterIds().ids;
        const other = seats.indexOf(ids[(ids.indexOf(seats[i])+1)%ids.length]);
        if (other < 0) seats[i] = ids[(ids.indexOf(seats[i])+1)%ids.length];
        else [seats[i],seats[other]] = [seats[other],seats[i]];
      } else if (op.startsWith('reset-')) return resetReady(seats[Number(op.slice(6))]);
      else if (op === 'start') return lockSong();
      else return;
    } else if (phase === 'guess' && op === 'reveal') {
      phase = 'reveal';
      protectAnswer();
    } else if (phase === 'reveal' && (matched===null?['yes','no'].includes(op):op==='next')) {
      if(matched===null){
        matched=op==='yes';
        award(matched);
        // Pause at the same decision as a phone submission. Unsubmitted picks are not an oral answer.
        if(firstPair()){
          picks=[];
          protectAnswer();
          return publish();
        }
      }
      if (turn < lastTurn()) { turn++; return newQuestion(); }
      phase = 'done';
    } else return;
    voice = {time:0,started:false,playing:false};
    publish();
  }

  const available = id => player(id)?.online && player(id).team === team();
  const connected = () => seats.every(available);
  function ready(id) {
    // A GM restart clears private cards before the new draw. The same connected
    // players already confirmed, so eligibility must not require an old audio card.
    return !!player(id)?.online && checked.has(id) && !cards.get(id)?.blocked;
  }
  function eligible() {
    return connected() && seats.length === rosterIds().count && seats.every(ready);
  }

  // Project the exact phone order. Until submission the answer has no special
  // markup, and only a validated choice from the final seat can change a row.
  function choiceBoard(submitted) {
    const rows=options.map((title,i)=>{
      const answer=submitted && title===target.title;
      return '<li data-live-choice="'+i+'" data-chosen="'+picks.includes(i)+'"'+(answer?' data-answer':'')+'>'+
        '<b>'+String(i+1).padStart(2,'0')+'</b><span>'+esc(title)+'</span>'+
        (answer?'<strong>原曲</strong>':'')+'</li>';
    });
    return '<ol class="song-live" aria-label="猜手的选歌列表">'+rows.join('')+'</ol>';
  }

  function paintClock() {
    if (!root) return;
    const status = root.querySelector('.song-status');
    if (!status) return;
    if (phase === 'guess') {
      root.querySelectorAll('[data-live-choice]').forEach((row,i)=>{
        const chosen=String(picks.includes(i));
        if (row.dataset.chosen!==chosen) row.dataset.chosen=chosen;
      });
      status.textContent='已选 '+picks.length+' / 3 首　·　'+(available(seats[index])?'等待提交':'猜手离线，等待重连');
      return;
    }
    const t = phase === 'sing' ? distractors[index] : target;
    const progress = root.querySelector('progress');
    progress.max = t.duration;
    progress.value = voice.time;
    const msg = !voice.started ? '等待手机开始播放' : !voice.playing ? '已暂停，请在手机继续' :
      Math.floor(voice.time) + ' / ' + Math.ceil(t.duration) + ' 秒';
    status.textContent = msg;
    if (phase==='sing') {
      if (!available(seats[index+1])) {
        status.textContent = '第 '+(index+2)+' 棒离线，请打开原手机页面重连';
      } else if (invited && !voice.playing) {
        status.textContent = listening?'接棒人听清后直接点「听清楚了」':'请接棒人点「准备好了，请开唱」';
      } else if (!available(seats[index])) {
        status.textContent = '第 '+(index+1)+' 棒离线，请打开原手机页面重连';
      } else if (voice.started && !voice.playing) {
        status.textContent = '第 '+(index+1)+' 棒已暂停，请在手机继续播放';
      }
    }
    if (covered && phase === 'memory') return;
    const lines = t.lines;
    const at = lines.findLastIndex(line=>line.time <= voice.time);
    const box = root.querySelector('.song-lines');
    // A local player can report playback synchronously before publish() has
    // replaced the private listening panel with the distractor lyrics.
    if (!box) return;
    const key = String(at);
    if (box.dataset.line === key) return;
    box.dataset.line = key;
    const parts = [at>0 ? lines[at-1].content : '',lines[at]?.content || '前奏',lines[at+1]?.content || ''];
    parts.forEach((text,i)=>box.children[i].textContent=text);
  }

  function draw() {
    if (phase==='unavailable') {
      root.innerHTML='<h2>可播放歌曲不足</h2><p>请房主先在「派对曲库」准备选段，再回大厅进入接力。其他六款游戏可直接开玩。</p><a href="ready.html" target="_blank" rel="noopener">打开派对曲库 ↗</a>';
      return;
    }
    const shown=Party.adjusted?.(scores)??scores;
    const rule = seats.length===2?'两人接力，首唱用新词唱原曲的调，猜手从 20 首里最多选 3 首。第二题交换角色。':'首棒记旋律，每棒用上一棒的调唱新词，猜手从 20 首里最多选 3 首。';
    const {count} = rosterIds();
    let heading, hint, buttons = '', tag, meter = false;
    if (phase === 'check') {
      tag = '本题耳机就绪　' + seats.filter(ready).length + ' / ' + count;
      heading = seats.length < count ? '等' + teamName() + '队员加入' : eligible() ? '全员就绪，准备开唱' : '戴好耳机，点 Ready';
      hint = eligible()?'点开始后，'+name(0)+' 的耳机将自动播放原曲。其他人继续听歌，请背对大屏。':demo ? '可用曲目不足 ' + count + ' 首，本题仅模拟进度和操作提示，全程无声。' :
        '手机点 Ready 随机听歌。接力队员请背对大屏，确认声音只在耳机里播放。';
      if (!connected()) {
        heading = '等待队员重连';
        hint = '已保留棒次和准备状态。若队员已经离场，房主可在「加入房间」中移除。';
      }
      buttons = action('start',demo ? '开始无声试跑' : '开始',eligible(),true);
    } else if (phase === 'memory') {
      tag = '首棒私听';
      heading = name(0) + ' 正在记旋律';
      hint = '首棒在手机上点「听清了，准备唱」，耳机就会切到干扰曲。';
      meter = true;
    } else if (phase === 'sing') {
      tag = '第 ' + (index+1) + ' 棒 → 第 ' + (index+2) + ' 棒　·　' + (listening?'正在唱':invited?'等待接听':'准备中');
      heading = name(index) + (listening ? ' 正在唱给 ' : ' 准备唱给 ') + name(index+1) + ' 听';
      hint = listening ? name(index+1)+' 听清旋律后在手机点「听清楚了」，自动'+(index+2===seats.length?'进入猜歌。':'交棒。') :
        invited ? name(index+1) + ' 的音乐已停。摘下耳机，点「准备好了，请开唱」。' :
        name(index)+' 在手机点「可以唱了」，等 '+name(index+1)+' 确认接听后，用记住的调唱右边的词。';
      meter = true;
    } else if (phase === 'guess') {
      tag = '末棒猜歌';
      heading = name(index) + ' 正在选歌';
      hint = '20 选 1 至 3 首，命中原曲得 1 分。';
      buttons = action('reveal','改用口答并揭晓');
    } else if (phase === 'reveal') {
      tag = demo ? '试跑判分' : '原曲揭晓';
      heading = esc(target.title);
      hint = (target.artist ? esc(target.artist) + '　·　' : '') + '房主判定本题正误，' +
        (turn===lastTurn() ? '本题结束后查看成绩。' : trial()?'下一题两人换位。':firstPair()?'判分后完成第一轮。':'下一题换蓝队。');
      if(matched===null)buttons = action('no','没猜中') + action('yes','猜中 ＋1',true,true);
      else {
        tag=matched?'命中原曲　·　'+teamName()+' ＋1':'未命中　·　本题 0 分';
        hint=picks.length?name(index)+' 选了 '+picks.map(i=>'《'+esc(options[i])+'》').join('、'):'房主已判定口答';
        if(firstPair())hint+='。红蓝各答一题，点右上角「结束并入榜」，或加赛一轮。';
        buttons=action('next',firstPair()?'继续加赛':turn===lastTurn()?'查看成绩':'下一题',true,!firstPair());
      }
    } else {
      tag = '红蓝已完成 2 轮';
      heading = shown[0]===shown[1] ? '平局' : (shown[0]>shown[1]?'红队':'蓝队')+'获胜';
      hint = '红队 ' + shown[0] + ' 分　/　蓝队 ' + shown[1] + ' 分。点右上角「结束并入榜」。';
    }
    if(trial()&&phase==='done'){
      tag='双人试测结束';heading='猜中 '+shown[0]+' / 2 题';hint='试测不计入总榜。点「退出试测」返回大厅。';
    }
    // Empty slots reflect the selected room size and do not block connected teammates.
    const size=Party.headcount?.();
    const planned=trial()?2:size?Math.floor((size+(team()?0:1))/2):Math.max(4,count);
    const vacant=phase==='check'?Array.from({length:Math.max(count,planned)-seats.length},(_,i)=>{
      const slot=seats.length+i;
      return '<div class="song-seat song-empty"><b>'+ (slot+1) +'　空位</b><small>'+(slot<count?'等待入场':'本题跳过')+'</small></div>';
    }).join(''):'';
    const sortable=phase==='check' && seats.length>1;
    if (drag && (!sortable || drag.order.length!==seats.length || drag.order.some((id,i)=>seats[i]!==id))) cancelDrag();
    if (!sortable || !seats.includes(picked)) picked=null;
    const seatsHtml = seats.map((id,i)=>{
      const p = player(id);
      const active = phase === 'check' ? ready(id) : i === index;
      const state = !p?.online ? '离线' : p.team !== team() ? '已换队' :
        i<index && phase!=='done' ? '已交棒 · 可复盘' : cards.get(id)?.blocked ? '等候曲已停，请在手机继续' : ({
        check:'待准备',wait:'已就绪',memory:'记旋律',receiver:'待接唱',listen:'听现场',
        sing:listening?'演唱':invited?'等对方就绪':'听干扰曲',guess:'作答',quiet:'停播'
      })[modeFor(i)] || '';
      return '<div class="song-seat'+ (active ? ' song-on' : '')+(picked===id?' song-picked':'') +'"'+
        (sortable?' data-baton="'+i+'"':'')+'><b>'+ (i+1) +'　'+name(i)+'</b><small>'+
        label(i)+' · '+state+'</small>'+(phase==='check'?'<div class="song-tools">'+action('seat-'+i,'换人')+action('reset-'+i,'重置',!!p?.online)+'</div>': '')+'</div>';
    }).join('');
    const bench=phase==='check'?Party.players().filter(p=>!seats.includes(p.id)):[];
    const standby=bench.length?'<aside class="song-lounge"><b>休息区 · 不影响本题开场</b>'+
      bench.map(p=>{
        const state=!p.online?'离线':ready(p.id)?'已就绪':cards.get(p.id)?.blocked?'请继续播放':'待准备';
        return '<span class="'+(ready(p.id)?'song-ok':'')+'">'+(p.team?'蓝':'红')+' · '+esc(p.name)+'　'+state+'</span>';
      }).join('')+'</aside>':'';
    const playingClip = phase==='memory' ? target : distractors[index];
    const onStage = meter;
    const board=phase==='guess' || (phase==='reveal' && matched!==null && picks.length>0);
    let screen=board?choiceBoard(phase==='reveal'):'';
    if (onStage) {
      const memory=phase==='memory';
      const left=covered ? '<h3>原曲已遮住</h3><p>'+(memory?'只有首棒能看到原曲。':'第 '+(index+1)+' 棒传给第 '+(index+2)+' 棒，猜手请背屏。')+'</p>' :
        '<h3>'+esc(target.title)+'</h3><small>'+esc(target.artist||'')+'</small>'+
        (memory?'<p>先记旋律，暂时不用唱。</p>':'<div class="song-reference" aria-label="原曲歌词参考">'+target.lines.map(l=>'<div>'+esc(l.content)+'</div>').join('')+'</div>');
      const right=covered&&memory?'<h3>首棒正在私听</h3>':
        '<h3>'+esc(playingClip.title)+(playingClip.artist?'　<small>'+esc(playingClip.artist)+'</small>':'')+'</h3>'+
        '<div class="song-lines"><span></span><strong class="song-current"></strong><span></span></div>';
      screen='<div class="song-compare"><section class="song-source"><b>要传的旋律　·　原曲</b>'+left+'</section>'+
        '<section class="song-now"><b>'+name(index)+' 的耳机　·　'+(memory?'原曲试听':'干扰曲 / 唱这些词')+'</b>'+right+'</section></div>';
      buttons=action('cover',covered?'显示原曲':'遮住原曲')+buttons;
    }
    if (matched===null && !['check','done'].includes(phase)) buttons = action('restart','重新开始本题') + buttons;
    root.innerHTML =
      '<div class="broadcast'+(board?' song-projector':'')+'"><div class="linehead"><b class="song-'+(team()?'blue':'red')+'">'+
      (phase==='done'?'全场结束':teamName()+'　/　第 '+roundNumber()+' 题')+
      '　·　A 歌 B 调 2.0</b><span>'+(demo?'无声试跑　·　':'大屏静音　·　')+(trial()?'试测队 '+shown[0]+' 分':'局内分　红 '+shown[0]+'　蓝 '+shown[1]+'　·　已完成 '+standing().rounds+' 轮')+'</span></div>'+
      '<div class="relayview'+(onStage?' song-onstage':'')+'">'+(!board && !onStage && typeof art==='function'?'<div>'+art(1)+'</div>':'')+
      '<section><small>'+tag+'</small><h2>'+heading+'</h2><p>'+hint+'</p></section>'+
      (phase==='guess'?'<b class="song-status" aria-live="polite"></b>':'')+'</div>'+screen+
      (meter?'<div class="song-meter"><progress></progress><b class="song-status"></b></div>':'')+
      '</div>'+(sortable?'<div class="song-sort">'+(picked?'已选 '+esc(player(picked).name)+'，点目标棒次移到那里，再点本人取消。':'拖动整张卡调整棒次，或先点姓名、再点目标位置。')+'</div><span class="song-moving" hidden></span>':'')+
      (phase==='done'?'':'<div class="song-seats">'+seatsHtml+vacant+'</div>')+
      standby+(buttons?'<div class="song-actions">'+buttons+'</div>':'')+
      (phase==='check'?'<p class="song-rule">'+rule+(trial()?'':' 猜中得 1 分。红蓝各答一题算一轮，可加赛一轮。')+'也可点「换人」切换队员。</p>':'');
    if (drag?.moved) showDrag();
    if (armAt>Date.now()) {
      for(const button of root.querySelectorAll('[data-song=reveal],[data-song=yes],[data-song=no],[data-song=next]')) button.disabled=true;
    }
    if (meter || phase === 'guess') paintClock();
  }
  return {html,start,leave,roster,input,standing,checkpoint,refreshScore:draw,liveScore:()=>scores.slice(),result:()=>phase==='done' ? scores.slice() : null};
})();
