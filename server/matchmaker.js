import { PUBLIC_PLAYERS } from '../shared/rules.js';

// One queue. A match starts when it is full, or after fillMs with bots in the empty seats.
export class Matchmaker {
  constructor({ timings, createRoom, seat, broadcast }) {
    Object.assign(this, { timings, createRoom, seat, broadcast });
    this.queue = [];
    this.timer = null;
    this.deadline = null;
  }

  add(socket, name) {
    if (!socket.connected || this.queue.some((q) => q.socket === socket)) return;
    this.queue.push({ socket, name });
    if (this.queue.length >= PUBLIC_PLAYERS) return this.startMatch();
    if (!this.timer) this.arm();
    this.announce();
  }

  remove(socket) {
    const before = this.queue.length;
    this.queue = this.queue.filter((q) => q.socket !== socket);
    if (this.queue.length === before) return;
    if (!this.queue.length) this.disarm();
    this.announce();
  }

  arm() {
    this.deadline = Date.now() + this.timings.fillMs;
    this.timer = setTimeout(() => this.startMatch(), this.timings.fillMs);
  }

  disarm() {
    clearTimeout(this.timer);
    this.timer = null;
    this.deadline = null;
  }

  announce() {
    const status = {
      names: this.queue.map((q) => q.name),
      size: PUBLIC_PLAYERS,
      msLeft: this.deadline ? Math.max(0, this.deadline - Date.now()) : 0,
    };
    for (const { socket } of this.queue) socket.emit('match:status', status);
  }

  startMatch() {
    this.disarm();
    const humans = this.queue.splice(0, PUBLIC_PLAYERS);
    if (!humans.length) return;
    const room = this.createRoom();
    if (!room) {
      for (const { socket } of humans) socket.emit('match:failed');
      return;
    }
    const seated = humans.map(({ socket, name }) => ({ socket, player: room.join(name).player }));
    while (room.players.length < PUBLIC_PLAYERS) room.addBot();
    // shuffle the seats so bots are not always the last ones round the circle
    room.players.sort(() => Math.random() - 0.5);
    room.round = 0;
    room.startRound();
    for (const { socket, player } of seated) this.seat(socket, room, player);
    this.broadcast(room);
    if (this.queue.length) { this.arm(); this.announce(); }
  }

  dispose() {
    this.disarm();
    this.queue = [];
  }
}
