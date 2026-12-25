const cakePhone = (() => {
  let ui,stick,thumb,round,held=null,timer,rotate=null,x=0,y=0,turn=0;
  function send() {
    if(round?.active) Party.send({token:round.token,x,y,turn});
  }
  function paint() {
    thumb.style.transform='translate('+x*105+'%,'+y*105+'%)';
    const fraction=Math.min(1,Math.hypot(x,y));
    ui.querySelector('output').textContent=Math.round(fraction*100/(round.n||1))+'%';
    ui.querySelector('.ckPower i').style.width=fraction*100+'%';
  }
  function apply() {
    if(!thumb) return;
    paint();
    clearInterval(timer);
    send();
    // Keep a held thumb alive without sending every noisy pointer event over the LAN.
    if(x||y||turn) timer=setInterval(send,82);
  }
  function stop() {
    const pressed=held!==null || rotate!==null;
    held=rotate=null;x=y=turn=0;
    clearInterval(timer);
    if(pressed) apply();
  }
  function leave() {
    stop();
    window.removeEventListener('blur',stop);
    document.removeEventListener('visibilitychange',stop);
    window.removeEventListener('pagehide',stop);
    ui=thumb=stick=round=null;
  }
  function move(e) {
    if(e.pointerId!==held) return;
    const r=stick.getBoundingClientRect();
    let dx=(e.clientX-r.left-r.width/2)/(.33*r.width);
    let dy=(e.clientY-r.top-r.height/2)/(.33*r.height);
    const d=Math.hypot(dx,dy);
    const scale=d<.09?0:Math.min(1,(d-.09)/.91)/d;
    x=Math.round(dx*scale*100)/100;
    y=Math.round(dy*scale*100)/100;
    paint();
  }
  function attach() {
    const root=document.querySelector('#control');
    root.innerHTML=`<section class="cakeRemote">
      <header><b></b><span></span></header>
      <h2></h2><p></p>
      <div class="ckPower"><span>我的出力 <output></output></span><div><i></i></div><span></span></div>
      <div data-cake-stick aria-label="任意方向摇杆"><i>▲</i><i>▲</i><i>▲</i><i>▲</i><div></div></div>
      <section class="ckSpin"><button data-cake-turn="-1">↶ 左转</button><button data-cake-turn="1">右转 ↷</button></section>
      <footer></footer>
    </section>`;
    ui=root.firstElementChild;
    stick=ui.querySelector('[data-cake-stick]');
    thumb=stick.querySelector('div');
    window.addEventListener('blur',stop);
    window.addEventListener('pagehide',stop);
    document.addEventListener('visibilitychange',stop);
    ui.addEventListener('contextmenu',e=>e.preventDefault());
    ui.addEventListener('pointerdown',e=>{
      if(!round?.active || !round.seat) return;
      const btn=e.target.closest('[data-cake-turn]');
      if(stick.contains(e.target) && held===null) {
        held=e.pointerId;
        stick.setPointerCapture(held);
        move(e);
      } else if (btn && rotate===null && round.n===1) {
        rotate=e.pointerId;
        btn.setPointerCapture(rotate);
        turn=Number(btn.dataset.cakeTurn);
      } else return;
      e.preventDefault();
      apply();
    });
    ui.addEventListener('pointermove',e=>{
      if(held!==e.pointerId) return;
      const idle=!x&&!y;
      move(e);
      // A high-refresh touchscreen can exhaust the room's packet budget with idle jitter.
      if(idle!==(!x&&!y)) apply();
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture']) ui.addEventListener(event,e=>{
      if(e.pointerId===held) {held=null;x=y=0;}
      else if(e.pointerId===rotate) {rotate=null;turn=0;}
      else return;
      apply();
    });
  }
  function update(data) {
    if(!data || !data.token) return;
    if(!ui?.isConnected) {leave();attach();}
    if(data.token!==round?.token || !data.active || data.seat!==round?.seat || data.n!==round?.n) stop();
    round=data;
    ui.style.setProperty('--ck',data.team?'#2353a3':'#d63b26');
    const {seat,n}=data;
    ui.querySelector('b').textContent=(data.team?'▲ 蓝队':'● 红队')+' · '+(seat?seat+' 号把手':'等候下一轮');
    ui.querySelector('header span').textContent=data.level;
    ui.querySelector('h2').textContent=data.hint;
    ui.classList.toggle('ckWaiting',!seat);
    if(!seat) return;
    const pos=data.position||({2:['左侧','右侧'],4:['左上','左下','右上','右下']})[n]?.[seat-1]||
      ['上侧','右上','右侧','右下','下侧','左下','左侧','左上'][Math.round((seat-1)*8/n)%8];
    ui.querySelector('p').textContent='起始在托盘'+pos+' · 看大屏找 '+seat+' 号';
    ui.querySelector('.ckPower span:last-child').textContent='上限 '+Math.round(100/n)+'%（1/'+n+'）';
    ui.querySelector('footer').innerHTML=n===1?'按大屏方向推，松手后会滑一小段。<br>用左转、右转按钮转动托盘。':
      '全队同向推满速，反向推会抵消。<br>转盘时，绕盘心一起顺时针或逆时针推。';
    ui.querySelector('.ckSpin').hidden=n!==1;
    thumb.textContent=seat;
    paint();
    ui.classList.toggle('ckIdle',!data.active);
  }
  return {update,leave};
})();
