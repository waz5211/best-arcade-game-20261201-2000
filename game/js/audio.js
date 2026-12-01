// All sound is synthesised with WebAudio — no audio files, no network.
// SFX are short oscillator/noise bursts; music is a tiny step sequencer.
let ctx = null;
let master = null;
let musicGain = null;
let muted = false;
let musicTimer = null;
let step = 0;

export function isMuted() {
  return muted;
}

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.16;
    musicGain.connect(master);
    startMusic();
    return true;
  } catch {
    return false;
  }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone(freq, dur, type, vol, slideTo, when = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filt = ctx.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filt);
  filt.connect(g);
  g.connect(master);
  src.start(t0);
}

export const sfx = {
  shoot() { tone(880, 0.07, 'square', 0.08, 320); },
  enemyDie() { noiseBurst(0.16, 0.22, 2400); tone(220, 0.14, 'sawtooth', 0.1, 60); },
  playerHit() { noiseBurst(0.3, 0.35, 900); tone(160, 0.35, 'sawtooth', 0.22, 40); },
  powerup() { tone(523, 0.09, 'sine', 0.16); tone(784, 0.12, 'sine', 0.16, null, 0.08); tone(1047, 0.16, 'sine', 0.14, null, 0.16); },
  waveClear() { tone(392, 0.1, 'triangle', 0.18); tone(523, 0.1, 'triangle', 0.18, null, 0.09); tone(659, 0.18, 'triangle', 0.18, null, 0.18); },
  dash() { noiseBurst(0.12, 0.14, 3600); },
  gameOver() {
    tone(330, 0.25, 'triangle', 0.2, 220);
    tone(262, 0.25, 'triangle', 0.2, 196, 0.22);
    tone(196, 0.5, 'triangle', 0.2, 98, 0.44);
  },
  bossWarn() { tone(110, 0.4, 'sawtooth', 0.2, 55); tone(110, 0.4, 'sawtooth', 0.2, 55, 0.45); },
};

// --- music: 16-step loop, A-minor-ish bass + sparkle arpeggio, ~132 BPM ---
const BPM = 132;
const STEP_S = 60 / BPM / 4;
const BASS = [55, 0, 55, 0, 65.41, 0, 55, 0, 49, 0, 49, 0, 58.27, 0, 73.42, 0];
const ARP = [440, 523.25, 659.25, 880, 659.25, 523.25, 440, 329.63, 440, 523.25, 659.25, 880, 1046.5, 880, 659.25, 523.25];

function startMusic() {
  if (musicTimer) return;
  musicTimer = setInterval(() => {
    if (!ctx || muted || ctx.state !== 'running') return;
    const i = step % 16;
    const bass = BASS[i];
    if (bass) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = bass;
      g.gain.setValueAtTime(0.5, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + STEP_S * 1.8);
      osc.connect(g);
      g.connect(musicGain);
      osc.start();
      osc.stop(ctx.currentTime + STEP_S * 2);
    }
    if (i % 2 === 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = ARP[i];
      g.gain.setValueAtTime(0.22, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + STEP_S * 1.4);
      osc.connect(g);
      g.connect(musicGain);
      osc.start();
      osc.stop(ctx.currentTime + STEP_S * 1.5);
    }
    step++;
  }, STEP_S * 1000);
}
