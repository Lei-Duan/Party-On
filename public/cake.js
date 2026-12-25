// Host simulation uses tile units, radians and seconds. Contacts are resolved in small fixed steps.
const cakeGame = (() => {
  const chapters=[
    {start:0,name:'入门',score:3},
    {start:8,name:'进阶',score:6},
    {start:16,name:'高手',score:10},
    {start:24,name:'高手加练',score:10},
    {start:36,name:'专家',score:10},
    {start:48,name:'大师',score:10}
  ];
  const chapter=i=>chapters.findLast(group=>i>=group.start);
  const points=i=>chapter(i).score;
  const locks='abcde';
  const gateCycle=4.6,firstGreen=2.8;
  // Both trays advance on the same simulation clock. Never use paint order to break a tie.
  function racePoints(lanes,team) {
    const tray=lanes[team],other=lanes[1-team];
    if(tray.status==='timeout') return tray.done>0?1:0;
    if(tray.status!=='won') return 0;
    return other?.status==='won' && other.elapsed<tray.elapsed-1e-7?2:3;
  }
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  const zero = {x:0,y:0,turn:0};
  const colors = ['#d63b26','#2353a3'];
  const teams = ['●　红队','▲　蓝队'];
  const arrows = {'>':[1,0],'<':[-1,0],'^':[0,-1],'v':[0,1]};
  const live = (hand,now) => hand && now-hand.at<380 ? hand : zero;
  function controls(data,token) {
    if (!data || data.token!==token || ![data.x,data.y,data.turn].every(Number.isFinite)) return null;
    const k=Math.max(1,Math.hypot(data.x,data.y));
    return {x:data.x/k,y:data.y/k,turn:clamp(data.turn,-1,1)};
  }
  function handles(n) {
    if (n===1) return [[0,-.54]];
    if (n===2) return [[-.76,0],[.76,0]];
    if (n===4) return [[-.72,-.42],[-.72,.42],[.72,-.42],[.72,.42]];
    return Array.from({length:n},(_,i)=>[.82*Math.sin(i*2*Math.PI/n),-.53*Math.cos(i*2*Math.PI/n)]);
  }
  function positionAt([dx,dy],angle,n) {
    // Label odd seats by their clock position on the ellipse, including the two upper corners of a five-seat tray.
    const a=angle+(n===3||n===5?Math.atan2(dy/.53,dx/.82):Math.atan2(dy,dx));
    const sector=(a*2/Math.PI%4+4)%4;
    const index=n===5 && Math.abs(sector-Math.round(sector))>=1/6?Math.floor(sector)*2+1:Math.round(sector*2);
    return ['右侧','右下','下侧','左下','左侧','左上','上侧','右上'][index%8];
  }
  function force(hands,angle) {
    if (!hands.length) return zero;
    let x=0,y=0,turn=0;
    for(const h of hands) { x+=h.x; y+=h.y; }
    x/=hands.length; y/=hands.length;
    const c=Math.cos(angle),s=Math.sin(angle);
    // Each occupied seat counts, even at rest. Common translation must never induce a spin.
    handles(hands.length).forEach(([dx,dy],i)=>{
      const h=hands[i];
      turn+=(dx*c-dy*s)*(h.y-y)-(dy*c+dx*s)*(h.x-x)+h.turn;
    });
    return {x,y,turn:clamp(turn/hands.length,-1,1)};
  }
  const cell = (level,x,y) => level.rows[Math.floor(y)]?.[Math.floor(x)] || '#';
  function locate(level,char) {
    const y=level.rows.findIndex(r=>r.includes(char));
    if(y>=0) return {x:level.rows[y].indexOf(char)+.5,y:y+.5};
  }
  class Track {
    constructor(level) {
      this.level=level;
      this.dogBase=locate(level,'D');
      this.saved=locate(level,'S');
      this.elapsed=this.done=this.wait=this.flash=0;
      this.status='running';
      this.note='';
      this.reset();
    }
    reset(note='') {
      Object.assign(this,this.saved);
      this.angle=this.vx=this.vy=this.spin=this.shiftX=this.shiftY=this.wait=0;
      this.flash=note?1.2:0;
      this.note=note;
    }
    get left() { return Math.max(0,this.level.secs-this.elapsed); }
    get goal() { return this.done===this.level.tasks.length; }
    get gate() { return this.elapsed%gateCycle < firstGreen; }
    get signalLeft() {
      const phase=this.elapsed%gateCycle;
      return this.gate?1-phase/firstGreen:(gateCycle-phase)/(gateCycle-firstGreen);
    }
    get dog() {
      if (!this.dogBase) return;
      const t=this.elapsed*1.65;
      return {x:this.dogBase.x+.96*Math.sin(t),y:this.dogBase.y+.26*Math.sin(t*2)};
    }
    obstacle(k) {
      if(k==='#') return 'wall';
      if(k==='H' && Math.abs(Math.sin(this.angle))>.47) return '把托盘转横 ↔';
      if(k==='V' && Math.abs(Math.cos(this.angle))>.47) return '把托盘转竖 ↕';
      if((k==='T' && !this.gate)||(k==='U' && this.gate)) return '等绿灯开闸';
      if(locks.includes(k) && this.done<= locks.indexOf(k)) return '先完成 '+(locks.indexOf(k)+1)+' 号任务';
    }
    move(axis,dt) {
      const velocity='v'+axis;
      const amount=this[velocity]*dt;
      if(!amount) return;
      const x=this.x+(axis==='x'?amount:0),y=this.y+(axis==='y'?amount:0);
      const radius=.36;
      for(let i=Math.floor(x-radius);i<=x+radius;i++) {
        for(let j=Math.floor(y-radius);j<=y+radius;j++) {
          const tile=cell(this.level,i,j);
          const blocked=this.obstacle(tile);
          if (!blocked) continue;
          const dist=(a,b)=>Math.hypot(a-clamp(a,i,i+1),b-clamp(b,j,j+1));
          const d=dist(x,y);
          if(d>=radius) continue;
          // A timed barrier may close while occupied. Let a tray already inside finish its crossing.
          if(tile!=='#' && dist(this.x,this.y)<radius-.00001) continue;
          if(blocked!=='wall') {this.note=blocked;this.flash=.7;}
          this[velocity]=0;
          return;
        }
      }
      this[axis]+=amount;
    }
    step(dt,hands=[],keys=zero) {
      if(this.status!=='running') return;
      this.elapsed+=dt;
      if(this.left<1e-8) {this.status='timeout';return;}
      this.flash=Math.max(0,this.flash-dt);
      const tile=cell(this.level,this.x,this.y), ice=tile==='I';
      const f=hands.length?force(hands,this.angle):keys;
      const belt=arrows[tile] || [0,0];
      const {x,y}=f;
      const speed=(tile==='M'?1.15:2.2)/Math.max(1,Math.hypot(x,y));
      const friction=1-Math.exp(-dt*(ice?1.45:8.2));
      const oldVX=this.vx,oldVY=this.vy;
      this.vx+=(x*speed+belt[0]*.87-this.vx)*friction;
      this.vy+=(y*speed+belt[1]*.87-this.vy)*friction;
      this.spin+=(clamp(f.turn,-1,1)*2.68-this.spin)*(1-Math.exp(-dt*10));
      this.angle=(this.angle+dt*this.spin)%(Math.PI*2);
      // Nudge near-cardinal pushes into narrow lanes; a deliberate diagonal still steers freely.
      if (!ice) {
        for(const [axis,other,major,minor] of [['x','y',x,y],['y','x',y,x]]) {
          if(Math.abs(major)<.25 || Math.abs(minor)>.18*Math.abs(major)) continue;
          const ahead=this[axis]+Math.sign(major)*.72;
          const offset=Math.floor(this[other])+.5-this[other];
          const near=side=>axis==='x'?cell(this.level,ahead,this.y+side):cell(this.level,this.x+side,ahead);
          if(Math.abs(offset)<.41 && near(0)!=='#' && (near(-1)==='#'||near(1)==='#')) {
            this['v'+other]+=offset*5*friction;
          }
        }
      }
      this.move('x',dt);
      this.move('y',dt);
      this.shiftX=this.shiftX*Math.exp(-dt*3.6)+(oldVX-this.vx)*.135;
      this.shiftY=this.shiftY*Math.exp(-dt*3.6)+(oldVY-this.vy)*.135;
      if(Math.hypot(this.shiftX,this.shiftY)>.51) {this.reset('蛋糕滑落！回到上一站');return;}
      const dog=this.dog;
      if(dog && Math.hypot(dog.x-this.x,dog.y-this.y)<.66) {this.reset('被柯基撞到！回到上一站');return;}
      const here=cell(this.level,this.x,this.y);
      const target=here===(this.goal?'G':String(this.done+1));
      const stopped=Math.hypot(this.vx,this.vy)<.52 && Math.abs(this.spin)<.5
        && hands.every(h=>Math.hypot(h.x,h.y,h.turn)<.1) && !keys.x && !keys.y && !keys.turn;
      this.wait=target && stopped ? this.wait+dt : 0;
      if(target && !stopped) {this.note='一起松手，稳住托盘';this.flash=.35;}
      if(here==='G' && !this.goal) {this.note='还差 '+(this.level.tasks.length-this.done)+' 个任务';this.flash=.4;}
      if(this.wait+1e-8 >= (this.goal?1:.3)) {
        if(this.goal) this.status='won';
        else {
          this.saved=locate(this.level,here);
          this.note='已完成 · '+this.level.tasks[this.done++];
          this.flash=.75;
          this.wait=0;
        }
      }
    }
  }
  const tag=(x,y,s,size=25,fill=ink)=>`<text x="${x}" y="${y}" fill="${fill}" text-anchor="middle" font-size="${size}" font-weight="850">${s}</text>`;
  const area=(x,y,inside,angle=0)=>gr((x+.5)*64,(y+.5)*64,1,inside,angle);
  function tileArt(t,k,x,y) {
    if(k==='#') {
      const parcel=(x*3+y*7)%5===0;
      if(parcel) return rr(-31,-31,62,62,'#dbb568',9,ink,2.6)+rr(-29,-28,58,5,'#f8d689',2)+present(0,1,.72,x%2?redC:blueC,white,x%2?-9:9);
      return rr(-31,-31,62,62,'#967153',6,ink,2.6)+rr(-29,-29,58,52,'#bea084',4)+rr(-29,-28,58,5,'#d9bfa0',2)+path('M-28-6H28M-28 13H28','none','#9a7355',3)+circ(-21,-15,2.6,ink)+circ(21,5,2.6,ink);
    }
    if(k==='S') return circ(0,0,26,'none','#c9bea9',2)+tag(0,8,'起',22,'#a69c88');
    if(k==='G') return rr(-31,-31,62,62,'#c0dcb8',10,'#346548',3)+path('M-11 18V-17L14-10L-11 0','white','#345839',3.5)+path('M-19 19H-3','none','#345839',3);
    if(k==='I') return rr(-32,-32,64,64,'#c9e8ee',3,'#94c3d6',1)+path('M-23 9L8-22M-6 12L15-9M6 20L23 3','none',white,5)+st(-17,-15,8,'#72aac2');
    if(k==='M') return rr(-31,-31,62,62,'#ffdc99',9,'#b87527',2)+
      path('M-26 -11Q-19 -23 -8 -18T17 -19Q27 -16 25 2T12 23Q-12 30 -21 13Z','#e99b3f')+
      path('M-18 -9Q-11 -15 -2 -11M15 15L19 11','none','#fff0c2',4)+tag(0,8,'慢',23,'#663511');
    if(k in arrows) return gr(0,0,1,rr(-32,-28,64,56,'#a59881',3,ink,2)+rr(-32,-21,64,42,'#504e48')+path('M-17 -12L-5 0L-17 12M5 -12L17 0L5 12','none',gold,6),{'>':0,'<':180,'^':-90,v:90}[k]);
    if(k==='H'||k==='V') return gr(0,0,1,rr(-32,-31,64,62,'#f8e3a3')+rr(-31,-31,62,10,gold,3,ink,2.6)+rr(-31,21,62,10,gold,3,ink,2.6)+path('M-23 0H23M-11-11L-23 0L-11 11M11-11L23 0L11 11','none',ink,4.5),k==='H'?0:90);
    if(k==='T'||k==='U') {
      // The inverse gate uses the same stage clock and the opposite signal.
      const inverse=k==='U';
      const stop=rr(-30,-30,60,60,'#f5d6bc',6,redC,2)+rr(-29,-8,58,16,redC,3,ink,2)+path('M-21 5L-14-5M-4 5L3-5M13 5L20-5','none',white,6)+circ(0,-19,6,redC,ink,2);
      const go=rr(-29,-30,58,60,'#d2dfbf',6,'#44704e',2)+circ(0,-19,6,'#559758',ink,2)+tag(0,14,'通',23,'#356449');
      return '<g class="ckShut">'+(inverse?go:stop)+'</g><g class="ckOpen">'+(inverse?stop:go)+'</g>'+
        rr(-22,20,44,5,'#fffc',2)+'<path class="ckSignal" d="M-22 22.5H22" stroke="'+ink+'" stroke-width="5"/>';
    }
    if(locks.includes(k)) {
      const number=locks.indexOf(k)+1;
      if(number<=t.done) return tag(0,8,'✓',25,'#487355');
      return rr(-29,-30,58,60,'#d2cec5',8,ink,2)+path('M-12-5V-10A12 12 0 0 1 12-10V-5','none',ink,5)+rr(-19,-8,38,32,ink,6)+tag(0,17,number,24,white);
    }
    if('123456'.includes(k)) {
      if(Number(k)<=t.done) return circ(0,0,21,'#d3e0ba','#386748',2)+tag(0,9,'✓',24,'#386748');
      const next=Number(k)===t.done+1;
      return circ(0,2,26,next?gold:'#f4dca2',ink,2.6)+circ(0,0,22,next?gold:'#f4dca2',white,2)+tag(0,10,k,30);
    }
    if(k==='D') return '<path d="M-62 0H62" fill="none" stroke="#bb8062" stroke-width="4" stroke-dasharray="6 7" stroke-linecap="round"/>';
    return '';
  }
  function floor(t) {
    const target=locate(t.level,t.goal?'G':String(t.done+1));
    return rr(0,0,832,448,'#f2eddf')+
      loops(26,i=>path('M'+i*32+' 0V448M0 '+i*32+'H832','none','#ddd6c9',1))+
      loops(7,y=>loops(13,x=>{const shape=tileArt(t,t.level.rows[y][x],x,y);return shape?area(x,y,shape):'';}))+
      (t.level===cakeLevels[0]?'<path d="M148 224H668" stroke="#799c72" stroke-width="5" stroke-dasharray="5 15" stroke-linecap="round"/>':'')+
      `<circle class="ckTarget" cx="${target.x*64}" cy="${target.y*64}" r="35" stroke="${t.goal?'#3c734b':'#cf8416'}" fill="none" stroke-width="4" stroke-dasharray="8 6"/>`;
  }
  function tray(team,n) {
    const c=colors[team];
    const cake=circ(0,3,23,'#a85934',ink,2)+circ(0,0,23,white,ink,2)+circ(0,0,19,'#f3c198')+loops(8,j=>gr(0,0,1,circ(0,-15,5.4,white)+circ(0,-15,3.6,redC),j*45))+st(0,0,10,gold);
    return rr(-53,-21,106,46,'#362919',10)+rr(-53,-23,106,46,c,10,ink,2.5)+rr(-47,-18,94,36,'#fffae5',7,ink,2)+
      '<g class="ckDish">'+cake+'</g>'+
      handles(n).map(([x,y],i)=>gr(x*64,y*64,1,'<g class="ckHandle"><path class="ckPush" d="M0 0H25M17-7L25 0L17 7" stroke="'+ink+'" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="5"/>'+circ(0,0,13,c,ink,2)+tag(0,6,i+1,17,white)+'</g>')).join('')+
      '<circle class="ckHold" cx="0" cy="0" r="29" stroke="#427748" fill="none" stroke-width="6" transform="rotate(-90)"/>';
  }
  function board(t,team,n) {
    const dog=path('M-23-3L-24-26L-6-17Q0-19 6-17L24-26L23-3Q28 20 0 22Q-28 20-23-3Z','#d88a42',ink,2.8)+path('M-7-17L-3-3Q-26 6-17 15Q0 25 17 15Q26 6 3-3L7-17Z',white)+circ(-12,-5,3.4,ink)+circ(12,-5,3.4,ink)+rr(-5,2,10,7,ink,4)+path('M-5 12L0 9L5 12','none',ink,2.6);
    // The cake centre can reach an edge tile. Reserve room outside the
    // collision grid for the rotating handles and their push arrows.
    const rim=rr(-56,-56,944,560,'#d8c8aa')+rr(-10,-10,852,468,'#a78a68',8)+
      rr(-6,-6,844,460,'#fffcf1',6,ink,2)+
      [0,1,2,3].map(i=>st(i%2?861:-29,i<2?-29:477,12,'#b19066')).join('');
    return svg(944,560,gr(56,56,1,rim+'<g class="ckFloor">'+floor(t)+'</g>'+(t.dogBase?'<g class="ckDog">'+dog+'</g>':'')+
      '<g class="ckTray">'+tray(team,n)+'</g>'));
  }
  let root,phase,selection,tracks,solo,trial,history,tokens,raf,last,previous;
  let members=[[],[]],views=[];
  let epoch=0;
  const pad=n=>String(n).padStart(2,'0');
  const inputMap=new Map(),pressed=new Set();
  const side=(team)=>members[team];
  const hands=team=>solo?[]:side(team);
  const count=team=>Math.max(1,hands(team).length);
  function total(team) {
    const raw=[baseTotal(0),baseTotal(1)];
    return typeof Party==='undefined'?raw[team]:(Party.adjusted?.(raw)??raw)[team];
  }
  const baseTotal=team=>history.reduce((sum,row)=>sum+(row[team]??0),0);
  const keymap=[['KeyD','KeyA','KeyS','KeyW','KeyE','KeyQ'],['ArrowRight','ArrowLeft','ArrowDown','ArrowUp','Period','Comma']];
  function keyVector(team) {
    const [r,l,d,u,cw,ccw]=keymap[team].map(k=>Number(pressed.has(k)));
    return {x:r-l,y:d-u,turn:cw-ccw};
  }
  function keyboard(e) {
    const team=keymap.findIndex(a=>a.includes(e.code));
    if (phase!=='running'||team<0||hands(team).length) return;
    if (e.type==='keyup') pressed.delete(e.code);
    else if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat&&!document.querySelector('dialog[open]')) pressed.add(e.code);
    e.preventDefault();
  }
  function clear() {pressed.clear();inputMap.clear();}
  const objective=t=>t.goal?'进绿旗区，松手停稳 1 秒':(t.done+1)+' · '+t.level.tasks[t.done]+'　松手停 0.3 秒';
  const roundPoints=team=>trial?(tracks[team].status==='won'?points(selection[team]):0):racePoints(tracks,team);
  function outcome(team){
    const t=tracks[team],pts=roundPoints(team);
    if(solo)return t.status==='won'?'已送达':'时间到';
    const tied=!trial && pts===3 && tracks[1-team].status==='won' && roundPoints(1-team)===3;
    const desc=t.status==='won'?(trial?'已送达':tied?'同时送达':pts===3?'率先送达':'随后送达')
      :pts===1?'超时 · 完成部分任务':'超时';
    return desc+'　+'+pts+' 分';
  }
  function notify() {
    for (const team of [0,1]) {
      // Solo practice still notifies both teams to release their controls.
      // A phone trial has a single red tray but still accepts real joystick input.
      if(trial&&team===1)continue;
      const t=tracks[solo?0:team];
      const active=!solo && phase==='running' && t.status==='running';
      const hint=solo?'大屏正在练习':phase==='setup'?'等待大屏出发':phase==='paused'?'本轮暂停':phase==='final'?'三轮结束':
        t.status!=='running'?outcome(team):objective(t);
      const row=side(team),n=row.length,offsets=handles(n);
      const card={token:tokens[team],team,n,active,hint,level:t.level.name};
      row.forEach(({id,online},index)=>{
        if(online) Party.send(id,{...card,seat:index+1,position:positionAt(offsets[index],0,n)});
      });
      for(const p of Party.players()){
        if(p.team===team && p.online && !row.some(member=>member.id===p.id))
          Party.send(p.id,{...card,seat:0,active:false,position:'',hint:'下一轮加入'});
      }
    }
  }
  function lineup() {
    const players=Party.players().filter(p=>p.online&&(!trial||p.team===0));
    return [0,1].map(team=>players.filter(p=>p.team===team).map(p=>({...p})));
  }
  const disconnected=team=>hands(team).length>0 && hands(team).every(p=>!p.online) && tracks[team].status==='running';
  const waitingForTeam=()=>tracks.some((_,i)=>disconnected(i));
  function roster() {
    if(!root) return;
    const racing=(phase==='running'||phase==='paused')&&!solo;
    const players=Party.players();
    // Lock seat order and the speed denominator during a race. Only explicit removal releases a seat.
    const next=racing?members.map((row,team)=>row.map(seat=>players.find(p=>p.id===seat.id&&p.team===team))
      .filter(Boolean).map(p=>({...p}))):lineup();
    let changed=false,lostTeam=false;
    for(const [i,row] of next.entries()) {
      const old=side(i);
      if(row.length!==old.length || row.some((p,n)=>p.id!==old[n].id)){
        if(racing && old.length && !row.length && tracks[i].status==='running') lostTeam=true;
        old.forEach(p=>inputMap.delete(p.id));
        tokens[i]=String(++epoch);
        changed=true;
      } else if(row.some((p,n)=>p.online!==old[n].online || p.name!==old[n].name)){
        row.filter(p=>!p.online).forEach(p=>inputMap.delete(p.id));
        changed=true;
      }
    }
    members=next;
    if(phase==='running' && (lostTeam||waitingForTeam())) {
      transition('paused');
      return;
    }
    if(changed) render();
    notify();
  }
  function input(id,data) {
    if(phase!=='running' || solo) return;
    const team=members.findIndex(row=>row.some(p=>p.id===id&&p.online));
    if(team<0 || tracks[team].status!=='running') return;
    const hand=controls(data,tokens[team]);
    if(!hand) return;
    if(count(team)>1) hand.turn=0;
    inputMap.set(id,{...hand,at:performance.now()});
  }
  const act=(key,text,main=false)=>`<button type="button" class="${main?'selected':''}" data-cake="${key}">${text}</button>`;
  function selector(team) {
    const current=chapter(selection[team]);
    const shortcuts=chapters.map(({start,name})=>
      '<button type="button" data-cake="chapter" data-start="'+start+'" data-ck-side="'+team+'" aria-pressed="'+(start===current.start)+'">'+
        '<small>'+pad(start+1)+'</small>'+name+'</button>').join('');
    const groups=chapters.map(({start,name,score},j)=>{
      const end=chapters[j+1]?.start??cakeLevels.length;
      return '<optgroup label="'+name+' · '+pad(start+1)+'–'+pad(end)+(trial?' · '+score+' 分':'')+'">'+
        cakeLevels.slice(start,end).map((level,k)=>{
          const i=start+k;
          return '<option value="'+i+'" '+(i===selection[team]?'selected':'')+'>'+pad(i+1)+'　'+level.name+
            (level.tasks.length?'　·　'+level.tasks.length+' 站':'')+(trial?'　·　'+score+' 分':'')+'</option>';
        }).join('')+'</optgroup>';
    }).join('');
    return '<div class="ckChapters" role="group" aria-label="'+(team?'蓝':'红')+'队难度">'+shortcuts+'</div>'+
      '<div class="ckPicker"><select data-cake-level="'+team+'" aria-label="'+(team?'蓝':'红')+'队选关">'+groups+
      '</select><button type="button" aria-label="上一关" data-cake="prev" data-ck-side="'+team+'">‹</button><button type="button" aria-label="下一关" data-cake="more" data-ck-side="'+team+'">›</button></div>';
  }
  function seats(team) {
    const row=hands(team);
    const capacity=trial?2:Math.floor((((typeof Party!=='undefined'&&Party.headcount?.())||8)+1-team)/2);
    return row.length ? row.map(({name,online},i)=>'<span class="ckSeat'+(online?'':' ckOffline')+'"><b>'+(i+1)+'</b><span>'+Party.esc(name)+'</span>'+
      '<small class="ckSeatPosition"></small><strong class="ckSeatPush">停</strong></span>').join('')+
      (phase==='setup' && row.length<capacity?'<span class="ckVacant">空位 × '+(capacity-row.length)+'</span>':'') :
      '<span>键盘操控　'+(team?'方向键移动　, . 旋转':'W A S D 移动　Q E 旋转')+'</span>';
  }
  function panel(t,team) {
    const picking=phase==='setup';
    const stage=selection[team];
    return `<section style="--ck:${colors[team]}">
      <header class="${team?'blue':'red'}"><b>${teams[team]}　${solo?'练习':total(team)+' 分'}</b><span>${picking?'第 '+pad(stage+1)+' 关':t.level.name}　·　${trial?'+'+points(stage):chapter(stage).name}</span><strong></strong></header>
      ${picking?selector(team):'<div class="ckProgress"><div></div></div>'}
      <div class="ckMap">${board(t,team,count(team))}<div class="ckBanner" hidden></div></div>
      <div class="ckCall"></div>
      <div class="ckForce"><span></span><div><i></i></div><span></span></div>
      <div class="ckSeats">${seats(team)}</div>
      ${!picking&&t.level.tasks.length?'<div class="ckTasks">'+t.level.tasks.map((name,i)=>'<span>'+(i+1)+' '+name+'</span>').join('')+'<span>送达</span></div>':''}
    </section>`;
  }
  function paint(team,forces=[],keys=zero) {
    const v=views[team],t=tracks[team];
    const deg=t.angle*180/Math.PI;
    const row=hands(team);
    if(phase!=='running'||t.status!=='running'){forces=[];keys=zero;}
    const active=forces.filter(f=>f.x||f.y||f.turn).length;
    const net=row.length?force(forces,t.angle):keys;
    const pct=Math.round(100*Math.min(1,Math.hypot(net.x,net.y)))+'%';
    const effort=row.length?'出力 '+active+'/'+row.length:'键盘操作';
    if(v.effort.textContent!==effort)v.effort.textContent=effort;
    if(v.power.style.width!==pct){
      v.power.style.width=pct;
      v.percent.textContent='合力 '+pct;
    }
    if(v.done!==t.done) {
      v.floor.innerHTML=floor(t);
      v.signals=v.floor.querySelectorAll('.ckSignal');
      v.done=t.done;
      v.tasks.forEach((el,i)=>el.className=i<t.done?'ckChecked':i===t.done?'ckNow':'');
    }
    v.floor.classList.toggle('ckGreen',t.gate);
    for(const bar of v.signals)bar.setAttribute('stroke-dasharray',(44*t.signalLeft)+' 44');
    v.tray.setAttribute('transform',`translate(${t.x*64} ${t.y*64}) rotate(${deg})`);
    v.dish.setAttribute('transform',`rotate(${-deg}) translate(${t.shiftX*64} ${t.shiftY*64})`);
    const dog=t.dog;
    if(dog) v.dog.setAttribute('transform',`translate(${dog.x*64} ${dog.y*64}) rotate(${Math.sin(t.elapsed*10)*7})`);
    v.handles.forEach((h,i)=>{
      h.setAttribute('transform','rotate('+(-deg)+')');
      const f=forces?.[i]||zero;
      const mag=Math.hypot(f.x,f.y);
      const badge=v.pushes[i];
      if(badge){
        // The tray rotates, but a phone's push always follows screen coordinates.
        const position=positionAt(v.offsets[i],t.angle,row.length);
        if(v.positions[i].textContent!==position)v.positions[i].textContent=position;
        const mark=!row[i].online?'离线':mag>0?
          '→↘↓↙←↖↑↗'[(Math.round(Math.atan2(f.y,f.x)*4/Math.PI)+8)%8]:f.turn?(f.turn<0?'↶':'↷'):'停';
        if(badge.textContent!==mark){
          badge.textContent=mark;
          badge.parentElement.classList.toggle('ckPushing',mark!=='停'&&mark!=='离线');
        }
      }
      const arrow=v.arrows[i];
      arrow.setAttribute('visibility',mag>.12?'visible':'hidden');
      if(mag>.12) arrow.setAttribute('transform',`rotate(${Math.atan2(f.y,f.x)*180/Math.PI}) scale(${.7+mag*.55})`);
    });
    const progress=Math.min(1,t.wait/(t.goal?1:.3));
    v.hold.setAttribute('stroke-dasharray',182*progress+' 190');
    const time=Math.ceil(t.left)+' 秒';
    if(v.time.textContent!==time) v.time.textContent=time;
    v.time.classList.toggle('ckHurry',t.left<10);
    if(v.bar) v.bar.style.transform='scaleX('+t.left/t.level.secs+')';
    const done=t.status!=='running';
    const msg=disconnected(team)?'全队离线，等待重连或移除离线队员':phase==='setup'?t.level.tip:done?t.status==='won'?'已送达 · 用时 '+t.elapsed.toFixed(2)+' 秒':'超时 · 已完成 '+t.done+' / '+t.level.tasks.length+' 个任务':
      progress>0?'稳住！　'+Math.floor(progress*100)+'%':t.flash?t.note:objective(t);
    if(v.call.textContent!==msg) v.call.textContent=msg;
    v.banner.hidden=!done && phase!=='paused';
    if(!v.banner.hidden) {
      const label=done?outcome(team):'已暂停';
      if(v.banner.textContent!==label) v.banner.textContent=label;
    }
  }
  function render() {
    const picking=phase==='setup';
    const waiting=waitingForTeam();
    const controls=({
      setup:trial?act('go','双人出发　→',true):act('practice','键盘练习')+act('go','两队出发　→',true),
      running:act('pause','暂停'),
      paused:act('return',solo?'结束练习':'重新选关')+(waiting?'<button disabled data-cake="resume">等待重连</button>':act('retry','本轮重试')+act('resume','继续',true)),
      summary:solo?act('return','返回选关')+act('retry','再练一次',true):act('next','下一轮选关　→',true),
      final:trial?'<b>双人试玩完成　·　累计 '+total(0)+' 分</b>':'<b>三轮完成　·　点右上角「结算」，按本场比分分配 10 分</b>'
    })[phase];
    const headline=solo?'单人练习':phase==='final'?'三轮结束':phase==='summary'?'本轮结束':'第 '+(history.length+1)+' / 3 轮';
    const title=picking||trial?'蛋糕别翻车':phase==='final'?(total(0)===total(1)?'平局':total(0)>total(1)?'红队获胜':'蓝队获胜'):'蛋糕别翻车';
    root.innerHTML=`<div class="ckTop"><div><h1>${title}</h1><b>${headline}</b></div><div>${controls}</div></div>
    ${picking?'<p class="ckGuide">'+(trial?'双人共用一辆托盘，蓝队空位。试测通关按难度得 3、6 或 10 分。':'两队竞速　·　先送达 3 分，后送达 2 分，同时送达各 3 分。超时完成至少一个任务得 1 分，否则 0 分。')+'</p>':''}
    <div class="battle cake ckBoards ${solo||trial?'ckSolo':''}">${tracks.map(panel).join('')}</div>
    <div class="ckHelp"><b>同向推前进，左右把手反向推旋转</b><p>数字站按序停 0.3 秒，绿旗停 1 秒。黄门按箭头转托盘，数字锁完成对应站点后开启。橙色糖浆减速，闸门绿灯通行，黑条走完换灯。</p></div>
     ${picking&&!trial?'<p class="ckKeys">无手机的队伍可用键盘　·　红队 WASD 移动、Q / E 旋转　　蓝队方向键移动、逗号 / 句号旋转</p>':''}
    ${history.length?'<div class="ckHistory">'+history.map((row,i)=>'<span>第 '+(i+1)+' 轮　红 +'+row[0]+(trial?'':'　蓝 +'+row[1])+'</span>').join('')+'</div>':''}`;
    views=Array.from(root.querySelectorAll('.ckBoards>section'),section=>{
      const get=s=>section.querySelector(s),all=s=>Array.from(section.querySelectorAll(s));
      return {floor:get('.ckFloor'),tray:get('.ckTray'),dog:get('.ckDog'),handles:all('.ckHandle'),arrows:all('.ckPush'),time:get('strong'),call:get('.ckCall'),
        effort:get('.ckForce span'),power:get('.ckForce i'),percent:get('.ckForce span:last-child'),
        pushes:all('.ckSeatPush'),positions:all('.ckSeatPosition'),offsets:handles(all('.ckHandle').length),
        banner:get('.ckBanner'),bar:get('.ckProgress div'),dish:get('.ckDish'),hold:get('.ckHold'),tasks:all('.ckTasks span'),done:-1};
    });
    tracks.forEach((t,i)=>paint(i));
  }
  function frame(now) {
    if(phase!=='running') return;
    let dt=Math.min(.15,Math.max(0,(now-last)/1000));
    last=now;
    const feeds=tracks.map((t,i)=>hands(i).map(p=>live(inputMap.get(p.id),now)));
    const keys=tracks.map((_,i)=>keyVector(i));
    // Short steps prevent tunnelling through walls on slow projectors.
    while(dt>1e-8) {
      const step=Math.min(dt,1/90);
      tracks.forEach((t,i)=>t.step(step,feeds[i],keys[i]));
      dt-=step;
    }
    tracks.forEach((t,i)=>paint(i,feeds[i],keys[i]));
    if(tracks.every(t=>t.status!=='running')) {
      if(!solo) history.push(tracks.map((_,i)=>roundPoints(i)));
      transition(history.length===3?'final':'summary');
      return;
    }
    const signature=tracks.map(t=>t.done+t.status).join();
    if(previous!==signature) {previous=signature;notify();}
    raf=requestAnimationFrame(frame);
  }
  function transition(next,fresh=false) {
    cancelAnimationFrame(raf);
    phase=next;
    clear();tokens=[String(++epoch),String(++epoch)];
    if(fresh) {
      members=lineup();
      tracks=selection.slice(0,solo||trial?1:2).map(i=>new Track(cakeLevels[i]));
    }
    render();notify();
    if(phase==='running') {last=performance.now();raf=requestAnimationFrame(frame);}
  }
  function click(e) {
    const button=e.target.closest('[data-cake]');
    if(!button || !root?.contains(button)) return;
    const action=button.dataset.cake;
    if(phase==='setup') {
      if(action==='go'||action==='practice') {
        solo=action==='practice';transition('running',true);
      } else if(action==='chapter') {
        const team=Number(button.dataset.ckSide),start=Number(button.dataset.start);
        selection[team]=start;
        transition('setup',true);
      } else if(action==='prev'||action==='more') {
        const i=Number(button.dataset.ckSide);
        selection[i]=(selection[i]+(action==='prev'?cakeLevels.length-1:1))%cakeLevels.length;
        transition('setup',true);
      }
    } else if(phase==='running' && action==='pause') transition('paused');
    else if(phase==='paused' && action==='resume' && !waitingForTeam()) transition('running');
    else if((phase==='paused'||phase==='summary'&&solo) && action==='retry' && !waitingForTeam()) transition('running',true);
    else if((phase==='paused'||phase==='summary'&&solo) && action==='return') {solo=false;transition('setup',true);}
    else if(phase==='summary' && !solo && action==='next') {
      selection=selection.map(n=>(n+1)%cakeLevels.length);
      transition('setup',true);
    }
  }
  function select(e) {
    const team=Number(e.target.dataset.cakeLevel),value=Number(e.target.value);
    if(phase==='setup' && (team===0||team===1) && Number.isInteger(value) && cakeLevels[value]) {
      selection[team]=value;
      transition('setup',true);
    }
  }
  function hidden() {
    clear();
    if(document.hidden && phase==='running') transition('paused');
  }
  function leave() {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown',keyboard);
    window.removeEventListener('keyup',keyboard);
    window.removeEventListener('blur',clear);
    document.removeEventListener('visibilitychange',hidden);
    root?.removeEventListener('click',click);
    root?.removeEventListener('change',select);
    clear();members=[[],[]];tracks=[];views=[];history=[];phase='off';root=null;
  }
  function start() {
    leave();
    root=document.getElementById('ckGame');
    root.addEventListener('click',click);
    root.addEventListener('change',select);
    document.addEventListener('visibilitychange',hidden);
    window.addEventListener('keydown',keyboard);
    window.addEventListener('keyup',keyboard);
    window.addEventListener('blur',clear);
    trial=typeof Party!=='undefined'&&!!Party.trial?.();
    solo=false;selection=[0,0];
    transition('setup',true);
  }
  return {html:()=>'<section id="ckGame"></section>',start,leave,roster,input,refreshScore:render,
    standing:()=>!root||trial?null:{rounds:history.length,raw:[baseTotal(0),baseTotal(1)]},
    result:()=>phase==='final'?[total(0),total(1)]:null,Track,points,racePoints,controls,live,handles,force,positionAt};
})();
