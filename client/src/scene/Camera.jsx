// The camera operator. Each moment asks for a shot (where to stand, what to look at); the
// camera never jumps there. It moves on a critically damped spring, so every move eases in
// and out. It travels round the yard (an orbit), never across it or over the top, rising a
// little on long moves, and breathes a little when it stands still. There are no cuts.
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { showTime } from '../store.js';
import { shotAt } from '../show.js';
import { shotNow } from '../story.js';
import { spots } from './Character.jsx';
import { HERO_Z } from './LobbyStage.jsx';

const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

// Seconds a move roughly takes, per shot. Bigger is calmer.
const MAX_SPEED = 4;
const MAX_PITCH = (55 * Math.PI) / 180;
const SMOOTH = { menu: 1.4, wide: 1.6, intro: 1.15, suspects: 1.4, lineup: 1.8, face: 0.95, follow: 0.6, brawl: 1.0 };

// Critically damped spring (like Unity's SmoothDamp): no overshoot, no sudden speed change.
function damp1(cur, goal, vel, time, dt) {
  const omega = 2 / time;
  const x = omega * dt;
  const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - goal;
  const temp = (vel.v + omega * change) * dt;
  vel.v = (vel.v - omega * temp) * e;
  return goal + (change + temp) * e;
}

function damp(cur, goal, vel, time, dt) {
  const omega = 2 / time;
  const x = omega * dt;
  const e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  for (const k of ['x', 'y', 'z']) {
    const change = cur[k] - goal[k];
    const temp = (vel[k] + omega * change) * dt;
    vel[k] = (vel[k] - omega * temp) * e;
    cur[k] = goal[k] + (change + temp) * e;
  }
}

const side = (id) => (String(id).charCodeAt(0) % 2 ? 1 : -1);

// `insets` is the part of the screen covered by HUD panels, so the circle is framed in what is left.
export default function CameraRig({ radius, focus, menu, insets, scene, guess, finalSince }) {
  const pos = useRef(new Vector3(0, 5, 10));
  // the camera's place round the yard's middle: angle, distance and height, each on its own spring
  const orbit = useRef({ a: 0, r: 10, y: 5, va: { v: 0 }, vr: { v: 0 }, vy: { v: 0 } });
  const look = useRef(new Vector3(0, 0.7, 0));
  const vLook = useRef(new Vector3());
  const goal = useRef(new Vector3());
  const aim = useRef(new Vector3());
  const view = useRef(new Vector3()).current;
  const fov = useRef(44);
  const shift = useRef([0, 0]);
  const first = useRef(true);

  useFrame(({ camera, size, clock }, delta) => {
    // the spring is stable at any frame time, so slow phones keep up without jumps
    const dt = Math.min(delta, 0.1);
    const t = clock.elapsedTime;
    const s = shift.current;
    const k = first.current ? 1 : 1 - Math.exp(-dt * 2);
    s[0] += (insets.right / 2 - s[0]) * k;
    s[1] += (insets.bottom / 2 - s[1]) * k;

    let type = 'wide';
    let wantFov = 40;
    let shake = 0;
    if (menu) {
      type = 'menu';
      const tall = size.width < size.height;
      const turn = Math.sin(t * 0.12) * 0.22;
      wantFov = tall ? 54 : 40;
      goal.current.set(Math.sin(turn) * 4.6, 1.7, HERO_Z + Math.cos(turn) * 4.6);
      aim.current.set(0, tall ? 0.75 : 1.1, HERO_Z - 0.4);
    } else {
      const width = size.width - insets.right;
      const height = size.height - insets.bottom;
      const tall = width < height;
      wantFov = tall ? 54 : 40;
      const halfWidth = Math.tan((wantFov * Math.PI) / 360) * (width / size.height);
      let dist = Math.max((radius + (tall ? 0.8 : 1.7)) / halfWidth, radius * (tall ? 2.6 : 2.9));
      if (!tall) dist *= Math.max(1, Math.min(1.5, (size.height / Math.max(height, 1)) * 0.85));
      const dir = tall ? [0, 0.68, 0.73] : [0, 0.45, 0.89];
      const st = scene ? showTime() : 0;
      const held = shotNow();
      const shot = scene ? shotAt(scene.show, st, scene.cast)
        : held ?? (guess ? { type: 'suspects' } : finalSince !== null ? { type: 'lineup' } : { type: 'wide' });
      const spot = shot.id ? spots.get(shot.id) : null;
      type = shot.type;
      if (type === 'suspects' && guess) {
        // over the police's shoulder, both suspects in frame, leaning to where the torch is
        const p = spots.get(guess.police)?.at;
        const pts = guess.suspects.map((id) => spots.get(id)?.at).filter(Boolean);
        if (p && pts.length) {
          const mid = pts.reduce((m, v) => m.add(v), new Vector3()).multiplyScalar(1 / pts.length);
          const lit = spots.get(guess.target())?.at;
          if (lit) mid.lerp(lit, 0.25);
          const away = new Vector3(p.x - mid.x, 0, p.z - mid.z);
          if (away.lengthSq() < 0.01) away.set(0, 0, 1);
          away.normalize();
          const span = pts.length > 1 ? pts[0].distanceTo(pts[1]) : 1;
          const back = Math.max(p.distanceTo(mid) + (tall ? 2.2 : 1.6), (span / 2 + 0.9) / halfWidth);
          goal.current.set(mid.x + away.x * back + away.z * 0.6, 1.6 + back * 0.32, mid.z + away.z * back - away.x * 0.6);
          aim.current.set(mid.x, 0.65, mid.z);
        } else type = 'wide';
      } else if (type === 'lineup') {
        // close on the champions first, then slowly back to the evening sky
        const u = ease(Math.min(1, finalSince() / 10));
        const back = (tall ? 4.8 : 3.4) + u * (tall ? 5 : 4.5);
        goal.current.set(Math.sin(t * 0.1) * 0.4, 1.25 + u * 2.4, 1.3 + back);
        aim.current.set(0, 0.95 + u * 0.9, 1.0 - u * 1.5);
      } else if (type === 'intro' && spot) {
        // from the yard's middle side at a three-quarter angle, head to knees, slowly pushing in;
        // close enough that the camera never stands right over the middle of the yard
        const { x, z } = spot.at;
        const len = Math.hypot(x, z) || 1;
        const a = side(shot.id) * 0.6;
        const ix = -x / len, iz = -z / len;
        const dx = ix * Math.cos(a) - iz * Math.sin(a);
        const dz = iz * Math.cos(a) + ix * Math.sin(a);
        const u = ease(Math.min(1, (performance.now() - shot.from) / (shot.until - shot.from)));
        const away = (tall ? 2.9 : 2.5) - u * 0.4;
        const eye = spot.head.y;
        goal.current.set(x + dx * away, eye + 0.35, z + dz * away);
        aim.current.set(x, eye - 0.3, z);
      } else if (spot && (type === 'face' || type === 'follow' || type === 'brawl')) {
        // the result scene: stand on the yard's middle side, looking out at whoever matters
        const { x, z } = spot.at;
        const len = Math.hypot(x, z) || 1;
        const [away, up, lookY] = {
          face: [tall ? 2.9 : 2.5, 1.75, 1.3],
          follow: [tall ? 5.2 : 4.4, 2.8, 0.8],
          brawl: [tall ? 4.4 : 3.6, 3.0, 0.65],
        }[type];
        // the brawl is circled slowly, like a handheld camera walking round it
        const swing = type === 'brawl' ? Math.sin(st * 0.5) * 0.45 : side(shot.id) * 0.5;
        const cx = -x / len, cz = -z / len;
        goal.current.set(x + (cx * Math.cos(swing) - cz * Math.sin(swing)) * away, up, z + (cz * Math.cos(swing) + cx * Math.sin(swing)) * away);
        aim.current.set(x, lookY, z);
        if (type === 'brawl') {
          const hit = scene.show.hits.findLast((h) => h.t <= st);
          if (hit) shake = Math.max(0, 1 - (st - hit.t) / 0.25) * (hit.big ? 0.09 : 0.03);
        }
      } else {
        type = 'wide';
      }
      if (type === 'wide') {
        const [fx, , fz] = focus;
        // a slow drift so the yard never looks frozen
        goal.current.set(fx * 0.3 + Math.sin(t * 0.08) * 0.5, dir[1] * dist + 0.4, dist * dir[2] + fz * 0.15);
        aim.current.set(fx * 0.5, 0.75, fz * 0.35);
      }
    }

    const o = orbit.current;
    const ga = Math.atan2(goal.current.x, goal.current.z);
    const gr = Math.hypot(goal.current.x, goal.current.z);
    if (first.current) {
      Object.assign(o, { a: ga, r: gr, y: goal.current.y });
      look.current.copy(aim.current);
      fov.current = wantFov;
      first.current = false;
    }
    const time = SMOOTH[type] ?? 1.4;
    // go round the shorter way, and rise a little when going far round
    const turn = Math.atan2(Math.sin(ga - o.a), Math.cos(ga - o.a));
    // a steady dolly, never a whip: each way moves no faster than MAX_SPEED metres a second
    const step = (cur, next, vel, limit) => {
      const d = Math.max(-limit * dt, Math.min(limit * dt, next - cur));
      vel.v = d / Math.max(dt, 1e-4);
      return cur + d;
    };
    o.a = step(o.a, damp1(o.a, o.a + turn, o.va, time, dt), o.va, MAX_SPEED / Math.max(o.r, 1));
    o.r = step(o.r, damp1(o.r, gr, o.vr, time, dt), o.vr, MAX_SPEED);
    o.y = step(o.y, damp1(o.y, goal.current.y + Math.min(1.2, Math.abs(turn) * 0.5), o.vy, time, dt), o.vy, MAX_SPEED);
    pos.current.set(Math.sin(o.a) * o.r, o.y, Math.cos(o.a) * o.r);
    damp(look.current, aim.current, vLook.current, time * 0.75, dt);
    fov.current += (wantFov - fov.current) * (1 - Math.exp(-dt * 2));

    camera.fov = fov.current;
    // breathing: the camera is never perfectly still
    camera.position.set(
      pos.current.x + Math.sin(t * 0.5) * 0.025 + (Math.random() - 0.5) * shake * 0.6,
      pos.current.y + Math.sin(t * 0.37) * 0.018 + (Math.random() - 0.5) * shake * 0.4,
      pos.current.z,
    );
    // never look down more steeply than MAX_PITCH: on the way between two shots the camera can
    // pass near what it was looking at, and a top-down view of the lantern looks wrong
    const at = view.copy(look.current);
    const hx = at.x - camera.position.x, hz = at.z - camera.position.z;
    const across = Math.hypot(hx, hz);
    const least = (camera.position.y - at.y) / Math.tan(MAX_PITCH);
    if (across < least) {
      const fx = across > 1e-3 ? hx / across : -Math.sin(orbit.current.a);
      const fz = across > 1e-3 ? hz / across : -Math.cos(orbit.current.a);
      at.set(camera.position.x + fx * least, at.y, camera.position.z + fz * least);
    }
    camera.lookAt(at);
    if (shake) camera.rotateZ((Math.random() - 0.5) * shake * 0.3);
    camera.setViewOffset(size.width, size.height, s[0], s[1], size.width, size.height);
  });
  return null;
}
