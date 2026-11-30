'use strict';

const assert = require('node:assert/strict');
const {World} = require('./engine.js');

function advance(world, seconds) {
  for (let left = seconds; left > 1e-9; left -= .02) world.update(Math.min(.02, left));
}

function approach(world, lane) {
  world.row = world.visualRow = world.score = lane.row - 1;
  world.landed();
}

const walker = new World(531);
assert.equal(walker.facing, 1, 'new run faces the road ahead');
assert.equal(walker.move(0, -1), false, 'the starting boundary blocks retreat');
assert.equal(walker.facing, 1);
assert(walker.move(0, 1));
advance(walker, .22);
walker.lane(0).trees.push(5);
assert.equal(walker.move(0, -1), false, 'blocked destination cannot turn the animal');
assert.equal(walker.facing, 1);
walker.lane(0).trees.length = 0;
assert(walker.move(0, -1));
assert.equal(walker.facing, -1, 'accepted retreat turns before takeoff');
assert.equal(walker.move(0, 1), false, 'input during a hop cannot turn the animal');
assert.equal(walker.facing, -1);
advance(walker, .22);
assert.equal(walker.row, 0);
assert.equal(walker.facing, -1, 'keep the landing orientation while idle');
for (const [dx, dy] of [[1, 0], [-1, 0], [1, 1], [0, 0], [0, 2]]) {
  assert.equal(walker.move(dx, dy), false);
  assert.equal(walker.hop, null);
  assert.equal(walker.x, 5);
  assert.equal(walker.facing, -1);
}
walker.score = 35;
assert(walker.activateSwing());
assert.equal(walker.facing, 1, 'web carries a retreating animal forward');
advance(walker, 1.2);
assert.equal(walker.facing, 1);
walker.score = walker.row;
walker.lane(walker.row - 1).kind = 'grass';
walker.lane(walker.row - 1).trees = [];
assert(walker.move(0, -1));
assert.equal(walker.facing, -1);
walker.reset();
assert.equal(walker.facing, 1);

// Catch a log on its left edge, ride a fraction of a tile, then hop to shore.
// Snapping x to an integer would create a visible lateral jump without input.
const rider = new World(12);
const ferry = rider.lane(1);
ferry.kind = 'river';
ferry.speed = .8;
ferry.dir = 1;
ferry.objects = [{x: 4, length: 3.25, type: 'log', phase: 0, driver: 'regular'}];
assert(rider.move(0, 1));
advance(rider, .45);
assert(!rider.dead);
assert.equal(rider.row, 1);
const launchX = rider.x;
assert(launchX > 5.1 && launchX < 5.4, 'the log carries the animal sideways');
assert(rider.move(0, 1));
advance(rider, .08);
assert.equal(rider.visualX, launchX, 'forward flight preserves the fractional launch column');
advance(rider, .14);
assert(!rider.dead);
assert.equal(rider.row, 2);
assert.equal(rider.x, launchX);

// A rider keeps the same offset from a specific moving trunk, even as its
// speed changes. The adjacent channel carries the rider the other way.
const drift = new World(81);
const channel = drift.lane(9);
drift.row = drift.visualRow = channel.row;
const trunk = drift.objects(channel).find(log => log.x > 1 && log.x < 7);
drift.x = drift.visualX = trunk.x + trunk.length / 2;
drift.checkHazards();
advance(drift, .6);
const movedTrunk = drift.objects(channel).find(log => log.slot === trunk.slot);
assert(Math.abs(drift.x - movedTrunk.x - trunk.length / 2) < 1e-9);
assert.equal(drift.lane(10).dir, -channel.dir);

const world = new World(42);
assert.equal(world.move(0, 1), true);
advance(world, .22);
assert.equal(world.score, 1);
world.paused = true;
const frozenTime = world.time;
advance(world, .5);
assert.equal(world.time, frozenTime);
assert.equal(world.move(0, 1), false);
world.paused = false;
assert.equal(world.activateSprint(), false);
assert.equal(world.activateSwing(), false);
assert.equal(world.activateSwim(), false);

let roadCount = 0;
let grassCount = 0;
for (let seed = 0; seed < 20; seed++) {
  const w = new World(seed);
  for (let row = 0; row < 180; row++) {
    const lane = w.lane(row);
    if (lane.kind === 'grass') {
      grassCount++;
      assert(lane.trees.every(x => x < -.5 || x > 10.5),
        'a rider can leave a log at any column and continue along the bank');
    }
    if (lane.kind !== 'road') continue;
    roadCount++;
    if (lane.event !== 'rocket') {
      assert(lane.objects.length <= 5);
      // Empty space also has to survive the lap seam.
      for (let i = 0; i < lane.objects.length; i++) {
        const obj = lane.objects[i];
        const next = lane.objects[(i + 1) % lane.objects.length];
        const gap = (next.x - obj.x - obj.length + 48) % 48;
        assert(gap > 4.5);
      }
    }
  }
  const deck = [6, 15, 21, 29].map(row => {
    return w.lane(row).event;
  });
  assert.equal(new Set(deck).size, 4);
}
assert(roadCount / 3600 > .32);
assert(grassCount / 3600 < .25);
const reference = new World(14);
const retry = new World(77);
for (let r = 0; r < 53; r++) assert.deepEqual(reference.lane(r), retry.lane(r));
assert.notDeepEqual(reference.lane(54), retry.lane(54));
for (const [start, width] of [[3,5], [18,6], [35,7]]) {
  const lanes = Array.from({length:width}, (_,i) => reference.lane(start+i));
  assert(lanes.every((lane,i) => lane.kind === 'road' && lane.roadBand.index === i));
  assert.equal(new Set(lanes.map(lane => lane.speed)).size, width);
  assert.equal(new Set(lanes.map(lane => lane.dir)).size, 2);
}
const trafficLane = reference.lane(3);
const gains = trafficLane.objects.map(car => reference.objectTravel(trafficLane,car,1)-reference.objectTravel(trafficLane,car,0));
assert(Math.max(...gains)-Math.min(...gains) > .05);
const car = trafficLane.objects[0];
assert(Math.abs(reference.objectTravel(trafficLane,car,2)-reference.objectTravel(trafficLane,car,1)-gains[0]) > .01);


const events = {};
for (const row of [6, 15, 21, 29]) events[world.lane(row).event] = world.lane(row);
const rocket = events.rocket;
assert.equal(world.objects(rocket).length, 0);
world.lane(rocket.row - 1).kind = 'grass';
approach(world, rocket);
advance(world, .7);
assert.equal(world.laneCue(rocket).kind, 'rocket');
assert(world.laneCue(rocket).intensity > .3);
assert.equal(world.objects(rocket).length, 0);
advance(world, .98);
const racer = world.objects(rocket)[0];
assert.equal(racer.type, 'rocket');
world.row = rocket.row;
world.x = racer.x + .5;
world.checkHazards();
assert(world.dead);
assert.equal(world.crashKind, 'rocket');
assert.equal(world.crashDir, racer.dir);

const w = new World(42);
const reverse = w.lane(events.reverse.row);
approach(w, reverse);
w.time = 1.0999;
const before = w.objects(reverse)[0];
w.time = 1.1001;
const after = w.objects(reverse)[0];
assert.equal(before.dir, -after.dir);
assert(Math.abs(before.x - after.x) < .001);
w.time = 1.2001;
assert((w.objects(reverse)[0].x - after.x) * after.dir > 0);
const weaver = w.lane(events.weaver.row);
const v = w.objects(weaver)[0];
w.time += .3;
const nextV = w.objects(weaver)[0];
assert.equal(v.driver, 'weaver');
assert.notEqual(nextV.rowOffset, v.rowOffset);
assert(Math.abs(nextV.rowOffset) <= .23);

const river = w.lane(events.log.row);
w.time = 0;
approach(w, river);
const platform = w.objects(river).find(o => o.x >= -.2 && o.x + o.length < 11);
assert(platform);
w.x = w.visualX = Math.round(platform.x + platform.length / 2);
assert(w.move(0, 1));
advance(w, .22);
assert.equal(w.row, river.row);
assert(!w.dead);
assert.equal(w.direction(river), -river.dir);
const oldX = w.x;
advance(w, .1);
assert((w.x - oldX) * river.dir < 0);

w.score = 8;
assert(w.activateSwim());
assert(!w.activateSwim());
w.x = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find(x =>
  w.objects(river).every(o => x < o.x - .1 || x > o.x + o.length + .1));
assert(Number.isFinite(w.x));
w.checkHazards();
assert(w.swimming && !w.dead);
w.swim = .01;
advance(w, .02);
assert(w.dead && w.crashKind === 'water');
w.reset();
assert.equal(w.score, 0);
assert(!w.activateSwim() && !w.activateSprint() && !w.activateSwing());
assert.equal(w.swimCD, 0);
assert.equal(w.logs.size, 0);

w.score = 15;
assert(w.activateSprint());
assert(!w.activateSprint());
w.score = 35;
assert(w.activateSwing());
const landing = w.swing.target;
advance(w, 1.2);
assert.equal(w.row, landing);
assert.equal(w.lane(w.row).kind, 'grass');
assert.equal(w.x, 5);
assert(!w.dead && !w.activateSwing());

// Place a fixed bumper just outside the collision margin. Moving sideways
// cannot collect it. Retreating and crossing again cannot farm the same road.
function stuntSetup(bumperGap) {
  const stunt = new World(19);
  const lane = stunt.lane(2);
  lane.kind = 'road';
  lane.speed = 0;
  lane.objects = [{x: 5 + bumperGap, length: 1.5, type: 'car', phase: 0, driver: 'regular'}];
  stunt.row = stunt.visualRow = 2;
  return stunt;
}
let stunt = stuntSetup(.31);
assert(stunt.move(0, -1));
advance(stunt, .2);
assert.equal(stunt.closeCalls, 1);
assert(stunt.move(0, 1));
advance(stunt, .2);
assert(stunt.move(0, -1));
advance(stunt, .2);
assert.equal(stunt.closeCalls, 1);
stunt.reset();
assert.equal(stunt.closeCalls, 0);
for (const [distance, dx, dy, fatal] of [[.8, 0, -1, false], [.31, -1, 0, false], [.04, 0, -1, true]]) {
  stunt = stuntSetup(distance);
  stunt.move(dx, dy);
  advance(stunt, .22);
  assert.equal(stunt.dead, fatal);
  assert.equal(stunt.closeCalls, 0);
}
stunt = stuntSetup(.31);
stunt.lane(1).kind = 'river';
stunt.move(0, -1);
advance(stunt, .22);
assert(stunt.dead && stunt.closeCalls === 0, 'fatal landings earn no stunt');

// Check both the map and the actual sequence of takeoffs/landings. Merely
// checking each row in isolation misses mutually incompatible timing windows.
for (const seed of [0, 42, 219, 531]) {
  const course = new World(seed);
  const bands = [];
  for (let row = 0; row < 150; row++) {
    const band = course.lane(row).riverBand;
    if (!band || band.index !== 0) continue;
    bands.push(band);
    assert.equal(band.start, row);
    assert.equal(course.lane(row - 1).kind, 'grass');
    assert.equal(course.lane(row + band.width).kind, 'grass');
    const speeds = new Set();
    let previousDirection;
    for (let index = 0; index < band.width; index++) {
      const channel = course.lane(row + index);
      assert.equal(channel.kind, 'river');
      assert.equal(channel.riverBand.index, index);
      assert.equal(channel.riverBand.start, row);
      speeds.add(channel.speed);
      const platforms = course.objects(channel);
      assert(platforms.some(log => log.weak) && platforms.some(log => !log.weak),
        'each generated current offers visibly distinct weak and stable logs');
      assert.equal(new Set(platforms.map(log => log.slot)).size, platforms.length);
      if (index > 0) assert.equal(course.direction(channel), -previousDirection);
      previousDirection = course.direction(channel);
    }
    assert.equal(speeds.size, band.width);
  }
  assert.equal(bands[0].start, 9);
  assert.equal(bands[0].width, 4);
  const wider = bands.find(band => band.width > 4);
  assert(wider, 'later runs of river should be wider than the first');

  for (const band of bands) {
    let crossed = false;
    for (let departure = 17.25; departure <= 47.25 && !crossed; departure += .25) {
      const crossing = new World(seed);
      crossing.time = departure;
      approach(crossing, crossing.lane(band.start));
      // Look one hop ahead. If the next trunk is out of reach, stay on the
      // current one and let it carry us. All actual landings use World.update.
      const bank = band.start + band.width;
      while (!crossing.dead && crossing.row < bank && crossing.time < departure + 28) {
        const target = crossing.lane(crossing.row + 1);
        let ready = target.kind === 'grass';
        if (!ready) {
          const now = crossing.time;
          crossing.time += .20;
          ready = crossing.objects(target).some(log => !log.submerged &&
            crossing.x > log.x + .16 && crossing.x < log.x + log.length - .16);
          crossing.time = now;
        }
        if (ready) {
          assert(crossing.move(0, 1));
          advance(crossing, .20);
        } else advance(crossing, .08);
      }
      crossed = !crossing.dead && crossing.row === band.start + band.width;
      if (crossed) {
        assert.equal(crossing.logs.size, band.width, 'land on every river row');
        assert.equal(crossing.swim, 0);
        assert.equal(crossing.swingCD, 0);
      }
    }
    assert(crossed, `seed ${seed}, row ${band.start}: reachable by waiting, riding and hopping without powers`);
  }
}

// A fixed current isolates the boarding clock from downstream edge deaths.
// Use separate platform slots on the same row to catch a lane-wide timer.
function dock() {
  const world = new World(42);
  const channel = world.lane(9);
  channel.speed = 0;
  channel.objects = [
    {x: 1, length: 2, type: 'log', slot: 0, weak: true},
    {x: 4, length: 2, type: 'log', slot: 1, weak: true},
    {x: 7, length: 2, type: 'log', slot: 2, weak: false}
  ];
  approach(world, channel);
  return {world, channel, at: slot => world.objects(channel).find(log => log.slot === slot)};
}
function board(dock, x) {
  dock.world.x = dock.world.visualX = x;
  assert(dock.world.move(0, 1));
  advance(dock.world, .20);
  assert.equal(dock.world.row, 9);
  assert(!dock.world.dead);
}

const unsafe = dock();
advance(unsafe.world, 8);
assert(unsafe.at(1).weak && !unsafe.at(1).submerged);
assert.equal(unsafe.at(1).sinkProgress, 0, 'untouched logs do not count down');
board(unsafe, 5);
advance(unsafe.world, 2.18);
assert(!unsafe.world.dead && !unsafe.at(1).submerged);
assert(unsafe.at(1).sinkProgress > 0, 'visible sinking warning before losing support');
assert.equal(unsafe.at(0).sinkProgress, 0, 'the next weak slot is on its own clock');
assert.equal(unsafe.at(2).sinkProgress, 0);
unsafe.world.paused = true;
const pausedProgress = unsafe.at(1).sinkProgress;
advance(unsafe.world, 1);
assert.equal(unsafe.at(1).sinkProgress, pausedProgress);
unsafe.world.paused = false;
advance(unsafe.world, .4);
assert(unsafe.at(1).submerged && unsafe.world.dead && unsafe.world.crashKind === 'water');
unsafe.world.reset();
assert(unsafe.world.objects(unsafe.world.lane(9)).every(log => !log.submerged && log.sinkProgress === 0));

const rescue = dock();
board(rescue, 5);
advance(rescue.world, 2.1);
assert(rescue.world.activateSwim());
advance(rescue.world, .5);
assert(rescue.at(1).submerged && rescue.world.swimming && !rescue.world.dead,
  'swim carries the rider when a boarded weak log goes under');
assert(rescue.world.move(0, -1));
advance(rescue.world, .22);
assert.equal(rescue.world.row, 8);
advance(rescue.world, 2.37);
assert(rescue.at(1).submerged && rescue.at(1).surfaceProgress > 0,
  'an approaching log shows a resurfacing cue before it can support the rider');
advance(rescue.world, 1.03);
assert(!rescue.at(1).submerged && rescue.at(1).sinkProgress === 0, 'the same slot resurfaces');
board(rescue, 5);
assert(!rescue.world.swimming, 'resurfaced log supports a fresh landing');
assert.equal(rescue.world.swim, 0);

const sturdy = dock();
board(sturdy, 8);
advance(sturdy.world, 6);
assert(!sturdy.world.dead && !sturdy.at(2).weak && !sturdy.at(2).submerged,
  'a stable log supports a rider beyond the weak-log countdown');

console.log('PASS: movement, cooldowns, retry locks, swimming, river drift, rocket warning/collision, continuous traffic reversal, swerves, trick-log reversal, safe web landing.');
console.log('PASS: alternating channels, timed crossings, weak-log warning, sinking, swimming, resurfacing and stable logs.');
console.log('Across 3,600 generated rows: ' + (roadCount / 36).toFixed(1) + '% road, ' + (grassCount / 36).toFixed(1) + '% meadow. All four prank encounters appear in the preset levels.');
