// Ember Clash v2 — all sound is synthesized with WebAudio: no audio files, no
// network, nothing to load. Short oscillator/noise blips for hits, blocks, jumps
// and KOs, plus a quiet pentatonic groove that loops on the title and fight
// screens. The AudioContext is created on the first user gesture, as browsers
// require; until then the game is simply silent.
const MASTER_GAIN = 0.32;
// A 16-step pentatonic bass line (A minor pentatonic) the music loop walks.
const BASS_LINE = [110, 0, 130.81, 0, 98, 0, 110, 0, 146.83, 0, 130.81, 0, 98, 87.31, 0, 0];
const HAT_STEPS = [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0];

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.musicOn = false;
    this.musicTimer = 0;
    this.musicStep = 0;
    this.noiseBuffer = null;
  }

  /** Call from any user gesture (key, click) — safe to call repeatedly. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = MASTER_GAIN;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate / 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let seed = 1234567;
    for (let i = 0; i < len; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 4294967296) * 2 - 1;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : MASTER_GAIN;
    return this.muted;
  }

  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol, filterFreq) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  hitLight() { this.noise(0.07, 0.5, 2600); this.tone(190, 0.07, 'square', 0.22, 90); }
  hitMedium() { this.noise(0.1, 0.65, 1800); this.tone(150, 0.1, 'square', 0.3, 70); }
  hitHeavy() { this.noise(0.16, 0.85, 1100); this.tone(110, 0.18, 'sawtooth', 0.4, 45); }
  block() { this.tone(620, 0.05, 'square', 0.16, 480); this.noise(0.04, 0.2, 4200); }
  whiff() { this.noise(0.09, 0.18, 900); }
  jump() { this.tone(280, 0.12, 'sine', 0.2, 560); }
  dash() { this.noise(0.08, 0.25, 1500); }
  fireball() { this.tone(520, 0.28, 'sawtooth', 0.22, 140); this.noise(0.22, 0.25, 700); }
  superReady() { this.tone(660, 0.09, 'triangle', 0.25); this.tone(880, 0.12, 'triangle', 0.25); }
  superHit() { this.noise(0.4, 0.9, 600); this.tone(90, 0.45, 'sawtooth', 0.5, 30); }
  ko() { this.noise(0.6, 0.9, 500); this.tone(70, 0.6, 'sawtooth', 0.5, 28); this.tone(440, 0.25, 'triangle', 0.2, 220); }
  roundStart() { this.tone(523, 0.1, 'triangle', 0.3); this.tone(784, 0.16, 'triangle', 0.3); }
  select() { this.tone(740, 0.06, 'triangle', 0.25); }
  confirm() { this.tone(660, 0.07, 'triangle', 0.28); this.tone(990, 0.12, 'triangle', 0.28); }

  startMusic() { this.musicOn = true; }
  stopMusic() { this.musicOn = false; }

  /** Called every frame with dt seconds; schedules the groove step by step. */
  update(dt) {
    if (!this.ctx || !this.musicOn || this.muted) return;
    this.musicTimer -= dt;
    if (this.musicTimer > 0) return;
    this.musicTimer += 0.21;
    const step = this.musicStep % 16;
    const bass = BASS_LINE[step];
    if (bass) this.tone(bass, 0.19, 'triangle', 0.16);
    if (HAT_STEPS[step]) this.noise(0.03, 0.08, 7000);
    if (step === 0) this.tone(220, 0.2, 'sine', 0.08);
    this.musicStep += 1;
  }
}
