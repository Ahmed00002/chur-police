import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, useGLTF } from '@react-three/drei';
import { AnimationMixer, Color, LoopOnce, MathUtils, Quaternion, Vector3 } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ROLE, num } from '../text.js';
import { gestureOf, useStory } from '../story.js';
import { polar } from './layout.js';
import { blob, wood } from './textures.js';
import { dress, KIND } from './fabric.js';

const URL = '/models/worker.glb';
useGLTF.preload(URL);

const SCALE = 0.38;
const SHIRTS = ['#b8433f', '#2f6ea8', '#3f8a57', '#d09328', '#7a4f9e', '#238d89', '#c15a7c', '#5663a8', '#c96b2c', '#6d8a2f'];
const SHIRT_KINDS = ['check', 'plain', 'stripe', 'check', 'plain', 'stripe', 'check', 'stripe', 'plain', 'check'];
const LOWERS = ['#3d4a6b', '#5a4334', '#2f3f3a', '#4a3f55', '#6b5a3a', '#34495e', '#55402f', '#3a3a44', '#4b5320', '#5c3a3a'];
const LUNGIS = [['#2d4f8a', '#1b2d55'], ['#7a2b2b', '#3e1414'], ['#2f6b4a', '#173a26'], ['#5a3d7a', '#2d1d40'], ['#8a6a2d', '#4a3612']];
const SKINS = ['#b7774e', '#a4663f', '#c98d63', '#93583a'];
const CREAM = '#f1e7d0';
const UNIFORM = {
  police: { Shirt: ['#9a8a55', 'khaki'], Pants: ['#85753f', 'khaki'], Socks: ['#1c1a14'] },
  daroga: { Shirt: ['#5c5330', 'khaki'], Pants: ['#3f3820', 'khaki'], Socks: ['#141209'] },
  chur: { Shirt: ['#26262c', 'stripe', '#d6d6d6'], Pants: ['#1d1d22', 'plain'] },
};

// The model's Sitting clip starts and ends standing (it sits down, then gets up), so looping
// it made everyone stand up for a moment every 8 seconds. It is held still on its seated pose.
const SEATED_AT = 2;
const clips = new WeakMap();
function clipsOf(gltf) {
  if (!clips.has(gltf)) {
    const find = (n) => gltf.animations.find((c) => c.name.endsWith(`_${n}`));
    clips.set(gltf, Object.fromEntries(['Idle', 'Sitting', 'Run', 'Walk', 'Clapping', 'Punch', 'Jump', 'Death'].map((n) => [n, find(n)])));
  }
  return clips.get(gltf);
}

// Where each character is right now; the camera and the effects read this.
export const spots = new Map();

const Mat = ({ c, ...rest }) => <meshStandardMaterial color={c} roughness={0.8} {...rest} />;

// The low wooden seat every child sits on.
export function Pira({ ghost = false }) {
  const map = wood();
  const m = <meshStandardMaterial map={map} bumpMap={map} bumpScale={1.5} color={ghost ? '#c9b8a0' : '#e8c9a0'} roughness={0.75} transparent={ghost} opacity={ghost ? 0.55 : 1} />;
  return (
    <group position={[0, 0, -0.22]}>
      <mesh castShadow receiveShadow position={[0, 0.305, 0]}><boxGeometry args={[0.46, 0.05, 0.36]} />{m}</mesh>
      {[-1, 1].map((x) => (
        <mesh key={x} castShadow receiveShadow position={[x * 0.18, 0.14, 0]}><boxGeometry args={[0.05, 0.28, 0.32]} />{m}</mesh>
      ))}
      {/* the carved front board */}
      <mesh castShadow position={[0, 0.235, 0.16]}><boxGeometry args={[0.34, 0.09, 0.025]} />{m}</mesh>
      <mesh position={[0, 0.235, 0.174]}><torusGeometry args={[0.03, 0.008, 6, 14]} /><Mat c="#4a2e16" /></mesh>
    </group>
  );
}

// Offsets are in metres from the head bone, in the character's own facing.
function Headwear({ role }) {
  if (role === 'police' || role === 'daroga') {
    const cloth = role === 'police' ? '#8b7a45' : '#3f3820';
    return (
      <group position={[0, 0.2, 0.01]}>
        <mesh castShadow><cylinderGeometry args={[0.145, 0.13, 0.09, 16]} /><Mat c={cloth} /></mesh>
        <mesh position={[0, -0.04, 0.12]} rotation={[0.2, 0, 0]}><boxGeometry args={[0.19, 0.018, 0.1]} /><Mat c="#14110c" roughness={0.35} /></mesh>
        <mesh position={[0, -0.025, 0]}><cylinderGeometry args={[0.134, 0.134, 0.028, 16]} /><Mat c={role === 'daroga' ? '#d9ac2f' : '#a62c22'} /></mesh>
        <mesh position={[0, 0.01, 0.14]}><sphereGeometry args={[0.025, 8, 8]} /><Mat c="#f1c340" metalness={0.8} roughness={0.3} /></mesh>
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

// Eyebrows for everyone, a moustache for some; police and daroga always have one.
function Face({ seat, role }) {
  const hair = '#1a110b';
  const big = role === 'police' || role === 'daroga';
  const style = big ? 2 : seat % 3 === 0 ? 1 : seat % 4 === 1 ? 3 : 0;
  return (
    <group>
      {[-1, 1].map((x) => (
        <mesh key={x} position={[x * 0.047, 0.142, 0.122]} rotation={[0.25, 0, x * -0.18]}>
          <boxGeometry args={[0.05, 0.012, 0.012]} /><Mat c={hair} />
        </mesh>
      ))}
      {style === 1 && (
        <mesh position={[0, 0.058, 0.128]} rotation={[0.2, 0, 0]}><boxGeometry args={[0.08, 0.016, 0.016]} /><Mat c={hair} /></mesh>
      )}
      {style === 2 && [-1, 1].map((x) => (
        <group key={x} position={[x * 0.03, 0.058, 0.13]} rotation={[0.2, 0, x * 0.35]}>
          <mesh scale={[1, 0.45, 0.5]}><sphereGeometry args={[0.04, 10, 6]} /><Mat c={hair} /></mesh>
          <mesh position={[x * 0.038, 0.012, 0]} scale={[1, 0.5, 0.5]}><sphereGeometry args={[0.016, 8, 6]} /><Mat c={hair} /></mesh>
        </group>
      ))}
      {style === 3 && (
        // a little stubble beard
        <mesh position={[0, 0.0, 0.098]} scale={[1, 0.7, 0.55]}><sphereGeometry args={[0.085, 12, 8, 0, 7, 1.6, 1.4]} /><Mat c="#2a1d14" roughness={1} /></mesh>
      )}
    </group>
  );
}

function Crown() {
  return (
    <group>
      <mesh castShadow><cylinderGeometry args={[0.1, 0.09, 0.07, 10, 1, true]} /><Mat c="#f4c22b" metalness={0.85} roughness={0.25} side={2} /></mesh>
      {Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2;
        return (
          <group key={i} position={[Math.sin(a) * 0.095, 0.06, Math.cos(a) * 0.095]}>
            <mesh><coneGeometry args={[0.025, 0.06, 4]} /><Mat c="#f4c22b" metalness={0.85} roughness={0.25} /></mesh>
            <mesh position={[0, 0.036, 0]}><sphereGeometry args={[0.012, 6, 6]} /><meshStandardMaterial color={i % 2 ? '#e0313a' : '#2a8cff'} emissive={i % 2 ? '#7a0d12' : '#0a3a7a'} /></mesh>
          </group>
        );
      })}
    </group>
  );
}

function Glasses() {
  const lens = <meshStandardMaterial color="#0b0b10" metalness={0.6} roughness={0.12} />;
  return (
    <group position={[0, 0.108, 0.158]}>
      {[-1, 1].map((x) => <mesh key={x} position={[x * 0.046, 0, 0]} scale={[1, 0.75, 0.3]}><sphereGeometry args={[0.036, 12, 8]} />{lens}</mesh>)}
      <mesh><boxGeometry args={[0.04, 0.008, 0.01]} /><Mat c="#111" /></mesh>
      {[-1, 1].map((x) => <mesh key={x} position={[x * 0.085, 0.006, -0.06]}><boxGeometry args={[0.008, 0.008, 0.12]} /><Mat c="#111" /></mesh>)}
    </group>
  );
}

// `want` and `spotAt` are kept apart from a/b, which aim() overwrites
const a = new Vector3(), b = new Vector3(), dir = new Vector3(), want = new Vector3(), spotAt = new Vector3();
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

// Bow the head forward (positive) about the character's own left-right axis.
function nod(bone, angle, frame) {
  bone.updateWorldMatrix(true, false);
  turnQ.setFromAxisAngle(dir.set(1, 0, 0).applyQuaternion(frame), angle);
  bone.getWorldQuaternion(boneQ);
  turnQ.multiply(boneQ);
  bone.parent.getWorldQuaternion(parentQ).invert();
  bone.quaternion.copy(parentQ.multiply(turnQ));
}

// Arm poses as directions in the character's frame: +x is its left, +z its front.
// side is 1 for the left arm and -1 for the right one.
const ARMS = {
  cuffs: (side) => [[-side * 0.1, -0.9, 0.42], [-side * 0.55, -0.15, 0.82]],
  cover: (side) => [[side * 0.45, 0.55, 0.7], [-side * 0.75, 0.65, -0.1]],
  wave: (side, flap) => [[side * 0.8, 0.6, 0.1], [side * (0.2 + flap), 1, 0.1]],
  peek: (side) => [[side * 0.12, -0.7, 0.55], [-side * 0.35, 0.55, 0.75]],
  // the daroga holds up his lathi (left hand); the right hand stays
  raise: (side, flap) => (side === 1 ? [[0.3, 1, 0.15], [0.05, 1, 0.25 + flap * 0.3]] : null),
  // the police fix their cap with the right hand
  salute: (side) => (side === -1 ? [[-0.75, 0.25, 0.45], [0.75, 0.6, 0.2]] : null),
  point: (side) => (side === -1 ? [[0, -0.04, 1], [0, -0.04, 1]] : null),
};

export default function Character({ player, seat, angle, radius, pose, suspect, onPick, onHover, isMe, noStool, drive, hideName, size = 1 }) {
  const gltf = useGLTF(URL);
  const rig = useMemo(() => {
    const model = clone(gltf.scene);
    const materials = {};
    const looks = {};
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.frustumCulled = false;
      o.raycast = () => null;
      const list = [o.material].flat().map((m) => {
        if (!materials[m.name]) {
          materials[m.name] = Object.assign(m.clone(), { metalness: 0, roughness: m.name === 'Eyes' ? 0.2 : m.name === 'Skin' ? 0.62 : 0.88 });
          if (m.name !== 'Eyes') looks[m.name] = dress(materials[m.name]);
        }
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
    // bones the poses below bend by hand; their clean animated rotation is kept every frame
    const posed = ['head', 'upperL', 'lowerL', 'upperR', 'lowerR', 'legR', 'shinR'].map((n) => bones[n]);
    const clean = posed.map((bone) => bone.quaternion.clone());
    const mixer = new AnimationMixer(model);
    const actions = Object.fromEntries(Object.entries(clipsOf(gltf)).map(([n, clip]) => [n, mixer.clipAction(clip)]));
    return { model, materials, looks, bones, restHead, mixer, actions, posed, clean };
  }, [gltf]);

  useEffect(() => {
    const shirt = SHIRTS[seat % SHIRTS.length];
    const shirtKind = SHIRT_KINDS[seat % SHIRT_KINDS.length];
    const lungi = seat % 3 !== 1 ? LUNGIS[seat % LUNGIS.length] : null;
    const looks = {
      Shirt: [shirt, shirtKind, shirtKind === 'stripe' ? CREAM : new Color(shirt).lerp(new Color(CREAM), 0.6)],
      Pants: lungi ? [lungi[0], 'lungi', lungi[1]] : [LOWERS[seat % LOWERS.length], 'plain'],
      Socks: ['#2a211a', 'plain'],
      Skin: [SKINS[seat % SKINS.length], 'skin'],
      Hair: ['#17100c', 'hair'],
      ...UNIFORM[player.role],
    };
    for (const [name, [color, kind = 'plain', second = '#ffffff']] of Object.entries(looks)) {
      rig.materials[name]?.color.set(color);
      const u = rig.looks[name];
      if (!u) continue;
      u.uKind.value = KIND[kind];
      u.uColor2.value.set(second);
    }
  }, [rig, seat, player.role]);

  const root = useRef();
  const body = useRef();
  const hat = useRef();
  const label = useRef();
  const shadow = useRef();
  const sweat = useRef();
  const glasses = useRef();
  const crown = useRef();
  const extras = useRef({ stick: null, cuffs: null, torch: null, chit: null });
  const state = useRef({ clip: null, aim: 0, nod: 0, cuff: 0, driven: false });
  const [labelReady, setLabelReady] = useState(false);
  const said = useStory((s) => s.bubbles[player.id]);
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
    if (s.clip) rig.actions[s.clip].crossFadeTo(next, name === 'Run' || name === 'Jump' ? 0.2 : 0.45);
    else next.time = (seat * 1.3) % next.getClip().duration;
    if (name === 'Sitting') { next.time = SEATED_AT; next.timeScale = 0; }
    s.clip = name;
  };

  useFrame((_, delta) => {
    const g = root.current;
    if (!g) return;
    const s = state.current;
    const dt = Math.min(delta, 0.1);
    const k = 1 - Math.exp(-dt * 7);
    const act = drive?.() ?? null;
    const gest = act ? null : gestureOf(player.id);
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
      // the impatient ones bounce a little while waiting
      g.position.y = gest?.bounce ? Math.abs(Math.sin(performance.now() / 90)) * 0.06
        : pose.fidget && Date.now() > pose.fidget - 5000 ? Math.abs(Math.sin(performance.now() / 110 + seat)) * 0.025 : 0;
      const turn = Math.atan2(Math.sin(angle + Math.PI - g.rotation.y), Math.cos(angle + Math.PI - g.rotation.y));
      g.rotation.y += turn * (1 - Math.exp(-dt * 6));
      play(gest?.clip ?? (clapping ? 'Clapping' : standing ? 'Idle' : 'Sitting'));
    }

    // The mixer only writes a bone when its animated value changes, so a still pose (the held
    // Sitting) would keep last frame's nod and arm bends and they would pile up: heads spun round.
    // Put back the clean animated rotation first, then let the mixer and the poses work on it.
    rig.posed.forEach((bone, i) => bone.quaternion.copy(rig.clean[i]));
    rig.mixer.update(dt);
    rig.posed.forEach((bone, i) => rig.clean[i].copy(bone.quaternion));

    // extra arm and leg poses are laid over the animation
    const arms = act?.arms ?? gest?.arms ?? (cuffed && (!act || act.down) ? 'cuffs' : pose.torch ? 'point' : pose.peek ? 'peek' : null);
    if (arms) s.arms = arms;
    s.aim = MathUtils.lerp(s.aim, arms ? 1 : 0, k);
    const kick = act?.kick ?? 0;
    const bow = act ? 0 : pose.peek ? 0.5 : pose.hang ? 0.38 : 0;
    s.nod = MathUtils.lerp(s.nod, bow, k);
    g.updateWorldMatrix(true, true);
    body.current.getWorldQuaternion(rootQ);
    if (s.aim > 0.01 || kick > 0.01) {
      const { upperL, lowerL, handL, upperR, lowerR, handR, legR, shinR, footR } = rig.bones;
      const towards = (bone, child, [px, py, pz], w) => aim(bone, child, dir.set(px, py, pz).normalize().applyQuaternion(rootQ), w);
      // the torch hand follows the light; a pointing shout points at whoever is named
      const named = gest?.at ? spots.get(gest.at)?.at : null;
      const lit = s.arms !== 'point' ? null : typeof pose.torch === 'function' ? pose.torch() : named ? spotAt.copy(named).setY(0.9) : null;
      if (lit && s.aim > 0.01) {
        upperR.getWorldPosition(a);
        aim(upperR, lowerR, want.copy(lit).sub(a).normalize(), s.aim);
        lowerR.getWorldPosition(a);
        aim(lowerR, handR, want.copy(lit).sub(a).normalize(), s.aim);
      } else if (s.aim > 0.01) {
        const flap = Math.sin(performance.now() / 90) * 0.35;
        for (const [upper, lower, hand, side] of [[upperL, lowerL, handL, 1], [upperR, lowerR, handR, -1]]) {
          const want = ARMS[s.arms]?.(side, flap);
          if (!want) continue;
          towards(upper, lower, want[0], s.aim);
          towards(lower, hand, want[1], s.aim);
        }
      }
      if (kick > 0.01) {
        towards(legR, shinR, [0, -1 + kick * 0.95, kick], kick);
        towards(shinR, footR, [0, -1 + kick * 0.9, kick], kick);
      }
    }
    if (s.nod > 0.01) nod(rig.bones.head, s.nod, rootQ);

    const spot = spots.get(player.id) ?? { at: new Vector3(), head: new Vector3(), hand: new Vector3() };
    spots.set(player.id, spot);
    spot.at.copy(g.position);
    rig.bones.handR.getWorldPosition(spot.hand);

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
    if (shadow.current) {
      shadow.current.position.y = 0.012 / size - g.position.y / size;
      shadow.current.material.opacity = Math.max(0.15, 0.75 - g.position.y * 0.5);
    }
    if (sweat.current) {
      sweat.current.visible = !!pose.sweat;
      const u = (performance.now() / 1300 + seat * 0.37) % 1;
      sweat.current.position.set(0.1, 0.13 - u * 0.11, 0.08);
      sweat.current.scale.setScalar(u < 0.85 ? 1 : (1 - u) / 0.15);
    }
    if (glasses.current) glasses.current.visible = !!act?.glasses;
    if (crown.current) crown.current.visible = typeof pose.crown === 'function' ? pose.crown() : !!pose.crown;
    const { stick, cuffs, torch, chit } = extras.current;
    if (cuffs) cuffs.visible = s.arms === 'cuffs' && s.aim > 0.5;
    if (stick) { rig.bones.handL.getWorldPosition(b); stick.position.copy(body.current.worldToLocal(b)); }
    if (torch) {
      rig.bones.handR.getWorldPosition(b);
      torch.position.copy(body.current.worldToLocal(b));
    }
    if (chit) {
      chit.visible = !!pose.peek && s.aim > 0.6;
      rig.bones.handL.getWorldPosition(a);
      rig.bones.handR.getWorldPosition(b);
      chit.position.copy(body.current.worldToLocal(a.add(b).multiplyScalar(0.5)));
    }
    if (cuffs) {
      [rig.bones.handL, rig.bones.handR].forEach((hand, i) => {
        hand.getWorldPosition(b);
        cuffs.children[i]?.position.copy(body.current.worldToLocal(b));
      });
    }
  });

  const showLabel = labelReady && !hideName && player.name && (!isMe || player.role || suspect);
  return (
    <group>
      <group position={polar(angle, radius)} rotation={[0, angle + Math.PI, 0]} scale={size}>
        {!noStool && <Pira />}
        {suspect && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
            <ringGeometry args={[0.55, 0.68, 40]} /><meshBasicMaterial color="#ffe14d" transparent opacity={0.9} />
          </mesh>
        )}
        {onPick && (
          <mesh position={[0, 0.9, 0]} visible={false}
            onClick={(e) => { e.stopPropagation(); onPick(); }}
            onPointerOver={(e) => { e.stopPropagation(); onHover?.(true); }}
            onPointerOut={() => onHover?.(false)}>
            <cylinderGeometry args={[0.6, 0.6, 1.8, 8]} />
          </mesh>
        )}
      </group>

      <group ref={root} position={polar(angle, radius)} rotation={[0, angle + Math.PI, 0]} scale={size}>
        <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <planeGeometry args={[0.95, 0.95]} /><meshBasicMaterial map={blob()} transparent depthWrite={false} />
        </mesh>
        <group ref={body}>
          <primitive object={rig.model} scale={SCALE} />
          <group ref={hat}>
            <Headwear role={player.role} />
            <Face seat={seat} role={player.role} />
            {pose.crown && <group ref={crown} position={[0, player.role === 'police' || player.role === 'daroga' ? 0.31 : 0.235, 0]}><Crown /></group>}
            <group ref={glasses} visible={false}><Glasses /></group>
            <mesh ref={sweat} visible={false}>
              <sphereGeometry args={[0.018, 10, 8]} />
              <meshStandardMaterial color="#bfe6ff" roughness={0.05} metalness={0.1} transparent opacity={0.85} />
            </mesh>
          </group>
          {player.role === 'daroga' && (
            <mesh castShadow ref={(m) => { extras.current.stick = m; }}><cylinderGeometry args={[0.022, 0.022, 0.8, 8]} /><Mat c="#6b4423" /></mesh>
          )}
          {pose.torch && (
            <group ref={(m) => { extras.current.torch = m; }}>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.05]}><cylinderGeometry args={[0.028, 0.02, 0.17, 10]} /><Mat c="#2b2f36" metalness={0.6} roughness={0.35} /></mesh>
              <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.14]}><cylinderGeometry args={[0.036, 0.028, 0.03, 10]} /><meshBasicMaterial color="#fff6c8" /></mesh>
            </group>
          )}
          <group ref={(m) => { extras.current.chit = m; }} visible={false}>
            <mesh position={[0, 0.03, 0.04]} rotation={[-0.9, 0, 0]}><planeGeometry args={[0.13, 0.09]} /><meshStandardMaterial color="#fbf6e6" side={2} /></mesh>
          </group>
          {(cuffed || pose.target) && (
            <group ref={(m) => { extras.current.cuffs = m; }}>
              {[0, 1].map((i) => <mesh key={i}><torusGeometry args={[0.062, 0.017, 8, 18]} /><Mat c="#d7dde6" metalness={0.9} roughness={0.25} /></mesh>)}
            </group>
          )}
        </group>
        <group ref={label}>
          {showLabel && (
            <Html center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
              <div className={`tag ${isMe ? 'me' : ''} ${suspect ? 'suspect' : ''}`}>
                <b>{player.name}{!player.connected && ' 📶'}</b>
                {!pose.nameOnly && <span>{player.role ? ROLE[player.role] : `${num(player.total)} পয়েন্ট`}</span>}
              </div>
            </Html>
          )}
          {labelReady && said && (
            <group position={[0, showLabel ? 0.32 : 0.05, 0]}>
              <Html key={said.key} center zIndexRange={[14, 12]} style={{ pointerEvents: 'none' }}>
                <div className="speech small">{said.text}</div>
              </Html>
            </group>
          )}
        </group>
      </group>
    </group>
  );
}
