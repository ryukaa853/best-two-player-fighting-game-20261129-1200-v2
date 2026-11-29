// Ember Clash v2 — deterministic randomness. The game never calls Math.random:
// every random choice (CPU decisions, particles, stage decoration, projectile
// spread) draws from one seeded mulberry32 stream, so a match replayed from the
// same seed with the same inputs is bit-identical. Screenshots depend on it.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] from a stream. */
export function rangeInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one element of an array from a stream. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
