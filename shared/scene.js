// When things happen in the comedy scene after the police guess, in seconds from the result.
// Shared so the server can wait for the whole scene before a public match moves on.
// Montu Bhai always finishes a line before the next thing happens.
import { voiceWait } from './voices.js';

const s = (key) => voiceWait(key) / 1000;

export const CUFF_AFTER = 1.7; // the police reach the suspect and put the cuffs on
export const ARREST_AFTER = 3.9; // "tuii chor!", "ami na sir!" and the verdict

export function sceneMarks({ correct, timedOut }) {
  // the police wait for "police shahab daur dise!" and only then run
  const lead = s(timedOut ? 'noTime' : 'run');
  const cuff = lead + CUFF_AFTER;
  const arrest = lead + ARREST_AFTER;
  if (correct) {
    // "dhora khaise!" first, then everyone cheers
    const cheer = arrest + s('caught');
    const m = { cheer, scared: cheer + 2.0, rush: cheer + 3.9, beat: cheer + 5.3, launch: cheer + 10.9 };
    m.down = m.launch + 2.0;
    m.sorry = m.down; // "maaf kore den", 3 s
    m.last = m.down + 3.2; // Montu Bhai's closing line
    m.end = m.last + s('caughtEnd');
    return { lead, cuff, arrest, ...m };
  }
  const m = { reveal: arrest + 2.0, brag: arrest + 3.3, run: arrest + 5.4, oh: arrest + 7.7, rush: arrest + 9.6, beat: arrest + 11.0, launch: arrest + 15.6 };
  m.down = m.launch + 2.0;
  m.sorry = m.down;
  m.fahhh = m.down + 3.0; // 1.4 s
  m.last = m.down + 4.5;
  m.end = m.last + s('wrongEnd');
  return { lead, cuff, arrest, ...m };
}

// How long a public match stays on the result: the scene, the score line, the last one's
// "porer bar dekhe nebo", and a short countdown.
export const resultMs = (result) => Math.round(sceneMarks(result).end * 1000 + 600 + voiceWait('score') + 4500);
