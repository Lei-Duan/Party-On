'use strict';
const {test}=require('node:test');
const {getEventListeners}=require('node:events');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../public/song.js'),'utf8');
test('twenty titles always include the answer once, even after everyone exhausts the waiting playlist',()=>{
 for(const [size,guestCount] of [[7,8],[24,14],[26,14],[33,13],[94,14]]){
  const players=Array.from({length:guestCount},(_,i)=>({id:String(i),team:i%2,online:true,name:'P'+i}));
  const cards={},heard=new Set(),root={contains:()=>true,querySelector:()=>null,querySelectorAll:()=>[]};
  const library=Array.from({length:size},(_,i)=>({id:i,title:'Song '+i,duration:30,lines:[{time:0,content:'sample'}]}));
  const ctx={window:new EventTarget(),document:{getElementById:()=>root},TextEncoder,clearTimeout,clearInterval,setTimeout:()=>0,setInterval:()=>0,
   Party:{esc:String,url:id=>'fake/'+id,catalog:()=>library,players:()=>players,send:(id,card)=>{
    cards[id]=card;
    if(card.track&&card.mode!=='memory')heard.add(card.track.title);
    if(card.mode!=='guess')assert.equal(card.options,undefined);
   }}};
  vm.runInNewContext(source+'\nglobalThis.controller=songGame',ctx);
  const game=ctx.controller, press=song=>root.onclick({target:{closest:()=>({dataset:{song}})}});
  const op=(i,op,data={})=>game.input(String(i),{op,token:cards[i].token,...data});
  game.start();
  for(let turn=0;turn<4;turn++){
   if(size<24)heard.clear();
   const order=players.filter(p=>p.team===turn%2).map(p=>p.id);
   if(turn>=2)order.push(order.shift());
   for(const {id} of players)op(id,order.includes(id)?'ready':'free');
   for(let k=0;k<100;k++)op(k%guestCount,'next');
   press('start');
   const answer=cards[order[0]].track.title;
   op(order[0],'time',{time:2,playing:true});op(order[0],'memorized');
   const interference=new Set();
   for(let i=0;i<order.length-1;i++){
    const from=order[i],to=order[i+1];
    assert.equal(cards[from].mode,'sing');
    interference.add(cards[from].track.title);
    op(from,'time',{time:2,playing:true});op(from,'invite');op(to,'listen');op(to,'heard');
   }
   if(size>=26)assert.equal(interference.size,order.length-1);
   const last=order.at(-1),{options,token}=cards[last];
   assert.equal(options?.length,20);
   assert.equal(new Set(options).size,20);
   assert.equal(options.filter(title=>title===answer).length,1);
   assert.ok(options.every(title=>!heard.has(title)));
   const hit=options.indexOf(answer);
   for(const picks of [[],[0,1,2,3],[hit,hit],[-1],[20],['0'],[1.5]])op(last,'submit',{picks});
   op(order[1],'submit',{token,picks:[hit]});
   assert.equal(cards[last].mode,'guess');
   op(last,'choose',{picks:[hit]});
   players[last].online=false;game.roster();players[last].online=true;game.roster();
   assert.equal(cards[last].picks.join(','),String(hit));
   assert.deepEqual(cards[last].options,options);
   const picks=turn===1?[(hit+1)%20]:[hit];
   op(last,'submit',{picks});op(last,'submit',{picks:[hit],token});
   assert.equal(cards[last].mode,'quiet');
   assert.equal(game.standing().pending,turn%2===0);
   assert.equal(game.standing().rounds,Math.floor((turn+1)/2));
   if(turn<3)assert.equal(game.checkpoint().turn,turn+1);
   press('next');
  }
  assert.equal(game.result().join(','),'2,1');
  game.leave();
  for(const event of ['blur','keydown'])assert.equal(getEventListeners(ctx.window,event).length,0);
 }
});

test('missing media never fabricates a silent game or banks an unplayed turn',()=>{
 const root={};
 const ctx={window:new EventTarget(),document:{getElementById:()=>root},TextEncoder,clearTimeout,
   Party:{players:()=>[],catalog:()=>[],esc:String,send:()=>assert.fail('no placeholder cards')}};
 const game=vm.runInNewContext(source+'\nsongGame',ctx);
 game.start();
 assert.match(root.innerHTML,/可播放歌曲不足/);
 assert.equal(game.checkpoint(),null);
 assert.equal(game.standing().pending,false);
 game.start({relay:{turn:1,scores:[1,0],paired:[0,0]}});
 game.roster();
 assert.equal(game.checkpoint().turn,1);
 assert.equal(game.standing().rounds,0);
 assert.equal(game.standing().pending,true);
});
