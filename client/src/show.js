// The comedy scene after the police guess. Everything here is a pure function of the
// time since the result arrived, so animation, camera, bubbles and sound stay together.
import { escapePath, polar } from './scene/layout.js';

export const RUN_SPEED = 3.8;
const HIT_GAP = 0.55;
// First the police run to the one they suspect and put the handcuffs on him.
export const ARREST = 3.9;
const CUFF_AT = 1.7;

const MARKS = {
  caught: { scared: 3.0, rush: 4.9, beat: 6.3, launch: 11.9, down: 13.9, end: 17.5 },
  escaped: { reveal: 1.3, brag: 2.6, run: 4.7, oh: 7.0, rush: 8.9, beat: 10.3, launch: 15.9, down: 17.9, end: 21.0 },
};

// `from` skips the silence at the start of a clip, `len` cuts it off.
const HIT_SOUNDS = [
  { clip: 'punch', len: 0.45 },
  { clip: 'punch-heavy', from: 0.36, len: 0.55 },
  { clip: 'slap', from: 0.17, len: 0.55 },
];
const WORDS = ['ঢিশুম!', 'ঠাস!', 'চটাস!', 'ধুপ!', 'ধামা!', 'পটাশ!', 'ঘুষি!', 'লাত্থি!'];

export function buildShow({ correct }) {
  const m = Object.fromEntries(Object.entries(correct ? MARKS.caught : MARKS.escaped).map(([k, v]) => [k, v + ARREST]));
  const hits = [];
  for (let t = m.beat + 0.7; t < m.launch - 0.2; t += HIT_GAP) {
    const i = hits.length;
    hits.push({ t, word: WORDS[i % WORDS.length], sound: HIT_SOUNDS[i % HIT_SOUNDS.length] });
  }
  hits.push({ t: m.launch, word: 'ধড়াম!', sound: HIT_SOUNDS[1], big: true });

  const sounds = correct
    ? [
      { t: ARREST, clip: 'yay', from: 0.1, len: 3.0 },
      { t: m.scared, clip: 'are-baap-re' },
    ]
    : [
      { t: ARREST, clip: 'wrong' },
      { t: m.reveal, clip: 'suspense', from: 0.22 },
      { t: m.brag, clip: 'alag-level' },
      { t: m.run, clip: 'escape', from: 0.36, len: 1.8 },
      { t: m.oh, clip: 'are-baap-re' },
    ];
  sounds.push(
    { t: m.rush, clip: 'chalo', from: 0.18 },
    { t: m.beat, clip: 'abe-sale', gain: 1.2 },
    ...hits.map((h) => ({ t: h.t, ...h.sound })),
    { t: m.launch + 0.15, clip: 'scream', from: 0.75, len: 2.0, gain: 0.8 },
    { t: m.down, clip: 'maaf', from: 0.18 },
  );

  const arrest = [
    { from: CUFF_AT, to: 2.9, who: 'police', text: 'তুইই চোর! 👮' },
    { from: 2.9, to: ARREST, who: 'target', text: 'আমি না স্যার! 😭' },
  ];
  const speech = arrest.concat(correct
    ? [
      { from: m.scared, to: m.rush, who: 'victim', text: 'আরে বাপরে! 😱' },
      { from: m.rush, to: m.beat + 0.7, who: 'mob', text: 'ধর ব্যাটাকে! 😡' },
      { from: m.down + 0.2, to: m.end + 3, who: 'victim', text: 'ভুল হইছে, মাফ কইরা দেন! 🙏' },
    ]
    : [
      { from: m.brag, to: m.run, who: 'runner', text: 'আমি অন্য লেভেলের চোর! 😎' },
      { from: m.run, to: m.oh, who: 'runner', text: 'টা টা! 👋' },
      { from: m.oh, to: m.rush, who: 'victim', text: 'আরে বাপরে! 😰' },
      { from: m.rush, to: m.beat + 0.7, who: 'mob', text: 'এই পুলিশ, দাঁড়া! 😡' },
      { from: m.down + 0.2, to: m.end + 3, who: 'victim', text: 'ভুল হইছে, মাফ কইরা দেন! 🙏' },
    ]);

  return { correct, marks: m, hits, sounds, speech, end: m.end };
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
  // where the police stand beside the suspect
  const [ox, , oz] = polar(seatOf(cast.target), radius);
  const side = Math.hypot(seat[0] - ox, seat[1] - oz) || 1;
  const stand = [ox + ((seat[0] - ox) / side) * 0.75, oz + ((seat[1] - oz) / side) * 0.75];
  const police = id === cast.police;
  const cuffed = t >= CUFF_AT && t < ARREST;
  if (police && show.correct) [sx, sz] = stand;
  const base = { x: sx, z: sz, y: 0, face: angle + Math.PI, clip: 'Idle', tilt: 0, spin: 0, arms: null, kick: 0, visible: true };

  if (t < ARREST) {
    const watch = { ...base, x: seat[0], z: seat[1], face: faceTo(seat[0], seat[1], seatOf(cast.target), radius) };
    if (police) {
      const u = ease(t / CUFF_AT);
      return { ...base, x: mix(seat[0], stand[0], u), z: mix(seat[1], stand[1], u), face: Math.atan2(ox - seat[0], oz - seat[1]), clip: u < 1 ? 'Run' : 'Idle', arms: cuffed ? 'point' : null };
    }
    if (id === cast.target) return { ...base, x: seat[0] + (cuffed ? Math.sin(t * 40) * 0.02 : 0), z: seat[1], arms: cuffed ? 'cuffs' : null };
    return watch;
  }

  if (!show.correct && police && t < m.reveal) {
    const u = ease((t - ARREST) / 1);
    return { ...base, x: mix(stand[0], seat[0], u), z: mix(stand[1], seat[1], u), clip: u < 1 ? 'Run' : 'Idle', arms: u >= 1 ? 'point' : null, face: u < 1 ? Math.atan2(seat[0] - stand[0], seat[1] - stand[1]) : faceTo(seat[0], seat[1], seatOf(cast.runner), radius) };
  }

  if (id === cast.victim) {
    if (show.correct && t >= m.scared && t < m.beat) return { ...base, x: sx + Math.sin(t * 45) * 0.025, arms: 'cover' };
    if (!show.correct && t < m.reveal && id === cast.police) return { ...base, arms: 'point', face: faceTo(sx, sz, seatOf(cast.runner), radius) };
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
      return { ...base, y: gloat ? Math.abs(Math.sin((t - m.brag) * 9)) * 0.12 : 0, arms: gloat ? 'wave' : null };
    }
    const spot = alongPath(escapePath(angle, radius), (t - m.run) * RUN_SPEED);
    return spot ? { ...base, ...spot, clip: 'Run' } : { ...base, visible: false };
  }

  // the mob
  const i = cast.mob.indexOf(id);
  const n = cast.mob.length;
  const [vx, , vz] = polar(seatOf(cast.victim), radius);
  // leave a gap on the side the camera looks from
  const toCenter = Math.atan2(-vx, -vz);
  const slot = toCenter + Math.PI * 0.3 + (Math.PI * 1.4 * i) / Math.max(1, n - 1);
  const ring = 0.6 + Math.max(0, n - 4) * 0.05;
  const tx = vx + Math.sin(slot) * ring;
  const tz = vz + Math.cos(slot) * ring;
  const toVictim = Math.atan2(vx - tx, vz - tz);

  if (t < m.rush) {
    if (show.correct) return { ...base, clip: t < m.scared ? 'Jump' : 'Idle', y: t < m.scared ? Math.abs(Math.sin(t * 6.5 + i)) * 0.35 : 0, face: t >= m.scared ? faceTo(sx, sz, seatOf(cast.victim), radius) : base.face };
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

function faceTo(x, z, targetAngle, radius) {
  const [tx, , tz] = polar(targetAngle, radius);
  return Math.atan2(tx - x, tz - z);
}

// What the camera looks at.
export function shotAt(show, t, cast) {
  const m = show.marks;
  if (t < CUFF_AT) return { type: 'follow', id: cast.police };
  if (t < ARREST) return { type: 'face', id: cast.target };
  if (t >= m.end) return { type: 'wide' };
  if (t >= m.rush) return { type: 'brawl', id: cast.victim };
  if (show.correct) return t < m.scared ? { type: 'wide' } : { type: 'face', id: cast.victim };
  if (t < m.reveal) return { type: 'face', id: cast.police };
  if (t < m.run) return { type: 'face', id: cast.runner };
  if (t < m.oh) return { type: 'follow', id: cast.runner };
  return { type: 'face', id: cast.victim };
}
