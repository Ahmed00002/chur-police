// Small effects are synthesised; the comedy clips are mp3 files in public/sounds.
let ctx = null;
let muted = false;
let crickets = null;
let master = null;

const CLIPS = ['abe-sale', 'alag-level', 'are-baap-re', 'chalo', 'escape', 'laugh', 'maaf', 'punch-heavy', 'punch', 'scream', 'shocked', 'slap', 'stand-up', 'suspense', 'wrong', 'yay'];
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

export function stopClips() {
  generation++;
  for (const src of playing) src.stop();
  playing.clear();
}

export function unlockAudio() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  crickets ??= setInterval(chirp, 2600);
  if (!master) {
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
    for (const name of CLIPS) load(name);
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

function noise(at, dur, vol) {
  if (!ctx || muted) return;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  filter.type = 'highpass';
  filter.frequency.value = 2500;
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
};
