import { useLayoutEffect, useMemo, useRef } from 'react';
import { useGLTF } from '@react-three/drei';
import { Box3, DoubleSide, Object3D, Color, Vector2 } from 'three';
import { bamboo, mud, plaster, straw, tin, wood } from './textures.js';

const NATURAL = { leafsGreen: '#4c7a2c', leafsDark: '#355e27', leafsFall: '#8a8b30', grass: '#5c8a30', woodBark: '#6b4a30', woodBarkDark: '#533826' };

const Tex = ({ map, color = '#fff', bump = 1, ...rest }) => <meshStandardMaterial map={map} bumpMap={map} bumpScale={bump} color={color} roughness={0.95} {...rest} />;
const Plain = ({ c, ...rest }) => <meshStandardMaterial color={c} roughness={0.9} {...rest} />;

// A downloaded model scaled to a wanted height, standing on the ground.
export function Model({ name, height, ...props }) {
  const { scene } = useGLTF(`/models/${name}.glb`);
  const { object, scale, lift } = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      for (const m of [o.material].flat()) {
        m.metalness = 0;
        m.roughness = 0.95;
        if (NATURAL[m.name]) m.color.set(NATURAL[m.name]);
      }
    });
    const box = new Box3().setFromObject(copy);
    const s = height / (box.max.y - box.min.y);
    return { object: copy, scale: s, lift: -box.min.y * s };
  }, [scene, height]);
  return (
    <group {...props}>
      <primitive object={object} scale={scale} position-y={lift} />
    </group>
  );
}

const Box = ({ size, children, ...p }) => (
  <mesh castShadow receiveShadow {...p}><boxGeometry args={size} />{children}</mesh>
);
const Pole = ({ r = 0.06, h, map = wood(), ...p }) => (
  <mesh castShadow {...p}><cylinderGeometry args={[r, r, h, 8]} /><Tex map={map} /></mesh>
);

// Village house: raised earth base, tin gable roof, front veranda.
export function House({ position, rotation = 0, width = 3.6, wall = '#fff' }) {
  const d = 2.4;
  const pitch = 0.55;
  const slope = (d / 2 + 0.35) / Math.cos(pitch);
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <Box size={[width + 0.5, 0.3, d + 1.3]} position={[0, 0.15, 0.35]}><Tex map={mud()} color="#c9b29a" /></Box>
      <Box size={[width, 1.7, d]} position={[0, 1.15, 0]}><Tex map={plaster()} color={wall} bump={2} /></Box>
      {[-1, 1].map((side) => (
        <Box key={side} size={[width + 0.5, 0.06, slope]} position={[0, 2.0 + (Math.sin(pitch) * slope) / 2, (side * Math.cos(pitch) * slope) / 2]} rotation={[side * pitch, 0, 0]}>
          <Tex map={tin()} metalness={0.35} roughness={0.55} />
        </Box>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[(side * width) / 2, 2.0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[d / 2 + 0.02, 3, Math.PI / 2 - Math.PI * 0.5, Math.PI * 2]} />
          <Tex map={mud()} color={wall} side={DoubleSide} />
        </mesh>
      ))}
      <Box size={[0.7, 1.25, 0.06]} position={[0, 0.93, d / 2 + 0.02]}><Tex map={wood()} /></Box>
      {[-1, 1].map((side) => (
        <group key={side} position={[side * width * 0.3, 1.25, d / 2 + 0.02]}>
          <Box size={[0.6, 0.55, 0.05]}><Plain c="#2b1a0e" emissive="#ffa040" emissiveIntensity={1.1} /></Box>
          {[-0.15, 0, 0.15].map((x) => <Box key={x} size={[0.04, 0.55, 0.08]} position={[x, 0, 0]}><Tex map={wood()} /></Box>)}
        </group>
      ))}
      <Box size={[width + 0.3, 0.05, 1.05]} position={[0, 1.92, d / 2 + 0.5]} rotation={[0.22, 0, 0]}><Tex map={tin()} metalness={0.35} roughness={0.55} /></Box>
      {[-1, 1].map((side) => <Pole key={side} h={1.55} position={[(side * width) / 2, 1.05, d / 2 + 0.9]} />)}
    </group>
  );
}

export function Haystack({ position, scale = 1 }) {
  const profile = useMemo(() => [[0.02, 2.2], [0.35, 1.9], [0.75, 1.45], [1.0, 0.9], [0.98, 0.35], [0.8, 0]].reverse().map(([x, y]) => new Vector2(x, y)), []);
  return (
    <group position={position} scale={scale}>
      <mesh castShadow receiveShadow><latheGeometry args={[profile, 18]} /><Tex map={straw()} flatShading /></mesh>
      <Pole r={0.05} h={0.7} position={[0, 2.4, 0]} />
    </group>
  );
}

export function Banana({ position, scale = 1, turn = 0 }) {
  return (
    <group position={position} scale={scale} rotation={[0, turn, 0]}>
      <mesh castShadow position={[0, 0.75, 0]}><cylinderGeometry args={[0.07, 0.13, 1.5, 8]} /><Plain c="#7f9444" /></mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <group key={i} position={[0, 1.4 + (i % 3) * 0.12, 0]} rotation={[0, i * 1.1, 0]}>
          <mesh castShadow position={[0.38, 0.26, 0]} rotation={[0, 0, 0.6]} scale={[1, 0.04, 0.34]}><sphereGeometry args={[0.52, 10, 6]} /><Plain c={i % 2 ? '#4f8a34' : '#63a03e'} /></mesh>
          <mesh castShadow position={[1.03, 0.4, 0]} rotation={[0, 0, -0.25]} scale={[1, 0.04, 0.27]}><sphereGeometry args={[0.4, 10, 6]} /><Plain c={i % 2 ? '#4f8a34' : '#63a03e'} /></mesh>
        </group>
      ))}
    </group>
  );
}

export function TubeWell({ position, rotation = 0 }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      <mesh receiveShadow position={[0, 0.05, 0.1]}><cylinderGeometry args={[0.65, 0.7, 0.1, 20]} /><Plain c="#8b8680" /></mesh>
      <mesh castShadow position={[0, 0.55, 0]}><cylinderGeometry args={[0.07, 0.07, 0.9, 10]} /><Plain c="#2f5d46" metalness={0.5} /></mesh>
      <mesh castShadow position={[0, 1.08, 0]}><cylinderGeometry args={[0.14, 0.12, 0.3, 10]} /><Plain c="#2f5d46" metalness={0.5} /></mesh>
      <Box size={[0.07, 0.07, 0.36]} position={[0, 1.04, 0.22]}><Plain c="#2f5d46" metalness={0.5} /></Box>
      <Box size={[0.05, 0.05, 0.75]} position={[0, 1.22, -0.3]} rotation={[0.35, 0, 0]}><Plain c="#2f5d46" metalness={0.5} /></Box>
    </group>
  );
}

export function Pot({ position, scale = 1 }) {
  const profile = useMemo(() => [[0.01, 0], [0.18, 0.02], [0.3, 0.18], [0.27, 0.36], [0.13, 0.45], [0.12, 0.52], [0.17, 0.55]].map(([x, y]) => new Vector2(x, y)), []);
  return (
    <mesh castShadow receiveShadow position={position} scale={scale}>
      <latheGeometry args={[profile, 16]} /><Plain c="#a4532f" side={DoubleSide} />
    </mesh>
  );
}

// Bamboo fence from a to b.
export function Fence({ from, to }) {
  const dx = to[0] - from[0], dz = to[1] - from[1];
  const length = Math.hypot(dx, dz);
  const count = Math.max(2, Math.round(length / 0.42));
  return (
    <group>
      {Array.from({ length: count + 1 }, (_, i) => (
        <Pole key={i} r={0.045} h={0.95 + (i % 3) * 0.07} map={bamboo()} position={[from[0] + (dx * i) / count, 0.5, from[1] + (dz * i) / count]} />
      ))}
      {[0.35, 0.78].map((y) => (
        <group key={y} position={[from[0] + dx / 2, y, from[1] + dz / 2]} rotation={[0, Math.atan2(dx, dz), 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow><cylinderGeometry args={[0.032, 0.032, length, 6]} /><Tex map={bamboo()} /></mesh>
        </group>
      ))}
    </group>
  );
}

export function ClothesLine({ position, rotation = 0 }) {
  return (
    <group position={position} rotation={[0, rotation, 0]}>
      {[-1.4, 1.4].map((x) => <Pole key={x} h={1.7} map={bamboo()} position={[x, 0.85, 0]} />)}
      <mesh position={[0, 1.65, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.012, 0.012, 2.8, 5]} /><Plain c="#444" /></mesh>
      {[['#c2412d', -0.8, 0.6], ['#e0a526', -0.05, 0.5], ['#2f6f8f', 0.75, 0.65]].map(([c, x, w]) => (
        <mesh key={c} castShadow position={[x, 1.23, 0]}><planeGeometry args={[w, 0.85]} /><Plain c={c} side={DoubleSide} /></mesh>
      ))}
    </group>
  );
}

// Thousands of blades drawn in one call.
export function GrassTufts({ inner, outer, count = 900 }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const o = new Object3D(), color = new Color();
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996, r = inner + (outer - inner) * Math.sqrt(((i * 0.6180339) % 1));
      const h = 0.12 + ((i * 0.37) % 1) * 0.2;
      o.position.set(Math.sin(a) * r, h / 2, Math.cos(a) * r);
      o.rotation.set(((i * 0.71) % 1) * 0.5 - 0.25, a * 3, ((i * 0.43) % 1) * 0.5 - 0.25);
      o.scale.set(1, h, 1);
      o.updateMatrix();
      ref.current.setMatrixAt(i, o.matrix);
      ref.current.setColorAt(i, color.setHSL(0.22 + ((i * 0.13) % 1) * 0.06, 0.5, 0.24 + ((i * 0.29) % 1) * 0.16));
    }
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.instanceColor.needsUpdate = true;
  }, [inner, outer, count]);
  return (
    <instancedMesh ref={ref} args={[null, null, count]}>
      <coneGeometry args={[0.07, 1, 3]} /><meshStandardMaterial roughness={1} />
    </instancedMesh>
  );
}
