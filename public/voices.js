const voicesGame = (() => {
  // One deck for every party size. Repeated characters make seat attribution ambiguous.
  const idioms = [
    '画蛇添足','掩耳盗铃','守株待兔','亡羊补牢','刻舟求剑',
    '盲人摸象','画龙点睛','井底之蛙','杯弓蛇影','打草惊蛇',
    '鸡飞狗跳','手忙脚乱','眉飞色舞','目瞪口呆','捧腹大笑',
    '东张西望','左顾右盼','七嘴八舌','挤眉弄眼','手舞足蹈',
    '一箭双雕','一鸣惊人','一帆风顺','一石二鸟','一见钟情',
    '三心二意','四面八方','五花八门','六神无主','七上八下',
    '冰天雪地','春暖花开','鸟语花香','雨过天晴','万里无云',
    '雪中送炭','锦上添花','火上浇油','水落石出','水滴石穿',
    '虎头蛇尾','龙飞凤舞','马到成功','如鱼得水','走马观花',
    '半途而废','胸有成竹','心花怒放','笑逐颜开','守口如瓶'
  ];
  const names = ['红队','蓝队'];
  const shuffle = items => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; --i) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };
  let deck = [];
  let manualSize = false, trial = false, mounted = false;
  // The number of participants changes who speaks, never the length of the answer.
  const seats=()=>trial?2:Math.min(4,count);
  const seatNumber=i=>trial||count<=4?i+1:(history.length*4+i)%count+1;
  const seatList=()=>Array.from({length:seats()},(_,i)=>seatNumber(i)).join('、');
  const roomSize=()=>typeof Party==='undefined'?null:Party.headcount?.();
  const fixedSize=()=>roomSize()>=4&&roomSize()<=14;
  let rounds=3, count = 6, phase = 'ready', beat = 1, word = '', cards = [], muted = [], history = [];
  let clock = 0, end = 0, timer = 0;
  const root = () => document.getElementById('voices-stage');
  const canBank = () => !trial && typeof Party!=='undefined' && typeof Party.bankSet==='function';
  const button = (action, label, style = '', disabled = false) =>
    '<button type="button" data-voices="'+action+'" class="'+style+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
  const currentCaller = () => (beat + history.length) % 2;
  const scores = () => names.map((_, t) => history.reduce((sum,h)=>sum+((h.mask & (1 << t))?h.points:0),0));
  let judgingPoints=1;
  const quickBeat=()=>phase==='pick'&&beat>1?beat-1:phase==='write'&&performance.now()<end?3:0;
  const credit=h=>trial?(h.mask?'试测队 +'+h.points:'没猜中'):['都没猜中','红队 +'+h.points,'蓝队 +'+h.points,'两队各 +'+h.points][h.mask];
  function quickPanel(){
    const heard=quickBeat();
    if(!heard)return '';
    const bonus=5-heard;
    return '<div class="vc-fast"><b>GM 抢答判分　·　第 '+heard+' 拍</b>'+
      button('quick1',(trial?'试测队':'红队')+' +'+bonus,'vc-red')+
      (trial?'':button('quick2','蓝队 +'+bonus,'vc-blue')+button('quick3','两队各 +'+bonus))+'</div>';
  }
  function award(mask,points,resume=null){
    if(trial&&mask>1)return;
    stop();
    history.push({word,cards,mask,points,resume});
    phase=history.length===rounds?'done':'ready';beat=1;muted=[];judgingPoints=1;
  }
  const muteCount = () => seats()<4?1:2;
  const draw = () => {
    if (!deck.length) deck=shuffle(idioms);
    word=deck.pop();
    const letters = shuffle(word);
    if (letters.join('') === word) letters.push(letters.shift());
    // Deal 2+2, 2+1+1 or four singles, without dropping a character.
    cards=Array.from({length:seats()},(_,i)=>letters.splice(0,i<4-seats()?2:1).join(''));
    beat = 1;
    muted = [];
    phase = 'pick';
  };
  const waveform = () => '<svg viewBox="0 0 64 52" aria-hidden="true">'+
    [12,24,38,22,44,30,12].map((h,i)=>'<rect x="'+(4+i*8.4)+'" y="'+(26-h/2)+'" width="5.8" height="'+h+'" rx="2.9" fill="currentColor"/>').join('')+'</svg>';
  function cardRow() {
    const hidden = phase==='ready'||phase==='covered';
    const picking = phase==='pick'&&beat>1;
    return '<div class="vc-cards'+(seats()<4?' vc-pairs':' vc-four')+'" style="--vc-count:'+seats()+'">'+Array.from({length:seats()},(_, i) => {
      const off = muted.includes(i) && !hidden;
      let label = hidden ? '等待发字' : off ? '本拍静音' : phase==='shout' ? (trial?'喊这张':'一起喊') : '准备喊';
      let card = '<span>'+seatNumber(i)+' 号</span><strong>'+(hidden?waveform():cards[i])+'</strong><small>'+label+'</small>';
      let klass = 'vc-card'+(off?' vc-muted':'')+(hidden?' vc-hidden':'')+(phase==='shout'&&!off?' vc-live':'');
      return picking?'<button type="button" class="'+klass+'" data-voices="mute'+i+'" aria-pressed="'+off+'" '+(!off&&muted.length===muteCount()?'disabled':'')+'>'+card+'</button>':'<div class="'+klass+'">'+card+'</div>';
    }).join('')+'</div>';
  }
  function screen() {
    const raw=scores();
    const points=typeof Party==='undefined'?raw:Party.adjusted?.(raw)??raw;
    const done = phase==='done';
    const previous = history[history.length-1];
    const step = done?rounds+' 题结束':'第 '+(history.length+1)+' / '+rounds+' 题';
    let action = '', msg = '', cardsVisible = true, title = '', extra = '';
    switch (phase) {
      case 'ready':
      case 'covered':
        title = '请两位猜手背对屏幕';
        msg=(history.length?'两队各换一位猜手。':'红蓝两队各派一位猜手。')+
          (count>4?'其余人从左到右编号，本题由 '+seatList()+' 号喊。':'其余人从左到右认号，拿到两个字就连着喊。');
        if(trial){
          title='请猜手背对屏幕';
          msg='一人负责两张卡，另一人背屏猜四字成语。第一拍按编号连喊两张，后两拍各静音一张。';
        }
        action = button('show', phase==='covered'?'已背屏，继续第 '+beat+' 拍':'已背屏，发字卡','selected');
        break;
      case 'pick': {
        const team = currentCaller();
        title = beat===1?'认准自己的字，先别念':'请'+names[team]+'猜手点'+(muteCount()===1?'一人':'两人')+'静音';
        msg = beat===1?(seats()<4?'同时开口，拿到两个字的喊手从左到右连喊。':'看到「喊」时，每人喊自己的字，只喊一遍。'):'猜手报座位号，主持人点字卡。已选 '+muted.length+' / '+muteCount()+' 席，再点一次可取消。';
        if(trial){
          title=beat===1?'先认两张卡，暂时别喊':'请猜手指定一张卡静音';
          msg=beat===1?'看到「喊」后，从左到右连喊四个字。':'猜手报卡号，点选要静音的卡。只喊另一张上的两个字。';
        }
        action = button('count','开始第 '+beat+' 拍 · 倒数 3 秒','selected',beat>1&&muted.length!==muteCount());
        break;
      }
      case 'count':
      case 'shout':
        title = phase==='count' ? '<span data-vc-clock>'+clock+'</span>' : '喊！';
        msg = trial?(beat===1?'看到「喊」后，先喊 1 号再喊 2 号。':'看到「喊」后，只喊未静音的一张。'):phase==='count'?'主持人跟读倒数，看到「喊」再出声。':'只喊一次。';
        break;
      case 'write':
      case 'locked':
        cardsVisible = false;
        title = phase==='write' ? '写下答案　<span data-vc-clock>'+clock+'</span> 秒' : '停笔，两队同时亮纸条';
        msg = phase==='write'?'主持人口头提醒开始。背对屏幕，各自写出四字成语。':'亮出后再揭晓，四字顺序正确得 1 分，同音算对。';
        if(trial){
          if(phase==='locked')title='停笔，亮出纸条';
          msg=phase==='write'?'猜手背屏写答案，倒计时内仍可口头抢答。':'亮出后再揭晓，顺序正确得 1 分，同音算对。';
        }
        if(phase==='locked')action=button('reveal','纸条已亮，揭晓答案','selected');
        break;
      case 'judge':
        cardsVisible = false;
        title = word;
        msg = '按四字顺序核对，同音算对。答对得 '+judgingPoints+' 分。';
        action = trial?button('verdict1','试测队 +'+judgingPoints,'vc-red')+button('verdict0','没猜中'):button('verdict1','仅红队 +'+judgingPoints,'vc-red') + button('verdict2','仅蓝队 +'+judgingPoints,'vc-blue') + button('verdict3','两队都对　各 +'+judgingPoints,'selected') + button('verdict0','都没猜中');
        extra = '<div class="vc-answer">'+[...word].map((letter,i)=>'<span>'+letter+'<small>'+seatNumber(cards.findIndex(card=>card.includes(letter)))+' 号</small></span>').join('')+'</div>';
        break;
      case 'done':
        cardsVisible = false;
        title = points[0]===points[1]?'两队平局': names[Number(points[0]<points[1])]+'胜出';
        msg = '点右上角「结算」，按本场累计比分分配 10 分。';
        if(trial){title='试测得分　'+points[0]+' 分';msg='三题完成，本次试测不计入总榜。'}
        action = button('again',(canBank()?'结算并':'')+'再来 '+rounds+' 题','selected');
        break;
    }
    const progress = ['write','locked','judge','done'].includes(phase)? (done?'本项结算':phase==='judge'?'核对答案':trial?'背屏作答':'同时作答'):'第 '+beat+' / 3 拍';
    const roles=(count+2)+' 人 · 2 人猜 · '+seats()+' 人喊 · 四字成语'+(count>4?' · '+(count-4)+' 人轮休':'');
    const setup = !trial&&!fixedSize()&&phase==='ready'&&!history.length?'<div class="vc-controls vc-setup"><b>参与人数</b>'+[2,3,4,5,6,7,8,9,10,11,12].map(n=>button('size'+n,(n+2)+' 人',count===n?'selected':'')).join('')+'<span>'+roles+'</span></div>':'';
    // Undoing an accidental buzz must not give away the answer. Verification
    // intentionally opens the sealed result and can only lead back to judging.
    const undo = previous && (done||phase==='ready') ? '<div class="vc-undo"><span>上一题　'+
      (previous.resume?'第 '+(5-previous.points)+' 拍抢答':previous.word)+'　·　'+credit(previous)+'</span>'+
      (previous.resume?button('verify','核对上题答案'):'')+button('undo','撤销上一判')+'</div>':'';
    const board=trial?'<div class="vc-score vc-trial"><b class="vc-red">试测队　'+points[0]+' 分</b></div>':
      '<div class="vc-score"><b class="vc-red">●　红队　'+points[0]+' 分</b><b class="vc-blue">▲　蓝队　'+points[1]+' 分</b></div>';
    return setup+board+
      '<div class="broadcast"><div class="linehead"><b>'+step+'　·　'+progress+'</b><span>'+(trial?'1 人喊 · 1 人猜':setup?'四字成语':roles)+'</span></div>'+
      '<div class="vc-stage vc-'+phase+'"><h2 aria-live="polite">'+title+'</h2><p>'+msg+'</p>'+(cardsVisible?cardRow():extra)+
      '<div class="vc-controls">'+action+'</div>'+quickPanel()+'</div></div>'+undo;
  }
  const paint = () => {
    const panel = root();
    if(panel)panel.querySelector('.vc-play').innerHTML = screen();
  };
  const stop = () => {clearTimeout(timer);timer=0};
  function startClock(next, ms) {
    stop();
    phase=next;
    end=performance.now()+ms;
    clock=Math.ceil(ms/1000);
    paint();
    const tick=()=>{
      if(!root()) {leave();return}
      const left=end-performance.now();
      if(left<=0){
        if(phase==='count') startClock('shout',1300);
        else if(phase==='shout') finishBeat();
        else if(phase==='write'){phase='locked';paint()}
        return;
      }
      const digits=Math.ceil(left/1000);
      if(digits!==clock){
        clock=digits;
        const out=root().querySelector('[data-vc-clock]');
        if(out)out.textContent=clock;
      }
      timer=setTimeout(tick,Math.min(60,left));
    };
    timer=setTimeout(tick,60);
  }
  function finishBeat(){
    muted=[];
    if(beat===3){startClock('write',8000);return}
    ++beat;phase='pick';paint();
  }
  function leave() {
    stop();
    if(phase==='shout'){
      muted=[];
      if (beat===3)phase='locked';
      else{++beat;phase='covered'}
    }else if(phase==='write')phase='locked';
    else if(phase==='count'||phase==='pick')phase='covered';
  }
  function act(action) {
    if(!trial&&!fixedSize()&&/^size(?:[2-9]|1[0-2])$/.test(action)&&phase==='ready'&&!history.length){manualSize=true;count=Number(action.slice(4));rounds=count>8?Math.ceil((count+2)/2):3}
    else if(action==='show'&&phase==='ready')draw();
    else if(action==='show'&&phase==='covered')phase='pick';
    else if(/^mute[0-7]$/.test(action)&&phase==='pick'&&beat>1){
      const i=Number(action.slice(-1));
      if(i>=seats())return;
      if(muted.includes(i))muted=muted.filter(x=>x!==i);
      else if(muted.length<muteCount())muted.push(i);
    }
    else if(action==='count'&&phase==='pick'&&(beat===1||muted.length===muteCount())){startClock('count',3000);return}
    else if(/^quick[1-3]$/.test(action)&&quickBeat()){
      award(Number(action.slice(-1)),5-quickBeat(),{beat,phase,muted:muted.slice(),remaining:Math.max(1,end-performance.now())});
    }else if(action==='reveal'&&phase==='locked'){phase='judge';judgingPoints=1}
    else if(/^verdict[0-3]$/.test(action)&&phase==='judge'){
      award(Number(action.slice(-1)),judgingPoints);
    }else if((action==='undo'||action==='verify')&&history.length&&(phase==='ready'||phase==='done')){
      const prior=history.pop();word=prior.word;cards=prior.cards;
      if(prior.resume&&action==='undo'){
        const state=prior.resume;beat=state.beat;muted=state.muted;
        if(state.phase==='write'){startClock('write',state.remaining);return}
        phase=state.phase;
      }else{phase='judge';judgingPoints=prior.points}
    }else if(action==='again'&&phase==='done'){
      if(canBank()&&Party.bankSet()===false)return;
      history=[];beat=1;phase='ready';word='';cards=[];muted=[];
    }else return;
    paint();
  }
  document.addEventListener('click', e=>{
    const el=e.target.closest('#voices-stage [data-voices]');
    if(el&&!el.disabled)act(el.dataset.voices);
  });
  document.addEventListener('visibilitychange',()=>{
    // A backgrounded projector must neither skip a beat nor unlock the answer timer.
    if(document.hidden&&root()&&['pick','count','shout'].includes(phase)){
      stop();phase='covered';paint();
    }
  });
  function roster(){
    if(trial||manualSize||phase!=='ready'||history.length)return;
    const total=fixedSize()?roomSize():typeof Party==='undefined'?0:Party.players().filter(p=>p.online).length;
    const callers=total>=4&&total<=14?total-2:6;
    const next=fixedSize()||total>10?Math.max(3,Math.ceil(total/2)):3;
    if(count!==callers||rounds!==next){count=callers;rounds=next;paint()}
  }
  function html(){
    mounted=true;
    trial=typeof Party!=='undefined'&&!!Party.trial?.();
    rounds=!trial&&fixedSize()?Math.max(3,Math.ceil(roomSize()/2)):3;
    if(trial)return '<section id="voices-stage">'+lead('全员异口不同声','双人试测 · 一人喊两张卡，一人背屏猜四字成语。每拍听完可抢答，依次得 4、3、2 分，最后写答得 1 分。')+
      '<div class="vc-play">'+screen()+'</div>'+
      context('怎么喊','第一拍依次喊出两张卡。第二、三拍由猜手各指定一张卡静音，只喊剩下的那一张。')+
      list([['抢答与改判','答对时点试测队加分。误点可撤销，核对答案后仍可改判。'],['八秒写答','第三拍结束后，猜手有八秒背屏写下答案，口头抢答仍有效。'],['交换角色','每题结束可交换角色，共玩三题，成绩不计入总榜。']])+'</section>';
    roster();
    return '<section id="voices-stage">'+lead('全员异口不同声','每题猜一个四字成语。两队各派一位猜手，最多 4 人齐喊。听完就能抢答，前三拍分别得 4、3、2 分，最后写答得 1 分。')+
      '<div class="vc-play">'+screen()+'</div>'+
      context('怎么喊','看卡号一起喊，双字卡连着喊。超过 4 名喊手就按题轮换。后两拍轮流指定静音，2–3 人喊时静音 1 人，4 人喊时静音 2 人。')+
      list([['随时抢答','每拍喊完，猜手可直接报答案。GM 点答对的队伍，本题立即结束。可撤销误判，或点「核对上题答案」亮题后重新判分。'],['八秒写答案','第三拍后 8 秒内仍可口答得 2 分。没有抢答时同时写、同时亮，写对得 1 分。'],['轮换猜手','每题换人，共玩 '+rounds+' 题。点右上角「结算」，两队按本场累计比分分配 10 分。']])+'</section>';
  }
  return {html,roster,refreshScore:paint,leave(){leave();mounted=false;trial=false;judgingPoints=1;manualSize=false;history=[];beat=1;phase='ready';word='';cards=[];muted=[]},
    standing:()=>!mounted||trial?null:{rounds:history.length,raw:scores()},
    result:()=>!trial&&phase==='done'?scores():null};
})();
