const {test}=require('node:test')
const assert=require('node:assert/strict')
const {split,totals,open}=require('../public/scorebook.js')
const memory=()=>{
 const data=new Map()
 return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
}

test('each settlement divides ten points once, including a zero-zero finish',()=>{
 assert.deepEqual(split([0,0]),[5,5])
 assert.deepEqual(split([3,2]),[6,4])
 assert.deepEqual(split([5,4]),[5.6,4.4])
 assert.deepEqual(split([0,3]),[0,10])
 for(let i=0;i<=50;i++)for(let j=0;j<=50;j++){
   const [red,blue]=split([i,j])
   assert.equal(red+blue,10)
   if(i+j)assert(Math.abs(red-10*i/(i+j))<=.0500001)
 }
 assert.deepEqual(totals(Array(11).fill({pts:[5.6,4.4]})),[61.6,48.4])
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
 assert.deepEqual(restored.entries(),[old])
 restored.stage('a','A',{raw:[2,1],rounds:1}) // GM reversed a verdict
 assert.deepEqual(restored.settle('a').pts,[6.7,3.3])
 assert.equal(b.settle('a'),null)
 b.stage('b','A',{raw:[2,1],rounds:1})
 b.settle('b')
 assert.deepEqual(totals(b.entries()),[23.4,6.6])
 assert.deepEqual(b.entries()[0],old)
 assert.equal(b.entries().length,3)
 b.stage('c','C',{raw:[1,1],rounds:1})
 b.stage('c','C',{raw:[0,0],rounds:0})
 assert.equal(b.settle('c'),null)
 b.undo()
 assert.deepEqual(totals(b.entries()),[16.7,3.3])
 b.clear()
 assert.deepEqual(open(storage).entries(),[])
})

test('a relay saves the red verdict even before a pair, without allowing a partial payout',()=>{
 const storage=memory()
 const book=open(storage)
 for(const red of [0,1]){
   const relay={turn:1,scores:[red,0]}
   book.stage('same','Relay',{rounds:0,raw:[0,0]},relay)
   assert.deepEqual(open(storage).relay(),{id:'same',title:'Relay',raw:[0,0],rounds:0,relay})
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
 assert.deepEqual(book.settle('same').pts,[6.7,3.3])
 assert.equal(open(storage).settle('same'),null)
 book.stage('other','Relay',{rounds:0,raw:[0,0]},{turn:1,scores:[1,0]})
 book.discard('other')
 assert.equal(open(storage).relay(),undefined)
})

test('Fourteen anonymous voters per round still settle into ten points once after reload',()=>{
 const storage=memory()
 open(storage).stage('ballot','Scenes',{rounds:2,raw:[26,2]})
 const restored=open(storage)
 assert.deepEqual(restored.settle('ballot').pts,[9.3,.7])
 assert.equal(open(storage).settle('ballot'),null)
 assert.deepEqual(totals(open(storage).entries()),[9.3,.7])
})
