const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');

test('Every room size draws the same fifty four-character idioms before refilling', async t=>{
  const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.setContent('<main></main>');
  const source=name=>fs.readFileSync(path.join(__dirname,'../public',name),'utf8');
  await page.addScriptTag({content:source('helpers.js').split('const num=')[0]});
  await page.addScriptTag({content:source('voices.js')});
  let expected;
  for(const players of [6,7,8,9,10,11,12,13,14,4,5]) {
    const count=50;
    const hands=await page.evaluate(({players,count})=>{
      window.Party={players:()=>[],headcount:()=>players,trial:()=>false};
      const result=[];
      for(let i=0;i<count;i++) {
        voicesGame.leave();
        document.querySelector('main').innerHTML=voicesGame.html();
        if (!document.querySelector('#voices-stage').textContent.includes('四字成语'))
          throw Error('The stage must tell guessers the answer is an idiom');
        document.querySelector('[data-voices=show]').click();
        result.push(Array.from(document.querySelectorAll('.vc-card strong'),el=>el.textContent));
      }
      return result;
    },{players,count});
    const distinct=new Set();
    for(const hand of hands) {
      assert.deepEqual(hand.map(c=>c.length),players===4?[2,2]:players===5?[2,1,1]:[1,1,1,1]);
      const characters=hand.join('');
      assert.match(characters,/^\p{Script=Han}{4}$/u);
      assert.equal(new Set(characters).size,4);
      distinct.add([...characters].sort().join(''));
    }
    expected??=distinct;
    assert.deepEqual(distinct,expected);
    assert.equal(distinct.size,count,players+' players: unique hands before refill');
  }
});
