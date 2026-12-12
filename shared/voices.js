// Made by `npm run voices` from client/public/sounds/n-*.mp3. Do not edit by hand.
// Length of each of Montu Bhai's recorded lines, in ms.
export const VOICE_MS = {
  allHere: 3474,
  allHereHost: 3239,
  caught: 1489,
  caughtEnd: 2769,
  champion: 4104,
  comes: 2038,
  dark: 1872,
  darogaUp: 2116,
  guess: 8908,
  guessHurry: 2038,
  ma: 2544,
  murgi: 2232,
  noTime: 2194,
  oneMore: 2520,
  open: 3788,
  pick: 3082,
  pickHurry: 2926,
  revealDaroga: 4284,
  revealPolice: 3631,
  run: 4989,
  score: 3553,
  wrongEnd: 4989
};

// A short breath between one line (or a line and what follows it) and the next.
export const VOICE_GAP_MS = 350;

// How long a line keeps everyone waiting: its recording plus the breath.
export const voiceWait = (key) => (VOICE_MS[key] ?? 0) + VOICE_GAP_MS;
