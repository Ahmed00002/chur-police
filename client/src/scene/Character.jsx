import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, useGLTF } from '@react-three/drei';
import { AnimationMixer, LoopOnce, MathUtils, Quaternion, Vector2, Vector3 } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ROLE, num } from '../text.js';
import { polar } from './layout.js';
import { bamboo } from './textures.js';

const URL = '/models/worker.glb';
useGLTF.preload(URL);

const SCALE = 0.38;
const SHIRTS = ['#b8433f', '#2f6ea8', '#3f8a57', '#d09328', '#7a4f9e', '#238d89', '#c15a7c', '#5663a8', '#c96b2c', '#6d8a2f'];
const LOWERS = ['#3d4a6b', '#5a4334', '#2f3f3a', '#4a3f55', '#6b5a3a', '#34495e', '#55402f', '#3a3a44', '#4b5320', '#5c3a3a'];
const SKINS = ['#b7774e', '#a4663f', '#c98d63', '#93583a'];
const UNIFORM = {
  police: { Shirt: '#9a8a55', Pants: '#85753f', Socks: '#1c1a14' },
  daroga: { Shirt: '#5c5330', Pants: '#3f3820', Socks: '#141209' },
  chur: { Shirt: '#2b2b30', Pants: '#1d1d22' },
};

// Where each character is right now; the camera and the effects read this.
export const spots = new Map();

const Mat = ({ c, ...rest }) => <meshStandardMaterial color={c} roughness={0.8} {...rest} />;

function Stool() {
  const profile = useMemo(() => [[0.19, 0], [0.13, 0.17], [0.19, 0.33], [0.001, 0.335]].map(([x, y]) => new Vector2(x, y)), []);
  return <mesh castShadow receiveShadow position={[0, 0, -0.22]}><latheGeometry args={[profile, 14]} /><meshStandardMaterial map={bamboo()} /></mesh>;
}

// Offsets are in metres from the head bone, in the character's own facing.
function Headwear({ role }) {
  if (role === 'police' || role === 'daroga') {
    const cloth = role === 'police' ? '#8b7a45' : '#3f3820';
    return (
      <group position={[0, 0.2, 0.01]}>
        <mesh castShadow><cylinderGeometry args={[0.145, 0.13, 0.09, 16]} /><Mat c={cloth} /></mesh>
        <mesh position={[0, -0.04, 0.12]} rotation={[0.2, 0, 0]}><boxGeometry args={[0.19, 0.018, 0.1]} /><Mat c="#14110c" /></mesh>
        <mesh position={[0, -0.025, 0]}><cylinderGeometry args={[0.134, 0.134, 0.028, 16]} /><Mat c={role === 'daroga' ? '#d9ac2f' : '#a62c22'} /></mesh>
        <mesh position={[0, 0.01, 0.14]}><sphereGeometry args={[0.025, 8, 8]} /><Mat c="#f1c340" metalness={0.8} /></mesh>
      </group>
    );
  }
  if (role === 'chur') {
    return (
      <group position={[0, 0.105, 0.015]}>
        {[-0.045, 0.045].map((x) => <mesh key={x} position={[x, 0, 0.128]}><sphereGeometry args={[0.013, 8, 8]} /><meshBasicMaterial color="#fff" /></mesh>)}
        <mesh><cylinderGeometry args={[0.128, 0.128, 0.055, 18, 1, true]} /><Mat c="#08080a" side={2} /></mesh>
        <mesh position={[0, 0, -0.012]}><sphereGeometry args={[0.135, 14, 8, 0, 7, 0, 1.45]} /><Mat c="#1b1b20" /></mesh>
      </group>
    );
  }
  if (role === 'dakait') {
    return (
      <group>
        <mesh position={[0, 0.175, -0.005]}><cylinderGeometry args={[0.132, 0.132, 0.055, 18]} /><Mat c="#a81d16" /></mesh>
        <mesh position={[0.03, 0.145, -0.16]} rotation={[0.5, 0, -0.3]}><boxGeometry args={[0.04, 0.15, 0.015]} /><Mat c="#a81d16" /></mesh>
        <mesh position={[0, 0.055, 0.125]}><boxGeometry args={[0.11, 0.024, 0.025]} /><Mat c="#0c0806" /></mesh>
      </group>
    );
  }
  if (role === 'citizen') {
    // gamcha round the neck
    return (
      <group position={[0, -0.07, -0.005]}>
        <mesh rotation={[Math.PI / 2 - 0.25, 0, 0]}><torusGeometry args={[0.105, 0.032, 8, 18]} /><Mat c="#c93e30" /></mesh>
        <mesh position={[0.07, -0.17, 0.12]} rotation={[-0.12, 0, 0.08]}><boxGeometry args={[0.07, 0.3, 0.018]} /><Mat c="#c93e30" /></mesh>
        <mesh position={[0.07, -0.29, 0.132]} rotation={[-0.12, 0, 0.08]}><boxGeometry args={[0.072, 0.03, 0.02]} /><Mat c="#f2ead8" /></mesh>
      </group>
    );
  }
  return null;
}

const a = new Vector3(), b = new Vector3(), dir = new Vector3();
const turnQ = new Quaternion(), parentQ = new Quaternion(), boneQ = new Quaternion(), rootQ = new Quaternion();

// Swing a bone so that it points along `target` (world space), blended by `weight`.
function aim(bone, child, target, weight) {
  bone.updateWorldMatrix(true, true);
  bone.getWorldPosition(a);
  child.getWorldPosition(b);
  turnQ.setFromUnitVectors(b.sub(a).normalize(), target);
  bone.getWorldQuaternion(boneQ);
  turnQ.multiply(boneQ);
  bone.parent.getWorldQuaternion(parentQ).invert();
  bone.quaternion.slerp(parentQ.multiply(turnQ), weight);
}

export default function Character({ player, seat, angle, radius, pose, suspect, onPick, isMe, noStool, drive, hideName }) {
  const gltf = useGLTF(URL);
  const rig = useMemo(() => {
    const model = clone(gltf.scene);
    const materials = {};
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.frustumCulled = false;
      o.raycast = () => null;
      const list = [o.material].flat().map((m) => {
        materials[m.name] ??= Object.assign(m.clone(), { metalness: 0, roughness: 0.85 });
        return materials[m.name];
      });
      o.material = list.length > 1 ? list : list[0];
    });
    model.updateMatrixWorld(true);
    const bone = (n) => model.getObjectByName(n);
    const bones = {
      head: bone('Head'), upperL: bone('UpperArmL'), lowerL: bone('LowerArmL'), handL: bone('PalmL'),
      upperR: bone('UpperArmR'), lowerR: bone('LowerArmR'), handR: bone('PalmR'),
      legR: bone('UpperLegR'), shinR: bone('LowerLegR'), footR: bone('FootR'),
    };
    const restHead = bones.head.getWorldQuaternion(new Quaternion()).invert();
    const mixer = new AnimationMixer(model);
    const actions = Object.fromEntries(
      ['Idle', 'Sitting', 'Run', 'Clapping', 'Punch', 'Jump', 'Death'].map((n) => [n, mixer.clipAction(gltf.animations.find((c) => c.name.endsWith(`_${n}`)))]),
    );
    return { model, materials, bones, restHead, mixer, actions };
  }, [gltf]);

  useEffect(() => {
    const colors = {
      Shirt: SHIRTS[seat % SHIRTS.length], Pants: LOWERS[seat % LOWERS.length], Socks: '#2a211a',
      Skin: SKINS[seat % SKINS.length], Hair: '#17100c', ...UNIFORM[player.role],
    };
    for (const [name, color] of Object.entries(colors)) rig.materials[name]?.color.set(color);
  }, [rig, seat, player.role]);

  const root = useRef();
  const body = useRef();
  const hat = useRef();
  const label = useRef();
  const extras = useRef({ stick: null, cuffs: null });
  const state = useRef({ clip: null, aim: 0, cuff: 0, driven: false });
  const [labelReady, setLabelReady] = useState(false);
  // Html labels mounted in the same frame as the canvas can be dropped, so wait one frame.
  useEffect(() => {
    const id = requestAnimationFrame(() => setLabelReady(true));
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => () => rig.mixer.stopAllAction(), [rig]);
  useEffect(() => () => { spots.delete(player.id); }, [player.id]);

  const { standing, cuffed, clapping } = pose;

  const play = (name) => {
    const s = state.current;
    if (s.clip === name) return;
    const next = rig.actions[name];
    next.reset();
    if (name === 'Death') { next.setLoop(LoopOnce, 1); next.clampWhenFinished = true; }
    next.play();
    if (s.clip) rig.actions[s.clip].crossFadeTo(next, name === 'Run' ? 0.2 : 0.45);
    else next.time = (seat * 1.3) % next.getClip().duration;
    s.clip = name;
  };

  useFrame((_, delta) => {
    const g = root.current;
    if (!g) return;
    const s = state.current;
    const dt = Math.min(delta, 0.1);
    const k = 1 - Math.exp(-dt * 7);
    const act = drive?.() ?? null;
    const [x, , z] = polar(angle, radius);

    if (act) {
      s.driven = true;
      g.position.set(act.x, act.y, act.z);
      g.visible = act.visible;
      const turn = Math.atan2(Math.sin(act.face - g.rotation.y), Math.cos(act.face - g.rotation.y));
      g.rotation.y += turn * (1 - Math.exp(-dt * 14));
      body.current.rotation.set(0, act.spin, act.tilt);
      play(act.clip);
      // everyone punches slightly out of step
      if (act.clip === 'Punch' && s.beat !== act.beat) { s.beat = act.beat; rig.actions.Punch.time += act.beat; }
    } else {
      if (s.driven) {
        // back to the seat after the scene
        s.driven = false;
        g.visible = true;
        g.position.set(x, 0, z);
        g.rotation.y = angle + Math.PI;
        body.current.rotation.set(0, 0, 0);
      }
      g.position.x = MathUtils.lerp(g.position.x, x, k);
      g.position.z = MathUtils.lerp(g.position.z, z, k);
      const turn = Math.atan2(Math.sin(angle + Math.PI - g.rotation.y), Math.cos(angle + Math.PI - g.rotation.y));
      g.rotation.y += turn * (1 - Math.exp(-dt * 6));
      play(clapping ? 'Clapping' : standing ? 'Idle' : 'Sitting');
    }

    rig.mixer.update(dt);

    // extra arm and leg poses are laid over the animation
    const arms = act?.arms ?? (cuffed && (!act || act.down) ? 'cuffs' : null);
    if (arms) s.arms = arms;
    s.aim = MathUtils.lerp(s.aim, arms ? 1 : 0, k);
    const kick = act?.kick ?? 0;
    if (s.aim > 0.01 || kick > 0.01) {
      g.updateWorldMatrix(true, true);
      body.current.getWorldQuaternion(rootQ);
      const { upperL, lowerL, handL, upperR, lowerR, handR, legR, shinR, footR } = rig.bones;
      const towards = (bone, child, px, py, pz, w) => aim(bone, child, dir.set(px, py, pz).normalize().applyQuaternion(rootQ), w);
      if (s.aim > 0.01 && s.arms === 'point') {
        towards(upperR, lowerR, 0, -0.04, 1, s.aim);
        towards(lowerR, handR, 0, -0.04, 1, s.aim);
      } else if (s.aim > 0.01) {
        const flap = Math.sin(performance.now() / 90) * 0.35;
        for (const [upper, lower, hand, side] of [[upperL, lowerL, handL, 1], [upperR, lowerR, handR, -1]]) {
          if (s.arms === 'cuffs') {
            towards(upper, lower, -side * 0.1, -0.9, 0.42, s.aim);
            towards(lower, hand, -side * 0.55, -0.15, 0.82, s.aim);
          } else if (s.arms === 'cover') {
            towards(upper, lower, side * 0.45, 0.55, 0.7, s.aim);
            towards(lower, hand, -side * 0.75, 0.65, -0.1, s.aim);
          } else if (s.arms === 'wave') {
            towards(upper, lower, side * 0.8, 0.6, 0.1, s.aim);
            towards(lower, hand, side * (0.2 + flap), 1, 0.1, s.aim);
          }
        }
      }
      if (kick > 0.01) {
        towards(legR, shinR, 0, -1 + kick * 0.95, kick, kick);
        towards(shinR, footR, 0, -1 + kick * 0.9, kick, kick);
      }
    }

    const spot = spots.get(player.id) ?? { at: new Vector3(), head: new Vector3() };
    spots.set(player.id, spot);
    spot.at.copy(g.position);

    // keep the cap, mask or gamcha on the head bone
    g.updateWorldMatrix(true, true);
    body.current.getWorldQuaternion(rootQ).invert();
    const head = rig.bones.head;
    head.getWorldPosition(a);
    spot.head.copy(a);
    body.current.worldToLocal(a);
    hat.current.position.copy(a);
    // how far the head has turned from its rest pose, expressed in the character's own frame
    head.getWorldQuaternion(boneQ).multiply(rig.restHead);
    hat.current.quaternion.copy(rootQ.multiply(boneQ));

    if (label.current) label.current.position.copy(g.worldToLocal(b.copy(spot.head))).y += 0.45;
    const { stick, cuffs } = extras.current;
    if (cuffs) cuffs.visible = s.arms === 'cuffs' && s.aim > 0.5;
    if (stick) { rig.bones.handL.getWorldPosition(b); stick.position.copy(body.current.worldToLocal(b)); }
    if (cuffs) {
      [rig.bones.handL, rig.bones.handR].forEach((hand, i) => {
        hand.getWorldPosition(b);
        cuffs.children[i]?.position.copy(body.current.worldToLocal(b));
      });
    }
  });

  return (
    <group>
      <group position={polar(angle, radius)} rotation={[0, angle + Math.PI, 0]}>
        {!noStool && <Stool />}
        {suspect && (
          <>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
              <ringGeometry args={[0.55, 0.68, 40]} /><meshBasicMaterial color="#ffe14d" transparent opacity={0.9} />
            </mesh>
            <mesh position={[0, 1.5, 0]} raycast={() => null}>
              <cylinderGeometry args={[0.2, 0.62, 3, 24, 1, true]} />
              <meshBasicMaterial color="#fff3b0" transparent opacity={0.16} depthWrite={false} />
            </mesh>
          </>
        )}
        {onPick && (
          <mesh position={[0, 0.9, 0]} visible={false} onClick={(e) => { e.stopPropagation(); onPick(); }}>
            <cylinderGeometry args={[0.6, 0.6, 1.8, 8]} />
          </mesh>
        )}
      </group>

      <group ref={root} position={polar(angle, radius)} rotation={[0, angle + Math.PI, 0]}>
        <group ref={body}>
        <primitive object={rig.model} scale={SCALE} />
        <group ref={hat}><Headwear role={player.role} /></group>
        {player.role === 'daroga' && (
          <mesh castShadow ref={(m) => { extras.current.stick = m; }}><cylinderGeometry args={[0.022, 0.022, 0.8, 8]} /><Mat c="#6b4423" /></mesh>
        )}
        {(cuffed || pose.target) && (
          <group ref={(m) => { extras.current.cuffs = m; }}>
            {[0, 1].map((i) => <mesh key={i}><torusGeometry args={[0.062, 0.017, 8, 18]} /><Mat c="#d7dde6" metalness={0.9} roughness={0.25} /></mesh>)}
          </group>
        )}
        </group>
        <group ref={label}>
          {labelReady && !hideName && player.name && (!isMe || player.role || suspect) && (
            <Html center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
              <div className={`tag ${isMe ? 'me' : ''} ${suspect ? 'suspect' : ''}`}>
                <b>{player.name}{!player.connected && ' 📶'}</b>
                <span>{player.role ? ROLE[player.role] : `${num(player.total)} পয়েন্ট`}</span>
              </div>
            </Html>
          )}
        </group>
      </group>
    </group>
  );
}
