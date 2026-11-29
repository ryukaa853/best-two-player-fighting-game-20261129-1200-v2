// Ember Clash v2 — boot and frame loop. The loop is a fixed-step accumulator:
// the engine always advances in exact 1/60 s steps, whatever the display's
// refresh rate, and rendering never feeds back into the simulation. Menus,
// the CPU brain, sound events and the ?shot= screenshot scenes all live here;
// the engine itself stays pure.
import { STEP, VIEW } from './config.js';
import { Engine, SCREENS } from './engine.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { CpuBrain, blankPad } from './ai.js';
import { stageShot } from './shots.js';
import { pick } from './rng.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7) || 7;
const shotName = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const engine = new Engine(seed);
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sound = new SoundBank();
const brain = new CpuBrain(engine.difficultyDef());
const statusEl = document.getElementById('status');

let paused = false;
let lastTime = 0;
let accumulator = 0;

window.__game = { engine, sound, input };

function playEvents() {
  for (const ev of engine.events) {
    if (ev === 'hitLight') sound.hitLight();
    else if (ev === 'hitMedium') sound.hitMedium();
    else if (ev === 'hitHeavy') sound.hitHeavy();
    else if (ev === 'block') sound.block();
    else if (ev === 'whiff') sound.whiff();
    else if (ev === 'jump') sound.jump();
    else if (ev === 'dash') sound.dash();
    else if (ev === 'fireball') sound.fireball();
    else if (ev === 'superHit') sound.superHit();
    else if (ev === 'superReady') sound.superReady();
    else if (ev === 'ko') sound.ko();
    else if (ev === 'roundStart') sound.roundStart();
    else if (ev === 'select') sound.select();
    else if (ev === 'confirm') sound.confirm();
  }
  engine.events = [];
}

function clickAction(action) {
  if (action === 'any') { engine.menuAction('any'); return; }
  if (action === 'mode-cpu') { engine.mode = 'cpu'; engine.menuAction('confirm'); return; }
  if (action === 'mode-versus') { engine.mode = 'versus'; engine.menuAction('confirm'); return; }
  if (action === 'difficulty') { engine.cycleDifficulty(1); return; }
  if (action.startsWith('fighter-')) {
    const id = action.slice('fighter-'.length);
    const side = engine.selectSide;
    engine.setFighter(side, id);
    if (engine.mode === 'versus' && side === 0) engine.selectSide = 1;
    else engine.menuAction('confirm');
    return;
  }
  if (action.startsWith('stage-')) {
    engine.stageId = action.slice('stage-'.length);
    engine.menuAction('confirm');
  }
}

function handleMenus() {
  const keys = input.menuKeys();
  const click = input.consumeClick();
  if (click) {
    const regions = renderer.hitRegions(engine);
    for (const r of regions) {
      if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) {
        sound.unlock();
        clickAction(r.action);
        return;
      }
    }
  }
  if (engine.screen === SCREENS.TITLE) {
    if (keys.any) { sound.unlock(); sound.startMusic(); engine.menuAction('any'); }
    return;
  }
  if (engine.screen === SCREENS.MODE) {
    if (keys.up || keys.down || keys.left || keys.right) engine.menuAction('left');
    if (keys.confirm) { sound.unlock(); engine.menuAction('confirm'); }
    if (keys.back) engine.menuAction('back');
    return;
  }
  if (engine.screen === SCREENS.FIGHTER) {
    if (keys.left) engine.menuAction('left');
    if (keys.right) engine.menuAction('right');
    if (keys.confirm) {
      engine.menuAction('confirm');
      if (engine.screen === SCREENS.STAGE && engine.mode === 'cpu') pickCpuFighter();
    }
    if (keys.back) engine.menuAction('back');
    return;
  }
  if (engine.screen === SCREENS.STAGE) {
    if (keys.left || keys.right) engine.menuAction('left');
    if (keys.confirm) engine.menuAction('confirm');
    if (keys.back) engine.menuAction('back');
    return;
  }
  if (engine.screen === SCREENS.MATCH_END) {
    if (keys.any) engine.menuAction('any');
  }
}

function pickCpuFighter() {
  const others = ['kira', 'bram', 'sable'].filter((id) => id !== engine.p1FighterId);
  engine.p2FighterId = pick(engine.rng, others);
}

function fightStep() {
  const pads = [input.padFor(0), input.padFor(1)];
  if (engine.mode === 'cpu') {
    brain.difficulty = engine.difficultyDef();
    pads[1] = brain.decide(engine.fighters[1], engine.fighters[0], engine.rng, engine.frame);
  }
  input.fightClickPad(pads);
  engine.step(pads);
  playEvents();
  if (statusEl) {
    const [a, b] = engine.fighters;
    statusEl.textContent = `${a.def.name} ${Math.max(0, Math.round(a.health))} health, ${b.def.name} ${Math.max(0, Math.round(b.health))} health, round ${engine.round}, ${Math.max(0, Math.ceil(engine.timerFrames / 60))} seconds left`;
  }
}

function frame(time) {
  requestAnimationFrame(frame);
  if (paused) { input.endFrame(); return; }
  const dt = Math.min(0.1, (time - lastTime) / 1000 || 0);
  lastTime = time;
  sound.update(dt);
  if (input.hit('KeyM')) sound.toggleMute();
  if (input.hit('KeyP') && (engine.screen === SCREENS.FIGHT || engine.screen === SCREENS.INTRO)) paused = true;

  const inMatch = engine.screen === SCREENS.FIGHT || engine.screen === SCREENS.INTRO || engine.screen === SCREENS.ROUND_END;
  if (inMatch) {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP && steps < 5) {
      fightStep();
      accumulator -= STEP;
      steps += 1;
    }
    if (steps === 5) accumulator = 0;
  } else {
    handleMenus();
    engine.step([blankPad(), blankPad()]);
    playEvents();
  }
  renderer.draw(engine, { x: input.mouseX, y: input.mouseY });
  input.endFrame();
}

if (shotName) {
  // Screenshot mode: stage one deterministic scene, render it once, stop.
  stageShot(engine, shotName);
  renderer.draw(engine, { x: -1, y: -1 });
  document.title = `Ember Clash v2 — shot ${shotName}`;
  window.__shotDone = true;
} else {
  sound.unlock();
  requestAnimationFrame((t) => { lastTime = t; requestAnimationFrame(frame); });
}
