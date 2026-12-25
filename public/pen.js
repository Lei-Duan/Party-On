const penGame = (() => {
  const directions=['↑ 向上','↓ 向下','← 向左','→ 向右']
  // Draw two different objects from the same difficulty band. Never send
  // the other side's answer, even to artists or during a reconnect.
  const bands=[
    '太阳 月亮 笑脸 爱心 气球 小鱼 苹果 水杯 雨伞 山峰',
    '帽子 房子 云朵 蘑菇 鸭子 拐杖 眼镜 手套 风筝 雪人',
    '蝴蝶 圣诞树 蜗牛 王冠 五角星 帆船 冰淇淋 手提包 甜甜圈 钥匙'
  ]
  let root,timer,phase,round,turn=0,lanes,decks,answers,scores,votes
  let remaining,last,paused,reason,trained,trial
  const playing=()=>phase==='draw'||phase==='practice'
  const find=id=>Party.players().find(p=>p.id===id)
  const onTeam=t=>Party.players().filter(p=>p.online&&p.team===t)
  const team=t=>t===0?'红队':'蓝队'
  const button=(action,label,disabled=false)=>
    '<button data-pen="'+action+'" '+(disabled?'disabled':'')+'>'+label+'</button>'
  function shuffle(items){
    for(let i=items.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1))
      ;[items[i],items[j]]=[items[j],items[i]]
    }
    return items
  }
  function deal(){
    const deck=decks[round-1],previous=answers[round-1]||[]
    if(deck.length<2)deck.push(...shuffle(bands[round-1].split(' ').filter(w=>!previous.includes(w))))
    answers[round-1]=deck.splice(0,trial?1:2)
  }
  function lane(team){
    return {team,guess:null,artists:[],held:new Map(),path:['450,250'],tail:[],x:450,y:250}
  }
  function fill(rotate=false){
    if(trial){
      const pair=Party.players().slice(0,2)
      lanes[0].artists=(round%2?pair:pair.reverse()).map(p=>p.id)
      return
    }
    for(const l of lanes){
      const ids=onTeam(l.team).map(p=>p.id)
      const i=ids.indexOf(l.guess)
      if(i<0)l.guess=ids.at(-1)??null
      else if(rotate)l.guess=ids[(i+1)%ids.length]
      l.artists=ids.filter(id=>id!==l.guess)
    }
  }
  function dirs(l,id){
    const i=l.artists.indexOf(id)
    if(i<0)return []
    if(l.artists.length===1)return [0,1,2,3]
    if(l.artists.length===2)return i?[2,3]:[0,1]
    if(l.artists.length===3)return i?[i+1]:[0,1]
    return [i%4]
  }
  const available=(l,id)=>{const p=find(id);return p?.online&&p.team===l.team}
  const ready=()=>lanes.every(l=>l.artists.length>=(trial?2:1)&&l.artists.every(id=>available(l,id))&&
    (trial||phase==='practice'||(phase==='paused'&&paused==='practice')||available(l,l.guess)))
  function notify(){
    for(const p of Party.players()){
      if(!p.online)continue
      const l=lanes[p.team],axes=l?dirs(l,p.id):[]
      const role=axes.length?'artist':l?.guess===p.id?'guesser':'spectator'
      const data={phase,round,turn,role,team:p.team,dir:axes[0]??-1,dirs:axes}
      if(axes.length && l.artists.some(id=>id!==p.id && dirs(l,id).includes(axes[0])))data.shared=true
      if(trial)data.coop=true
      if(axes.length&&phase==='draw')data.word=answers[round-1][l.team]
      Party.send(p.id,data)
    }
  }
  function name(id){
    const p=find(id)
    return p?Party.esc(p.name)+(p.online?'':' · 离线'):'等待加入'
  }
  function slots(l){
    return '<div class="pen-slots">'+directions.map((label,i)=>{
      const ids=l.artists.filter(id=>dirs(l,id).includes(i))
      const people=ids.map(id=>'<span>'+name(id)+'</span>').join('')||'<span>等待加入</span>'
      return '<div class="pen-slot" data-pen-dir="'+i+'"><b>'+label+'</b>'+people+'</div>'
    }).join('')+'</div>'
  }
  function board(l){
    return '<svg class="pen-board" viewBox="0 0 900 500" role="img" aria-label="'+(trial?'':team(l.team))+'合画轨迹">'+
      '<polyline fill="none" stroke="#1c1917" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" points="'+l.path.join(' ')+'"/>'+
      '<circle class="pen-tip" cx="'+l.x+'" cy="'+l.y+'" r="9" fill="#f1bf2c" stroke="#1c1917" stroke-width="4"/></svg>'
  }
  function panel(l){
    const t=l.team
    const guess=phase!=='setup'?'<b>'+name(l.guess)+'</b>':
      '<select aria-label="'+team(t)+'猜手" data-pen-guess="'+t+'">'+(onTeam(t).map(p=>
        '<option value="'+Party.esc(p.id)+'" '+(p.id===l.guess?'selected':'')+'>'+Party.esc(p.name)+'</option>'
      ).join('')||'<option>等待加入</option>')+'</select>'
    return '<section class="pen-side" data-pen-team="'+t+'"><header><strong>'+team(t)+'　'+l.artists.length+
      ' 人画</strong><label>猜手 '+guess+'</label></header>'+(phase==='setup'?'':board(l))+slots(l)+'</section>'
  }
  function render(){
    const shown=Party.adjusted?.(scores)??scores
    let title='',hint='',actions=''
    const status='第 '+round+' / 3 题　·　'+(trial?'双人合画':'红队 '+shown[0]+'　蓝队 '+shown[1])
    const showBoard=phase!=='setup'&&phase!=='done'
    if(phase==='setup'){
      if(trial){
        title=round===1?'两个人，一支笔':'交换方向，再画一题'
        hint=ready()?'一人管上下，一人管左右。同时按画斜线，错开按画弧线。每题交换方向。':'请两位玩家都连上手机。'
      }else{
        title=round===1?'每队选一位猜手，其余队友一起画':'猜手已轮换，准备下一题'
        hint=ready()?'两队各画一题，先猜对得 1 分。画手只能喊方向，不能写字或提示读音。':'红蓝队各需至少两部手机在线。请在大厅调整分队。'
      }
      if(trial||trained)actions+=button('start','开始合画 · 60 秒',!ready())
      if(trial||!trained)actions+=button('practice','无题练习 · 5 秒',!ready())
    }else if(phase==='done'){
      if(trial){
        title='已完成三次合画'
        hint=answers.flat().join('　/　 ')+'　·　双人试测不计分。'
        actions=button('again','再画三题')
      }else{
        title=shown[0]===shown[1]?'两队平局':team(+(shown[1]>shown[0]))+'获胜'
        hint=answers.map(([a,b],i)=>'<div>第 '+(i+1)+' 题　红队「'+a+'」　蓝队「'+b+'」　'+
          (votes[i]<0?'超时':team(votes[i])+' +1')+'</div>').join('')+'点右上角「结束并入榜」。'
      }
    }else if(playing()){
      if(trial){
        title=phase==='draw'?'一起画「'+answers[round-1][0]+'」':'试试同时按键'
        hint='先按住一个方向，另一人稍后按下就能画弧线。轻点微调，松开即停。'
        if(phase==='draw')actions=button('finish','画好了')
      }else{
        title=phase==='draw'?'看本队的画，抢先喊出答案':'试试四个方向'
        hint=phase==='draw'?'画手确认答案，房主点先猜中的队伍。':'轻点微调，按住加速。横竖错开按能画弧线，反向抵消。'
        if(phase==='draw')actions=button('red','红队猜中 +1')+button('blue','蓝队猜中 +1')
      }
      actions+=button('pause','暂停')
    }else if(phase==='paused'){
      title='已暂停'
      hint=ready()?reason+'，从原来的笔尖继续。':trial?'队友掉线，重连后可以继续。':'有人离线。等队友重连，或换新题重开本轮，已得分保留。'
      actions=button('resume','继续',!ready())
      if(!trial&&!ready())actions+=button('reset','换题重开本轮')
    }else if(trial){
      title=(remaining<=0?'时间到':'合画完成')+' · '+answers[round-1][0]
      hint='看看刚才的线条，想再试一次可以重画本题。'
      actions=button('retry','重画本题',!ready())+button('next',round===3?'完成试测':'下一题 · 交换方向')
    }else{
      const winner=votes[round-1]
      title=winner<0?'时间到 · 本题不得分':team(winner)+'猜中 +1 分'
      hint=winner<0?'红队「'+answers[round-1][0]+'」　蓝队「'+answers[round-1][1]+'」':'已封笔。确认比分后继续，最后一题结束后公布全部题目。'
      actions=(winner<0?'':button('undo','撤销误判'))+button('next',round===3?'查看结果':'下一题 · 换人')
    }
    const clock=showBoard?'<strong class="pen-time">'+Math.ceil(remaining/1000)+' 秒</strong>':''
    const tools='<div class="pen-actions">'+actions+'</div>'
    root.classList.toggle('pen-coop',trial)
    root.classList.toggle('pen-duel',!trial)
    root.innerHTML='<div class="linehead"><b>四人一支笔'+(trial?' · 双人试测':'')+'</b><span>'+status+'</span></div>'+
      (trial?'<div class="pen-layout '+(showBoard?'':'pen-intro')+'">'+(showBoard?board(lanes[0]):'')+'<div class="pen-tools">'+
        clock+'<h2>'+title+'</h2>'+(phase==='done'?'':slots(lanes[0]))+'<p>'+hint+'</p>'+tools+'</div></div>':
        '<div class="pen-stage"><div class="pen-instruction"><h2>'+title+'</h2>'+clock+'</div>'+
        (phase==='done'?'':'<div class="pen-sides">'+lanes.map(panel).join('')+'</div>')+
        '<div class="pen-foot"><div>'+hint+'</div>'+tools+'</div></div>')
    if(playing()){
      for(const l of lanes){
        const area=trial?root:root.querySelector('[data-pen-team="'+l.team+'"]')
        l.ui={line:area.querySelector('polyline'),tip:area.querySelector('.pen-tip'),slots:area.querySelectorAll('.pen-slot')}
      }
    }
  }
  function change(next){
    phase=next
    turn++
    for(const l of lanes){l.held.clear();l.tail=[]}
    last=performance.now()
    render()
    notify()
  }
  function begin(next){
    if(next==='draw'&&!answers[round-1])deal()
    remaining=next==='draw'?60000:5000
    for(const l of lanes){l.x=450;l.y=250;l.path=['450,250']}
    change(next)
  }
  function pause(message){
    if(!playing())return
    paused=phase
    reason=message
    change('paused')
  }
  function settle(winner){
    votes[round-1]=winner
    if(winner>=0)scores[winner]++
    change('frozen')
  }
  function click(event){
    const action=event.target.closest('[data-pen]')?.dataset.pen
    if(!action||event.detail>1)return
    tick()
    if(phase==='setup'&&ready()&&(trial?['practice','start'].includes(action):action===(trained?'start':'practice')))begin(action==='start'?'draw':'practice')
    else if(trial&&phase==='draw'&&action==='finish')change('frozen')
    else if(trial&&phase==='done'&&action==='again')start()
    else if(playing()&&action==='pause')pause('房主暂停')
    else if(phase==='paused'&&action==='resume'&&ready())change(paused)
    else if(!trial&&phase==='paused'&&action==='reset'&&!ready()){
      if(paused==='draw')deal()
      fill()
      change('setup')
    }else if(!trial&&phase==='draw'&&(action==='red'||action==='blue'))settle(+(action==='blue'))
    else if(phase==='frozen'){
      if(trial&&action==='retry'&&ready())begin('draw')
      else if(!trial&&action==='undo'&&votes[round-1]>=0){
        scores[votes.pop()]--
        if(ready())change('draw')
        else{paused='draw';reason='已撤销';change('paused')}
      }else if(action==='next'){
        if(round===3)return change('done')
        round++
        fill(true)
        change('setup')
      }
    }
  }
  function choose(event){
    const t=Number(event.target.dataset.penGuess),id=event.target.value
    if(trial||phase!=='setup'||![0,1].includes(t)||!onTeam(t).some(p=>p.id===id))return
    lanes[t].guess=id
    fill()
    change('setup')
  }
  function ink(l,x,y){
    // Round the ink behind the tip, never the controls. Symmetric windows leave
    // both endpoints exact. Only the most recent bend needs to be redrawn.
    const radius=11,tail=l.tail
    if(!tail.length)tail.push([l.x,l.y])
    tail.push([x,y])
    if(tail.length>2*radius+1)tail.shift()
    l.path.push(x.toFixed(2)+','+y.toFixed(2))
    const end=tail.length-1
    for(let i=Math.max(1,end-radius);i<end;i++){
      const r=Math.min(i,end-i,radius)
      let sx=0,sy=0
      for(let j=i-r;j<=i+r;j++){sx+=tail[j][0];sy+=tail[j][1]}
      l.path[l.path.length-tail.length+i]=(sx/(2*r+1)).toFixed(2)+','+(sy/(2*r+1)).toFixed(2)
    }
    l.ui.line.setAttribute('points',l.path.join(' '))
  }
  function move(l,now,dt){
    const active=[0,0,0,0]
    for(const [key,hold] of l.held){
      if(hold.until<=now){l.held.delete(key);continue}
      // Ramp each axis independently: a staggered second press bends the stroke.
      // Sample at mid-frame so a brief tap nudges the tip without overshooting.
      const t=Math.min(1,Math.max(0,(now-dt/2-hold.since)/220))
      active[hold.dir]=Math.max(active[hold.dir],0.2+0.8*t*t*(3-2*t))
    }
    l.ui.slots.forEach((s,i)=>s.classList.toggle('pen-on',!!active[i]))
    const dx=active[3]&&active[2]?0:active[3]-active[2]
    const dy=active[1]&&active[0]?0:active[1]-active[0]
    if(!dx&&!dy){l.tail=[];return}
    // The stronger axis sets overall speed. Diagonal motion earns no speed bonus.
    const scale=dt*0.16*Math.max(Math.abs(dx),Math.abs(dy))/Math.hypot(dx,dy)
    const x=Math.max(9,Math.min(891,l.x+dx*scale)),y=Math.max(9,Math.min(491,l.y+dy*scale))
    if(x===l.x&&y===l.y)return
    ink(l,x,y)
    l.x=x;l.y=y
    l.ui.tip.setAttribute('cx',x)
    l.ui.tip.setAttribute('cy',y)
  }
  function tick(){
    if(!playing())return
    const now=performance.now(),elapsed=now-last
    const dt=Math.min(remaining,elapsed,65)
    remaining-=elapsed
    last=now
    if(remaining<=0){
      remaining=0
      if(phase==='draw'){if(trial)change('frozen');else settle(-1)}
      else{trained=true;fill();change('setup')}
      return
    }
    lanes.forEach(l=>move(l,now,dt))
    const clock=root.querySelector('.pen-time'),text=Math.ceil(remaining/1000)+' 秒'
    if(clock.textContent!==text)clock.textContent=text
  }
  function input(id,data){
    if(!root||!playing()||data?.turn!==turn||typeof data.press!=='boolean')return
    const p=find(id),l=lanes[p?.team]
    if(!l||!p.online)return
    const axes=dirs(l,id),dir=data.dir??axes[0]
    if(!axes.includes(dir))return
    // Keep separate holds when a phone owns two axes or big teams share a direction.
    const key=id+':'+dir,hold=l.held.get(key),now=performance.now()
    const held=hold?.until>now
    if(data.press!==held)tick()
    if(!playing())return
    if(data.blur===true)return pause('画手切到后台')
    // The phone refreshes a hold every 140 ms. Do not restart its speed ramp.
    if(data.press)l.held.set(key,{dir,since:held?hold.since:now,until:now+500})
    else{l.held.delete(key);if(!l.held.size)l.tail=[]}
  }
  function roster(){
    if(!root)return
    let removed=false
    // Reserve disconnected seats. Only a deliberate removal can redistribute
    // directions mid-draw. Never promote an artist to guess a word already seen.
    if(phase==='setup')fill()
    else if(!trial){
      for(const l of lanes){
        const keep=l.artists.filter(id=>find(id)?.team===l.team)
        if(keep.length!==l.artists.length)removed=true
        l.artists=keep
      }
    }
    if(playing()&&(removed||!ready()))return pause(removed?'已重新分配方向':'队友掉线')
    if(!playing())render()
    notify()
  }
  function leave(){
    clearInterval(timer)
    if(root)root.onclick=root.onchange=null
    root=phase=null
    lanes=decks=answers=scores=votes=null
  }
  function start(){
    leave()
    root=document.getElementById('pen-game')
    root.onclick=click
    root.onchange=choose
    trial=!!Party.trial?.()
    trained=false
    round=1;scores=[0,0];votes=[];answers=[]
    decks=bands.map(b=>shuffle(b.split(' ')))
    lanes=trial?[lane(0)]:[lane(0),lane(1)]
    fill()
    change('setup')
    timer=setInterval(tick,20)
  }
  return {html:()=>'<section id="pen-game" class="broadcast"></section>',start,leave,input,roster,refreshScore:render,
    standing:()=>!root||trial?null:{rounds:votes.length,early:votes.length<3,raw:scores.slice()},
    result:()=>!trial&&phase==='done'?scores.slice():null}
})()
