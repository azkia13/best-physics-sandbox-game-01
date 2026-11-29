// TUMBLEWORKS audio: every sound is synthesised with WebAudio — no audio
// files, no network. The context starts on the first user gesture; in shot
// mode nothing is ever created.

export function createAudio() {
  return { ctx: null, muted: false, lastThud: 0 };
}

function ensure(a) {
  if (a.muted) return null;
  try {
    if (!a.ctx) a.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (a.ctx.state === 'suspended') void a.ctx.resume();
    return a.ctx;
  } catch {
    return null;
  }
}

function tone(a, freq, dur, type, vol, slideTo = null, delay = 0) {
  const ctx = ensure(a);
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(a, dur, vol, freq, delay = 0) {
  const ctx = ensure(a);
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  click(a) { tone(a, 720, 0.06, 'square', 0.08, 540); },
  spawn(a) { tone(a, 320, 0.12, 'sine', 0.16, 640); },
  spring(a) { tone(a, 180, 0.16, 'triangle', 0.14, 520); },
  erase(a) { tone(a, 420, 0.1, 'sawtooth', 0.07, 160); },
  flip(a) { tone(a, 240, 0.3, 'sine', 0.14, 720); tone(a, 480, 0.3, 'sine', 0.08, 1440, 0.08); },
  wind(a) { noise(a, 0.5, 0.1, 900); },
  thud(a, speed) {
    const now = performance.now();
    if (now - a.lastThud < 70) return;
    a.lastThud = now;
    const v = Math.min(0.3, speed / 2400);
    tone(a, 90 + Math.min(60, speed / 20), 0.12, 'sine', v, 55);
    noise(a, 0.08, v * 0.5, 500);
  },
  explode(a) {
    noise(a, 0.7, 0.5, 420);
    tone(a, 120, 0.5, 'sine', 0.35, 32);
  },
  win(a) {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => tone(a, n, 0.28, 'triangle', 0.16, null, i * 0.11));
    tone(a, 1319, 0.5, 'triangle', 0.12, null, 0.48);
  },
  deny(a) { tone(a, 200, 0.12, 'square', 0.08, 140); },
};
