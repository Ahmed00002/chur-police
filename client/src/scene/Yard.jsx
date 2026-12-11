import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, CanvasTexture, Color } from 'three';
import { earth, grass, woven } from './textures.js';
import { Banana, ClothesLine, Fence, GrassTufts, Haystack, House, Model, Pot, TubeWell } from './Props.jsx';
import { polar } from './layout.js';

const HAZE = '#e8b98a';

const SKY_VERTEX = `
  varying float h;
  void main() {
    h = normalize(position).y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const SKY_FRAGMENT = `
  uniform vec3 top;
  uniform vec3 mid;
  uniform vec3 low;
  varying float h;
  void main() {
    gl_FragColor = vec4(mix(mix(low, mid, smoothstep(0.0, 0.18, h)), top, smoothstep(0.15, 0.7, h)), 1.0);
    #include <colorspace_fragment>
  }
`;

function Sky() {
  const uniforms = useMemo(() => ({
    top: { value: new Color('#4f7fb8') }, mid: { value: new Color('#a9c4d8') }, low: { value: new Color(HAZE) },
  }), []);
  return (
    <mesh>
      <sphereGeometry args={[70, 24, 16]} />
      <shaderMaterial
        side={BackSide}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={SKY_VERTEX}
        fragmentShader={SKY_FRAGMENT}
      />
    </mesh>
  );
}

// Ragged soft edge so the beaten earth fades into the grass.
function useEdgeMask() {
  return useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, 512, 512);
    g.filter = 'blur(9px)';
    g.fillStyle = '#fff';
    g.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      const r = 222 + Math.sin(a * 7) * 9 + Math.sin(a * 13 + 2) * 7 + Math.sin(a * 29) * 4;
      g.lineTo(256 + Math.cos(a) * r, 256 + Math.sin(a) * r);
    }
    g.fill();
    return new CanvasTexture(c);
  }, []);
}

function Lantern() {
  const light = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (light.current) light.current.intensity = 2.5 + Math.sin(t * 11) * 0.25 + Math.sin(t * 23) * 0.2;
  });
  const metal = <meshStandardMaterial color="#3d3a36" metalness={0.7} roughness={0.4} />;
  return (
    <group>
      <mesh castShadow position={[0, 0.08, 0]}><cylinderGeometry args={[0.14, 0.17, 0.12, 12]} />{metal}</mesh>
      <mesh position={[0, 0.28, 0]}><sphereGeometry args={[0.12, 14, 12]} /><meshStandardMaterial color="#ffe3a3" emissive="#ffab33" emissiveIntensity={1.6} transparent opacity={0.92} /></mesh>
      <mesh castShadow position={[0, 0.43, 0]}><cylinderGeometry args={[0.05, 0.11, 0.09, 12]} />{metal}</mesh>
      <mesh position={[0, 0.5, 0]}><torusGeometry args={[0.09, 0.01, 6, 16]} />{metal}</mesh>
      <pointLight ref={light} position={[0, 0.45, 0]} color="#ffb04a" distance={5} decay={1.5} />
    </group>
  );
}

export default function Yard({ radius }) {
  const mask = useEdgeMask();
  const R = radius;
  const yard = R + 2.6;
  const back = -(R + 4.2);
  return (
    <group>
      <fog attach="fog" args={[HAZE, 22, 62]} />
      <Sky />
      <hemisphereLight args={['#cfe2ff', '#7a5a36', 1.25]} />
      <directionalLight
        position={[-9, 9, 6]} color="#ffd9a0" intensity={2.4} castShadow
        shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.03}
        shadow-camera-left={-13} shadow-camera-right={13} shadow-camera-top={13} shadow-camera-bottom={-13}
      />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <circleGeometry args={[65, 48]} /><meshStandardMaterial map={grass()} roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[yard * 2.25, yard * 2.25]} />
        <meshStandardMaterial map={earth()} alphaMap={mask} transparent roughness={1} />
      </mesh>
      {/* the pati they sit around */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} receiveShadow>
        <circleGeometry args={[1.35, 40]} /><meshStandardMaterial map={woven()} roughness={0.9} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 0]} receiveShadow>
        <ringGeometry args={[1.27, 1.36, 40]} /><meshStandardMaterial color="#8d3b2a" roughness={1} />
      </mesh>
      <Lantern />
      <GrassTufts inner={yard + 0.15} outer={yard + 9} />

      <House position={[-(R + 2.4), 0, back - 1.2]} rotation={0.45} />
      <House position={[R + 2.7, 0, back - 1.8]} rotation={-0.5} width={3.2} wall="#e9d3b0" />
      <House position={[-(R + 6), 0, -0.5]} rotation={1.45} width={3} />
      <Haystack position={[R + 3.4, 0, -1.4]} />
      <TubeWell position={[R + 2.1, 0, 1.2]} rotation={-1.2} />
      <Pot position={[R + 2.65, 0, 1.75]} />
      <Pot position={[-(R + 2.3), 0, -2.3]} />
      <Pot position={[-(R + 1.85), 0, -2.75]} scale={0.75} />
      <ClothesLine position={[-(R + 3.4), 0, 2]} rotation={1.2} />

      {/* fence with a gate at the back */}
      <Fence from={[-(R + 7), back]} to={[-1.3, back]} />
      <Fence from={[1.3, back]} to={[R + 7, back]} />
      <Fence from={[R + 7, back]} to={[R + 5.5, 3]} />
      <Fence from={[-(R + 7), back]} to={[-(R + 5.5), 3]} />

      <Banana position={[-2.4, 0, back - 0.9]} />
      <Banana position={[-3.2, 0, back - 1.5]} scale={0.8} turn={1} />
      <Banana position={[2.5, 0, back - 1]} scale={0.95} turn={2} />
      <Banana position={[R + 4.3, 0, -3]} scale={0.9} turn={4} />

      <Model name="tree_palm" height={6.5} position={[-(R + 1.2), 0, back - 5]} />
      <Model name="tree_palm" height={5.4} position={[R + 5.4, 0, back - 2]} rotation={[0, 2, 0]} />
      <Model name="tree_oak" height={5} position={[3.6, 0, back - 6]} />
      <Model name="tree_fat" height={4.2} position={[-4.5, 0, back - 7]} />
      <Model name="tree_oak" height={4.6} position={[-(R + 8), 0, back + 1]} rotation={[0, 1, 0]} />
      <Model name="tree_fat" height={4} position={[R + 8.5, 0, -2]} />
      {Array.from({ length: 22 }, (_, i) => (
        <Model key={i} name={i % 3 ? 'tree_dark' : 'tree_oak'} height={2.8 + (i % 4) * 0.5}
          position={[-31 + i * 2.9 + (i % 2), 0, back - 12 - (i % 3) * 3]} rotation={[0, i, 0]} />
      ))}
      {[[-(R + 3), 3.6], [R + 3.2, 3], [-(R + 4.6), -3.6], [R + 1.6, back + 0.7], [-(R + 1.4), back + 0.6]].map(([x, z], i) => (
        <Model key={i} name={i % 2 ? 'bush_large' : 'bush'} height={0.55 + (i % 3) * 0.12} position={[x, 0, z]} />
      ))}
      {Array.from({ length: 14 }, (_, i) => {
        const p = polar(0.9 + i * 0.36, yard + 0.55 + (i % 3) * 0.3);
        return <Model key={i} name={i % 4 === 0 ? 'rock_small' : 'flower_red'} height={i % 4 === 0 ? 0.18 : 0.32} position={p} />;
      })}
      <Model name="log" height={0.35} position={[R + 2.4, 0, 3]} rotation={[0, 0.7, 0]} />
      <Model name="stump" height={0.4} position={[-(R + 2.2), 0, 3.2]} />
    </group>
  );
}
