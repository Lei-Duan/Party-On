const convoyEngine = (() => {
  const levels = [
    {
      name: '排队出发', tip: '全员向右推，红灯前自动排队，绿灯亮了继续走。', secs: 30,
      largeStart: {3:'#.....#.#.#...#',4:'#7654321X.XX.G#',5:'#.....#.#.#...#'},
      rows: [
        '###############',
        '###############',
        '##...######..##',
        '#.....#..##...#',
        '#4321.X..XX..G#',
        '#.....#..##...#',
        '##...######..##',
        '###############',
        '###############'
      ]
    },
    {
      name: '拐个弯', tip: '沿底边往右，过闸后向上，最后向右冲线。', secs: 35,
      rows: [
        '###############',
        '######....#...#',
        '######..X.X..G#',
        '######..#.#...#',
        '#######X#######',
        '#46..#..#######',
        '#251.X..#######',
        '#37..#..#######',
        '###############'
      ]
    },
    {
      name: '回头看', tip: '从右边出发，先往左，下坡后折返，向右穿过两道闸。', secs: 40,
      rows: [
        '###############',
        '#...#....#.743#',
        '#...X....X.512#',
        '#..##....#..6.#',
        '##X############',
        '#...#...#.....#',
        '#...X...X...G.#',
        '#...#...#.....#',
        '###############'
      ]
    },
    {
      name: '两路会合', tip: '上下两组在左边会合，沿中路穿过双闸，再向上转。', secs: 40,
      rows: [
        '###############',
        '#4..#####.....#',
        '#26.#####....G#',
        '##.########X###',
        '#....XX...X..##',
        '##.####...#..##',
        '#15.###########',
        '#37.###########',
        '###############'
      ]
    },
    {
      name: '三重发夹弯', tip: '去右边，回来左边，最后再向右。别停在弯道里的红灯下。', secs: 45,
      rows: [
        '###############',
        '#4367#....#...#',
        '#215.X....X...#',
        '############X##',
        '#....X....X...#',
        '##X############',
        '#....X...XX..G#',
        '#....#...##...#',
        '###############'
      ]
    },
    {
      name: '糖浆街区', tip: '糖浆会拖慢车速。两条路都能走，看准谁先到闸口。', secs: 42,
      rows: [
        '###############',
        '#57.#..MMM...##',
        '#13.#..###.#..#',
        '#...X..###.#..#',
        '#...#..###.X..#',
        '#24.#..###.#..#',
        '#6..#..MMM.#X##',
        '############.G#',
        '###############'
      ]
    },
    {
      name: '冰湖急转', tip: '冰面松手还会滑一小段，进弯前提前转向。', secs: 45,
      rows: [
        '###############',
        '#...#.....#...#',
        '#.G.X.III.X...#',
        '#...#.....#II.#',
        '############X##',
        '#6..#..###.II.#',
        '#215X..III....#',
        '#437#..###....#',
        '###############'
      ]
    },
    {
      name: '快递分拣线', tip: '箭头会推着车走。通过传送带后向下，再从底部绕回左边。', secs: 43,
      rows: [
        '###############',
        '#437#....#....#',
        '#215X.>>>X..v.#',
        '#6..#....#..v.#',
        '############X##',
        '#...#....#..v.#',
        '#.G.X.<<<X....#',
        '#...#....#....#',
        '###############'
      ]
    },
    {
      name: '双层环岛', tip: '起步先通过左边的闸，环岛上下都能走，出口在右边。', secs: 45,
      rows: [
        '###############',
        '####...>>>..###',
        '#4.#.######.###',
        '#26#I######I###',
        '#..X.######.X.#',
        '#15#M######M#.#',
        '#37#.######.#X#',
        '####...>>>..#G#',
        '###############'
      ]
    },
    {
      name: '风车小径', tip: '左右两组先在上方会合，沿中轴向下，再逆着箭头出弯。', secs: 50,
      rows: [
        '###############',
        '#43..X...X..12#',
        '#6...#.v.#..57#',
        '#######X#######',
        '#..I....#.....#',
        '#.#######.###.#',
        '#X#######X###G#',
        '#..<<X.....####',
        '###############'
      ]
    },
    {
      name: '四方集结', tip: '从四角向中间汇合，穿过中间的窄桥，向右绕上终点。', secs: 53,
      rows: [
        '###############',
        '#15.#.62#..G..#',
        '#...#.II####.##',
        '##.##..#####X##',
        '#...X...X.>>..#',
        '##.##..#####.##',
        '#...#.MM#######',
        '#37.#..4#######',
        '###############'
      ]
    },
    {
      name: '糖霜螺旋', tip: '沿外圈顺时针绕回左侧，在糖浆坡上转弯，向内圈冲刺。', secs: 55,
      largeStart: {1:'#7654321X>>X..#'},
      rows: [
        '###############',
        '#4321.X.>>>X..#',
        '############I.#',
        '#..X..MMX..#X##',
        '#^#######.G#..#',
        '#X##########v.#',
        '#..X.III.X.<<.#',
        '#..#.....#....#',
        '###############'
      ]
    }
  ];

  const radius = .31;
  const speed = 3.6;
  const belts = { '>':[1,0], v:[0,1], '<':[-1,0], '^':[0,-1] };
  const directions = [[1,0], [0,1], [-1,0], [0,-1]];

  // Adjacent X cells share a single reservation, including at a bend.
  function makeGates(rows) {
    const grid = rows.map(row => Array(row.length));
    const gates = [];
    rows.forEach((row,y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] !== 'X' || grid[y][x]) continue;
        const gate = { owner: null, queue: [] };
        gates.push(gate);
        const fill = (i,j) => {
          if (rows[j]?.[i] !== 'X' || grid[j][i]) return;
          grid[j][i] = gate;
          for (const [dx,dy] of directions) fill(i+dx,j+dy);
        };
        fill(x,y);
      }
    });
    return { grid, gates };
  }

  class Race {
    constructor(level, n) {
      // The two single-file starts need a longer lane. Keep the original
      // approach for smaller crews, and render the same rows we collide with.
      this.rows = n > 4 && level.largeStart
        ? level.rows.map((row,y) => level.largeStart[y] ?? row)
        : level.rows;
      this.secs = this.left = level.secs;
      this.elapsed = this.done = 0;
      this.status = 'running';
      const { grid, gates } = makeGates(this.rows);
      this.grid = grid;
      this.gates = gates;
      this.requests = [];
      this.velocity = Array.from({length:n+1}, () => ({ x:0, y:0 }));
      this.cars = Array.from({length:n}, (_,i) => {
        const id = i+1;
        const y = this.rows.findIndex(row => row.includes(id));
        const x = this.rows[y].indexOf(id);
        return { id, x:x+.5, y:y+.5, angle:0, finished:false, waiting:false };
      });
    }

    gateOwner(x,y) {
      return this.grid[y]?.[x]?.owner?.id || 0;
    }

    touches(x,y,tile) {
      for (let j = Math.floor(y-radius); j <= y+radius; j++) {
        for (let i = Math.floor(x-radius); i <= x+radius; i++) {
          if ((this.rows[j]?.[i] ?? '#') === tile) return true;
        }
      }
      return false;
    }

    gateAt(x,y) {
      for (let j = Math.floor(y-radius); j <= y+radius; j++) {
        for (let i = Math.floor(x-radius); i <= x+radius; i++) {
          const gate = this.grid[j]?.[i];
          if (gate) return gate;
        }
      }
      return null;
    }

    steer(car, hand, dt) {
      const tile = this.rows[Math.floor(car.y)][Math.floor(car.x)];
      let stickX = hand?.x || 0, stickY = hand?.y || 0;
      // Small off-axis errors accumulate across the length of a phone-controlled straight.
      if (Math.abs(stickY) < Math.abs(stickX)*.25) stickY = 0;
      if (Math.abs(stickX) < Math.abs(stickY)*.25) stickX = 0;
      const strength = Math.hypot(stickX,stickY);
      const scale = strength < .08 ? 0 : (tile === 'M' ? .5 : 1) / Math.max(1,strength);
      const [beltX,beltY] = belts[tile] || [0,0];
      const velocity = this.velocity[car.id];
      const grip = tile === 'I' ? 1 - Math.exp(-10*dt) : 1;
      velocity.x += (stickX*scale + beltX*.38 - velocity.x)*grip;
      velocity.y += (stickY*scale + beltY*.38 - velocity.y)*grip;
      if (Math.hypot(velocity.x,velocity.y) < .02) velocity.x = velocity.y = 0;
      else car.angle = Math.atan2(velocity.y,velocity.x);
    }

    // A driver who turns just before a narrow lane can keep pushing into the turn.
    align(across, ahead, horizontal, step) {
      for (const offset of [0,-1,1]) {
        const center = Math.floor(across)+offset+.5;
        const diff = center - across;
        if (Math.abs(diff) > .78) continue;
        if (horizontal ? this.touches(ahead,center,'#') : this.touches(center,ahead,'#')) continue;
        return Math.sign(diff) * Math.min(Math.abs(diff),step);
      }
      return 0;
    }

    move(car, dt) {
      car.waiting = false;
      const { x:dx, y:dy } = this.velocity[car.id];
      const strength = Math.hypot(dx,dy);
      if (!strength) return;
      const distance = speed*dt;
      let x = car.x + dx*distance, y = car.y + dy*distance;
      if (Math.abs(dx) > 3*Math.abs(dy) && this.touches(x,car.y,'#')) {
        y = car.y + this.align(car.y,x,true,distance);
      } else if (Math.abs(dy) > 3*Math.abs(dx) && this.touches(car.x,y,'#')) {
        x = car.x + this.align(car.x,y,false,distance);
      }
      if (this.touches(x,car.y,'#')) x = car.x;
      if (this.touches(x,y,'#')) y = car.y;
      // Maintain space in a line, but allow overtaking a stopped teammate off the gate.
      for (const front of this.cars) {
        const v = this.velocity[front.id];
        if (front === car || front.finished || (!v.x && !v.y)) continue;
        const ax = front.x-x, ay = front.y-y;
        if (ax*ax + ay*ay >= .88*.88 || Math.cos(front.angle-car.angle) < .9) continue;
        if ((ax*dx + ay*dy) / strength > .35) {
          car.waiting = true;
          return;
        }
      }

      const next = this.gateAt(x,y);
      if (next && next.owner !== car) {
        if (!next.queue.includes(car)) next.queue.push(car);
        if (next.owner || next.queue[0] !== car) {
          car.waiting = true;
          this.requests[car.id] = next;
          return;
        }
        next.queue.shift();
        next.owner = car;
      }
      const previous = this.gateAt(car.x,car.y);
      car.x = x;
      car.y = y;
      if (previous && previous !== next) previous.owner = null;
      if (this.touches(x,y,'G')) {
        if (next) next.owner = null;
        car.finished = true;
        this.done++;
      }
    }

    step(dt, hands = []) {
      if (this.status !== 'running' || dt <= 0) return;
      dt = Math.min(dt, this.left);
      for (const [i,car] of this.cars.entries()) {
        if (car.finished) continue;
        this.requests[car.id] = null;
        this.steer(car, hands[i], dt);
      }
      this.cars.forEach(car => {
        if (!car.finished) this.move(car, dt);
      });
      for (const gate of this.gates) {
        // A released stick must never leave an abandoned ticket blocking the queue.
        if (gate.queue.length) gate.queue = gate.queue.filter(car => this.requests[car.id] === gate);
      }
      this.elapsed += dt;
      if (this.secs - this.elapsed < 1e-9) this.elapsed = this.secs;
      this.left = this.secs - this.elapsed;
      if (this.done === this.cars.length) this.status = 'won';
      else if (!this.left) this.status = 'timeout';
    }
  }

  return { levels, Race };
})();
