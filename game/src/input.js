// Ember Clash v2 — keyboard and mouse input. One object owns the key state: held
// keys for movement and blocking, and edge-triggered presses (a key that went
// down since the last frame) for jumps and attacks, so a tap is never lost
// between frames. The engine reads a plain pad object per player; this module
// is the only place that knows which physical key means what.
const P1_KEYS = {
  left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS',
  light: 'KeyF', medium: 'KeyG', heavy: 'KeyH',
  special: 'KeyR', super: 'KeyT', dash: 'KeyE',
};
const P2_KEYS = {
  left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
  light: ['Numpad1', 'Comma'], medium: ['Numpad2', 'Period'], heavy: ['Numpad3', 'Slash'],
  special: ['Numpad0', 'Semicolon'], super: ['NumpadEnter', 'Quote'], dash: 'ShiftRight',
};
const GAME_CODES = new Set([
  'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyF', 'KeyG', 'KeyH', 'KeyR', 'KeyT', 'KeyE',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'Numpad1', 'Numpad2', 'Numpad3', 'Numpad0', 'NumpadEnter', 'ShiftRight',
  'Comma', 'Period', 'Slash', 'Semicolon', 'Quote', 'Space',
]);

export class Input {
  constructor(canvas) {
    this.held = new Set();
    this.pressed = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.click = null; // {x, y} consumed once
    this.anyPressed = false;
    window.addEventListener('keydown', (e) => {
      if (GAME_CODES.has(e.code)) e.preventDefault();
      if (!e.repeat) {
        this.pressed.add(e.code);
        this.anyPressed = true;
      }
      this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => { this.held.clear(); });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.click = {
        x: (e.clientX - r.left) * (canvas.width / r.width),
        y: (e.clientY - r.top) * (canvas.height / r.height),
      };
      this.anyPressed = true;
    });
  }

  has(code) { return this.held.has(code); }
  hit(code) { return this.pressed.has(code); }
  hitAny(codes) { return codes.some((c) => this.pressed.has(c)); }

  /** Edge-triggered menu keys, read once per frame by main.js. */
  menuKeys() {
    return {
      confirm: this.hit('Enter') || this.hit('Space') || this.hit('NumpadEnter'),
      back: this.hit('Escape') || this.hit('Backspace'),
      up: this.hit('ArrowUp') || this.hit('KeyW'),
      down: this.hit('ArrowDown') || this.hit('KeyS'),
      left: this.hit('ArrowLeft') || this.hit('KeyA'),
      right: this.hit('ArrowRight') || this.hit('KeyD'),
      any: this.anyPressed,
    };
  }

  consumeClick() {
    const c = this.click;
    this.click = null;
    return c;
  }

  padFor(player) {
    const map = player === 0 ? P1_KEYS : P2_KEYS;
    const has = (k) => (Array.isArray(k) ? k.some((c) => this.held.has(c)) : this.held.has(k));
    const hit = (k) => (Array.isArray(k) ? k.some((c) => this.pressed.has(c)) : this.pressed.has(k));
    return {
      left: has(map.left), right: has(map.right), up: has(map.up), down: has(map.down),
      leftPressed: hit(map.left), rightPressed: hit(map.right), upPressed: hit(map.up),
      lightPressed: hit(map.light), mediumPressed: hit(map.medium), heavyPressed: hit(map.heavy),
      specialPressed: hit(map.special), superPressed: hit(map.super), dashPressed: hit(map.dash),
    };
  }

  /** Mouse click during a fight: left half = P1 light, right half = P2 light. */
  fightClickPad(pads) {
    const c = this.consumeClick();
    if (!c) return;
    if (c.x < 640) pads[0].lightPressed = true;
    else pads[1].lightPressed = true;
  }

  endFrame() {
    this.pressed.clear();
    this.anyPressed = false;
  }
}
