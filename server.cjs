'use strict';
const http=require('node:http'),os=require('node:os'),fs=require('node:fs'),path=require('node:path');
const {randomBytes}=require('node:crypto'),{WebSocketServer}=require('ws'),qr=require('qrcode');
const token=()=>randomBytes(18).toString('hex');
const maxTeam=7,maxSeats=2*maxTeam;
const games=new Set(['lobby','pen','cake','reverse','voices','song','scenes','convoy']);
const folder=path.join(__dirname,'public');
const mime={'.js':'application/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
function addresses(){
 const ips=Object.entries(os.networkInterfaces()).flatMap(([name,arr])=>arr.filter(x=>x.family==='IPv4'&&!x.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address)).map(x=>({name,addr:x.address})));
 return ips.sort((a,b)=>Number(!/^en|^wl/.test(a.name))-Number(!/^en|^wl/.test(b.name))).map(x=>x.addr);
}
function createParty({port=4286,bind='0.0.0.0',media=true,mediaDir=path.join(__dirname,'media'),online=null,onlineStore=null}={}){
 const host=online?.host||token(),join=online?.join||token(),players=new Map();
 // Wi-Fi can change while the room stays open. Resolve once per request, never per room.
 const lanAddresses=()=>online||bind==='127.0.0.1'?[]:addresses();
 const local=req=>online?online.owner(req):req.socket.remoteAddress==='127.0.0.1'&&/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host);
 const isPublic=f=>f==='phone.html'||f==='phone.js'||f==='convoy-phone.js'||f==='convoy-phone.css'||f==='base.css'||f==='app.css'||/^(song|pen|cake|scenes)(-phone\.js|\.css)$/.test(f);
 let gm=null,game='lobby',epoch=0,storage,testers=null;
 const server=http.createServer(async(req,res)=>{
  const reply=(code,body='',type='text/plain')=>{res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'});res.end(body)};
  try{
   if(online && req.url==='/claim'){
    if(!online.claim(req,res))reply(403);
    return;
   }
   if(req.method!=='GET')return reply(405);
   let url=new URL(req.url,'http://local');
   if(url.pathname==='/setup'&&local(req)){
    const ips=lanAddresses();
    const addr=online?[online.origin+'/join#'+join]:(ips.length?ips:['127.0.0.1']).map(ip=>'http://'+ip+':'+server.address().port+'/join#'+join);
    const codes=await Promise.all(addr.map(async link=>({link,qr:await qr.toDataURL(link,{margin:1,width:330})})));
    return reply(200,JSON.stringify({host,join,codes,games:[...games],cloud:!!online,testMedia:!online&&!media&&bind==='127.0.0.1',localOnly:!online&&!ips.length}),'application/json')
   }
   if(url.pathname==='/inventory'&&local(req)){
    if(online)return reply(200,JSON.stringify(await storage.inventory()),'application/json');
    return reply(200,JSON.stringify(storage?.inventory()||{entries:[]}), 'application/json')
   }
   if(url.pathname==='/library'&&local(req)){
    if(online)return reply(200,JSON.stringify(await storage.catalog()),'application/json');
    const ips=lanAddresses(),requested=url.searchParams.get('ip');
    const ip=requested==='127.0.0.1'||ips.includes(requested)?requested:ips[0]||'127.0.0.1';
    return reply(200,JSON.stringify(storage?storage.catalog(ip):[]),'application/json')
   }
   let file=url.pathname.slice(1)|| (!online&&local(req)?'index.html':'phone.html');
   if(online&&file==='host'){
    if(!local(req))return reply(200,fs.readFileSync(path.join(folder,'unlock.html')),'text/html');
    file='index.html';
   }
   if(file==='join')file='phone.html';
   if(!/^[A-Za-z0-9_.-]+$/.test(file)||(!local(req)&&!isPublic(file))||!mime[path.extname(file)])return reply(404);
   fs.readFile(path.join(folder,file),(err,buf)=>err?reply(404):reply(200,buf,mime[path.extname(file)]));
  }catch{
   if(online)return reply(503,JSON.stringify({error:'unavailable'}),'application/json');
   reply(400)
  }
 });
 const wss=new WebSocketServer({noServer:true,maxPayload:32768});
 server.on('upgrade',(req,socket,head)=>{
  if(req.url!=='/room'||req.headers.origin!==(online?.origin||'http://'+req.headers.host))return socket.destroy();
  wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req))
 });
 const send=(ws,m)=>{if(ws?.readyState===1)ws.send(JSON.stringify(m))};
 const everyone=m=>players.forEach(p=>send(p.ws,m));
 // Freeze active IDs across disconnects. A spectator must never inherit a
 // private clue just because the phone holding that seat went to sleep.
 let limit=0;
 const activeSeats=new Set();
 const watching=id=>limit>0&&!activeSeats.has(id);
 const canPlay=id=>testers?testers.includes(id):!watching(id);
 const status=p=>testers?{trial:true,observer:!canPlay(p.id)}:watching(p.id)?{observer:true}:{};
 const info=p=>({id:p.id,name:p.name,team:p.team,online:!!p.ws,...(watching(p.id)?{observer:true}:{})});
 const roster=()=>send(gm,{type:'roster',players:[...players.values()].map(info)});
 function fillSeats(notify=false){
  if(activeSeats.size>=limit)return;
  const waiting=[...players.values()].filter(p=>p.ws?.readyState===1&&watching(p.id));
  const occupied=[0,0],quota=Math.floor(limit/2);
  for(const id of activeSeats)occupied[players.get(id).team]++;
  // A gap in the join order can strand a required teammate among spectators.
  // Fill each side first, then use join order for odd or unmatched seats.
  while(activeSeats.size<limit&&waiting.length){
   const index=waiting.findIndex(p=>occupied[p.team]<quota);
   const [p]=waiting.splice(Math.max(0,index),1);
   activeSeats.add(p.id);occupied[p.team]++;
   if(notify)send(p.ws,{type:'switch',game,epoch});
  }
 }
 function move(next,selection,size){
  testers=next!=='lobby'&&Array.isArray(selection)?selection.filter(id=>players.has(id)).slice(0,2):null;
  const count=!testers&&next!=='lobby'&&Number.isInteger(size)&&size>=4&&size<=maxSeats?size:0;
  if(game!==next||limit!==count)activeSeats.clear();
  limit=count;fillSeats();
  game=next;epoch++;
  const note={type:'switch',game,epoch};
  players.forEach(p=>send(p.ws,{...note,...status(p)}));
  // The host deals cards as soon as it receives switch.
  roster();send(gm,note)
 }
 wss.on('connection',(ws,req)=>{
  let seat=null,count=0,since=Date.now();
  ws.alive=true;ws.on('pong',()=>ws.alive=true);ws.on('error',()=>ws.terminate());
  const reject=msg=>{send(ws,{type:'denied',msg});ws.close(1008)};
  const timer=setTimeout(()=>ws.close(1008),8000);
  ws.on('message',raw=>{
   if(ws.readyState!==1)return;
   if(Date.now()-since>1000){since=Date.now();count=0}
   if(++count>(ws===gm?550:65))return;
   let m;try{m=JSON.parse(raw)}catch{return}
   if(!m||typeof m!=='object')return;
   if(ws!==gm&&!seat){
    if(m.type==='host'&&m.token===host&&local(req)){
     clearTimeout(timer);
     if(gm){const prev=gm;gm=null;prev.close(4001)}
     gm=ws;send(ws,{type:'ready',game,epoch});roster();return
    }
    if(m.type!=='join'||m.token!==join)return reject('房间已更新，请重新扫码。');
    seat=[...players.values()].find(p=>p.key===m.key);
    if(!seat){
     const name=typeof m.name==='string'?m.name.trim().normalize('NFC').replace(/[\x00-\x1f\x7f]/g,'').slice(0,16):'';
     if(!name||[...name].length>10)return reject('请填 1 到 10 个字的昵称。');
     const all=[...players.values()];
     if(all.some(p=>p.name===name))return reject('有人使用这个昵称，请换一个。');
     if(all.length>=maxSeats)return reject('房间已满，请房主移除离场玩家。');
     seat={id:token().slice(0,12),key:token(),name,team:Number(all.filter(p=>!p.team).length>all.length/2)};
     players.set(seat.id,seat);
    }
    clearTimeout(timer);seat.ws?.close(4001);seat.ws=ws;fillSeats();
    send(ws,{type:'welcome',...info(seat),key:seat.key,game,epoch,...status(seat),hostOnline:!!gm});
    roster();return
   }
   const payload=m.data&&typeof m.data==='object'&&!Array.isArray(m.data);
   if(gm===ws){
    if(m.type==='switch'&&games.has(m.game))move(m.game,m.testers,m.size);
    if(m.type==='private'&&canPlay(m.to)&&m.epoch===epoch&&payload)send(players.get(m.to)?.ws,{type:'card',epoch,data:m.data});
    const p=players.get(m.id);
    if(p&&m.type==='team'&&[0,1].includes(m.team)&&p.team!==m.team){
     const other=players.get(m.swap);
     // A full team can only accept a swap. Publish one complete roster to
     // prevent a transient eighth player from disrupting game assignments.
     if(m.swap!==undefined){
      if(!other||other.team!==m.team)return;
      other.team=p.team;
      send(other.ws,{type:'me',...info(other)});
     }else if([...players.values()].filter(x=>x.team===m.team).length>=maxTeam)return;
     p.team=m.team;send(p.ws,{type:'me',...info(p)});roster()
    }
    if(p&&m.type==='remove'){
     players.delete(p.id);p.ws?.close(4002);
     if(activeSeats.delete(p.id))fillSeats(true);
     roster()
    }
   }else if(seat?.ws===ws&&canPlay(seat.id)&&m.type==='input'&&m.epoch===epoch&&payload)
     send(gm,{type:'input',id:seat.id,epoch,data:m.data});
  });
  ws.on('close',()=>{
   clearTimeout(timer);
   if(ws===gm){gm=null;everyone({type:'offline'})}
   if(seat?.ws===ws){seat.ws=null;roster()}
  })
 });
 let heartbeat;
 async function start(){
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,bind,ok)});
  if(online)storage=onlineStore||require('./cloud-store.cjs').createCloudStore(online.bucket);
  else if(media){const starter=path.resolve(mediaDir)===path.join(__dirname,'media')?path.join(__dirname,'starter'):null;
   storage=require('./storage.cjs').createStore(mediaDir,starter);await storage.start(bind)}
  heartbeat=setInterval(()=>wss.clients.forEach(ws=>{if(!ws.alive)return ws.terminate();ws.alive=false;ws.ping()}),5000);
 }
 function close(){clearInterval(heartbeat);storage?.close();wss.clients.forEach(w=>w.terminate());wss.close();server.close()}
 return {start,close,server}
}
module.exports={createParty};
if(require.main===module){
 const online=require('./online.cjs').optionsFromEnv(process.env);
 // Only a local host launch may consume a host-supplied compilation.
 // A missing or invalid input must not prevent the other games from starting.
 if(!online) {
  try {
   const status=require('./automation/compilation.cjs').initialize({file:process.argv[2]});
   if(status.state==='ready')console.log('本地曲库准备完成，共 '+status.count+' 首。');
   if(status.state==='preserved'&&process.argv[2])console.log('已有个人曲库，未覆盖原文件。');
  } catch(err) {
   console.warn('合集未导入：'+err.message+' 本次继续使用现有曲库。');
  }
 }
 const app=createParty({online,port:Number(process.env.PORT||4286)});
 app.start().then(()=>console.log(online?'Online room listening':'party-on  http://127.0.0.1:'+app.server.address().port)).catch(e=>{console.error(e);process.exit(1)});
}
