import { randomUUID, randomInt } from 'node:crypto';
import { MIN_PLAYERS, MAX_PLAYERS, POLICE_SECONDS, REVEAL_ORDER, PUBLIC_ROUNDS, PUBLIC_POLICE_SECONDS } from '../shared/rules.js';
import { botName } from './bots.js';
import { dealRoles, pointsFor } from './game.js';
import { voiceWait } from '../shared/voices.js';
import { resultMs } from '../shared/scene.js';
import { JERA, REACTION_KINDS, REACT_COOLDOWN_MS } from '../shared/fun.js';

export const TIMINGS = {
  pickMs: 15000, revealMs: 10000, graceMs: 60000, secondMs: 1000,
  // Nobody acts while Montu Bhai is talking. The waits follow his recorded lines
  // (shared/voices.js, made by `npm run voices`), so a longer recording waits longer.
  // chits stay shut until "chit tolo" is over (in round 1 also "gorib-era bhalo acho" and "pura mohalla hajir")
  pickIntroMs: { first: 1400 + voiceWait('allHere') + voiceWait('pick') + 600, other: voiceWait('pick') },
  // nobody stands up while a step is being called ("Daroga shahab, uthun!")
  revealIntroMs: { daroga: voiceWait('revealDaroga'), citizen: 800, police: voiceWait('revealPolice') },
  // after someone shows who they are, nobody else may until their moment (voice, sound, camera) is over
  revealGapMs: { daroga: voiceWait('darogaUp') + 2600, citizen: 2600, police: 3200 },
  // the police can only catch someone after the alarm and "police shahab, chokh kholen..."
  guessIntroMs: 800 + voiceWait('guess'),
  // a breath between the last chit picked and the first one standing up
  // (long enough for "taratari!" to finish if the last chit is picked while it is said)
  pickGapMs: Math.max(1800, voiceWait('pickHurry')),
  // jera: how long a suspect has to answer, and how long everyone then hears the answer
  jeraAnswerMs: 7000, jeraShowMs: 3000,
  // public matches; resultMs null = as long as the scene, the score line and a countdown
  fillMs: 15000, resultMs: null, publicGraceMs: 20000, botMinMs: 1500, botMaxMs: 6000,
};

const fail = (error) => ({ ok: false, error });
const OK = { ok: true };
const IN_ROUND = ['pick', 'reveal', 'guess'];

export function cleanName(raw) {
  return String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 14);
}

export class Room {
  constructor(code, { timings = TIMINGS, onChange = () => {}, onEmpty = () => {}, onEvent = () => {}, isPublic = false } = {}) {
    this.code = code;
    this.isPublic = isPublic;
    this.botTimers = new Set();
    this.timings = timings;
    this.onChange = onChange;
    this.onEmpty = onEmpty;
    // one-off happenings for everyone in the room (a shout), not part of the state
    this.onEvent = onEvent;
    this.players = [];
    this.hostId = null;
    this.policeSeconds = isPublic ? PUBLIC_POLICE_SECONDS : 30;
    this.phase = 'lobby';
    this.round = 0;
    this.notice = null;
    this.timer = null;
    this.deadline = null;
    this.lockTimer = null;
    this.jeraTimer = null;
    this.resetRound();
  }

  resetRound() {
    clearTimeout(this.timer);
    clearTimeout(this.lockTimer);
    clearTimeout(this.jeraTimer);
    this.jera = null;
    this.asked = [];
    this.waitUntil = 0;
    this.stepOver = false;
    this.clearBotTimers();
    this.timer = null;
    this.deadline = null;
    this.chits = [];
    this.revealStep = null;
    this.result = null;
    for (const p of this.players) {
      p.role = null;
      p.revealed = false;
      p.chit = null;
      p.hunch = null;
      p.botShouts = 0;
    }
  }

  player(id) { return this.players.find((p) => p.id === id); }
  byToken(token) { return this.players.find((p) => p.token === token); }
  byRole(role) { return this.players.filter((p) => p.role === role); }

  setTimer(ms, fn) {
    clearTimeout(this.timer);
    this.deadline = Date.now() + ms;
    this.timer = setTimeout(() => { fn(); this.onChange(); }, ms);
  }

  // ---- seats ----
  join(rawName) {
    if (IN_ROUND.includes(this.phase)) return fail('IN_ROUND');
    if (this.players.length >= MAX_PLAYERS) return fail('ROOM_FULL');
    const base = cleanName(rawName);
    if (!base) return fail('NAME_REQUIRED');
    let name = base;
    for (let n = 2; this.players.some((p) => p.name === name); n++) name = `${base} ${n}`;
    const player = {
      id: randomUUID().slice(0, 8), token: randomUUID(), name,
      total: 0, stars: 0, connected: true, graceTimer: null, role: null, revealed: false, chit: null, hunch: null, lastShout: 0, botShouts: 0,
    };
    this.players.push(player);
    if (!this.isPublic) this.hostId ??= player.id;
    this.notice = null;
    return { ok: true, player };
  }

  disconnect(id) {
    const p = this.player(id);
    if (!p) return;
    p.connected = false;
    if (this.hostId === id) this.passHost();
    clearTimeout(p.graceTimer);
    const grace = this.isPublic ? this.timings.publicGraceMs : this.timings.graceMs;
    p.graceTimer = setTimeout(() => { this.remove(id); this.onChange(); }, grace);
  }

  reconnect(token) {
    const p = this.byToken(token);
    if (!p) return fail('SEAT_GONE');
    clearTimeout(p.graceTimer);
    p.connected = true;
    if (!this.isPublic && !this.player(this.hostId)?.connected) this.hostId = p.id;
    return { ok: true, player: p };
  }

  passHost() {
    if (this.isPublic) return;
    const next = this.players.find((p) => p.connected && p.id !== this.hostId);
    if (next) this.hostId = next.id;
  }

  // Leaving (or not coming back) during a round cancels it: no points.
  remove(id) {
    const index = this.players.findIndex((p) => p.id === id);
    if (index < 0) return;
    if (this.isPublic) return this.handToBot(this.players[index]);
    const [gone] = this.players.splice(index, 1);
    clearTimeout(gone.graceTimer);
    if (this.hostId === id) {
      this.hostId = (this.players.find((p) => p.connected) ?? this.players[0])?.id ?? null;
    }
    if (IN_ROUND.includes(this.phase)) {
      this.resetRound();
      this.phase = 'lobby';
      this.round -= 1;
      this.notice = { type: 'CANCELLED', name: gone.name };
    }
    if (this.players.length === 0) {
      this.dispose();
      this.onEmpty();
    }
  }

  dispose() {
    clearTimeout(this.timer);
    clearTimeout(this.lockTimer);
    this.clearBotTimers();
    for (const p of this.players) clearTimeout(p.graceTimer);
  }

  // ---- host actions ----
  setPoliceSeconds(id, seconds) {
    if (id !== this.hostId) return fail('HOST_ONLY');
    if (IN_ROUND.includes(this.phase)) return fail('WRONG_PHASE');
    if (!POLICE_SECONDS.includes(seconds)) return fail('BAD_VALUE');
    this.policeSeconds = seconds;
    return OK;
  }

  start(id) {
    if (id !== this.hostId) return fail('HOST_ONLY');
    if (this.phase !== 'lobby' && this.phase !== 'result') return fail('WRONG_PHASE');
    if (this.players.length < MIN_PLAYERS) return fail('NEED_PLAYERS');
    if (this.players.some((p) => !p.connected)) return fail('WAIT_RECONNECT');
    this.startRound();
    return OK;
  }

  startRound() {
    this.resetRound();
    this.notice = null;
    this.round += 1;
    this.phase = 'pick';
    this.chits = dealRoles(this.players.length).map((role) => ({ role, takenBy: null }));
    const intro = this.timings.pickIntroMs?.[this.round === 1 ? 'first' : 'other'] ?? 0;
    this.setTimer(intro + this.timings.pickMs, () => this.autoPick());
    if (intro) this.hold(intro, () => this.wakeBots());
    else this.wakeBots();
  }

  endGame(id) {
    if (id !== this.hostId) return fail('HOST_ONLY');
    if (this.phase !== 'result' && this.phase !== 'lobby') return fail('WRONG_PHASE');
    if (this.round === 0) return fail('WRONG_PHASE');
    this.resetRound();
    this.phase = 'final';
    return OK;
  }

  again(id) {
    if (id !== this.hostId) return fail('HOST_ONLY');
    if (this.phase !== 'final') return fail('WRONG_PHASE');
    for (const p of this.players) { p.total = 0; p.stars = 0; }
    this.round = 0;
    this.phase = 'lobby';
    return OK;
  }

  // ---- round ----
  pick(id, index) {
    const p = this.player(id);
    if (this.phase !== 'pick' || !p) return fail('WRONG_PHASE');
    if (p.chit !== null) return fail('ALREADY_PICKED');
    if (this.waiting()) return fail('WAIT');
    const chit = Number.isInteger(index) ? this.chits[index] : undefined;
    if (!chit) return fail('BAD_VALUE');
    if (chit.takenBy) return fail('CHIT_TAKEN');
    this.give(p, index);
    if (this.players.every((x) => x.chit !== null)) this.afterPicks();
    return OK;
  }

  give(p, index) {
    this.chits[index].takenBy = p.id;
    p.chit = index;
    p.role = this.chits[index].role;
  }

  autoPick() {
    const free = this.chits.map((c, i) => (c.takenBy ? null : i)).filter((i) => i !== null);
    for (const p of this.players) {
      if (p.chit === null) this.give(p, free.splice(randomInt(free.length), 1)[0]);
    }
    this.afterPicks();
  }

  afterPicks() {
    const gap = this.timings.pickGapMs ?? 0;
    if (!gap) return this.startReveal(0);
    this.setTimer(gap, () => this.startReveal(0));
  }

  startReveal(step) {
    this.phase = 'reveal';
    this.revealStep = REVEAL_ORDER[step];
    this.stepOver = false;
    const intro = this.timings.revealIntroMs?.[this.revealStep] ?? 0;
    // time's up: the rest stand up one by one, each still getting their moment
    this.setTimer(intro + this.timings.revealMs, () => {
      this.stepOver = true;
      if (!this.waiting()) this.afterShowOff();
    });
    if (intro) this.hold(intro, () => this.wakeBots());
    else this.wakeBots();
  }

  // Nobody can pick, show who they are or catch anyone for `ms` (Montu Bhai is talking,
  // or someone's moment is playing); then `then` runs.
  hold(ms, then) {
    this.waitUntil = Date.now() + ms;
    clearTimeout(this.lockTimer);
    this.lockTimer = setTimeout(() => {
      this.waitUntil = 0;
      then();
      this.onChange();
    }, ms);
  }

  waiting() { return this.waitUntil > Date.now(); }

  reveal(id) {
    const p = this.player(id);
    if (this.phase !== 'reveal' || !p) return fail('WRONG_PHASE');
    if (p.role !== this.revealStep || p.revealed) return fail('NOT_YOUR_TURN');
    if (this.waiting()) return fail('WAIT');
    this.showOff(p);
    return OK;
  }

  // One person stands up; until their moment is over nobody else can.
  showOff(p) {
    p.revealed = true;
    const gap = this.timings.revealGapMs?.[p.role] ?? 0;
    if (!gap) return this.afterShowOff();
    this.hold(gap, () => this.afterShowOff());
  }

  afterShowOff() {
    const next = this.byRole(this.revealStep).find((x) => !x.revealed);
    if (!next) return this.advanceReveal();
    if (this.stepOver) return this.showOff(next);
    this.wakeBots();
  }

  advanceReveal() {
    const next = REVEAL_ORDER.indexOf(this.revealStep) + 1;
    if (next < REVEAL_ORDER.length) return this.startReveal(next);
    this.revealStep = null;
    this.phase = 'guess';
    const intro = this.timings.guessIntroMs ?? 0;
    // the police's seconds start once Montu Bhai has finished
    this.setTimer(intro + this.policeSeconds * this.timings.secondMs, () => this.finish(null));
    if (intro) this.hold(intro, () => this.wakeBots());
    else this.wakeBots();
  }

  guess(id, targetId) {
    const p = this.player(id);
    if (this.phase !== 'guess' || p?.role !== 'police') return fail('NOT_YOUR_TURN');
    // not while Montu Bhai talks, nor in the middle of a jera
    if (this.waiting() || this.jera) return fail('WAIT');
    const target = this.player(targetId);
    if (!target || (target.role !== 'chur' && target.role !== 'dakait')) return fail('BAD_VALUE');
    this.finish(target);
    return OK;
  }

  // target = null means time ran out, which counts as a wrong guess.
  finish(target) {
    clearTimeout(this.timer);
    clearTimeout(this.jeraTimer);
    this.jera = null;
    this.deadline = null;
    const correct = target?.role === 'chur';
    const points = {};
    for (const p of this.players) {
      points[p.id] = pointsFor(p.role, correct);
      p.total += points[p.id];
    }
    // the goenda who named the thief get a star (points do not change)
    const chur = this.byRole('chur')[0];
    const hunches = {};
    for (const p of this.players) {
      if (!p.hunch) continue;
      hunches[p.id] = p.hunch;
      if (p.hunch === chur?.id) p.stars += 1;
    }
    this.result = { correct, timedOut: !target, targetId: target?.id ?? null, points, hunches, thief: chur?.id ?? null };
    this.phase = 'result';
    // nobody hosts a public match, so it moves on by itself
    if (this.isPublic) {
      this.setTimer(this.timings.resultMs ?? resultMs(this.result), () => {
        if (this.round < PUBLIC_ROUNDS) return this.startRound();
        this.resetRound();
        this.phase = 'final';
      });
    }
  }

  // ---- while waiting: shouts, the goenda's hunch, the police's jera ----

  // Anyone may shout while a round is on: the thief too, to throw the police off.
  shout(id, kind, targetId) {
    const p = this.player(id);
    if (!p || !IN_ROUND.includes(this.phase)) return fail('WRONG_PHASE');
    if (!REACTION_KINDS.includes(kind)) return fail('BAD_VALUE');
    let target = null;
    if (kind === 'point') {
      target = this.player(targetId);
      if (!target || target.id === id) return fail('BAD_VALUE');
    }
    const now = Date.now();
    if (now - p.lastShout < REACT_COOLDOWN_MS) return fail('SLOW_DOWN');
    p.lastShout = now;
    this.onEvent('shout', { id, kind, targetId: target?.id ?? null });
    return OK;
  }

  // The daroga and the citizens secretly name who they think the thief is, once a round.
  hunch(id, targetId) {
    const p = this.player(id);
    if (this.phase !== 'guess' || !p || (p.role !== 'citizen' && p.role !== 'daroga')) return fail('NOT_YOUR_TURN');
    if (p.hunch) return fail('ALREADY_PICKED');
    const target = this.player(targetId);
    if (!target || target.revealed) return fail('BAD_VALUE');
    p.hunch = target.id;
    return OK;
  }

  // The police question a suspect (each one once). The police's time stops meanwhile.
  ask(id, targetId) {
    const p = this.player(id);
    if (this.phase !== 'guess' || p?.role !== 'police') return fail('NOT_YOUR_TURN');
    if (this.waiting() || this.jera) return fail('WAIT');
    const target = this.player(targetId);
    if (!target || target.revealed) return fail('BAD_VALUE');
    if (this.asked.includes(target.id)) return fail('ALREADY_ASKED');
    const used = new Set(this.asked.map((x) => x.q));
    const free = JERA.map((_, i) => i).filter((i) => !used.has(i));
    const q = free[randomInt(free.length)];
    this.asked.push(target.id);
    const { jeraAnswerMs, jeraShowMs, botMinMs } = this.timings;
    this.jera = { policeId: id, targetId: target.id, q, answer: null, until: Date.now() + jeraAnswerMs };
    this.setTimer(Math.max(0, this.deadline - Date.now()) + jeraAnswerMs + jeraShowMs, () => this.finish(null));
    clearTimeout(this.jeraTimer);
    // no answer in time: the suspect mumbles one anyway
    this.jeraTimer = setTimeout(() => {
      if (this.jera && this.jera.answer === null) { this.reply(target.id, randomInt(3)); this.onChange(); }
    }, jeraAnswerMs);
    if (target.isBot) this.botLater(botMinMs, Math.min(botMinMs * 2.5, jeraAnswerMs * 0.8), () => this.reply(target.id, randomInt(3)));
    return OK;
  }

  reply(id, choice) {
    if (!this.jera || this.jera.targetId !== id || this.jera.answer !== null) return fail('NOT_YOUR_TURN');
    if (!Number.isInteger(choice) || choice < 0 || choice > 2) return fail('BAD_VALUE');
    clearTimeout(this.jeraTimer);
    this.jera.answer = choice;
    // everyone hears the answer before anything else happens
    this.jera.until = Date.now() + this.timings.jeraShowMs;
    this.hold(this.timings.jeraShowMs, () => { this.jera = null; this.wakeBots(); });
    return OK;
  }

  // ---- bots (public matches only) ----
  addBot(name = botName(this.players)) {
    const res = this.join(name);
    if (res.ok) res.player.isBot = true;
    return res;
  }

  // A player who left a public match is replaced, so the others can go on.
  handToBot(p) {
    if (p.isBot) return;
    clearTimeout(p.graceTimer);
    p.isBot = true;
    p.connected = true;
    p.token = randomUUID();
    if (this.players.every((x) => x.isBot)) {
      this.dispose();
      this.onEmpty();
      return;
    }
    if (this.phase !== 'final') p.name = botName(this.players);
    this.wakeBot(p);
  }

  clearBotTimers() {
    for (const t of this.botTimers) clearTimeout(t);
    this.botTimers.clear();
  }

  wakeBots() {
    for (const p of this.players) if (p.isBot) this.wakeBot(p);
  }

  botLater(minMs, maxMs, act) {
    const t = setTimeout(() => {
      this.botTimers.delete(t);
      if (act().ok) this.onChange();
    }, minMs + Math.random() * Math.max(0, maxMs - minMs));
    this.botTimers.add(t);
  }

  // Bots only use what a person in the same seat could know: they never read hidden roles.
  wakeBot(p) {
    const { botMinMs: min, botMaxMs: max, secondMs } = this.timings;
    if (this.phase === 'pick' && p.chit === null) {
      this.botLater(min, max, () => {
        const free = this.chits.map((c, i) => (c.takenBy ? null : i)).filter((i) => i !== null);
        return this.pick(p.id, free[randomInt(free.length || 1)]);
      });
    } else if (this.phase === 'reveal' && p.role === this.revealStep && !p.revealed) {
      this.botLater(min, max * 0.6, () => this.reveal(p.id));
    } else if (this.phase === 'guess' && p.role === 'police') {
      const limit = this.policeSeconds * secondMs * 0.75;
      const suspects = this.players.filter((x) => !x.revealed && x.id !== p.id);
      const unasked = suspects.filter((x) => !this.asked.includes(x.id));
      // a bot police usually questions someone first, sometimes the other one too
      if (unasked.length && Math.random() < (this.asked.length ? 0.3 : 0.75)) {
        this.botLater(min, max * 0.8, () => this.ask(p.id, unasked[randomInt(unasked.length)].id));
      } else {
        // bots are woken after Montu Bhai's line, then think a little
        this.botLater(Math.min(min * 2, limit), Math.min(max * 1.5, limit), () => this.guess(p.id, suspects[randomInt(suspects.length || 1)]?.id));
      }
    } else if (this.phase === 'guess') {
      const suspects = this.players.filter((x) => !x.revealed && x.id !== p.id);
      if ((p.role === 'citizen' || p.role === 'daroga') && !p.hunch && suspects.length) {
        this.botLater(min, max * 1.5, () => this.hunch(p.id, suspects[randomInt(suspects.length)].id));
      }
      this.botShout(p, suspects);
    }
  }

  // A bot shouts once or twice a round. A suspect bot knows only that it is a suspect:
  // it says it is not, or points at the other one, as a person in its seat might.
  botShout(p, suspects) {
    if (p.botShouts >= 2) return;
    p.botShouts += 1;
    const { botMinMs: min, botMaxMs: max } = this.timings;
    const others = suspects.filter((x) => x.id !== p.id);
    const mine = !p.revealed
      ? ['notme', 'notme', 'point', 'whistle']
      : ['laugh', 'whisper', 'point', 'whistle', 'laugh'];
    this.botLater(min, max * 2, () => {
      const kind = mine[randomInt(mine.length)];
      if (kind === 'point') return others.length ? this.shout(p.id, 'point', others[randomInt(others.length)].id) : this.shout(p.id, 'notme');
      return this.shout(p.id, kind);
    });
  }

  // What one player is allowed to know. Hidden roles must never leave here.
  view(viewerId) {
    const me = this.player(viewerId);
    const open = this.phase === 'result';
    return {
      code: this.code,
      isPublic: this.isPublic,
      maxRounds: this.isPublic ? PUBLIC_ROUNDS : null,
      phase: this.phase,
      round: this.round,
      hostId: this.hostId,
      policeSeconds: this.policeSeconds,
      revealStep: this.revealStep,
      msLeft: this.deadline ? Math.max(0, this.deadline - Date.now()) : null,
      // how long everyone must still wait for Montu Bhai or someone's moment
      waitMs: Math.max(0, this.waitUntil - Date.now()),
      notice: this.notice,
      result: this.result,
      chits: this.chits.map((c) => ({ takenBy: c.takenBy })),
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        total: p.total,
        connected: p.connected,
        picked: p.chit !== null,
        role: open || p.revealed ? p.role : null,
        stars: p.stars,
      })),
      // the interrogation going on, if any; the question and answer are for everyone to hear
      jera: this.jera ? { policeId: this.jera.policeId, targetId: this.jera.targetId, q: this.jera.q, answer: this.jera.answer, msLeft: Math.max(0, this.jera.until - Date.now()) } : null,
      asked: this.asked,
      // a hunch is secret until the result (it is in result.hunches then)
      you: me ? { id: me.id, role: me.role, revealed: me.revealed, hunch: me.hunch } : null,
    };
  }
}
