import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createApp } from '../server/app.js';
import { Room } from '../server/room.js';

const T = { pickMs: 300, revealMs: 300, graceMs: 60, publicGraceMs: 60, secondMs: 20, resultMs: 20, fillMs: 80, botMinMs: 2, botMaxMs: 10, pickGapMs: 5, revealGapMs: { daroga: 5, citizen: 5, police: 5 }, revealIntroMs: { daroga: 5, police: 5 }, pickIntroMs: { first: 5, other: 5 }, guessIntroMs: 5, jeraAnswerMs: 30, jeraShowMs: 10 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (check, ms = 8000) => {
  const end = Date.now() + ms;
  while (!check()) { assert.ok(Date.now() < end, 'timed out'); await sleep(5); }
};

async function server(t, extra = {}) {
  const app = createApp({ timings: { ...T, ...extra } });
  await new Promise((r) => app.http.listen(0, r));
  const clients = [];
  t.after(async () => { clients.forEach((c) => c.socket.close()); await app.close(); });
  const open = () => {
    const c = { socket: connect(`http://localhost:${app.http.address().port}`, { transports: ['websocket'] }), state: null, seat: null, queue: null };
    c.socket.on('room:state', (s) => { c.state = s; });
    c.socket.on('match:found', (s) => { c.seat = s; });
    c.socket.on('match:status', (s) => { c.queue = s; });
    c.send = (event, data) => c.socket.timeout(2000).emitWithAck(event, data);
    clients.push(c);
    return c;
  };
  return { app, open };
}

test('alone in the queue: bots fill the match, it plays 5 rounds and ends by itself', async (t) => {
  const { app, open } = await server(t);
  const me = open();
  assert.ok((await me.send('match:find', { name: 'Numan' })).ok);
  await until(() => me.state?.phase === 'final');
  assert.equal(me.state.round, 5);
  assert.equal(me.state.players.length, 5);
  assert.equal(me.state.isPublic, true);
  assert.equal(me.state.hostId, null);
  assert.equal(new Set(me.state.players.map((p) => p.name)).size, 5);
  // clients are never told who is a bot
  assert.ok(!JSON.stringify(me.state).includes('isBot'));
  assert.equal((await me.send('game:again')).error, 'HOST_ONLY');
  assert.equal(app.rooms.size, 1);
});

test('while one person waits, bots walk in one by one by name and keep a seat free', async (t) => {
  const { open } = await server(t);
  const me = open();
  const seen = [];
  me.socket.on('match:status', (s) => seen.push(s.names));
  await me.send('match:find', { name: 'Numan' });
  await until(() => me.state);
  const before = seen.at(-1);
  // three arrived one at a time, with names, and one seat was still free
  assert.deepEqual(seen.map((n) => n.length), [1, 2, 3, 4]);
  assert.equal(before[0], 'Numan');
  // the bots who walked in are the ones who play
  for (const name of before) assert.ok(me.state.players.some((p) => p.name === name));
  assert.equal(me.state.players.length, 5);
  assert.ok(!JSON.stringify(seen).includes('isBot'));
});

test('a person who joins late takes a bot\'s seat before the match starts', async (t) => {
  const { app, open } = await server(t, { fillMs: 600 });
  const humans = Array.from({ length: 5 }, open);
  await humans[0].send('match:find', { name: 'First' });
  await until(() => humans[0].queue?.names.length === 4);
  for (let i = 1; i < 5; i++) await humans[i].send('match:find', { name: `Late${i}` });
  await until(() => humans.every((c) => c.state));
  const [room] = app.rooms.values();
  assert.ok(room.players.every((p) => !p.isBot));
});

test('five people match at once, without bots', async (t) => {
  const { app, open } = await server(t);
  const all = Array.from({ length: 5 }, open);
  for (let i = 0; i < 5; i++) await all[i].send('match:find', { name: `Human${i}` });
  await until(() => all.every((c) => c.state && c.seat));
  const [room] = app.rooms.values();
  assert.ok(room.players.every((p) => !p.isBot));
  const stranger = open();
  assert.equal((await stranger.send('room:join', { code: room.code, name: 'x' })).error, 'NO_ROOM');
});

test('cancel leaves the queue; a name is required', async (t) => {
  const { app, open } = await server(t);
  const me = open();
  assert.equal((await me.send('match:find', { name: '  ' })).error, 'NAME_REQUIRED');
  await me.send('match:find', { name: 'Numan' });
  await until(() => me.queue);
  await me.send('match:cancel');
  await sleep(150);
  assert.equal(me.state, null);
  assert.equal(app.rooms.size, 0);
});

test('a leaver is replaced and the match goes on; empty matches are removed', async (t) => {
  const { app, open } = await server(t);
  const a = open();
  const b = open();
  await a.send('match:find', { name: 'Aaa' });
  await b.send('match:find', { name: 'Bbb' });
  await until(() => a.state && b.seat);
  const [room] = app.rooms.values();
  b.socket.emit('room:leave');
  await until(() => !a.state.players.some((p) => p.name === 'Bbb'));
  assert.equal(room.players.length, 5);
  assert.equal(room.reconnect(b.seat.token).error, 'SEAT_GONE');
  await until(() => a.state.phase === 'final');
  a.socket.emit('room:leave');
  await until(() => app.rooms.size === 0);
});

test('private rooms never get bots', () => {
  const room = new Room('PRIV01', { timings: T });
  room.join('Solo');
  assert.equal(room.start(room.hostId).error, 'NEED_PLAYERS');
  assert.equal(room.players.length, 1);
  room.dispose();
});

test('too many requests are refused', async (t) => {
  const { open } = await server(t);
  const me = open();
  const results = [];
  for (let i = 0; i < 50; i++) results.push(await me.send('match:cancel'));
  assert.equal(results.at(-1).error, 'SLOW_DOWN');
});
