const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const path = join(__dirname, '../public/convoy-engine.js');
const engine = existsSync(path) && runInNewContext(readFileSync(path, 'utf8') + ';convoyEngine');
const { Race, levels } = engine || {};
const right = { x: 1, y: 0 }, left = { x: -1, y: 0 };
const up = { x: 0, y: -1 }, down = { x: 0, y: 1 };
function drive(race, frames, ...hands) {
  for (let i = 0; i < frames; i++) race.step(1/60, hands);
}

test('each phone drives just its own car, and the other team is independent', () => {
  assert.ok(Race, 'load the browser engine');
  const race = new Race(levels[0], 4), other = new Race(levels[0], 4);
  drive(race, 12, null, right, left);
  const [a,b,c,d] = race.cars;
  assert.deepEqual(a, other.cars[0]);
  assert.deepEqual(d, other.cars[3]);
  assert.ok(b.x > other.cars[1].x && c.x < other.cars[2].x);
  assert.equal(b.angle, 0);
  assert.equal(Math.abs(c.angle), Math.PI);
  const parked = b.x;
  drive(race, 20);
  assert.equal(b.x, parked);
  assert.equal(other.elapsed, 0);
  assert.equal(other.left, levels[0].secs);
});

test('only the last arrival wins, and parked cars ignore subsequent turns', () => {
  const race = new Race(levels[0], 4);
  drive(race, 480, right, right, right);
  assert.equal(race.done, 3);
  assert.equal(race.status, 'running');
  const parked = JSON.stringify(race.cars.slice(0, 3));
  drive(race, 480, left, up, down, right);
  assert.equal(race.status, 'won');
  assert.equal(race.done, 4);
  assert.equal(JSON.stringify(race.cars.slice(0, 3)), parked);
  const elapsed = race.elapsed;
  drive(race, 30, left);
  assert.equal(race.elapsed, elapsed);
  assert.equal(race.left, levels[0].secs - elapsed);
});

test('the deadline freezes a partial finish and prevents a late win', () => {
  const race = new Race({ ...levels[0], secs: 5 }, 2);
  drive(race, 300, right);
  assert.equal(race.done, 1);
  assert.equal(race.left, 0);
  assert.equal(race.status, 'timeout');
  drive(race, 300, right, right);
  assert.equal(race.done, 1);
  assert.equal(race.elapsed, 5);
});

test('one continuous push gets all four through the tutorial without stacking', () => {
  const race = new Race(levels[0], 4);
  let queued = false;
  for (let i = 0; i < 420 && race.status === 'running'; i++) {
    race.step(1/60, [right,right,right,right]);
    const moving = race.cars.filter(c => !c.finished);
    if (moving.some(c => c.waiting)) queued = true;
    for (let j = 1; j < moving.length; j++) assert.ok(moving[j-1].x - moving[j].x > .75);
  }
  assert.ok(queued);
  assert.equal(race.status, 'won');
});

const crossing = {
  secs: 30, rows: [
    '########',
    '#..2...#',
    '#1.XX.G#',
    '#..3...#',
    '########'
  ]
};

test('adjacent gate cells stay reserved even when parked and serve by arrival order', () => {
  const race = new Race(crossing, 3);
  for (let i = 0; i < 60 && race.cars[0].x < 3.5; i++) race.step(1/60, [right]);
  drive(race, 15, null, null, up);
  drive(race, 60, null, down, up);
  assert.ok(race.cars[1].waiting && race.cars[2].waiting);
  assert.equal(race.gateOwner(3,2), 1);
  assert.equal(race.gateOwner(4,2), 1);
  assert.equal(race.gateOwner(5,2), 0);
  assert.ok(race.cars[1].y < 2 && race.cars[2].y > 3);
  for (let i = 0; i < 60 && race.gateOwner(4,2) === 1; i++) race.step(1/60, [right,down,up]);
  drive(race, 2, right, down, up);
  assert.equal(race.gateOwner(4,2), 3);
  assert.equal(race.cars[1].waiting, true);
  drive(race, 30, right, down, up);
  assert.equal(race.gateOwner(4,2), 2);
});

test('a driver who releases the stick at a red light forfeits their place', () => {
  const race = new Race(crossing, 3);
  for (let i = 0; i < 60 && race.cars[0].x < 3.5; i++) race.step(1/60, [right]);
  drive(race, 15, null, null, up);
  drive(race, 15, null, down, up);
  assert.equal(race.cars[2].waiting, true);
  drive(race, 35, right, down);
  assert.equal(race.cars[2].waiting, false);
  assert.equal(race.gateOwner(4,2), 2);
});

test('a missed turn aligns with the lane without passing through walls', () => {
  const race = new Race({ secs: 10, rows: [
    '#########',
    '#.......#',
    '#1.#.##G#',
    '#..#....#',
    '#########',
  ]}, 1);
  drive(race, 20, right);
  const car = race.cars[0];
  assert.ok(car.x < 3);
  drive(race, 9, up);
  assert.ok(car.y > 1.8 && car.y < 2);
  drive(race, 40, right);
  assert.ok(car.x > 4 && car.y < 1.8);
  drive(race, 45, up);
  assert.ok(car.y >= 1.3);
});

test('ice coasts briefly, syrup slows down and belts allow movement against them', () => {
  function floor(tile) {
    const race = new Race({ secs: 10, rows: [
      '###############',
      '#1' + tile.repeat(11) + 'G#',
      '###############'
    ]}, 1);
    drive(race, 50, right);
    return race;
  }
  const ice = floor('I'), road = floor('.'), syrup = floor('M'), belt = floor('>');
  assert.ok(syrup.cars[0].x < road.cars[0].x - .6);
  assert.ok(belt.cars[0].x > road.cars[0].x + .4);
  const before = ice.cars[0].x;
  drive(ice, 30);
  const after = ice.cars[0].x;
  assert.ok(after > before + .1 && after < before + .8);
  drive(ice, 30);
  assert.equal(ice.cars[0].x, after);
  const past = belt.cars[0].x;
  drive(belt, 15, left);
  assert.ok(belt.cars[0].x < past);
  for (const tile of '<^v') {
    const race = new Race({ secs: 10, rows: ['#####','#...#','#1'+tile+'.#','#...#','#####'] }, 1);
    drive(race, 13, right);
    const car = race.cars[0];
    const {x,y} = car;
    drive(race, 8);
    assert.ok(tile === '<' ? car.x < x : tile === '^' ? car.y < y : car.y > y);
  }
});

// Flood the actual map. A path with zero or one gate must never reach the flag.
const deltas = [[1,0], [0,1], [-1,0], [0,-1]];
function route(rows, seat, maxGates = Infinity, order = deltas) {
  const y = rows.findIndex(row => row.includes(seat));
  const start = [rows[y].indexOf(seat), y];
  const queue = [{ pos:start, path:[], count:0 }];
  const seen = new Map();
  for (const {pos:[x,y], path, count} of queue) {
    if (rows[y][x] === 'G') return path;
    for (const [dx,dy] of order) {
      const pos = [x+dx,y+dy], tile = rows[y+dy]?.[x+dx];
      if (!tile || tile === '#') continue;
      const n = count + Number(tile === 'X' && rows[y][x] !== 'X');
      if (n > maxGates || n >= (seen.get(String(pos)) ?? Infinity)) continue;
      seen.set(String(pos),n);
      queue.push({pos,path:[...path,pos],count:n});
    }
  }
}

test('every start has to cross at least two bottlenecks on each course', () => {
  assert.ok(levels.length >= 12);
  assert.equal(new Set(levels.map(l => l.name)).size, levels.length);
  assert.equal(new Set(levels.map(l => l.rows.join(''))).size, levels.length);
  for (const level of levels) {
    const { name } = level;
    const { rows } = new Race(level,7);
    assert.equal(rows.length,9,name);
    assert.ok(rows.every(row => row.length === 15),name);
    const all = rows.join('');
    assert.match(all,/^[#.1234567GXIM<>^v]+$/,name);
    for (const symbol of '1234567G') assert.equal(all.split(symbol).length, 2, name);
    for (const seat of '1234567') {
      assert.ok(route(rows,seat),name+' missing route for '+seat);
      assert.equal(route(rows,seat,1),undefined,name+' shortcut for '+seat);
    }
  }
});

for(const count of [4,5,6,7]) test(count+' independent 15 Hz analogue sticks can finish every map before timeout', () => {
  for (const level of levels) {
    const race = new Race(level,count);
    const paths = Array.from('1234567'.slice(0,count), (seat,i) =>
      route(race.rows, seat, Infinity, i % 2 ? [...deltas].reverse() : deltas));
    for (let tick = 0; tick < 15*level.secs && race.status === 'running'; tick++) {
      const hands = race.cars.map((car,i) => {
        const path = paths[i];
        while (path.length > 1 && Math.hypot(path[0][0]+.5-car.x, path[0][1]+.5-car.y) < .23) path.shift();
        const dx = path[0][0]+.5-car.x, dy = path[0][1]+.5-car.y;
        const a = Math.atan2(dy,dx) + .06*Math.sin(i+tick);
        const speed = .82 + .04*i;
        return { x:speed*Math.cos(a), y:speed*Math.sin(a) };
      });
      drive(race,4,...hands);
      for (const c of race.cars) {
        const x = Math.floor(c.x), y = Math.floor(c.y);
        assert.notEqual(race.rows[y][x], '#');
        if (!c.finished && race.rows[y][x] === 'X') assert.equal(race.gateOwner(x,y), c.id);
      }
    }
    assert.equal(race.status,'won',level.name+' '+JSON.stringify(race.cars));
    assert.equal(race.done,count);
  }
});

test('teammates can pass outside a gate and separate after crossing paths', () => {
  const race = new Race(levels[0],2);
  drive(race,8,left,right);
  const [a,b] = race.cars;
  assert.ok(Math.abs(a.x-b.x) < .1);
  drive(race,12,up,down);
  assert.ok(b.y-a.y > 1);
});

test('minor phone drift still keeps the tutorial convoy on the straight', () => {
  const race = new Race(levels[0],4);
  const hands = [ .14, -.12, .21, -.23 ].map(y => ({ x:.97, y }));
  drive(race,480,...hands);
  assert.equal(race.status,'won');
});

test('all seven reach the tutorial flag in order just by holding right',()=>{
  const race = new Race(levels[0],7);
  for (let i=0;i<900 && race.status==='running';i++){
    race.step(1/60,Array(7).fill(right));
    const active=race.cars.filter(c=>!c.finished);
    for(let j=1;j<active.length;j++) assert.ok(active[j-1].x-active[j].x>.75);
  }
  assert.equal(race.done,7);
  assert.equal(race.status,'won');
});
