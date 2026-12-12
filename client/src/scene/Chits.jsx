import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils } from 'three';
import { chitSpot, polar, seatAngle } from './layout.js';

function Chit({ index, count, target, onPick }) {
  const ref = useRef();
  const age = useRef(0);
  useFrame((_, delta) => {
    const m = ref.current;
    if (!m) return;
    age.current += delta;
    let to = target ?? chitSpot(index, count);
    const mixing = !target && age.current < 1.4;
    if (mixing) {
      // swirl and drop while shuffling
      const a = age.current * 9 + (index / count) * Math.PI * 2;
      to = [Math.sin(a) * 0.7, 1.5 - age.current * 0.8 + Math.sin(a * 2) * 0.2, Math.cos(a) * 0.7];
    }
    const k = 1 - Math.exp(-delta * (mixing ? 12 : 6));
    m.position.x = MathUtils.lerp(m.position.x, to[0], k);
    m.position.y = MathUtils.lerp(m.position.y, to[1], k);
    m.position.z = MathUtils.lerp(m.position.z, to[2], k);
    m.rotation.y = mixing ? m.rotation.y + delta * 8 : index * 1.3;
    // a picked chit goes into its owner's hands
    m.visible = !target || Math.hypot(m.position.x - to[0], m.position.y - to[1], m.position.z - to[2]) > 0.12;
  });
  return (
    <group ref={ref} position={[0, 2, 0]} onClick={onPick ? (e) => { e.stopPropagation(); onPick(); } : undefined}>
      <mesh castShadow><boxGeometry args={[0.28, 0.06, 0.21]} /><meshStandardMaterial color="#fbf6e6" emissive="#a89a6c" emissiveIntensity={onPick ? 0.45 : 0.08} /></mesh>
      <mesh position={[0, 0.037, 0]} rotation={[0, 0.4, 0]}><boxGeometry args={[0.24, 0.015, 0.05]} /><meshStandardMaterial color="#d8cfb4" /></mesh>
      {/* larger invisible area so it is easy to tap on a phone */}
      {onPick && <mesh visible={false}><sphereGeometry args={[0.28, 6, 6]} /></mesh>}
    </group>
  );
}

export default function Chits({ room, myIndex, radius, onPick }) {
  const n = room.players.length;
  return room.chits.map((chit, i) => {
    const owner = room.players.findIndex((p) => p.id === chit.takenBy);
    const target = owner < 0 ? null : polar(seatAngle(owner, myIndex, n), radius - 0.25, 0.5);
    return (
      <Chit
        key={`${room.round}-${i}`}
        index={i}
        count={room.chits.length}
        target={target}
        onPick={onPick && !chit.takenBy ? () => onPick(i) : null}
      />
    );
  });
}
