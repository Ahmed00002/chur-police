import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { showTime } from '../store.js';
import { spots } from './Character.jsx';

// Where around the victim the comic words pop up, one after another.
const AROUND = [[-0.8, 1.6, 0.1], [0.75, 1.95, -0.1], [-0.55, 2.3, 0], [0.9, 1.25, 0.2], [0.1, 2.5, 0], [-0.9, 1.05, 0.2]];

function Dust({ puffs }) {
  return (
    <group ref={puffs}>
      {Array.from({ length: 12 }, (_, i) => (
        <mesh key={i}><icosahedronGeometry args={[0.2, 1]} /><meshStandardMaterial color="#d9b98c" transparent opacity={0.75} depthWrite={false} /></mesh>
      ))}
    </group>
  );
}

// Comic words, speech bubbles, dust and dizzy stars.
export default function Effects({ scene: { show, cast } }) {
  const puffs = useRef();
  const stars = useRef();
  const words = useRef();
  const speech = useRef();
  const [now, setNow] = useState({ hit: -1, line: -1 });

  useFrame(() => {
    const t = showTime();
    const m = show.marks;
    const victim = spots.get(cast.victim);
    if (!victim) return;

    const hit = show.hits.findLastIndex((h) => h.t <= t && t - h.t < (h.big ? 1.3 : 0.5));
    const line = show.speech.findIndex((s) => t >= s.from && t < s.to);
    if (hit !== now.hit || line !== now.line) setNow({ hit, line });

    const fighting = t >= m.beat && t < m.launch + 0.5;
    puffs.current.visible = fighting;
    puffs.current.position.set(victim.at.x, 0, victim.at.z);
    puffs.current.children.forEach((p, i) => {
      const u = (t * 1.6 + i / 12) % 1;
      const a = (i / 12) * Math.PI * 2 + t * 0.7;
      p.position.set(Math.cos(a) * (0.35 + u * 0.6), 0.1 + u * 0.55, Math.sin(a) * (0.35 + u * 0.6));
      p.scale.setScalar(0.4 + Math.sin(u * Math.PI) * 1.1);
    });

    stars.current.visible = t >= m.down - 0.2;
    stars.current.position.set(victim.head.x, victim.head.y + 0.3, victim.head.z);
    stars.current.children.forEach((s, i) => {
      const a = (i / 4) * Math.PI * 2 + t * 4;
      s.position.set(Math.cos(a) * 0.32, Math.sin(t * 7 + i) * 0.05, Math.sin(a) * 0.32);
      s.rotation.y = t * 5;
    });

    words.current.position.set(victim.at.x, 0, victim.at.z);
    const said = show.speech[line];
    if (said) {
      const id = { runner: cast.runner, mob: cast.mob[0], police: cast.police, target: cast.target }[said.who] ?? cast.victim;
      const who = spots.get(id);
      if (who) speech.current.position.set(who.head.x, who.head.y + 0.55, who.head.z);
    }
  });

  const hit = show.hits[now.hit];
  const said = show.speech[now.line];
  return (
    <>
      <Dust puffs={puffs} />
      <group ref={stars} visible={false}>
        {[0, 1, 2, 3].map((i) => <mesh key={i}><octahedronGeometry args={[0.09]} /><meshBasicMaterial color="#ffe14d" /></mesh>)}
      </group>
      <group ref={words}>
        {hit && (
          <Html key={now.hit} position={AROUND[now.hit % AROUND.length]} center zIndexRange={[9, 6]} style={{ pointerEvents: 'none' }}>
            <div className={`boom c${now.hit % 3} ${hit.big ? 'big' : ''}`}><span>{hit.word}</span></div>
          </Html>
        )}
      </group>
      <group ref={speech}>
        {said && (
          <Html key={now.line} center zIndexRange={[12, 10]} style={{ pointerEvents: 'none' }}>
            <div className="speech">{said.text}</div>
          </Html>
        )}
      </group>
    </>
  );
}
