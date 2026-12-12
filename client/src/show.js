// The comedy scene after the police guess. Everything here is a pure function of the
// time since the result arrived, so animation, camera, bubbles and sound stay together.
import { escapePath, polar } from './scene/layout.js';
import { SAY } from './text.js';
import { sceneMarks, CUFF_AFTER, BICHAR_S, MAAF_S } from '../../shared/scene.js';
import { voiceWait } from '../../shared/voices.js';

export const RUN_SPEED = 3.8;
const HIT_GAP = 0.55;

// `from` skips the silence at the start of a clip, `len` cuts it off.
const HIT_SOUNDS = [
  { clip: 'punch', len: 0.45 },
  { clip: 'punch-heavy', from: 0.36, len: 0.55 },
  { clip: 'slap', from: 0.17, len: 0.55 },
];
const WORDS = ['ঢিশুম!', 'ঠাস!', 'চটাস!', 'ধুপ!', 'ধামা!', 'পটাশ!', 'ঘুষি!', 'লাত্থি!'];

// The timeline comes from shared/scene.js (the server waits for it too). It follows the
// recorded lines: the police only run after "police daur dise", the cheering starts after
// "dhora khaise", and nothing is said over anything else.
export function buildShow({ correct, timedOut }) {
  const m = sceneMarks({ correct, timedOut });
  const hits = [];
  for (let t = m.beat + 0.7; t < m.launch - 0.2; t += HIT_GAP) {
    const i = hits.length;
    hits.push({ t, word: WORDS[i % WORDS.length], sound: HIT_SOUNDS[i % HIT_SOUNDS.length] });
  }
  hits.push({ t: m.launch, word: 'ধড়াম!', sound: HIT_SOUNDS[1], big: true });

  const sounds = correct
    ? [
      { t: m.cheer, clip: 'yay', from: 0.1, len: 2.6, gain: 0.85 },
      { t: m.scared, clip: 'are-baap-re' },
    ]
    : [
      { t: m.arrest, clip: 'wrong' },
      { t: m.arrest + 1.0, clip: 'huh', gain: 0.9 },
      { t: m.reveal, clip: 'suspense', from: 0.22 },
      { t: m.brag, clip: 'alag-level' },
      { t: m.run, clip: 'escape', from: 0.36, len: 1.8 },
      { t: m.oh, clip: 'are-baap-re' },
      // fahhh is a quiet recording, so it is turned up
      { t: m.fahhh, clip: 'fahhh', from: 0.15, len: 1.4, gain: 2.5 },
    ];
  sounds.push(
    { t: m.rush, clip: 'chalo', from: 0.18 },
    { t: m.beat, clip: 'abe-sale', gain: 1.2 },
    ...hits.map((h) => ({ t: h.t, ...h.sound })),
    { t: m.launch + 0.15, clip: 'scream', from: 0.75, len: 2.0, gain: 0.8 },
    { t: m.beat + 2.4, clip: 'rag-korla', from: 0.12, gain: 1.1 },
    // from the ground: the thief leaves it to Allah, the police beg pardon
    correct
      ? { t: m.sorry, clip: 'bicharDilam', len: BICHAR_S, gain: 0.9 }
      : { t: m.sorry, clip: 'maaf', from: 0.18, len: MAAF_S },
    // "tuii chor!" and "ami na sir!"
    { t: m.cuff, clip: 'vine-boom', gain: 0.75 },
    { t: m.lead + 2.95, clip: 'bolen-ki', gain: 0.9 },
  );

  const arrest = [
    { from: m.cuff, to: m.lead + 2.9, who: 'police', text: 'তুইই চোর! 👮' },
    { from: m.lead + 2.9, to: m.arrest, who: 'target', text: 'আমি না স্যার! 😭' },
  ];
  const speech = arrest.concat(correct
    ? [
      { from: m.scared, to: m.rush, who: 'victim', text: 'আরে বাপরে! 😱' },
      { from: m.rush, to: m.beat + 0.7, who: 'mob', text: 'ধর ব্যাটাকে! 😡' },
      { from: m.sorry + 0.2, to: m.sorry + BICHAR_S, who: 'victim', text: 'আল্লাহ, তোমার কাছে বিচার দিলাম! 😭' },
    ]
    : [
      { from: m.arrest + 0.15, to: m.reveal, who: 'target', text: 'আমি তো বলেই ছিলাম! 😤' },
      { from: m.brag, to: m.run, who: 'runner', text: 'আমি অন্য লেভেলের চোর! 😎' },
      { from: m.run, to: m.oh, who: 'runner', text: 'টা টা! 👋' },
      { from: m.oh, to: m.rush, who: 'victim', text: 'আরে বাপরে! 😰' },
      { from: m.rush, to: m.beat + 0.7, who: 'mob', text: 'তুই কেন ধরলি না? 😡' },
      { from: m.sorry + 0.2, to: m.sorry + MAAF_S, who: 'victim', text: 'ভুল হইছে, মাফ কইরা দেন! 🙏' },
    ]);

  // Montu Bhai's subtitle lines, each with its recording
  const line = (from, key, text) => ({ from, to: from + voiceWait(key) / 1000, text, voice: key });
  const narration = [
    line(0, timedOut ? 'noTime' : 'run', timedOut ? SAY.noTime : SAY.run),
    correct ? line(m.arrest, 'caught', SAY.caught) : null,
    line(m.last, correct ? 'caughtEnd' : 'wrongEnd', correct ? SAY.caughtEnd : SAY.wrongEnd),
  ].filter(Boolean);
  for (const n of narration) sounds.push({ t: n.from, clip: `n-${n.voice}`, gain: 1.15 });

  return { correct, marks: m, hits, sounds, speech, narration, end: m.end };
}

// Who does what: the one who gets beaten, the one who runs away, and everybody else.
export function castShow(players, result) {
  const chur = players.find((p) => p.role === 'chur');
  const police = players.find((p) => p.role === 'police');
  const victim = result.correct ? chur : police;
  const runner = result.correct ? null : chur;
  const mob = players.filter((p) => p !== victim && p !== runner);
  return { victim: victim?.id, runner: runner?.id, police: police?.id, target: result.targetId, mob: mob.map((p) => p.id) };
}

const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const mix = (a, b, u) => a + (b - a) * u;
const lastHit = (show, t) => {
  let found = null;
  for (const h of show.hits) { if (h.t <= t) found = h; else break; }
  return found;
};

// The point `distance` along the escape path, or null once the thief is out of sight.
export function alongPath(points, distance) {
  for (let i = 1; i < points.length; i++) {
    const [ax, , az] = points[i - 1];
    const [bx, , bz] = points[i];
    const leg = Math.hypot(bx - ax, bz - az);
    if (distance <= leg) {
      const u = leg ? distance / leg : 0;
      return { x: mix(ax, bx, u), z: mix(az, bz, u), face: Math.atan2(bx - ax, bz - az) };
    }
    distance -= leg;
  }
  return null;
}

// Where a character is and what it is doing at time t.
// info: { id, cast, angle, radius, seatOf(id) -> angle }
export function actorAt(show, t, { id, cast, angle, radius, seatOf }) {
  const m = show.marks;
  let [sx, , sz] = polar(angle, radius);
  const seat = [sx, sz];
  // where the police stand beside the suspect; they stay there whatever the verdict
  const [ox, , oz] = cast.target ? polar(seatOf(cast.target), radius) : [0, 0, 0];
  const stand = standBeside(cast, seatOf, radius);
  const police = id === cast.police;
  const cuffed = t >= m.cuff && t < m.arrest;
  if (police) [sx, sz] = stand;
  const base = { x: sx, z: sz, y: 0, face: angle + Math.PI, clip: 'Idle', tilt: 0, spin: 0, arms: null, kick: 0, visible: true };

  if (t < m.arrest) {
    const watch = { ...base, x: seat[0], z: seat[1], face: faceTo(seat[0], seat[1], seatOf(cast.target), radius) };
    if (police) {
      // stand still while Montu Bhai announces the run, then go
      const u = ease((t - m.lead) / CUFF_AFTER);
      return { ...base, x: mix(seat[0], stand[0], u), z: mix(seat[1], stand[1], u), face: Math.atan2(ox - seat[0], oz - seat[1]), clip: u > 0 && u < 1 ? 'Run' : 'Idle', arms: cuffed ? 'point' : null };
    }
    if (id === cast.target) return { ...base, x: seat[0] + (cuffed ? Math.sin(t * 40) * 0.02 : 0), z: seat[1], arms: cuffed ? 'cuffs' : null };
    return watch;
  }

  // wrong one: the police stay put beside him, cuffs off, until the real thief gets up
  if (!show.correct && police && t < m.reveal) return { ...base, face: cast.target ? faceTo(sx, sz, seatOf(cast.target), radius) : base.face };

  if (id === cast.victim) {
    if (show.correct && t >= m.scared && t < m.beat) return { ...base, x: sx + Math.sin(t * 45) * 0.025, arms: 'cover' };
    if (!show.correct && t >= m.reveal && t < m.oh && id === cast.police) return { ...base, arms: t < m.run ? 'point' : null, face: faceTo(sx, sz, seatOf(cast.runner), radius) };
    if (!show.correct && t >= m.oh && t < m.beat) return { ...base, x: sx + Math.sin(t * 45) * 0.025, arms: 'cover' };
    if (t >= m.beat && t < m.launch) {
      const hit = lastHit(show, t);
      const k = hit ? Math.max(0, 1 - (t - hit.t) / 0.3) : 0;
      const side = hit ? (show.hits.indexOf(hit) % 2 ? 1 : -1) : 1;
      return { ...base, arms: 'cover', tilt: side * k * 0.35, y: k * 0.12, x: sx + side * k * 0.06 };
    }
    if (t >= m.launch) {
      const u = Math.min(1, (t - m.launch) / (m.down - m.launch));
      return { ...base, clip: 'Death', y: Math.sin(Math.PI * u) * 1.7, spin: ease(u) * Math.PI * 4, down: u >= 1 };
    }
    return base;
  }

  if (id === cast.runner) {
    if (t < m.run) {
      const gloat = t >= m.brag;
      return { ...base, y: gloat ? Math.abs(Math.sin((t - m.brag) * 9)) * 0.12 : 0, arms: gloat ? 'wave' : null, glasses: t >= m.reveal + 0.6 };
    }
    const spot = alongPath(escapePath(angle, radius), (t - m.run) * RUN_SPEED);
    return spot ? { ...base, ...spot, clip: 'Run', glasses: true } : { ...base, visible: false };
  }

  // the mob
  const i = cast.mob.indexOf(id);
  const n = cast.mob.length;
  const [vx, vz] = cast.victim === cast.police ? standBeside(cast, seatOf, radius) : [polar(seatOf(cast.victim), radius)[0], polar(seatOf(cast.victim), radius)[2]];
  // leave a gap on the side the camera looks from
  const toCenter = Math.atan2(-vx, -vz);
  const slot = toCenter + Math.PI * 0.3 + (Math.PI * 1.4 * i) / Math.max(1, n - 1);
  const ring = 0.6 + Math.max(0, n - 4) * 0.05;
  const tx = vx + Math.sin(slot) * ring;
  const tz = vz + Math.cos(slot) * ring;
  const toVictim = Math.atan2(vx - tx, vz - tz);

  if (t < m.rush) {
    if (show.correct) {
      // they jump for joy once Montu Bhai has said "dhora khaise"
      const joy = t >= m.cheer && t < m.scared;
      return { ...base, clip: joy ? 'Jump' : 'Idle', y: joy ? Math.abs(Math.sin(t * 6.5 + i)) * 0.35 : 0, face: t >= m.scared ? faceTo(sx, sz, seatOf(cast.victim), radius) : base.face };
    }
    if (id === cast.police && t < m.reveal) return { ...base, arms: 'point', face: faceTo(sx, sz, seatOf(cast.runner), radius) };
    return { ...base, face: t >= m.reveal && cast.runner ? faceTo(sx, sz, seatOf(cast.runner), radius) : base.face };
  }
  if (t < m.beat) {
    const u = ease((t - m.rush) / (m.beat - m.rush));
    return { ...base, x: mix(sx, tx, u), z: mix(sz, tz, u), face: Math.atan2(tx - sx, tz - sz), clip: 'Run' };
  }
  const here = { ...base, x: tx, z: tz, face: toVictim };
  if (t < m.launch + 0.3) {
    const kicker = i % 2 === 1;
    const swing = Math.max(0, Math.sin(t * 9 + i * 2.1));
    return kicker ? { ...here, kick: swing } : { ...here, clip: 'Punch', beat: i * 0.23 };
  }
  // step back and laugh
  const u = ease((t - m.launch - 0.3) / 0.8);
  return { ...here, x: tx + Math.sin(slot) * 0.35 * u, z: tz + Math.cos(slot) * 0.35 * u, clip: t < m.down + 0.5 ? 'Idle' : 'Clapping' };
}

// The spot beside the suspect where the police stand after running over.
function standBeside(cast, seatOf, radius) {
  const [px, , pz] = polar(seatOf(cast.police), radius);
  if (!cast.target) return [px, pz];
  const [ox, , oz] = polar(seatOf(cast.target), radius);
  const side = Math.hypot(px - ox, pz - oz) || 1;
  return [ox + ((px - ox) / side) * 0.75, oz + ((pz - oz) / side) * 0.75];
}

function faceTo(x, z, targetAngle, radius) {
  const [tx, , tz] = polar(targetAngle, radius);
  return Math.atan2(tx - x, tz - z);
}

// What the camera looks at.
export function shotAt(show, t, cast) {
  const m = show.marks;
  if (t < m.lead) return { type: 'face', id: cast.police };
  if (t < m.cuff) return { type: 'follow', id: cast.police };
  if (t < m.arrest) return { type: 'face', id: cast.target };
  if (t >= m.end) return { type: 'wide' };
  if (t >= m.rush) return { type: 'brawl', id: cast.victim };
  if (show.correct) return t < m.scared ? { type: 'wide' } : { type: 'face', id: cast.victim };
  if (t < m.reveal) return { type: 'face', id: cast.police };
  if (t < m.run) return { type: 'face', id: cast.runner };
  if (t < m.oh) return { type: 'follow', id: cast.runner };
  return { type: 'face', id: cast.victim };
}
