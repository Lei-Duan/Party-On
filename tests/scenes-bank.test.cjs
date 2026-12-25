const test=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const path=require('node:path');

test('Scenes deals 86 different short pairs across replays before refilling',async t=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 await page.setContent('<main></main>');
 await page.addScriptTag({path:path.join(__dirname,'../public/scenes.js')});
 const hands=await page.evaluate(()=>{
  const roster=Array.from({length:8},(_,id)=>({id,team:id%2,online:true,name:'队员'+id}));
  let card;
  window.Party={players:()=>roster,esc:String,send:(_,value)=>{card=value}};
  const hands=[];
  for(let i=0;i<87;i++){
   document.querySelector('main').innerHTML=scenesGame.html();
   scenesGame.start();
   document.querySelector('[data-scenes=start]').click();
   hands.push(card.pair);
   scenesGame.leave();
  }
  return hands;
 });
 const deck=hands.slice(0,86);
 for(const pair of deck){
  assert.equal(pair.length,2);
  for(const scene of pair)assert(scene.trim()&&Array.from(scene).length<=22,scene);
 }
 assert.equal(new Set(deck.flat()).size,172);
 assert.notDeepEqual(hands[85],hands[86]);
});

test('fourteen fast writers and voters get complete ballots within the room message limit',async t=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
 t.after(()=>browser.close());
 const page=await browser.newPage();
 await page.setContent('<main></main>');
 await page.addScriptTag({path:path.join(__dirname,'../public/scenes.js')});
 const results=await page.evaluate(()=>{
  const roster=Array.from({length:14},(_,i)=>({id:String(i),name:'P'+i,team:i%2,online:true}));
  const cards=new Map(),snapshots=[];
  let sent=0;
  window.Party={players:()=>roster,esc:String,send:(id,card)=>{sent++;cards.set(id,card)}};
  document.querySelector('main').innerHTML=scenesGame.html();
  scenesGame.start();
  for(let round=1;round<=2;round++){
    if(round>1)document.querySelector('[data-scenes=next]').click();
    document.querySelector('[data-scenes=start]').click();
    for(const {id} of roster)scenesGame.input(id,{action:'write',round,text:'R'+round+'P'+id});
    snapshots.push(roster.every(({id})=>cards.get(id).phase==='vote' && cards.get(id).options.length===13 && !cards.get(id).options.includes('R'+round+'P'+id)));
    for(const {id} of roster)scenesGame.input(id,{action:'vote',round,index:0});
    snapshots.push(roster.every(({id})=>cards.get(id).phase==='reveal'));
  }
  const score=scenesGame.result();
  scenesGame.leave();return {sent,snapshots,score};
 });
 assert.deepEqual(results.snapshots,[true,true,true,true]);
 assert.equal(results.score[0]+results.score[1],28);
 assert.ok(results.sent<550,results.sent+' messages');
});
