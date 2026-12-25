// An already open host can issue a LAN store ticket with yesterday's Wi-Fi
// address. Use the reachable host of this invitation, keeping the store port
// and opaque path. Never change HTTPS signatures or other media URLs.
function localClipURL(raw) {
  if (location.protocol !== 'http:' || !/^http:\/\/[0-9.]+:\d+\/clip\/[a-f0-9]{48}$/.test(raw)) return raw;
  const url = new URL(raw);
  url.hostname = location.hostname;
  return url.href;
}

// One audio element per session keeps the user's playback permission across turns.
const songPhone = (() => {
  let root, card, audio, timer, playing, position, started, checked, elapsed, syncTimer;
  let failure, pending, retrying, resize, scrubbing, pausedByUser, armedAt = 0, armTimer;
  const setup = () => card.mode === 'check' || card.mode === 'standby';
  const query = sel => root?.querySelector(sel);
  const send = (op,more={}) => Party.send({op,token:card.token,...more});
  const button = (op,text,primary=false) =>
    '<button type="button" data-song-phone="'+op+'"'+(primary?' class="song-primary"':'')+'>'+text+'</button>';
  const clock = s => Math.floor(s/60) + ':' + String(Math.floor(s%60)).padStart(2,'0');

  function release() {
    clearInterval(syncTimer);
    clearInterval(timer);
    clearTimeout(armTimer);
    resize?.disconnect();
    pausedByUser = scrubbing = pending = retrying = failure = playing = checked = false;
    position = elapsed = 0;
    if (!audio) return;
    audio.onplaying = audio.onwaiting = audio.onpause = audio.onended = audio.onerror = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }

  function leave() {
    document.removeEventListener('visibilitychange',visibility);
    window.removeEventListener('pagehide',pause);
    release();
    armedAt = 0;
    if (root) root.onclick = null;
    root = audio = card = null;
  }

  function visibility() {
    if (document.hidden) pause();
  }

  function syncReady() {
    if (!card) return;
    if (setup() && playing) send(card.mode==='check'?'ready':'free');
    else if (card.mode==='wait' && !pending) tell();
  }

  function recovery() {
    const panel=query('.song-recovery');
    if (!panel) return;
    panel.hidden=!card.preparing || !(setup() || card.mode==='wait');
    const reset=panel.querySelector('[data-song-phone=unready]');
    reset.textContent=card.mode==='wait'?'退出准备':'重新进入';
  }

  function tell() {
    if (card && ['sing','memory'].includes(card.mode)) send('time',{time:position,playing});
    if (card?.mode === 'review') send('reviewTime',{time:position});
    if (card?.mode === 'wait') send('waiting',{playing,paused:pausedByUser});
  }

  function progress() {
    if (!card?.track || setup()) return;
    const {duration,lines} = card.track;
    const bar = query('progress');
    bar.max = duration;
    bar.value = position;
    const seek = query('.song-seek');
    if (!scrubbing) seek.value = position;
    seek.setAttribute('aria-valuetext',clock(position)+' / '+clock(duration));
    query('.song-time').textContent = clock(position) + ' / ' + clock(duration);
    const tape = query('.song-tape');
    if (tape) {
      const at = lines.findLastIndex(line=>line.time <= position);
      if (tape.dataset.line !== String(at)) {
        tape.querySelector('.song-current')?.classList.remove('song-current');
        tape.children[at]?.classList.add('song-current');
        tape.dataset.line = at;
      }
      const active = tape.children[Math.max(0,at)];
      if (active) tape.style.transform = 'translateY(-'+ (active.offsetTop + active.offsetHeight/2) +'px)';
    }
  }

  function bindSeek() {
    const slider = query('.song-seek');
    if (!slider) return;
    const active = card;
    slider.max = active.track.duration;
    // Preview locally while dragging. One committed seek avoids a stream of
    // network byte-range requests and keeps the stage below its input limit.
    function commit() {
      if (active !== card) return;
      scrubbing = false;
      position = elapsed = Math.min(slider.valueAsNumber,active.track.duration - 0.01);
      started = performance.now();
      if (!active.demo && audio?.getAttribute('src')) {
        const resume = playing && audio.paused;
        audio.currentTime = position;
        // A waiting clip may have ended while the pointer was held.
        if (resume) { playing = false; play(); return; }
      }
      progress();
      tell();
    }
    slider.onpointerdown = () => { if (active === card) scrubbing = true; };
    slider.oninput = () => {
      if (active !== card) return;
      if (!scrubbing) return commit(); // Keyboard / assistive input.
      position = slider.valueAsNumber;
      progress();
    };
    slider.onchange = slider.onpointerup = slider.onpointercancel =
      slider.onlostpointercapture = () => { if (scrubbing) commit(); };
  }

  function armActions() {
    clearTimeout(armTimer);
    const delay = armedAt - Date.now();
    const action = query('[data-song-phone="invite"],[data-song-phone="heard"],[data-song-phone="listen"],[data-song-phone="memorized"]');
    if (!action) return;
    action.disabled = delay > 0 || (['memory','sing'].includes(card.mode) && !playing);
    if (delay > 0) armTimer = setTimeout(armActions,delay+5);
  }

  function status() {
    armActions();
    if (!card?.track) return;
    const feedback = query('.song-feedback');
    const error = '片段载入失败，请检查连接后重试。';
    if (setup()) {
      const ready = query('[data-song-phone="ready"],[data-song-phone="free"]');
      ready.disabled = pending || playing;
      ready.textContent = pending ? '正在载入…' : playing ? '正在同步准备状态…' :
        failure ? '重新载入' : card.demo ? 'Ready · 开始模拟' : 'Ready · 开始听歌';
      feedback.textContent = failure ? error : '';
      return;
    }
    const play = query('[data-song-phone="play"]');
    play.textContent = pending ? '载入中，点按取消' : playing ? '暂停' :
      failure ? '重新载入' : card.mode==='review' ? '继续听' : checked || position > 0 ? '点按继续' : card.demo ? '开始无声模拟' : '点按播放';
    feedback.textContent = failure ? error : pending ? '正在载入片段…' :
      playing ? card.demo ? '仅模拟进度，不会发声。' :
        card.mode === 'wait' ? '本段播完自动换曲。' : '本段循环播放。' :
      card.mode==='review' ? '已暂停，可拖动进度条回听。' : '请戴好耳机，再点按播放。';
    progress();
  }

  function advance() {
    if (scrubbing || !playing || !card?.track) return;
    const duration = card.track.duration;
    position = card.demo ? elapsed + (performance.now()-started)/1000 : audio.currentTime;
    if (position >= duration && card.mode === 'wait') return next();
    if (card.demo) position %= duration;
    else position = Math.min(position,duration);
    progress();
    if (card.mode !== 'wait') tell();
  }

  function pause(intentional = false) {
    if (!card?.track) return;
    pending = false;
    if (playing && card.demo) elapsed = position;
    playing = false;
    clearInterval(timer);
    audio?.pause();
    if (intentional === true) pausedByUser = true;
    tell();
    status();
  }

  function next() {
    if (card.mode !== 'wait') return;
    pause();
    send('next');
  }

  function play() {
    if (!card?.track || playing || pending) return;
    pausedByUser = false;
    const active = card;
    const valid = () => card === active;
    const begin = () => {
      if (!valid() || !(pending || playing)) return;
      const firstPlay = !checked;
      pending = false;
      playing = checked = true;
      started = performance.now();
      clearInterval(timer);
      timer = setInterval(advance,180);
      status();
      // A Ready tap is also the browser's user gesture. Only confirm after sound actually starts.
      if (firstPlay && setup()) syncReady();
      else tell();
    };
    if (failure) {
      retrying = true;
      send('retry');
      return;
    }
    pending = true;
    status();
    if (card.demo) return begin();
    audio ||= new Audio();
    audio.loop = !setup() && card.mode !== 'wait';
    audio.onplaying = begin;
    audio.onwaiting = () => {
      if (!valid() || !playing) return;
      playing = false;
      pending = true;
      clearInterval(timer);
      tell();
      status();
    };
    audio.onended = () => { if (valid() && !scrubbing && card.mode === 'wait') next(); };
    audio.onpause = () => {
      if (valid() && playing && audio.paused && !audio.ended) pause();
    };
    audio.onerror = () => {
      if (!valid()) return;
      failure = true;
      pause();
    };
    if (!audio.getAttribute('src')) {
      audio.src = localClipURL(card.track.url);
      // Setting the default playback start before play() prevents a restart at zero.
      if (position > 0) audio.currentTime = position;
    }
    audio.play().catch(err=>{
      if (!valid() || !pending) return;
      failure = err.name !== 'NotAllowedError' && err.name !== 'AbortError';
      pause();
      if (!failure) {
        query('[data-song-phone="play"],[data-song-phone="ready"],[data-song-phone="free"]').textContent = '点按继续';
        query('.song-feedback').textContent = '浏览器暂停了播放，请点按继续。';
      }
    });
  }

  function choices() {
    return '<div class="song-options">'+card.options.map((title,i)=>
      '<button type="button" data-song-phone="choose" data-song-choice="'+i+'" aria-pressed="false">'+
      '<span aria-hidden="true"></span>'+Party.esc(title)+'</button>').join('')+'</div>'+
      '<div class="song-submit"><strong aria-live="polite"></strong>'+button('submit','提交答案',true)+'</div>';
  }

  function renderChoices() {
    if(!card?.options)return;
    for(const b of root.querySelectorAll('[data-song-choice]')){
      const i=Number(b.dataset.songChoice),selected=card.picks.includes(i);
      b.setAttribute('aria-pressed',String(selected));
      b.disabled=!selected && card.picks.length>=3;
      b.firstElementChild.textContent=selected?'✓':String(i+1).padStart(2,'0');
    }
    query('.song-submit strong').textContent='已选 '+card.picks.length+' / 3 首';
    query('[data-song-phone=submit]').disabled=!card.picks.length;
  }

  function click(e) {
    const b = e.target.closest('button[data-song-phone]');
    if (!b || !card || b.hidden || b.disabled || !root.contains(b)) return;
    const op = b.dataset.songPhone;
    switch (op) {
      case 'resync': {
        const feedback=query('.song-feedback');
        if (feedback) feedback.textContent='正在重新同步…';
        syncReady();
        return send('resync');
      }
      case 'unready': return send('unready');
      case 'choose': {
        const i=Number(b.dataset.songChoice);
        if(!card.options || !Number.isInteger(i))return;
        if(card.picks.includes(i))card.picks=card.picks.filter(n=>n!==i);
        else if(card.picks.length<3)card.picks=[...card.picks,i];
        renderChoices();
        return send('choose',{picks:card.picks});
      }
      case 'submit':
        if(card.picks?.length)return send('submit',{picks:card.picks});
        return;
      case 'play': return playing || pending ? pause(true) : play();
      case 'replay':
        if (card.mode!=='review') return;
        position = elapsed = 0;
        started = performance.now();
        if (!card.demo && audio?.getAttribute('src')) audio.currentTime=0;
        progress();
        tell();
        return play();
      case 'next': return next();
      case 'free': return card.track ? play() : send('free');
      case 'ready': return play();
      case 'memorized': case 'invite': case 'listen': case 'heard':
        // The same spot may become the next action before a double tap ends.
        armedAt = Date.now() + 420;
        armActions();
        tell();
        send(op);
        break;
    }
  }

  function brief() {
    const peer = Party.esc(card.peer || '');
    const [title,description] = {
      check: ['戴好耳机，准备出发',card.demo ? '本题无声，点 Ready 模拟播放。' : '点 Ready 随机听歌。请确保声音只在耳机里播放。'],
      review: ['已交棒 · 回听干扰曲','仅自己耳机可听。房主判分后结束复盘。'],
      wait: [card.preparing?(card.ready?'已就绪 · 自由听歌':'请继续播放'):'自由听歌',
        card.seat?'背对大屏。接棒时音乐会自动停止。':'本题在休息区，轮到你时会显示棒次。'],
      memory: ['记住原曲的旋律','先听不唱。听清后会自动切到干扰曲。'],
      receiver: ['准备好接唱了吗？','音乐已停。请背对大屏，摘下耳机，准备听 '+peer+' 唱。'],
      listen: ['听 '+peer+' 唱','记住旋律。'+(card.role==='猜手'?'听清后准备猜歌。':'听清后戴回耳机，再点下方按钮。')],
      sing: card.listening ? ['开唱！唱给 '+peer+' 听','用记住的调唱高亮的词，对方听清后自动交棒。'] :
        card.invited ? ['等 '+peer+' 摘下耳机','请先别唱，对方准备好后这里会提示开唱。'] :
        ['准备唱给 '+peer+' 听','用记住的调唱高亮的词。准备好再邀请对方。'],
      guess: card.options?['哪首是原曲？','20 首中选 1 至 3 首，命中就得 1 分。再点一次可取消。']:['请报出歌名','说出最初那首歌的名字。'],
      quiet: typeof card.matched==='boolean'?[card.matched?'猜中了！队伍 ＋1':'这次没猜中','答案已锁定，请看大屏揭晓。']:['本题已停播','请保密，由房主揭晓并判分。'],
      standby: ['本题休息',card.canListen ? '现在是'+card.team+'接力。戴好耳机，可随时开始听歌。' : '请保密，等待房主判分。'],
      done: ['本场结束','全部手机已停播，请看大屏。']
    }[card.mode];
    return (card.seat?'<small>第 '+card.seat+' 棒　/　'+card.role+'</small>':'')+
      '<h2>'+title+'</h2><p>'+description+'</p>';
  }

  function update(data) {
    if (!data?.mode) return;
    if (data.mode==='quiet' && data.review)
      data={...data,mode:'review',track:data.review,autoplay:false};
    if (root?.isConnected && card?.token === data.token && !retrying) {
      // Invitation and listening are live changes on a single microphone turn.
      // Keep both the playback callbacks and the slider bound to the original object.
      Object.assign(card,data);
      query('.song-brief').innerHTML = brief();
      const invite = query('[data-song-phone=invite]');
      if (invite) invite.hidden = card.invited || card.listening;
      renderChoices();
      recovery();
      if (setup() || card.mode==='wait') status();
      else armActions();
      return;
    }
    const retry = retrying && card?.token === data.token;
    const auto = data.mode === 'wait' || retry || data.autoplay;
    // Preserve the audio element and its gesture approval across the Ready acknowledgement.
    const continuing = card && setup() && playing && data.mode === 'wait' &&
      data.track?.url === card.track?.url && data.track?.title === card.track?.title;
    if (continuing) Object.assign(card,data);
    else {
      release();
      card = {...data};
      position = elapsed = data.position || 0;
    }
    const targetLabel=card.melody?'《'+Party.esc(card.melody)+'》':'上一棒的旋律';
    const task=card.mode==='sing'?'<div class="song-task"><span>要传的调</span><b>'+targetLabel+'</b></div>':'';
    const playable = card.track && !setup();
    const now=playable?'<div class="song-playing"><span>'+({memory:'原曲试听',sing:'干扰曲 / 唱词',review:'刚才的干扰曲',wait:'正在听'}[card.mode])+'</span><b>'+Party.esc(card.track.title||'音频片段')+'</b></div>':'';
    const text = playable ?
      '<div class="song-window"><div class="song-tape">'+card.track.lines.map(l=>'<div>'+Party.esc(l.content)+'</div>').join('')+'</div></div>' : '';
    const controls = card.mode==='guess' && card.options ? choices() : playable ? '<div class="song-meter"><progress hidden></progress><input type="range" class="song-seek" min="0" step="0.01" value="0" aria-label="拖动调整播放进度"><span class="song-time"></span></div>'+
      '<p class="song-feedback" role="status"></p><div class="song-actions">'+button('play','播放',card.mode==='wait'||card.mode==='review')+
      (card.mode==='review'?button('replay','从头听'):'')+
      (card.mode==='wait'?button('next','换一首'):'')+
      (card.mode==='memory'?button('memorized','听清了，准备唱',true):'')+
      (card.mode==='sing'&&!card.invited&&!card.listening?button('invite','可以唱了',true):'')+'</div>' :
      setup() && (card.track || card.canListen) ? '<p class="song-feedback" role="status"></p><div class="song-actions">'+button(card.mode==='check'?'ready':'free','Ready',true)+'</div>':
      card.mode==='receiver'?'<div class="song-actions">'+button('listen','准备好了，请开唱',true)+'</div>':
      card.mode==='listen'?'<div class="song-actions">'+button('heard','听清楚了',true)+'</div>':'';
    const recoveryButtons='<div class="song-recovery" hidden>'+button('resync','重新同步')+button('unready','退出准备')+'</div>';
    const control = document.querySelector('#control');
    control.innerHTML = '<div class="song-ui broadcast" id="song-phone" data-mode="'+card.mode+'"><div class="linehead"><b>'+
      (card.demo?'无声试跑':'耳机接力')+'</b><span>'+card.team+' · 第 '+card.round+' 题</span></div>'+
      '<div class="song-brief" aria-live="polite">'+brief()+'</div>'+task+now+text+controls+(data.preparing?recoveryButtons:'')+'</div>';
    root = control.firstElementChild;
    root.onclick = click;
    recovery();
    // A tap starts real playback first. Until the host acknowledges this card,
    // retry the same idempotent intent. Never confirm silent or failed playback.
    clearInterval(syncTimer);
    if (setup() && card.track) syncTimer=setInterval(syncReady,1100);
    else if (card.mode==='wait' && card.preparing) syncTimer=setInterval(()=>{
      if (card.preparing && !pending) send('waiting',{playing,paused:pausedByUser,seat:card.seat,ready:card.ready});
    },2200);
    renderChoices();
    if(card.options)window.scrollTo(0,0);
    bindSeek();
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('pagehide',pause);
    status();
    if (text) {
      resize ||= new ResizeObserver(progress);
      resize.observe(root);
    }
    if (continuing) tell();
    else if (auto && !document.hidden) play();
    else if (card.mode === 'wait' || card.position > 0) tell();
  }
  function rejoined() {
    // A clip can finish while the socket is down and lose the automatic skip.
    if (!scrubbing && (audio?.ended || position>=card.track.duration)) next();
    else syncReady();
  }
  return {update,leave,inLounge:()=>card?.mode==='wait'||!!(card && setup() && playing),rejoined};
})();
