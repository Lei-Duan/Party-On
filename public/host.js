// Replacing a DOM node between taps can reset event.detail. Guard the new button at the same spot.
let lastTap;
document.addEventListener('click',event=>{
 const b=event.target.closest('#stage button');
 if(!b || !event.detail)return;
 const {clientX:x,clientY:y,timeStamp:t}=event;
 if(lastTap && b!==lastTap.b && t-lastTap.t<320 && Math.hypot(x-lastTap.x,y-lastTap.y)<7){
   event.preventDefault();event.stopImmediatePropagation();return
 }
 lastTap={b,x,y,t}
},true);
if(location.pathname==='/host'&&location.hash)history.replaceState(null,'','/host');
const Party=(()=>{
 const keys=['song','voices','pen','cake','scenes','reverse','convoy'];
 const games={song:()=>songGame,voices:()=>voicesGame,pen:()=>penGame,cake:()=>cakeGame,scenes:()=>scenesGame,reverse:()=>reverseGame,convoy:()=>convoyGame};
 const names=['A 歌 B 调 2.0','全员异口不同声','四人一支笔','蛋糕别翻车','一句话救两个场','嘴巴倒带机','一个都不能少'];
 const badges=['耳机接力','听觉解谜','合力画画','迷宫竞速','双关脑洞','反向挑战','车队竞速'];
 const saved=Number(localStorage.getItem('gn-headcount'));
 let size=Number.isInteger(saved)&&saved>=2&&saved<=14?saved:0;
 const mini=()=>size===2||size===3;
 const planned=()=>size||(online()>=4?online():8);
 const split=()=>{
   const total=planned(),connected=people.filter(p=>p.online);
   if(connected.length===total)return [0,1].map(team=>connected.filter(p=>p.team===team).length);
   return [Math.ceil(total/2),Math.floor(total/2)];
 };
 const roundCount=()=>Math.max(3,Math.ceil(planned()/2));
 function format(i){
   if(mini())return ['一人唱、一人猜　·　两题换位','一人喊、一人猜　·　3 题','上下和左右分工　·　合画 3 题','双人共抬一个托盘　·　3 轮','各写一句、互相投票　·　2 题','轮流倒念、判分　·　共 6 句','一人一车，两车一起到站　·　3 轮'][i];
   const n=planned(),[a,b]=split();
   return [(a===b?'每队 '+b+' 棒':'红队 '+a+' 棒，蓝队 '+b+' 棒')+'　·　每队 2 题',
     '2 人猜，'+Math.min(4,n-2)+' 人喊　·　四字成语　·　'+(size||n>10?roundCount():3)+' 题',
     (a===b?'每队 '+(a-1)+' 人画，1 人猜':(a-1)+' 人画 vs '+(b-1)+' 人画，各 1 人猜')+'　·　3 × 60 秒',
     a+' 对 '+b+' 同屏竞速　·　'+cakeLevels.length+' 关任选　·　3 轮',
     n+' 人各写一句，'+(n-1)+' 选 1　·　2 题',
     '每队 '+(size||n>10?roundCount():6)+' 句　·　先看 3 秒，再倒念',
     '每队 '+Math.min(a,b)+' 辆车，'+(a!==b?'多出的人轮换':'全员到达才算赢')+'　·　3 轮'][i];
 }
 function partyBar(){
   const options=[0,2,3,4,5,6,7,8,9,10,11,12,13,14].map(n=>'<button type="button" data-size="'+n+'" aria-pressed="'+(size===n)+'" aria-label="'+(n?n+' 人':'自动')+'">'+(n||'自动')+'</button>').join('');
   return '<section class="partySize" aria-label="现场总人数"><b>今晚几人玩</b><div>'+options+'</div><span id="partySummary"></span></section>';
 }
 function preview(){
   if(current!=='lobby'||!$('#partySummary'))return;
   const [a,b]=split();
   $('#partySummary').textContent=mini()?(size===3?'2 人试测 · 1 人当 GM':'双人同队 · 不计总榜'):
    (size?'':online()>=4?'按在线人数 · ':'暂按 8 人 · ')+'红队 '+a+' 人　蓝队 '+b+' 人';
   const saved=keys[picked]==='song'&&!mini()?book.relay():null;
   const score=saved&&Scorebook.adjust(saved.relay.scores,saved.manual);
   $('#lineup').textContent=saved?'已保存　红 '+score[0]+'　蓝 '+score[1]+'　·　轮到'+(saved.relay.turn%2?'蓝队':'红队'):format(picked);
   $('#launch').textContent='▶　'+(mini()?'开始试测':saved?'继续本场':'开始玩');
   $('#availability').textContent=mini()?keys.length+' 款均可试测':size?size+' 人 · '+keys.length+' 款均可玩':'共 '+keys.length+' 款';
 }
 const hook=['带着下一首的歌词，传下上一首的旋律。','喊手同时开口，两位猜手背屏猜成语。','每队一支笔，队友合画，一个人猜！','一起抬，转过窄门，按顺序送达。','两件麻烦事，一句神回复。','从最后一个字念回去，抢下速度分。','一人一辆车，过窄门别抢道，最后一辆决定胜负。'];
 const esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const sheet=$('#sheet'),stage=$('#stage');
 let room,ws,mod=null,current='lobby',pending=null,epoch,people=[],picked=keys.indexOf('song'),panel='',ipIndex=0,library=[],replaced=false,active=false;
 // A trial is projected onto one team without changing the real roster or scores.
 let trialIds=null;
 const lineup=()=>trialIds?trialIds.map(id=>people.find(p=>p.id===id)).filter(Boolean).map(p=>({...p,team:0})):people.filter(p=>!p.observer);
 const stars=new Map(JSON.parse(localStorage.getItem('gn-solo')||'[]'));
 const saveStars=()=>localStorage.setItem('gn-solo',JSON.stringify([...stars]));
 const book=Scorebook.open(localStorage);
 const totals=()=>Scorebook.totals(book.entries());
 let session=null,openRanks=false,latest=null;
 function startScore(saved){
  session=current==='lobby'||trialIds?null:{id:saved?.id||crypto.randomUUID(),manual:saved?.manual,title:names[keys.indexOf(current)],last:''};
 }
 const adjusted=raw=>Scorebook.adjust(raw,session?.manual);
 const liveScore=state=>mod.liveScore?.()||state.raw;
 const verdict=state=>2*state.rounds+Number(!!state.pending);
 function syncScore(){
  if(!session||!mod||pending||trialIds||replaced)return;
  const state=mod.standing?.();
  if(!state)return;
  const {manual}=session,{rounds}=state;
  const relay=mod.checkpoint?.(!!manual);
  // A deliberate GM entry may close even a stalled game. It never authorizes
  // settling a later, unpaired red turn that the GM hasn't seen.
  const confirmed=manual?.at===verdict(state);
  const raw=adjusted(confirmed?liveScore(state):state.raw);
  const canSettle=Scorebook.canSettle({rounds,relay,manual});
  const key=[rounds,...raw,!!state.pending,relay?.turn,relay?.scores,manual?.delta,manual?.at].join('/');
  if(key!==session.last){
   if(rounds||session.last||relay||manual)book.stage(session.id,session.title,{rounds,raw},relay,manual);
   session.last=key;
   const text=rounds?rounds+' 轮 · 红蓝各得 '+Scorebook.split(raw).join(' / '):'完成一轮后可结算';
   const hint=manual&&canSettle?'GM 记分 · 红 '+raw[0]+' 蓝 '+raw[1]:
    relay&&state.pending?'红队已判分 · 已保存，等蓝队作答':state.pending?(rounds?'仅计前 '+rounds+' 轮 · 单边待配对':'等两队各答一次'):text;
   $('#settleHint').textContent=hint;
   $('#record').title=hint;
  }
  $('#record').hidden=$('#settleHint').hidden=false;
  $('#record').disabled=!active||!canSettle;
  return state;
 }
 function manualPanel(){
  const score=adjusted(liveScore(syncScore()));
  return '<p class="boardHelp">填写本场累计分。保存后，新得分会继续累加。</p><div class="manualTeams">'+
   ['红队','蓝队'].map((team,i)=>{
    const id=i?'blueScore':'redScore';
    return '<section><label for="'+id+'">'+(i?'▲ ':'● ')+team+'</label><div>'+
     '<button data-step="-1" data-field="'+id+'" aria-label="'+team+'减一">−</button>'+
     '<input id="'+id+'" type="number" min="0" step="1" required inputmode="numeric" value="'+score[i]+'">'+
     '<button data-step="1" data-field="'+id+'" aria-label="'+team+'加一">＋</button></div></section>';
   }).join('')+'</div><p id="manualPreview" role="status"></p>'+
   '<div class="manualActions"><button id="saveManual">保存，继续玩</button><button id="settleManual" class="selected">保存并结算</button></div>';
 }
 function manualValues(){
  const scores=[$('#redScore').valueAsNumber,$('#blueScore').valueAsNumber];
  return scores.every(n=>Number.isSafeInteger(n)&&n>=0)?scores:null;
 }
 function previewManual(){
  const raw=manualValues(),points=raw&&Scorebook.split(raw);
  $('#manualPreview').textContent=raw?'现在结算　红队 +'+points[0]+'　蓝队 +'+points[1]:'请输入零或正整数';
  $('#saveManual').disabled=!raw;
  $('#settleManual').disabled=!raw||!active;
 }
 function saveManual(settle){
  if(!session||trialIds||pending||replaced||panel!=='manual'||!sheet.open)return;
  const values=manualValues(),state=syncScore();
  if(!values||!state)return;
  const base=liveScore(state);
  session.manual={delta:values.map((n,i)=>n-base[i]),at:verdict(state)};
  syncScore();
  sheet.close();panel='';
  if(settle&&record())return;
  mod.refreshScore?.();
 }
 sheet.addEventListener('input',()=>{if(panel==='manual')previewManual()});
 function scoreLabel(){
  const waiting=current==='lobby'?book.drafts().length:0;
  $('#ranks').textContent='总榜　'+totals().join(' : ')+(waiting?' · '+waiting+' 场待结算':'');
 }
 const send=m=>{if(ws?.readyState===1)ws.send(JSON.stringify(m))};
 const online=()=>people.filter(p=>p.online).length;
 const toParty=(id,data)=>send({type:'private',epoch,to:id,data});
 function cakeArt(){
  const flame=path('M0 -40 Q-27 -8 0 -5 Q20 -5 0 -40',gold,ink,4);
  const strawberry=path('M0 23 Q-33 -4 -15 -16 Q2 -25 16 -13 Q31 -3 0 23',redC,ink,3)+path('M-15 -24L-7 -13L2 -26L5 -14L16 -23L7 -8L-6 -9Z','#54a578',ink,2)+circ(-6,-4,2,white)+circ(3,5,2,white)+circ(8,-6,2,white);
  const candles=loops(3,i=>gr(220+60*i,84-(i%2)*29,1,rr(-9,1,18,60,i===1?blueC:gold,4,ink,4)+flame+path('M-7 25L7 16M-7 44L7 35','none',white,5)));
  const cake=rr(40,205,480,55,redC,24,ink,6)+rr(52,214,456,24,'#efa66a',12,ink,4)+loops(2,i=>rr(43+425*i,195,50,71,blueC,14,ink,5))+
   rr(134,108,294,119,'#d28c52',21,ink,6)+rr(135,172,291,23,'#fae0b1',6,ink,4)+
   path('M130 130Q130 85 280 85T432 125V152Q416 185 390 155Q385 137 361 149Q347 189 317 157Q303 135 282 157Q255 190 234 155Q222 133 202 152Q177 189 159 159Q130 166 130 130Z',white,ink,5)+
   candles+loops(5,i=>gr(161+i*59,116+Math.sin(i*.8)*10,.89,strawberry,-13+i*5));
  return svg(560,332,rr(0,0,560,332,'#254e73')+circ(320,166,151,'#75b0c9')+snow(42,560,332)+gr(0,8,1,gr(273,165,1,gr(-273,-165,1,cake),-9))+present(484,243,1.55,gold,redC,15)+present(100,96,.86,blueC,gold,-12)+st(433,48,23,gold)+st(248,299,16));
 }
 function header(){
  $('#connect').textContent=active?(trialIds?'双人试测 · 不计总榜':online()+' 人在线'):'房间连接中…';
  if($('#trial')){$('#trial').disabled=!active;$('#trial').hidden=mini()||online()>2}
  preview();
  $('#back').textContent=trialIds?'退出试测':'‹ 大厅';
  $('#launch')&&($('#launch').disabled=!active);
  scoreLabel();
  $('#guests').disabled=!active;$('#guests').textContent='＋ 加入房间';
  $('#back').hidden=current==='lobby';
  $('#manual').hidden=current==='lobby'||!!trialIds;
  if(sheet.open&&panel==='manual')previewManual();
 }
 const artFor=i=>i===3?cakeArt():i===6?convoyArt():art(i+1);
 function lobby(){
  document.body.className='home';const n=picked;
  stage.innerHTML=partyBar()+'<section class="feature"><div class="keyart">'+artFor(n)+'</div><div class="headline"><small>圣诞特辑　 /　 0'+(n+1)+'</small><h1>'+names[n]+'</h1><b id="lineup"></b><p>'+(mini()&&n===2?'同时按画斜线，松开一边就能转弯。':hook[n])+'</p><div><button id="launch">▶　'+(mini()?'开始试测':'开始玩')+'</button> <button id="rules">规则与玩法</button> <button id="trial" title="两人同队，分数不进总榜">双人试测</button></div></div></section><div class="lobbytitle"><h2>今晚玩什么　<small id="availability"></small></h2><span>'+(room?.cloud?'扫码或分享邀请链接':'同一 Wi-Fi 扫码入场')+'</span></div><div class="games">'+keys.map((k,i)=>'<button data-pick="'+k+'" class="'+(i===n?'chosen':'')+'">'+artFor(i)+'<small>'+badges[i]+'</small><b>'+names[i]+'</b></button>').join('')+'</div><div class="under"><span>'+(mini()?'试测不计入整晚总榜':'每场按累计比分分 10 分　·　同一游戏可多次结算')+'</span><a href="ready.html" target="_blank" rel="noopener">派对曲库　'+library.length+' 首　↗</a></div>';
  header()
 }
 function openGame(k){
  sheet.close();panel='';mod?.leave();current=k;mod=null;
  const saved=k==='song'&&!trialIds?book.relay():null;
  startScore(saved);$('#settleHint').hidden=$('#record').hidden=true;window.scrollTo(0,0);
  if(k==='lobby'){lobby();if(openRanks){openRanks=false;modal('ranks')}return}
  document.body.className='playing';header();mod=games[k]();stage.innerHTML=mod.html();if(saved)mod.start(saved);else mod.start?.();syncScore()
 }
 function move(k){
  if(!active||pending)return; pending=k;send({type:'switch',game:k,size:size||undefined,testers:k==='lobby'?null:trialIds})
 }
 async function loadMusic(){
  const addr=new URL(room.codes[ipIndex].link).hostname;
  const response=await fetch('/library?ip='+encodeURIComponent(addr));
  if(!response.ok)throw Error('Library unavailable');
  library=await response.json()
 }
 // A Mac can join a different Wi-Fi while the same host tab and room stay
 // alive. Refresh only the local invitation, never reconnect or re-deal cards.
 let inviteTimer,checking=false,inviteError=false;
 async function refreshInvite(){
  if(!room||room.cloud||checking||!sheet.open||panel!=='guests')return;
  checking=true;
  try{
   const response=await fetch('/setup',{cache:'no-store',signal:AbortSignal.timeout(3000)});
   if(!response.ok)throw Error('Room is unavailable');
   const next=await response.json();
   if(next.join!==room.join||!next.codes?.length)throw Error('Room has changed');
   const changed=inviteError||next.codes.length!==room.codes.length||next.codes.some((c,i)=>room.codes[i]?.link!==c.link);
   inviteError=false;
   if(!changed)return;
   const old=room.codes[ipIndex].link;
   ipIndex=Math.max(0,next.codes.findIndex(c=>c.link===old));
   room=next;
   if(sheet.open&&panel==='guests')modal('guests');
  }catch{
   inviteError=true;
   if(sheet.open&&panel==='guests')modal('guests');
  }finally{checking=false}
 }
 function watchInvite(){
  clearInterval(inviteTimer);
  if(room.cloud)return;
  refreshInvite();
  inviteTimer=setInterval(refreshInvite,4000);
 }
 sheet.addEventListener('close',()=>clearInterval(inviteTimer));
 window.addEventListener('online',refreshInvite);
 window.addEventListener('focus',refreshInvite);
 let swapId=null;
 sheet.addEventListener('close',()=>{swapId=null});
 function modal(which){
  panel=which;let body='',title='';
  sheet.classList.toggle('ranking',which==='ranks'||which==='solo');
  if(which==='manual'){
   title='手动记分 · '+esc(session.title);
   body=manualPanel();
  }
  if(which==='guests'){
   const swapping=people.find(p=>p.id===swapId);
   if(!swapping)swapId=null;
   const swapHint=swapping?'已选 '+esc(swapping.name)+'。点另一队的队名互换，再点本人取消。':
    people.some(p=>people.filter(x=>x.team===p.team).length===7)?'每队最多 7 人。想换入满队，先点自己的队名，再点对方的队名。':'';
   title='加入房间'; const c=room.codes[ipIndex];const selection=room.codes.length>1?'<button data-host="ip">切换网络</button>':'';
   const invite=inviteError?'<p>正在重新连接房间，连接后会自动更新二维码。</p>':room.localOnly?'<p>电脑尚未连接局域网，连上 Wi-Fi 后会自动显示二维码。</p>':'<img src="'+c.qr+'" alt="手机扫码入场"><p>'+(room.cloud?'扫码或转发下方邀请链接':'手机与大屏连接同一 Wi-Fi')+'</p><input readonly aria-label="入场地址" id="roomurl" value="'+esc(c.link)+'" onclick="this.select()">'+selection+(room.cloud?'<button data-host="copy">复制邀请链接</button>':'');
   body='<div class="pairing"><div>'+invite+'</div><div class="guests"><h3>已入场　'+online()+' / 14</h3>'+(swapHint&&current==='lobby'?'<p class="swapHint" role="status">'+swapHint+'</p>':'')+ (people.map(p=>'<div><span>'+esc(p.name)+(p.observer?' · 旁观':'')+(p.online?'':' · 离线')+'</span><button data-team="'+p.id+'" aria-pressed="'+(swapId===p.id)+'" class="'+(trialIds?'red':p.team?'blue':'red')+'" '+(current!=='lobby'?'disabled':'')+'>'+(trialIds?(trialIds.includes(p.id)?'试测队':'旁观'):(p.team?'▲ 蓝队':'● 红队'))+'</button><button data-out="'+p.id+'">移除</button></div>').join('')||'<p>扫完码输入昵称，系统自动分队。</p>')+'<p>'+(room.localOnly?'请让手机和电脑连接同一 Wi-Fi。':'在大厅点队名可以换队。刷新手机会回到原位。')+'</p></div></div>'
  }
  if(which==='rules'){
   title=names[picked];body='<h3>'+format(picked)+'</h3><p class="directions">'+(mini()?[
    '两人戴好耳机点 Ready。GM 开始后首棒听原曲，点「听清了，准备唱」切到干扰曲，再点「可以唱了」邀请猜手。猜手摘下耳机确认接听，听清后在 20 首歌中选 1 至 3 首提交，选中原曲得 1 分。第二题换位。',
    '猜手背屏猜四字成语。另一人按卡号顺序喊完 4 个字，猜手可以随时抢答。',
    '一部手机控制上下，另一部控制左右。两人看同一题，同时按画斜线，松手就停。每题 60 秒，可以重画或换方向。',
    '两人各握一端，同向平移、分向转弯。按序停靠，送到绿旗。',
    '两人各写一句，同时回应两个场景。交齐后互相投票，共两题。',
    '裁判选句，答题人转身看原句 3 秒后倒念。说完按空格停表，下一题换人。',
    '两人各开一辆车。看大屏按自己的车号推手机摇杆，窄门一次只放一辆。两车都到绿旗才算完成，不入总榜。'
   ][picked]+(size===3?' 第三位负责主持。':''):[

    '每队 2–7 人。本队全员接力，开场前可拖动队员卡调整顺序。戴好耳机点 Ready，GM 点开始。首棒记住原曲，点「听清了，准备唱」切到干扰曲。唱手点「可以唱了」邀请下一棒，对方摘下耳机确认后才开唱。用新词传原来的调。接棒人听清后戴回耳机，点「听清楚了」交棒。末棒从 20 首歌里选 1 至 3 首。命中原曲得 1 分，提交后自动揭晓。唱手可回听自己的干扰曲。',
    '每题猜一个四字成语，两名猜手背屏。第一拍按卡号齐喊，双字卡连着喊。超过 4 名喊手时每题轮换。4–5 人时后两拍各静音一人，6–14 人时各静音两人。每拍喊完可直接抢答，GM 点答对队伍，按第 1、2、3 拍加 4、3、2 分并结束本题。无人抢答则同时写答，答对加 1 分。',
    '每队留 1 人猜，其他队友合画。两队同时画不同的题，只有本队画手的手机显示题目。1 人画管四向，2 人画分上下和左右，3 人画分上下、左、右，4 人各管一向，5–6 人按上下左右循环分配，同向不叠加速度。轻点微调，横竖错开按画弧线。只能喊方向，不能写字。先猜对得 1 分，猜手逐题轮换。',
    '每人控制一个编号把手。每人最多贡献全队推力的 1/N，3 人队每人最多约 33%。同向合推满速，反向抵消，绕盘心推可旋转。按序停靠解锁，绿旗停稳 1 秒。糖浆地面减速，闸门交替放行，见绿灯再过。先送达 3 分，后送达 2 分，同时送达各 3 分。超时完成至少一个任务得 1 分，否则 0 分。',
    '全员同时写，每人用一句话回应两个场景。30 秒内交卷，限 15 字。交齐后匿名展示，每人有 30 秒从其他人的答案里选一句，不能投自己。每票给作者所在队加 1 分，两题累计。',
    '答题人先背屏，锁题转身后，GM 按空格亮出原句 3 秒。原句消失才开始倒念计时，6、7、8 字的日常短句分别有 8、10、12 秒。GM 按空格停表，答对得 3 分，每提前一整秒加 1 分，最多 5 分。',
    '两队同图竞速，每队最多 7 人。每人推手机摇杆开自己的车，朝大屏方向走。黄黑闸门一次过一辆，红灯等前车出闸。进绿旗自动停车，全队最后一辆到达才完赛。先到齐 3 分，后到齐 2 分，同到各 3 分。超时有车到达 1 分，否则 0 分。人数不足时按人数较少的一队派车，多出的玩家下一轮轮换。'
   ][picked])+'</p><button class="selected" data-host="play">'+(mini()?'开始试测':'开始玩')+'</button>'
   body=rulesGuide(picked,mini())+body;
  }
  if(which==='solo'){
   title='个人星榜';
   for(const p of people)if(!stars.has(p.name))stars.set(p.name,0);
   body='<p class="boardNote">个人星榜单独排名。GM 可为精彩表现加星或修正记录，星星不影响红蓝两队的总分。</p>'+
    '<div class="soloadd"><input id="soloName" placeholder="没有带手机？手动加名字" maxlength="10"><button data-host="addName">添加</button></div>'+
    [...stars].sort((a,b)=>b[1]-a[1]).map(([name,n],i,rows)=>'<div class="individual" data-user="'+esc(name)+'"><small>'+(rows.findIndex(row=>row[1]===n)+1)+'</small><b>'+esc(name)+'</b><span>★ '+n+'</span><button data-star="-1" '+(!n?'disabled':'')+'>−</button><button class="selected" data-star="1">＋</button></div>').join('')+
    '<button data-host="ranks">返回队榜</button> <button data-host="clearStars">清空个人榜</button>'
  }
  if(which==='ranks'){
   syncScore();
   title='今晚总榜';body=standings();
  }
  sheet.innerHTML='<div class="modaltop"><h2>'+title+'</h2><button data-host="close">关闭 ✕</button></div>'+body;
  if(which==='manual')previewManual();
  if(!sheet.open){sheet.showModal();if(which==='guests')watchInvite()}
 }
 // Stored scores and drafts may predate the title correction. Keep the original records intact.
 const scoreLabelFor=row=>row.manual?'GM 手动记分':row.rounds?row.rounds+' 轮':'旧记录';
 const scoreTitle=title=>esc(title==='全员一口不同声'?names[keys.indexOf('voices')]:title);
 function standings(){
  const rows=book.entries(), drafts=book.drafts(),[red,blue]=Scorebook.totals(rows);
  const delta=Math.round(Math.abs(red-blue)*10)/10;
  const lead=!rows.length?'还没有结算记录':!delta?'两队打平':(red>blue?'红队':'蓝队')+'领先 '+delta+' 分';
  const last=rows.at(-1);
  const history=rows.slice().reverse().map((r,i)=>{
   const label=scoreLabelFor(r);
   return '<div class="scoreline"><div><small>第 '+(rows.length-i)+' 场　·　'+label+'</small><b>'+scoreTitle(r.title)+'</b></div>'+
    '<span>'+r.raw.join(' : ')+'</span><span><b class="rPlus">红 +'+r.pts[0]+'</b>　<b class="bPlus">蓝 +'+r.pts[1]+'</b></span></div>';
  }).join('');
  const waiting=drafts.slice().reverse().map(row=>{
   const live=row.id===session?.id;
   const unpaired=!Scorebook.canSettle(row);
   const label=unpaired?'待蓝队作答':scoreLabelFor(row);
   const settle=live?'<button data-host="record" class="selected">结算本场</button>':
     '<button class="selected" data-settle="'+esc(row.id)+'">结算</button>';
   return '<div class="scorePending"><span><b>'+scoreTitle(row.title)+'</b>　'+label+'　'+(row.relay?Scorebook.adjust(row.relay.scores,row.manual):row.raw).join(' : ')+'</span><div>'+
     (live?'':'<button data-discard="'+esc(row.id)+'">放弃</button> ')+(unpaired?'':settle)+'</div></div>';
  }).join('');
  return '<div class="rankSummary"><b>'+lead+'　·　已结算 '+rows.length+' 场</b><button data-host="solo">个人榜　/　记星 →</button></div>'+
   '<div class="scorecards"><b class="red">● 红队　'+red+'</b><b class="blue">▲ 蓝队　'+blue+'</b></div>'+
   (last&&last.id===latest?'<p class="boardNote"><b>本场已结算　'+scoreTitle(last.title)+'</b>　'+scoreLabelFor(last)+'　'+last.raw.join(' : ')+'　→　红 +'+last.pts[0]+'　蓝 +'+last.pts[1]+'</p>':'')+
   '<p class="boardHelp">每次结算分 10 分，按本场累计比分分配，平局各 5 分。同款游戏每次结算都累加。</p>'+
   (waiting?'<h3>待结算　<small>接力可回大厅续玩，双方答完后结算</small></h3>'+waiting:'')+
   (history?'<div class="scoreLabels"><span>结算明细</span><span>局内比分</span><span>计入总榜</span></div>'+history+
   '<div class="boardActions"><button data-host="undo">撤销上次结算</button><button data-host="clear">清空队榜</button></div>':'')+
   '<p class="boardHelp">成绩保存在这台设备的当前浏览器。个人星星和试测不计入队榜。</p>';
 }
 function record(replay=false){
  if(!active||pending||trialIds||!session||!syncScore())return false;
  const row=book.settle(session.id);
  if(!row)return false;
  latest=row.id;
  session=null;
  scoreLabel();
  if(replay){startScore();return true}
  $('#record').disabled=true;
  openRanks=true;move('lobby');
  return true;
 }
 document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset,a=d.host||b.id;
  if(a==='manual'&&session&&!trialIds&&!pending&&!replaced)return modal('manual');
  if(a==='saveManual'||a==='settleManual')return saveManual(a==='settleManual');
  if(d.step&&panel==='manual'){
   const input=document.getElementById(d.field);
   input.value=Math.max(0,(input.valueAsNumber||0)+Number(d.step));
   return previewManual();
  }
  if(d.size!==undefined&&current==='lobby'&&!pending){
   size=Number(d.size);localStorage.setItem('gn-headcount',String(size));lobby();return
  }
  if(d.pick){picked=keys.indexOf(d.pick);lobby()}
  if(['rules','guests','ranks','solo'].includes(a))modal(a);
  if(d.star){
   const name=b.closest('.individual').dataset.user;
   stars.set(name,Math.max(0,stars.get(name)+Number(d.star)));saveStars();modal('solo')
  }
  if(a==='addName'){
    const name=$('#soloName').value.trim();if(name&&!stars.has(name)){stars.set(name,0);saveStars();modal('solo')}
  }
  if(a==='clearStars'&&confirm('清空个人榜的名字和星数？')){stars.clear();saveStars();modal('solo')}
  if(a==='copy'){
   const input=$('#roomurl');input.select();
   try{await navigator.clipboard.writeText(input.value);b.textContent='已复制邀请链接'}catch{b.textContent='请复制上方已选中的链接'}
  }
  if(a==='close'){sheet.close();panel=''}
  if(a==='ip'){ipIndex=(ipIndex+1)%room.codes.length;modal('guests');await loadMusic()}
  if(a==='launch'||a==='play'||a==='trial'){const game=keys[picked];
   if(!active||pending||current!=='lobby')return;
   // Local servers can still be running old code while serving the latest files.
   if(game==='convoy'&&!room.cloud&&!room.games?.includes(game)){
    alert('本地服务仍是旧版。请先结算，关闭原启动窗口，重新双击「开始游戏.command」，再扫码入场。');return;
   }
   const practice=a==='trial'||mini();
   if(practice && !['reverse','voices'].includes(game) && online()<2){
    modal('guests');sheet.querySelector('.guests h3').textContent='双人试测 · 请先连接两部手机';return;
   }
   if(game==='song'){
    try{await loadMusic()}catch{alert('曲库暂时无法连接，请稍后重试。其余游戏可以正常开局。');return}
   }
   if(!active||pending||current!=='lobby')return;
   trialIds=practice?people.filter(p=>p.online).slice(0,2).map(p=>p.id):null;
   move(game)}
  if(a==='record')record();
  if(d.settle||d.discard){
   if(d.discard){
    if(!confirm('放弃这场未结算的成绩？'))return;
    book.discard(d.discard);
   }else{
    const row=book.settle(d.settle);if(!row)return;
    latest=row.id;
   }
   header();modal('ranks');
  }
  if(a==='back'){
   const played=syncScore()?.rounds;
   const saved=mod?.checkpoint?.(!!session?.manual);
   if(saved)saved.scores=adjusted(saved.scores);
   if(trialIds||confirm(saved?'比分已保存，红 '+saved.scores[0]+' 蓝 '+saved.scores[1]+'。下次从'+(saved.turn%2?'蓝队':'红队')+'重新出题。返回大厅？':session?.manual?'手动比分已保存，回大厅后可在总榜结算。返回大厅？':played?'返回大厅？已完成的 '+played+' 轮可稍后在总榜结算，未完成的一轮将放弃。':'离开本场？尚未完成双方都参加的一轮。'))move('lobby');
  }
  if(d.team&&current==='lobby'){
   const p=people.find(p=>p.id===d.team),from=people.find(p=>p.id===swapId);
   if(!p)return;
   if(from&&from.team!==p.team){
    swapId=null;
    send({type:'team',id:from.id,team:p.team,swap:p.id});
   }else if(from||people.filter(x=>x.team!==p.team).length>=7){
    swapId=swapId===p.id?null:p.id;
    modal('guests');
   }else send({type:'team',id:p.id,team:1-p.team});
  }
  if(d.out&&confirm('移除这位玩家？'))send({type:'remove',id:d.out});
  if(a==='undo'||a==='clear'){
   if(!confirm(a==='undo'?'从总榜扣回上次结算的分数？':'清空队榜的所有已结算成绩？个人星星和待结算场次会保留。'))return;
   if(a==='undo')book.undo();else book.clear();
   latest=null;header();modal('ranks')
  }
 });
 function connect(){
  ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/room');
  ws.onopen=()=>send({type:'host',token:room.host});
  ws.onmessage=e=>{
   let m=JSON.parse(e.data);
   if(m.type==='ready'){
    // A score may already be saved locally when the lobby switch loses its acknowledgement.
    const destination=pending||current;
    active=true;pending=null;header();move(destination)
   }
   if(m.type==='roster'){people=m.players;header();if(sheet.open&&panel==='guests')modal(panel);if(!pending)mod?.roster?.()}
   if(m.type==='switch'){
    epoch=m.epoch;pending=null;if(m.game==='lobby')trialIds=null;
    if(m.game!==current)openGame(m.game);else mod?.roster?.()
   }
   if(m.type==='input'&&epoch===m.epoch&&!pending){
     mod?.input?.(m.id,m.data);
     if(current==='song'&&m.data?.op==='submit')syncScore();
    }
   if(m.type==='denied')location.reload()
  };
  ws.onclose=e=>{
   active=false;header();
   if(e.code===4001){replaced=true;document.body.innerHTML='<main><h1>房主已在另一页打开</h1><p>只保留一个房主页，刷新可以重新接管。</p></main>';return}
   people=people.map(p=>({...p,online:false}));mod?.roster?.();if(!replaced)setTimeout(connect,1400)
  }
 }
 $('#brand').innerHTML=logo();$('#guests').disabled=true;lobby();
 fetch('/setup').then(r=>r.json()).then(async r=>{room=r;
  // Cold storage signing must not hold up the room or the other games.
  if(room.cloud){
   lobby();connect();
   loadMusic().then(()=>{if(current==='lobby')lobby()}).catch(()=>{const link=stage.querySelector('a[href="ready.html"]');if(link)link.textContent='曲库连接失败 · 重试 ↗'});
  }else{await loadMusic();lobby();connect()}}).catch(()=>$('#connect').textContent='请重启房间服务后刷新');
 // Flush verdicts and undos after game handlers. The timer also catches
 // automatic deadlines; an explicit settlement always reads the live game.
 document.addEventListener('click',syncScore);
 window.addEventListener('pagehide',syncScore);
 setInterval(syncScore,180);
 return {testMedia:()=>room?.testMedia===true,adjusted,syncScore,bankSet:()=>record(true),headcount:()=>size||null,refresh:loadMusic,players:lineup,trial:()=>!!trialIds,send:toParty,esc,catalog:()=>library.map(({url,...m})=>m),url:id=>library.find(t=>t.id===id)?.url}
})();
