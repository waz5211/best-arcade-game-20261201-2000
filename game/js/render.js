// All canvas drawing: nebula background, ships, creatures, HUD and screens.
// Nothing here changes game state; it only reads it.
import { WORLD, POWERUP_TYPES } from './entities.js';
import { makeRng, range } from './rng.js';

export function makeStars(seed, count) {
  const rng = makeRng(seed);
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rng() * WORLD.w, y: rng() * WORLD.h,
      r: range(rng, 0.6, 2.2), tw: range(rng, 1, 4), ph: range(rng, 0, 6.28),
      c: rng() < 0.7 ? '#cdd8ff' : rng() < 0.5 ? '#ffd9a0' : '#b8a0ff',
    });
  }
  return stars;
}

export function drawBackground(ctx, stars, time, shakeX, shakeY) {
  const g = ctx.createLinearGradient(0, 0, 0, WORLD.h);
  g.addColorStop(0, '#070818');
  g.addColorStop(0.55, '#0a0d2a');
  g.addColorStop(1, '#120a2e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);

  // Nebula blobs, fixed positions, slow breathing.
  const blobs = [
    { x: 180, y: 140, r: 190, c: 'rgba(64, 80, 220, 0.16)' },
    { x: 800, y: 480, r: 220, c: 'rgba(150, 50, 200, 0.13)' },
    { x: 760, y: 110, r: 150, c: 'rgba(40, 180, 160, 0.10)' },
    { x: 120, y: 540, r: 160, c: 'rgba(255, 90, 120, 0.08)' },
  ];
  for (const b of blobs) {
    const rg = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    rg.addColorStop(0, b.c);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
  }

  for (const s of stars) {
    const a = 0.35 + 0.65 * Math.abs(Math.sin(time * s.tw + s.ph));
    ctx.globalAlpha = a;
    ctx.fillStyle = s.c;
    ctx.beginPath();
    ctx.arc(s.x + shakeX * 0.3, s.y + shakeY * 0.3, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawShip(ctx, p, time) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);
  const blink = p.invuln > 0 && Math.floor(time * 18) % 2 === 0;
  ctx.globalAlpha = blink ? 0.35 : 1;
  // Engine flame.
  if (p.thrust > 0 || p.dashTime > 0) {
    const fl = 12 + Math.sin(time * 40) * 4 + (p.dashTime > 0 ? 14 : 0);
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.moveTo(-13, -5);
    ctx.lineTo(-13 - fl, 0);
    ctx.lineTo(-13, 5);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a sleek arrow skiff.
  ctx.fillStyle = '#e8f0ff';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3f8cff';
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(-6, -6);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-6, 6);
  ctx.closePath();
  ctx.fill();
  // Cockpit.
  ctx.fillStyle = '#7dffd4';
  ctx.beginPath();
  ctx.arc(5, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Shield ring.
  if (p.shield > 0) {
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.25 * Math.sin(time * 6);
    ctx.strokeStyle = '#4dc3ff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawMote(ctx, e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.t * 0.7);
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#ff5d73';
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const r = i % 2 === 0 ? e.r : e.r * 0.45;
    ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2a0610';
  ctx.beginPath();
  ctx.arc(0, 0, e.r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSkitter(ctx, e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.angle);
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#ffb02e';
  ctx.beginPath();
  ctx.moveTo(e.r, 0);
  ctx.lineTo(-e.r * 0.8, -e.r * 0.7);
  ctx.lineTo(-e.r * 0.4, 0);
  ctx.lineTo(-e.r * 0.8, e.r * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3a2400';
  ctx.beginPath();
  ctx.arc(e.r * 0.3, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSplitter(ctx, e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.angle);
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#b06bff';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * e.r * 0.45, Math.sin(a) * e.r * 0.45, e.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#1e0830';
  ctx.beginPath();
  ctx.arc(0, 0, e.r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSpitter(ctx, e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.t * 1.2);
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#3ee6a8';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = i % 2 === 0 ? e.r : e.r * 0.55;
    ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#062a1e';
  ctx.beginPath();
  ctx.arc(0, 0, e.r * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d2fff0';
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWarden(ctx, e, time) {
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.rotate(e.angle);
  const pulse = 1 + Math.sin(time * 5) * 0.06;
  ctx.scale(pulse, pulse);
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#ff2e88';
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = i % 2 === 0 ? e.r : e.r * 0.6;
    ctx[i === 0 ? 'moveTo' : 'lineTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, e.r * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#1c0412';
  ctx.beginPath();
  ctx.arc(0, 0, e.r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe14d';
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Boss health bar.
  const w = 110;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(e.x - w / 2, e.y - e.r - 22, w, 9);
  ctx.fillStyle = '#ff2e88';
  ctx.fillRect(e.x - w / 2, e.y - e.r - 22, w * Math.max(0, e.hp / e.maxHp), 9);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1;
  ctx.strokeRect(e.x - w / 2, e.y - e.r - 22, w, 9);
}

export function drawEnemy(ctx, e, time) {
  if (e.kind === 'mote') drawMote(ctx, e);
  else if (e.kind === 'skitter') drawSkitter(ctx, e);
  else if (e.kind === 'splitter') drawSplitter(ctx, e);
  else if (e.kind === 'spitter') drawSpitter(ctx, e);
  else if (e.kind === 'warden') drawWarden(ctx, e, time);
}

export function drawWorld(ctx, g, time) {
  const shakeX = g.shake > 0 ? (Math.random() - 0.5) * g.shake : 0;
  const shakeY = g.shake > 0 ? (Math.random() - 0.5) * g.shake : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawBackground(ctx, g.stars, time, shakeX, shakeY);

  for (const s of g.shards) {
    const pulse = 0.7 + 0.3 * Math.sin(s.t * 6);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffe14d';
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.t * 2);
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  for (const p of g.powerups) {
    const def = POWERUP_TYPES[p.kind];
    const bob = Math.sin(p.t * 3) * 3;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = def.color;
    ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.kind === 'life' ? '+1' : p.kind[0].toUpperCase(), 0, 1);
    ctx.restore();
  }

  for (const b of g.bullets) {
    ctx.fillStyle = b.friendly ? '#9fdcff' : '#ff7ad9';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.friendly ? '#ffffff' : '#ffd6f2';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const e of g.enemies) drawEnemy(ctx, e, time);
  if (g.player.alive) drawShip(ctx, g.player, time);

  for (const p of g.parts) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// --- HUD: score at the top, lives in a corner, wave number shown too. ---
export function drawHud(ctx, g) {
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  // Top bar.
  ctx.fillStyle = 'rgba(4, 6, 20, 0.72)';
  ctx.fillRect(0, 0, WORLD.w, 54);
  ctx.strokeStyle = 'rgba(120, 150, 255, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 54.5);
  ctx.lineTo(WORLD.w, 54.5);
  ctx.stroke();

  // Lives (top-left) as little skiffs.
  ctx.fillStyle = '#8fa3d9';
  ctx.font = 'bold 13px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LIVES', 16, 22);
  for (let i = 0; i < g.lives; i++) {
    const x = 78 + i * 26;
    ctx.fillStyle = '#e8f0ff';
    ctx.beginPath();
    ctx.moveTo(x + 10, 16);
    ctx.lineTo(x - 7, 8);
    ctx.lineTo(x - 3, 16);
    ctx.lineTo(x - 7, 24);
    ctx.closePath();
    ctx.fill();
  }

  // Score (top-centre, biggest).
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px "Segoe UI", Arial, sans-serif';
  ctx.fillText(String(g.score).padStart(6, '0'), WORLD.w / 2, 35);
  ctx.fillStyle = '#8fa3d9';
  ctx.font = 'bold 11px "Segoe UI", Arial, sans-serif';
  ctx.fillText('SCORE', WORLD.w / 2, 50);

  // Wave (top-right) + best score.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffe14d';
  ctx.font = 'bold 20px "Segoe UI", Arial, sans-serif';
  ctx.fillText('WAVE ' + g.wave, WORLD.w - 16, 28);
  ctx.fillStyle = '#8fa3d9';
  ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif';
  ctx.fillText('BEST ' + String(g.best).padStart(6, '0'), WORLD.w - 16, 47);

  // Combo meter under the score.
  if (g.combo > 1) {
    ctx.textAlign = 'center';
    ctx.fillStyle = g.combo >= 8 ? '#ff7ad9' : '#7dffd4';
    ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
    ctx.fillText('COMBO x' + g.combo, WORLD.w / 2, 76);
  }

  // Active power-up timers, bottom-left.
  const act = [];
  if (g.player.shield > 0) act.push(['SHIELD', g.player.shield, '#4dc3ff']);
  if (g.player.rapid > 0) act.push(['RAPID', g.player.rapid, '#ffe14d']);
  if (g.player.spread > 0) act.push(['SPREAD', g.player.spread, '#ff7ad9']);
  if (g.player.magnet > 0) act.push(['MAGNET', g.player.magnet, '#7dff6a']);
  ctx.textAlign = 'left';
  act.forEach(([label, t, color], i) => {
    const y = WORLD.h - 16 - i * 20;
    ctx.fillStyle = color;
    ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif';
    ctx.fillText(label + ' ' + Math.ceil(t) + 's', 16, y);
  });

  // Dash readiness, bottom-right.
  ctx.textAlign = 'right';
  ctx.fillStyle = g.player.dashCooldown <= 0 ? '#7dffd4' : '#5a6a9e';
  ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif';
  ctx.fillText(g.player.dashCooldown <= 0 ? 'DASH READY  [SHIFT]' : 'DASH ' + g.player.dashCooldown.toFixed(1) + 's', WORLD.w - 16, WORLD.h - 16);
  ctx.restore();
}

export function drawCenterText(ctx, lines) {
  // lines: [{text, size, color, y, weight}]
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const ln of lines) {
    ctx.font = (ln.weight || 'bold') + ' ' + ln.size + 'px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = ln.color;
    ctx.fillText(ln.text, WORLD.w / 2, ln.y);
  }
  ctx.restore();
}

export function drawTitle(ctx, g, time) {
  drawWorld(ctx, g, time);
  ctx.fillStyle = 'rgba(4, 6, 20, 0.62)';
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  const bob = Math.sin(time * 1.6) * 6;
  drawCenterText(ctx, [
    { text: 'VOID HARVEST', size: 64, color: '#ffffff', y: 190 + bob },
    { text: 'a salvage-run arcade shooter', size: 20, color: '#7dffd4', y: 240 + bob },
  ]);
  // Mini legend of the creatures.
  const legend = [
    ['#ff5d73', 'MOTE — drifts at you', 300],
    ['#ffb02e', 'SKITTER — fast zig-zag', 330],
    ['#b06bff', 'SPLITTER — bursts into three', 360],
    ['#3ee6a8', 'SPITTER — shoots back', 390],
  ];
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = '15px "Segoe UI", Arial, sans-serif';
  for (const [c, label, y] of legend) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(330, y - 5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cdd8ff';
    ctx.fillText(label, 348, y);
  }
  ctx.restore();
  drawCenterText(ctx, [
    { text: 'Harvest ember shards. Chain kills for combos. Survive the waves.', size: 17, color: '#cdd8ff', y: 440 },
    { text: 'WASD / arrows to fly  ·  mouse to aim  ·  hold click or Space to fire  ·  Shift to dash', size: 15, color: '#8fa3d9', y: 470 },
    { text: 'CLICK OR PRESS ENTER TO LAUNCH', size: 19, color: Math.floor(time * 2) % 2 === 0 ? '#ffe14d' : '#ffffff', y: 530 },
  ]);
}

export function drawGameOver(ctx, g, time) {
  drawWorld(ctx, g, time);
  ctx.fillStyle = 'rgba(10, 4, 14, 0.72)';
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  const isBest = g.score >= g.best && g.score > 0;
  drawCenterText(ctx, [
    { text: 'GAME OVER', size: 58, color: '#ff5d73', y: 210 },
    { text: 'The void takes another harvester.', size: 18, color: '#cdd8ff', y: 258 },
    { text: 'FINAL SCORE', size: 15, color: '#8fa3d9', y: 320 },
    { text: String(g.score).padStart(6, '0'), size: 52, color: '#ffffff', y: 362 },
    { text: isBest ? '★ NEW BEST SCORE ★' : 'BEST  ' + String(g.best).padStart(6, '0'), size: 18, color: '#ffe14d', y: 412 },
    { text: 'WAVE REACHED  ' + g.wave + '    ·    CREATURES DOWN  ' + g.kills, size: 16, color: '#cdd8ff', y: 448 },
    { text: 'PRESS ENTER OR CLICK TO FLY AGAIN', size: 17, color: Math.floor(time * 2) % 2 === 0 ? '#ffe14d' : '#ffffff', y: 512 },
  ]);
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4, 6, 20, 0.6)';
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  drawCenterText(ctx, [
    { text: 'PAUSED', size: 46, color: '#ffffff', y: WORLD.h / 2 - 20 },
    { text: 'Press P to resume', size: 17, color: '#8fa3d9', y: WORLD.h / 2 + 30 },
  ]);
}

export function drawWaveBanner(ctx, wave, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('WAVE ' + wave, WORLD.w / 2, 190);
  ctx.font = 'bold 16px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#7dffd4';
  ctx.fillText(wave % 5 === 0 ? 'THE WARDEN APPROACHES…' : 'HARVEST THEM ALL', WORLD.w / 2, 226);
  ctx.restore();
}

export function drawBossWarn(ctx, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px "Segoe UI", Arial, sans-serif';
  ctx.fillStyle = '#ff2e88';
  ctx.fillText('⚠ THE WARDEN HAS ARRIVED ⚠', WORLD.w / 2, 120);
  ctx.restore();
}
