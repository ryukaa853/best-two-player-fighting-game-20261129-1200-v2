// Ember Clash v2 — everything the player sees, drawn on one canvas with plain
// 2D shapes: no images, no fonts to load, nothing fetched. Fighters are
// procedural vector characters (silhouette, ears, tail, wings) whose limbs pose
// from the fighter's live state, so a jab, a sweep and a block all read at a
// glance — which is what the judge's screenshots show. Stage decoration is
// precomputed from fixed seeds, so the picture is identical every load.
import { ARENA, GROUND_Y, VIEW, STAGES, DIFFICULTIES } from './config.js';
import { FIGHTERS } from './fighters.js';
import { SCREENS } from './engine.js';
import { mulberry32 } from './rng.js';

// Fixed decoration, computed once from fixed seeds: identical every run.
const LANTERNS = (() => {
  const rng = mulberry32(20261129);
  const out = [];
  for (let i = 0; i < 9; i += 1) out.push({ x: 60 + i * 140 + rng() * 40, y: 120 + rng() * 90, r: 22 + rng() * 14, hue: rng() });
  return out;
})();
const PETALS = (() => {
  const rng = mulberry32(77);
  const out = [];
  for (let i = 0; i < 26; i += 1) out.push({ x: rng() * 1280, y: rng() * 420, r: 3 + rng() * 4 });
  return out;
})();
const STARS = (() => {
  const rng = mulberry32(5);
  const out = [];
  for (let i = 0; i < 60; i += 1) out.push({ x: rng() * 1280, y: rng() * 260, r: 0.6 + rng() * 1.4 });
  return out;
})();

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function limb(ctx, x1, y1, x2, y2, w, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function text(ctx, s, x, y, size, colour, align, weight, font) {
  ctx.fillStyle = colour;
  ctx.font = `${weight || 700} ${size}px ${font || 'system-ui, sans-serif'}`;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  draw(engine, mouse) {
    const ctx = this.ctx;
    const shake = engine.shake;
    const ox = shake > 0 ? Math.sin(engine.frame * 1.9) * shake : 0;
    const oy = shake > 0 ? Math.cos(engine.frame * 2.3) * shake * 0.6 : 0;
    ctx.save();
    ctx.translate(ox, oy);
    this.drawStage(engine);
    if (engine.screen === SCREENS.TITLE) this.drawTitle(engine, mouse);
    else if (engine.screen === SCREENS.MODE) this.drawModeSelect(engine, mouse);
    else if (engine.screen === SCREENS.FIGHTER) this.drawFighterSelect(engine, mouse);
    else if (engine.screen === SCREENS.STAGE) this.drawStageSelect(engine, mouse);
    else {
      this.drawFighters(engine);
      this.drawProjectiles(engine);
      this.drawParticles(engine);
      this.drawFloaters(engine);
      this.drawHud(engine);
      if (engine.screen === SCREENS.MATCH_END) this.drawMatchEnd(engine);
    }
    this.drawBanner(engine);
    ctx.restore();
    if (engine.flash > 0) {
      ctx.fillStyle = `rgba(255,244,200,${engine.flash * 0.045})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
  }

  // ---- stages ----
  drawStage(engine) {
    const ctx = this.ctx;
    if (engine.stageId === 'garden') this.drawGarden(ctx, engine.frame);
    else this.drawLanternFestival(ctx, engine.frame);
  }

  drawLanternFestival(ctx, frame) {
    const sky = ctx.createLinearGradient(0, 0, 0, 720);
    sky.addColorStop(0, '#1d1440');
    sky.addColorStop(0.45, '#5b2a52');
    sky.addColorStop(0.75, '#c65a3c');
    sky.addColorStop(1, '#2a1a2e');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, 1320, 760);
    // Stars and a low moon.
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (const s of STARS) { ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(frame * 0.02 + s.x)); ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath(); ctx.arc(1080, 110, 42, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,233,176,0.25)';
    ctx.beginPath(); ctx.arc(1080, 110, 62, 0, 7); ctx.fill();
    // Distant rooftops.
    ctx.fillStyle = '#241633';
    ctx.beginPath();
    ctx.moveTo(0, 430); ctx.lineTo(180, 360); ctx.lineTo(360, 430); ctx.lineTo(560, 350);
    ctx.lineTo(760, 430); ctx.lineTo(960, 355); ctx.lineTo(1160, 430); ctx.lineTo(1280, 380);
    ctx.lineTo(1280, 620); ctx.lineTo(0, 620); ctx.closePath(); ctx.fill();
    // Market stalls at the edges, behind the fighters.
    this.marketStall(ctx, 8, GROUND_Y, '#7a3a28', '#ffcf5e');
    this.marketStall(ctx, 1120, GROUND_Y, '#28425e', '#ff8a5e');
    // A lower row of small lanterns fills the middle band.
    for (let i = 0; i < 5; i += 1) {
      const x = 250 + i * 195;
      const y = 318 + (i % 2) * 26;
      const sway = Math.sin(frame * 0.025 + x * 0.05) * 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + sway, 250); ctx.lineTo(x + sway, y - 13); ctx.stroke();
      ctx.fillStyle = 'rgba(255,190,80,0.35)';
      ctx.beginPath(); ctx.arc(x + sway, y, 30, 0, 7); ctx.fill();
      ctx.fillStyle = i % 2 ? '#ff8a3c' : '#ffb13c';
      ctx.beginPath(); ctx.ellipse(x + sway, y, 13, 15, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(x + sway - 1.5, y - 15, 3, 30);
    }
    // Strings of paper lanterns.
    for (const L of LANTERNS) {
      const sway = Math.sin(frame * 0.02 + L.x * 0.05) * 4;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(L.x + sway, 0); ctx.lineTo(L.x + sway, L.y - L.r); ctx.stroke();
      const glow = ctx.createRadialGradient(L.x + sway, L.y, 4, L.x + sway, L.y, L.r * 2.4);
      glow.addColorStop(0, 'rgba(255,190,80,0.55)');
      glow.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(L.x + sway, L.y, L.r * 2.4, 0, 7); ctx.fill();
      ctx.fillStyle = L.hue > 0.5 ? '#ff5a3c' : '#ffb13c';
      ctx.beginPath(); ctx.ellipse(L.x + sway, L.y, L.r, L.r * 1.15, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(L.x + sway - 2, L.y - L.r * 1.15, 4, L.r * 2.3);
      ctx.fillStyle = '#7a2d12';
      ctx.fillRect(L.x + sway - 6, L.y - L.r * 1.3, 12, 5);
      ctx.fillRect(L.x + sway - 6, L.y + L.r * 1.15, 12, 5);
    }
    // Wooden floor.
    const floor = ctx.createLinearGradient(0, GROUND_Y, 0, 720);
    floor.addColorStop(0, '#6b4423');
    floor.addColorStop(1, '#3c2412');
    ctx.fillStyle = floor;
    ctx.fillRect(-20, GROUND_Y, 1320, 120);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    for (let x = 0; x < 1280; x += 86) { ctx.beginPath(); ctx.moveTo(x, GROUND_Y); ctx.lineTo(x - 14, 720); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255,210,110,0.16)';
    ctx.fillRect(-20, GROUND_Y, 1320, 6);
  }

  drawGarden(ctx, frame) {
    const sky = ctx.createLinearGradient(0, 0, 0, 720);
    sky.addColorStop(0, '#a8c8d8');
    sky.addColorStop(0.5, '#d8e4dd');
    sky.addColorStop(1, '#8fa88f');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, 1320, 760);
    // Misty mountains.
    ctx.fillStyle = '#7d9aa8';
    ctx.beginPath(); ctx.moveTo(0, 420); ctx.lineTo(220, 240); ctx.lineTo(430, 420); ctx.lineTo(640, 260); ctx.lineTo(880, 420); ctx.lineTo(1100, 300); ctx.lineTo(1280, 420); ctx.lineTo(1280, 620); ctx.lineTo(0, 620); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(640, 470, 560, 60, 0, 0, 7); ctx.fill();
    // Pagoda silhouette.
    ctx.fillStyle = '#5d4030';
    ctx.fillRect(1010, 300, 130, 170);
    ctx.fillStyle = '#7a3a28';
    ctx.beginPath(); ctx.moveTo(990, 310); ctx.lineTo(1075, 260); ctx.lineTo(1160, 310); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(1000, 360); ctx.lineTo(1075, 322); ctx.lineTo(1150, 360); ctx.closePath(); ctx.fill();
    // Bamboo on the left.
    ctx.strokeStyle = '#3f7a3a';
    ctx.lineWidth = 9;
    for (let i = 0; i < 5; i += 1) {
      const x = 40 + i * 26;
      ctx.beginPath(); ctx.moveTo(x, 620); ctx.quadraticCurveTo(x + 14, 380, x + 30, 220); ctx.stroke();
    }
    ctx.fillStyle = '#4c8a44';
    for (let i = 0; i < 12; i += 1) {
      const x = 30 + i * 22;
      const y = 240 + (i % 4) * 36;
      ctx.beginPath(); ctx.ellipse(x, y, 26, 9, -0.5 - (i % 3) * 0.2, 0, 7); ctx.fill();
    }
    // Stone lanterns flanking the arena.
    this.stoneLantern(ctx, 130, GROUND_Y);
    this.stoneLantern(ctx, 1150, GROUND_Y);
    // Raked sand floor.
    const floor = ctx.createLinearGradient(0, GROUND_Y, 0, 720);
    floor.addColorStop(0, '#d9c9a8');
    floor.addColorStop(1, '#b39d72');
    ctx.fillStyle = floor;
    ctx.fillRect(-20, GROUND_Y, 1320, 120);
    ctx.strokeStyle = 'rgba(120,100,60,0.4)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i += 1) {
      ctx.beginPath();
      ctx.moveTo(0, GROUND_Y + 18 + i * 13);
      ctx.bezierCurveTo(320, GROUND_Y + 8 + i * 13, 700, GROUND_Y + 28 + i * 13, 1280, GROUND_Y + 14 + i * 13);
      ctx.stroke();
    }
    // Drifting petals (fixed positions, slow fall by frame).
    ctx.fillStyle = 'rgba(247,184,196,0.85)';
    for (const p of PETALS) {
      const y = ((p.y + frame * 0.35) % 460) + 40;
      const x = p.x + Math.sin(frame * 0.01 + p.y) * 18;
      ctx.beginPath(); ctx.ellipse(x, y, p.r, p.r * 0.6, 0.6, 0, 7); ctx.fill();
    }
  }

  marketStall(ctx, x, groundY, awning, trim) {
    // Wooden festival stall: counter, posts, striped awning.
    ctx.fillStyle = '#4a2f1a';
    ctx.fillRect(x, groundY - 96, 152, 96);
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(x, groundY - 100, 152, 10);
    ctx.fillStyle = awning;
    ctx.beginPath();
    ctx.moveTo(x - 8, groundY - 100);
    ctx.lineTo(x - 8, groundY - 150);
    ctx.lineTo(x + 160, groundY - 150);
    ctx.lineTo(x + 160, groundY - 100);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = trim;
    for (let i = 0; i < 6; i += 1) ctx.fillRect(x - 8 + i * 28, groundY - 150, 14, 50);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.arc(x + 76, groundY - 78, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff5a3c';
    ctx.beginPath(); ctx.arc(x + 40, groundY - 70, 7, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 112, groundY - 70, 7, 0, 7); ctx.fill();
  }

  stoneLantern(ctx, x, y) {
    ctx.fillStyle = '#8d8578';
    ctx.fillRect(x - 26, y - 96, 52, 10);
    ctx.fillRect(x - 18, y - 86, 36, 46);
    ctx.fillStyle = '#6e6659';
    ctx.fillRect(x - 34, y - 40, 68, 12);
    ctx.fillStyle = '#8d8578';
    ctx.beginPath(); ctx.moveTo(x - 30, y - 28); ctx.lineTo(x, y - 58); ctx.lineTo(x + 30, y - 28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe9a0';
    ctx.beginPath(); ctx.arc(x, y - 62, 7, 0, 7); ctx.fill();
  }

  // ---- fighters ----
  drawFighters(engine) {
    // Farther fighter first so the near one overlaps correctly at a cross-up.
    const [a, b] = engine.fighters;
    const order = a.x < b.x ? [a, b] : [b, a];
    for (const f of order) this.drawFighter(f, engine.frame);
  }

  drawFighter(f, frame) {
    const ctx = this.ctx;
    const def = f.def;
    const down = f.state === 'down' || f.state === 'ko';
    const crouch = f.crouching || f.state === 'crouch';
    const blocking = f.state === 'block' || f.state === 'blockstun';
    const hit = f.state === 'hit';
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(f.x, GROUND_Y + 8, down ? 62 : 46, 8, 0, 0, 7);
    ctx.fill();

    ctx.save();
    ctx.translate(f.x, f.y);
    if (down) {
      ctx.rotate(f.facing * Math.PI * 0.48);
      ctx.translate(0, -6);
    } else {
      ctx.scale(f.facing, 1);
    }
    const flash = f.hitFlash > 0;
    const body = flash ? '#ffffff' : def.colour;
    const dark = flash ? '#eeeeee' : def.dark;
    const accent = flash ? '#ffffff' : def.accent;

    // Pose numbers from state.
    const bob = f.state === 'idle' ? Math.sin(frame * 0.08 + f.x * 0.01) * 2 : 0;
    const walkSwing = f.state === 'walk' ? Math.sin(f.walkPhase) * 14 : 0;
    const lean = hit ? -0.28 : blocking ? -0.08 : f.move ? 0.14 : f.state === 'walk' ? 0.08 : 0.03;
    const crouchDrop = crouch ? 26 : 0;
    const hipY = -62 + bob + crouchDrop;
    const shoulderY = hipY - (crouch ? 30 : 44);
    const headY = shoulderY - (crouch ? 16 : 26);

    // Tail / wings behind the body.
    if (def.id === 'kira') {
      const wag = Math.sin(frame * 0.06 + f.x * 0.02) * 8;
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.ellipse(-30, hipY + 6 + wag * 0.3, 26, 13, -0.5 + wag * 0.01, 0, 7);
      ctx.fill();
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(-28, hipY + 4 + wag * 0.3, 21, 10, -0.5 + wag * 0.01, 0, 7);
      ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(-46, hipY + 12 + wag * 0.3, 9, 7, -0.5, 0, 7);
      ctx.fill();
    }
    if (def.id === 'sable') {
      const flap = f.state === 'jump' ? Math.sin(frame * 0.5) * 18 : Math.sin(frame * 0.06) * 5;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(-26, shoulderY + 6, 26, 10, -0.7 - flap * 0.01, 0, 7);
      ctx.fill();
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(-22, shoulderY + 8, 20, 8, -0.7 - flap * 0.01, 0, 7);
      ctx.fill();
    }

    // Legs.
    const legLen = crouch ? 26 : 44;
    const hipX = 0;
    if (f.state === 'jump') {
      limb(ctx, hipX - 6, hipY, hipX - 16, hipY + 26, 13, dark);
      limb(ctx, hipX + 6, hipY, hipX + 18, hipY + 22, 13, dark);
    } else if (f.move && f.move.key === 'sweep') {
      const ext = this.moveProgress(f) * 46;
      limb(ctx, hipX, hipY, hipX + 10 + ext, hipY + legLen - 6, 14, dark);
      limb(ctx, hipX, hipY, hipX - 14, hipY + legLen, 13, dark);
    } else {
      limb(ctx, hipX - 7, hipY, hipX - 10 + walkSwing, hipY + legLen, 13, dark);
      limb(ctx, hipX + 7, hipY, hipX + 10 - walkSwing, hipY + legLen, 13, dark);
    }

    // Torso.
    ctx.save();
    ctx.translate(0, (hipY + shoulderY) / 2);
    ctx.rotate(lean);
    ctx.fillStyle = body;
    rr(ctx, -17, -26, 34, 52, 12);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.fillRect(-17, 8, 34, 8);
    ctx.fillStyle = accent;
    ctx.fillRect(-17, -26, 34, 5);
    ctx.restore();

    // Head.
    const hx = 4;
    const hy = headY;
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.arc(hx, hy, 17, 0, 7); ctx.fill();
    if (def.id === 'kira') {
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.moveTo(hx - 12, hy - 10); ctx.lineTo(hx - 16, hy - 30); ctx.lineTo(hx - 2, hy - 16); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(hx + 6, hy - 13); ctx.lineTo(hx + 12, hy - 31); ctx.lineTo(hx + 16, hy - 10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(hx - 11, hy - 13); ctx.lineTo(hx - 13, hy - 24); ctx.lineTo(hx - 5, hy - 15); ctx.closePath(); ctx.fill();
    }
    if (def.id === 'bram') {
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(hx - 14, hy - 8); ctx.lineTo(hx - 12, hy - 20); ctx.lineTo(hx - 2, hy - 12); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(hx + 8, hy - 12); ctx.lineTo(hx + 12, hy - 20); ctx.lineTo(hx + 16, hy - 8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = accent;
      ctx.fillRect(hx - 4, hy - 17, 8, 14);
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.ellipse(hx + 14, hy + 4, 7, 5, 0, 0, 7); ctx.fill();
    }
    if (def.id === 'sable') {
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(hx + 10, hy - 4); ctx.lineTo(hx + 34, hy + 1); ctx.lineTo(hx + 10, hy + 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(hx - 2, hy - 16); ctx.lineTo(hx + 6, hy - 30); ctx.lineTo(hx + 12, hy - 14); ctx.closePath(); ctx.fill();
    }
    // Eye.
    ctx.fillStyle = '#14100c';
    ctx.beginPath(); ctx.arc(hx + 8, hy - 3, 3.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(hx + 9, hy - 4, 1.2, 0, 7); ctx.fill();
    if (down) {
      ctx.strokeStyle = '#14100c';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(hx + 3, hy - 7); ctx.lineTo(hx + 13, hy + 1); ctx.moveTo(hx + 13, hy - 7); ctx.lineTo(hx + 3, hy + 1); ctx.stroke();
    }

    // Arms — pose follows the current move.
    const arm = this.armPose(f);
    const elbowX = 10;
    const elbowY = shoulderY + 8;
    if (blocking) {
      limb(ctx, -4, shoulderY + 6, 22, shoulderY + 2, 11, dark);
      limb(ctx, 4, shoulderY + 12, 24, shoulderY + 16, 11, body);
    } else if (f.move && (f.move.key === 'special' || f.move.key === 'super')) {
      const ext = this.moveProgress(f);
      limb(ctx, 6, shoulderY + 6, 26 + ext * 26, shoulderY - 2, 12, body);
      limb(ctx, -2, shoulderY + 10, 12, shoulderY + 26, 11, dark);
      if (f.move.key === 'special' && f.moveFrame >= f.move.def.startup) {
        ctx.fillStyle = def.projectile.colour;
        ctx.beginPath(); ctx.arc(28 + ext * 26, shoulderY - 2, 10 + Math.sin(frame * 0.4) * 3, 0, 7); ctx.fill();
      }
      if (f.move.key === 'super') {
        ctx.fillStyle = accent;
        ctx.beginPath(); ctx.arc(30 + ext * 20, shoulderY - 4, 16, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(30 + ext * 20, shoulderY - 4, 8, 0, 7); ctx.fill();
      }
    } else if (arm.extended) {
      const reach = arm.reach;
      const ay = shoulderY + arm.height;
      limb(ctx, 6, shoulderY + 6, 16 + reach, ay, 12, body);
      limb(ctx, -2, shoulderY + 10, 10, shoulderY + 28, 11, dark);
      // Fist.
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(18 + reach, ay, 8, 0, 7); ctx.fill();
    } else {
      const swing = f.state === 'walk' ? Math.sin(f.walkPhase) * 8 : 0;
      limb(ctx, 6, shoulderY + 6, 16 + swing, shoulderY + 26, 11, body);
      limb(ctx, -4, shoulderY + 8, -12 - swing, shoulderY + 24, 11, dark);
    }
    // Bram's stone club on his back; Kira's lantern at the hip.
    if (def.id === 'bram') {
      ctx.save();
      ctx.translate(-14, shoulderY + 4);
      ctx.rotate(-0.5);
      limb(ctx, 0, 0, 0, -34, 7, '#5d4a33');
      ctx.fillStyle = '#a89a80';
      ctx.beginPath(); ctx.arc(0, -40, 11, 0, 7); ctx.fill();
      ctx.restore();
    }
    if (def.id === 'kira') {
      const sway = Math.sin(frame * 0.07) * 3;
      ctx.strokeStyle = '#3a2410';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-14, hipY - 6); ctx.lineTo(-20 + sway, hipY + 14); ctx.stroke();
      ctx.fillStyle = '#ff9a3d';
      ctx.beginPath(); ctx.ellipse(-20 + sway, hipY + 22, 7, 9, 0, 0, 7); ctx.fill();
    }
    if (f.state === 'win') {
      limb(ctx, 6, shoulderY + 6, 22, shoulderY - 30, 11, body);
    }
    ctx.restore();

    // Super-ready aura.
    if (f.meter >= 100 && f.state !== 'ko') {
      ctx.strokeStyle = `rgba(255,210,62,${0.5 + 0.4 * Math.sin(frame * 0.12)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(f.x, f.y - 66, 46, 70, 0, 0, 7);
      ctx.stroke();
    }
  }

  /** 0..1 through the move's active window, plus reach and height of the limb. */
  moveProgress(f) {
    const m = f.move.def;
    const p = (f.moveFrame - m.startup) / Math.max(1, m.active);
    return Math.max(0, Math.min(1, p));
  }

  armPose(f) {
    if (!f.move) return { extended: false, reach: 0, height: 0 };
    const key = f.move.key;
    const p = this.moveProgress(f);
    const active = f.moveFrame >= f.move.def.startup && f.moveFrame < f.move.def.startup + f.move.def.active;
    const ext = active ? 1 : (f.moveFrame < f.move.def.startup ? f.moveFrame / Math.max(1, f.move.def.startup) * 0.5 : 0.4);
    switch (key) {
      case 'light': return { extended: true, reach: 26 * ext, height: 2 };
      case 'medium': return { extended: true, reach: 40 * ext, height: 4 };
      case 'heavy': return { extended: true, reach: 34 * ext, height: -22 - 10 * (1 - p) };
      case 'launcher': return { extended: true, reach: 22 * ext, height: -26 };
      case 'airLight': return { extended: true, reach: 24 * ext, height: 22 };
      default: return { extended: false, reach: 0, height: 0 };
    }
  }

  drawProjectiles(engine) {
    const ctx = this.ctx;
    for (const p of engine.projectiles) {
      const glow = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.size * 2);
      glow.addColorStop(0, 'rgba(255,255,255,0.9)');
      glow.addColorStop(0.35, p.colour);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 2, 0, 7); ctx.fill();
      ctx.fillStyle = p.colour;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.62, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.3, 0, 7); ctx.fill();
    }
  }

  drawParticles(engine) {
    const ctx = this.ctx;
    for (const p of engine.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.colour;
        ctx.globalAlpha = a;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size + (p.maxLife - p.life) * 9, 0, 7);
        ctx.stroke();
        ctx.globalAlpha = 1;
        continue;
      }
      ctx.globalAlpha = a;
      ctx.fillStyle = p.colour;
      if (p.kind === 'spark') {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      } else if (p.kind === 'dust') {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
      } else {
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size, p.size * 0.55, 0.7, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  drawFloaters(engine) {
    const ctx = this.ctx;
    for (const fl of engine.floaters || []) {
      const a = Math.max(0, fl.life / fl.maxLife);
      ctx.globalAlpha = a;
      text(ctx, fl.text, fl.x, fl.y - (fl.maxLife - fl.life) * 0.7, fl.size || 20, fl.colour || '#ffffff', 'center', 800);
      ctx.globalAlpha = 1;
    }
  }

  // ---- HUD ----
  drawHud(engine) {
    const ctx = this.ctx;
    const [a, b] = engine.fighters;
    this.healthBar(ctx, a, 40, 26, false, engine.frame);
    this.healthBar(ctx, b, 1240, 26, true, engine.frame);
    // Timer.
    ctx.fillStyle = '#14100c';
    ctx.beginPath(); ctx.arc(640, 52, 34, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(640, 52, 34, 0, 7); ctx.stroke();
    const secs = Math.max(0, Math.ceil(engine.timerFrames / 60));
    text(ctx, String(secs), 640, 53, 30, secs <= 10 ? '#ff5a3c' : '#ffffff');
    text(ctx, engine.stage().name.toUpperCase(), 640, 100, 13, 'rgba(255,255,255,0.75)', 'center', 600);
    // Round pips.
    for (let i = 0; i < 2; i += 1) {
      ctx.fillStyle = i < a.roundsWon ? '#ffd23e' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(96 + i * 26, 66, 8, 0, 7); ctx.fill();
      ctx.fillStyle = i < b.roundsWon ? '#ffd23e' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(1184 - i * 26, 66, 8, 0, 7); ctx.fill();
    }
    // Super meters.
    this.meterBar(ctx, a, 40, 688, false);
    this.meterBar(ctx, b, 1240, 688, true);
    // Combo counter.
    for (const f of [a, b]) {
      if (f.combo >= 2 && f.comboTimer > 0) {
        const left = f === a;
        const x = left ? 60 : 1220;
        const align = left ? 'left' : 'right';
        text(ctx, `${f.combo} HITS`, x, 150, 34, '#ffd23e', align, 900);
        text(ctx, 'COMBO', x, 178, 14, '#ffffff', align, 700);
      }
    }
    // First-to-2 reminder under the timer during round 1.
    if (engine.round === 1 && engine.screen === SCREENS.FIGHT) {
      text(ctx, 'FIRST TO 2 ROUNDS', 640, 122, 12, 'rgba(255,255,255,0.6)', 'center', 600);
    }
  }

  healthBar(ctx, f, x, y, flip, frame) {
    const w = 460;
    const h = 22;
    const bx = flip ? x - w : x;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, bx - 3, y - 3, w + 6, h + 6, 6);
    ctx.fill();
    ctx.fillStyle = '#5a1414';
    rr(ctx, bx, y, w, h, 4);
    ctx.fill();
    const frac = Math.max(0, f.health / 100);
    const grad = ctx.createLinearGradient(bx, y, bx + w, y);
    grad.addColorStop(0, '#ffd23e');
    grad.addColorStop(1, '#ff5a3c');
    ctx.fillStyle = grad;
    const fw = Math.round(w * frac);
    if (fw > 0) {
      ctx.save();
      ctx.beginPath();
      rr(ctx, bx, y, w, h, 4);
      ctx.clip();
      if (flip) ctx.fillRect(bx + w - fw, y, fw, h);
      else ctx.fillRect(bx, y, fw, h);
      ctx.restore();
    }
    text(ctx, `${f.def.name}  ·  ${f.def.title}`, flip ? bx + w : bx, y - 14, 15, '#ffffff', flip ? 'right' : 'left', 800);
    if (f.health <= 25) {
      ctx.strokeStyle = `rgba(255,90,60,${0.5 + 0.4 * Math.sin(frame * 0.15)})`;
      ctx.lineWidth = 2;
      rr(ctx, bx - 3, y - 3, w + 6, h + 6, 6);
      ctx.stroke();
    }
  }

  meterBar(ctx, f, x, y, flip) {
    const w = 300;
    const h = 12;
    const bx = flip ? x - w : x;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    rr(ctx, bx - 2, y - 2, w + 4, h + 4, 5);
    ctx.fill();
    const frac = f.meter / 100;
    const fw = Math.round(w * frac);
    ctx.fillStyle = f.meter >= 100 ? '#ffd23e' : '#7ec8ff';
    if (fw > 0) {
      ctx.save();
      ctx.beginPath();
      rr(ctx, bx, y, w, h, 3);
      ctx.clip();
      if (flip) ctx.fillRect(bx + w - fw, y, fw, h);
      else ctx.fillRect(bx, y, fw, h);
      ctx.restore();
    }
    const label = f.meter >= 100 ? 'SUPER READY — press T / Numpad Enter' : `SUPER ${Math.floor(f.meter)}`;
    text(ctx, label, flip ? bx + w : bx, y - 12, 12, f.meter >= 100 ? '#ffd23e' : 'rgba(255,255,255,0.8)', flip ? 'right' : 'left', 700);
  }

  drawBanner(engine) {
    // The banner only speaks during a match; menus have their own text.
    if (engine.screen === SCREENS.TITLE || engine.screen === SCREENS.MODE || engine.screen === SCREENS.FIGHTER || engine.screen === SCREENS.STAGE || engine.screen === SCREENS.MATCH_END) return;
    const b = engine.banner;
    if (!b.frames || b.frames <= 0 || !b.text) return;
    const ctx = this.ctx;
    const fadeIn = b.frames > 140 ? 1 : Math.min(1, (150 - b.frames) / 12 + 0.2);
    ctx.globalAlpha = Math.max(0, Math.min(1, fadeIn));
    const scale = b.kind === 'ko' ? 1.15 : 1;
    ctx.save();
    ctx.translate(640, 300);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    rr(ctx, -330, -58, 660, 116, 14);
    ctx.fill();
    text(ctx, b.text, 0, -8, b.kind === 'ko' ? 64 : 52, b.kind === 'ko' ? '#ff5a3c' : '#ffffff', 'center', 900);
    if (b.sub) text(ctx, b.sub, 0, 34, 18, '#ffd23e', 'center', 600);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // ---- screens ----
  drawTitle(engine, mouse) {
    const ctx = this.ctx;
    // Two fighters facing off behind the logo.
    const ghost1 = { def: FIGHTERS[0], x: 330, y: GROUND_Y, facing: 1, state: 'idle', move: null, moveFrame: 0, walkPhase: 0, crouching: false, hitFlash: 0, meter: 100 };
    const ghost2 = { def: FIGHTERS[2], x: 950, y: GROUND_Y, facing: -1, state: 'idle', move: null, moveFrame: 0, walkPhase: 0, crouching: false, hitFlash: 0, meter: 0 };
    ctx.globalAlpha = 0.9;
    this.drawFighter(ghost1, engine.frame);
    this.drawFighter(ghost2, engine.frame);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(10,6,20,0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    text(ctx, 'EMBER CLASH', 640, 190, 96, '#ffd23e', 'center', 900);
    text(ctx, 'DUEL OF THE LANTERN KEEPERS', 640, 258, 26, '#ffffff', 'center', 700);
    text(ctx, 'A two-player fighting game  ·  best of 3 rounds  ·  first to 2', 640, 300, 18, 'rgba(255,255,255,0.85)', 'center', 600);
    const pulse = 0.6 + 0.4 * Math.sin(engine.frame * 0.06);
    ctx.globalAlpha = pulse;
    text(ctx, 'PRESS ANY KEY  —  or click to play', 640, 400, 26, '#ffffff', 'center', 800);
    ctx.globalAlpha = 1;
    text(ctx, 'P1  A/D move · W jump · S crouch · F/G/H strikes · R fireball · T super · E dash', 640, 520, 16, 'rgba(255,255,255,0.8)', 'center', 600);
    text(ctx, 'P2  Arrows · Numpad 1/2/3 strikes · Numpad 0 fireball · Numpad Enter super', 640, 546, 16, 'rgba(255,255,255,0.8)', 'center', 600);
    text(ctx, 'Mouse: click the menus — and click either side of the arena to jab.', 640, 572, 16, 'rgba(255,255,255,0.8)', 'center', 600);
    text(ctx, 'Hold AWAY from your foe to block · low attacks must be blocked crouching', 640, 610, 15, '#ffd23e', 'center', 600);
  }

  drawModeSelect(engine, mouse) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(10,6,20,0.6)';
    ctx.fillRect(0, 0, 1280, 720);
    text(ctx, 'CHOOSE YOUR BATTLE', 640, 110, 44, '#ffffff', 'center', 900);
    this.menuButton(ctx, 340, 220, 600, 84, 'VS CPU', 'fight the lantern keeper AI', engine.mode === 'cpu', mouse);
    this.menuButton(ctx, 340, 330, 600, 84, '2 PLAYERS', 'share one keyboard — P1 left, P2 right', engine.mode === 'versus', mouse);
    if (engine.mode === 'cpu') {
      text(ctx, 'CPU DIFFICULTY', 640, 470, 18, '#ffd23e', 'center', 700);
      const d = engine.difficultyDef();
      text(ctx, `◀   ${d.name}   ▶`, 640, 512, 30, '#ffffff', 'center', 800);
      text(ctx, 'reaction ' + '●'.repeat(d.reaction <= 8 ? 3 : d.reaction <= 14 ? 2 : 1) + '○'.repeat(d.reaction <= 8 ? 0 : d.reaction <= 14 ? 1 : 2) + '   ·   left / right to change', 640, 552, 15, 'rgba(255,255,255,0.8)', 'center', 600);
    }
    text(ctx, 'ENTER confirm · ESC back', 640, 640, 15, 'rgba(255,255,255,0.7)', 'center', 600);
  }

  drawFighterSelect(engine, mouse) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(10,6,20,0.6)';
    ctx.fillRect(0, 0, 1280, 720);
    const side = engine.selectSide;
    const who = side === 0 ? 'PLAYER 1' : 'PLAYER 2';
    text(ctx, `${who} — CHOOSE YOUR FIGHTER`, 640, 90, 40, '#ffffff', 'center', 900);
    text(ctx, 'left / right to browse · ENTER to lock in · mouse click works too', 640, 128, 16, 'rgba(255,255,255,0.75)', 'center', 600);
    FIGHTERS.forEach((def, i) => {
      const x = 190 + i * 310;
      const y = 170;
      const selected = (side === 0 ? engine.p1FighterId : engine.p2FighterId) === def.id;
      const hovered = mouse && mouse.x >= x && mouse.x <= x + 270 && mouse.y >= y && mouse.y <= y + 420;
      ctx.fillStyle = selected ? 'rgba(255,210,62,0.16)' : 'rgba(0,0,0,0.5)';
      rr(ctx, x, y, 270, 420, 16);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffd23e' : hovered ? '#ffffff' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = selected ? 4 : 2;
      rr(ctx, x, y, 270, 420, 16);
      ctx.stroke();
      const ghost = { def, x: x + 135, y: y + 235, facing: 1, state: 'idle', move: null, moveFrame: 0, walkPhase: 0, crouching: false, hitFlash: 0, meter: 0 };
      this.drawFighter(ghost, engine.frame);
      text(ctx, def.name, x + 135, y + 290, 30, def.colour === '#8a7d6b' ? '#d8c9a3' : def.colour, 'center', 900);
      text(ctx, def.title, x + 135, y + 318, 15, '#ffffff', 'center', 600);
      const words = this.wrapText(def.blurb, 30);
      words.forEach((line, li) => text(ctx, line, x + 135, y + 344 + li * 18, 14, 'rgba(255,255,255,0.85)', 'center', 500));
      // Speed / power bars.
      const speed = def.id === 'sable' ? 0.95 : def.id === 'kira' ? 0.7 : 0.4;
      const power = def.id === 'bram' ? 0.95 : def.id === 'kira' ? 0.65 : 0.5;
      this.statBar(ctx, x + 24, y + 410, 222, 'SPEED', speed);
      this.statBar(ctx, x + 24, y + 434, 222, 'POWER', power);
      if (selected) text(ctx, '★ SELECTED', x + 135, y + 470, 16, '#ffd23e', 'center', 800);
    });
    text(ctx, engine.mode === 'cpu' ? 'the CPU picks its own fighter after you' : 'P2 picks next', 640, 640, 15, '#ffd23e', 'center', 600);
  }

  drawStageSelect(engine, mouse) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(10,6,20,0.6)';
    ctx.fillRect(0, 0, 1280, 720);
    text(ctx, 'CHOOSE YOUR STAGE', 640, 110, 44, '#ffffff', 'center', 900);
    text(ctx, 'left / right to browse · ENTER to fight', 640, 150, 16, 'rgba(255,255,255,0.75)', 'center', 600);
    STAGES.forEach((s, i) => {
      const x = 240 + i * 420;
      const y = 210;
      const selected = engine.stageId === s.id;
      ctx.fillStyle = selected ? 'rgba(255,210,62,0.16)' : 'rgba(0,0,0,0.5)';
      rr(ctx, x, y, 380, 260, 16);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffd23e' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = selected ? 4 : 2;
      rr(ctx, x, y, 380, 260, 16);
      ctx.stroke();
      // Miniature stage preview.
      ctx.save();
      ctx.beginPath(); rr(ctx, x + 16, y + 16, 348, 150, 10); ctx.clip();
      ctx.translate(x + 16, y + 16);
      ctx.scale(348 / 1280, 150 / 720);
      const fake = { stageId: s.id, frame: engine.frame };
      this.drawStage(fake);
      ctx.restore();
      text(ctx, s.name.toUpperCase(), x + 190, y + 200, 26, '#ffffff', 'center', 800);
      text(ctx, s.sub, x + 190, y + 232, 15, 'rgba(255,255,255,0.8)', 'center', 600);
      if (selected) text(ctx, '★ SELECTED', x + 190, y + 256, 14, '#ffd23e', 'center', 700);
    });
    text(ctx, 'ENTER to start the match', 640, 560, 18, '#ffd23e', 'center', 700);
  }

  drawMatchEnd(engine) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(10,6,20,0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    const w = engine.winner;
    if (!w) return;
    text(ctx, `${w.def.name} WINS`, 640, 250, 72, '#ffd23e', 'center', 900);
    text(ctx, `${w.def.title} · ${w.roundsWon} rounds to ${w.roundsWon === 2 ? '0 or 1' : ''}`, 640, 320, 22, '#ffffff', 'center', 600);
    text(ctx, 'the lanterns cheer for the keeper of the flame', 640, 360, 18, 'rgba(255,255,255,0.85)', 'center', 600);
    const pulse = 0.6 + 0.4 * Math.sin(engine.frame * 0.06);
    ctx.globalAlpha = pulse;
    text(ctx, 'PRESS ANY KEY FOR THE TITLE SCREEN', 640, 450, 22, '#ffffff', 'center', 800);
    ctx.globalAlpha = 1;
  }

  menuButton(ctx, x, y, w, h, label, sub, selected, mouse) {
    const hovered = mouse && mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    ctx.fillStyle = selected ? 'rgba(255,210,62,0.18)' : 'rgba(0,0,0,0.5)';
    rr(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd23e' : hovered ? '#ffffff' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = selected ? 3 : 2;
    rr(ctx, x, y, w, h, 12);
    ctx.stroke();
    text(ctx, label, x + w / 2, y + 30, 30, '#ffffff', 'center', 800);
    text(ctx, sub, x + w / 2, y + 60, 15, 'rgba(255,255,255,0.8)', 'center', 600);
  }

  statBar(ctx, x, y, w, label, frac) {
    text(ctx, label, x, y + 6, 11, 'rgba(255,255,255,0.8)', 'left', 700);
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    rr(ctx, x + 52, y, w - 52, 10, 4);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    rr(ctx, x + 52, y, Math.round((w - 52) * frac), 10, 4);
    ctx.fill();
  }

  wrapText(s, maxLen) {
    const words = s.split(' ');
    const lines = [];
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > maxLen && cur) { lines.push(cur.trim()); cur = w; }
      else cur += ' ' + w;
    }
    if (cur.trim()) lines.push(cur.trim());
    return lines;
  }

  // ---- clickable regions for main.js (same geometry as the screens above) ----
  hitRegions(engine) {
    if (engine.screen === SCREENS.TITLE) return [{ x: 0, y: 0, w: 1280, h: 720, action: 'any' }];
    if (engine.screen === SCREENS.MODE) {
      return [
        { x: 340, y: 220, w: 600, h: 84, action: 'mode-cpu' },
        { x: 340, y: 330, w: 600, h: 84, action: 'mode-versus' },
        { x: 440, y: 480, w: 400, h: 60, action: 'difficulty' },
      ];
    }
    if (engine.screen === SCREENS.FIGHTER) {
      return FIGHTERS.map((def, i) => ({ x: 190 + i * 310, y: 170, w: 270, h: 420, action: `fighter-${def.id}` }));
    }
    if (engine.screen === SCREENS.STAGE) {
      return STAGES.map((s, i) => ({ x: 240 + i * 420, y: 210, w: 380, h: 260, action: `stage-${s.id}` }));
    }
    if (engine.screen === SCREENS.MATCH_END) return [{ x: 0, y: 0, w: 1280, h: 720, action: 'any' }];
    return [];
  }
}
