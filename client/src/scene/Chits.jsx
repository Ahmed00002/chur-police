// Chit chhinai: while Montu Bhai says "chit tolo" the chits are held in a bundle over the pati;
// then they are thrown up and come fluttering down all over the yard. Grab one (even in the
// air) before somebody else does.
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils } from 'three';
import { polar, seatAngle } from './layout.js';

const FALL = 2.0; // seconds from the throw to the ground

// Where a chit lands: spread round the yard inside the circle, away from the lantern.
function landing(index, count, round, radius) {
  const a = index * 2.39996 + round * 1.3;
  const r = 0.55 + (((index * 0.6180339 + round * 0.37) % 1) * (radius - 1.25));
  const [x, , z] = polar(a, r);
  return [x, 0.04, z];
}

function Chit({ index, count, round, radius, target, tossAt, onPick }) {
  const ref = useRef();
  const spin = useRef(0);
  useFrame((_, delta) => {
    const m = ref.current;
    if (!m) return;
    const dt = Math.min(delta, 0.1);
    let to;
    let k = 1 - Math.exp(-dt * 6);
    if (target) {
      // grabbed: into its owner's hands
      to = target;
      m.rotation.set(0, index * 1.3, 0);
    } else if (!tossAt) {
      // the bundle, held over the pati
      to = [Math.sin(index) * 0.06, 1.25 + index * 0.035, Math.cos(index) * 0.06];
      m.rotation.set(0, index * 0.7, 0);
    } else {
      const land = landing(index, count, round, radius);
      const t = (performance.now() - tossAt) / 1000 - index * 0.06;
      const u = Math.min(1, Math.max(0, t / FALL));
      if (u < 1) {
        // up, then fluttering down, drifting side to side like paper does
        const flutter = Math.sin(t * 7 + index) * 0.25 * (1 - u);
        to = [
          MathUtils.lerp(0, land[0], u) + flutter,
          1.25 + Math.sin(Math.PI * Math.min(1, u * 1.15)) * 1.6 * (1 - u * 0.5) + (1 - u) * 0.1,
          MathUtils.lerp(0, land[2], u) + Math.cos(t * 6 + index) * 0.2 * (1 - u),
        ];
        spin.current += dt * (9 - u * 7);
        m.rotation.set(Math.sin(t * 5 + index) * 0.9 * (1 - u), spin.current, Math.cos(t * 4) * 0.7 * (1 - u));
        k = 1 - Math.exp(-dt * 18);
      } else {
        // on the ground, lifting a little in the breeze
        to = land;
        m.rotation.set(Math.sin(performance.now() / 600 + index) * 0.08, spin.current, 0);
      }
    }
    m.position.x = MathUtils.lerp(m.position.x, to[0], k);
    m.position.y = MathUtils.lerp(m.position.y, to[1], k);
    m.position.z = MathUtils.lerp(m.position.z, to[2], k);
    // a picked chit goes into its owner's hands
    m.visible = !target || Math.hypot(m.position.x - to[0], m.position.y - to[1], m.position.z - to[2]) > 0.12;
  });
  return (
    <group ref={ref} position={[0, 1.25, 0]} onClick={onPick ? (e) => { e.stopPropagation(); onPick(); } : undefined}>
      <mesh castShadow><boxGeometry args={[0.28, 0.03, 0.21]} /><meshStandardMaterial color="#fbf6e6" emissive="#a89a6c" emissiveIntensity={onPick ? 0.5 : 0.08} /></mesh>
      <mesh position={[0, 0.02, 0]} rotation={[0, 0.4, 0]}><boxGeometry args={[0.24, 0.012, 0.05]} /><meshStandardMaterial color="#d8cfb4" /></mesh>
      {/* larger invisible area so it is easy to tap on a phone, even while it flies */}
      {onPick && <mesh visible={false}><sphereGeometry args={[0.34, 6, 6]} /></mesh>}
    </group>
  );
}

export default function Chits({ room, myIndex, radius, onPick }) {
  const n = room.players.length;
  // the throw happens when the chits open up (Montu Bhai has finished "chit tolo")
  const toss = useRef({ key: null, at: 0 });
  const key = `${room.code}-${room.round}`;
  const open = room.phase !== 'pick' || !room.waitMs;
  if (toss.current.key !== key) toss.current = { key, at: 0 };
  if (open && !toss.current.at) toss.current.at = room.phase === 'pick' ? performance.now() : performance.now() - 10000;
  return room.chits.map((chit, i) => {
    const owner = room.players.findIndex((p) => p.id === chit.takenBy);
    const target = owner < 0 ? null : polar(seatAngle(owner, myIndex, n), radius - 0.25, 0.5);
    return (
      <Chit
        key={`${room.round}-${i}`}
        index={i}
        count={room.chits.length}
        round={room.round}
        radius={radius}
        target={target}
        tossAt={toss.current.at}
        onPick={onPick && !chit.takenBy ? () => onPick(i) : null}
      />
    );
  });
}
