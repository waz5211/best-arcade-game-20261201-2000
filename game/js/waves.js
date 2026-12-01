// Wave director: what spawns, how many, how fast — difficulty ramps with the
// wave number and a Warden mini-boss arrives every 5th wave.
import { spawnEdgeEnemy } from './entities.js';

export function waveBudget(wave) {
  // Total creatures in the wave; grows, then soft-caps so late waves stay fair.
  return Math.min(8 + wave * 3, 42);
}

export function waveKinds(wave) {
  const kinds = ['mote'];
  if (wave >= 2) kinds.push('skitter');
  if (wave >= 3) kinds.push('splitter');
  if (wave >= 4) kinds.push('spitter');
  return kinds;
}

export function waveSpawnInterval(wave) {
  return Math.max(0.28, 0.95 - wave * 0.05);
}

export function makeWaveState(wave) {
  return {
    wave,
    toSpawn: waveBudget(wave),
    spawnTimer: 0.4,
    bossSpawned: false,
    bossDefeated: wave % 5 !== 0,
    banner: 0, // seconds left to show the "WAVE N" banner
  };
}

export function isBossWave(wave) {
  return wave % 5 === 0;
}

export function updateWave(state, dt, rng, enemies, onBossWarn) {
  const wave = state.wave;
  if (isBossWave(wave) && !state.bossSpawned && state.toSpawn <= 0) {
    state.bossSpawned = true;
    enemies.push(spawnEdgeEnemy(rng, wave, ['warden']));
    if (onBossWarn) onBossWarn();
  }
  if (state.toSpawn > 0) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      state.spawnTimer = waveSpawnInterval(wave);
      state.toSpawn -= 1;
      enemies.push(spawnEdgeEnemy(rng, wave, waveKinds(wave)));
      // From wave 3, creatures sometimes arrive in pairs.
      if (wave >= 3 && rng() < 0.3 && state.toSpawn > 0) {
        state.toSpawn -= 1;
        enemies.push(spawnEdgeEnemy(rng, wave, waveKinds(wave)));
      }
    }
  }
  state.banner = Math.max(0, state.banner - dt);
}

export function waveCleared(state, enemies) {
  return state.toSpawn <= 0 && enemies.length === 0 && state.bossDefeated;
}
