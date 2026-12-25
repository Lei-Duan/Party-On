const scenesGame=(()=>{
 const prompts=[
  ['第一次见家长，你喊叔叔叫了爸','给老板发语音，结尾说了句爱你'],
  ['婚礼上新郎掏出一张空白誓词','年会老板发的红包里只有一张贺卡'],
  ['你刚进电梯，超重警报响了','你刚拿起麦克风，音响就断电了'],
  ['健身教练问你怎么只来了三次','火锅店老板问你怎么今天又来了'],
  ['圣诞老人卡在烟囱里让你推一把','同事卡在转正答辩上向你使眼色'],
  ['牙医让你把嘴再张大一点','老板说加薪幅度你尽管开口'],
  ['相亲对象说自己比较慢热','电热毯插了一晚还是冰的'],
  ['鸽子叼走了你刚买的三明治','同事把你的方案改成了他的名字'],
  ['求婚时戒指滚进下水道','抽到头奖，兑奖券掉进了火锅'],
  ['开会打呼噜，老板问你什么意见','看魔术睡着了，醒来你在箱子里'],
  ['猫坐在键盘上发出一封辞职信','领导坐在你工位上看完了求职简历'],
  ['第一次跳伞，教练让你先走','第一次约会，对方递来一本天价菜单'],
  ['扫地机器人钻进电梯下楼了','老板刚说要团建，实习生就消失了'],
  ['出租车司机把导航递给了你','登山群里就你一个人带了指南针'],
  ['对象问你为什么留着前任照片','妈妈问你为什么留着小学零分试卷'],
  ['许愿池把你扔的硬币弹了回来','老板把你的辞职信批成了请假条'],
  ['奶茶店员问你今天要几分甜','拍结婚照时摄影师让你再笑甜一点'],
  ['体重秤第一次显示了三位数','你妈第一次看见了你的外卖年账单'],
  ['一桌人等你唱生日歌，你忘了寿星名字','全公司等你汇报，投屏上只有纸牌游戏'],
  ['猫把圣诞树推倒后盯着你','你碰倒了别人摆了三天的多米诺骨牌'],
  ['婚礼捧花飞来，男友一个闪身躲开','守门员闪身躲开了最后一球'],
  ['导师在群里问你论文到哪了','外卖员在楼下问你人到哪了'],
  ['对象说今晚想躺在床上看星星','楼上装修师傅把你家天花板打穿了'],
  ['早上第八个闹钟又响了','房东站在门口催你搬家'],
  ['潜水时一条鲨鱼朝你游来','请病假去逛街，老板朝你走来'],
  ['烤箱里传来一声巨响','冥想课上老师让你听听内心的声音'],
  ['穿着恐龙服走错了婚礼宴会厅','穿着西装被拉进了睡衣派对'],
  ['摩天轮卡在最高点，朋友说他恐高','刚升职，老板让你一个人管五个部门'],
  ['对象问你为什么三天没回消息','客服问你新手机怎么又要退货'],
  ['走红毯第一步，鞋跟飞了','跑马拉松第一步，鞋底留下了'],
  ['洗衣机把你的毛衣洗成了童装','财务把你的年终奖只发了零头'],
  ['圣诞老人问你今年乖不乖','牙医问你是不是每天都用牙线'],
  ['老师让你解释两份作业为什么一模一样','相亲时你和服务员撞衫了'],
  ['生日蛋糕上少插了十根蜡烛','刷脸进小区，美颜相机忘了关'],
  ['你包的饺子一下锅就露馅了','你拉的惊喜群里多了寿星本人'],
  ['冰箱里最后一块蛋糕没了','上厕所错过了年会抽奖，大奖被重抽了'],
  ['你烤的曲奇把瓷盘砸裂了','朋友装修新房，问你地砖怎么选'],
  ['火锅里捞出一只假睫毛','寿星吹蜡烛吹飞了假刘海'],
  ['你刚在群里说完八卦，正主进群了','厨房里的高压锅开始疯狂冒气'],
  ['朋友说只带一个人来，结果开来一辆大巴','你切开一个号称无籽的西瓜'],
  ['第一次给对象煎爱心蛋，煎出了地图','幼儿园老师举起你画的全家福'],
  ['你去吃自助餐，自带了一条松紧裤','朋友问你为什么要去前任的婚宴'],
  ['朋友问他的新发型像不像明星','烤鱼焦成了炭，你说这叫黑松露'],
  ['你在家族群发了个一分钱红包','朋友问圣诞袜里怎么只有一粒米'],
  ['奶奶往你碗里夹了第八只鸡腿','阿姨拉你进了第八个相亲群'],
  ['你家鹦鹉突然喊出前任的名字','婚礼司仪把新郎的名字念成了伴郎'],
  ['一桌人看你往咖啡里加辣椒油','朋友看你把前任拉进了相亲群'],
  ['露营两小时，帐篷还是一摊布','朋友问你暗恋三年有什么进展'],
  ['楼上邻居问你为什么抱着架子鼓来敲门','朋友问你为什么送他家小孩一把唢呐'],
  ['圣诞交换礼物抽回了自己送的锅','遛狗走了两公里又回到同一棵树下'],
  ['朋友拿游标卡尺量烤鸭片的厚度','对象逐条翻看你三年前的朋友圈'],
  ['过年亲戚问什么时候能带个人回来','门口的狗叼着牵引绳盯着你'],
  ['朋友家客厅的绿植已经挡住了门','你点的牛肉面端上来全是香菜'],
  ['朋友问你为什么戴墨镜来参加前任婚礼','做饭切洋葱时你突然关了直播'],
  ['抢完一毛钱红包才看清是婚礼请柬','免费试吃一口，店员递来三年合约'],
  ['家里的猫把你挤到了床沿','朋友发来合照，只剩你半张脸'],
  ['朋友第一次做饭就端上了灭火器','相亲对象刚坐下就掏出户口本'],
  ['你爸举着自拍杆追着海鸥跑','教练拎着体重秤追着你跑'],
  ['你点的微辣让全桌人开始流泪','朋友婚礼上突然念起你们的聊天记录'],
  ['朋友带着三个空饭盒来你家拜年','猫每天准点蹲在自动喂食器前'],
  ['你刚说戒糖就被拍到抱着奶茶','你刚说放下了就去接前任下班'],
  ['开视频会忘关小猪滤镜，老板喊你发言','相亲对象说你和桌上这只烤乳猪很像'],
  ['老板让你展示一下核心竞争力','健身教练让你再撑一分钟平板支撑'],
  ['你投屏时弹出同事吐槽老板的消息','鹦鹉当着客人的面学你骂人'],
  ['老师让你上台讲最后一道大题','魔术师让你解释鸽子去哪了'],
  ['打印机一口气吐出三百张请假条','第一次给两个人做饭，煮了三锅米'],
  ['公司团建抽到和老板绑腿跑','遛狗时草丛里蹿出一只松鼠'],
  ['面试官问你能给团队带来什么','空手去朋友家蹭年夜饭被堵在门口'],
  ['监考老师走到你身后叹了口气','理发师剪完突然给你戴上帽子'],
  ['毕业答辩翻到最后一页是菜谱','求婚时掏出来一张外卖优惠券'],
  ['老师问你为什么交了张白卷','朋友掀开蒸笼，里面一个包子都没有'],
  ['语音助手把你的梦话发进了工作群','昨晚你给暗恋对象打了四十分钟电话'],
  ['新手机刷脸解锁认出了你爸','宠物店员一眼看出哪条狗是你养的'],
  ['电脑提示还要更新九十九小时','餐厅叫号显示前面还有两百桌'],
  ['导航让你在湖中央掉头','朋友说会游泳却穿了三个泳圈'],
  ['行李箱转了五圈都没人认领','相亲角你妈举着你的照片晒太阳'],
  ['爬了五小时到山顶，只看见一片雾','花高价买的演唱会票正对一根柱子'],
  ['海景房要趴在马桶上才能看见海','朋友请吃和牛，放大镜也一起上桌了'],
  ['动物园的猴子举起手机反过来拍你','第一次见家长，对方掏出了放大镜'],
  ['孔雀对着你的花衬衫开屏了','广场舞领队突然向你发起斗舞'],
  ['你教了半年的狗只会装死','室友一听要洗碗就倒在沙发上'],
  ['长颈鹿一口叼走了你的假发','理发师说修一点，推子却没装卡尺'],
  ['你学会了隐身术，衣服却还在','捉迷藏时你两只脚露在窗帘外'],
  ['你刚学会读心术就被叫去开部门会','误入了全家人背着你建的小群'],
  ['你穿越回了昨天闹钟刚响的那一刻','刚洗完的碗被室友拿去泡面了'],
  ['你召唤的神龙只有一根筷子长','网购的豪华沙发被塞进了信箱']
 ];
 const makeupSeconds=20;
 const colors=['● 红队','▲ 蓝队'];
 const esc=x=>Party.esc(x);
 let deck=[],previous;
 let root,phase,round,pair,players,answers,order,votes,score,tally,deadline,timer,valid,trial;
 const now=()=>performance.now();
 const online=id=>Party.players().some(p=>p.id===id&&p.online);
 const name=p=>esc(p.name)+(online(p.id)?'':'（离线）');
 const label=p=>String.fromCharCode(65+order.indexOf(p));
 // Keep the shuffled order and author identity on the host. Local indices skip
 // the voter's own seat, even when two different players wrote identical text.
 const optionsFor=id=>order.filter(p=>p.id!==id);
 // A disconnected seat remains on the roster. Only an explicit removal
 // releases a pending action. Preserve accepted entries and the ballot order.
 const inRoom=id=>Party.players().some(p=>p.id===id);
 const writers=()=>players.filter(p=>answers.has(p.id)||inRoom(p.id));
 const eligible=()=>players.filter(p=>(votes.has(p.id)||inRoom(p.id))&&optionsFor(p.id).length>0);
 function advance(ackId){
  if((phase==='write'||phase==='missing')&&answers.size===writers().length)return ballot();
  if(phase==='vote'&&votes.size===eligible().length)return reveal();
  render(ackId);
 }
 function seat(){
  players=Party.players().filter(p=>p.online).map(({id,name,team})=>({id,name,team}));
  valid=trial?players.length===2:[0,1].every(t=>{
   const n=players.filter(p=>p.team===t).length;
   return n>=2&&n<=7;
  });
 }
 function prepare(){
  phase='ready';pair=null;answers=new Map();votes=new Map();order=[];tally=new Map();deadline=0;
  seat();render();
 }
 function timed(next,seconds){
  phase=next;deadline=now()+seconds*1000;render();
 }
 function ballot(){
  order=players.filter(p=>answers.has(p.id));
  if(!eligible().length){reveal();return}
  for(let i=order.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1));
   [order[i],order[j]]=[order[j],order[i]];
  }
  timed('vote',30);
 }
 function reveal(){
  phase='reveal';deadline=0;
  for(const author of votes.values()){
   tally.set(author.id,(tally.get(author.id)||0)+1);
   score[author.team]++;
  }
  Party.syncScore?.();
  render();
 }
 function tick(){
  if(!root||!deadline)return;
  const left=deadline-now();
  if(left<=0){
   if(phase==='vote')reveal();
   else{phase='missing';deadline=0;render()}
   return;
  }
  root.querySelector('.sc-time').textContent=Math.ceil(left/1000)+' 秒';
 }
 function input(id,data){
  if(!root||data?.round!==round||!online(id)||!players.some(p=>p.id===id))return;
  // Enforce the deadline even when the host tab throttles interval callbacks.
  if(deadline&&now()>=deadline){tick();return}
  if(phase==='write'&&data.action==='write'&&typeof data.text==='string'){
   const line=data.text.trim();
   if(!line||Array.from(line).length>15||/[\r\n\u0000-\u001f\u2028\u2029]/u.test(line))return;
   answers.set(id,line);
   advance(id);
  }else if(phase==='vote'&&data.action==='vote'&&!votes.has(id)){
   const author=Number.isInteger(data.index)&&optionsFor(id)[data.index];
   if(!author)return;
   votes.set(id,author);
   advance(id);
  }
 }
 function send(p){
  if(!players.some(seat=>seat.id===p.id))return Party.send(p.id,{phase:'ready',round,trial,role:'guest',pair:null,ms:0});
  const card={phase,round,trial,role:phase==='vote'?'judge':'writer',pair,ms:Math.max(0,deadline-now())};
  if(phase==='vote'||phase==='reveal'){
   const list=phase==='vote'?optionsFor(p.id):order;
   card.options=list.map(a=>answers.get(a.id));
   card.labels=list.map(label);
   if(phase==='vote'&&votes.has(p.id))card.locked=list.indexOf(votes.get(p.id));
   if(phase==='reveal'){
    card.results=list.map(a=>({team:a.team,count:tally.get(a.id)||0,by:a.name}));
    card.score=Party.adjusted?.(score)??score.slice();
   }
  }else card.mine=answers.get(p.id)||'';
  Party.send(p.id,card);
 }
 const button=(key,text,primary=false)=>'<button data-scenes="'+key+'" class="'+(primary?'selected':'')+'">'+text+'</button>';
 function grid(){
  if(phase==='vote'||phase==='reveal'){
   if(!order.length)return '<p>无人交卷，本题 0 票。</p>';
   return order.map(p=>'<div class="sc-box"><b>'+label(p)+'</b><strong>'+esc(answers.get(p.id))+'</strong>'+
    (phase==='reveal'?'<div class="sc-by">'+esc(p.name)+' <b class="'+(p.team?'blue':'red')+'">'+(trial?'':colors[p.team]+'　')+(tally.get(p.id)||0)+' 票</b></div>':'')+'</div>').join('');
  }
  return writers().map(p=>'<div class="sc-box"><b class="'+(p.team?'blue':'red')+'">'+(trial?'试玩':colors[p.team])+'</b>'+
   '<strong>'+name(p)+'</strong>'+(phase==='ready'?'':answers.has(p.id)?'<span class="sc-done">✓ 已交卷</span>':'<span>待交卷</span>')+'</div>').join('');
 }
 function render(ackId){
  const shown=Party.adjusted?.(score)??score;
  const ready=phase==='ready',final=phase==='reveal'&&round===2;
  const title={ready:'全员创作',write:'已交卷 '+answers.size+' / '+writers().length,missing:'交卷时间到',vote:'匿名投票 '+votes.size+' / '+eligible().length,reveal:final?'两题结束':'本题揭晓'}[phase];
  let note='',controls='';
  if(ready){
   note=valid?'每人写一句，同时回应两个场景。交齐后从其他 '+(players.length-1)+' 句中选出最妙的一句。':'需要 4–14 人在线，红蓝各 2–7 人。请从右上角加入房间，或回大厅调整分队。';
   if(trial&&!valid)note='请等待两位队员上线。';
   if(valid)controls=button('start','出题　·　开始 30 秒',true);
  }else if(phase==='write'){
   note='每人限 15 字，交齐前可以修改。全员交卷后自动开始匿名投票。';
  }else if(phase==='missing'){
   note='已收 '+answers.size+' / '+writers().length+' 份。可加时补交，未交卷的人也能投票。';
   controls=button('extend','补交 '+makeupSeconds+' 秒',true)+button('skip',answers.size?'按现有答案投票':'跳过本题');
  }else if(phase==='vote'){
   note='每人选一句，不能投自己。投出即锁定，全员投完立即揭晓。';
   if(eligible().some(p=>!online(p.id)&&!votes.has(p.id)))controls=button('extend','有人离线　·　加时 10 秒');
  }else{
   note=final?(shown[0]===shown[1]?'两队平局':(shown[0]>shown[1]?'红队':'蓝队')+'获胜')+'。点右上角「结束并入榜」。':'每票给作者所在队加 1 分。可以点右上角「结束并入榜」，或继续下一题。';
   if(trial)note=final?'双人试玩结束，不计总榜。':'下一题继续各写一句，互相投票。';
   if(!final)controls=button('next','下一题',true);
  }
  const total=trial?'双人试玩　不计总榜':'累计　红 '+shown[0]+'　:　'+shown[1]+' 蓝';
  root.innerHTML='<div class="sc-top"><h1>一句话救两个场</h1><strong>'+total+'</strong></div>'+
   '<div class="broadcast"><div class="linehead"><h2>第 '+round+' / 2 题　·　'+title+'</h2><strong class="sc-time"></strong></div>'+
   (pair?'<div class="sc-prompts">'+pair.map((s,i)=>'<div><b>场景 '+(i+1)+'</b>'+esc(s)+'</div>').join('')+'</div>':'')+
   (valid?'<div class="sc-grid">'+grid()+'</div>':'')+
   '</div><div class="sc-foot"><p>'+note+'</p>'+controls+'</div>';
  if(deadline)root.querySelector('.sc-time').textContent=Math.ceil(Math.max(0,deadline-now())/1000)+' 秒';
  // Within one phase only the acting phone changed. A full broadcast per vote
  // can drop the following ballot when fourteen fast players hit the room limit.
  Party.players().filter(p=>p.online && (ackId==null||ackId===p.id)).forEach(send);
 }
 function click(e){
  const action=e.target.closest('[data-scenes]')?.dataset.scenes;
  if(!action||!root)return;
  if(deadline&&now()>=deadline){tick();return}
  if(action==='start'&&phase==='ready'&&valid){
   // Keep unused prompts between matches on the same host page.
   if(!deck.length)deck=prompts.slice();
   let index=Math.floor(Math.random()*deck.length);
   if(deck[index]===previous)index=(index+1)%deck.length;
   previous=pair=deck.splice(index,1)[0];
   timed('write',30);
  }else if(action==='next'&&phase==='reveal'&&round===1){
   round++;prepare();
  }else if(action==='extend'&&phase==='missing')timed('write',makeupSeconds);
  else if(action==='extend'&&phase==='vote'){deadline+=10000;render()}
  else if(action==='skip'&&phase==='missing')ballot();
 }
 function leave(){
  clearInterval(timer);if(root)root.onclick=null;
  root=phase=pair=players=answers=order=score=tally=votes=null;deadline=0;
 }
 return {
  html:()=>'<section id="scenes-board"></section>',
  start(){leave();trial=!!Party.trial?.();root=document.getElementById('scenes-board');root.onclick=click;round=1;score=[0,0];prepare();timer=setInterval(tick,150)},
  roster(){if(!root)return;if(phase==='ready')seat();advance()},
  leave,input,refreshScore:render,
  standing:()=>!root||trial?null:{rounds:phase==='reveal'?round:round-1,early:phase!=='reveal'||round<2,raw:score.slice()},
  result:()=>phase==='reveal'&&round===2?score.slice():null
 };
})();
