const Party=(()=>{
 const el=id=>document.getElementById(id);
 if(location.protocol==='https:')el('entry').querySelector('p').textContent='输入昵称加入房间，系统会自动分队。';
 const token=location.hash.slice(1), seat='gn-seat-'+token;
 const controls={pen:()=>penPhone,song:()=>songPhone,cake:()=>cakePhone,scenes:()=>scenesPhone,convoy:()=>convoyPhone};
 let ws,identity,trial=false,mod=null,epoch,retry,waiting=false,loungeHold;
 const esc=x=>String(x).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const send=m=>{if(ws?.readyState===1)ws.send(JSON.stringify(m))};
 const info=text=>el('wire').textContent=text;
 function who(p){identity=p;el('identity').textContent=(p.team?'▲ 蓝队　':'● 红队　')+p.name;el('identity').className=p.team?'onblue':'onred'}
 function releaseHold(){
  clearTimeout(loungeHold);loungeHold=null;el('control').inert=false;
 }
 function deactivate(){releaseHold();mod?.leave?.();mod=null;el('control').replaceChildren()}
 function enter(m,resumeDraft=false){
  if(!resumeDraft)deactivate();
  epoch=m.epoch;info('');
  trial=!!m.trial;who(identity);
  if(m.observer){
   el('identity').textContent='旁观　'+identity.name;
   el('identity').className='';
   info(trial?'两人正在试测，回到大厅后可以加入。':'本局席位已满，请看大屏。回到大厅后可重新参与。');
   return;
  }
  if(trial){
   el('identity').textContent='试测队　'+identity.name;
   el('identity').className='onred';
  }
  el('control').innerHTML='<section class="standby"><em>'+(identity.team?'▲':'●')+'</em><h2>'+({voices:'猜手先背屏，喊手看大屏认号',reverse:'答题人先背屏，锁题后再转身',lobby:'已入场，请看大屏'}[m.game]||'正在分配本轮任务')+'</h2><p>'+(['voices','reverse'].includes(m.game)?'本项无需手机，听房主口令。':'保持此页面打开，等房主开局。')+'</p></section>';
  mod=controls[m.game]?.()||null
 }
 function connect(name=''){
  clearTimeout(retry);waiting=false;el('entry').hidden=true;info('正在连接…');
  const self=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/room');ws=self;
  self.onopen=()=>send({type:'join',token,name,key:localStorage.getItem(seat)});
  self.onmessage=e=>{
   if(ws!==self)return;let m=JSON.parse(e.data);
   if(m.type==='denied'){deactivate();waiting=true;localStorage.removeItem(seat);info(m.msg);el('entry').hidden=false;return}
   if(m.type==='welcome'){
    // A replacement seat, spectator or new game must never inherit private state.
    const sameSeat=m.hostOnline && m.id===identity?.id && m.epoch===epoch &&
      !m.observer && !!m.trial===trial;
    if(loungeHold && sameSeat && m.game==='song'){
      releaseHold();info('');mod.rejoined();return
    }
    const resumeDraft=sameSeat && m.game==='scenes' && mod===scenesPhone;
    who(m);localStorage.setItem(seat,m.key);enter(m,resumeDraft);
    if(!m.hostOnline)info('大屏已离线，等待房主重新打开。')
   }else if(m.type==='me')who(m);
   else if(m.type==='switch')enter(m);
   else if(m.type==='offline'){deactivate();info('大屏已离线，等待重连。')}
   else if(m.type==='card'&&m.epoch===epoch)mod?.update(m.data);
  };
  self.onclose=e=>{
   if(self!==ws||waiting)return;
   if([4001,4002].includes(e.code)){deactivate();if(e.code===4002)localStorage.removeItem(seat);info(e.code===4001?'你的席位已在另一页打开。':'已离开房间，请重新扫码加入。');return}
   if(mod?.inLounge?.()){
    el('control').inert=true;
    loungeHold ||= setTimeout(deactivate,8000);
   }else if(!mod?.suspendDraft?.())deactivate();
   info('连接中断，正在恢复原席位…');retry=setTimeout(()=>connect(name),1300)
  }
 }
 el('entry').onsubmit=e=>{e.preventDefault();connect(el('nickname').value.trim())};
 if(!token)info('请扫描大屏上的房间二维码。');else if(localStorage.getItem(seat))connect();else el('entry').hidden=false;
 return {esc,me:()=>trial?{...identity,team:0}:identity,send:data=>send({type:'input',epoch,data})}
})();
