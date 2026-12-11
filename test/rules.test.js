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
  await sleep(250);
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
