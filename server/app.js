import { createServer } from 'node:http';
import { randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { Server } from 'socket.io';
import { Room, TIMINGS, cleanName } from './room.js';
import { Matchmaker } from './matchmaker.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_ROOMS = 500;
// per connection: more than this many requests in the window are refused
const RATE = { events: 40, windowMs: 5000 };

export function createApp({ timings: custom } = {}) {
  const timings = custom ? Object.assign(custom, { ...TIMINGS, ...custom }) : TIMINGS;
  const app = express();
  const dist = fileURLToPath(new URL('../dist', import.meta.url));
  if (existsSync(dist)) app.use(express.static(dist));
  app.get('/health', (_req, res) => res.json({ ok: true }));

  const http = createServer(app);
  const io = new Server(http, { maxHttpBufferSize: 4096 });
  const rooms = new Map();

  const broadcast = (room) => {
    for (const socket of io.sockets.sockets.values()) {
      if (socket.data.code === room.code) socket.emit('room:state', room.view(socket.data.playerId));
    }
  };

  const createRoom = ({ isPublic = false } = {}) => {
    let code;
    do code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
    while (rooms.has(code));
    const room = new Room(code, {
      timings,
      isPublic,
      onChange: () => broadcast(room),
      onEmpty: () => rooms.delete(code),
      onEvent: (event, data) => {
        for (const socket of io.sockets.sockets.values()) if (socket.data.code === code) socket.emit(`room:${event}`, data);
      },
    });
    rooms.set(code, room);
    return room;
  };

  const sit = (socket, room, player) => {
    // A second tab with the same seat takes it over.
    for (const other of io.sockets.sockets.values()) {
      if (other !== socket && other.data.code === room.code && other.data.playerId === player.id) {
        other.data = {};
        other.emit('room:kicked');
      }
    }
    socket.data = { code: room.code, playerId: player.id };
    return { ok: true, code: room.code, token: player.token };
  };

  const matchmaker = new Matchmaker({
    timings,
    createRoom: () => (rooms.size >= MAX_ROOMS ? null : createRoom({ isPublic: true })),
    seat: (socket, room, player) => socket.emit('match:found', sit(socket, room, player)),
    broadcast,
  });

  io.on('connection', (socket) => {
    const current = () => rooms.get(socket.data.code);

    let windowStart = 0;
    let count = 0;
    const tooFast = () => {
      const now = Date.now();
      if (now - windowStart > RATE.windowMs) { windowStart = now; count = 0; }
      return ++count > RATE.events;
    };

    const leave = () => {
      matchmaker.remove(socket);
      const room = current();
      const id = socket.data.playerId;
      socket.data = {};
      if (!room) return;
      room.remove(id);
      broadcast(room);
    };

    const on = (event, handler) => {
      socket.on(event, (data, ack) => {
        const reply = typeof ack === 'function' ? ack : () => {};
        if (tooFast()) return reply({ ok: false, error: 'SLOW_DOWN' });
        const res = handler(data && typeof data === 'object' ? data : {});
        reply(res);
        const room = current();
        if (res.ok && room) broadcast(room);
      });
    };

    const inRoom = (action) => (data) => {
      const room = current();
      return room ? action(room, socket.data.playerId, data) : { ok: false, error: 'NO_ROOM' };
    };

    on('room:create', ({ name }) => {
      if (rooms.size >= MAX_ROOMS) return { ok: false, error: 'BUSY' };
      leave();
      const room = createRoom();
      const res = room.join(name);
      if (!res.ok) { rooms.delete(room.code); return res; }
      return sit(socket, room, res.player);
    });

    on('room:join', ({ code, name }) => {
      const room = rooms.get(String(code ?? '').toUpperCase().trim());
      if (!room || room.isPublic) return { ok: false, error: 'NO_ROOM' };
      if (socket.data.code === room.code) return { ok: false, error: 'ALREADY_IN' };
      const res = room.join(name);
      if (!res.ok) return res;
      leave();
      return sit(socket, room, res.player);
    });

    on('room:resume', ({ code, token }) => {
      const room = rooms.get(String(code ?? ''));
      if (!room) return { ok: false, error: 'SEAT_GONE' };
      const res = room.reconnect(String(token ?? ''));
      return res.ok ? sit(socket, room, res.player) : res;
    });

    socket.on('room:leave', () => leave());

    on('match:find', ({ name }) => {
      if (!cleanName(name)) return { ok: false, error: 'NAME_REQUIRED' };
      leave();
      // answered first, so the queue screen exists before a full queue starts the match
      queueMicrotask(() => matchmaker.add(socket, cleanName(name)));
      return { ok: true };
    });
    on('match:cancel', () => { matchmaker.remove(socket); return { ok: true }; });

    on('settings:update', inRoom((r, id, d) => r.setPoliceSeconds(id, d.policeSeconds)));
    on('game:start', inRoom((r, id) => r.start(id)));
    on('chit:pick', inRoom((r, id, d) => r.pick(id, d.chit)));
    on('role:reveal', inRoom((r, id) => r.reveal(id)));
    on('police:guess', inRoom((r, id, d) => r.guess(id, d.targetId)));
    on('shout', inRoom((r, id, d) => r.shout(id, d.kind, d.targetId)));
    on('goenda:hunch', inRoom((r, id, d) => r.hunch(id, d.targetId)));
    on('police:ask', inRoom((r, id, d) => r.ask(id, d.targetId)));
    on('jera:reply', inRoom((r, id, d) => r.reply(id, d.choice)));
    on('game:end', inRoom((r, id) => r.endGame(id)));
    on('game:again', inRoom((r, id) => r.again(id)));

    socket.on('disconnect', () => {
      matchmaker.remove(socket);
      const room = current();
      if (!room) return;
      room.disconnect(socket.data.playerId);
      broadcast(room);
    });
  });

  const close = () => new Promise((resolve) => {
    matchmaker.dispose();
    for (const room of rooms.values()) room.dispose();
    rooms.clear();
    io.close(() => resolve());
  });

  return { http, io, rooms, close };
}
