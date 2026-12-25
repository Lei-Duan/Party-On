const convoyPhone=(()=>{
  let ui,stick,thumb,card,listeners,timer,held=null,x=0,y=0;
  const canDrive=c=>c?.active && c.phase==='running' && c.seat>0 && !c.finished;
  const send=()=>Party.send({token:card.token,x,y});
  const paint=()=>thumb.style.transform='translate('+x*100+'%,'+y*100+'%)';
  function stop() {
    if(held===null) return;
    held=null;
    clearInterval(timer);
    x=y=0;
    paint();
    send();
  }
  function move(e) {
    if(e.pointerId!==held) return;
    const r=stick.getBoundingClientRect();
    const dx=(e.clientX-r.left-r.width/2)/(.33*r.width);
    const dy=(e.clientY-r.top-r.height/2)/(.33*r.height);
    const d=Math.hypot(dx,dy);
    const scale=d<.09?0:Math.min(1,(d-.09)/.91)/d;
    const wasMoving=!!(x||y);
    // Truncate both components so even a full diagonal stays in the unit disk.
    x=Math.trunc(dx*scale*1000)/1000;
    y=Math.trunc(dy*scale*1000)/1000;
    paint();
    // Send starts and stops immediately, and sample continuous motion at 14 Hz.
    if(wasMoving!==!!(x||y)) {
      clearInterval(timer);
      send();
      if(x||y) timer=setInterval(send,70);
    }
  }
  function leave() {
    stop();
    listeners?.abort();
    ui=stick=thumb=card=listeners=null;
  }
  function attach() {
    const root=document.querySelector('#control');
    root.innerHTML=`<section id="cvPad">
      <header><b data-seat></b><span data-progress></span></header>
      <div class="cvLevel"></div>
      <h2 data-status aria-live="polite"></h2>
      <div data-convoy-stick aria-label="驾驶摇杆">
        <i></i><i></i><i></i><i></i><b></b>
      </div>
      <footer></footer>
    </section>`;
    ui=root.firstElementChild;
    stick=ui.querySelector('[data-convoy-stick]');
    thumb=stick.querySelector('b');
    listeners=new AbortController();
    const options={signal:listeners.signal};
    window.addEventListener('blur',stop,options);
    window.addEventListener('pagehide',stop,options);
    document.addEventListener('visibilitychange',stop,options);
    stick.addEventListener('contextmenu',e=>e.preventDefault(),options);
    stick.addEventListener('pointerdown',e=>{
      if(!canDrive(card) || held!==null) return;
      e.preventDefault();
      held=e.pointerId;
      stick.setPointerCapture(held);
      move(e);
    },options);
    stick.addEventListener('pointermove',move,options);
    for(const type of ['pointerup','pointercancel','lostpointercapture']) {
      stick.addEventListener(type,e=>{if(e.pointerId===held) stop()},options);
    }
  }
  function update(next) {
    if(!next?.token) {leave();return;}
    if(!ui?.isConnected) {leave();attach();}
    // A teammate crossing the finish or vacating a gate must not release our pointer.
    if(!canDrive(next) || next.token!==card?.token || next.team!==card?.team || next.seat!==card?.seat) stop();
    card=next;
    const {team,seat,done,n,level,waiting,finished,phase,hint}=card;
    const ended=phase==='summary'||phase==='final';
    const arriving=finished || (n>0 && done===n);
    const queued=waiting && canDrive(card);
    ui.style.setProperty('--cv-team',team?'#2353a3':'#c03924');
    ui.querySelector('[data-seat]').textContent=(team?'▲ 蓝队':'● 红队')+' · '+(seat?seat+' 号车':'观战');
    ui.querySelector('[data-progress]').textContent='已到达 '+done+'/'+n;
    ui.querySelector('.cvLevel').textContent=level;
    ui.querySelector('[data-status]').textContent=!seat?'观战中，请看大屏':
      n>0 && done===n?'全队到齐！':arriving?'你已到达终点！':
      phase==='paused'?'已暂停':queued?'请让行，等前车通过':hint||'准备出发';
    ui.classList.toggle('cvYield',!!queued);
    stick.hidden=!seat || arriving || ended;
    stick.setAttribute('aria-disabled',String(!canDrive(card)));
    thumb.textContent=seat||'';
    ui.querySelector('footer').textContent=!seat?'等下一轮加入车队':
      ended||done===n?'请看大屏查看成绩':arriving?'为队友加油！还差 '+(n-done)+' 辆车':
      queued?'松手停车，闸门一次只能过一辆车':
      '按大屏方向推，松手停车。全员到达才算完成。';
  }
  return {update,leave};
})();
