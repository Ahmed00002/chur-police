import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import Character, { Pira } from './Character.jsx';
import { polar, seatAngle } from './layout.js';

export const HERO_Z = 1.35; // in front of the lantern
const clock = () => performance.now() / 1000;
const SEAT_R = 2.6;

// The main character stands by the lantern and now and then waves the others over.
export function heroDrive() {
  const t = clock() % 9;
  return { x: 0, z: HERO_Z, y: 0, face: Math.sin(clock() * 0.5) * 0.18, clip: 'Idle', beat: 0, tilt: 0, spin: 0, arms: t > 6 && t < 7.6 ? 'wave' : null, kick: 0, visible: true };
}

// Behind them a thief keeps running round the yard with the police after him.
const lap = (lag) => () => {
  const a = clock() * 0.75 - lag;
  const x = Math.sin(a) * 5.2;
  const z = -1.5 + Math.cos(a) * 3.6;
  const face = Math.atan2(Math.cos(a) * 5.2, -Math.sin(a) * 3.6);
  return { x, z, y: 0, face, clip: 'Run', tilt: 0, spin: 0, arms: lag ? 'point' : null, kick: 0, visible: true };
};

const RUNNERS = [
  { id: 'lobby-chur', role: 'chur', seat: 3, drive: lap(0) },
  { id: 'lobby-police', role: 'police', seat: 1, drive: lap(0.6) },
];

// Four friends already sit round the pati; the seat at the front is yours.
const FRIENDS = [1, 2, 3, 4].map((i) => ({ id: `lobby-friend-${i}`, seat: i + 4, angle: seatAngle(i, 0, 5) }));

function Fireflies() {
  const group = useRef();
  const flies = useMemo(() => Array.from({ length: 34 }, () => ({
    x: (Math.random() - 0.5) * 11, y: 0.3 + Math.random() * 2.4, z: (Math.random() - 0.6) * 7, p: Math.random() * 9,
  })), []);
  useFrame(() => {
    const t = clock();
    group.current.children.forEach((m, i) => {
      const f = flies[i];
      m.position.set(f.x + Math.sin(t * 0.5 + f.p) * 0.4, f.y + Math.sin(t * 0.9 + f.p * 2) * 0.25, f.z + Math.cos(t * 0.4 + f.p) * 0.4);
      m.scale.setScalar(0.4 + Math.max(0, Math.sin(t * 2 + f.p)) * 1.2);
    });
  });
  return (
    <group ref={group}>
      {flies.map((_, i) => <mesh key={i}><sphereGeometry args={[0.016, 6, 6]} /><meshBasicMaterial color="#fff07a" toneMapped={false} /></mesh>)}
    </group>
  );
}

// Folded chits lying on the pati, waiting.
function LooseChits() {
  return [0, 1, 2, 3, 4].map((i) => {
    const [x, , z] = polar(i * 1.26 + 0.4, 0.55 + (i % 2) * 0.25);
    return (
      <mesh key={i} castShadow position={[x, 0.04, z - 0.2]} rotation={[0, i * 1.7, 0]}>
        <boxGeometry args={[0.14, 0.03, 0.1]} /><meshStandardMaterial color="#fbf6e6" />
      </mesh>
    );
  });
}

function YourSeat() {
  const [ready, setReady] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setReady(true)); return () => cancelAnimationFrame(id); }, []);
  return (
    <group position={[0.8, 0, HERO_Z + 0.45]} rotation={[0, Math.PI - 0.5, 0]}>
      <Pira />
      {ready && (
        <Html position={[0, 0.75, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className="tag ghost"><b>তোমার জায়গা খালি!</b></div>
        </Html>
      )}
    </group>
  );
}

export default function LobbyStage() {
  return (
    <>
      <pointLight position={[0.6, 1.9, HERO_Z + 1.2]} color="#ffd9a0" intensity={3} distance={5} decay={1.5} />
      <Fireflies />
      <LooseChits />
      <YourSeat />
      {FRIENDS.map((f, i) => (
        <Character
          key={f.id}
          player={{ id: f.id, name: '', total: 0, connected: true, role: null }}
          seat={f.seat} angle={f.angle} radius={SEAT_R}
          pose={{ standing: false, peek: i === 1, hang: i === 3 }}
        />
      ))}
      {RUNNERS.map((r) => (
        <Character
          key={r.id}
          player={{ id: r.id, name: '', total: 0, connected: true, role: r.role }}
          seat={r.seat} angle={Math.PI} radius={0} pose={{ standing: true }} drive={r.drive} noStool
        />
      ))}
    </>
  );
}
