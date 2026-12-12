import { randomUUID, randomInt } from 'node:crypto';
import { MIN_PLAYERS, MAX_PLAYERS, POLICE_SECONDS, REVEAL_ORDER, PUBLIC_ROUNDS, PUBLIC_POLICE_SECONDS } from '../shared/rules.js';
import { botName } from './bots.js';
import { dealRoles, pointsFor } from './game.js';
import { voiceWait } from '../shared/voices.js';
import { resultMs } from '../shared/scene.js';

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
  constructor(code, { timings = TIMINGS, onChange = () => {}, onEmpty = () => {}, isPublic = false } = {}) {
    this.code = code;
    this.isPublic = isPublic;
    this.botTimers = new Set();
    this.timings = timings;
    this.onChange = onChange;
    this.onEmpty = onEmpty;
    this.players = [];
    this.hostId = null;
    this.policeSeconds = isPublic ? PUBLIC_POLICE_SECONDS : 30;
    this.phase = 'lobby';
    this.round = 0;
    this.notice = null;
    this.timer = null;
    this.deadline = null;
    this.lockTimer = null;
    this.resetRound();
  }

  resetRound() {
    clearTimeout(this.timer);
    clearTimeout(this.lockTimer);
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
      total: 0, connected: true, graceTimer: null, role: null, revealed: false, chit: null,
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
    for (const p of this.players) p.total = 0;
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
    if (this.waiting()) return fail('WAIT');
    const target = this.player(targetId);
    if (!target || (target.role !== 'chur' && target.role !== 'dakait')) return fail('BAD_VALUE');
    this.finish(target);
    return OK;
  }

  // target = null means time ran out, which counts as a wrong guess.
  finish(target) {
    clearTimeout(this.timer);
    this.deadline = null;
    const correct = target?.role === 'chur';
    const points = {};
    for (const p of this.players) {
      points[p.id] = pointsFor(p.role, correct);
      p.total += points[p.id];
    }
    this.result = { correct, timedOut: !target, targetId: target?.id ?? null, points };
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
      // bots are woken after Montu Bhai's line, then think a little
      this.botLater(Math.min(min * 2, limit), Math.min(max * 1.5, limit), () => {
        const suspects = this.players.filter((x) => !x.revealed && x.id !== p.id);
        return this.guess(p.id, suspects[randomInt(suspects.length || 1)]?.id);
      });
    }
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
      })),
      you: me ? { id: me.id, role: me.role, revealed: me.revealed } : null,
    };
  }
}
