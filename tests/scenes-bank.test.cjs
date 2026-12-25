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
