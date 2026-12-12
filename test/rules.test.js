import test from 'node:test';
import assert from 'node:assert/strict';
import { dealRoles, pointsFor } from '../server/game.js';
import { Room } from '../server/room.js';

const T = { pickMs: 40, revealMs: 40, graceMs: 80, secondMs: 2 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeRoom(n, timings = T) {
  const room = new Room('TEST01', { timings });
  for (let i = 0; i < n; i++) assert.ok(room.join(`P${i}`).ok);
  return room;
}
const by = (room, role) => room.byRole(role)[0];
function playToGuess(room) {
  assert.ok(room.start(room.hostId).ok);
  room.players.forEach((p, i) => assert.ok(room.pick(p.id, i).ok));
  for (const role of ['daroga', 'citizen', 'police']) {
    for (const p of room.byRole(role)) assert.ok(room.reveal(p.id).ok);
  }
  assert.equal(room.phase, 'guess');
}

test('5-10 players get one of each key role, rest citizen', () => {
  for (let n = 5; n <= 10; n++) {
    const d = dealRoles(n);
    for (const r of ['chur', 'police', 'daroga', 'dakait']) assert.equal(d.filter((x) => x === r).length, 1);
    assert.equal(d.filter((x) => x === 'citizen').length, n - 4);
  }
  assert.throws(() => dealRoles(4));
  assert.throws(() => dealRoles(11));
});

test('points', () => {
  assert.deepEqual(['police', 'chur', 'daroga', 'dakait', 'citizen'].map((r) => pointsFor(r, true)), [500, 0, 1200, 800, 1000]);
  assert.deepEqual(['police', 'chur'].map((r) => pointsFor(r, false)), [0, 500]);
});

test('full rounds for 5, 7 and 10 players, unlimited rounds add up', () => {
  for (const n of [5, 7, 10]) {
    const room = makeRoom(n);
    for (let round = 1; round <= 3; round++) {
      playToGuess(room);
      assert.ok(room.guess(by(room, 'police').id, by(room, 'chur').id).ok);
      assert.equal(room.round, round);
    }
    const sum = room.players.reduce((a, p) => a + p.total, 0);
    assert.equal(sum, 3 * (1200 + 800 + 500 + (n - 4) * 1000));
    room.dispose();
  }
});

test('start rules: host only, 5 players, max 10, duplicate names', () => {
  const room = makeRoom(4);
  assert.equal(room.start(room.hostId).error, 'NEED_PLAYERS');
  room.join('P0');
  assert.equal(room.players[4].name, 'P0 2');
  assert.equal(room.start(room.players[1].id).error, 'HOST_ONLY');
  for (let i = 5; i < 10; i++) room.join('x' + i);
  assert.equal(room.join('late').error, 'ROOM_FULL');
});

test('hidden roles never appear in another player view', () => {
  const room = makeRoom(6);
  room.start(room.hostId);
  room.players.forEach((p, i) => room.pick(p.id, i));
  for (const viewer of room.players) {
    const view = room.view(viewer.id);
    assert.ok(view.players.every((p) => p.role === null));
    assert.deepEqual(Object.keys(view.chits[0]), ['takenBy']);
    assert.equal(view.you.role, viewer.role);
    const text = JSON.stringify(view);
    for (const other of room.players) if (other !== viewer) assert.ok(!text.includes(other.token));
  }
  for (const role of ['daroga', 'citizen', 'police']) for (const p of room.byRole(role)) room.reveal(p.id);
  assert.equal(room.view(room.players[0].id).players.filter((p) => p.role === null).length, 2);
  room.dispose();
});

test('reveal order is enforced and join is blocked mid round', () => {
  const room = makeRoom(5);
  room.start(room.hostId);
  assert.equal(room.join('late').error, 'IN_ROUND');
  room.players.forEach((p, i) => room.pick(p.id, i));
  assert.equal(room.reveal(by(room, 'police').id).error, 'NOT_YOUR_TURN');
  assert.equal(room.reveal(by(room, 'chur').id).error, 'NOT_YOUR_TURN');
  room.dispose();
});

test('chit can be taken once, one chit per player', () => {
  const room = makeRoom(5);
  room.start(room.hostId);
  const [a, b] = room.players;
  assert.ok(room.pick(a.id, 0).ok);
  assert.equal(room.pick(b.id, 0).error, 'CHIT_TAKEN');
  assert.equal(room.pick(a.id, 1).error, 'ALREADY_PICKED');
  assert.equal(room.pick(b.id, 99).error, 'BAD_VALUE');
  assert.equal(room.pick(b.id, '__proto__').error, 'BAD_VALUE');
  room.dispose();
});

test('only police guesses, only a suspect, only once', () => {
  const room = makeRoom(5);
  playToGuess(room);
  const police = by(room, 'police').id;
  assert.equal(room.guess(by(room, 'chur').id, by(room, 'dakait').id).error, 'NOT_YOUR_TURN');
  assert.equal(room.guess(police, by(room, 'daroga').id).error, 'BAD_VALUE');
  assert.ok(room.guess(police, by(room, 'dakait').id).ok);
  assert.equal(by(room, 'chur').total, 500);
  assert.equal(by(room, 'police').total, 0);
  assert.equal(room.guess(police, by(room, 'chur').id).ok, false);
});

test('timers: auto pick, auto reveal, police timeout counts as wrong', async () => {
  const room = makeRoom(5);
  room.setPoliceSeconds(room.hostId, 15);
  room.start(room.hostId);
  // the whole chain takes about 190 ms; under load timers can run late, so wait for it
  for (let waited = 0; room.phase !== 'result' && waited < 2000; waited += 10) await sleep(10);
  assert.equal(room.phase, 'result');
  assert.equal(room.result.timedOut, true);
  assert.equal(by(room, 'chur').total, 500);
});

test('police seconds only 15 or 30', () => {
  const room = makeRoom(5);
  assert.equal(room.setPoliceSeconds(room.hostId, 20).error, 'BAD_VALUE');
  assert.ok(room.setPoliceSeconds(room.hostId, 15).ok);
});

test('disconnect: host passes on, reconnect keeps seat and role', () => {
  const room = makeRoom(5, { ...T, graceMs: 5000 });
  room.start(room.hostId);
  const host = room.players[0];
  room.pick(host.id, 0);
  const role = host.role;
  room.disconnect(host.id);
  assert.equal(room.hostId, room.players[1].id);
  assert.equal(room.reconnect(host.token).player.role, role);
  assert.equal(room.reconnect('nope').error, 'SEAT_GONE');
  room.dispose();
});

test('player not back in time: round cancelled, no points', async () => {
  const room = makeRoom(5, { ...T, pickMs: 5000 });
  room.start(room.hostId);
  room.disconnect(room.players[2].id);
  await sleep(150);
  assert.equal(room.phase, 'lobby');
  assert.equal(room.players.length, 4);
  assert.equal(room.round, 0);
  assert.equal(room.notice.type, 'CANCELLED');
  assert.ok(room.players.every((p) => p.total === 0 && p.role === null));
});

test('end game and play again', () => {
  const room = makeRoom(5);
  assert.equal(room.endGame(room.hostId).error, 'WRONG_PHASE');
  playToGuess(room);
  assert.equal(room.endGame(room.hostId).error, 'WRONG_PHASE');
  room.guess(by(room, 'police').id, by(room, 'chur').id);
  assert.ok(room.endGame(room.hostId).ok);
  assert.ok(room.again(room.hostId).ok);
  assert.ok(room.players.every((p) => p.total === 0));
});

test('one reveal at a time: nobody stands up until the previous moment is over', async () => {
  const gaps = { ...T, revealMs: 5000, pickGapMs: 30, revealGapMs: { daroga: 80, citizen: 80, police: 80 } };
  const room = makeRoom(6, gaps);
  room.start(room.hostId);
  room.players.forEach((p, i) => room.pick(p.id, i));
  // a short breath after the last chit before anyone stands up
  assert.equal(room.phase, 'pick');
  await sleep(60);
  assert.equal(room.revealStep, 'daroga');
  assert.ok(room.reveal(by(room, 'daroga').id).ok);
  // the citizens wait for the daroga's moment, and the clients are told how long
  assert.equal(room.revealStep, 'daroga');
  assert.ok(room.view(room.hostId).waitMs > 0);
  await sleep(120);
  assert.equal(room.revealStep, 'citizen');
  const [c1, c2] = room.byRole('citizen');
  assert.ok(room.reveal(c1.id).ok);
  assert.equal(room.reveal(c2.id).error, 'WAIT');
  await sleep(120);
  assert.ok(room.reveal(c2.id).ok);
  await sleep(120);
  assert.ok(room.reveal(by(room, 'police').id).ok);
  // the police's turn starts only after the police's own moment
  assert.equal(room.phase, 'reveal');
  await sleep(120);
  assert.equal(room.phase, 'guess');
  room.dispose();
});

test('when the reveal time runs out the rest stand up one by one', async () => {
  const room = makeRoom(6, { ...T, revealMs: 20, revealGapMs: { daroga: 50, citizen: 50, police: 50 } });
  room.start(room.hostId);
  room.players.forEach((p, i) => room.pick(p.id, i));
  await sleep(40);
  // the daroga was stood up by the timer; the citizens are not all up at once
  assert.equal(by(room, 'daroga').revealed, true);
  await sleep(60);
  const up = room.byRole('citizen').filter((p) => p.revealed).length;
  assert.ok(up < 2, `citizens up together: ${up}`);
  for (let waited = 0; room.phase !== 'guess' && waited < 2000; waited += 10) await sleep(10);
  assert.equal(room.phase, 'guess');
  room.dispose();
});

test('nobody stands up while the narrator is still calling the step', async () => {
  const room = makeRoom(5, { ...T, revealMs: 5000, revealIntroMs: { daroga: 60, police: 60 } });
  room.start(room.hostId);
  room.players.forEach((p, i) => room.pick(p.id, i));
  assert.equal(room.revealStep, 'daroga');
  assert.equal(room.reveal(by(room, 'daroga').id).error, 'WAIT');
  await sleep(90);
  assert.ok(room.reveal(by(room, 'daroga').id).ok);
  room.dispose();
});

test('chits stay shut while the narrator says "chit tolo", and the police wait for their line', async () => {
  const room = makeRoom(5, { ...T, pickIntroMs: { first: 60, other: 60 }, guessIntroMs: 60 });
  room.start(room.hostId);
  assert.equal(room.pick(room.players[0].id, 0).error, 'WAIT');
  await sleep(90);
  room.players.forEach((p, i) => assert.ok(room.pick(p.id, i).ok));
  for (const role of ['daroga', 'citizen', 'police']) for (const p of room.byRole(role)) room.reveal(p.id);
  assert.equal(room.phase, 'guess');
  assert.equal(room.guess(by(room, 'police').id, by(room, 'chur').id).error, 'WAIT');
  await sleep(90);
  assert.ok(room.guess(by(room, 'police').id, by(room, 'chur').id).ok);
  room.dispose();
});

test('a public result lasts as long as its scene and the score line', async () => {
  const { resultMs, sceneMarks } = await import('../shared/scene.js');
  for (const result of [{ correct: true, timedOut: false }, { correct: false, timedOut: false }, { correct: false, timedOut: true }]) {
    assert.ok(resultMs(result) > sceneMarks(result).end * 1000 + 2000);
  }
});

test('every narrator line has a recording, and shared/voices.js matches the files (run npm run voices)', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const { mp3Ms } = await import('../scripts/voices.js');
  const { VOICE_MS } = await import('../shared/voices.js');
  const dir = new URL('../client/public/sounds/', import.meta.url);
  const src = readFileSync(new URL('../client/src/sound.js', import.meta.url), 'utf8');
  const keys = [...src.match(/export const VOICES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith('.mp3.mp3')), []);
  for (const key of keys) {
    const ms = mp3Ms(readFileSync(new URL(`n-${key}.mp3`, dir)));
    assert.ok(Math.abs((VOICE_MS[key] ?? -1e9) - ms) < 30, `n-${key}.mp3 is ${ms} ms but shared/voices.js says ${VOICE_MS[key]}`);
  }
});

test('after the beating the thief leaves it to Allah; only the police beg pardon', async () => {
  const { buildShow } = await import('../client/src/show.js');
  const clips = (show) => show.sounds.map((s) => s.clip);
  const caught = buildShow({ correct: true, timedOut: false });
  const wrong = buildShow({ correct: false, timedOut: false });
  assert.ok(clips(caught).includes('bicharDilam'));
  assert.ok(!clips(caught).includes('maaf'));
  assert.ok(clips(wrong).includes('maaf'));
  assert.ok(!clips(wrong).includes('bicharDilam'));
  // Montu Bhai's last line waits for the thief to finish
  const bichar = caught.sounds.find((s) => s.clip === 'bicharDilam');
  const last = caught.sounds.find((s) => s.clip === 'n-caughtEnd');
  assert.ok(last.t >= bichar.t + bichar.len);
});

// a room in the police's turn, everyone's role known to the test
function toGuess(timings = T) {
  const room = makeRoom(6, timings);
  room.start(room.hostId);
  room.players.forEach((p, i) => room.pick(p.id, i));
  for (const role of ['daroga', 'citizen', 'police']) for (const p of room.byRole(role)) room.reveal(p.id);
  assert.equal(room.phase, 'guess');
  return room;
}

test('shouts: anyone in a round, known kinds only, a cooldown, and they go to the room as an event', () => {
  const events = [];
  const room = makeRoom(5, T);
  room.onEvent = (e, d) => events.push([e, d]);
  const [a, b] = room.players;
  assert.equal(room.shout(a.id, 'notme').error, 'WRONG_PHASE');
  room.start(room.hostId);
  assert.ok(room.shout(a.id, 'notme').ok);
  assert.equal(room.shout(a.id, 'laugh').error, 'SLOW_DOWN');
  assert.equal(room.shout(b.id, 'swear').error, 'BAD_VALUE');
  assert.equal(room.shout(b.id, 'point', b.id).error, 'BAD_VALUE');
  assert.ok(room.shout(b.id, 'point', a.id).ok);
  assert.deepEqual(events, [['shout', { id: a.id, kind: 'notme', targetId: null }], ['shout', { id: b.id, kind: 'point', targetId: a.id }]]);
  // a shout says nothing about roles
  assert.ok(!JSON.stringify(events).includes('role'));
  room.dispose();
});

test('goenda: daroga and citizens name a suspect once, in secret; a right hunch earns a star', () => {
  const room = toGuess();
  const chur = by(room, 'chur');
  const dakait = by(room, 'dakait');
  const [c1, c2] = room.byRole('citizen');
  assert.equal(room.hunch(by(room, 'police').id, chur.id).error, 'NOT_YOUR_TURN');
  assert.equal(room.hunch(chur.id, dakait.id).error, 'NOT_YOUR_TURN');
  assert.equal(room.hunch(c1.id, by(room, 'daroga').id).error, 'BAD_VALUE');
  assert.ok(room.hunch(c1.id, chur.id).ok);
  assert.equal(room.hunch(c1.id, dakait.id).error, 'ALREADY_PICKED');
  assert.ok(room.hunch(c2.id, dakait.id).ok);
  // only the one who made it can see a hunch before the result
  assert.equal(room.view(c1.id).you.hunch, chur.id);
  assert.ok(!JSON.stringify(room.view(by(room, 'police').id)).includes(`"hunch":"`));
  room.guess(by(room, 'police').id, dakait.id);
  assert.equal(c1.stars, 1);
  assert.equal(c2.stars, 0);
  assert.equal(room.result.hunches[c1.id], chur.id);
  // stars do not touch the points
  assert.equal(c1.total, 1000);
  room.dispose();
});

test('jera: the police question each suspect once, the clock stops, and nobody is caught mid-question', async () => {
  const room = toGuess({ ...T, secondMs: 1000, jeraAnswerMs: 60, jeraShowMs: 40 });
  const police = by(room, 'police');
  const chur = by(room, 'chur');
  const before = room.deadline;
  assert.equal(room.ask(chur.id, police.id).error, 'NOT_YOUR_TURN');
  assert.equal(room.ask(police.id, by(room, 'daroga').id).error, 'BAD_VALUE');
  assert.ok(room.ask(police.id, chur.id).ok);
  assert.ok(room.deadline >= before + 90);
  assert.equal(room.view(police.id).jera.targetId, chur.id);
  assert.equal(room.guess(police.id, chur.id).error, 'WAIT');
  assert.equal(room.reply(by(room, 'dakait').id, 0).error, 'NOT_YOUR_TURN');
  assert.equal(room.reply(chur.id, 7).error, 'BAD_VALUE');
  assert.ok(room.reply(chur.id, 2).ok);
  assert.equal(room.view(police.id).jera.answer, 2);
  // everyone hears the answer first
  assert.equal(room.guess(police.id, chur.id).error, 'WAIT');
  await sleep(60);
  assert.equal(room.jera, null);
  assert.equal(room.ask(police.id, chur.id).error, 'ALREADY_ASKED');
  // no answer in time: one is given anyway
  assert.ok(room.ask(police.id, by(room, 'dakait').id).ok);
  await sleep(80);
  assert.ok(Number.isInteger(room.jera?.answer ?? 0));
  await sleep(60);
  assert.ok(room.guess(police.id, chur.id).ok);
  room.dispose();
});
