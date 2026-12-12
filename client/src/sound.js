// Small effects are synthesised; the comedy clips are mp3 files in public/sounds.
let ctx = null;
let muted = false;
let crickets = null;
let master = null;

const CLIPS = [
  'abe-sale', 'alag-level', 'are-baap-re', 'chalo', 'escape', 'laugh', 'maaf', 'punch-heavy', 'punch', 'scream', 'shocked', 'slap', 'stand-up', 'suspense', 'wrong', 'yay',
  // owner's files: griberaa-bhaalo-aacho, eh-eh-ehhhh, fahhh_KcgAXfs, rag-korla_OrOUt0d
  // (raja-gujjar has Hindi swearing and is not used; cringe-sus and hihu are not used either)
  'griberaa', 'eh-eh', 'fahhh', 'rag-korla',
  // from myinstants.com (Bangladesh page)
  'bicharDilam', 'cat-laugh',
  'role-reveal', 'vine-boom', 'alert', 'huh', 'pakhi', 'wow', 'assalamualaikum', 'kemon-aso', 'bolen-ki', 'murgi-scream',
];
// Montu Bhai's recorded lines (free Microsoft Edge neural voice bn-BD-Pradeep; n-ma is bn-BD-Nabanita)
export const VOICES = [
  'open', 'comes', 'allHere', 'allHereHost', 'pick', 'pickHurry', 'revealDaroga', 'darogaUp', 'revealPolice', 'guess', 'guessHurry',
  'run', 'noTime', 'caught', 'caughtEnd', 'wrongEnd', 'score', 'champion', 'oneMore', 'ma', 'dark', 'murgi',
];
const buffers = new Map();
const playing = new Set();
let generation = 0;

function load(name) {
  if (!buffers.has(name)) {
    buffers.set(name, fetch(`/sounds/${name}.mp3`).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).catch(() => {
      buffers.delete(name);
      return null;
    }));
  }
  return buffers.get(name);
}

// Schedule clips `{ t, clip, from, len, gain }`, with t in seconds from now.
export function playClips(list) {
  if (!master) return;
  const start = ctx.currentTime;
  const mine = generation;
  for (const { t = 0, clip, from = 0, len, gain = 1 } of list) {
    load(clip).then((buffer) => {
      if (!buffer || mine !== generation) return;
      const at = start + t;
      const late = Math.max(0, ctx.currentTime - at);
      const length = Math.min(len ?? Infinity, buffer.duration - from);
      if (late >= length) return;
      const src = ctx.createBufferSource();
      const volume = ctx.createGain();
      volume.gain.setValueAtTime(gain, at + late);
      volume.gain.setValueAtTime(gain, Math.max(at + late, at + length - 0.12));
      volume.gain.linearRampToValueAtTime(0.001, at + length);
      src.buffer = buffer;
      src.connect(volume).connect(master);
      src.start(at + late, from + late, length - late);
      playing.add(src);
      src.onended = () => playing.delete(src);
    });
  }
}
export const playClip = (clip, options) => playClips([{ clip, ...options }]);

// Montu Bhai's voice. The story queue makes sure lines never overlap.
// `far` is a call from far away (Ma from the house): quiet, muffled, with a little echo.
let voice = null;
export function playVoice(name, { far = false } = {}) {
  if (!master) return;
  load(`n-${name}`).then((buffer) => {
    if (!buffer) return;
    const src = ctx.createBufferSource();
    const volume = ctx.createGain();
    src.buffer = buffer;
    if (far) {
      volume.gain.value = 0.32;
      const muffle = ctx.createBiquadFilter();
      muffle.type = 'lowpass';
      muffle.frequency.value = 1400;
      const side = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
      if (side.pan) side.pan.value = -0.55;
      const echo = ctx.createDelay(1);
      echo.delayTime.value = 0.21;
      const echoLevel = ctx.createGain();
      echoLevel.gain.value = 0.35;
      src.connect(muffle).connect(volume).connect(side).connect(master);
      volume.connect(echo).connect(echoLevel).connect(side);
    } else {
      volume.gain.value = 1.15;
      src.connect(volume).connect(master);
    }
    src.start();
    voice = src;
  });
}

export function stopVoice() {
  try { voice?.stop(); } catch { /* already over */ }
  voice = null;
}

export function stopClips() {
  generation++;
  for (const src of playing) src.stop();
  playing.clear();
}

export function unlockAudio() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  crickets ??= setInterval(chirp, 2600);
  startLane();
  if (!master) {
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    for (const name of CLIPS) load(name);
    for (const name of VOICES) load(`n-${name}`);
  }
}
export function setMuted(v) {
  muted = v;
  if (master) master.gain.value = v ? 0 : 1;
}
export const isMuted = () => muted;

function tone(freq, at, dur, vol, type = 'sine', endFreq = freq) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur);
}

function noise(at, dur, vol, type = 'highpass', freq = 2500) {
  if (!ctx || muted) return;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  filter.type = type;
  filter.frequency.value = freq;
  gain.gain.value = vol;
  src.buffer = buf;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start(ctx.currentTime + at);
}

function chirp() { for (let i = 0; i < 3; i++) tone(4300, i * 0.07, 0.04, 0.012); }

export const sfx = {
  rustle: () => { for (let i = 0; i < 7; i++) noise(i * 0.11, 0.09, 0.18); },
  dhol: () => { tone(150, 0, 0.3, 0.5, 'sine', 55); tone(150, 0.2, 0.3, 0.35, 'sine', 55); },
  whistle: () => { tone(2300, 0, 0.25, 0.08, 'square', 2500); tone(2400, 0.3, 0.55, 0.08, 'square', 2200); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.25, 0.15, 'triangle')),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.2, 0.35, 0.15, 'triangle')),
  // someone sits down on the pira
  dhup: (at = 0) => { tone(110, at, 0.18, 0.5, 'sine', 40); noise(at, 0.06, 0.12, 'lowpass', 600); },
  // one chit is picked up
  paper: () => { for (let i = 0; i < 3; i++) noise(i * 0.07, 0.06, 0.14); },
  dhum: () => { tone(120, 0, 0.45, 0.6, 'sine', 45); noise(0, 0.05, 0.1, 'lowpass', 400); },
  tick: (fast) => tone(fast ? 2100 : 1700, 0, 0.025, 0.1, 'square'),
  whisper: () => { for (let i = 0; i < 4; i++) noise(i * 0.13, 0.11, 0.05, 'bandpass', 5200); },
  fanfare: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.1, i > 3 ? 0.35 : 0.14, 0.11, 'sawtooth')),
  bell: () => [0, 0.22].forEach((at) => { tone(2350, at, 0.5, 0.05); tone(3120, at, 0.4, 0.03); }),
  cluck: () => [0, 0.12, 0.2, 0.45].forEach((at, i) => tone(i === 3 ? 900 : 620, at, 0.08, 0.08, 'square', i === 3 ? 1300 : 480)),
  boom: (at = 0) => { tone(900, at, 0.5, 0.03, 'sine', 2400); noise(at + 0.5, 0.5, 0.25, 'lowpass', 1400); },
  dark: () => tone(220, 0, 0.35, 0.18, 'sawtooth', 60),
};

// A cycle bell somewhere down the lane, now and then.
let bellTimer = null;
export function startLane() {
  if (bellTimer) return;
  const ring = () => { sfx.bell(); bellTimer = setTimeout(ring, 40000 + Math.random() * 35000); };
  bellTimer = setTimeout(ring, 9000);
}
