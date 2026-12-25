const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const location = existsSync(join(__dirname, '../public/cake.js')) ? '../public/' : '';
const load = file => readFileSync(join(__dirname, file),'utf8');
const levels = runInNewContext(load(location ? location + 'levels.js' : '../levels/levels.js') + ';cakeLevels');
const game = existsSync(join(__dirname,location+'cake.js')) && runInNewContext(load(location+'cake.js')+';cakeGame',{cakeLevels:levels});
const stick = (x=0,y=0,turn=0) => ({x,y,turn});
const track = i => { assert.ok(game.Track,"simulation should load"); return new game.Track(levels[i]); };
function move(t, sec, ...hands) {
  for(let i=0; i<Math.round(sec*60); i++) t.step(1/60, hands);
}

test('60 levels in three scoring bands award only the raw challenge points', () => {
  assert.ok(game, 'the cake game must load');
  assert.equal(levels.length,60);
  assert.deepEqual(Array.from(levels,(_,i)=>game.points(i)), [...Array(8).fill(3),...Array(8).fill(6),...Array(44).fill(10)]);
});
test('each map has one start, one delivery, unambiguous stations and well-formed locks',()=>{
  assert.equal(new Set(levels.map(l=>l.name)).size,levels.length);
  assert.equal(new Set(levels.map(l=>l.rows.join(''))).size,levels.length);
  for(const [i,l] of levels.entries()){
    const grid=l.rows.join('');
    assert.equal(l.rows.length,7,l.name);
    assert(l.rows.every(r=>r.length===13),l.name);
    assert.match(grid,/^[SGD.#123456abcdeIVHTUM<>^v]+$/,l.name);
    for(const k of 'SG')assert.equal(grid.split(k).length,2,l.name);
    assert.deepEqual([...grid].filter(k=>/\d/.test(k)).sort(),Array.from(l.tasks,(_,j)=>String(j+1)),l.name);
    assert(![...grid].some(k=>'abcde'.indexOf(k)>=l.tasks.length),l.name);
    if(i>=24)assert(l.tasks.length>=(i>=48?5:i>=36?4:3),l.name);
  }
  assert(levels.some(l=>l.tasks.length===6));
});
test('the second gate is out of phase, locks follow tasks and syrup slows both axes',()=>{
  const t=track(0);
  assert(!t.obstacle('T'));assert(t.obstacle('U'));
  t.elapsed=3;
  assert(t.obstacle('T'));assert(!t.obstacle('U'));
  for(const [i,k] of Array.from('abcde').entries()){
    t.done=i;assert(t.obstacle(k));t.done++;assert(!t.obstacle(k));
  }
  for(const hand of [stick(1),stick(0,1)]){
    const normal=track(0),syrup=new game.Track({...levels[0],rows:levels[0].rows.map(r=>r.replaceAll('.','M'))});
    move(normal,1,hand,hand);move(syrup,1,hand,hand);
    const speed=t=>Math.hypot(t.vx,t.vy);
    assert(speed(syrup)>0&&speed(syrup)<speed(normal)*.75);
  }
});
test('same full push from 1–7 hands gives identical velocity without rotating, inertia brakes gradually', () => {
  let expected;
  for (let count=1; count<=7; count++) {
    const t=track(0);
    move(t,1,...Array(count).fill(stick(1)));
    assert.ok(t.x>3.1 && t.x<3.8);
    assert.ok(Math.abs(t.angle)<.01);
    if(expected) assert.ok(Math.abs(t.x-expected)<.01);
    expected=t.x;
    move(t,.1);
    assert.ok(t.x>expected+.05);
    move(t,1);
    assert.ok(t.x<expected+.5);
  }
});
test('every occupied seat has one equal share, including idle and opposing hands',()=>{
  for(let n=1;n<=7;n++) {
    const input=game.controls({token:'seat',x:300,y:400,turn:0},'seat');
    const hands=Array(n).fill(stick());
    for(let k=1;k<=n;k++) {
      hands[k-1]=input;
      const f=game.force(hands,.47);
      assert.ok(Math.abs(f.x-.6*k/n)<1e-9 && Math.abs(f.y-.8*k/n)<1e-9);
      if(k===n) assert.ok(Math.abs(f.turn)<1e-9);
    }
    if(n>1) {
      const f=game.force([stick(1),stick(-1),...Array(n-2).fill(stick())],0);
      assert.equal(Math.hypot(f.x,f.y),0);
    }
  }
});
test('elliptical crews are evenly spaced clockwise from twelve o’clock',()=>{
  for(const [n,positions] of [
    [3,['上侧','右下','左下']],
    [5,['上侧','右上','右下','左下','左上']],
    [6,['上侧','右上','右下','下侧','左下','左上']],
    [7,['上侧','右上','右侧','右下','左下','左侧','左上']]
  ]) {
    const points=game.handles(n);
    assert.equal(points.length,n);
    points.forEach(([x,y],i)=>{
      const a=i*2*Math.PI/n;
      assert.ok(Math.abs(x/.82-Math.sin(a))<1e-8 && Math.abs(y/.53+Math.cos(a))<1e-8);
      assert.equal(game.positionAt([x,y],0,n),positions[i]);
    });
  }
});
test('keyboard assistance cannot accelerate or rotate a phone tray',()=>{
  const keyboard=track(0);
  keyboard.step(.1,[],stick(1));
  assert.ok(keyboard.vx>0);
  for(let n=1;n<=7;n++){
    const phone=track(0),combo=track(0);
    const hands=[stick(.5),...Array(n-1).fill(stick())];
    phone.step(.1,hands);
    combo.step(.1,hands,stick(1,1,1));
    assert.deepEqual([combo.vx,combo.vy,combo.spin],[phone.vx,phone.vy,phone.spin]);
  }
});
test('two players rotate a tray without requiring an empty handle',()=>{
  const t=track(0);
  move(t,.55,stick(0,-1),stick(0,1));
  assert.ok(t.angle>.7);
  assert.ok(Math.abs(t.x-1.5)<.01 && Math.abs(t.y-3.5)<.01);
});
test('opposing vertical pushes on four corner handles rotate without advancing',()=>{
  const t=track(0);
  move(t,.55,stick(0,-1),stick(0,-1),stick(0,1),stick(0,1));
  assert.ok(t.angle>.7);
  assert.ok(Math.abs(t.x-1.5)<.01 && Math.abs(t.y-3.5)<.01);
});
test('clamp controls, reject stale, non-numeric and mismatched round inputs',()=>{
  const controls=game.controls;
  assert.ok(controls);
  const active={token:'now',x:3,y:4,turn:120};
  const valid=controls(active,'now');
  assert.ok(Math.abs(valid.x-.6)<.01 && Math.abs(valid.y-.8)<.01 && valid.turn===1);
  for(const bad of [null,{}, {...active,token:'old'},{...active,x:null},{...active,x:'2'},{...active,y:NaN},{...active,turn:Infinity}]) assert.equal(controls(bad,'now'),null);
  assert.equal(game.live({at:10,...valid},410).x,0);
  assert.equal(game.live({at:10,...valid},310).x,valid.x);
});
test('park for one second to deliver, timeout cannot be reversed',()=>{
  const t=track(0);
  move(t,4.55,stick(1)); move(t,.9);
  assert.equal(t.status,'running');
  move(t,.75);
  assert.equal(t.status,'won');
  const u=track(0);
  move(u,35); move(u,5,stick(1));
  assert.equal(u.status,'timeout');
});
test('finish is locked until tasks are done in order and held for .3s',()=>{
  const t=track(5);
  const visit=(x,y,s)=>{Object.assign(t,{x,y});move(t,s)};
  visit(11.5,1.5,2);assert.equal(t.status,'running');
  visit(10.5,5.5,.5);assert.equal(t.done,0);
  visit(1.5,1.5,.2);assert.equal(t.done,0);
  move(t,.1);assert.equal(t.done,1);
  visit(10.5,5.5,.4);assert.equal(t.done,2);
  visit(11.5,1.5,1);assert.equal(t.status,'won');
});
test('solid walls, letter locks and orientation gates block or release the tray at the correct time',()=>{
  const t=track(4);
  Object.assign(t,{x:6.5,y:3.5}); move(t,1,stick(1));assert.ok(t.x<=6.65);
  t.done=1;move(t,1,stick(1));assert.ok(t.x>8);
  const u=track(2);
  Object.assign(u,{x:5.5,y:3.5,angle:Math.PI/2}); move(u,1,stick(1));assert.ok(u.x<=5.65);
  u.angle=0;move(u,1,stick(1));assert.ok(u.x>7);
  const v=track(3);
  Object.assign(v,{x:9.5,y:4.5});move(v,1,stick(0,-1));assert.ok(v.y>=4.35);
  v.angle=Math.PI/2; move(v,1,stick(0,-1));assert.ok(v.y<3);
  const wall=track(0); move(wall,1,stick(1));move(wall,2,stick(0,-1));
  assert.ok(wall.y>=3.35);
});
test('ice keeps momentum, belts carry, dog returns to saved checkpoint',()=>{
  const ice=track(6);
  Object.assign(ice,{x:4.5,y:4.5,vx:2});move(ice,.45);
  assert.ok(ice.x>5.05);
  const belt=track(9);Object.assign(belt,{x:4.5,y:1.5});move(belt,1);
  assert.ok(belt.x>5);
  const dog=track(10);
  Object.assign(dog,{x:10.5,y:1.5});move(dog,.4);
  Object.assign(dog,{x:6.5,y:3.5});move(dog,2);
  assert.equal(dog.done,1);assert.equal(dog.x,10.5);
});

test('a closed timed gate blocks the tray, then lets it through and cannot trap it',()=>{
  const t=track(8);
  Object.assign(t,{x:3.5,y:3.5,elapsed:3});
  move(t,.9,stick(1)); assert.ok(t.x<3.65);
  move(t,1.7,stick(1)); assert.ok(t.x>5);
  Object.assign(t,{x:4.5,y:3.5,elapsed:2.79});
  move(t,.5,stick(1));assert.ok(t.x>5);
});

// Route each delivery with real analogue input, no teleports and no simulator internals for navigation.
function pathTo(rows,x,y,to,done) {
  const queue=[[[Math.floor(x),Math.floor(y)]]],seen=new Set();
  while(queue.length) {
    const path=queue.shift(),[i,j]=path.at(-1),tile=rows[j]?.[i];
    if (!tile || seen.has(i+','+j) || ('#D'+'abcde'.slice(done)).includes(tile)) continue;
    seen.add(i+','+j);
    if(tile===to) return path.slice(1);
    for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]) {
      if(rows[j+dy]?.[i+dx-1]==='D' || rows[j+dy]?.[i+dx+1]==='D') continue;
      queue.push([...path,[i+dx,j+dy]]);
    }
  }
  assert.fail('no safe route to '+to+' from '+x+','+y);
}
test('all 60 courses can be delivered by joystick within their time limits',()=>{
  for(let index=0;index<levels.length;index++){
    const t=track(index);
    const {rows,tasks}=levels[index];
    for(let k=0;k<=tasks.length;k++){
      const target=k===tasks.length?'G':String(k+1);
      const path=pathTo(rows,t.x,t.y,target,k);
      while(t.status==='running' && t.done===k){
        if(!path.length){ t.step(1/60); continue; }
        const [i,j]=path[0];
        const dx=i+.5-t.x,dy=j+.5-t.y;
        const next=rows[j][i];
        const here=rows[Math.floor(t.y)][Math.floor(t.x)];
        const ice=here==='I';
        const belt={'>':[.87,0],'<':[-.87,0],'^':[0,-.87],v:[0,.87]}[here]||[0,0];
        const spin='VH'.includes(next)? ((next==='V'?1.57:0)-t.angle)*4-.11*t.spin : 0;
        const ux=dx*(ice?6:4)-t.vx*(ice?1.35:.24)-belt[0];
        const uy=dy*(ice?6:4)-t.vy*(ice?1.35:.24)-belt[1];
        const norm=Math.max(2.2,Math.hypot(ux,uy));
        if(Math.hypot(dx,dy)<(path.length>1?.27:.19)) path.shift();
        t.step(1/60,[stick(ux/norm,uy/norm,Math.max(-1,Math.min(1,spin)))]);
      }
      assert.notEqual(t.status,'timeout','level '+(index+1)+' near '+[t.x,t.y]+' to '+target+' remaining '+JSON.stringify(path));
    }
    assert.equal(t.status,'won');
  }
});

test('gentle lane alignment keeps slightly off-centre pushes from snagging narrow openings',()=>{
  const t=track(2);Object.assign(t,{x:5.12,y:3.79});move(t,1.5,stick(1));assert.ok(t.x>7);
});
test('Race score follows delivery order. Tied finishes share first. Unfinished trays need a checkpoint for credit.',()=>{
 const a={status:'won',elapsed:6,done:1},b={...a,elapsed:9};
 const partial={status:'timeout',elapsed:50,done:1},blank={...partial,done:0};
 const score=(...lanes)=>lanes.map((_,i)=>game.racePoints(lanes,i));
 assert.deepEqual(score(a,b),[3,2]);assert.deepEqual(score(b,a),[2,3]);
 assert.deepEqual(score(a,a),[3,3]);
 assert.deepEqual(score(a,partial),[3,1]);
 assert.deepEqual(score(blank,b),[0,3]);
 assert.deepEqual(score(partial,blank),[1,0]);
 assert.deepEqual(score(blank,blank),[0,0]);
 assert.deepEqual(score(a,{status:'running',done:1,elapsed:6}),[3,0]);
});
