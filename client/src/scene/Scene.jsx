import { Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { send } from '../store.js';
import Yard from './Yard.jsx';
import Character from './Character.jsx';
import Chits from './Chits.jsx';
import { ringRadius, seatAngle, polar } from './layout.js';

// The main screen shows one character standing in the yard, facing the camera.
const MENU = { phase: 'menu', round: 0, chits: [], you: null, players: [] };
const HERO = { id: 'hero', name: '', total: 0, connected: true, role: 'citizen' };
const HERO_Z = 1.35; // in front of the lantern
const HERO_POSE = { standing: true, pointAt: null, cuffed: false, fleeing: false, clapping: false };

// `insets` is the part of the screen covered by HUD panels, so the circle is framed in what is left.
function CameraRig({ radius, focus, menu, insets }) {
  const look = useRef(new Vector3(0, 0.7, 0));
  const goal = useRef(new Vector3());
  const shift = useRef([0, 0]);
  const first = useRef(true);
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
    camera.position.lerp(
      goal.current.set(fx * 0.3, dir[1] * dist + 0.4, dist * dir[2] + fz * 0.15), k);
    look.current.lerp(goal.current.set(fx * 0.5, 0.75, fz * 0.35), k);
    camera.lookAt(look.current);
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
  const targetIndex = result ? players.findIndex((p) => p.id === result.targetId) : -1;
  const iAmPolice = you?.role === 'police';

  return (
    <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ position: [0, 5, 10], fov: 44, far: 150 }}>
      <Suspense fallback={null}>
        <Yard radius={radius} />
        {menu && <Character player={HERO} seat={0} angle={Math.PI} radius={-HERO_Z} pose={HERO_POSE} noStool />}
        {players.map((p, i) => {
          const suspect = phase === 'guess' && !p.role;
          const done = phase === 'result';
          const pose = {
            standing: !!p.role,
            pointAt: done && p.role === 'police' && targetIndex >= 0 ? angleOf(targetIndex) : null,
            cuffed: done && p.role === 'chur' && result.correct,
            fleeing: done && p.role === 'chur' && !result.correct,
            clapping: done && result.correct && (p.role === 'citizen' || p.role === 'daroga'),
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
      <CameraRig radius={radius} focus={focus} menu={menu} insets={insets} />
    </Canvas>
  );
}
