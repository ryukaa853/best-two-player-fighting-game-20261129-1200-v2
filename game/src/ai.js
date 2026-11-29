// Ember Clash v2 — the CPU opponent. A small state machine that re-decides every
// few frames, so it reads as a thinking opponent rather than a random button
// masher: it walks into range, pokes, blocks when you press, punishes whiffed
// heavies, retreats at low health, and spends its meter when it has it. Every
// choice draws from the engine's seeded stream, so the same seed plays the same
// CPU. Difficulty only changes reaction time, aggression and block chance.
const PLANS = ['approach', 'retreat', 'attack', 'poke', 'block', 'jumpIn', 'projectile', 'wait'];

export class CpuBrain {
  constructor(difficulty) {
    this.difficulty = difficulty;
    this.plan = 'approach';
    this.planFrames = 0;
  }

  /** Fill a pad for `me` against `foe`, using the engine's rng for all choices. */
  decide(me, foe, rng, frame) {
    const pad = blankPad();
    if (me.state === 'ko' || me.downFrames > 0) return pad;
    if (me.hitstun > 0 || me.blockstun > 0) return pad;

    this.planFrames -= 1;
    if (this.planFrames <= 0) this.pickPlan(me, foe, rng);

    const dist = Math.abs(foe.x - me.x);
    const toward = foe.x > me.x ? 1 : -1;
    const away = -toward;
    const d = this.difficulty;

    // React to the foe mid-attack: block a close swing, punish a whiffed heavy.
    if (foe.move && dist < 190) {
      const foeDef = foe.move.def;
      const foeTotal = foeDef.startup + foeDef.active + foeDef.recovery;
      if (foe.moveFrame < foeDef.startup && rng() < d.blockChance) {
        if (toward === 1) pad.left = true; else pad.right = true;
        if (foeDef.height === 'low') pad.down = true;
        return pad;
      }
      if (foe.moveFrame >= foeDef.startup + foeDef.active && foeDef.recovery >= 18 && dist < 150) {
        return this.attackPad(pad, me, foe, dist, rng, true);
      }
    }

    switch (this.plan) {
      case 'approach':
        if (toward === 1) pad.right = true; else pad.left = true;
        if (dist < 130) this.pickPlan(me, foe, rng);
        break;
      case 'retreat':
        if (away === 1) pad.right = true; else pad.left = true;
        if (dist > 420) this.pickPlan(me, foe, rng);
        break;
      case 'poke':
        if (dist > 120) { if (toward === 1) pad.right = true; else pad.left = true; }
        else return this.attackPad(pad, me, foe, dist, rng, false);
        break;
      case 'attack':
        if (dist > 140) { if (toward === 1) pad.right = true; else pad.left = true; }
        else return this.attackPad(pad, me, foe, dist, rng, true);
        break;
      case 'block':
        if (toward === 1) pad.left = true; else pad.right = true;
        if (rng() < 0.02) pad.down = true;
        break;
      case 'jumpIn':
        if (dist > 150) {
          if (toward === 1) pad.right = true; else pad.left = true;
          pad.upPressed = true;
        } else {
          pad.upPressed = true;
          pad.lightPressed = true;
        }
        break;
      case 'projectile':
        if (dist > 300) pad.specialPressed = true;
        else this.pickPlan(me, foe, rng);
        break;
      default:
        break;
    }
    return pad;
  }

  pickPlan(me, foe, rng) {
    const d = this.difficulty;
    const dist = Math.abs(foe.x - me.x);
    const lowHealth = me.health < 30;
    const foeLow = foe.health < 25;
    let options = PLANS;
    if (lowHealth) options = ['retreat', 'block', 'projectile', 'approach', 'poke'];
    else if (foeLow) options = ['attack', 'approach', 'poke', 'jumpIn', 'attack'];
    else if (dist > 380) options = ['approach', 'projectile', 'approach', 'jumpIn'];
    else if (dist < 110) options = ['attack', 'poke', 'block', 'retreat', 'attack'];
    this.plan = options[Math.floor(rng() * options.length)];
    // Reaction time: champion re-decides almost every beat, rookie lingers.
    this.planFrames = d.reaction + Math.floor(rng() * 26);
    if (rng() > d.aggression && (this.plan === 'attack' || this.plan === 'poke')) this.plan = 'approach';
  }

  attackPad(pad, me, foe, dist, rng, commit) {
    const r = rng();
    // Spend the super when it is full and the foe is in reach.
    if (me.meter >= 100 && dist < 170 && r < 0.8) { pad.superPressed = true; return pad; }
    if (dist < 90) {
      if (r < 0.3) pad.lightPressed = true;
      else if (r < 0.55) pad.mediumPressed = true;
      else if (r < 0.7) { pad.down = true; pad.mediumPressed = true; } // sweep
      else if (r < 0.85) { pad.down = true; pad.heavyPressed = true; } // launcher
      else pad.heavyPressed = true;
    } else if (dist < 130) {
      if (r < 0.45) pad.mediumPressed = true;
      else if (r < 0.7) pad.heavyPressed = true;
      else if (r < 0.85) { pad.down = true; pad.mediumPressed = true; }
      else pad.lightPressed = true;
    } else if (dist < 320 && r < 0.35 && commit) {
      pad.specialPressed = true;
    } else {
      pad.dashPressed = true;
    }
    return pad;
  }
}

export function blankPad() {
  return {
    left: false, right: false, up: false, down: false,
    leftPressed: false, rightPressed: false, upPressed: false,
    lightPressed: false, mediumPressed: false, heavyPressed: false,
    specialPressed: false, superPressed: false, dashPressed: false,
  };
}
