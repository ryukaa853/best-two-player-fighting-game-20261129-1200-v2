// Ember Clash v2 — configuration: every tunable number of the game lives here.
// One arena, one fixed timestep, one seeded random stream: the same seed always
// plays the same match, which is what makes the screenshot scenes reproducible.
export const VIEW = { width: 1280, height: 720 };
export const GROUND_Y = 606;
export const STEP = 1 / 60;
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;
export const MAX_METER = 100;
export const SUPER_COST = 100;
export const FIGHTER = {
  height: 132,
  width: 56,
  walkSpeed: 260,
  dashSpeed: 720,
  dashFrames: 12,
  jumpVelocity: 880,
  gravity: 2400,
  blockChip: 0.12,
  hitstopLight: 3,
  hitstopMedium: 5,
  hitstopHeavy: 8,
  comboWindowFrames: 45,
};
export const ARENA = { left: 90, right: 1190, floorTop: GROUND_Y };
// Colours of the two stage palettes, picked so the fighters always read against them.
export const STAGES = [
  { id: 'lantern', name: 'Lantern Festival', sub: 'paper lanterns · dusk market' },
  { id: 'garden', name: 'Stone Garden', sub: 'raked sand · drifting petals' },
];
export const DIFFICULTIES = [
  { id: 'rookie', name: 'ROOKIE', reaction: 22, aggression: 0.35, blockChance: 0.25 },
  { id: 'adept', name: 'ADEPT', reaction: 14, aggression: 0.55, blockChance: 0.45 },
  { id: 'champion', name: 'CHAMPION', reaction: 8, aggression: 0.75, blockChance: 0.65 },
];
