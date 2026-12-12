// Life around the yard: hens, a goat, a cat, a kite, children squabbling in the corner,
// the hens that run across in the "murgi" event, the police torch and the fireworks.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, Object3D, Quaternion, Vector3 } from 'three';
import { useStory } from '../story.js';
import { sfx } from '../sound.js';
import Character, { spots } from './Character.jsx';
import { glow } from './textures.js';

const Mat = ({ c, ...rest }) => <meshStandardMaterial color={c} roughness={0.85} {...rest} />;
const clock = () => performance.now() / 1000;

export function Hen({ color = '#f3efe6', ...props }) {
  return (
    <group {...props}>
      <group name="body">
        <mesh castShadow position={[0, 0.17, 0]} scale={[0.75, 0.7, 1]}><sphereGeometry args={[0.15, 14, 10]} /><Mat c={color} /></mesh>
        <mesh castShadow position={[0, 0.26, -0.13]} rotation={[-0.7, 0, 0]}><coneGeometry args={[0.07, 0.16, 8]} /><Mat c={color === '#f3efe6' ? '#2a2a2a' : '#4a2a14'} /></mesh>
        {[-1, 1].map((x) => (
          <mesh key={x} name="wing" position={[x * 0.1, 0.18, 0]} scale={[0.25, 0.6, 1]}><sphereGeometry args={[0.11, 8, 6]} /><Mat c={color} /></mesh>
        ))}
      </group>
      <group name="head" position={[0, 0.3, 0.12]}>
        <mesh castShadow><sphereGeometry args={[0.06, 10, 8]} /><Mat c={color} /></mesh>
        <mesh position={[0, 0.06, 0]} scale={[0.4, 1, 1]}><sphereGeometry args={[0.04, 8, 6]} /><Mat c="#d0261c" /></mesh>
        <mesh position={[0, -0.04, 0.03]} scale={[0.5, 1, 0.6]}><sphereGeometry args={[0.025, 6, 6]} /><Mat c="#d0261c" /></mesh>
        <mesh position={[0, 0, 0.07]} rotation={[Math.PI / 2, 0, 0]}><coneGeometry args={[0.018, 0.045, 6]} /><Mat c="#e8a12a" /></mesh>
        {[-1, 1].map((x) => <mesh key={x} position={[x * 0.045, 0.015, 0.035]}><sphereGeometry args={[0.009, 6, 6]} /><meshBasicMaterial color="#111" /></mesh>)}
      </group>
      {[-1, 1].map((x) => (
        <mesh key={x} position={[x * 0.04, 0.05, 0]}><cylinderGeometry args={[0.008, 0.008, 0.1, 5]} /><Mat c="#e8a12a" /></mesh>
      ))}
    </group>
  );
}

// A hen pecking about in one spot.
function PeckingHen({ color, position, turn = 0, phase = 0 }) {
  const ref = useRef();
  useFrame(() => {
    const t = clock() + phase;
    const g = ref.current;
    const head = g.getObjectByName('head');
    const peck = Math.max(0, Math.sin(t * 2.3)) ** 6;
    head.position.set(0, 0.3 - peck * 0.18, 0.12 + peck * 0.08);
    g.rotation.y = turn + Math.sin(t * 0.4) * 1.2;
    g.position.x = position[0] + Math.sin(t * 0.21) * 0.5;
    g.position.z = position[2] + Math.cos(t * 0.17) * 0.4;
  });
  return <group ref={ref} position={position}><Hen color={color} /></group>;
}

function Goat({ position, rotation = 0 }) {
  const head = useRef();
  useFrame(() => {
    const t = clock();
    const graze = (Math.sin(t * 0.5) + 1) / 2;
    head.current.rotation.x = 0.2 + graze * 0.9 + Math.sin(t * 6) * 0.05 * graze;
  });
  const white = '#ece6da';
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh castShadow position={[0, 0.48, 0]} rotation={[Math.PI / 2, 0, 0]}><capsuleGeometry args={[0.16, 0.42, 6, 12]} /><Mat c={white} /></mesh>
      <mesh position={[0.05, 0.55, -0.1]} scale={[1, 0.8, 1.4]}><sphereGeometry args={[0.1, 8, 6]} /><Mat c="#3a2a1e" /></mesh>
      {[[-0.09, 0.22], [0.09, 0.22], [-0.09, -0.22], [0.09, -0.22]].map(([x, z]) => (
        <mesh key={`${x}${z}`} castShadow position={[x, 0.2, z]}><cylinderGeometry args={[0.03, 0.025, 0.4, 6]} /><Mat c={white} /></mesh>
      ))}
      <mesh position={[0, 0.56, -0.33]} rotation={[0.8, 0, 0]}><coneGeometry args={[0.03, 0.12, 5]} /><Mat c={white} /></mesh>
      <group ref={head} position={[0, 0.62, 0.3]}>
        <mesh castShadow position={[0, 0.02, 0.12]} rotation={[0.3, 0, 0]} scale={[0.8, 0.85, 1.4]}><sphereGeometry args={[0.09, 10, 8]} /><Mat c={white} /></mesh>
        {[-1, 1].map((x) => (
          <group key={x}>
            <mesh position={[x * 0.04, 0.1, 0.06]} rotation={[-0.7, 0, x * 0.2]}><coneGeometry args={[0.014, 0.12, 5]} /><Mat c="#6b5a44" /></mesh>
            <mesh position={[x * 0.09, 0.04, 0.08]} rotation={[0, 0, x * 1.2]} scale={[1, 0.35, 0.6]}><sphereGeometry args={[0.05, 6, 5]} /><Mat c={white} /></mesh>
            <mesh position={[x * 0.04, 0.05, 0.17]}><sphereGeometry args={[0.012, 6, 6]} /><meshBasicMaterial color="#1a120a" /></mesh>
          </group>
        ))}
        <mesh position={[0, -0.08, 0.2]}><coneGeometry args={[0.018, 0.08, 5]} /><Mat c="#cfc7b6" /></mesh>
      </group>
      {/* tied to a peg */}
      <mesh position={[0, 0.12, 0.9]}><cylinderGeometry args={[0.025, 0.02, 0.24, 6]} /><Mat c="#6b4a30" /></mesh>
    </group>
  );
}

function Cat({ position, rotation = 0 }) {
  const tail = useRef();
  const head = useRef();
  useFrame(() => {
    const t = clock();
    tail.current.rotation.y = Math.sin(t * 1.6) * 0.6;
    head.current.rotation.y = Math.sin(t * 0.3) * 0.7;
  });
  const fur = '#d98a3a';
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh castShadow position={[0, 0.1, 0]} scale={[0.8, 1, 1]}><sphereGeometry args={[0.1, 10, 8]} /><Mat c={fur} /></mesh>
      <group ref={head} position={[0, 0.23, 0.03]}>
        <mesh castShadow><sphereGeometry args={[0.065, 10, 8]} /><Mat c={fur} /></mesh>
        {[-1, 1].map((x) => (
          <group key={x}>
            <mesh position={[x * 0.035, 0.06, 0]}><coneGeometry args={[0.022, 0.05, 4]} /><Mat c={fur} /></mesh>
            <mesh position={[x * 0.024, 0.01, 0.058]}><sphereGeometry args={[0.011, 6, 6]} /><meshBasicMaterial color="#c8e85a" /></mesh>
          </group>
        ))}
      </group>
      <group ref={tail} position={[0, 0.03, -0.08]}>
        <mesh position={[0, 0, -0.1]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.015, 0.02, 0.2, 6]} /><Mat c={fur} /></mesh>
      </group>
    </group>
  );
}

// A paper kite high over the trees, on a long string.
function Kite({ position }) {
  const ref = useRef();
  const line = useRef();
  // the one flying it stands far off behind the trees
  const anchor = useMemo(() => new Vector3(position[0] - 9, 0, position[2] - 8), [position]);
  useFrame(() => {
    const t = clock();
    const k = ref.current;
    k.position.set(position[0] + Math.sin(t * 0.35) * 1.4, position[1] + Math.sin(t * 0.6) * 0.6, position[2]);
    k.rotation.z = Math.sin(t * 0.9) * 0.25;
    const pos = line.current.geometry.attributes.position;
    pos.setXYZ(0, k.position.x, k.position.y - 0.5, k.position.z);
    pos.setXYZ(1, anchor.x, anchor.y, anchor.z);
    pos.needsUpdate = true;
  });
  return (
    <>
      <group ref={ref}>
        <mesh rotation={[0, 0, Math.PI / 4]} scale={[1, 1.25, 1]}><planeGeometry args={[0.8, 0.8]} /><meshBasicMaterial color="#e8392b" side={2} fog={false} /></mesh>
        <mesh position={[0, 0.1, 0.01]} rotation={[0, 0, Math.PI / 4]} scale={[0.5, 0.62, 1]}><planeGeometry args={[0.8, 0.8]} /><meshBasicMaterial color="#ffd23f" side={2} fog={false} /></mesh>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[Math.sin(i) * 0.08, -0.75 - i * 0.3, 0]}><planeGeometry args={[0.12, 0.06]} /><meshBasicMaterial color={i % 2 ? '#2a7de1' : '#ffffff'} side={2} fog={false} /></mesh>
        ))}
      </group>
      <line ref={line}>
        <bufferGeometry><bufferAttribute attach="attributes-position" args={[new Float32Array(6), 3]} /></bufferGeometry>
        <lineBasicMaterial color="#f5efe0" transparent opacity={0.5} />
      </line>
    </>
  );
}

// Two little ones pushing each other in the corner of the field.
const KIDS = [
  { id: 'kid-a', seat: 6, x: 0, face: Math.PI / 2 },
  { id: 'kid-b', seat: 9, x: 0.7, face: -Math.PI / 2 },
];
function Squabble({ position }) {
  return KIDS.map((kid, i) => (
    <Character
      key={kid.id}
      player={{ id: kid.id, name: '', total: 0, connected: true, role: null }}
      seat={kid.seat} angle={0} radius={0} pose={{ standing: true }} noStool size={0.62}
      drive={() => {
        const t = clock() + i * 0.8;
        const shove = Math.max(0, Math.sin(t * 2.2)) ** 4;
        const x = position[0] + kid.x + (i ? 1 : -1) * shove * 0.08;
        return { x, z: position[2], y: 0, face: kid.face, clip: (Math.floor(t / 3.5) + i) % 2 ? 'Punch' : 'Idle', beat: i * 0.3, tilt: 0, spin: 0, arms: null, kick: 0, visible: true };
      }}
    />
  ));
}

// Hens running across the yard in the "murgi" event.
function HenRun({ radius }) {
  const group = useRef();
  const event = useStory((s) => s.event);
  useFrame(() => {
    const g = group.current;
    const age = event?.type === 'murgi' ? (performance.now() - event.at) / 1000 : 99;
    g.visible = age < 5;
    if (!g.visible) return;
    g.children.forEach((hen, i) => {
      const u = (age - i * 0.45) / 3.6;
      const x = -8 + u * 16;
      hen.position.set(x, Math.abs(Math.sin(age * 14 + i)) * 0.12, radius + 1.1 + i * 0.5 + Math.sin(age * 5 + i) * 0.25);
      hen.rotation.y = Math.PI / 2 + Math.sin(age * 9 + i) * 0.3;
      hen.getObjectByName('body').children.forEach((part) => { if (part.name === 'wing') part.rotation.z = Math.sin(age * 40) * 0.9 * Math.sign(part.position.x); });
    });
  });
  return (
    <group ref={group} visible={false}>
      <Hen color="#f3efe6" />
      <Hen color="#a5522a" />
      <Hen color="#f3efe6" scale={0.85} />
    </group>
  );
}

export function Life({ radius, menu }) {
  const R = radius;
  const back = -(R + 4.2);
  return (
    <>
      <PeckingHen color="#a5522a" position={[-(R + 2.0), 0, 1.6]} />
      <PeckingHen color="#f3efe6" position={[-(R + 2.8), 0, 0.6]} turn={2} phase={3} />
      <PeckingHen color="#7a4420" position={[R + 3.4, 0, 0.2]} turn={4} phase={6} />
      <Goat position={[-(R + 4.1), 0, -2.0]} rotation={0.9} />
      <Cat position={[R + 2.2, 0.3, back - 0.75]} rotation={-0.4} />
      <Kite position={[-6, 6.5, back - 8]} />
      <Squabble position={[R + 4.0, 0, menu ? 3.0 : 3.6]} />
      <HenRun radius={R} />
    </>
  );
}

// The police shine a torch on one suspect at a time. `target()` says who the light is on.
// The light is always in the scene (dark when unused): adding a light makes every material
// recompile, which froze the game for seconds when the police's turn began.
const from = new Vector3(), to = new Vector3(), up = new Vector3(0, 1, 0), q = new Quaternion();
export function Torch({ policeId, target }) {
  const light = useRef();
  const beam = useRef();
  const pool = useRef();
  const aimAt = useMemo(() => new Object3D(), []);
  const started = useRef(false);
  useFrame((_, delta) => {
    const p = policeId ? spots.get(policeId) : null;
    const s = p ? spots.get(target()) : null;
    if (!p || !s) { beam.current.visible = false; light.current.intensity = 0; pool.current.visible = false; started.current = false; return; }
    light.current.intensity = 90;
    from.copy(p.hand);
    to.set(s.at.x, 0.55, s.at.z);
    // the light glides from one suspect to the other
    aimAt.position.lerp(to, started.current ? 1 - Math.exp(-Math.min(delta, 0.1) * 7) : 1);
    started.current = true;
    light.current.position.copy(from);
    light.current.target = aimAt;
    aimAt.updateMatrixWorld();
    const d = from.distanceTo(aimAt.position);
    beam.current.visible = true;
    beam.current.position.copy(from).lerp(aimAt.position, 0.5);
    beam.current.scale.set(1, d, 1);
    q.setFromUnitVectors(up, to.copy(from).sub(aimAt.position).normalize());
    beam.current.quaternion.copy(q);
    // a bright patch of light on the ground round the one in the beam
    pool.current.visible = true;
    pool.current.position.set(aimAt.position.x, 0.03, aimAt.position.z);
  });
  return (
    <>
      <primitive object={aimAt} />
      <spotLight ref={light} color="#fff1c4" intensity={90} distance={10} angle={0.22} penumbra={0.45} decay={1.2} />
      <mesh ref={pool} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <circleGeometry args={[0.6, 32]} />
        <meshBasicMaterial map={glow()} color="#fff0b0" transparent opacity={0.55} depthWrite={false} blending={AdditiveBlending} />
      </mesh>
      <mesh ref={beam} raycast={() => null}>
        <cylinderGeometry args={[0.03, 0.42, 1, 20, 1, true]} />
        <meshBasicMaterial color="#fff3c0" transparent opacity={0.22} depthWrite={false} blending={AdditiveBlending} side={2} />
      </mesh>
    </>
  );
}

// Fireworks over the houses for the champion.
const BURSTS = 5, SPARKS = 48;
const COLORS = ['#ffd23f', '#ff5a5a', '#5ad1ff', '#9dff7a', '#ff9de0'].map((c) => new Color(c));
export function Fireworks({ radius }) {
  const points = useRef();
  const event = useStory((s) => s.event);
  const data = useMemo(() => {
    const dirs = [];
    for (let i = 0; i < BURSTS * SPARKS; i++) {
      const z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - z * z);
      dirs.push([r * Math.cos(a), z, r * Math.sin(a), 0.75 + Math.random() * 0.5]);
    }
    const colors = new Float32Array(BURSTS * SPARKS * 3);
    for (let i = 0; i < BURSTS * SPARKS; i++) COLORS[Math.floor(i / SPARKS) % COLORS.length].toArray(colors, i * 3);
    return { dirs, colors, positions: new Float32Array(BURSTS * SPARKS * 3), popped: new Set() };
  }, []);
  useFrame(() => {
    const age = event?.type === 'fireworks' ? (performance.now() - event.at) / 1000 : 99;
    const pts = points.current;
    pts.visible = age < 14;
    if (!pts.visible) { data.popped.clear(); return; }
    const pos = pts.geometry.attributes.position;
    for (let b = 0; b < BURSTS; b++) {
      // each burst goes off again and again, out of step with the others
      const t = (age - b * 0.9) % 3.2;
      const cx = (b - 2) * 2.6, cy = 7 + (b % 2) * 1.6, cz = -(radius + 7) - (b % 3);
      const key = `${b}-${Math.floor((age - b * 0.9) / 3.2)}`;
      if (t >= 0 && t < 0.1 && age < 12 && !data.popped.has(key)) { data.popped.add(key); sfx.boom(); }
      for (let i = 0; i < SPARKS; i++) {
        const n = b * SPARKS + i;
        const [dx, dy, dz, sp] = data.dirs[n];
        const live = t > 0.6 && t < 2.6 && age < 13;
        const u = t - 0.6;
        if (!live) {
          // the rising shell, all sparks together
          const rise = Math.min(1, Math.max(0, t / 0.6));
          pos.setXYZ(n, cx, cy - 6 * (1 - rise), t < 0 || t > 0.6 ? -999 : cz);
          continue;
        }
        pos.setXYZ(n, cx + dx * u * 2.4 * sp, cy + dy * u * 2.4 * sp - u * u * 0.9, cz + dz * u * 2.4 * sp);
      }
    }
    pos.needsUpdate = true;
  });
  return (
    <points ref={points} visible={false} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data.positions, 3]} />
        <bufferAttribute attach="attributes-color" args={[data.colors, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.32} map={glow()} vertexColors transparent depthWrite={false} blending={AdditiveBlending} fog={false} />
    </points>
  );
}
