import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending } from 'three';
import Character from './Character.jsx';

export const HERO_Z = 1.35; // in front of the lantern
const clock = () => performance.now() / 1000;

// The main character stands, and now and then shows off a few punches.
export function heroDrive() {
  const t = clock() % 9;
  return { x: 0, z: HERO_Z, y: 0, face: Math.sin(clock() * 0.5) * 0.18, clip: t > 6 && t < 7.3 ? 'Punch' : 'Idle', beat: 0, tilt: 0, spin: 0, arms: null, kick: 0, visible: true };
}

// Behind the hero a thief keeps running round the yard with the police after him.
const lap = (lag) => () => {
  const a = clock() * 0.85 - lag;
  const x = Math.sin(a) * 4.2;
  const z = -1.2 + Math.cos(a) * 2.9;
  const face = Math.atan2(Math.cos(a) * 4.2, -Math.sin(a) * 2.9);
  return { x, z, y: 0, face, clip: 'Run', tilt: 0, spin: 0, arms: lag ? 'point' : null, kick: 0, visible: true };
};

const RUNNERS = [
  { id: 'lobby-chur', role: 'chur', seat: 3, drive: lap(0) },
  { id: 'lobby-police', role: 'police', seat: 1, drive: lap(0.65) },
];
const POSE = { standing: true, cuffed: false, clapping: false };

function Fireflies() {
  const group = useRef();
  const flies = useMemo(() => Array.from({ length: 28 }, () => ({
    x: (Math.random() - 0.5) * 9, y: 0.3 + Math.random() * 2.4, z: (Math.random() - 0.6) * 6, p: Math.random() * 9,
  })), []);
  useFrame(() => {
    const t = clock();
    group.current.children.forEach((m, i) => {
      const f = flies[i];
      m.position.set(f.x + Math.sin(t * 0.5 + f.p) * 0.4, f.y + Math.sin(t * 0.9 + f.p * 2) * 0.25, f.z + Math.cos(t * 0.4 + f.p) * 0.4);
      m.scale.setScalar(0.5 + Math.abs(Math.sin(t * 2 + f.p)));
    });
  });
  return (
    <group ref={group}>
      {flies.map((_, i) => <mesh key={i}><sphereGeometry args={[0.014, 6, 6]} /><meshBasicMaterial color="#ffe98a" /></mesh>)}
    </group>
  );
}

// The glowing stage under the character.
function Podium() {
  const ring = useRef();
  useFrame(() => { ring.current.rotation.z = clock() * 0.6; });
  const glow = { transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false };
  return (
    <group position={[0, 0, HERO_Z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
        <circleGeometry args={[0.62, 40]} /><meshBasicMaterial color="#6b4300" {...glow} />
      </mesh>
      <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]}>
        <group ref={ring}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <mesh key={i} rotation={[0, 0, (i / 6) * Math.PI * 2]}>
              <ringGeometry args={[0.66, 0.76, 16, 1, 0, 0.7]} /><meshBasicMaterial color="#ffc43d" {...glow} />
            </mesh>
          ))}
        </group>
      </group>
      <mesh position={[0, 1.1, -0.15]} raycast={() => null}>
        <cylinderGeometry args={[0.18, 0.75, 2.2, 28, 1, true]} /><meshBasicMaterial color="#5a4a20" opacity={0.35} {...glow} />
      </mesh>
      <pointLight position={[0.5, 1.8, 1.1]} color="#ffd9a0" intensity={4} distance={5} decay={1.5} />
    </group>
  );
}

export default function LobbyStage() {
  return (
    <>
      <Podium />
      <Fireflies />
      {RUNNERS.map((r) => (
        <Character
          key={r.id}
          player={{ id: r.id, name: '', total: 0, connected: true, role: r.role }}
          seat={r.seat} angle={Math.PI} radius={0} pose={POSE} drive={r.drive} noStool
        />
      ))}
    </>
  );
}
