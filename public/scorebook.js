// Each press settles one session. Earlier wins keep the original recorded payout.
const Scorebook=(()=>{
  const scoresKey='gn-scores', draftsKey='gn-unsettled'
  function split([a,b]){
    // Work in tenths so rounding never adds or removes points from the pool.
    const red=a+b ? Math.round(100*a/(a+b)) : 50
    return [red/10,(100-red)/10]
  }
  const totals=rows=>[0,1].map(i=>rows.reduce((sum,row)=>sum+Math.round(row.pts[i]*10),0)/10)
  // Corrections are relative to the game ledger. A later verdict still counts once.
  const adjust=(raw,manual)=>manual?raw.map((n,i)=>Math.max(0,n+manual.delta[i])):raw
  const canSettle=row=>!!row && (!!row.rounds||!!row.manual) &&
    (row.relay?.turn%2!==1 || row.manual?.at===row.relay.turn)
  function open(storage){
    const read=key=>JSON.parse(storage.getItem(key)||'[]')
    const write=(key,value)=>storage.setItem(key,JSON.stringify(value))
    const entries=()=>read(scoresKey)
    // A refresh can happen between saving the payout and removing the draft.
    const drafts=()=>{
      const paid=new Set(entries().map(row=>row.id))
      return read(draftsKey).filter(row=>!paid.has(row.id))
    }
    // Keep the live relay score separate from raw, which contains only paired turns.
    const relay=()=>drafts().find(row=>row.relay)
    function stage(id,title,standing,relay,manual){
      const rest=drafts().filter(row=>row.id!==id)
      if(standing?.rounds>0||relay||manual)rest.push({id,title,raw:standing.raw.slice(),rounds:standing.rounds,...(relay?{relay}:{}),...(manual?{manual}:{})})
      write(draftsKey,rest)
    }
    function settle(id){
      const saved=drafts(),row=saved.find(r=>r.id===id)
      if(!canSettle(row))return null
      const {relay,...finished}=row
      const entry={...finished,pts:split(row.raw),at:Date.now()}
      write(scoresKey,[...entries(),entry])
      write(draftsKey,saved.filter(r=>r.id!==id))
      return entry
    }
    return {entries,drafts,relay,stage,settle,discard:id=>stage(id,'',null),
      undo:()=>write(scoresKey,entries().slice(0,-1)),clear:()=>write(scoresKey,[])}
  }
  return {split,totals,open,adjust,canSettle}
})()
if(typeof module!=='undefined')module.exports=Scorebook
