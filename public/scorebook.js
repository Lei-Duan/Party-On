// Each press settles one session. Earlier wins keep the original recorded payout.
const Scorebook=(()=>{
  const scoresKey='gn-scores', draftsKey='gn-unsettled'
  const award='star-v1'
  const isStar=row=>row.award===award
  function split([a,b],_title){
    return a===b?[.5,.5]:a>b?[1,0]:[0,1]
  }
  const totals=rows=>[0,1].map(i=>rows.reduce((sum,row)=>sum+(isStar(row)?row.pts[i]:0),0))
  // Corrections are relative to the game ledger. A later verdict still counts once.
  const adjust=(raw,manual)=>manual?raw.map((n,i)=>Math.max(0,n+manual.delta[i])):raw
  const hasScore=row=>row.rounds>0||!!(row.manual&&row.raw?.some(n=>n>0))
  const canSettle=row=>!!row && hasScore(row) &&
    (row.relay?.turn%2!==1 || row.manual?.at===row.relay.turn)
  function open(storage){
    const read=key=>JSON.parse(storage.getItem(key)||'[]')
    const write=(key,value)=>storage.setItem(key,JSON.stringify(value))
    // Keep old payouts in place, including ID-less records from earlier parties.
    const history=()=>read(scoresKey)
    const entries=()=>history().filter(isStar)
    const legacy=()=>history().filter(row=>!isStar(row))
    // A refresh can happen between saving the payout and removing the draft.
    const drafts=()=>{
      const paid=new Set(history().map(row=>row.id))
      return read(draftsKey).filter(row=>!paid.has(row.id))
    }
    // Keep the live relay score separate from raw, which contains only paired turns.
    const relay=()=>drafts().find(row=>row.relay)
    function stage(id,title,standing,relay,manual){
      if(history().some(row=>row.id===id))return
      const rest=drafts().filter(row=>row.id!==id)
      if(standing&&(relay?.turn>0||hasScore({...standing,manual}))){
        rest.push({id,title,raw:standing.raw.slice(),rounds:standing.rounds,...(relay?{relay}:{}),...(manual?{manual}:{})})
      }
      write(draftsKey,rest)
    }
    function edit(id,raw){
      if(!Array.isArray(raw)||raw.length!==2||!raw.every(n=>Number.isSafeInteger(n)&&n>=0))return null
      const saved=drafts(),row=saved.find(r=>r.id===id)
      if(!row)return null
      // A relay can resume. Keep its checkpoint untouched and apply the correction once.
      const base=row.relay?.scores||row.raw.map((n,i)=>n-(row.manual?.delta[i]||0))
      const manual={delta:raw.map((n,i)=>n-base[i]),at:row.relay?.turn??2*row.rounds}
      if(!hasScore({rounds:row.rounds,raw,manual}))return null
      row.raw=raw.slice()
      row.manual=manual
      write(draftsKey,saved)
      return row
    }
    function settle(id){
      const saved=drafts(),row=saved.find(r=>r.id===id)
      if(!canSettle(row))return null
      const {relay,...finished}=row
      const entry={...finished,award,pts:split(row.raw,row.title),at:Date.now()}
      write(scoresKey,[...history(),entry])
      write(draftsKey,saved.filter(r=>r.id!==id))
      return entry
    }
    function undo(expectedId){
      const rows=history(),index=rows.findLastIndex(isStar),last=rows[index]
      if(!last?.id||(expectedId!==undefined&&last.id!==expectedId))return null
      const {id,title,raw,rounds,manual}=last
      const draft={id,title,raw,rounds,...(manual?{manual}:{})}
      // Write the draft first. If interrupted, the existing payout still masks it.
      write(draftsKey,[...drafts(),draft])
      rows.splice(index,1)
      write(scoresKey,rows)
      return draft
    }
    function clear(){
      write(draftsKey,drafts())
      write(scoresKey,legacy())
    }
    return {entries,legacy,drafts,relay,stage,edit,settle,discard:id=>stage(id,'',null),undo,clear}
  }
  return {split,totals,open,adjust,canSettle}
})()
if(typeof module!=='undefined')module.exports=Scorebook
