const {test}=require('node:test'),assert=require('node:assert/strict'),{once}=require('node:events'),{WebSocket}=require('ws');
const {createParty}=require('../server.cjs');
async function setup(t){
 const room=createParty({port:0,bind:'127.0.0.1',media:false});await room.start();
 const base='http://127.0.0.1:'+room.server.address().port;
 const {host,join}=await (await fetch(base+'/setup')).json();
 assert(host&&join&&host!==join);
 let ss=[]; t.after(()=>{ss.forEach(ws=>ws.terminate());room.close()})
 async function connect(auth){
   let s=new WebSocket(base.replace('http','ws')+'/room',{origin:base});ss.push(s);let msgs=[];
   s.on('message',m=>msgs.push(JSON.parse(m)));
   await once(s,'open');s.sendObj=o=>s.send(JSON.stringify(o));
   s.expect=async kind=>{for(let i=0;i<100;i++){let x=msgs.findIndex(m=>m.type===kind);if(x>=0)return msgs.splice(x,1)[0];await new Promise(r=>setTimeout(r,8))}throw Error(kind+' missing')};
   s.sendObj(auth);s.msgs=msgs;return s;
 }
 return {connect,host,join};
}
test('Only the GM controls the room, private sends stay private, offline seats resume', {timeout:6500}, async t=>{
 const {connect,host,join}=await setup(t);
 const bad=await connect({type:'host',token:join});await once(bad,'close');
 const gm=await connect({type:'host',token:host});await gm.expect('ready');
 const player=name=>({type:'join',name,token:join});
 const a=await connect(player('甲')),b=await connect(player('乙')),me=await a.expect('welcome'),other=await b.expect('welcome');
 assert.notEqual(me.id,other.id);assert.equal(other.team,1);assert(me.key);
 gm.sendObj({type:'switch',game:'pen'});const {epoch}=await a.expect('switch');await b.expect('switch');
 gm.sendObj({type:'private',to:me.id,epoch,data:{secret:7}});assert.equal((await a.expect('card')).data.secret,7);
 b.sendObj({type:'private',to:me.id,epoch,data:{secret:8}});a.sendObj({type:'input',id:other.id,data:{x:2},epoch:epoch-1});a.sendObj({type:'input',id:other.id,data:{x:1},epoch});
 const inp=await gm.expect('input');assert.equal(inp.id,me.id);assert.equal(inp.data.x,1);
 assert(!b.msgs.some(m=>m.type==='card'||JSON.stringify(m).includes(me.key)));
 const anew=await connect({...player('甲'),key:me.key});assert.equal((await anew.expect('welcome')).id,me.id);
 gm.sendObj({type:'team',id:me.id,team:1});assert.equal((await anew.expect('me')).team,1);
 gm.sendObj({type:'remove',id:me.id});await once(anew,'close');
});

test('Fourteen devices can join, capped game seats exclude spectators until the lobby', {timeout:6500}, async t=>{
 const {connect,host,join}=await setup(t);
 const gm=await connect({type:'host',token:host});await gm.expect('ready');
 const phones=[],seats=[];
 const guest=(i,key)=>connect({type:'join',name:'P'+i,token:join,key});
 for(let i=0;i<14;i++){
   phones.push(await guest(i));seats.push(await phones[i].expect('welcome'));
 }
 assert.equal(seats.filter(p=>p.team===0).length,7);
 assert.match((await (await guest(14)).expect('denied')).msg,/满/);
 const change=async(game,size)=>{
   gm.msgs.length=0;
   gm.sendObj({type:'switch',game,size});
   const {epoch}=await gm.expect('switch');
   assert.equal(gm.msgs.at(-1)?.type,'roster');
   return {epoch,players:gm.msgs.at(-1).players};
 };
 const disconnect=async i=>{phones[i].close();await once(phones[i],'close')};
 const reconnect=async i=>{
   phones[i]=await guest(i,seats[i].key);
   const card=await phones[i].expect('welcome');
   assert.equal(card.id,seats[i].id);
   return card;
 };
 await disconnect(0);
 const {epoch,players}=await change('pen',4);
 assert.deepEqual(players.filter(p=>!p.observer).map(p=>p.id),seats.slice(1,5).map(p=>p.id));
 assert.equal((await phones[5].expect('switch')).observer,true);
 await disconnect(1);
 assert.equal((await reconnect(0)).observer,true,'rejoining spectator cannot take a disconnected active seat');
 assert(!((await reconnect(1)).observer));
 gm.sendObj({type:'private',epoch,to:seats[0].id,data:{secret:true}});
 phones[0].sendObj({type:'input',epoch,data:{x:2}});
 gm.sendObj({type:'private',epoch,to:seats[1].id,data:{ready:true}});
 assert((await phones[1].expect('card')).data.ready);
 phones[1].sendObj({type:'input',epoch,data:{x:1}});
 assert.equal((await gm.expect('input')).id,seats[1].id);
 assert(!phones[0].msgs.some(m=>m.type==='card'));
 assert(!(await change('lobby')).players.some(p=>p.observer));
 assert(!(await phones[0].expect('switch')).observer);
 for(const size of [10,11,12,13,14]){
   const roster=(await change('cake',size)).players;
   assert.equal(roster.filter(p=>!p.observer).length,size);
 }
 await change('lobby');
 gm.sendObj({type:'team',id:seats[0].id,team:1});
 const full=(await change('lobby')).players;
 assert.equal(full.filter(p=>p.team===1).length,7);
 gm.sendObj({type:'team',id:seats[0].id,team:1,swap:seats[1].id});
 assert.equal((await phones[0].expect('me')).team,1);
 assert.equal((await phones[1].expect('me')).team,0);
 assert.equal((await change('song',14)).players.filter(p=>p.team===1).length,7);
});

test('Open game seats accept late arrivals, keeping all teams unchanged', {timeout:6500}, async t=>{
 const {connect,host,join}=await setup(t);
 const gm=await connect({type:'host',token:host});await gm.expect('ready');
 gm.sendObj({type:'switch',game:'scenes',size:4});await gm.expect('switch');
 const phones=[];
 for(let i=0;i<5;i++){
   const s=await connect({type:'join',name:'P'+i,token:join});
   const w=await s.expect('welcome');phones.push({s,w});
   assert.equal(w.team,i%2);
   assert.equal(!!w.observer,i>=4);
 }
 gm.sendObj({type:'remove',id:phones[0].w.id});
 assert(!(await phones[4].s.expect('switch')).observer);
 gm.sendObj({type:'switch',game:'lobby'});
 await phones[4].s.expect('switch');
 gm.sendObj({type:'switch',game:'cake',testers:phones.slice(1,3).map(p=>p.w.id)});
 const note=await phones[4].s.expect('switch');
 assert(note.trial&&note.observer);
});

test('Limited seats balance available teams and promote a missing teammate first', {timeout:6500}, async t=>{
 const {connect,host,join}=await setup(t);
 const gm=await connect({type:'host',token:host});await gm.expect('ready');
 const seats=[],phones=[];
 for(let i=0;i<8;i++){
   const phone=await connect({type:'join',name:'P'+i,token:join});
   phones.push(phone);seats.push(await phone.expect('welcome'));
 }
 const select=async(game,size)=>{
   gm.sendObj({type:'switch',game,size});
   await gm.expect('switch');
   const roster=gm.msgs.at(-1).players;
   assert.deepEqual(roster.map(p=>p.team),seats.map(p=>p.team));
   return roster.filter(p=>!p.observer).map(p=>p.name);
 };
 gm.msgs.length=0;phones[1].close();await once(phones[1],'close');
 while((await gm.expect('roster')).players[1]?.online){}
 assert.deepEqual(await select('pen',4),['P0','P2','P3','P5']);
 assert.deepEqual(await select('cake',5),['P0','P2','P3','P4','P5']);
 await select('lobby');
 gm.sendObj({type:'team',id:seats[0].id,team:1});
 seats[0].team=1;await phones[0].expect('me');
 assert.deepEqual(await select('scenes',5),['P0','P2','P3','P4','P5']);
 assert.deepEqual(await select('pen',4),['P0','P2','P3','P4']);
 gm.msgs.length=0;phones[6].msgs.length=0;
 gm.sendObj({type:'remove',id:seats[2].id});
 const {players}=await gm.expect('roster');
 assert.deepEqual(players.filter(p=>!p.observer).map(p=>p.name),['P0','P3','P4','P6']);
 assert(!(await phones[6].expect('switch')).observer);
});
