import { Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { send, showTime, useGame } from '../store.js';
import { actorAt, castShow, shotAt } from '../show.js';
import Yard from './Yard.jsx';
import Character, { spots } from './Character.jsx';
import Effects from './Effects.jsx';
import LobbyStage, { HERO_Z, heroDrive } from './LobbyStage.jsx';
import Chits from './Chits.jsx';
import { ringRadius, seatAngle, polar } from './layout.js';

// The main screen shows one character standing in the yard, facing the camera.
const MENU = { phase: 'menu', round: 0, chits: [], you: null, players: [] };
const HERO = { id: 'hero', name: '', total: 0, connected: true, role: 'citizen' };
const HERO_POSE = { standing: true, cuffed: false, clapping: false };

// `insets` is the part of the screen covered by HUD panels, so the circle is framed in what is left.
function CameraRig({ radius, focus, menu, insets, scene }) {
  const look = useRef(new Vector3(0, 0.7, 0));
  const goal = useRef(new Vector3());
  const shift = useRef([0, 0]);
  const first = useRef(true);
  const lastShot = useRef('');
  useFrame(({ camera, size, clock }, delta) => {
    const k = first.current ? 1 : 1 - Math.exp(-delta * 2.5);
    first.current = false;
    const s = shift.current;
    s[0] += (insets.right / 2 - s[0]) * k;
    s[1] += (insets.bottom / 2 - s[1]) * k;
    if (menu) {
      const tall = size.width < size.height;
      const dist = tall ? 4.3 : 4.4;
      const turn = Math.sin(clock.elapsedTime * 0.15) * 0.2;
      camera.fov = tall ? 54 : 40;
      camera.position.lerp(goal.current.set(Math.sin(turn) * dist, 1.6, HERO_Z + Math.cos(turn) * dist), k);
      look.current.lerp(goal.current.set(0, tall ? 0.7 : 1.12, HERO_Z), k);
      camera.lookAt(look.current);
      camera.setViewOffset(size.width, size.height, s[0], s[1], size.width, size.height);
      return;
    }
    const width = size.width - insets.right;
    const height = size.height - insets.bottom;
    const tall = width < height;
    const fov = tall ? 54 : 40;
    camera.fov = fov;
    const halfWidth = Math.tan((fov * Math.PI) / 360) * (width / size.height);
    let dist = Math.max((radius + (tall ? 0.8 : 1.7)) / halfWidth, radius * (tall ? 2.6 : 2.9));
    if (!tall) dist *= Math.max(1, Math.min(1.5, (size.height / Math.max(height, 1)) * 0.85));
    const dir = tall ? [0, 0.68, 0.73] : [0, 0.45, 0.89];
    const [fx, , fz] = focus;
    const t = scene ? showTime() : 0;
    const shot = scene ? shotAt(scene.show, t, scene.cast) : { type: 'wide' };
    const spot = shot.id ? spots.get(shot.id) : null;
    let shake = 0;
    const key = shot.type + shot.id;
    const changed = lastShot.current !== key;
    lastShot.current = key;
    if (!spot) {
      camera.position.lerp(
        goal.current.set(fx * 0.3, dir[1] * dist + 0.4, dist * dir[2] + fz * 0.15), k);
      look.current.lerp(goal.current.set(fx * 0.5, 0.75, fz * 0.35), k);
    } else {
      // stand on the side of the yard's middle, looking out at whoever matters
      const { x, z } = spot.at;
      const len = Math.hypot(x, z) || 1;
      const [away, up, height] = {
        face: [tall ? 3.2 : 2.8, 1.7, 1.3],
        follow: [tall ? 5.2 : 4.4, 2.8, 0.8],
        brawl: [tall ? 4.4 : 3.5, 3.1, 0.65],
      }[shot.type];
      const swing = shot.type === 'brawl' ? Math.sin(t * 0.8) * 0.35 : 0;
      const cx = -x / len, cz = -z / len;
      camera.position.lerp(goal.current.set(
        x + (cx * Math.cos(swing) - cz * Math.sin(swing)) * away, up,
        z + (cz * Math.cos(swing) + cx * Math.sin(swing)) * away), 1 - Math.exp(-delta * 4));
      look.current.lerp(goal.current.set(x, height, z), 1 - Math.exp(-delta * 6));
      // a cut to a far-away place is a cut, not a flight over the yard
      if (changed && camera.position.distanceTo(look.current) > 9) camera.position.lerp(look.current.clone().setY(up).add(goal.current.set(cx * away, 0, cz * away)), 1);
      if (shot.type === 'brawl') {
        const hit = scene.show.hits.findLast((h) => h.t <= t);
        if (hit) shake = Math.max(0, 1 - (t - hit.t) / 0.22) * (hit.big ? 0.16 : 0.06);
      }
    }
    camera.lookAt(look.current);
    camera.rotateZ((Math.random() - 0.5) * shake * 0.4);
    camera.position.y += (Math.random() - 0.5) * shake * 0.3;
    camera.setViewOffset(size.width, size.height, s[0], s[1], size.width, size.height);
  });
  return null;
}

export default function Scene({ room, insets }) {
  const menu = !room;
  const { players, you, phase, result, revealStep } = room ?? MENU;
  const n = players.length;
  const myIndex = Math.max(0, players.findIndex((p) => p.id === you?.id));
  const radius = ringRadius(n);
  const angleOf = (i) => seatAngle(i, myIndex, n);

  let focus = [0, 0, 0];
  if (phase === 'reveal' && revealStep !== 'citizen') {
    const i = players.findIndex((p) => p.role === revealStep);
    if (i >= 0) focus = polar(angleOf(i), radius);
  }
  const show = useGame((s) => s.show);
  const cast = result && show ? castShow(players, result) : null;
  const scene = cast && { show, cast };
  const seatOf = (id) => angleOf(players.findIndex((p) => p.id === id));
  const iAmPolice = you?.role === 'police';

  return (
    <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ position: [0, 5, 10], fov: 44, far: 150 }}>
      <Suspense fallback={null}>
        <Yard radius={radius} />
        {menu && (
          <>
            <Character player={HERO} seat={0} angle={Math.PI} radius={-HERO_Z} pose={HERO_POSE} drive={heroDrive} noStool />
            <LobbyStage />
          </>
        )}
        {players.map((p, i) => {
          const suspect = phase === 'guess' && !p.role;
          const done = phase === 'result';
          const pose = {
            standing: !!p.role,
            cuffed: done && p.role === 'chur' && result.correct,
            target: done && p.id === result.targetId,
            clapping: false,
          };
          return (
            <Character
              key={p.id}
              player={p}
              seat={i}
              angle={angleOf(i)}
              radius={radius}
              pose={pose}
              suspect={suspect}
              isMe={p.id === you?.id}
              hideName={done}
              drive={scene ? () => actorAt(scene.show, showTime(), { id: p.id, cast: scene.cast, angle: angleOf(i), radius, seatOf }) : undefined}
              onPick={suspect && iAmPolice ? () => send('police:guess', { targetId: p.id }) : null}
            />
          );
        })}
        {!menu && (
          <Chits
            room={room}
            myIndex={myIndex}
            radius={radius}
            onPick={phase === 'pick' && !players[myIndex]?.picked ? (chit) => send('chit:pick', { chit }) : null}
          />
        )}
      </Suspense>
      {scene && <Effects scene={scene} />}
      <CameraRig radius={radius} focus={focus} menu={menu} insets={insets} scene={scene} />
    </Canvas>
  );
}
