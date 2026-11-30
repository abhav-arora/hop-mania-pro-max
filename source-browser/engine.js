(function (root) {
  'use strict';

  const PERIOD = 48;
  const MAX_CROSSING_WIDTH = 8;
  const WEAK_LOG_HOLD = 2.4;
  const WEAK_LOG_SUBMERSION = 3;
  const mod = (n, m) => ((n % m) + m) % m;
  const smooth = t => t * t * (3 - 2 * t);

  function random(seed) {
    return () => {
      seed |= 0;
      seed = (seed + 0x6D2B79F5) | 0;
      let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
      value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
      return ((value ^ value >>> 14) >>> 0) / 4294967296;
    };
  }

  // Widths are in playable rows. The opening has fixed traffic phases as well
  // as fixed geometry, so a player can learn the same crossing on a retry.
  const LEVELS = [
    {name: 'Level 1 / Market Mile', stretches: [
      ['grass',3], ['road',5,3,'reverse'], ['grass',1], ['river',4],
      ['grass',1], ['road',3,1,'rocket']]},
    {name: 'Level 2 / Switchback', stretches: [
      ['grass',1], ['road',6,3,'weaver'], ['grass',1], ['rail',1],
      ['grass',1], ['river',6,2,'log'], ['grass',1]]},
    {name: 'Level 3 / The Interchange', stretches: [
      ['grass',1], ['road',7,3,'reverse'], ['grass',1], ['river',7],
      ['grass',1], ['rail',1], ['grass',1]]}
  ];
  const OPENING_SEED = 36481;
  const opening = [];
  function appendStretch(rows, stage, kind, width, eventIndex, prank) {
    const start = rows.length;
    for (let index = 0; index < width; index++) {
      rows.push({stage, start, width, index, kind, event: index === eventIndex ? prank : null});
    }
  }
  for (const level of LEVELS) {
    for (const stretch of level.stretches) appendStretch(opening, level.name, ...stretch);
  }

  // Generate a whole crossing on demand. Reconstructing a distant row or
  // revisiting a bank yields the same course for the lifetime of this run.
  function extendCourse(rows, seed) {
    const rand = random(seed + rows.length * 104729);
    const kind = rand() < .5 ? 'road' : 'river';
    const width = 4 + Math.floor(rand() * (MAX_CROSSING_WIDTH - 3));
    const eventIndex = rand() < .65 ? 1 + Math.floor(rand() * (width - 1)) : -1;
    const prank = kind === 'river' ? 'log' : ['reverse','rocket','weaver'][Math.floor(rand()*3)];
    appendStretch(rows, 'Endless', kind, width, eventIndex, prank);
    appendStretch(rows, 'Endless', 'grass', 1);
    if (rand() < .23) {
      appendStretch(rows, 'Endless', 'rail', 1);
      appendStretch(rows, 'Endless', 'grass', 1);
    }
  }

  function makeLane(seed, row, stretch) {
    const rand = random(seed + 7919 * row);
    const {kind, event, index, width, start, stage} = stretch;
    const riverBand = kind === 'river' ? stretch : null;
    const roadBand = kind === 'road' ? stretch : null;
    const pattern = random(seed + 271 * start);
    const baseDir = pattern() < .5 ? -1 : 1;
    let dir = rand() < .5 ? -1 : 1;
    if (riverBand) dir = index % 2 ? -baseDir : baseDir;
    if (roadBand) dir = index < Math.ceil(width / 2) ? baseDir : -baseDir;
    // Interleaving pace bands guarantees a mix even on a four-lane crossing.
    // Within a band all values are continuous and individual drivers ease on/off.
    const pace = mod(index + Math.floor(pattern() * 4), 4);
    const speed = riverBand ? .61 + .31 * pace + rand() * .26 :
      .95 + .67 * pace + rand() * .8 + Math.min(row, 100) * .004;
    const alignment = rand() * (riverBand ? 2.8 : 9.6);
    const objects = [];
    if (kind === 'river' || (kind === 'road' && event !== 'rocket')) {
      // Sample one vehicle per slot: the spacing constraint applies across
      // the wrap seam too. Road lanes have 4–5 vehicles per 48 tiles.
      const count = kind === 'river' ? 8 : 4 + Math.floor(rand() * 2);
      const slotWidth = PERIOD / count;
      for (let i = 0; i < count; i++) {
        let type;
        if (kind === 'river') type = 'log';
        else {
          const body = rand();
          type = body < .16 ? 'truck' : body < .34 ? 'van' : body < .55 ? 'taxi' : 'car';
        }
        let length = {truck: 2.45, van: 1.7, car: 1.18, taxi: 1.3}[type];
        if (type === 'log') length = 2.75 + rand() * .75;
        const object = {
          x: -14 + alignment + i * slotWidth + rand() * (kind === 'river' ? 1 : 2.3),
          length, type, color: Math.floor(rand() * 5), phase: rand() * Math.PI * 2,
          paceAmount: type === 'log' ? .14 + rand() * .17 : .42 + rand() * .47,
          paceRate: .58 + rand() * .36,
          driver: event === 'weaver' ? 'weaver' : 'regular'
        };
        if (type === 'log') {
          object.slot = i;
          object.weak = mod(i + (riverBand ? riverBand.index + 2 : row), 3) === 0;
          if (riverBand) {
            object.length += .45;
            object.x = 5 + (i - 3) * slotWidth + alignment - 1.4
              + Math.sin(object.phase) * .42 - object.length / 2;
          }
        }
        objects.push(object);
      }
    }

    const trees = [];
    if (kind === 'grass' && row >= 3) {
      for (let i = 0; i < 2; i++) {
        // The current can carry a rider to any column. Keep both banks open
        // so leaving a log never requires a sideways hop around a tree.
        const verge = i === 0 ? -1 : 11;
        trees.push(verge + (rand() - .5) * .4);
      }
    }
    return {row, kind, dir, speed, event, stage, roadBand, riverBand, objects, trees,
      boardings: new Map(), phase: rand() * 8, activated: null, flipped: null};
  }

  const CUES = {
    rocket: 'SONIC CAR', reverse: 'WRONG WAY', weaver: 'SWERVING', log: 'TRICK CURRENT'
  };
  const EVENTS = {
    rocket: 'That empty express lane? Listen for the sonic car.',
    reverse: 'Blinkers on. This lane is about to change its mind.',
    weaver: 'Wobbly wheels. Give this driver a little extra room.',
    log: 'The logs just switched directions!'
  };

  class World {
    constructor(seed = Date.now()) {
      this.seed = seed;
      this.lanes = new Map();
      this.reset();
    }

    reset() {
      this.lanes.clear();
      this.course = opening.slice();
      this.riddenLog = null;
      this.time = this.row = this.score = this.visualRow = this.camera = 0;
      this.x = this.visualX = 5;
      this.facing = 1;
      this.hop = this.swing = null;
      this.dead = this.paused = this.swimming = false;
      this.reason = this.crashKind = '';
      this.crashDir = 1;
      this.sprint = this.sprintCD = this.swingCD = this.swim = this.swimCD = 0;
      this.logs = new Set();
      this.crossedTrains = new Set();
      this.closeCallRows = new Set();
      this.closeCalls = 0;
      this.lastCloseCall = null;
      this.missions = new Set();
      this.particles = [];
      this.message = '';
      this.messageTime = 0;
    }

    lane(row) {
      if (!this.lanes.has(row)) {
        while (row >= this.course.length) extendCourse(this.course, this.seed);
        this.lanes.set(row, makeLane(row < opening.length ? OPENING_SEED : this.seed, row, this.course[row]));
      }
      return this.lanes.get(row);
    }

    // The displacement remains continuous at every reversal. Riders use the
    // same difference as the sprites, even when the flip happens mid-frame.
    travel(lane, time = this.time) {
      let seconds = time;
      if (lane.flipped !== null && time > lane.flipped) seconds = 2 * lane.flipped - time;
      if (lane.event === 'reverse' && lane.activated !== null) {
        const start = lane.activated + 1.1;
        if (time > start) {
          const phase = mod(time - start, 7);
          seconds = start - (phase < 3.5 ? phase : 7 - phase);
        }
      }
      return seconds * lane.speed * lane.dir;
    }

    objectTravel(lane, object, time = this.time) {
      const travel = this.travel(lane, time);
      if (!object.paceAmount) return travel;
      // Modulate by distance so reversing traffic retraces a continuous path.
      return travel + object.paceAmount * Math.sin(travel * object.paceRate + object.phase);
    }

    direction(lane) {
      if (lane.flipped !== null && this.time >= lane.flipped) return -lane.dir;
      if (lane.event === 'reverse' && lane.activated !== null) {
        const t = this.time - lane.activated - 1.1;
        if (t >= 0 && mod(t, 7) < 3.5) return -lane.dir;
      }
      return lane.dir;
    }

    rocketPhase(lane) {
      if (lane.activated === null) return -1;
      return mod(this.time - lane.activated, 7.6);
    }

    logCondition(lane, log) {
      const boarded = lane.boardings.get(log.slot);
      if (!log.weak || boarded === undefined) {
        return {submerged: false, sinkProgress: 0, surfaceProgress: 0};
      }
      const age = this.time - boarded;
      const remaining = WEAK_LOG_HOLD + WEAK_LOG_SUBMERSION - age;
      if (remaining <= 0) return {submerged: false, sinkProgress: 0, surfaceProgress: 0};
      return {
        submerged: age >= WEAK_LOG_HOLD,
        sinkProgress: Math.min(1, age / WEAK_LOG_HOLD),
        surfaceProgress: Math.max(0, 1 - remaining / .4)
      };
    }

    objects(lane) {
      if (lane.event === 'rocket') {
        const t = this.rocketPhase(lane) - 1.15;
        if (t < 0 || t > 1.25) return [];
        return [{x: lane.dir === 1 ? -8 + t * 25 : 17 - t * 25,
          type: 'rocket', length: 1.7, color: 1, dir: lane.dir, rowOffset: 0, driver: 'regular'}];
      }

      const dir = this.direction(lane);
      return lane.objects.map(o => {
        const wave = this.time * 2.6 + o.phase;
        const weaving = o.driver === 'weaver';
        return {...o, ...(o.type === 'log' ? this.logCondition(lane, o) : {}), dir,
          x: mod(o.x + this.objectTravel(lane, o) + (weaving ? .48 * Math.sin(wave) : 0) + 14, PERIOD) - 14,
          rowOffset: weaving ? .23 * Math.sin(wave * 1.52) : 0};
      });
    }

    laneCue(lane) {
      if (!lane.event) return null;
      let intensity = .25;
      if (lane.event === 'rocket') {
        const phase = this.rocketPhase(lane);
        if (phase >= 0 && phase < 1.15) intensity = .68 + .3 * Math.sin(phase * 22);
        else if (phase >= 1.15 && phase < 2.4) intensity = 1;
      } else if (lane.event === 'log' && lane.flipped !== null) intensity = .9;
      else if (lane.event === 'reverse' && lane.activated !== null) {
        const phase = mod(this.time - lane.activated - 1.1, 3.5);
        if (phase > 2.55 || phase < .65) intensity = .9;
      } else if (lane.event === 'weaver') intensity = .65;
      return {kind: lane.event, label: CUES[lane.event], dir: this.direction(lane), intensity};
    }

    warnAhead() {
      const lane = this.lane(this.row + 1);
      if (!lane.event || lane.activated !== null) return;
      lane.activated = this.time;
      if (lane.event !== 'log') this.say(EVENTS[lane.event]);
    }

    train(lane) {
      const phase = mod(this.time + lane.phase, 10);
      return {warning: phase >= 4.8 && phase < 6.2, active: phase >= 6.2 && phase < 8.1,
        x: -18 + (phase - 6.2) * 26};
    }

    trainHits(lane, x) {
      const train = this.train(lane);
      return train.active && x >= train.x - 12.94 && x <= train.x + .94;
    }

    say(message) {
      this.message = message;
      this.messageTime = 2.4;
    }

    move(dx, dy) {
      if (this.dead || this.paused || this.hop || this.swing) return false;
      if (dx !== 0 || (dy !== 1 && dy !== -1)) return false;
      const toX = this.x;
      const toRow = this.row + dy;
      if (toX < -.5 || toX > 10.5 || toRow < 0 || toRow < this.score - MAX_CROSSING_WIDTH - 1) return false;
      const lane = this.lane(toRow);
      if (lane.trees.includes(Math.round(toX))) return false;
      const duration = this.sprint > 0 ? .105 : .19;
      this.facing = dy;
      this.hop = {x: this.x, row: this.row, toX, toRow, t: 0, duration, closeCall: false};
      this.watchBumper(this.hop);
      this.swimming = false;
      if (lane.event === 'log' && lane.flipped === null && dy !== 0 &&
          this.objects(lane).some(o => toX >= o.x - .4 && toX <= o.x + o.length + .4)) {
        lane.flipped = this.time + duration * .3;
        this.say(EVENTS.log);
      }
      return true;
    }

    activateSprint() {
      if (this.score < 15 || this.sprintCD > 0 || this.dead || this.paused) return false;
      this.sprint = 2.5;
      this.sprintCD = 8;
      this.say('Sprint! Your next hops are faster.');
      return true;
    }

    activateSwing() {
      if (this.score < 35 || this.swingCD > 0 || this.swing || this.hop || this.dead || this.paused) return false;
      let target = this.row + 4;
      while (this.lane(target).kind !== 'grass') target++;
      this.facing = 1;
      this.swing = {x: this.x, row: this.row, target, t: 0, duration: 1.15};
      this.swingCD = 10;
      this.swimming = false;
      this.say('Web attached!');
      return true;
    }

    activateSwim() {
      if (this.score < 8 || this.swimCD > 0 || this.dead || this.paused) return false;
      this.swim = 4;
      this.swimCD = 12;
      this.say('Swim! Open water is safe for four seconds.');
      return true;
    }

    die(reason, kind = 'traffic', dir = 1) {
      if (this.dead) return;
      this.dead = true;
      this.reason = reason;
      this.crashKind = kind;
      this.crashDir = dir;
      this.sprint = this.swim = 0;
      this.burst(this.visualX, this.visualRow, 22);
    }

    burst(x, row, n = 12) {
      for (let i = 0; i < n; i++) {
        this.particles.push({x, row, z: 15, vx: (Math.random() - .5) * 4,
          vy: (Math.random() - .5) * 3, vz: 40 + Math.random() * 55, life: 1});
      }
    }

    landed() {
      this.score = Math.max(this.score, this.row);
      const lane = this.lane(this.row);
      if (lane.kind === 'river') this.logs.add(this.row);
      if (lane.kind === 'rail') this.crossedTrains.add(this.row);
      this.warnAhead();
      const awards = [
        ['swim', this.score >= 8, 'Swim unlocked! Press E before you hit the water.'],
        ['sprint', this.score >= 15, 'Sprint unlocked! Press Shift to run.'],
        ['swing', this.score >= 35, 'Web swing unlocked! Press Space to swing.'],
        ['logs', this.logs.size >= 5, 'River Rider! You crossed five river lanes.'],
        ['rail', this.crossedTrains.size >= 3, 'Track Star! You crossed three railways.'],
        ['explorer', this.score >= 100, 'World Tour! 100 crossings.']
      ];
      for (const [id, earned, message] of awards) {
        if (!earned || this.missions.has(id)) continue;
        this.missions.add(id);
        this.say(message);
        this.burst(this.x, this.row, 22);
      }
    }

    update(dt) {
      dt = Math.min(dt, .04);
      if (this.paused) return;
      this.messageTime = Math.max(0, this.messageTime - dt);
      for (const p of this.particles) {
        p.x += p.vx * dt; p.row += p.vy * dt; p.z += p.vz * dt;
        p.vz -= 180 * dt; p.life -= dt;
      }
      this.particles = this.particles.filter(p => p.life > 0);
      if (this.dead) return;
      const previous = this.time;
      this.time += dt;
      this.sprint = Math.max(0, this.sprint - dt);
      this.sprintCD = Math.max(0, this.sprintCD - dt);
      this.swingCD = Math.max(0, this.swingCD - dt);
      this.swim = Math.max(0, this.swim - dt);
      this.swimCD = Math.max(0, this.swimCD - dt);

      if (this.swing) this.updateSwing(dt);
      else if (this.hop) this.updateHop(dt);
      else {
        const lane = this.lane(this.row);
        if (lane.kind === 'river' && this.riddenLog) {
          this.x += this.objectTravel(lane, this.riddenLog) - this.objectTravel(lane, this.riddenLog, previous);
        }
        this.visualX = this.x;
        this.visualRow = this.row;
        this.checkHazards();
      }
      this.camera += (this.visualRow - this.camera) * Math.min(1, dt * 6);
    }

    updateSwing(dt) {
      const s = this.swing;
      s.t = Math.min(1, s.t + dt / s.duration);
      const progress = smooth(s.t);
      this.visualX = s.x + (5 - s.x) * progress;
      this.visualRow = s.row + (s.target - s.row) * progress;
      if (s.t === 1) {
        this.x = 5;
        this.row = s.target;
        this.swing = null;
        this.landed();
      }
    }

    updateHop(dt) {
      const h = this.hop;
      h.t = Math.min(1, h.t + dt / h.duration);
      const progress = smooth(h.t);
      this.visualX = h.x + (h.toX - h.x) * progress;
      this.visualRow = h.row + (h.toRow - h.row) * progress;
      this.watchBumper(h);
      if (h.t < 1) {
        this.checkTraffic(this.visualX, this.visualRow);
        return;
      }
      this.x = h.toX;
      this.row = h.toRow;
      this.hop = null;
      this.checkHazards();
      if (!this.dead) {
        if (h.closeCall) {
          this.closeCallRows.add(h.row);
          this.closeCalls = this.closeCallRows.size;
          this.lastCloseCall = { x: this.x, row: this.row, time: this.time };
          this.burst(this.x, this.row, 7);
        }
        this.landed();
      }
    }

    watchBumper(hop) {
      if (hop.closeCall || hop.row === hop.toRow || this.closeCallRows.has(hop.row)) return;
      const lane = this.lane(hop.row);
      if (lane.kind !== 'road') return;
      for (const vehicle of this.objects(lane)) {
        if (Math.abs(hop.row + vehicle.rowOffset - this.visualRow) > .41) continue;
        const gap = Math.max(vehicle.x - this.visualX, this.visualX - vehicle.x - vehicle.length);
        if (gap > .16 && gap < .5) {
          hop.closeCall = true;
          break;
        }
      }
    }

    checkTraffic(x, row) {
      // Weavers stay on their own road. Check both nearby row centers as the
      // rider hops between them so collision and paint use the same position.
      const rows = Number.isInteger(row) ? [row] : [Math.floor(row), Math.ceil(row)];
      for (const r of rows) {
        const lane = this.lane(r);
        if (lane.kind === 'rail' && Math.abs(r - row) < .43 && this.trainHits(lane, x)) {
          this.die('The crossing light tried to tell you.', 'train');
          return;
        }
        if (lane.kind !== 'road') continue;
        const car = this.objects(lane).find(o => Math.abs(r + o.rowOffset - row) <= .41 &&
          x > o.x - .16 && x < o.x + o.length + .16);
        if (!car) continue;
        let reason = 'That bumper had right of way.';
        if (car.type === 'rocket') reason = 'Your feet arrived three lanes before you did.';
        else if (lane.event === 'weaver') reason = 'That driver took the corners personally.';
        else if (lane.event === 'reverse') reason = 'Both ways. Even after you looked both ways.';
        this.die(reason, car.type === 'rocket' ? 'rocket' : 'traffic', car.dir);
        return;
      }
    }

    checkHazards() {
      if (this.x < -.5 || this.x > 10.5) {
        this.die('The river carried you off the map.', 'water');
        return;
      }
      const lane = this.lane(this.row);
      this.swimming = false;
      this.riddenLog = null;
      if (lane.kind === 'river') {
        const platform = this.objects(lane).find(o =>
          this.x > o.x + .04 && this.x < o.x + o.length - .04);
        if (platform && !platform.submerged) this.riddenLog = platform;
        if (platform && platform.weak && !platform.submerged) {
          const boarded = lane.boardings.get(platform.slot);
          if (boarded === undefined || this.time - boarded >= WEAK_LOG_HOLD + WEAK_LOG_SUBMERSION) {
            lane.boardings.set(platform.slot, this.time);
          }
        }
        if (!platform || platform.submerged) {
          this.swimming = this.swim > 0;
          if (!this.swimming) {
            const reason = platform ? 'That cracked log went under. Hop away when it starts to shudder.'
              : 'Splash! Aim for a log or activate swim before landing.';
            this.die(reason, 'water');
          }
        }
      }
      this.checkTraffic(this.x, this.row);
    }
  }

  if (typeof module !== 'undefined') module.exports = {World, random, mod};
  else root.HopWorld = World;
})(typeof window !== 'undefined' ? window : globalThis);
