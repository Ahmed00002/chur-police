// Montu Bhai's script: watches the room (and the matchmaking queue) and decides what the
// narrator says, who says what in a bubble, which gestures and sounds play, and the
// random event of each round. It only reads what this player is allowed to see.
import { useEffect, useRef } from 'react';
import { MIN_PLAYERS } from '../../shared/rules.js';
import { showTime, socket, useGame } from './store.js';
import { bubble, eventFor, gesture, holdShot, happen, resetStory, say, useStory, voiceLeftMs } from './story.js';
import { JERA, REACTIONS } from '../../shared/fun.js';
import { BUBBLE, SAY } from './text.js';
import { voiceWait } from '../../shared/voices.js';
import { playClip, sfx } from './sound.js';

const IN_ROUND = ['pick', 'reveal', 'guess'];
const ROLE_UP = {
  // the daroga holds the pose through "hajir" and the assalamualaikum after it
  daroga: { arms: 'raise', ms: voiceWait('darogaUp') + 2400, shot: voiceWait('darogaUp') + 2400 },
  citizen: { arms: 'wave', ms: 1700 },
  police: { arms: 'salute', ms: 2600, shot: 3000 },
};

// how long a newcomer takes to walk from the gate to the pira
export const WALK_IN = 1.7;

function runEvent(type, room) {
  if (type === 'ma') say(SAY.ma, { kind: 'far', voice: 'ma' });
  if (type === 'murgi') {
    happen('murgi');
    playClip('murgi-scream', { from: 0.4, len: 2.6, gain: 0.55 });
    // Montu Bhai comments once the hens have gone past
    setTimeout(() => say(SAY.murgi, { voice: 'murgi' }), 2400);
  }
  if (type === 'dark') {
    useStory.setState({ dark: true });
    sfx.dark();
    // the lights come back after "jah, current gelo!"
    say(SAY.dark, {
      voice: 'dark',
      then: () => {
        useStory.setState({ dark: false });
        for (const p of room.players) bubble(p.id, BUBBLE.oooh, 1500);
      },
    });
  }
}

// Someone shouted: their character acts it out, a bubble, and a small sound
// (only the bubble while Montu Bhai is talking, so he is never drowned out).
function onShout({ id, kind, targetId }) {
  const room = useGame.getState().room;
  const look = REACTIONS[kind];
  if (!room || !look) return;
  const named = room.players.find((p) => p.id === targetId);
  const text = typeof look.text === 'function' ? look.text(named?.name ?? '') : look.text;
  bubble(id, text, 1800);
  gesture(id, { arms: look.arms, at: targetId, bounce: look.bounce }, 1500);
  if (voiceLeftMs() > 0) return;
  if (kind === 'notme') playClip('bolen-ki', { gain: 0.45 });
  if (kind === 'point') playClip('vine-boom', { len: 0.5, gain: 0.3 });
  if (kind === 'laugh') playClip('cat-laugh', { from: 0.3, len: 1.5, gain: 0.35 });
  if (kind === 'whisper') sfx.whisper();
  if (kind === 'whistle') sfx.whistle();
}

export function useDirector(room, queue) {
  useEffect(() => {
    socket.on('room:shout', onShout);
    return () => socket.off('room:shout', onShout);
  }, []);

  const prevRoom = useRef(null);
  const prevQueue = useRef(null);
  const arrived = useRef(0);
  const phaseTimers = useRef([]);
  const flags = useRef({});

  const later = (ms, fn) => phaseTimers.current.push(setTimeout(fn, ms));
  const clearLater = () => { phaseTimers.current.forEach(clearTimeout); phaseTimers.current = []; };

  // ---- the gathering: people (and bots with people's names) walk into the yard ----
  useEffect(() => {
    const before = prevQueue.current;
    prevQueue.current = queue;
    if (!queue) return;
    if (!before) {
      resetStory();
      arrived.current = 0;
      // then "ei tomra kemon acho?" from someone already in the yard
      say(SAY.open, { voice: 'open', then: () => playClip('kemon-aso', { len: 2.1, gain: 0.9 }) });
    }
    const old = [...(before?.names ?? queue.names.slice(0, 1))];
    for (const name of queue.names) {
      const i = old.indexOf(name);
      if (i >= 0) { old.splice(i, 1); continue; }
      // the voice says "another one is coming"; the name is only in the subtitle,
      // so people and bots sound the same
      say(SAY.comes(name, arrived.current++ === 0), { voice: 'comes' });
      sfx.dhup(WALK_IN);
    }
  }, [queue]);

  // ---- the room ----
  useEffect(() => {
    const before = prevRoom.current;
    prevRoom.current = room;
    if (!room) {
      if (before) { clearLater(); resetStory(); }
      return;
    }
    const fresh = !before || before.code !== room.code;
    const phaseKey = (r) => `${r.phase}-${r.revealStep}-${r.round}`;
    const meId = room.you?.id;

    // somebody walked into a private room
    if (room.phase === 'lobby') {
      if (fresh) { resetStory(); say(SAY.open, { voice: 'open' }); }
      else if (before.phase === 'lobby') {
        const newcomers = room.players.filter((p) => !before.players.some((b) => b.id === p.id));
        newcomers.forEach((p, i) => {
          say(SAY.comes(p.name, i === 0), { voice: 'comes' });
          sfx.dhup(WALK_IN);
        });
        if (before.players.length < MIN_PLAYERS && room.players.length >= MIN_PLAYERS) {
          setTimeout(() => {
            playClip('griberaa', { from: 0.2 });
            setTimeout(() => say(SAY.allHereHost, { voice: 'allHereHost' }), 1400);
            for (const p of room.players) gesture(p.id, { clip: 'Jump' }, 1300);
          }, WALK_IN * 1000);
        }
      }
    }

    if (fresh || phaseKey(before) !== phaseKey(room)) {
      clearLater();
      flags.current = {};
      if (room.phase === 'pick') {
        if (room.round === 1 && (fresh || before.phase === 'lobby')) {
          // "gorib-era bhalo acho?" first, then Montu Bhai
          playClip('griberaa', { from: 0.2 });
          for (const p of room.players) gesture(p.id, { clip: 'Jump' }, 1300);
          later(1400, () => { say(SAY.allHere, { now: true, voice: 'allHere' }); say(SAY.pick, { voice: 'pick' }); });
        } else say(SAY.pick, { now: true, voice: 'pick' });
        sfx.rustle();
        // every round has one small surprise, the same for everyone in the room
        // after "chit tolo" (the server keeps the chits shut until then, see pickIntroMs)
        const intro = room.round === 1 && (fresh || before.phase === 'lobby') ? 1400 + voiceWait('allHere') + voiceWait('pick') : voiceWait('pick');
        later(intro + 1500, () => runEvent(eventFor(room.code, room.round), useGame.getState().room ?? room));
      }
      if (room.phase === 'reveal' && room.revealStep === 'daroga') {
        sfx.dhum();
        setTimeout(sfx.dhum, 380);
        say(SAY.revealDaroga, { now: true, voice: 'revealDaroga' });
      }
      if (room.phase === 'reveal' && room.revealStep === 'police') say(SAY.revealPolice, { now: true, voice: 'revealPolice' });
      if (room.phase === 'guess') {
        playClip('alert', { len: 0.9, gain: 0.8 });
        // the server keeps the police's hands still until this line is over (guessIntroMs)
        later(800, () => say(SAY.guess, { voice: 'guess', now: true }));
      }
      if (room.phase === 'result' && !fresh) afterShow(room, later);
      if (room.phase === 'final') {
        const best = Math.max(...room.players.map((p) => p.total));
        const names = room.players.filter((p) => p.total === best).map((p) => p.name).join(', ');
        happen('fireworks');
        // wow, then Montu Bhai names the champion, then everyone laughs, then "one more?"
        playClip('wow', { from: 0.15, len: 2.2, gain: 0.8 });
        later(2300, () => say(SAY.champion(names), {
          now: true,
          voice: 'champion',
          then: () => {
            sfx.win();
            playClip('laugh', { t: 0.4, len: 4, gain: 0.8 });
            later(4700, () => say(SAY.oneMore, { voice: 'oneMore' }));
          },
        }));
      }
    }

    // jera: the police's question, then the suspect's answer, the camera on the suspect
    const jera = room.jera;
    const was = before && !fresh ? before.jera : null;
    if (jera && (!was || was.targetId !== jera.targetId)) {
      const q = JERA[jera.q];
      bubble(jera.policeId, `🔦 ${q.q}`, 7000);
      sfx.dhum();
      holdShot('intro', jera.targetId, jera.msLeft + 3000);
    }
    if (jera && jera.answer !== null && was?.answer == null) {
      bubble(jera.policeId, `🔦 ${JERA[jera.q].q}`, 300);
      bubble(jera.targetId, JERA[jera.q].a[jera.answer], 3000);
      playClip('huh', { gain: 0.6 });
    }

    if (fresh || before.round !== room.round) return;

    // chits being picked up
    if (room.phase === 'pick' || before.phase === 'pick') {
      for (const p of room.players) {
        const was = before.players.find((b) => b.id === p.id);
        if (!p.picked || was?.picked) continue;
        sfx.paper();
        // the secret role on my own chit
        if (p.id === meId) playClip('role-reveal', { t: 0.2, from: 0.35, len: 2.8, gain: 0.7 });
      }
    }

    // someone stood up to show who they are
    if (IN_ROUND.includes(room.phase) && IN_ROUND.includes(before.phase)) {
      for (const p of room.players) {
        const was = before.players.find((b) => b.id === p.id);
        if (!p.role || was?.role) continue;
        playClip('stand-up', { gain: 1.3 });
        const up = ROLE_UP[p.role];
        if (!up) continue;
        gesture(p.id, { arms: up.arms }, up.ms);
        bubble(p.id, BUBBLE[p.role], up.ms);
        if (up.shot) holdShot('intro', p.id, up.shot);
        if (p.role === 'daroga') {
          say(SAY.darogaUp, { voice: 'darogaUp', now: true, then: () => playClip('assalamualaikum', { from: 0.15, gain: 0.9 }) });
        }
        if (p.role === 'police') playClip('vine-boom', { t: 0.15, gain: 0.7 });
      }
    }
  }, [room]);

  // ---- the clock: hurry lines, the ticking during the police's turn, whispers ----
  useEffect(() => {
    const id = setInterval(() => {
      const { room: r, deadline } = useGame.getState();
      if (!r || !deadline || !r.you) return;
      const left = (deadline - Date.now()) / 1000;
      const f = flags.current;
      // only if someone is still to pick: otherwise the reveal would start under this line
      if (r.phase === 'pick' && left <= 5 && left > 0 && !f.pickHurry && r.players.some((p) => !p.picked)) {
        f.pickHurry = true;
        say(SAY.pickHurry, { voice: 'pickHurry' });
      }
      if (r.phase !== 'guess' || left <= 0) return;
      // tick tock, faster in the last five seconds
      const step = left <= 5 ? 0.5 : 1;
      const beat = Math.ceil(left / step);
      if (f.beat !== beat) { f.beat = beat; sfx.tick(left <= 5); }
      if (left <= 5 && !f.guessHurry) {
        f.guessHurry = true;
        say(SAY.guessHurry, { now: true, voice: 'guessHurry', then: () => playClip('eh-eh', { from: 0.25, len: 2.6, gain: 0.7 }) });
      }
    }, 100);
    return () => clearInterval(id);
  }, []);

  useEffect(() => () => clearLater(), []);
}

// When the comedy scene is over: the score line, and the last one swears revenge.
function afterShow(room, later) {
  const { show } = useGame.getState();
  if (!show) return;
  const wait = Math.max(0, show.end - showTime()) * 1000 + 600;
  later(wait, () => {
    const now = useGame.getState().room;
    if (!now || now.phase !== 'result' || now.round !== room.round) return;
    const { points } = now.result;
    const top = now.players.find((p) => points[p.id] === 500 && (p.role === 'police' || p.role === 'chur'));
    const zero = now.players.find((p) => points[p.id] === 0);
    const low = Math.min(...now.players.map((p) => p.total));
    const last = now.players.find((p) => p.total === low);
    // the goenda who named the thief boast
    for (const [id, hunch] of Object.entries(now.result.hunches ?? {})) {
      if (hunch === now.result.thief) bubble(id, BUBBLE.goenda, 3200);
    }
    // after the score line, the last one swears revenge to "pakhi ami bhalo nai"
    const revenge = () => {
      if (!last) return;
      bubble(last.id, BUBBLE.lastPlace, 3500);
      playClip('pakhi', { len: 3.4, gain: 0.8 });
    };
    if (top && zero) say(SAY.score(top.name, zero.name), { voice: 'score', then: revenge });
    else revenge();
  });
}
