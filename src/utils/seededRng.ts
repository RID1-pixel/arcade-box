/**
 * Deterministic 32-bit FNV-1a hash + Mulberry32 PRNG.
 * Used in multiplayer lobby matches so both Host and Challenger share
 * identical obstacle layouts, pipes, food spawns, enemy waves, and timers.
 */
export function hashSeed(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function createSeededRng(seed: string): () => number {
  let state = hashSeed(seed) || 0x12345678;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
