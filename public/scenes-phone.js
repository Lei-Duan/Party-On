const scenesPhone=(()=>{
 let timer,root,until=0,last='',draft='',draftKey='';
 const titles={ready:'全员创作',write:'写一句话',missing:'交卷时间到',vote:'匿名投票',reveal:'本题揭晓'};
 const esc=x=>Party.esc(x);
 function leave(){
  clearInterval(timer);root?.remove();root=null;last='';until=0;draft=draftKey='';
 }
 function suspendDraft(){
  const text=root?.querySelector('#sc-text')?.value??draft;
  if(!text)return false;
  // Retain only local text, never a usable form or timer while disconnected.
  clearInterval(timer);root?.remove();root=null;last='';draft=text;
  return true;
 }
 function tick(){
  const clock=root?.querySelector('.sc-time');
  if(clock)clock.textContent=Math.max(0,Math.ceil((until-performance.now())/1000))+' 秒';
 }
 function update(card){
  const {phase,role,round,ms,pair,mine='',options=[],labels=[],locked,results,score,trial}=card;
  const writing=phase==='write'&&role==='writer';
  // Other players' submissions must never replace a focused input, including during IME composition.
  const key=JSON.stringify(writing?{phase,role,round,pair,mine,trial}:{...card,ms:0});
  until=performance.now()+ms;
  if(root?.isConnected&&last===key){tick();return}
  // A new prompt or an accepted submission supersedes the interrupted edit.
  const prompt=role==='writer'&&(writing||phase==='missing')?JSON.stringify([round,pair,mine,trial]):'';
  const pending=prompt&&prompt===draftKey?(root?.querySelector('#sc-text')?.value??draft):'';
  clearInterval(timer);last=key;draftKey=prompt;draft=phase==='missing'?pending:'';
  root=document.createElement('section');root.id='scenes-pad';
  document.getElementById('control').replaceChildren(root);
  let message='',body='';
  if(role==='guest'){
   message='本题已开始，请看大屏，下一题再加入。';
  }else if(phase==='ready'){
   message='每人写一句话，同时回应两个场景。交齐后，每人给其他人的答案投一票。'+(trial?'本次试玩不计总榜。':'');
  }else if(phase==='write'||phase==='missing'){
   message=phase==='missing'?'时间到，等房主决定是否加时。':'一句话接住两个场景。全员交卷前可以修改。';
   if(mine)body='<p class="sc-sent">✓ 已交　'+esc(mine)+'</p>';
   if(writing)body+='<form><label for="sc-text">你的回答　<span></span></label><input id="sc-text" autocomplete="off" placeholder="最多 15 字"><button class="selected">'+(mine?'重新交卷':'交卷')+'</button></form>';
  }else{
   const voting=phase==='vote',canVote=voting&&role==='judge'&&locked===undefined;
   if(!voting)message=trial?'双人试玩 · 不计入总榜':'累计票数　红 '+score[0]+'　:　'+score[1]+' 蓝';
   else if(!options.length)message='没有其他可投的答案，等待揭晓。';
   else if(locked!==undefined)message='✓ 已锁票，全员投完立即揭晓。';
   else message=canVote?'从其他人的 '+options.length+' 条答案里选一句。点选即锁票。':'等大家投票。';
   body=options.map((answer,i)=>{
    // Letters match the shared screen. Only the local list index is sent back.
    const content='<b>'+esc(labels[i]??String.fromCharCode(65+i))+'</b><span>'+esc(answer||'未交卷')+'</span>';
    if(canVote&&answer)return '<button class="sc-option" data-scenes="'+i+'">'+content+'</button>';
    const result=results?.[i],picked=voting&&locked===i;
    const by=result?'<p>'+(trial?'':result.team?'▲ 蓝队　':'● 红队　')+esc(result.by)+'　'+result.count+' 票</p>':'';
    return '<div class="sc-line sc-option'+(picked?' sc-picked':'')+'">'+content+(picked?'✓':'')+by+'</div>';
   }).join('');
  }
  root.innerHTML='<div class="sc-top"><b>第 '+round+' / 2 题　·　'+(role==='guest'?'观战':titles[phase])+'</b>'+(ms?'<strong class="sc-time"></strong>':'')+'</div>'+
   (pair?'<div class="sc-prompts">'+pair.map((s,i)=>'<div><b>场景 '+(i+1)+'</b>'+esc(s)+'</div>').join('')+'</div>':'')+
   '<p>'+message+'</p>'+body;
  if(writing){
   const form=root.querySelector('form'),field=form.querySelector('input'),submit=form.querySelector('button');
   field.value=pending||mine;
   field.oninput=()=>{
    const n=Array.from(field.value.trim()).length;
    form.querySelector('span').textContent=n+' / 15';
    submit.disabled=!n||n>15||field.value.trim()===mine;
   };
   field.oninput();
   form.onsubmit=e=>{
    e.preventDefault();
    if(!submit.disabled)Party.send({action:'write',round,text:field.value.trim()});
   };
  }
  root.querySelectorAll('[data-scenes]').forEach(b=>b.onclick=()=>Party.send({action:'vote',round,index:Number(b.dataset.scenes)}));
  if(ms){tick();timer=setInterval(tick,200)}
 }
 return {update,leave,suspendDraft};
})();
