// Sound effects and background music, generated in code with the Web Audio API
// (no sound files, so nothing to download and no licensing questions).
// Browsers only allow audio after the player clicks or taps: call unlock() from a click handler.

const MUTE_KEY = "runner.muted";

let ctx = null;
let master = null;
let musicGain = null;
let sfxGain = null;
let muted = localStorage.getItem(MUTE_KEY) === "1";

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = value;
  localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  if (master) master.gain.setTargetAtTime(value ? 0 : 1, ctx.currentTime, 0.02);
}

export function toggleMuted() {
  setMuted(!muted);
  return muted;
}

/** Create / resume the audio engine. Must run inside a user gesture (click, tap, key). */
export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.16;
    musicGain.connect(master);
    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.5;
    sfxGain.connect(master);
  }
  if (ctx.state === "suspended") ctx.resume();
}

// ---------- building blocks ----------

/** One note with a quick attack and exponential release. */
function tone({ freq, to = null, type = "square", start = 0, dur = 0.12, vol = 0.5, out = sfxGain }) {
  if (!ctx) return;
  const t0 = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(out);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

/** Short burst of noise (for hits). */
function noise({ start = 0, dur = 0.25, vol = 0.5 }) {
  if (!ctx) return;
  const t0 = ctx.currentTime + start;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 1200;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(filter).connect(g).connect(sfxGain);
  src.start(t0);
}

// ---------- sound effects ----------

let lastCoin = 0;

const SFX = {
  jump: () => tone({ freq: 300, to: 620, type: "square", dur: 0.14, vol: 0.25 }),
  doubleJump: () => tone({ freq: 450, to: 950, type: "square", dur: 0.14, vol: 0.25 }),
  slide: () => tone({ freq: 220, to: 110, type: "triangle", dur: 0.15, vol: 0.3 }),
  coin: () => {
    // Many coins can be picked in a row: don't stack dozens of sounds.
    if (ctx.currentTime - lastCoin < 0.045) return;
    lastCoin = ctx.currentTime;
    tone({ freq: 988, type: "square", dur: 0.06, vol: 0.18 });
    tone({ freq: 1319, type: "square", start: 0.05, dur: 0.1, vol: 0.18 });
  },
  power: () => [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, type: "triangle", start: i * 0.06, dur: 0.12, vol: 0.35 })),
  shieldBreak: () => {
    noise({ dur: 0.15, vol: 0.35 });
    tone({ freq: 880, to: 220, type: "sawtooth", dur: 0.25, vol: 0.2 });
  },
  hit: () => {
    noise({ dur: 0.35, vol: 0.6 });
    tone({ freq: 400, to: 60, type: "sawtooth", dur: 0.5, vol: 0.35 });
  },
  zone: () => [392, 523, 659, 784].forEach((f, i) => tone({ freq: f, type: "square", start: i * 0.09, dur: 0.16, vol: 0.22 })),
  buy: () => {
    tone({ freq: 659, type: "triangle", dur: 0.08, vol: 0.35 });
    tone({ freq: 988, type: "triangle", start: 0.08, dur: 0.16, vol: 0.35 });
  },
  click: () => tone({ freq: 660, type: "triangle", dur: 0.05, vol: 0.2 }),
  newBest: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone({ freq: f, type: "square", start: i * 0.08, dur: 0.18, vol: 0.22 })),
};

export function play(name) {
  if (!ctx || muted || ctx.state !== "running") return;
  SFX[name]?.();
}

// ---------- background music ----------
// A short chiptune loop: bass + arpeggio over I–V–vi–IV. Each world plays it in a different key.

const ZONE_KEYS = { forest: 0, desert: 2, ice: 5, city: 7, volcano: -3 };
const CHORDS = [
  [0, 4, 7], // I
  [7, 11, 14], // V
  [9, 12, 16], // vi
  [5, 9, 12], // IV
];
const ARP = [0, 1, 2, 1, 0, 2, 1, 2];
const STEP = 60 / 150 / 2; // eighth notes at 150 BPM

let musicTimer = 0;
let nextNoteTime = 0;
let step = 0;
let transpose = 0;

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

function scheduleMusic() {
  while (nextNoteTime < ctx.currentTime + 0.12) {
    const chord = CHORDS[Math.floor(step / 8) % CHORDS.length];
    const root = 60 + transpose; // middle C + world key
    const start = nextNoteTime - ctx.currentTime;
    // Arpeggio
    tone({ freq: midi(root + 12 + chord[ARP[step % 8]]), type: "square", start, dur: STEP * 0.9, vol: 0.35, out: musicGain });
    // Bass on every other eighth
    if (step % 2 === 0) tone({ freq: midi(root - 12 + chord[0]), type: "triangle", start, dur: STEP * 1.8, vol: 0.7, out: musicGain });
    nextNoteTime += STEP;
    step++;
  }
}

export function startMusic(zoneKey = "forest") {
  if (!ctx) return;
  setMusicZone(zoneKey);
  stopMusic();
  step = 0;
  nextNoteTime = ctx.currentTime + 0.05;
  musicTimer = setInterval(scheduleMusic, 25);
}

export function setMusicZone(zoneKey) {
  transpose = ZONE_KEYS[zoneKey] ?? 0;
}

export function stopMusic() {
  clearInterval(musicTimer);
  musicTimer = 0;
}
