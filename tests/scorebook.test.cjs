const {test}=require('node:test')
const assert=require('node:assert/strict')
const {split,totals,open,canSettle}=require('../public/scorebook.js')
const memory=()=>{
 const data=new Map()
 return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
}

test('a win awards one star, a completed tie awards no stars, and only star rows count',()=>{
 assert.deepEqual(split([0,0]),[0,0])
 assert.deepEqual(split([3,2],'Game'),[1,0])
 assert.deepEqual(split([5,5]),[0,0])
 assert.deepEqual(split([0,3]),[0,1])
 for(let i=0;i<=50;i++)for(let j=0;j<=50;j++){
   const [red,blue]=split([i,j])
   assert.equal(red+blue,i===j?0:1)
   assert.equal(Math.sign(red-blue),Math.sign(i-j))
 }
 assert.deepEqual(totals([{pts:[5.6,4.4]},{award:'star-v1',pts:[0,0]}]),[0,0])
})

test('restore only complete rounds, replay is additive, duplicate clicks do not bank again',()=>{
 const storage=memory()
 const old={title:'Old rules',raw:[5,4],pts:[10,0]}
 storage.setItem('gn-scores',JSON.stringify([old]))
 const b=open(storage)
 b.stage('a','A',{raw:[0,0],rounds:0})
 assert.deepEqual(b.drafts(),[])
 b.stage('a','A',{raw:[2,1],rounds:1})
 b.stage('a','A',{raw:[4,5],rounds:2})
 const restored=open(storage)
 assert.equal(restored.drafts().length,1)
 assert.deepEqual(restored.drafts()[0].raw,[4,5])
 assert.deepEqual(restored.entries(),[])
 assert.deepEqual(restored.legacy(),[old])
 restored.stage('a','A',{raw:[2,1],rounds:1}) // GM reversed a verdict
 assert.deepEqual(restored.settle('a').pts,[1,0])
 assert.equal(b.settle('a'),null)
 b.stage('b','A',{raw:[2,1],rounds:1})
 b.settle('b')
 assert.deepEqual(totals(b.entries()),[2,0])
 assert.deepEqual(b.legacy(),[old])
 assert.equal(b.entries()[0].award,'star-v1')
 assert.equal(b.entries().length,2)
 b.stage('c','C',{raw:[1,1],rounds:1})
 b.stage('c','C',{raw:[0,0],rounds:0})
 assert.equal(b.settle('c'),null)
 b.undo()
 assert.deepEqual(totals(b.entries()),[1,0])
 b.clear()
 assert.deepEqual(open(storage).entries(),[])
 assert.deepEqual(open(storage).legacy(),[old])
 assert.deepEqual(JSON.parse(storage.getItem('gn-scores')),[old])
})

test('a relay saves the red verdict even before a pair, without allowing a partial payout',()=>{
 const storage=memory()
 const book=open(storage)
 for(const red of [0,1]){
   const relay={turn:1,scores:[red,0]}
   book.stage('same','Relay',{rounds:0,raw:[0,0]},relay)
   assert.deepEqual(open(storage).relay(),{id:'same',title:'Relay',raw:[0,0],rounds:0,early:false,relay})
   assert.equal(book.settle('same'),null)
 }
 book.stage('same','Relay',{rounds:1,raw:[1,0]},{turn:2,scores:[1,0]})
 assert.equal(open(storage).relay().relay.turn,2)
 book.stage('same','Relay',{rounds:1,raw:[1,0]},{turn:3,scores:[2,0]})
 assert.equal(book.settle('same'),null)
 assert.equal(book.entries().length,0)
 assert.deepEqual(open(storage).relay().relay.scores,[2,0])
 book.stage('same','Relay',{rounds:2,raw:[2,1]})
 assert.equal(book.relay(),undefined)
 assert.deepEqual(book.settle('same').pts,[1,0])
 assert.equal(open(storage).settle('same'),null)
 book.stage('other','Relay',{rounds:0,raw:[0,0]},{turn:1,scores:[1,0]})
 book.discard('other')
 assert.equal(open(storage).relay(),undefined)
})

test('Fourteen anonymous voters per round still settle into one star once after reload',()=>{
 const storage=memory()
 open(storage).stage('ballot','Scenes',{rounds:2,raw:[26,2]})
 const restored=open(storage)
 assert.deepEqual(restored.settle('ballot').pts,[1,0])
 assert.equal(open(storage).settle('ballot'),null)
 assert.deepEqual(totals(open(storage).entries()),[1,0])
})

test('undo restores only the score, survives reload and can be corrected and paid once',()=>{
 const storage=memory(),book=open(storage)
 assert.equal(book.undo(),null)
 book.stage('first','A',{raw:[3,1],rounds:1})
 const first=book.settle('first')
 const relay={turn:2,scores:[1,2],draws:['private']}
 book.stage('redo','Relay',{raw:[1,2],rounds:1},relay)
 book.settle('redo')
 book.stage('another','A',{raw:[0,2],rounds:1})
 const draft=book.undo()
 assert.deepEqual(draft,{id:'redo',title:'Relay',raw:[1,2],rounds:1,early:false})
 const restored=open(storage)
 assert.deepEqual(restored.entries(),[first])
 assert.deepEqual(restored.drafts().map(row=>row.id),['another','redo'])
 assert.equal(restored.relay(),undefined)
 assert.equal(storage.getItem('gn-unsettled').includes('private'),false)
 const edited=restored.edit('redo',[4,2])
 assert.deepEqual(edited.raw,[4,2])
 assert.deepEqual(open(storage).settle('redo').raw,[4,2])
 assert.equal(book.edit('redo',[9,1]),null)
 assert.equal(book.settle('redo'),null)
 assert.deepEqual(book.entries().map(row=>row.id),['first','redo'])
 assert.deepEqual(book.drafts().map(row=>row.id),['another'])
})

test('zero-zero requires a completed round, even when a GM saves the unplayed score',()=>{
 const storage=memory(),book=open(storage),manual={delta:[0,0],at:0}
 book.stage('empty','Game',{raw:[0,0],rounds:0},null,manual)
 assert.equal(book.settle('empty'),null)
 assert.deepEqual(book.drafts(),[])
 book.stage('stalled','Game',{raw:[3,0],rounds:0},null,{delta:[3,0],at:0})
 const saved=book.drafts()
 for(const invalid of [[0,0],[2.5,0],[-1,2],[1],['1',2],[2,2,2],null]){
   assert.equal(book.edit('stalled',invalid),null)
   assert.deepEqual(book.drafts(),saved)
 }
 assert.deepEqual(book.settle('stalled').raw,[3,0])
 book.stage('tie','Game',{raw:[0,0],rounds:1},null,{delta:[0,0],at:2})
 assert.deepEqual(book.settle('tie').raw,[0,0])
})

test('editing a saved relay uses the live score as the base and preserves the same turn',()=>{
 const storage=memory(),book=open(storage)
 const relay={turn:3,scores:[3,1],draws:['private']}
 book.stage('saved','Relay',{rounds:1,raw:[2,1]},relay)
 assert.equal(book.settle('saved'),null)
 const edited=book.edit('saved',[4,1])
 assert.deepEqual(edited.manual,{delta:[1,0],at:3})
 assert.deepEqual(book.edit('saved',[4,1]),edited)
 assert.deepEqual(open(storage).relay(),edited)
 assert.deepEqual(edited.relay,relay)
 assert.deepEqual(book.settle('saved').raw,[4,1])
 assert.equal(storage.getItem('gn-scores').includes('private'),false)
})

test('a stale save or interrupted settlement cannot resurrect a paid draft on clear',()=>{
 const storage=memory(),book=open(storage)
 book.stage('paid','Game',{rounds:1,raw:[1,0]})
 const pending=storage.getItem('gn-unsettled')
 book.settle('paid')
 book.stage('paid','Game',{rounds:2,raw:[3,1]})
 assert.deepEqual(JSON.parse(storage.getItem('gn-unsettled')),[])
 storage.setItem('gn-unsettled',pending)
 const restored=open(storage)
 assert.equal(restored.settle('paid'),null)
 restored.clear()
 assert.deepEqual(open(storage).drafts(),[])
})

test('interrupted undo is recoverable and duplicate undo cannot remove a different game',()=>{
 const storage=memory(),book=open(storage)
 for(const id of ['one','two']){
   book.stage(id,'Game',{rounds:1,raw:[2,1]})
   book.settle(id)
 }
 const interrupted=open({...storage,setItem(key,value){
   if(key==='gn-scores')throw new Error('interrupted')
   storage.setItem(key,value)
 }})
 assert.throws(()=>interrupted.undo('two'),/interrupted/)
 const restored=open(storage)
 assert.deepEqual(restored.drafts(),[])
 assert.equal(restored.settle('two'),null)
 for(let i=0;i<2;i++){
   assert.equal(restored.undo('two').id,'two')
   assert.equal(restored.undo('two'),null)
   assert.equal(restored.drafts().length,1)
   assert.deepEqual(restored.entries().map(row=>row.id),['one'])
   assert.deepEqual(open(storage).settle('two').raw,[2,1])
   assert.equal(restored.settle('two'),null)
 }
 assert.deepEqual(restored.entries().map(row=>row.id),['one','two'])
})

test('an untouched relay has no draft to resume until someone plays or the GM awards points',()=>{
 const book=open(memory()),manual={delta:[0,0],at:0},relay={turn:0,scores:[0,0]}
 book.stage('silent','Relay',{raw:[0,0],rounds:0},relay,manual)
 assert.equal(book.relay(),undefined)
 book.stage('points','Relay',{raw:[0,1],rounds:0},relay,{delta:[0,1],at:0})
 assert.equal(book.relay().id,'points')
 assert.deepEqual(book.settle('points').raw,[0,1])
})

test('legacy scores stay read-only through replay, undo, re-entry, and clearing new stars',()=>{
 const storage=memory(),book=open(storage)
 const old={id:'old',title:'Relay',raw:[3,2],rounds:1,pts:[6,4],at:1}
 storage.setItem('gn-scores',JSON.stringify([old]))
 storage.setItem('gn-unsettled',JSON.stringify([{id:'old',title:'Relay',raw:[3,2],rounds:1}]))
 assert.equal(book.undo(),null)
 assert.equal(book.settle('old'),null)
 assert.deepEqual(book.drafts(),[])
 book.stage('new','Relay',{raw:[5,5],rounds:2})
 assert.deepEqual(book.settle('new').pts,[0,0])
 assert.equal(book.undo('new').id,'new')
 assert.deepEqual(book.entries(),[])
 assert.deepEqual(book.legacy(),[old])
 assert.deepEqual(book.edit('new',[5,6]).raw,[5,6])
 assert.deepEqual(open(storage).settle('new').pts,[0,1])
 assert.deepEqual(totals(book.entries()),[0,1])
 assert.deepEqual(JSON.parse(storage.getItem('gn-scores'))[0],old)
 book.clear()
 assert.deepEqual(open(storage).legacy(),[old])
 assert.deepEqual(book.entries(),[])
 assert.equal(book.undo(),null)
})

test('all seven games grant a single whole star on a win, never on a tie, including repeats',()=>{
 const book=open(memory())
 for(const title of ['song','pen','voices','cake','convoy','reverse','scenes']){
   for(const [i,raw] of [[1,0],[0,0],[3,3],[4,1]].entries()){
     const id=title+i
     book.stage(id,title,{rounds:1,raw,early:false})
     const settled=book.settle(id)
     assert.deepEqual(settled.pts,raw[0]===raw[1]?[0,0]:[1,0])
     assert.deepEqual(settled.autoPts,settled.pts)
     assert.equal(settled.early,false)
     assert.equal(settled.winner,undefined)
   }
 }
 assert.deepEqual(totals(book.entries()),[14,0])
})

test('ending early requires a named choice, distinct from automatic result and raw score',()=>{
 const storage=memory(),book=open(storage)
 for(const [winner,pts] of [['red',[1,0]],['blue',[0,1]],['none',[0,0]]]){
   book.stage(winner,'Game',{rounds:1,raw:[2,5],early:true})
   const row=open(storage).drafts()[0]
   assert.equal(row.early,true)
   for(const invalid of [undefined,null,'','tie','GREEN',true,0]){
     assert.equal(canSettle(row,invalid),false)
     assert.equal(book.settle(winner,invalid),null)
   }
   assert.equal(canSettle(row,winner),true)
   const paid=book.settle(winner,winner)
   assert.equal(paid.winner,winner)
   assert.deepEqual(paid.pts,pts)
   assert.deepEqual(paid.raw,[2,5])
   assert.deepEqual(paid.autoPts,[0,1])
   assert.equal(paid.early,true)
   assert.equal(book.settle(winner,winner),null)
 }
 assert.deepEqual(totals(book.entries()),[1,1])
})

test('early awards require progress, even with zero completed rounds or one side scoring zero',()=>{
 const book=open(memory()),opening={raw:[0,0],rounds:0,early:true}
 book.stage('empty','Game',opening)
 book.stage('manual','Game',opening,null,{at:0,delta:[0,0]})
 assert.deepEqual(book.drafts(),[])
 assert.equal(book.settle('empty','red'),null)
 book.stage('first','Game',{...opening,pending:true})
 assert.equal(book.settle('first'),null)
 assert.deepEqual(book.settle('first','blue').pts,[0,1])
 const draft=book.undo('first')
 assert.equal(draft.early,true)
 assert.equal(draft.pending,true)
 assert.equal(draft.winner,undefined)
 assert.equal(book.settle('first'),null)
 assert.deepEqual(book.settle('first','none').pts,[0,0])
 book.stage('gm','Game',{...opening,raw:[0,2]},null,{at:0,delta:[0,2]})
 assert.equal(book.settle('gm'),null)
 assert.deepEqual(book.settle('gm','red').pts,[1,0])
})

test('early relay uses its live result and undo restores no private checkpoint or choice',()=>{
 const storage=memory(),book=open(storage)
 for(const red of [0,1]){
   const id='relay-'+red
   const relay={turn:1,scores:[red,0],draws:['private']}
   book.stage(id,'Relay',{raw:[0,0],rounds:0,early:true},relay)
   assert.equal(book.settle(id),null)
   assert.deepEqual(open(storage).relay().relay,relay)
   const entry=book.settle(id,'blue')
   assert.deepEqual(entry.raw,[red,0])
   assert.deepEqual(entry.autoPts,[red,0])
   assert.deepEqual(entry.pts,[0,1])
   assert.equal(storage.getItem('gn-scores').includes('private'),false)
   const draft=book.undo(id)
   assert.equal(draft.early,true)
   assert.equal(book.relay(),undefined)
   assert.equal(book.settle(id),null)
   assert.deepEqual(book.settle(id,'red').pts,[1,0])
 }
})
