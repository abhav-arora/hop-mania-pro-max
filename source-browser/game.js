'use strict';

const byId = id => document.getElementById(id);
const canvas = byId('game');
const overlay = byId('overlay');
const panel = byId('panel');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const heldDirections = new Map();
const directions = {
  w: 1, arrowup: 1, s: -1, arrowdown: -1
};

function load(key, fallback) {
  try { return localStorage.getItem(key) ?? fallback; }
  catch { return fallback; }
}

function save(key, value) {
  try { localStorage.setItem(key, String(value)); } catch { /* Private or read-only storage. */ }
}

let world = new HopWorld();
let mode = 'menu';
let best = Math.max(0, Number(load('hopmania-v2-best', 0)) || 0);
let animal = load('hopmania-animal', 'chick');
if (!HopArt.animals.some(entry => entry.id === animal)) animal = 'chick';
let soundEnabled = load('hopmania-sound', 'on') === 'on';
let audio;
let lastFrame = performance.now();
let sceneClock = 0;
let crashTime = 0;
let pendingSwing = 0;
let queuedTurn = 0;
let activeCue = '';
let lastHudUpdate = 0;
let lastPortraitUpdate = 0;
let portraitStart = 0;

// Each sound is generated locally. The pitch sweep makes the incoming car
// audible even when the player is watching their landing spot.
function tone(from, to, duration, shape = 'sine', volume = .055, delay = 0) {
  if (!soundEnabled || !audio || audio.state !== 'running') return;
  const start = audio.currentTime + delay;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = shape;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
  gain.gain.setValueAtTime(.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + .008);
  gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  oscillator.start(start);
  oscillator.stop(start + duration + .01);
}

function wakeAudio() {
  if (!soundEnabled) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch { /* Sound is optional. */ }
}

function announceCue(cue) {
  if (cue.kind === 'rocket') {
    tone(290, 940, .38, 'sawtooth', .026);
    tone(950, 145, .35, 'triangle', .055, .37);
  } else {
    tone(440, 480, .10, 'triangle');
    tone(610, 520, .13, 'triangle', .05, .13);
  }
}

function setText(id, text) {
  const el = byId(id);
  if (el.textContent !== text) el.textContent = text;
}

function hideOverlay() {
  overlay.classList.add('hidden');
  panel.replaceChildren();
}

function showOverlay(html) {
  panel.innerHTML = html;
  overlay.classList.remove('hidden');
}

function pickAnimal(id) {
  animal = id;
  portraitStart = sceneClock;
  save('hopmania-animal', id);
  for (const button of panel.querySelectorAll('[data-animal]')) {
    button.setAttribute('aria-pressed', String(button.dataset.animal === id));
  }
  drawPortraits();
}

function drawPortraits(selectedOnly = false) {
  const selector = selectedOnly ? 'button[aria-pressed="true"] canvas' : 'canvas[data-portrait]';
  for (const card of panel.querySelectorAll(selector)) {
    const id = card.dataset.portrait;
    const t = id === animal && !reducedMotion.matches ? sceneClock - portraitStart : 0;
    HopArt.portrait(card, id, t);
  }
}

function showMenu() {
  mode = 'menu';
  heldDirections.clear();
  world = new HopWorld();
  crashTime = 0;
  const cards = HopArt.animals.map(entry => `
    <button class="animal" type="button" data-animal="${entry.id}"
      aria-pressed="${entry.id === animal}" style="--animal-color:${entry.colour}">
      <canvas class="portrait" data-portrait="${entry.id}" width="96" height="72" aria-hidden="true"></canvas>
      <span>${entry.name}</span>
    </button>`).join('');
  showOverlay(`
    <div class="menu-header"><h1 class="menu-title">Hop Mania</h1><div class="pro">Pro Max</div></div>
    <div class="picker-label" id="choose-label">Pick your animal</div>
    <div class="roster" role="group" aria-labelledby="choose-label">${cards}</div>
    <button class="play" id="start">Hit the road <span aria-hidden="true">→</span></button>
    <div class="small">W / ↑ forward · S / ↓ back · Enter to play</div>`);
  for (const button of panel.querySelectorAll('[data-animal]')) {
    button.onclick = () => pickAnimal(button.dataset.animal);
  }
  byId('start').onclick = start;
  drawPortraits();
}

function start() {
  wakeAudio();
  world = new HopWorld();
  mode = 'play';
  crashTime = 0;
  pendingSwing = 0;
  queuedTurn = 0;
  activeCue = '';
  lastFrame = performance.now();
  heldDirections.clear();
  hideOverlay();
  tone(300, 520, .12, 'triangle');
}

function recordScore() {
  if (world.score <= best) return;
  best = world.score;
  save('hopmania-v2-best', best);
}

function startCrash() {
  recordScore();
  mode = 'crash';
  crashTime = 0;
  heldDirections.clear();
  if (world.crashKind === 'water') {
    tone(310, 70, .22);
    tone(180, 420, .12, 'sine', .04, .15);
  } else {
    tone(170, 40, .24, 'sawtooth', .05);
    tone(700, 110, .48, 'triangle', .045, .09);
  }
}

function showResults() {
  mode = 'dead';
  const titles = { rocket: 'Where are my shoes?', traffic: 'Roadkill club', water: 'Big splash', train: 'Missed the train' };
  showOverlay(`
    <h1>${titles[world.crashKind] || 'Wipeout'}</h1>
    <p class="desc" id="crash-reason"></p>
    <div class="stats"><div><strong>${world.score}</strong><span>Crossings</span></div>
    <div><strong>${best}</strong><span>Personal best</span></div>
    <div><strong>${world.closeCalls}</strong><span>Close calls</span></div></div>
    <div class="actions"><button class="play" id="again">Play again →</button>
    <button class="secondary" id="choose">Change animal</button></div>
    <div class="small">Enter / R to retry · Powers reset each run</div>`);
  setText('crash-reason', world.reason);
  byId('again').onclick = start;
  byId('choose').onclick = showMenu;
}

function togglePause() {
  if (mode !== 'play' && mode !== 'pause') return;
  heldDirections.clear();
  pendingSwing = 0;
  queuedTurn = 0;
  world.paused = mode === 'play';
  if (!world.paused) {
    mode = 'play';
    lastFrame = performance.now();
    hideOverlay();
    return;
  }
  mode = 'pause';
  showOverlay(`<h1>Paused</h1>
    <p class="desc">Reach 8 crossings to swim, 15 to sprint and 35 to web swing.</p>
    <div class="actions"><button class="play" id="resume">Resume →</button>
    <button class="secondary" id="choose">End run &amp; change animal</button></div>
    <div class="small">P / Esc to resume</div>`);
  byId('resume').onclick = togglePause;
  byId('choose').onclick = showMenu;
}

async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { world.say('Use F11 for fullscreen.'); }
}

function tryHop(dir) {
  if (world.move(0, dir)) tone(360, 540, .08, 'sine', .037);
}

function usePower(key) {
  if (key === 'e' && world.activateSwim()) tone(240, 710, .21);
  if (key === 'shift' && world.activateSprint()) tone(145, 560, .28, 'triangle');
  if (key === ' ' && world.score >= 35 && world.swingCD <= 0) {
    pendingSwing = .32;
    trySwing();
  }
}

function trySwing() {
  if (pendingSwing > 0 && world.activateSwing()) {
    pendingSwing = 0;
    tone(200, 1400, .24, 'triangle');
  }
}

addEventListener('keydown', event => {
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  const key = event.key.toLowerCase();
  if (key === 'f' && !event.repeat) { fullscreen(); return; }
  if ((key === 'p' || key === 'escape') && !event.repeat) { togglePause(); return; }
  if (mode === 'menu' || mode === 'dead') {
    if (event.repeat) return;
    if (mode === 'menu' && key === 'enter' && event.target.closest?.('[data-animal]')) {
      event.preventDefault();
      pickAnimal(event.target.closest('[data-animal]').dataset.animal);
      start();
      return;
    }
    if (event.target.closest?.('button') && (key === 'enter' || key === ' ')) return;
    if (key === 'enter' || (key === 'r' && mode === 'dead')) start();
    return;
  }
  if (mode !== 'play') return;
  if (key in directions || [' ', 'shift', 'e'].includes(key)) event.preventDefault();
  if (event.repeat) return;
  if (key in directions) {
    const dir = directions[key];
    heldDirections.set(key, dir);
    // Remember one reversal tapped in midair and turn on the next takeoff.
    queuedTurn = world.hop && dir !== world.facing ? dir : 0;
    tryHop(dir);
  } else usePower(key);
});
addEventListener('keyup', event => heldDirections.delete(event.key.toLowerCase()));
function loseFocus() {
  heldDirections.clear();
  if (mode === 'play') togglePause();
}
addEventListener('blur', loseFocus);
document.addEventListener('visibilitychange', () => { if (document.hidden) loseFocus(); });
byId('pause').onclick = togglePause;
byId('full').onclick = fullscreen;
byId('sound').onclick = () => {
  soundEnabled = !soundEnabled;
  save('hopmania-sound', soundEnabled ? 'on' : 'off');
  wakeAudio();
  if (soundEnabled) tone(450, 650, .14);
  updateSoundLabel();
};
function updateSoundLabel() {
  setText('sound', soundEnabled ? 'Sound on' : 'Sound off');
  byId('sound').setAttribute('aria-pressed', String(soundEnabled));
}

function powerStatus(target, active, cooldown) {
  if (world.score < target) return `Unlock at ${target}`;
  if (active > 0) return 'Active';
  if (cooldown > 0) return `Ready in ${Math.ceil(cooldown)}s`;
  return 'Ready';
}

function updateHud() {
  setText('score', String(world.score).padStart(3, '0'));
  setText('best', 'Best ' + String(best).padStart(3, '0'));
  const lane = world.lane(world.row);
  const band = lane.riverBand || lane.roadBand;
  const channel = band ? ` · ${lane.riverBand ? 'River' : 'Road'} ${band.index + 1}/${band.width} ${world.direction(lane) > 0 ? '→' : '←'}` : '';
  setText('biome', lane.stage + ' · ' + HopArt.biomeName(world.row) + channel);
  setText('swim', powerStatus(8, world.swim, world.swimCD));
  setText('sprint', powerStatus(15, world.sprint, world.sprintCD));
  setText('swing', powerStatus(35, Number(Boolean(world.swing)), world.swingCD));
  setText('missions', `Close calls ${world.closeCalls}   ·   Rivers ${Math.min(5, world.logs.size)}/5   ·   Rails ${Math.min(3, world.crossedTrains.size)}/3`);
  let cue = null;
  let cueRow = world.row;
  if (mode === 'play') {
    for (; cueRow <= world.row + 2; cueRow++) {
      cue = world.laneCue(world.lane(cueRow));
      if (cue) break;
    }
  }
  // Show the warning only while the animal is actually standing on weak wood.
  if (mode === 'play' && lane.kind === 'river' && !world.hop && !world.swing && !world.swimming) {
    const footing = world.objects(lane).find(log => log.weak && !log.submerged &&
      world.x > log.x + .04 && world.x < log.x + log.length - .04);
    if (footing) {
      cueRow = world.row;
      cue = {kind:'weakLog', label:footing.sinkProgress > .67 ? 'LOG SINKING · HOP NOW' : 'CRACKED LOG · KEEP MOVING'};
    }
  }
  let identifier = cue ? `${cueRow}-${cue.kind}` : '';
  if (cue?.kind === 'rocket') {
    // Sound the siren for each approaching car, including repeat passes.
    const phase = world.rocketPhase(world.lane(cueRow));
    if (phase < 0 || phase >= 2.4) identifier = '';
  }
  if (identifier && identifier !== activeCue) announceCue(cue);
  activeCue = identifier;
  byId('warning').classList.toggle('hidden', !cue);
  if (cue) setText('warning', cue.label);
  byId('toast').classList.toggle('hidden', mode !== 'play' || Boolean(cue) || world.messageTime <= 0);
  if (world.messageTime > 0) setText('toast', world.message);
}

function frame(now) {
  const dt = Math.max(0, Math.min(.04, (now - lastFrame) / 1000));
  lastFrame = now;
  if (mode !== 'pause') sceneClock += dt;
  if (mode === 'play') {
    trySwing();
    pendingSwing = Math.max(0, pendingSwing - dt);
    const dir = queuedTurn || Array.from(heldDirections.values()).pop();
    if (!world.hop) queuedTurn = 0;
    if (dir) tryHop(dir);
    world.update(dt);
    recordScore();
    if (world.dead) startCrash();
  } else if (mode === 'menu') {
    world.time += dt;
    if (now - lastPortraitUpdate >= 1000 / 30) {
      drawPortraits(true);
      lastPortraitUpdate = now;
    }
  } else if (mode === 'crash') {
    crashTime += dt;
    if (world.crashKind !== 'water' && crashTime > .09) world.time += dt * .55;
    world.update(dt);
    if (crashTime >= (world.crashKind === 'water' ? 1.2 : 1.48)) showResults();
  }
  HopArt.paint(canvas, world, animal, { mode, clock: sceneClock, crashTime, reducedMotion: reducedMotion.matches });
  if (now - lastHudUpdate >= 75) { updateHud(); lastHudUpdate = now; }
  requestAnimationFrame(frame);
}

updateSoundLabel();
showMenu();
updateHud();
requestAnimationFrame(frame);
