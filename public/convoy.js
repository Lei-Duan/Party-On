// Each lane has its own gate queues. Both clocks always receive the same substeps.
const convoyGame=(()=>{
 const {Race,levels}=convoyEngine;
 const pad=n=>String(n).padStart(2,'0');
 const names=['红队','蓝队'], colors=['#ce3826','#2457a5'];
 const idle={x:0,y:0};
 const teams=()=>trial?[0]:[0,1];
 const seats=()=>sides[0].length;
 const ready=()=>seats()>=2;
 const people=()=>Party.players().filter(p=>p.online);
 const scores=()=>history.reduce((sum,row)=>[sum[0]+row[0],sum[1]+row[1]],[0,0]);
 const shown=()=>Party.adjusted?.(scores())??scores();
 const level=()=>levels[course];
 let root,phase,course,trial,history,sides,lanes,views,last,raf,token=0;
 const axes=new Map(),sent=new Map();
 function missing(){
  const ids=new Set(people().map(p=>p.id));
  return sides.flatMap((side,i)=>side.filter((p,j)=>!ids.has(p.id)&&!lanes[i].cars[j].finished&&lanes[i].status==='running'));
 }
 function prepare(){
  const available=people(),pool=teams().map(i=>available.filter(p=>p.team===i));
  const n=Math.min(trial?2:7,...pool.map(row=>row.length));
  sides=pool.map(row=>{
   const offset=row.length>n?history.length%row.length:0;
   return [...row.slice(offset),...row.slice(0,offset)].slice(0,n);
  });
  lanes=teams().map(()=>new Race(level(),n|| (trial?2:4)));
  change('setup');
 }
 function award(i){
  const t=lanes[i],other=lanes[1-i];
  if(t.status!=='won')return t.status==='timeout'&&t.done?1:0;
  return other?.status==='won'&&other.elapsed+1e-6<t.elapsed?2:3;
 }
 function notify(force=false){
  for(const player of people()){
   const team=player.team,lane=lanes[team];
   if(!lane)continue;
   const j=sides[team].findIndex(p=>p.id===player.id);
   const car=lane.cars[j],finished=!!car?.finished,waiting=!!car?.waiting;
   const active=phase==='running'&&lane.status==='running'&&!!car&&!finished;
   const key=[token,team,j,lane.done,active,finished,waiting].join('/');
   if(!force&&sent.get(player.id)===key)continue;
   sent.set(player.id,key);
   const hint=phase==='setup'?'等待大屏发车':phase==='paused'?'已暂停':
     lane.status==='timeout'?'时间到':active?'按大屏方向驾驶':'本轮结束';
   Party.send(player.id,{team,seat:j+1,n:seats(),token:String(token),phase,level:level().name,
    active,finished,waiting,done:lane.done,hint});
  }
 }
 function input(id,data){
  if(phase!=='running'||data?.token!==String(token)||!Number.isFinite(data.x)||!Number.isFinite(data.y))return;
  if(!sides.some((side,i)=>side.some((p,j)=>p.id===id&&!lanes[i].cars[j].finished&&lanes[i].status==='running')))return;
  const norm=Math.max(1,Math.hypot(data.x,data.y));
  axes.set(id,{x:data.x/norm,y:data.y/norm,at:performance.now()});
 }
 const label=(x,y,text,size,fill)=>`<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="900" fill="${fill}">${text}</text>`;
 const pitch=52;
 function scenery(rows,x,y,k){
  const seed=(17*x+31*y+3*x*y)%13;
  if(k==='#'){
   if(seed<6)return circ(-11,4,3,'#c5d8d6')+circ(8,-7,1.9,white);
   if(seed===7)return gr(0,0,.44,present(0,0,1,y%2?blueC:redC,white),x%2?7:-9);
   const pine=rr(-3,6,6,14,'#885638',1)+path('M0 -20L17 14H-17Z','#346453',ink,1.9)+
    path('M0 -21L12 1L5 -1L0 3L-6 -1L-12 2Z',white,'#25493b',1.5)+circ(-5,7,2.6,gold);
   return gr(0,1,.65+seed*.025,pine);
  }
  let body=rr(-26,-26,52,52,'#45515b');
  for(const [dx,dy,r] of [[0,-1,0],[1,0,90],[0,1,180],[-1,0,270]]){
   if((rows[y+dy]?.[x+dx]||'#')==='#')body+=gr(0,0,1,rr(-26,-26,52,4,'#20363c')+rr(-24,-25,20,2,white),r);
  }
  if(k==='G')return rr(-26,-26,52,52,'#4caa69',4,'#21472a',2)+
   loops(4,i=>rr(-24+i*12,-24,12,9,i%2?ink:white)+rr(-24+i*12,-15,12,9,i%2?white:ink))+
   path('M-8 18V-1L12 5L-8 11',white,white,3);
  if(k==='X'){
   const horizontal=rows[y][x-1]!=='#'&&rows[y][x+1]!=='#';
   const edge=rr(-26,-26,52,8,gold,1)+loops(5,i=>path('M'+(i*10-24)+' -19l5 -6','none',ink,4));
   return body+`<g class="cvGate" data-x="${x}" data-y="${y}">`+
    gr(0,0,1,edge+gr(0,0,1,edge,180),horizontal?0:90)+
    '<circle class="cvLamp" r="13" stroke="#202122" stroke-width="3"/>'+
    '<path class="cvStop" d="M-7 0H7" stroke="white" stroke-width="5"/></g>';
  }
  if(k==='M')return rr(-26,-26,52,52,'#bf713d')+label(0,7,'慢',21,'#fff0db');
  if(k==='I')return rr(-26,-26,52,52,'#a6d9e9')+path('M-17 7L4-14M-6 13L11-4','none',white,4);
  if('><^v'.includes(k))return body+gr(0,0,1,path('M-13 -10L-3 0L-13 10M2-10L12 0L2 10','none',gold,5),{'>':0,'<':180,'^':-90,v:90}[k]);
  return body+circ(0,0,2,'#9daad2');
 }
 function road(t,team){
  const rows=t.rows;
  const landscape=rows.map((row,y)=>[...row].map((k,x)=>gr((x+.5)*pitch,(y+.5)*pitch,1,scenery(rows,x,y,k))).join('')).join('');
  const cars=t.cars.map((_,i)=>'<g class="cvCar"><g>'+convoyCar(team,i+1)+'</g>'+label(0,7,i+1,21,white)+'</g>').join('');
  return svg(15*pitch,9*pitch,rr(0,0,15*pitch,9*pitch,'#daeae6')+landscape+cars);
 }
 function panel(t,team){
  const roster=sides[team].map((p,i)=>`<div class="cvDriver"><b>${i+1}</b><span>${Party.esc(p.name)}</span><small></small></div>`).join('');
  return `<section class="cvLane" data-cv-team="${team}" style="--cv:${colors[team]}">
    <header><b>${team?'▲':'●'} ${names[team]}</b><strong class="cvProgress"></strong><b class="cvScore"></b></header>
    <div class="cvRoad">${road(t,team)}<strong class="cvBanner" hidden></strong></div>
    <div class="cvDrivers">${roster||'<span>等待车手加入</span>'}</div></section>`;
 }
 function resultLabel(i){
  const t=lanes[i],other=lanes[1-i];
  if(t.status==='timeout')return '时间到　'+t.done+' 辆到达';
  const tie=other?.status==='won'&&Math.abs(t.elapsed-other.elapsed)<1e-6;
  return (trial?'全员到达':tie?'同时到齐':award(i)===3?'率先到齐':'全员到齐')+'　'+t.elapsed.toFixed(2)+' 秒';
 }
 function paint(){
  const online=new Set(people().map(p=>p.id));
  const total=shown();
  views.forEach((v,i)=>{
   const t=lanes[i];
   const progress='到达 '+t.done+' / '+seats();
   if(v.progress.textContent!==progress)v.progress.textContent=progress;
   const score=trial?'双人试测':'累计 '+total[i]+' 分';
   if(v.score.textContent!==score)v.score.textContent=score;
   for(const gate of v.gates){
    const occupied=t.gateOwner(+gate.dataset.x,+gate.dataset.y);
    gate.classList.toggle('cvBusy',!!occupied);
   }
   t.cars.forEach((car,j)=>{
    const el=v.cars[j];
    el.setAttribute('transform',`translate(${car.x*pitch} ${car.y*pitch})`);
    el.firstElementChild.setAttribute('transform','rotate('+car.angle*180/Math.PI+')');
    el.style.display=car.finished?'none':'';
    const d=v.drivers[j];
    if(!d)return;
    const text=car.finished?'已到':!online.has(sides[i][j].id)?'离线':phase==='setup'?'就位':
      t.status==='timeout'?'超时':phase==='paused'?'暂停':car.waiting?'让行':'在途';
    if(d.lastElementChild.textContent!==text){
     d.lastElementChild.textContent=text;
     d.classList.toggle('cvArrived',car.finished);
     d.classList.toggle('cvYield',car.waiting&&!car.finished);
    }
   });
   const ended=t.status!=='running';
   v.banner.hidden=!ended&&phase!=='paused';
   if(!v.banner.hidden){
    const message=ended?resultLabel(i)+(trial?'':'　+'+award(i)+' 分'):'已暂停';
    if(v.banner.textContent!==message)v.banner.textContent=message;
   }
  });
  const secs=Math.ceil(Math.max(...lanes.map(t=>t.status==='running'?t.left:0)));
  const text=phase==='final'?'三轮结束':phase==='summary'?'本轮结束':secs+' 秒';
  const clock=root.querySelector('.cvTime');
  if(clock.textContent!==text)clock.textContent=text;
  clock.classList.toggle('cvHurry',phase==='running'&&secs<10);
 }
 const button=(action,text,main=false,disabled=false)=>`<button data-convoy="${action}" class="${main?'selected':''}" ${disabled?'disabled':''}>${text}</button>`;
 function render(){
  const setup=phase==='setup',paused=phase==='paused';
  const lost=paused?missing():[];
  const controls=setup?button('go',trial?'双人发车':'两队发车',true,!ready()):phase==='running'?button('pause','暂停'):
   paused?button('return','重新选关')+button('retry','本轮重试',false,!!lost.length)+button('resume','继续',true,!!lost.length):
   phase==='summary'?button('next','下一轮选关',true):trial?'试玩不计总榜':'点右上角「结束并入榜」';
  const reserve=people().filter(p=>!sides.some(row=>row.some(a=>p.id===a.id)));
  const desc=setup&&!ready()?(trial?'请连接两部手机。':'红蓝两队各需至少 2 部手机。点右上角「加入房间」连接车手。'):
    lost.length?'等待 '+lost.map(p=>Party.esc(p.name)).join('、')+' 重连，或重新选关分配车位。':
    phase==='summary'||phase==='final'?history.map((r,i)=>'第 '+(i+1)+' 轮　'+(trial?r[0]?'全员到达':'未到齐':'红 +'+r[0]+'　蓝 +'+r[1])).join('　 /　 '):
    level().tip;
  const picker=setup?`<div class="cvPicker">${button('prev','‹')}<select aria-label="两队共同赛道" data-convoy-level>${levels.map((l,i)=>'<option value="'+i+'" '+(course===i?'selected':'')+'>'+pad(i+1)+'　'+l.name+'</option>').join('')}</select>${button('more','›')}</div>`:
   '<b>'+pad(course+1)+'　'+level().name+'</b>';
  root.innerHTML=`<div class="cvTop"><div><h1>一个都不能少</h1><b>第 ${Math.min(history.length+Number(!['summary','final'].includes(phase)),3)} / 3 轮</b></div>
    <div>${picker}<strong class="cvTime"></strong>${controls}</div></div>
    <div class="cvHint">${desc}</div>
    <div class="cvLanes ${trial?'cvSolo':''}">${lanes.map(panel).join('')}</div>
    <div class="cvHelp"><b>一人一车　最后一辆到达才完赛</b><span>看车号推摇杆，黄黑闸门一次过一辆，进绿旗自动停车。</span></div>
    ${reserve.length?'<p class="cvReserve">下一轮轮换　'+reserve.map(p=>Party.esc(p.name)).join('、')+'</p>':''}
    ${setup&&!trial?'<p>两队同图竞速。率先到齐 3 分，随后到齐 2 分，同时到齐各 3 分。超时有车到达 1 分，否则 0 分。</p>':''}`;
  views=[...root.querySelectorAll('.cvLane')].map(el=>({
   cars:el.querySelectorAll('.cvCar'),drivers:el.querySelectorAll('.cvDriver'),gates:el.querySelectorAll('.cvGate'),
   progress:el.querySelector('.cvProgress'),score:el.querySelector('.cvScore'),banner:el.querySelector('.cvBanner')
  }));
  paint();
 }
 function frame(now){
  if(phase!=='running')return;
  let dt=Math.min(.15,Math.max(0,(now-last)/1000));
  last=now;
  const feeds=sides.map(row=>row.map(p=>{
   const hand=axes.get(p.id);
   return hand&&now-hand.at<380?hand:idle;
  }));
  while(dt>1e-8){
   const step=Math.min(dt,1/90);
   lanes.forEach((lane,i)=>lane.step(step,feeds[i]));
   dt-=step;
  }
  if(lanes.every(t=>t.status!=='running')){
   history.push(trial?[lanes[0].status==='won'?1:0,0]:[award(0),award(1)]);
   change(history.length===3?'final':'summary');
   Party.syncScore?.();
   return;
  }
  paint();notify();raf=requestAnimationFrame(frame);
 }
 function change(next){
  cancelAnimationFrame(raf);axes.clear();sent.clear();token++;phase=next;
  render();notify();
  if(phase==='running'){last=performance.now();raf=requestAnimationFrame(frame)}
 }
 function roster(){
  if(!root)return;
  if(phase==='setup')return prepare();
  if(phase==='running'&&missing().length)return change('paused');
  if(phase==='paused')render();
  notify(true);
 }
 function click(e){
  const b=e.target.closest('[data-convoy]');
  if(!b||b.disabled||e.detail>1)return;
  const action=b.dataset.convoy;
  if(phase==='setup'){
   if(action==='go'&&ready())change('running');
   else if(action==='prev'||action==='more'){
    course=(course+levels.length+(action==='more'?1:-1))%levels.length;
    prepare();
   }
  }else if(phase==='running'&&action==='pause')change('paused');
  else if(phase==='paused'){
   if(action==='return')prepare();
   else if(action==='resume'&&!missing().length)change('running');
   else if(action==='retry'&&!missing().length){lanes=teams().map(()=>new Race(level(),seats()));change('running')}
  }else if(phase==='summary'&&action==='next'){
   course=(course+1)%levels.length;
   prepare();
  }
 }
 function select(e){
  const i=Number(e.target.value);
  if(phase==='setup'&&e.target.matches('[data-convoy-level]')&&Number.isInteger(i)&&levels[i]){course=i;prepare()}
 }
 function hide(){if(document.hidden&&phase==='running')change('paused')}
 function leave(){
  cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',hide);
  if(root){root.onclick=root.onchange=null}
  axes.clear();sent.clear();root=null;phase='off';
 }
 function start(){
  leave();root=document.getElementById('cvGame');trial=!!Party.trial?.();course=0;history=[];
  root.onclick=click;root.onchange=select;
  document.addEventListener('visibilitychange',hide);
  prepare();
 }
 return {html:()=>'<section id="cvGame"></section>',start,leave,input,roster,refreshScore:()=>root&&paint(),
  standing:()=>root&&!trial?{rounds:history.length,early:history.length<3,raw:scores()}:null,
  result:()=>phase==='final'?scores():null};
})();
