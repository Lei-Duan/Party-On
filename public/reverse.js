const reverseGame=(()=>{
 let tab=0,trial=false,duo=[];
 const render=()=>{if(tab===3)document.querySelector('#stage').innerHTML=reverseView()};
const rewindDecks = [
  {secs:8, lines:[
    '今天吃什么呀','明天不用上班','我想喝杯奶茶','周末一起吃饭',
    '出门记得带伞','晚上早点回家','你先坐下休息','我在门口等你',
    '一起去看电影','今天阳光真好','窗外开始下雪','来杯热巧克力',
    '早餐吃个鸡蛋','让我再睡会儿','帮我开下窗户','手机放在桌上',
    '先洗手再吃饭','这碗面有点辣','我们换个座位','你要不要喝水',
    '今晚一起唱歌','我去买点水果','客厅有只小猫','你的外套在哪',
    '给我留块蛋糕','我来帮你拍照','天冷多穿一件','我们下次再见',
    '礼物放在树下','等会一起拆吧','大家圣诞快乐','圣诞老人来了',
    '我想养只小猫','我要一杯果汁','小狗在门口叫','我们出去走走',
    '记得随手关灯','你想坐在哪里','这里风景真美','我来收拾桌子'
  ]},
  {secs:10, lines:[
    '今天晚上吃火锅','我在楼下等你呢','明天一起去爬山','冰箱里有西瓜吗',
    '我想吃个冰淇淋','我们一起去散步','这家小店真不错','谁来帮我开下门',
    '你把钥匙放哪了','周末我们去野餐','奶茶要不要加冰','小猫躲在沙发下',
    '我把闹钟关掉了','你先喝口热水吧','外面好像下雨了','我的手机没电了',
    '蛋糕上有颗草莓','厨房里有股香味','我们一起包饺子','快来帮我吹蜡烛',
    '你今天几点下班','我想坐在窗户边','新买的鞋很舒服','你先选个好位置',
    '小狗喜欢晒太阳','我们明天再出发','把门口的灯打开','我给你带了礼物',
    '请把纸巾递给我','今天是个好日子','今晚月亮特别圆','饭后记得刷牙哦',
    '你的帽子真好看','公园里开满了花','这张照片拍得好','我刚洗完热水澡',
    '圣诞树上挂彩灯','大家一起拍张照','还有谁想吃烤肉','我们下楼拿外卖'
  ]},
  {secs:12, lines:[
    '今天晚上不用加班','我想去海边看日出','吃完晚饭再看电视','我们周末去逛超市',
    '我的钥匙放在门口','帮我拿双干净筷子','冰箱里面有瓶牛奶','这家餐厅味道不错',
    '明天早上记得叫我','这杯咖啡有点太甜','我们一起去买年货','阳台上有一盆鲜花',
    '你想听哪一首歌呀','小朋友在公园玩耍','生日快乐天天开心','这件毛衣是我买的',
    '今天出门忘记带伞','我们坐地铁去机场','你的背包在椅子上','晚上回家注意安全',
    '圣诞礼物藏在哪里','我想再吃一块披萨','下个路口向左拐弯','我们去楼下买早餐',
    '今天天气适合跑步','桌上还有一盘水果','这双鞋子有点太小','我去厨房帮你洗碗',
    '外面正在下大雪呢','你来帮我挑个颜色','快来看看这张照片','大家一起举杯庆祝'
  ]}
];
const promptCount=rewindDecks.reduce((n,d)=>n+d.lines.length/2,0);
const previewMs=3000;
let turns=6;
function dealRewind(single=false){
  const perTeam=single?3:turns;
  return rewindDecks.flatMap((deck,tier)=>{
    const size=2*Math.ceil((perTeam-tier)/3);
    const picked=[];
    while(picked.length<size*2){
      if(!deck.stack?.length){
        // A smaller party can exhaust a tier in the middle of a match.
        // Keep its just-used cards at the bottom of the next shuffled stack.
        const pool=deck.lines.filter(line=>!picked.includes(line));
        for(let i=pool.length-1;i>0;i--){
          const j=Math.floor(Math.random()*(i+1));
          [pool[i],pool[j]]=[pool[j],pool[i]];
        }
        deck.stack=[...picked,...pool];
      }
      picked.push(deck.stack.pop());
    }
    return Array.from({length:size},(_,i)=>({
      team:single?0:i%2, words:picked.slice(i*2,i*2+2), secs:deck.secs
    }));
  });
}
let rounds=dealRewind();
function configure(){
 trial=typeof Party!=='undefined'&&!!Party.trial?.();
 const total=typeof Party!=='undefined'&&Party.headcount?.();
 const online=typeof Party!=='undefined'&&Party.players?.().filter(p=>p.online).length;
 const next=trial?3:total?Math.max(3,Math.ceil(total/2)):online>10?Math.ceil(online/2):6;
 if(!rounds.length||trial||turns!==next){
   turns=next;
   rounds=dealRewind(trial);
 }
 if(!trial)return;
 const people=Party.players();
 duo=[0,1].map(i=>people[i]?Party.esc(people[i].name):'玩家 '+(i+1));
}
let ledger=[],phase='ready',selectedWord=0,nowJudge=0,zeroTime=0,remain=0,handle=0;
const judge=(s,ok)=>ok?3+Math.min(2,Math.max(0,Math.floor(s/1000))):0;
const pts=(rows=ledger)=>[0,1].map(t=>rows.filter(l=>l.team===t).reduce((s,r)=>s+r.score,0));
function standing(){
 if(tab!==3||trial)return null;
 // Derive from the current ledger so undoing a blue verdict rolls back the entire pair.
 const count=Math.floor(ledger.length/2);
 return {rounds:count,raw:pts(ledger.slice(0,count*2)),pending:ledger.length%2===1};
}
const person=()=>trial?duo[(ledger.length+1)%2]:nowJudge?'指定裁判':'GM';
const rev=s=>[...s].reverse().join('');
const activeRound=()=>rounds[ledger.length];
// Truncate to the same second boundary used for speed points.
const timerValue=(ms=remain)=> ms>0&&ms<10?'&lt;0.01':(Math.floor(ms/10)/100).toFixed(2);
const judgeBtn=(a,t,cl='')=>'<button class="'+cl+'" data-a="'+a+'">'+t+'</button>';
function reverseView(){
 const raw=pts(),sc=typeof Party==='undefined'?raw:Party.adjusted?.(raw)??raw;
 const cur=activeRound(),last=ledger.at(-1),history=ledger.map((r,i)=>'<div class="historyrow"><b>'+(trial?'第 '+(i+1)+' 题':((i%2)?'▲ 蓝':'● 红')+' '+(1+Math.floor(i/2)))+'</b><span>'+r.word+'</span><span>'+(r.manual?'人工补判':r.answered?'余 '+timerValue(r.remain)+' 秒':'超时')+'</span><span>'+(r.score?'答对　3 + '+(r.score-3):'未得分')+'</span><b>+'+r.score+'</b></div>').reverse().join('');
 let panel='';
 if(trial&&!cur){
  panel='<h2>六句完成　·　共得 '+sc[0]+' 分</h2><p>两人各答三句，每句最高 5 分。本次试玩满分 30 分。</p>'+judgeBtn('restart','再来一场','selected')+' '+judgeBtn('undo','撤销上一判');
 }else if(!cur){panel='<h2>'+(sc[0]===sc[1]?'平局':(sc[0]>sc[1]?'红队':'蓝队')+'获胜')+'</h2><p>红蓝已完成 '+standing().rounds+' 轮。点右上角「结算」，本场按累计比分分 10 分。</p>'+judgeBtn('restart','结算并再来一场','selected')+' '+judgeBtn('undo','撤销上一判')}
 else {
 let word=cur.words[selectedWord],team=trial?duo[ledger.length%2]:cur.team?'蓝队':'红队';
 let header='<div class="linehead"><b>'+team+'出战　·　第 '+(trial?ledger.length+1:Math.floor(ledger.length/2)+1)+' / '+(trial?6:turns)+' 棒</b><span>'+person()+' 停表　·　倒念 '+cur.secs+' 秒</span></div>';
 if(phase==='ready')panel=header+'<div class="warm"><small>第 '+(ledger.length+1)+' 题　/　共 '+rounds.length+' 题　·　'+[...word].length+' 字句　·　题库 '+promptCount+' 题</small><h2>请'+team+(trial?' ':'答题人')+'先背对屏幕</h2><p>'+(trial?person()+' 担任裁判，':'对方')+'从两句话里选一句。锁题后，答题人再转身。</p><div class="goBtns">'+judgeBtn('expose','已背屏，开始选题','selected')+(trial?'':judgeBtn('toggleJudge','换成'+(nowJudge?' GM':'指定裁判')))+'</div></div>';
 if(phase==='choose')panel=header+'<div class="warm"><small>'+(trial?'裁判':'对方')+'选句　·　答题者继续背屏</small><div class="wordchoices">'+cur.words.map((w,j)=>nav(j,w,j===selectedWord,'word')).join('')+'</div><p>锁题后再请答题人转身。看原句 3 秒，原句消失后再倒念。</p><div class="goBtns">'+judgeBtn('hideWord','锁题，等候开始','selected')+judgeBtn('cover','隐藏选项')+'</div></div>';
 if(phase==='armed')panel=header+'<div class="warm"><h2>请答题人转身看屏幕</h2><p>准备好再按空格亮题。先看原句 3 秒，随后有 '+cur.secs+' 秒倒着念。</p>'+judgeBtn('go','已转身，亮题 3 秒','selected')+' '+judgeBtn('cancel','重新选题')+'</div>';
 if(phase==='preview'||phase==='running'){
  const viewing=phase==='preview';
  panel=header+'<div class="warm rewindClock '+phase+'"><div class="rewindPhase"><b>'+(viewing?'① 看原句':'② 倒着念')+'</b><strong id="clockNum">'+(viewing?'3':cur.secs+'.00')+'</strong><span>秒</span></div><h2 id="reveal">'+(viewing?word:'请倒着念！')+'</h2><div class="timebar"><i id="ratio"></i></div><button id="stopper" data-a="stop" class="stop" '+(viewing?'disabled>记住这句话，先别念':'>说完立即停表　/　空格')+'</button></div>';
 }
 if(phase==='rule')panel=header+'<div class="warm"><b>'+(remain>0?'停表剩余 '+timerValue()+' 秒　·　答对可加 '+judge(remain,true)+' 分':'计时结束　·　等裁判确认')+'</b><div class="rewindAnswer"><div><small>原句</small><strong>'+word+'</strong></div><div><small>倒念</small><strong>'+rev(word)+'</strong></div></div><p>'+(remain>0?'计时已经冻结。听清后再判，判定所用时间不影响加分。':'如选手在截止前已经说完但裁判没按到，可补给 3 分，不追补速度分。')+'</p><div class="goBtns">'+judgeBtn('correct',remain>0?'按时答对　+'+judge(remain,true):'补判按时答对　+3','selected')+judgeBtn('wrong','答错或超时　+0')+judgeBtn('retry','争议换题')+'</div></div>'
 }
 return '<div class="rewindPage">'+lead('嘴巴倒带机',trial?'双人试玩，轮流倒念和判分。两人共答六句，分数合计。':'从最后一个字念回第一个字。两队各答 '+turns+' 句，已完成 '+Math.floor(ledger.length/2)+' 轮。GM 或指定裁判负责停表、判分。')+
 '<div class="scorecards"><b class="red">●　红队　'+sc[0]+' 分</b><b class="blue">'+(trial?'蓝队空位　·　跳过':'▲　蓝队　'+sc[1]+' 分')+'</b></div><div class="broadcast timerboard">'+panel+'</div>'+
 (last&&cur?'<div class="recent"><span>上一棒　'+(trial?duo[(ledger.length-1)%2]:last.team?'蓝队':'红队')+'　'+last.word+'　+ '+last.score+' 分</span>'+(phase==='ready'?judgeBtn('undo','撤销上一判'):'')+'</div>':'')+
 context('计分例子','答对 3 分，提前每满 1 秒再加 1 分，最多加 2 分。还剩 2.40 秒答对得 5 分，剩 1.25 秒得 4 分，剩 0.90 秒得 3 分。答错或超时 0 分。')+
 list(trial?[['一人选题，一人倒念','裁判在大屏选题。答题人说完最后一个字后，裁判按空格停表，再核对倒序答案。'],['每句轮换','两人交替作答，每人挑战 6、7、8 字句各一次。'],['合计得分','两人合计最高 30 分，试玩成绩只在本场显示。']]:[['先停表，后判分','以最后一个字念完为准。按空格或点停表，显示倒序答案，计时冻结。GM 可换一位朋友执裁，在大屏使用同一套按键。'],['越往后越难','统一看原句 3 秒。原句消失后，6、7、8 字句分别有 8、10、12 秒倒念。逐字倒念，同音算对。'],['统一计分','红蓝各答一句算一轮。只计算双方都答过的轮次，点右上角「结算」，本场按累计比分分 10 分。']])+(ledger.length?sub('判分记录','最新一棒在上方。')+history:'')+'</div>'
}
function advanceClock(ts){
 if(!['preview','running'].includes(phase))return;
 // zeroTime is the answer deadline's origin. Preview never spends answer time.
 const dt=ts-zeroTime,cur=activeRound();
 if(dt<0){
   $('#clockNum').textContent=Math.ceil(-dt/1000);
   $('#ratio').style.width=(-dt/previewMs*100)+'%';
   return;
 }
 if(phase==='preview'){phase='running';render()}
 remain=Math.max(0,cur.secs*1000-dt);
 if(remain===0){checkTime();return}
 $('#clockNum').textContent=timerValue().replace('&lt;', '<');
 $('#ratio').style.width=remain/(cur.secs*10)+'%';
}
function pulse(){advanceClock(performance.now());if(phase==='running'||phase==='preview')handle=requestAnimationFrame(pulse)}
function checkTime(){
 if(phase!=='running')return;
 remain=Math.max(0,activeRound().secs*1000-(performance.now()-zeroTime));phase='rule';cancelAnimationFrame(handle);render()
}
function callRef(action,i){
 if(action==='expose'&&phase==='ready')phase='choose';
 if(action==='cover'&&phase==='choose')phase='ready';
 if(action==='word'&&phase==='choose')selectedWord=i;
 if(action==='toggleJudge'&&phase==='ready')nowJudge=1-nowJudge;
 if(action==='hideWord'&&phase==='choose')phase='armed';
 if(action==='cancel'&&phase==='armed')phase='ready';
 if(action==='go'&&phase==='armed'){phase='preview';remain=0;render();zeroTime=performance.now()+previewMs;pulse();return}
 if(action==='stop'){checkTime();return}
 if(action==='retry'&&phase==='rule'){selectedWord=1-selectedWord;phase='armed'}
 if(action==='correct'||action==='wrong'){
 if(phase!=='rule')return;
 const cur=activeRound();let pass=action==='correct';ledger.push({team:cur.team,word:cur.words[selectedWord],score:judge(remain,pass),answered:remain>0,remain,manual:pass&&!remain});selectedWord=0;phase='ready'
 }
 if(action==='undo'&&phase==='ready'&&ledger.length){let prev=ledger.pop();remain=prev.remain;selectedWord=activeRound().words.indexOf(prev.word);phase='rule'}
 if(action==='restart'&&!activeRound()){
   if(!trial&&typeof Party!=='undefined'&&Party.bankSet?.()===false)return;
   phase='ready';ledger=[];selectedWord=0;rounds=dealRewind(trial)
 }
 render();
}
document.addEventListener('visibilitychange',()=>{
 // Reconfirm that the answering player is facing away before restoring the two choices.
 if(tab===3 && document.hidden && phase==='choose')callRef('cover');
});
document.addEventListener('keydown',e=>{
 if(tab!==3||e.code!=='Space'||e.repeat||document.querySelector('dialog[open]'))return;
 if(phase==='armed'||phase==='preview'||phase==='running'){e.preventDefault();if(phase==='armed')callRef('go');else if(phase==='running')checkTime()}
});

document.addEventListener('click',e=>{
 if(tab!==3)return;
 const b=e.target.closest('#stage [data-a]');
 if(b&&e.detail>1&&['correct','wrong','retry','undo'].includes(b.dataset.a))return;
 if(b)callRef(b.dataset.a,Number(b.dataset.i))
});
return {html:()=>{tab=3;configure();return reverseView()},leave:()=>{tab=0;cancelAnimationFrame(handle);phase='ready';ledger=[];rounds=[];selectedWord=0},standing,refreshScore:render,liveScore:()=>pts(),result:()=>activeRound()?null:pts()};
})();
