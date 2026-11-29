// Ember Clash v2 — screenshot scenes behind ?shot=<name>. Each scene plays the
// real engine forward from a fresh match for a fixed number of fixed steps,
// steered by a scripted pad (a function of the frame number), never by a human
// and never by Math.random: the same seed always gives the same frame. The
// cover shows a mid-fight clash, the super shows a super connecting, the
// winner shows a K.O. with the winner's banner, and select shows the fighter
// picker. Nothing here edits pixels — every shot is a real render.
import { SCREENS } from './engine.js';
import { blankPad } from './ai.js';

function runFight(engine, totalFrames, director) {
  for (let f = 0; f < totalFrames; f += 1) {
    const pads = [blankPad(), blankPad()];
    director(pads[0], pads[1], f);
    engine.step(pads);
  }
}

function approach(pad, dir, from, to) {
  return (frame) => {
    if (frame >= from && frame < to) {
      if (dir === 1) pad.right = true;
      else pad.left = true;
    }
  };
}

function setupMatch(engine, p1, p2, stage) {
  engine.mode = 'cpu';
  engine.p1FighterId = p1;
  engine.p2FighterId = p2;
  engine.stageId = stage;
  engine.startMatch();
}

export function stageShot(engine, name) {
  if (name === 'select') {
    engine.menuAction('confirm'); // title -> mode
    engine.menuAction('confirm'); // mode -> fighter select
    return;
  }
  if (name === 'fight') {
    setupMatch(engine, 'kira', 'bram', 'lantern');
    // Intro runs 75 frames; the director's frame counts start at FIGHT.
    // Capture at fight frame 233 (runFight runs frames 0..total-1, so the total
    // is one more): both fighters have just traded hits in the same beat
    // (Bram's hook on Kira, Kira's fireball on Bram) — sparks and floaters
    // still live, both hit-flashes already over, both in colour.
    let fightFrame = -75;
    runFight(engine, 75 + 234, (p1, p2, f) => {
      fightFrame = f - 75;
      if (fightFrame < 0) return;
      approach(p1, 1, 0, 52)(fightFrame);
      approach(p2, -1, 0, 52)(fightFrame);
      if (fightFrame === 56) p1.mediumPressed = true;
      if (fightFrame === 62) p2.lightPressed = true;
      if (fightFrame === 96) p1.specialPressed = true;
      if (fightFrame === 130) { p2.upPressed = true; }
      if (fightFrame === 146) p2.lightPressed = true;
      if (fightFrame === 168) p1.heavyPressed = true;
      if (fightFrame === 176) { p2.down = true; p2.mediumPressed = true; }
      if (fightFrame === 200) p1.specialPressed = true;
      if (fightFrame === 205) p1.lightPressed = true;
      if (fightFrame === 212) p2.mediumPressed = true;
    });
    return;
  }
  if (name === 'super') {
    setupMatch(engine, 'kira', 'sable', 'garden');
    engine.fighters[0].meter = 100;
    // Capture at fight frame 70: the super is mid-active (flash and ring live).
    let fightFrame = -75;
    runFight(engine, 75 + 70, (p1, p2, f) => {
      fightFrame = f - 75;
      if (fightFrame < 0) return;
      approach(p1, 1, 0, 52)(fightFrame);
      approach(p2, -1, 0, 52)(fightFrame);
      if (fightFrame === 56) p1.superPressed = true;
    });
    return;
  }
  if (name === 'winner') {
    setupMatch(engine, 'kira', 'bram', 'lantern');
    engine.fighters[1].health = 12;
    // Walk in close first (heavy reach is 104): capture at fight frame 118,
    // well inside the K.O. banner with Bram down and Kira in his win pose.
    let fightFrame = -75;
    runFight(engine, 75 + 118, (p1, p2, f) => {
      fightFrame = f - 75;
      if (fightFrame < 0) return;
      approach(p1, 1, 0, 60)(fightFrame);
      approach(p2, -1, 0, 46)(fightFrame);
      if (fightFrame === 64) p1.heavyPressed = true;
    });
    return;
  }
  // Unknown name: the title screen.
}
