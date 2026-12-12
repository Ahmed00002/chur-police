import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createApp } from '../server/app.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('five sockets play a round; roles stay private; reload keeps seat', async (t) => {
  const app = createApp({ timings: { pickMs: 5000, revealMs: 5000, graceMs: 5000, secondMs: 1000, pickGapMs: 0, revealGapMs: {}, revealIntroMs: {}, pickIntroMs: {}, guessIntroMs: 0 } });
  await new Promise((r) => app.http.listen(0, r));
  const url = `http://localhost:${app.http.address().port}`;
  const clients = [];
  t.after(async () => { clients.forEach((c) => c.socket.close()); await app.close(); });

  const open = () => {
    const c = { socket: connect(url, { transports: ['websocket'] }), state: null };
    c.socket.on('room:state', (s) => { c.state = s; });
    c.send = (event, data) => c.socket.timeout(2000).emitWithAck(event, data);
    clients.push(c);
    return c;
  };

  const host = open();
  const made = await host.send('room:create', { name: 'Host' });
  assert.match(made.code, /^[A-Z2-9]{6}$/);
  const players = [host];
  const tokens = [made.token];
  for (let i = 1; i < 5; i++) {
    const c = open();
    const res = await c.send('room:join', { code: made.code.toLowerCase(), name: 'P' + i });
    assert.ok(res.ok);
    players.push(c);
    tokens.push(res.token);
  }
  assert.equal((await players[1].send('game:start', null)).error, 'HOST_ONLY');
  assert.ok((await host.send('game:start')).ok);
  for (let i = 0; i < 5; i++) assert.ok((await players[i].send('chit:pick', { chit: i })).ok);
  await sleep(100);

  for (const p of players) {
    assert.ok(p.state.you.role);
    assert.ok(p.state.players.every((x) => x.role === null));
  }
  const find = (role) => players.filter((p) => p.state.you.role === role);

  // reload one player
  const i = 2;
  const before = players[i].state.you.role;
  players[i].socket.close();
  const back = open();
  assert.ok((await back.send('room:resume', { code: made.code, token: tokens[i] })).ok);
  await sleep(100);
  assert.equal(back.state.you.role, before);
  players[i] = back;

  for (const role of ['daroga', 'citizen', 'police']) {
    for (const p of find(role)) assert.ok((await p.send('role:reveal')).ok);
    await sleep(60);
  }
  const police = find('police')[0];
  assert.equal(police.state.phase, 'guess');
  // a shout reaches everyone in the room, and says nothing about roles
  const heard = [];
  for (const p of players) p.socket.once('room:shout', (e) => heard.push(e));
  const chur = find('chur')[0];
  assert.ok((await chur.send('shout', { kind: 'notme' })).ok);
  await sleep(100);
  assert.equal(heard.length, 5);
  assert.deepEqual(Object.keys(heard[0]).sort(), ['id', 'kind', 'targetId']);
  assert.ok((await police.send('police:guess', { targetId: find('chur')[0].state.you.id })).ok);
  await sleep(100);
  for (const p of players) {
    assert.equal(p.state.phase, 'result');
    assert.equal(p.state.result.correct, true);
    assert.ok(p.state.players.every((x) => x.role));
  }
  // junk input must not crash the server
  for (const junk of [null, 5, 'x', [], { chit: {} }]) assert.equal((await back.send('chit:pick', junk)).ok, false);
});
