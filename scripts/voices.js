// Measures Montu Bhai's recorded lines (client/public/sounds/n-*.mp3) and writes their lengths
// to shared/voices.js, which the server (who may act when) and the client (what comes next) use.
// Run after adding or replacing a voice file:  npm run voices
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR = fileURLToPath(new URL('../client/public/sounds/', import.meta.url));
const OUT = fileURLToPath(new URL('../shared/voices.js', import.meta.url));

const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
const KBPS = {
  v1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  v2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};

// Length in ms of an MP3 (layer III), by walking its frame headers.
export function mp3Ms(buf) {
  let i = 0;
  if (buf.toString('latin1', 0, 3) === 'ID3') {
    i = 10 + ((buf[6] << 21) | (buf[7] << 14) | (buf[8] << 7) | buf[9]);
  }
  let seconds = 0;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) { i++; continue; }
    const version = (buf[i + 1] >> 3) & 3; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
    const layer = (buf[i + 1] >> 1) & 3; // 1 = layer III
    const kbps = (version === 3 ? KBPS.v1 : KBPS.v2)[buf[i + 2] >> 4];
    const rate = RATES[version]?.[(buf[i + 2] >> 2) & 3];
    if (layer !== 1 || !kbps || !rate) { i++; continue; }
    const pad = (buf[i + 2] >> 1) & 1;
    const samples = version === 3 ? 1152 : 576;
    seconds += samples / rate;
    i += Math.floor(((samples / 8) * kbps * 1000) / rate) + pad;
  }
  return Math.round(seconds * 1000);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = readdirSync(DIR).filter((f) => /^n-.+\.mp3$/.test(f)).sort();
  const twice = readdirSync(DIR).filter((f) => f.endsWith('.mp3.mp3'));
  if (twice.length) console.warn('These files end in .mp3.mp3 and will not be found by the game:', twice.join(', '));
  const lengths = Object.fromEntries(files.map((f) => [f.slice(2, -4), mp3Ms(readFileSync(DIR + f))]));
  writeFileSync(OUT, `// Made by \`npm run voices\` from client/public/sounds/n-*.mp3. Do not edit by hand.
// Length of each of Montu Bhai's recorded lines, in ms.
export const VOICE_MS = ${JSON.stringify(lengths, null, 2).replace(/"([^"]+)":/g, '$1:')};

// A short breath between one line (or a line and what follows it) and the next.
export const VOICE_GAP_MS = 350;

// How long a line keeps everyone waiting: its recording plus the breath.
export const voiceWait = (key) => (VOICE_MS[key] ?? 0) + VOICE_GAP_MS;
`);
  for (const [k, v] of Object.entries(lengths)) console.log(k.padEnd(14), `${(v / 1000).toFixed(2)} s`);
}
