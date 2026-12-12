import { Suspense, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { MIN_PLAYERS } from '../../../shared/rules.js';
import { send, showTime, useGame } from '../store.js';
import { actorAt, alongPath, castShow } from '../show.js';
import { WALK_IN } from '../director.js';
import Yard from './Yard.jsx';
import CameraRig from './Camera.jsx';
import Character, { Pira, spots } from './Character.jsx';
import Effects from './Effects.jsx';
import LobbyStage, { HERO_Z, heroDrive } from './LobbyStage.jsx';
import Chits from './Chits.jsx';
import { Fireworks, Life, Torch } from './Life.jsx';
import { ringRadius, seatAngle, polar } from './layout.js';

// The main screen shows one character standing in the yard, facing the camera.
const MENU = { phase: 'menu', round: 0, chits: [], you: null, players: [] };
const HERO = { id: 'hero', name: '', total: 0, connected: true, role: 'citizen' };
const HERO_POSE = { standing: true, cuffed: false, clapping: false };
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const mix = (a, b, u) => a + (b - a) * u;
const now = () => performance.now();

// When each character first came into the yard, so newcomers run in to their pira.
const arrivals = new Map();
function arrival(id, settled) {
  if (!arrivals.has(id)) arrivals.set(id, settled ? -1e9 : now());
  return arrivals.get(id);
}

function arriveDrive(id, angle, radius) {
  const t = (now() - arrivals.get(id)) / 1000;
  if (t >= WALK_IN) return null;
  const side = Math.sin(angle) >= 0 ? 1 : -1;
  const points = [[side * (radius + 4), 0, radius * 0.6 + 1.2], polar(angle, radius + 0.9), polar(angle, radius)];
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]);
  const spot = alongPath(points, length * ease(t / WALK_IN) * 0.98 + length * 0.02 * (t / WALK_IN));
  return { ...spot, y: 0, clip: 'Run', tilt: 0, spin: 0, arms: null, kick: 0, visible: true };
}

// The champions' line: the winner in the middle, the others either side, all facing the camera.
function lineupDrive(order, id, angle, radius, since) {
  const k = order.indexOf(id);
  const slot = k === 0 ? 0 : (k % 2 ? 1 : -1) * Math.ceil(k / 2);
  const tx = slot * 0.9, tz = k === 0 ? 1.5 : 1.1;
  const [sx, , sz] = polar(angle, radius);
  const u = ease(Math.min(1, (since - k * 0.08) / 1.6));
  const moving = u > 0 && u < 1;
  return {
    x: mix(sx, tx, u), z: mix(sz, tz, u), y: 0, face: moving ? Math.atan2(tx - sx, tz - sz) : u >= 1 ? 0 : angle + Math.PI,
    clip: moving ? 'Run' : u >= 1 ? (k === 0 ? 'Jump' : 'Clapping') : 'Idle', tilt: 0, spin: 0, arms: null, kick: 0, visible: true,
  };
}


// An empty pira waiting for someone.
function EmptySeat({ angle, radius }) {
  return (
    <group position={polar(angle, radius)} rotation={[0, angle + Math.PI, 0]}>
      <Pira ghost />
      <Html position={[0, 0.75, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
        <div className="tag ghost"><b>…</b></div>
      </Html>
    </group>
  );
}

// The players of the matchmaking queue, as people sitting in the yard.
function queuePlayers(queue) {
  const seen = {};
  return queue.names.map((name) => {
    seen[name] = (seen[name] ?? 0) + 1;
    return { id: `q-${name}-${seen[name]}`, name, total: 0, connected: true, role: null };
  });
}

export default function Scene({ room, insets, queue, myName }) {
  const gather = !room && !!queue;
  const menu = !room && !queue;
  const base = room ?? (gather ? { phase: 'gather', round: 0, chits: [], you: null, players: queuePlayers(queue) } : MENU);
  const { players, you, phase, result, revealStep } = base;
  const n = gather ? queue.size : players.length;
  const myIndex = gather
    ? Math.max(0, players.findIndex((p) => p.name === myName))
    : Math.max(0, players.findIndex((p) => p.id === you?.id));
  const radius = ringRadius(n);
  const angleOf = (i) => seatAngle(i, myIndex, n);

  let focus = [0, 0, 0];
  if (phase === 'reveal' && revealStep !== 'citizen') {
    const i = players.findIndex((p) => p.role === revealStep);
    if (i >= 0) focus = polar(angleOf(i), radius);
  }
  const show = useGame((s) => s.show);
  const deadline = useGame((s) => s.deadline);
  const cast = result && show ? castShow(players, result) : null;
  const scene = cast && { show, cast };
  const seatOf = (id) => angleOf(players.findIndex((p) => p.id === id));
  const iAmPolice = you?.role === 'police';

  // who arrives: everyone in the queue; in a private room only those who came after us
  const firstLook = useRef(null);
  const roomKey = room ? room.code : gather ? 'queue' : 'menu';
  if (firstLook.current !== roomKey) {
    firstLook.current = roomKey;
    if (room) for (const p of players) arrival(p.id, true);
  }
  const walking = gather || phase === 'lobby';

  // the police torch: on the suspect under the police player's finger, otherwise turning between them
  const [hover, setHover] = useState(null);
  const suspects = phase === 'guess' ? players.filter((p) => !p.role).map((p) => p.id) : [];
  const police = players.find((p) => p.role === 'police');
  const guess = phase === 'guess' && police && suspects.length
    ? { police: police.id, suspects, target: () => (hover && suspects.includes(hover) ? hover : suspects[Math.floor(now() / 2600) % suspects.length]) }
    : null;

  // the champions line up when the match is over
  const finalAt = useRef({ key: null, at: 0 });
  if (phase === 'final' && finalAt.current.key !== `${room.code}-${room.round}`) finalAt.current = { key: `${room.code}-${room.round}`, at: now() };
  const finalSince = phase === 'final' ? () => (now() - finalAt.current.at) / 1000 : null;
  const order = phase === 'final' ? [...players].sort((a, b) => b.total - a.total).map((p) => p.id) : [];

  // the one ahead wears the crown
  const best = Math.max(0, ...players.map((p) => p.total));
  const leaders = players.filter((p) => p.total === best);
  const crownOn = best > 0 && leaders.length === 1 && !menu ? leaders[0].id : null;

  return (
    <Canvas shadows="percentage" dpr={[1, 1.75]} camera={{ position: [0, 5, 10], fov: 44, far: 150 }}>
      <Suspense fallback={null}>
        <Yard radius={radius} />
        <Life radius={radius} menu={menu} />
        {menu && (
          <>
            <Character player={HERO} seat={0} angle={Math.PI} radius={-HERO_Z} pose={HERO_POSE} drive={heroDrive} noStool />
            <LobbyStage />
          </>
        )}
        {(gather || phase === 'lobby') && Array.from({ length: Math.max(0, MIN_PLAYERS - n) + (gather ? n - players.length : 0) }, (_, j) => {
          const i = players.length + j;
          return <EmptySeat key={`empty-${i}`} angle={angleOf(i)} radius={radius} />;
        })}
        {players.map((p, i) => {
          const suspect = phase === 'guess' && !p.role;
          const done = phase === 'result';
          const mine = gather ? i === myIndex : p.id === you?.id;
          // only my own chit-peeking and sweat show what I am; everyone else's are the same for all
          const pose = {
            standing: !!p.role,
            cuffed: done && p.role === 'chur' && result.correct,
            target: done && p.id === result.targetId,
            clapping: false,
            peek: phase === 'pick' && p.picked,
            fidget: phase === 'pick' && p.picked ? deadline : null,
            hang: phase === 'guess' && suspect,
            sweat: (phase === 'guess' && suspect) || (mine && you?.role === 'chur' && ['pick', 'reveal'].includes(phase) && p.picked),
            torch: !!guess && p.id === guess.police && (() => spots.get(guess.target())?.at.clone().setY(0.6)),
            // the crown comes after the scene, with the score
            crown: p.id === crownOn && (scene ? () => showTime() > show.end : true),
            nameOnly: gather,
          };
          if (walking) arrival(p.id, false);
          const angle = angleOf(i);
          let drive;
          if (scene) drive = () => actorAt(scene.show, showTime(), { id: p.id, cast: scene.cast, angle, radius, seatOf });
          else if (phase === 'final') drive = () => lineupDrive(order, p.id, angle, radius, finalSince());
          else if (walking) drive = () => arriveDrive(p.id, angle, radius);
          return (
            <Character
              key={p.id}
              player={p}
              seat={i}
              angle={angle}
              radius={radius}
              pose={pose}
              suspect={suspect}
              isMe={mine}
              hideName={done || phase === 'final'}
              drive={drive}
              onPick={suspect && iAmPolice && !room.waitMs ? () => send('police:guess', { targetId: p.id }) : null}
              onHover={suspect && iAmPolice ? (on) => setHover(on ? p.id : null) : undefined}
            />
          );
        })}
        {room && (
          <Chits
            room={room}
            myIndex={myIndex}
            radius={radius}
            onPick={phase === 'pick' && !players[myIndex]?.picked && !room.waitMs ? (chit) => send('chit:pick', { chit }) : null}
          />
        )}
        <Torch policeId={guess?.police} target={guess ? guess.target : () => null} />
        <Fireworks radius={radius} />
      </Suspense>
      {scene && <Effects scene={scene} />}
      <CameraRig radius={radius} focus={focus} menu={menu} insets={insets} scene={scene} guess={guess} finalSince={finalSince} />
    </Canvas>
  );
}
