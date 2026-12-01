// VOID HARVEST — game loop, state machine, collisions, scoring and waves.
// State: 'title' | 'playing' | 'paused' | 'over'. Shot states (?shot=) render
// deterministic frames for screenshots without any user input.
import { makeRng, clamp, dist2, angleTo, range } from './rng.js';
import { keys, mouse, installInput, moveVector, firing, dashPressed, consumeKey } from './input.js';
import { ensureAudio, toggleMute, sfx } from './audio.js';
import {
  WORLD, makePlayer, spawnEnemy, spawnEdgeEnemy, updatePlayer, playerFire,
  updateEnemy, splitEnemy, updateBullet, bulletOut, updateShard, updatePowerup,
  burst, updateParticles, POWERUP_TYPES,
} from './entities.js';
import { makeWaveState, updateWave, waveCleared, isBossWave } from './waves.js';
import {
  makeStars, drawWorld, drawHud, drawTitle, drawGameOver, drawPaused,
  drawWaveBanner, drawBossWarn,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

window.addEventListener('error', (e) => {
  window.__gameError = String(e.message || e.error || 'unknown error');
});

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot'); // 'start' | 'play' | 'end' | null
const seed = parseInt(params.get('seed') || '1', 10) || 1;

const BEST_KEY = 'void-harvest-best';
function loadBest() {
  try {
    return parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0;
  } catch {
    return 0;
  }
}
function saveBest(v) {
  try {
    localStorage.setItem(BEST_KEY, String(v));
  } catch {
    // Storage may be unavailable (e.g. hosted sandbox); best score stays in memory.
  }
}

function newGame() {
  const rng = makeRng(shotMode ? seed : (Date.now() % 2147483647));
  return {
    rng,
    state: 'title',
    time: 0,
    score: 0,
    best: loadBest(),
    lives: 3,
    wave: 1,
    combo: 1,
    comboTimer: 0,
    kills: 0,
    player: makePlayer(),
    enemies: [],
    bullets: [],
    shards: [],
    powerups: [],
    parts: [],
    stars: makeStars(1234, 130),
    waveState: makeWaveState(1),
    shake: 0,
    bossWarn: 0,
    flash: 0,
    over: false,
  };
}

let g = newGame();
installInput(canvas);

function startGame() {
  const best = g.best;
  g = newGame();
  g.best = best;
  g.state = 'playing';
  g.waveState.banner = 2.2;
  ensureAudio();
}

function gameOver() {
  g.state = 'over';
  g.over = true;
  if (g.score > g.best) {
    g.best = g.score;
    saveBest(g.best);
  }
  sfx.gameOver();
}

function dropShard(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    g.shards.push({
      x, y,
      vx: Math.cos(a) * range(g.rng, 40, 120),
      vy: Math.sin(a) * range(g.rng, 40, 120),
      t: Math.random() * 6, life: 9,
    });
  }
}

function dropPowerup(x, y) {
  if (g.rng() > 0.12) return;
  const roll = g.rng();
  let kind;
  if (roll < 0.25) kind = 'shield';
  else if (roll < 0.5) kind = 'rapid';
  else if (roll < 0.75) kind = 'spread';
  else if (roll < 0.95) kind = 'magnet';
  else kind = 'life';
  g.powerups.push({ kind, x, y, t: 0, life: 10 });
}

function killEnemy(e, idx) {
  g.enemies.splice(idx, 1);
  g.kills += 1;
  g.combo = Math.min(g.combo + 1, 16);
  g.comboTimer = 3;
  g.score += e.score * g.combo;
  burst(g.parts, e.x, e.y, '#ff5d73', 14, 260);
  burst(g.parts, e.x, e.y, '#ffe14d', 6, 160);
  dropShard(e.x, e.y, e.kind === 'warden' ? 12 : e.kind === 'splitter' ? 3 : 2);
  dropPowerup(e.x, e.y);
  if (e.kind === 'splitter') {
    for (const kid of splitEnemy(e, g.rng)) g.enemies.push(kid);
  }
  if (e.kind === 'warden') {
    g.waveState.bossDefeated = true;
    g.shake = 18;
    burst(g.parts, e.x, e.y, '#ff2e88', 40, 420, 1.0, 5);
    burst(g.parts, e.x, e.y, '#ffd166', 24, 300, 0.8, 4);
  } else {
    g.shake = Math.max(g.shake, 4);
  }
  sfx.enemyDie();
}

function hurtPlayer() {
  const p = g.player;
  if (p.invuln > 0) return;
  if (p.shield > 0) {
    p.shield = 0;
    p.invuln = 1.2;
    burst(g.parts, p.x, p.y, '#4dc3ff', 20, 300);
    sfx.playerHit();
    return;
  }
  g.lives -= 1;
  g.combo = 1;
  g.comboTimer = 0;
  p.invuln = 2.5;
  g.shake = 16;
  burst(g.parts, p.x, p.y, '#e8f0ff', 26, 360, 0.9, 4);
  burst(g.parts, p.x, p.y, '#ff5d73', 18, 280, 0.9, 4);
  sfx.playerHit();
  if (g.lives <= 0) {
    p.alive = false;
    burst(g.parts, p.x, p.y, '#ffffff', 40, 420, 1.2, 5);
    gameOver();
  }
}

function applyPowerup(kind) {
  const p = g.player;
  if (kind === 'shield') p.shield = 12;
  else if (kind === 'rapid') p.rapid = 10;
  else if (kind === 'spread') p.spread = 10;
  else if (kind === 'magnet') p.magnet = 12;
  else if (kind === 'life') g.lives = Math.min(5, g.lives + 1);
  sfx.powerup();
}

function update(dt) {
  g.time += dt;
  g.shake = Math.max(0, g.shake - dt * 30);
  g.bossWarn = Math.max(0, g.bossWarn - dt);
  updateParticles(g.parts, dt);

  if (g.state !== 'playing') return;

  const p = g.player;
  const mv = moveVector();
  const aim = Math.atan2(mouse.y - p.y, mouse.x - p.x);
  const dashed = updatePlayer(p, dt, mv, aim, firing(), dashPressed());
  if (dashed) {
    sfx.dash();
    burst(g.parts, p.x, p.y, '#7dffd4', 10, 200, 0.4, 3);
  }
  if (firing()) {
    const shots = playerFire(p);
    if (shots.length) {
      g.bullets.push(...shots);
      sfx.shoot();
    }
  }

  // Combo decay.
  if (g.comboTimer > 0) {
    g.comboTimer -= dt;
    if (g.comboTimer <= 0) g.combo = 1;
  }

  updateWave(g.waveState, dt, g.rng, g.enemies, () => {
    g.bossWarn = 2.5;
    sfx.bossWarn();
  });
  for (const e of g.enemies) updateEnemy(e, dt, p, g.rng, g.bullets);

  // Bullets.
  for (let i = g.bullets.length - 1; i >= 0; i--) {
    const b = g.bullets[i];
    updateBullet(b, dt);
    if (bulletOut(b)) { g.bullets.splice(i, 1); continue; }
    if (b.friendly) {
      for (let j = g.enemies.length - 1; j >= 0; j--) {
        const e = g.enemies[j];
        const rr = e.r + b.r;
        if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
          g.bullets.splice(i, 1);
          e.hp -= b.damage;
          e.flash = 0.08;
          burst(g.parts, b.x, b.y, '#9fdcff', 4, 120, 0.3, 2);
          if (e.hp <= 0) killEnemy(e, j);
          break;
        }
      }
    } else if (p.alive) {
      const rr = p.r + b.r;
      if (dist2(b.x, b.y, p.x, p.y) < rr * rr) {
        g.bullets.splice(i, 1);
        hurtPlayer();
      }
    }
  }

  // Enemies touching the player.
  if (p.alive) {
    for (let j = g.enemies.length - 1; j >= 0; j--) {
      const e = g.enemies[j];
      const rr = e.r + p.r - 2;
      if (dist2(e.x, e.y, p.x, p.y) < rr * rr) {
        if (p.shield > 0 || p.invuln > 0) {
          if (p.invuln <= 0) {
            // Shield eats the creature.
            killEnemy(e, j);
            p.shield = 0;
            p.invuln = 1.2;
          }
        } else {
          killEnemy(e, j);
          hurtPlayer();
        }
      }
    }
  }

  // Shards.
  for (let i = g.shards.length - 1; i >= 0; i--) {
    const s = g.shards[i];
    updateShard(s, dt, p);
    if (s.life <= 0) { g.shards.splice(i, 1); continue; }
    if (p.alive && dist2(s.x, s.y, p.x, p.y) < 26 * 26) {
      g.shards.splice(i, 1);
      g.score += 10 * Math.max(1, Math.floor(g.combo / 2));
      burst(g.parts, s.x, s.y, '#ffe14d', 3, 90, 0.3, 2);
    }
  }

  // Power-ups.
  for (let i = g.powerups.length - 1; i >= 0; i--) {
    const pu = g.powerups[i];
    updatePowerup(pu, dt);
    if (pu.life <= 0) { g.powerups.splice(i, 1); continue; }
    if (p.alive && dist2(pu.x, pu.y, p.x, p.y) < 34 * 34) {
      g.powerups.splice(i, 1);
      applyPowerup(pu.kind);
      burst(g.parts, pu.x, pu.y, POWERUP_TYPES[pu.kind].color, 14, 200, 0.6, 3);
    }
  }

  // Wave cleared?
  if (g.state === 'playing' && waveCleared(g.waveState, g.enemies)) {
    g.score += 250 * g.wave;
    g.wave += 1;
    g.waveState = makeWaveState(g.wave);
    g.waveState.banner = 2.2;
    sfx.waveClear();
  }
}

function render() {
  if (g.state === 'title') {
    drawTitle(ctx, g, g.time);
  } else if (g.state === 'over') {
    drawGameOver(ctx, g, g.time);
  } else {
    drawWorld(ctx, g, g.time);
    drawHud(ctx, g);
    if (g.waveState.banner > 0) {
      drawWaveBanner(ctx, g.wave, clamp(g.waveState.banner / 2.2, 0, 1));
    }
    if (g.bossWarn > 0) drawBossWarn(ctx, clamp(g.bossWarn / 2.5, 0, 1));
    if (g.state === 'paused') drawPaused(ctx);
  }
}

// --- input actions ---
canvas.addEventListener('mousedown', () => {
  if (shotMode) return;
  ensureAudio();
  if (g.state === 'title') startGame();
  else if (g.state === 'over') startGame();
});
window.addEventListener('keydown', (e) => {
  if (shotMode) return;
  if (e.key === 'Enter') {
    ensureAudio();
    if (g.state === 'title' || g.state === 'over') startGame();
  } else if (e.key === 'p' || e.key === 'P') {
    if (g.state === 'playing') g.state = 'paused';
    else if (g.state === 'paused') g.state = 'playing';
  } else if (e.key === 'm' || e.key === 'M') {
    ensureAudio();
    toggleMute();
  }
});

// --- deterministic screenshot states ---
function buildShotState() {
  if (shotMode === 'start') {
    g.state = 'title';
    // A few creatures drifting behind the title for flavour.
    for (let i = 0; i < 6; i++) {
      g.enemies.push(spawnEnemy(g.rng, ['mote', 'skitter', 'splitter'][i % 3],
        120 + g.rng() * 720, 110 + g.rng() * 420, 1));
    }
    g.time = 3.2;
    return;
  }
  if (shotMode === 'play') {
    g.state = 'playing';
    g.waveState.banner = 0;
    g.wave = 3;
    g.score = 4860;
    g.combo = 6;
    g.comboTimer = 2.5;
    g.lives = 3;
    // Scripted pilot: orbit the centre, always firing at the nearest creature.
    const dt = 1 / 60;
    for (let step = 0; step < 60 * 9; step++) {
      const t = step * dt;
      const p = g.player;
      const cx = WORLD.w / 2 + Math.cos(t * 0.7) * 180;
      const cy = WORLD.h / 2 + Math.sin(t * 0.7) * 130;
      p.x += clamp(cx - p.x, -1, 1) * 300 * dt;
      p.y += clamp(cy - p.y, -1, 1) * 300 * dt;
      p.vx = 0; p.vy = 0;
      let nearest = null;
      let nd = Infinity;
      for (const e of g.enemies) {
        const d = dist2(p.x, p.y, e.x, e.y);
        if (d < nd) { nd = d; nearest = e; }
      }
      if (nearest) p.angle = angleTo(p.x, p.y, nearest.x, nearest.y);
      else p.angle = -Math.PI / 2;
      // Fire every frame of the sim (cooldown is enforced inside).
      p.fireCooldown = Math.max(0, p.fireCooldown - dt);
      const shots = playerFire(p);
      g.bullets.push(...shots);
      updateWave(g.waveState, dt, g.rng, g.enemies, null);
      for (const e of g.enemies) updateEnemy(e, dt, p, g.rng, g.bullets);
      for (let i = g.bullets.length - 1; i >= 0; i--) {
        const b = g.bullets[i];
        updateBullet(b, dt);
        if (bulletOut(b)) { g.bullets.splice(i, 1); continue; }
        if (b.friendly) {
          for (let j = g.enemies.length - 1; j >= 0; j--) {
            const e = g.enemies[j];
            const rr = e.r + b.r;
            if (dist2(b.x, b.y, e.x, e.y) < rr * rr) {
              g.bullets.splice(i, 1);
              e.hp -= b.damage;
              if (e.hp <= 0) {
                g.enemies.splice(j, 1);
                g.kills += 1;
                g.score += e.score * g.combo;
                dropShard(e.x, e.y, 2);
                if (e.kind === 'splitter') {
                  for (const kid of splitEnemy(e, g.rng)) g.enemies.push(kid);
                }
              }
              break;
            }
          }
        }
      }
      for (const s of g.shards) updateShard(s, dt, p);
      updateParticles(g.parts, dt);
      g.time += dt;
    }
    // Top the scene up so the frame reads as mid-action: fresh creatures
    // closing in, shots in flight, shards and a power-up on the field.
    const kinds = ['mote', 'skitter', 'splitter', 'spitter'];
    for (let i = 0; i < 11; i++) {
      const a = g.rng() * Math.PI * 2;
      const d = 140 + g.rng() * 260;
      const x = clamp(g.player.x + Math.cos(a) * d, 40, WORLD.w - 40);
      const y = clamp(g.player.y + Math.sin(a) * d, 80, WORLD.h - 40);
      g.enemies.push(spawnEnemy(g.rng, kinds[i % kinds.length], x, y, 3));
    }
    for (let i = 0; i < 6; i++) {
      const e = g.enemies[Math.floor(g.rng() * g.enemies.length)];
      if (!e) break;
      const a = angleTo(g.player.x, g.player.y, e.x, e.y) + (g.rng() - 0.5) * 0.3;
      g.bullets.push({
        x: g.player.x + Math.cos(a) * (60 + i * 34),
        y: g.player.y + Math.sin(a) * (60 + i * 34),
        vx: Math.cos(a) * 620, vy: Math.sin(a) * 620,
        r: 4, friendly: true, life: 0.9, damage: 1,
      });
    }
    dropShard(g.player.x - 120, g.player.y + 60, 4);
    dropShard(g.player.x + 150, g.player.y - 40, 3);
    g.powerups.push({ kind: 'shield', x: g.player.x + 180, y: g.player.y + 110, t: 0, life: 10 });
    burst(g.parts, g.player.x + 60, g.player.y - 50, '#ff5d73', 10, 240, 0.7, 3);
    g.waveState.banner = 0;
    return;
  }
  if (shotMode === 'end') {
    g.state = 'over';
    g.score = 12450;
    g.best = 12450;
    g.wave = 6;
    g.kills = 87;
    g.lives = 0;
    g.player.alive = false;
    for (let i = 0; i < 5; i++) {
      g.enemies.push(spawnEnemy(g.rng, ['mote', 'skitter', 'spitter'][i % 3],
        150 + g.rng() * 660, 120 + g.rng() * 380, 3));
    }
    burst(g.parts, WORLD.w / 2, WORLD.h / 2 + 120, '#ff5d73', 24, 300, 1.0, 4);
    g.time = 2.0;
  }
}

// --- main loop ---
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
  last = now;
  if (!shotMode) {
    update(dt);
    render();
    window.__voidHarvest = {
      shot: null, state: g.state, score: g.score, wave: g.wave,
      lives: g.lives, enemies: g.enemies.length, kills: g.kills,
    };
  }
  requestAnimationFrame(frame);
}

if (shotMode) {
  buildShotState();
  render();
  window.__voidHarvest = { shot: shotMode, score: g.score, wave: g.wave, state: g.state };
} else {
  requestAnimationFrame(frame);
}

window.__voidHarvest = window.__voidHarvest || { shot: null, state: g.state };
