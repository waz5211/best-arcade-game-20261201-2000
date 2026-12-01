// Entities: the player skiff, void creatures, bullets, shards, power-ups and
// particles. All behaviour lives here; rendering lives in render.js.
import { clamp, dist2, angleTo, range, pick } from './rng.js';

export const WORLD = { w: 960, h: 640 };

export const ENEMY_TYPES = {
  mote:    { r: 16, hp: 1, speed: 52, score: 50,  color: '#ff5d73', kind: 'mote' },
  skitter: { r: 12, hp: 1, speed: 150, score: 100, color: '#ffb02e', kind: 'skitter' },
  splitter:{ r: 24, hp: 3, speed: 38, score: 150, color: '#b06bff', kind: 'splitter' },
  spitter: { r: 18, hp: 2, speed: 44, score: 200, color: '#3ee6a8', kind: 'spitter' },
  warden:  { r: 52, hp: 60, speed: 26, score: 2000, color: '#ff2e88', kind: 'warden' },
};

export const POWERUP_TYPES = {
  shield: { color: '#4dc3ff', label: 'SHIELD' },
  rapid:  { color: '#ffe14d', label: 'RAPID FIRE' },
  spread: { color: '#ff7ad9', label: 'SPREAD SHOT' },
  magnet: { color: '#7dff6a', label: 'MAGNET' },
  life:   { color: '#ff4d4d', label: 'EXTRA LIFE' },
};

export function makePlayer() {
  return {
    x: WORLD.w / 2, y: WORLD.h / 2 + 120,
    vx: 0, vy: 0, r: 14,
    angle: -Math.PI / 2,
    fireCooldown: 0,
    dashCooldown: 0, dashTime: 0, dashDirX: 0, dashDirY: 0,
    invuln: 0, shield: 0,
    rapid: 0, spread: 0, magnet: 0,
    alive: true, thrust: 0,
  };
}

export function spawnEnemy(rng, kind, x, y, wave) {
  const base = ENEMY_TYPES[kind];
  const hpBonus = kind === 'warden' ? Math.floor(wave / 5) * 10 : Math.floor(wave / 4);
  return {
    kind, x, y, r: base.r,
    hp: base.hp + hpBonus, maxHp: base.hp + hpBonus,
    speed: base.speed * (1 + Math.min(0.6, wave * 0.03)) * range(rng, 0.9, 1.1),
    angle: rng() * Math.PI * 2,
    t: range(rng, 0, Math.PI * 2),
    fireCooldown: range(rng, 1.2, 2.4),
    wobble: range(rng, 0.6, 1.4),
    score: base.score,
    flash: 0,
  };
}

export function spawnEdgeEnemy(rng, wave, kinds) {
  const side = Math.floor(rng() * 4);
  const m = 30;
  let x;
  let y;
  if (side === 0) { x = range(rng, m, WORLD.w - m); y = -m; }
  else if (side === 1) { x = WORLD.w + m; y = range(rng, m, WORLD.h - m); }
  else if (side === 2) { x = range(rng, m, WORLD.w - m); y = WORLD.h + m; }
  else { x = -m; y = range(rng, m, WORLD.h - m); }
  return spawnEnemy(rng, pick(rng, kinds), x, y, wave);
}

export function updatePlayer(p, dt, mv, aimAngle, firing, dashing) {
  const ACCEL = 1500;
  const MAXV = 320;
  if (p.dashTime > 0) {
    p.dashTime -= dt;
    p.vx = p.dashDirX * 900;
    p.vy = p.dashDirY * 900;
  } else {
    p.vx += mv.x * ACCEL * dt;
    p.vy += mv.y * ACCEL * dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > MAXV) {
      p.vx = (p.vx / sp) * MAXV;
      p.vy = (p.vy / sp) * MAXV;
    }
    if (mv.x === 0 && mv.y === 0) {
      p.vx *= Math.pow(0.0015, dt);
      p.vy *= Math.pow(0.0015, dt);
    }
  }
  p.x = clamp(p.x + p.vx * dt, p.r, WORLD.w - p.r);
  p.y = clamp(p.y + p.vy * dt, p.r, WORLD.h - p.r);
  p.angle = aimAngle;
  p.thrust = Math.hypot(mv.x, mv.y) > 0 ? 1 : 0;
  if (dashing && p.dashCooldown <= 0 && p.dashTime <= 0) {
    const dx = mv.x !== 0 || mv.y !== 0 ? mv.x : Math.cos(p.angle);
    const dy = mv.x !== 0 || mv.y !== 0 ? mv.y : Math.sin(p.angle);
    const len = Math.hypot(dx, dy) || 1;
    p.dashDirX = dx / len;
    p.dashDirY = dy / len;
    p.dashTime = 0.16;
    p.dashCooldown = 1.1;
    p.invuln = Math.max(p.invuln, 0.22);
    return true;
  }
  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.shield = Math.max(0, p.shield - dt);
  p.rapid = Math.max(0, p.rapid - dt);
  p.spread = Math.max(0, p.spread - dt);
  p.magnet = Math.max(0, p.magnet - dt);
  p.fireCooldown = Math.max(0, p.fireCooldown - dt);
  return false;
}

export function playerFire(p) {
  if (p.fireCooldown > 0) return [];
  p.fireCooldown = p.rapid > 0 ? 0.11 : 0.19;
  const shots = [];
  const speed = 620;
  const spreadAngles = p.spread > 0 ? [-0.22, 0, 0.22] : [0];
  for (const off of spreadAngles) {
    const a = p.angle + off;
    shots.push({
      x: p.x + Math.cos(a) * 20,
      y: p.y + Math.sin(a) * 20,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      r: 4, friendly: true, life: 0.9, damage: 1,
    });
  }
  return shots;
}

export function updateEnemy(e, dt, player, rng, enemyBullets) {
  e.t += dt;
  e.flash = Math.max(0, e.flash - dt);
  const d = Math.hypot(player.x - e.x, player.y - e.y) || 1;
  const nx = (player.x - e.x) / d;
  const ny = (player.y - e.y) / d;
  if (e.kind === 'mote') {
    e.x += nx * e.speed * dt;
    e.y += ny * e.speed * dt;
  } else if (e.kind === 'skitter') {
    // Zig-zag chase: perpendicular sine wobble on top of the chase.
    const px = -ny * Math.sin(e.t * 5) * e.wobble;
    const py = nx * Math.sin(e.t * 5) * e.wobble;
    e.x += (nx + px) * e.speed * dt;
    e.y += (ny + py) * e.speed * dt;
  } else if (e.kind === 'splitter') {
    e.x += nx * e.speed * dt;
    e.y += ny * e.speed * dt;
    e.angle += dt * 1.5;
  } else if (e.kind === 'spitter') {
    // Keep a ring distance, strafe, and spit aimed shots.
    const want = 240;
    const radial = d > want + 30 ? 1 : d < want - 30 ? -1 : 0;
    const strafe = Math.sin(e.t * 1.7) * 0.8;
    e.x += (nx * radial - ny * strafe) * e.speed * dt;
    e.y += (ny * radial + nx * strafe) * e.speed * dt;
    e.fireCooldown -= dt;
    if (e.fireCooldown <= 0 && d < 560) {
      e.fireCooldown = range(rng, 1.6, 2.4);
      const a = angleTo(e.x, e.y, player.x, player.y);
      enemyBullets.push({
        x: e.x, y: e.y,
        vx: Math.cos(a) * 230, vy: Math.sin(a) * 230,
        r: 6, friendly: false, life: 4, damage: 1,
      });
    }
  } else if (e.kind === 'warden') {
    e.x += nx * e.speed * dt;
    e.y += ny * e.speed * dt;
    e.angle += dt * 0.8;
    e.fireCooldown -= dt;
    if (e.fireCooldown <= 0 && d < 640) {
      e.fireCooldown = 1.1;
      // Ring burst of 8 shots.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + e.t;
        enemyBullets.push({
          x: e.x, y: e.y,
          vx: Math.cos(a) * 170, vy: Math.sin(a) * 170,
          r: 6, friendly: false, life: 5, damage: 1,
        });
      }
    }
  }
  e.x = clamp(e.x, -60, WORLD.w + 60);
  e.y = clamp(e.y, -60, WORLD.h + 60);
}

export function splitEnemy(e, rng) {
  // A splitter bursts into three fast motes.
  const kids = [];
  for (let i = 0; i < 3; i++) {
    const k = spawnEnemy(rng, 'mote', e.x + range(rng, -8, 8), e.y + range(rng, -8, 8), 1);
    k.speed = 130;
    kids.push(k);
  }
  return kids;
}

export function updateBullet(b, dt) {
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.life -= dt;
}

export function bulletOut(b) {
  return b.life <= 0 || b.x < -20 || b.x > WORLD.w + 20 || b.y < -20 || b.y > WORLD.h + 20;
}

export function updateShard(s, dt, player) {
  // Ember shards drift, then home to the player (stronger with the magnet).
  const d2 = dist2(s.x, s.y, player.x, player.y);
  const pull = player.magnet > 0 ? 520 : 260;
  const range2 = player.magnet > 0 ? 320 * 320 : 130 * 130;
  if (d2 < range2) {
    const d = Math.sqrt(d2) || 1;
    s.vx += ((player.x - s.x) / d) * pull * dt;
    s.vy += ((player.y - s.y) / d) * pull * dt;
  }
  s.vx *= Math.pow(0.2, dt);
  s.vy *= Math.pow(0.2, dt);
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.t += dt;
  s.life -= dt;
}

export function updatePowerup(p, dt) {
  p.t += dt;
  p.life -= dt;
  p.y += Math.sin(p.t * 2) * 12 * dt;
}

export function burst(parts, x, y, color, n, speed, life = 0.6, size = 3) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    parts.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.5 + Math.random() * 0.5), maxLife: life,
      size: size * (0.6 + Math.random() * 0.8), color,
    });
  }
}

export function updateParticles(parts, dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.05, dt);
    p.vy *= Math.pow(0.05, dt);
    p.life -= dt;
    if (p.life <= 0) parts.splice(i, 1);
  }
}
