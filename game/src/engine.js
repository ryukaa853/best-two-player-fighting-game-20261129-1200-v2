// Ember Clash v2 — the match engine. Pure fixed-step logic: no Date, no Math.random,
// no DOM, no audio calls. It owns the screen state (title, select, fight, round end),
// both fighters, projectiles, particles, the round timer and the combo system, and
// it reports what happened each step as events so main.js can play sounds.
// Determinism: every random draw comes from the seeded stream handed in at
// construction, and every step advances exactly STEP seconds.
import { ARENA, FIGHTER, GROUND_Y, MAX_METER, ROUND_TIME, ROUNDS_TO_WIN, STEP, STAGES, DIFFICULTIES } from './config.js';
import { fighterById } from './fighters.js';
import { mulberry32 } from './rng.js';

export const SCREENS = {
  TITLE: 'title',
  MODE: 'mode',
  FIGHTER: 'fighter',
  STAGE: 'stage',
  INTRO: 'intro',
  FIGHT: 'fight',
  ROUND_END: 'roundEnd',
  MATCH_END: 'matchEnd',
};

const COMBO_SCALING = [1, 0.9, 0.8, 0.72, 0.65, 0.6, 0.55, 0.5];
const BUFFER_FRAMES = 8;

function makeFighter(def, x, facing) {
  return {
    def, x, y: GROUND_Y, vx: 0, vy: 0, facing,
    health: 100, meter: 0, roundsWon: 0,
    state: 'idle', move: null, moveFrame: 0, moveDidHit: false,
    hitstun: 0, blockstun: 0, downFrames: 0, landFrames: 0,
    jumpsUsed: 0, dashFrames: 0, dashDir: 0, dashCooldown: 0,
    crouching: false, blocking: false, walkPhase: 0,
    combo: 0, comboTimer: 0, hitFlash: 0, lastDamage: 0,
    buffer: null, bufferFrames: 0, lastTapDir: 0, lastTapFrame: -999,
    aiPlan: null, aiThinkIn: 0, aiHeld: null,
  };
}

export class Engine {
  constructor(seed) {
    this.rng = mulberry32(seed);
    this.frame = 0;
    this.screen = SCREENS.TITLE;
    this.mode = 'cpu';
    this.difficulty = 1;
    this.p1FighterId = 'kira';
    this.p2FighterId = 'bram';
    this.stageId = 'lantern';
    this.selectSide = 0; // 0 = P1 picking, 1 = P2 picking (versus mode)
    this.fighters = [];
    this.projectiles = [];
    this.particles = [];
    this.round = 1;
    this.timerFrames = ROUND_TIME * 60;
    this.banner = { text: '', sub: '', frames: 0, kind: '' };
    this.hitstop = 0;
    this.shake = 0;
    this.flash = 0;
    this.events = [];
    this.winner = null;
    this.drawRound = false;
    this.floaters = [];
    this.announce('', '', 0);
  }

  stage() { return STAGES.find((s) => s.id === this.stageId) || STAGES[0]; }
  difficultyDef() { return DIFFICULTIES[this.difficulty]; }

  announce(text, sub, frames, kind) {
    this.banner = { text, sub: sub || '', frames, kind: kind || '' };
  }

  // ---- match setup ----
  startMatch() {
    const p1 = makeFighter(fighterById(this.p1FighterId), 380, 1);
    const p2 = makeFighter(fighterById(this.p2FighterId), 900, -1);
    this.fighters = [p1, p2];
    this.projectiles = [];
    this.particles = [];
    this.round = 1;
    this.winner = null;
    this.drawRound = false;
    this.floaters = [];
    this.hitstop = 0;
    this.shake = 0;
    this.flash = 0;
    this.startRound();
  }

  startRound() {
    const [a, b] = this.fighters;
    for (const f of this.fighters) {
      f.health = 100;
      // Meter carries between rounds; health, position and state reset.
      f.x = f === a ? 380 : 900;
      f.y = GROUND_Y;
      f.vx = 0; f.vy = 0;
      f.facing = f === a ? 1 : -1;
      f.state = 'idle'; f.move = null; f.hitstun = 0; f.blockstun = 0;
      f.downFrames = 0; f.combo = 0; f.comboTimer = 0; f.buffer = null;
      f.jumpsUsed = 0; f.dashFrames = 0;
    }
    this.projectiles = [];
    this.timerFrames = ROUND_TIME * 60;
    this.screen = SCREENS.INTRO;
    this.announce(`ROUND ${this.round}`, `${a.def.name}  vs  ${b.def.name}`, 75, 'round');
    this.events.push('roundStart');
  }

  // ---- menu navigation (called from main.js with edge-triggered keys) ----
  menuAction(action) {
    if (this.screen === SCREENS.TITLE) {
      if (action === 'confirm' || action === 'any') { this.screen = SCREENS.MODE; this.events.push('select'); }
      return;
    }
    if (this.screen === SCREENS.MODE) {
      if (action === 'up' || action === 'down') { this.mode = this.mode === 'cpu' ? 'versus' : 'cpu'; this.events.push('select'); }
      if (action === 'left' || action === 'right') { this.mode = this.mode === 'cpu' ? 'versus' : 'cpu'; this.events.push('select'); }
      if (action === 'confirm') { this.screen = SCREENS.FIGHTER; this.selectSide = 0; this.events.push('confirm'); }
      if (action === 'back') { this.screen = SCREENS.TITLE; this.events.push('select'); }
      return;
    }
    if (this.screen === SCREENS.FIGHTER) {
      const side = this.selectSide;
      const cur = side === 0 ? this.p1FighterId : this.p2FighterId;
      const idx = ['kira', 'bram', 'sable'].indexOf(cur);
      if (action === 'left') this.setFighter(side, ['kira', 'bram', 'sable'][(idx + 2) % 3]);
      if (action === 'right') this.setFighter(side, ['kira', 'bram', 'sable'][(idx + 1) % 3]);
      if (action === 'confirm') {
        this.events.push('confirm');
        if (this.mode === 'versus' && side === 0) { this.selectSide = 1; return; }
        this.screen = SCREENS.STAGE;
      }
      if (action === 'back') {
        if (this.mode === 'versus' && side === 1) { this.selectSide = 0; return; }
        this.screen = SCREENS.MODE;
      }
      return;
    }
    if (this.screen === SCREENS.STAGE) {
      if (action === 'left' || action === 'right') {
        this.stageId = this.stageId === 'lantern' ? 'garden' : 'lantern';
        this.events.push('select');
      }
      if (action === 'confirm') { this.events.push('confirm'); this.startMatch(); }
      if (action === 'back') { this.screen = SCREENS.FIGHTER; this.selectSide = this.mode === 'versus' ? 1 : 0; }
      return;
    }
    if (this.screen === SCREENS.MATCH_END) {
      if (action === 'confirm' || action === 'any') { this.screen = SCREENS.TITLE; this.events.push('confirm'); }
    }
  }

  setFighter(side, id) {
    if (side === 0) this.p1FighterId = id; else this.p2FighterId = id;
    this.events.push('select');
  }

  cycleDifficulty(dir) {
    this.difficulty = (this.difficulty + dir + DIFFICULTIES.length) % DIFFICULTIES.length;
    this.events.push('select');
  }

  // ---- main step ----
  step(pads) {
    this.frame += 1;
    this.events = [];
    if (this.banner.frames > 0) this.banner.frames -= 1;
    if (this.flash > 0) this.flash -= 1;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - 0.6);

    if (this.screen === SCREENS.INTRO) {
      if (this.banner.frames <= 0) {
        this.announce('FIGHT!', '', 32, 'fight');
        this.screen = SCREENS.FIGHT;
        this.events.push('roundStart');
      }
      for (const f of this.fighters) if (f.hitFlash > 0) f.hitFlash -= 1;
      this.updateParticles();
      this.updateFloaters();
      return;
    }
    if (this.screen === SCREENS.ROUND_END) {
      if (this.banner.frames <= 0) {
        if (this.winner) { this.screen = SCREENS.MATCH_END; this.announce('', '', 0); }
        else if (this.drawRound) { this.drawRound = false; this.startRound(); }
        else { this.round += 1; this.startRound(); }
      }
      this.updateParticles();
      this.updateFloaters();
      for (const f of this.fighters) if (f.hitFlash > 0) f.hitFlash -= 1;
      this.updateFightersIdle();
      return;
    }
    if (this.screen !== SCREENS.FIGHT) {
      this.updateParticles();
      return;
    }

    // Hit-stop freezes the fighters and projectiles, never the particles —
    // but an attack pressed during the freeze is buffered, never dropped, so
    // inputs always come out when the player means them.
    if (this.hitstop > 0) {
      this.hitstop -= 1;
      for (let i = 0; i < 2; i += 1) {
        const f = this.fighters[i];
        const pad = pads[i];
        if (!f || !pad) continue;
        if (pad.lightPressed || pad.mediumPressed || pad.heavyPressed || pad.specialPressed || pad.superPressed) {
          f.buffer = pad.lightPressed ? 'light' : pad.mediumPressed ? 'medium' : pad.heavyPressed ? 'heavy' : pad.specialPressed ? 'special' : 'super';
          f.bufferFrames = BUFFER_FRAMES;
        }
      }
      this.updateParticles();
      this.updateFloaters();
      return;
    }

    this.timerFrames -= 1;
    if (this.timerFrames <= 0) { this.endRoundByTime(); return; }

    const [a, b] = this.fighters;
    this.updateFighter(a, pads[0], b);
    this.updateFighter(b, pads[1], a);
    this.separateBodies(a, b);
    this.updateProjectiles();
    this.updateParticles();
    this.updateFloaters();
    this.spawnAmbient();
    this.checkRoundEnd();
  }

  updateFightersIdle() {
    for (const f of this.fighters) {
      if (f.state === 'ko') continue;
      f.walkPhase += 0.05;
      if (f.y < GROUND_Y) { f.vy += FIGHTER.gravity * STEP; f.y += f.vy * STEP; if (f.y >= GROUND_Y) { f.y = GROUND_Y; f.vy = 0; } }
    }
  }

  // ---- one fighter, one step ----
  updateFighter(f, pad, foe) {
    if (f.hitFlash > 0) f.hitFlash -= 1;
    if (f.comboTimer > 0) { f.comboTimer -= 1; if (f.comboTimer === 0) f.combo = 0; }
    if (f.dashCooldown > 0) f.dashCooldown -= 1;

    // Face the foe while standing on the ground and free to act.
    if (f.y >= GROUND_Y && !f.move && f.hitstun === 0 && f.blockstun === 0 && f.downFrames === 0) {
      f.facing = foe.x >= f.x ? 1 : -1;
    }

    if (f.downFrames > 0) {
      f.downFrames -= 1;
      if (f.downFrames === 0 && f.state === 'down') { f.state = 'idle'; f.y = GROUND_Y; }
      return;
    }
    if (f.hitstun > 0) {
      f.hitstun -= 1;
      this.applyPhysics(f);
      if (f.hitstun === 0) f.state = 'idle';
      return;
    }
    if (f.blockstun > 0) {
      f.blockstun -= 1;
      this.applyPhysics(f);
      if (f.blockstun === 0) f.state = 'idle';
      return;
    }
    if (f.landFrames > 0) { f.landFrames -= 1; if (f.landFrames === 0) f.state = 'idle'; return; }

    // Attack in progress.
    if (f.move) {
      f.moveFrame += 1;
      const m = f.move.def;
      const total = m.startup + m.active + m.recovery;
      if (f.moveFrame >= m.startup && f.moveFrame < m.startup + m.active && !f.moveDidHit) {
        if (f.move.key === 'special') { this.spawnProjectile(f); f.moveDidHit = true; }
        else this.tryHit(f, foe, m);
      }
      if (f.moveFrame >= total) { f.move = null; f.state = f.y < GROUND_Y ? 'jump' : 'idle'; }
      else if (f.moveFrame < m.startup + m.active) {
        // Lunge forward a little on heavy attacks so range reads.
        if (f.move.key === 'heavy' || f.move.key === 'super') f.x += f.facing * 26 * STEP;
      }
      this.applyPhysics(f);
      // Cancel a landed hit into the next move during recovery.
      if (f.move && f.moveDidHit && f.moveFrame >= m.startup + m.active) this.tryBufferedAttack(f, pad);
      return;
    }

    // Blocking: hold away from the foe. Crouch-block needs down + away.
    const awayHeld = (f.facing === 1 && pad.left) || (f.facing === -1 && pad.right);
    f.blocking = awayHeld && f.y >= GROUND_Y;
    f.crouching = pad.down && f.y >= GROUND_Y;

    // Dash: dedicated key, or double-tap a direction.
    if (pad.dashPressed && f.dashCooldown === 0 && f.y >= GROUND_Y) this.startDash(f, pad);
    if (pad.leftPressed || pad.rightPressed) {
      const dir = pad.leftPressed ? -1 : 1;
      if (f.lastTapDir === dir && this.frame - f.lastTapFrame <= 14 && f.dashCooldown === 0 && f.y >= GROUND_Y) this.startDash(f, { dashDir: dir });
      f.lastTapDir = dir;
      f.lastTapFrame = this.frame;
    }
    if (f.dashFrames > 0) {
      f.dashFrames -= 1;
      f.x += f.dashDir * FIGHTER.dashSpeed * STEP;
      if (this.frame % 3 === 0) this.spawnDust(f.x, GROUND_Y, 1);
      if (f.dashFrames === 0) f.dashCooldown = 18;
    }

    // Jump (Sable may jump twice).
    if (pad.upPressed) {
      if (f.y >= GROUND_Y) { f.vy = -f.def.jumpVelocity; f.y -= 2; f.jumpsUsed = 1; f.state = 'jump'; this.events.push('jump'); this.spawnDust(f.x, GROUND_Y, 3); }
      else if (f.def.doubleJump && f.jumpsUsed === 1) { f.vy = -f.def.jumpVelocity * 0.92; f.jumpsUsed = 2; this.events.push('jump'); this.spawnFeathers(f.x, f.y + 30, 5); }
    }

    // Walk.
    if (f.y >= GROUND_Y && f.dashFrames === 0) {
      let dir = 0;
      if (pad.left && !f.blocking) dir -= 1;
      if (pad.right && !f.blocking) dir += 1;
      if (dir !== 0 && !f.crouching) {
        f.x += dir * f.def.walkSpeed * STEP;
        f.walkPhase += 0.14;
        f.state = 'walk';
      } else if (f.crouching) f.state = 'crouch';
      else if (f.blocking) f.state = 'block';
      else f.state = 'idle';
    }

    // Attacks: buffer the press so a slightly early input still comes out.
    if (pad.lightPressed || pad.mediumPressed || pad.heavyPressed || pad.specialPressed || pad.superPressed) {
      const key = pad.lightPressed ? 'light' : pad.mediumPressed ? 'medium' : pad.heavyPressed ? 'heavy' : pad.specialPressed ? 'special' : 'super';
      f.buffer = key;
      f.bufferFrames = BUFFER_FRAMES;
    }
    if (f.buffer) {
      f.bufferFrames -= 1;
      if (f.bufferFrames <= 0) f.buffer = null;
    }
    this.tryBufferedAttack(f, pad);
    this.applyPhysics(f);
  }

  tryBufferedAttack(f, pad) {
    if (!f.buffer || f.hitstun > 0 || f.blockstun > 0 || f.downFrames > 0 || f.landFrames > 0) return;
    // A landed hit may be cancelled into the next move during recovery.
    if (f.move) {
      const m = f.move.def;
      if (!(f.moveDidHit && f.moveFrame >= m.startup + m.active)) return;
      f.move = null;
    }
    let key = f.buffer;
    const airborne = f.y < GROUND_Y;
    if (airborne) {
      if (key !== 'light') return; // only the air light works in the air
      key = 'airLight';
    } else if (f.crouching) {
      if (key === 'medium') key = 'sweep';
      else if (key === 'heavy') key = 'launcher';
    }
    if (key === 'super' && f.meter < 100) { f.buffer = null; return; }
    if (key === 'special' && this.projectiles.some((p) => p.owner === f)) { f.buffer = null; return; }
    const def = f.def.moves[key];
    if (!def) { f.buffer = null; return; }
    f.buffer = null;
    f.move = { key, def };
    f.moveFrame = 0;
    f.moveDidHit = false;
    f.state = 'attack';
    if (key === 'super') {
      f.meter = 0;
      this.flash = 10;
      this.shake = 10;
      this.events.push('superHit');
      this.spawnRing(f.x + f.facing * 60, f.y - 70, f.def.accent);
    } else if (key === 'special') {
      this.events.push('fireball');
    } else {
      this.events.push('whiff');
    }
  }

  startDash(f, pad) {
    const dir = pad.dashDir !== undefined ? pad.dashDir : (pad.left ? -1 : 1);
    f.dashDir = dir;
    f.dashFrames = FIGHTER.dashFrames;
    this.events.push('dash');
  }

  applyPhysics(f) {
    if (f.y < GROUND_Y || f.vy !== 0) {
      f.vy += FIGHTER.gravity * STEP;
      f.y += f.vy * STEP;
      if (f.y >= GROUND_Y) {
        f.y = GROUND_Y;
        if (f.vy > 500) { this.spawnDust(f.x, GROUND_Y, 4); f.landFrames = 4; }
        f.vy = 0;
        f.jumpsUsed = 0;
        if (!f.move) f.state = 'idle';
      }
    }
    f.x += f.vx * STEP;
    f.vx *= 0.86;
    if (Math.abs(f.vx) < 5) f.vx = 0;
    f.x = Math.max(ARENA.left, Math.min(ARENA.right, f.x));
  }

  separateBodies(a, b) {
    const minGap = 54;
    const overlap = minGap - Math.abs(a.x - b.x);
    if (overlap > 0 && Math.abs(a.y - b.y) < 100) {
      const push = overlap / 2;
      if (a.x < b.x) { a.x -= push; b.x += push; } else { a.x += push; b.x -= push; }
      a.x = Math.max(ARENA.left, Math.min(ARENA.right, a.x));
      b.x = Math.max(ARENA.left, Math.min(ARENA.right, b.x));
    }
  }

  // ---- hitting ----
  hitboxOf(f, m) {
    const front = f.x + f.facing * (m.reach * 0.5 + 26);
    const half = m.reach / 2;
    const top = m.height === 'low' ? GROUND_Y - 46 : GROUND_Y - f.def.height - 6;
    const bottom = GROUND_Y;
    return { left: front - half, right: front + half, top, bottom };
  }

  bodyBox(f) {
    const h = f.crouching ? f.def.height * 0.62 : f.def.height;
    return { left: f.x - 26, right: f.x + 26, top: f.y - h, bottom: f.y };
  }

  tryHit(attacker, defender, m) {
    if (defender.state === 'ko' || defender.downFrames > 0) return;
    const hb = this.hitboxOf(attacker, m);
    const bb = this.bodyBox(defender);
    const overlap = hb.right > bb.left && hb.left < bb.right && hb.bottom > bb.top && hb.top < bb.bottom;
    if (!overlap) return;
    attacker.moveDidHit = true;
    this.resolveHit(attacker, defender, m, hb);
  }

  resolveHit(attacker, defender, m, hb) {
    const blocked = defender.blocking && this.blockBeats(defender, m.height);
    // Combo counting: a hit that lands while the defender is still reeling chains.
    if (defender.hitstun > 0 || defender.comboTimer > 0) attacker.combo += 1;
    else attacker.combo = 1;
    attacker.comboTimer = FIGHTER.comboWindowFrames;
    const scale = COMBO_SCALING[Math.min(attacker.combo - 1, COMBO_SCALING.length - 1)];
    const rawDamage = Math.max(1, Math.round(m.damage * scale));
    const hx = (hb.left + hb.right) / 2;
    const hy = Math.max(hb.top + 10, GROUND_Y - defender.def.height * 0.6);
    if (blocked) {
      const chip = Math.max(1, Math.round(rawDamage * FIGHTER.blockChip));
      defender.health = Math.max(0, defender.health - chip);
      defender.blockstun = m.blockstun;
      defender.state = 'blockstun';
      defender.vx = attacker.facing * m.knockback * 0.4;
      attacker.meter = Math.min(MAX_METER, attacker.meter + m.meter * 0.5);
      this.spawnSparks(hx, hy, '#9fd8ff', 5);
      this.events.push('block');
      return;
    }
    defender.health = Math.max(0, defender.health - rawDamage);
    defender.lastDamage = rawDamage;
    defender.hitFlash = 6;
    this.addFloater(hx, hy - 30, attacker.combo >= 2 ? `${attacker.combo} HITS · ${m.name}` : m.name, attacker.def.accent, attacker.combo >= 2 ? 24 : 19);
    this.addFloater(hx, hy - 6, `-${rawDamage}`, '#ffffff', 17);
    defender.hitstun = Math.round(m.hitstun / defender.def.weight);
    defender.state = 'hit';
    defender.vx = attacker.facing * (m.knockback / defender.def.weight);
    if (m.launch) { defender.vy = -m.launch; defender.y -= 2; }
    if (m.knockdown && !m.launch) { defender.downFrames = 45; defender.state = 'down'; }
    attacker.meter = Math.min(MAX_METER, attacker.meter + m.meter);
    defender.meter = Math.min(MAX_METER, defender.meter + m.meter * 0.35);
    const heavy = m.damage >= 13 || m.key === 'super';
    this.hitstop = heavy ? FIGHTER.hitstopHeavy : m.damage >= 8 ? FIGHTER.hitstopMedium : FIGHTER.hitstopLight;
    if (m.key === 'super') { this.shake = 14; this.flash = 8; }
    else if (heavy) this.shake = 7;
    this.spawnSparks(hx, hy, attacker.def.accent, heavy ? 14 : 8);
    if (m.key === 'super') this.spawnRing(hx, hy, '#ffffff');
    this.events.push(heavy ? 'hitHeavy' : m.damage >= 8 ? 'hitMedium' : 'hitLight');
    if (attacker.meter >= MAX_METER && attacker.meter - m.meter < MAX_METER) this.events.push('superReady');
  }

  blockBeats(defender, height) {
    if (height === 'low') return defender.crouching;
    if (height === 'high') return !defender.crouching;
    return true;
  }

  // ---- projectiles ----
  spawnProjectile(f) {
    const p = f.def.projectile;
    this.projectiles.push({
      owner: f, x: f.x + f.facing * 46, y: f.y - 78, vx: f.facing * p.speed,
      damage: p.damage, colour: p.colour, size: p.size, name: p.name, life: 240,
    });
    this.spawnSparks(f.x + f.facing * 46, f.y - 78, p.colour, 4);
  }

  updateProjectiles() {
    const [a, b] = this.fighters;
    for (const p of this.projectiles) {
      p.x += p.vx * STEP;
      p.life -= 1;
      if (this.frame % 2 === 0) this.particles.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 14, maxLife: 14, size: p.size * 0.4, colour: p.colour, kind: 'flame' });
    }
    // Projectile meets projectile: both burst and vanish.
    for (const p of this.projectiles) {
      for (const q of this.projectiles) {
        if (q !== p && q.owner !== p.owner && !p.dead && !q.dead && Math.abs(q.x - p.x) < 30 && Math.abs(q.y - p.y) < 30) {
          this.spawnSparks((p.x + q.x) / 2, (p.y + q.y) / 2, '#ffffff', 10);
          p.dead = true;
          q.dead = true;
        }
      }
    }
    for (const p of this.projectiles) {
      if (p.dead) continue;
      const foe = p.owner === a ? b : a;
      const bb = this.bodyBox(foe);
      if (foe.state !== 'ko' && foe.downFrames === 0 && p.x > bb.left - 6 && p.x < bb.right + 6 && p.y > bb.top && p.y < bb.bottom) {
        const m = { name: p.name, damage: p.damage, hitstun: 16, blockstun: 11, knockback: 160, meter: 6, height: 'mid', key: 'special' };
        this.resolveHit(p.owner, foe, m, { left: p.x - 10, right: p.x + 10, top: p.y - 10, bottom: p.y + 10 });
        p.dead = true;
        continue;
      }
      if (p.x < ARENA.left - 40 || p.x > ARENA.right + 40 || p.life <= 0) p.dead = true;
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  // ---- particles ----
  spawnSparks(x, y, colour, n) {
    for (let i = 0; i < n; i += 1) {
      const ang = this.rng() * Math.PI * 2;
      const sp = 120 + this.rng() * 320;
      this.particles.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 60, life: 14 + this.rng() * 10, maxLife: 24, size: 2 + this.rng() * 3, colour, kind: 'spark' });
    }
  }

  spawnDust(x, y, n) {
    for (let i = 0; i < n; i += 1) {
      this.particles.push({ x: x + (this.rng() - 0.5) * 40, y: y - 4, vx: (this.rng() - 0.5) * 90, vy: -20 - this.rng() * 50, life: 18 + this.rng() * 10, maxLife: 28, size: 3 + this.rng() * 4, colour: '#cbb98f', kind: 'dust' });
    }
  }

  spawnFeathers(x, y, n) {
    for (let i = 0; i < n; i += 1) {
      this.particles.push({ x, y, vx: (this.rng() - 0.5) * 120, vy: 30 + this.rng() * 60, life: 30, maxLife: 30, size: 4 + this.rng() * 3, colour: '#cfeeff', kind: 'feather' });
    }
  }

  spawnRing(x, y, colour) {
    this.particles.push({ x, y, vx: 0, vy: 0, life: 20, maxLife: 20, size: 10, colour, kind: 'ring' });
  }

  spawnAmbient() {
    if (this.stageId === 'garden' && this.frame % 24 === 0) {
      this.particles.push({ x: ARENA.left + this.rng() * (ARENA.right - ARENA.left), y: -10, vx: -20 - this.rng() * 30, vy: 26 + this.rng() * 22, life: 400, maxLife: 400, size: 4 + this.rng() * 3, colour: '#f7b8c4', kind: 'petal' });
    }
    if (this.stageId === 'lantern' && this.frame % 40 === 0) {
      this.particles.push({ x: ARENA.left + this.rng() * (ARENA.right - ARENA.left), y: GROUND_Y - 4, vx: 0, vy: -14 - this.rng() * 20, life: 120, maxLife: 120, size: 2 + this.rng() * 2, colour: '#ffcf5e', kind: 'ember' });
    }
  }

  updateParticles() {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      p.life -= 1;
      p.x += p.vx * STEP;
      p.y += p.vy * STEP;
      if (p.kind === 'spark') p.vy += 900 * STEP;
      if (p.kind === 'dust') { p.vy -= 30 * STEP; p.vx *= 0.96; }
      if (p.kind === 'feather' || p.kind === 'petal') { p.vx += Math.sin((p.maxLife - p.life) * 0.08) * 12 * STEP; }
      if (p.life <= 0 || p.y > GROUND_Y + 20) this.particles.splice(i, 1);
    }
    if (this.particles.length > 420) this.particles.splice(0, this.particles.length - 420);
  }

  updateFloaters() {
    for (let i = this.floaters.length - 1; i >= 0; i -= 1) {
      const fl = this.floaters[i];
      fl.life -= 1;
      if (fl.life <= 0) this.floaters.splice(i, 1);
    }
  }

  addFloater(x, y, text, colour, size) {
    // Stagger stacked floaters so two hits landing together stay readable.
    const stagger = (this.floaters.length % 3) * 24;
    this.floaters.push({ x, y: y - stagger, text, colour: colour || '#ffffff', size: size || 20, life: 45, maxLife: 45 });
    if (this.floaters.length > 12) this.floaters.shift();
  }

  // ---- round end ----
  checkRoundEnd() {
    const [a, b] = this.fighters;
    if (a.health <= 0 && b.health <= 0) { this.endRound(null, true); return; }
    if (a.health <= 0) this.endRound(b, false);
    else if (b.health <= 0) this.endRound(a, false);
  }

  endRoundByTime() {
    const [a, b] = this.fighters;
    if (a.health === b.health) { this.endRound(null, true); return; }
    this.endRound(a.health > b.health ? a : b, false);
  }

  endRound(winner, draw) {
    const [a, b] = this.fighters;
    this.screen = SCREENS.ROUND_END;
    this.drawRound = draw;
    this.hitstop = 0;
    if (draw) {
      this.announce('DRAW', 'nobody takes the round', 130, 'draw');
      this.events.push('ko');
      return;
    }
    const loser = winner === a ? b : a;
    winner.roundsWon += 1;
    winner.state = 'win';
    loser.state = 'ko';
    loser.health = 0;
    loser.downFrames = 9999;
    this.shake = 12;
    this.flash = 6;
    this.spawnSparks(loser.x, loser.y - 70, '#ffffff', 22);
    this.spawnRing(loser.x, loser.y - 70, winner.def.accent);
    this.events.push('ko');
    if (winner.roundsWon >= ROUNDS_TO_WIN) {
      this.winner = winner;
      this.announce('K.O.!', `${winner.def.name} takes round ${this.round}`, 150, 'ko');
    } else {
      this.announce('K.O.!', `${winner.def.name} takes round ${this.round}`, 150, 'ko');
    }
  }
}
