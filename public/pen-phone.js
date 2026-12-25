const penPhone = (() => {
  const labels=['向上','向下','向左','向右'], arrows=['↑','↓','←','→']
  const held=new Map()
  let current, pulse, active=false
  const send=(dir,press,blur=false)=>Party.send({turn:current.turn,dir,press,blur})
  function release(pointer,blur=false){
    const button=held.get(pointer)
    if(!button)return
    held.delete(pointer)
    button.classList.remove('pen-on')
    if(!held.size)clearInterval(pulse)
    send(Number(button.dataset.axis),false,blur)
  }
  function releaseAll(blur=false){
    // Release the whole old turn before replacing the card. Only the final release pauses the host.
    if(blur&&!held.size)send(current.dir,false,true)
    for(const id of held.keys())release(id,blur&&held.size===1)
  }
  function background(){
    if(!active)return
    active=false
    releaseAll(true)
    for(const b of document.querySelectorAll('.pen-hand button')) b.disabled=true
    const word=document.querySelector('#control .pen-secret')
    if(word)word.textContent='已暂停'
  }
  function visibility(){if(document.hidden)background()}
  function leave(){
    releaseAll()
    window.removeEventListener('blur',background)
    window.removeEventListener('pagehide',background)
    document.removeEventListener('visibilitychange',visibility)
    if(current)document.querySelector('#control').replaceChildren()
    current=null
    active=false
  }
  function update(data){
    if(current&&Number.isInteger(data.turn)&&data.turn<current.turn)return
    if(current && ['turn','round','phase','dir','role','team','word','coop','retired','shared'].every(k=>current[k]===data[k]) &&
       String(current.dirs)===String(data.dirs))return
    leave()
    current=data
    const root=document.querySelector('#control')
    const {phase,dir,round,coop,role}=data
    const artist=role?role==='artist':dir>=0
    const spectator=role==='spectator'||data.retired
    const dirs=data.dirs||[dir]
    const team=coop||data.team==null?'':data.team===1?'蓝队':'红队'
    const task=dirs.length===4?'四个方向':dirs.length===2?(dir===0?'上下':'左右'):labels[dir]
    active=artist&&(phase==='draw'||phase==='practice')
    let title,hint
    if(phase==='done'){
      title='本局结束'
      hint=coop?'三题合画完成。':'看大屏揭晓比分。'
    }else if(phase==='frozen'){
      title='本题结束'
      hint=coop?'看大屏上的画，选择重画或继续。':'题目已收起，等待房主确认。'
    }else if(phase==='paused'){
      title='已暂停'
      hint='松开按键，等待房主继续。'
    }else if(artist){
      title=active?(phase==='draw'?data.word:'无题练习'):'你管'+task
      hint=!active?(coop?'等大屏开始，两人一起画。':'准备好手机，等房主开始。'):
        coop?'你管'+task+'。和队友同时按画斜线，错开按画弧线。松开即停。':
        dirs.length===4?'轻点微调，按住加速。双指横竖同时按画斜线，错开按画弧线。':
        '你管'+task+'。轻点微调，横竖错开按画弧线。只能喊方向。'
    }else if(spectator){
      title='本题观战'
      hint=data.retired?'你看过题目，本题不能抢答。':'请看大屏，为队友加油。'
    }else{
      title=team?'看'+team+'画布':'看大屏抢答'
      hint=phase==='practice'?'画手正在练习，先别猜。':'只猜本队画的内容，猜到就喊出来！'
    }
    if(data.shared && (active||phase==='setup'))hint='你和队友共管'+task+'。同向不加速，两人都松手才停。'
    const tag=team?'<span class="pen-team '+(data.team===1?'pen-team-blue':'')+'">'+team+' · '+(artist?'画手':spectator?'观战':'猜手')+'</span>':''
    const pad=active?'<div class="pen-pad'+(dirs.length===4?' pen-cross':'')+'">'+dirs.map(i=>'<button type="button" data-axis="'+i+'"><span aria-hidden="true">'+arrows[i]+'</span>按住'+labels[i]+'</button>').join('')+'</div>':''
    root.innerHTML='<section class="pen-hand"><b>'+tag+'四人一支笔　·　第 '+round+' / 3 题</b><h2 class="pen-secret">'+Party.esc(title)+'</h2>'+pad+'<p>'+hint+'</p></section>'
    if(!active)return
    for(const key of root.querySelectorAll('button')){
      key.oncontextmenu=e=>e.preventDefault()
      key.onpointerdown=e=>{
        if(!active||current!==data||held.has(e.pointerId)||key.classList.contains('pen-on')||e.button!==0)return
        e.preventDefault()
        key.setPointerCapture(e.pointerId)
        held.set(e.pointerId,key)
        key.classList.add('pen-on')
        send(Number(key.dataset.axis),true)
        if(held.size===1)pulse=setInterval(()=>{
          for(const b of held.values())send(Number(b.dataset.axis),true)
        },140)
      }
      key.onpointerup=key.onpointercancel=key.onlostpointercapture=e=>{
        if(held.get(e.pointerId)===key)release(e.pointerId)
      }
    }
    window.addEventListener('blur',background)
    window.addEventListener('pagehide',background)
    document.addEventListener('visibilitychange',visibility)
    visibility()
  }
  return {update,leave}
})()
