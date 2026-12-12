import { PUBLIC_PLAYERS } from '../shared/rules.js';
import { botName } from './bots.js';

// When, as a share of fillMs, a bot walks into the yard while people wait.
// One seat always stays free for a person until the match starts.
const BOT_ARRIVALS = [0.3, 0.5, 0.7];

// One queue. A match starts when it is full, or after fillMs with bots in the empty seats.
// Bots arrive one by one while people wait, so the waiting screen can name them.
export class Matchmaker {
  constructor({ timings, createRoom, seat, broadcast }) {
    Object.assign(this, { timings, createRoom, seat, broadcast });
    this.queue = [];
    this.bots = [];
    this.botTimers = [];
    this.timer = null;
    this.deadline = null;
    this.order = 0;
  }

  add(socket, name) {
    if (!socket.connected || this.queue.some((q) => q.socket === socket)) return;
    this.queue.push({ socket, name, at: this.order++ });
    if (this.queue.length >= PUBLIC_PLAYERS) return this.startMatch();
    // a person always gets a seat: the latest bot gives one up
    while (this.queue.length + this.bots.length > PUBLIC_PLAYERS - 1) this.bots.pop();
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
    this.botTimers = BOT_ARRIVALS.map((share) => setTimeout(() => this.botArrives(), this.timings.fillMs * share));
  }

  disarm() {
    clearTimeout(this.timer);
    this.botTimers.forEach(clearTimeout);
    this.botTimers = [];
    this.bots = [];
    this.timer = null;
    this.deadline = null;
  }

  botArrives() {
    if (!this.queue.length || this.queue.length + this.bots.length >= PUBLIC_PLAYERS - 1) return;
    this.bots.push({ name: botName(this.waiting()), at: this.order++ });
    this.announce();
  }

  // everyone in the yard, in the order they came
  waiting() {
    return [...this.queue, ...this.bots].sort((a, b) => a.at - b.at);
  }

  announce() {
    const status = {
      names: this.waiting().map((q) => q.name),
      size: PUBLIC_PLAYERS,
      msLeft: this.deadline ? Math.max(0, this.deadline - Date.now()) : 0,
    };
    for (const { socket } of this.queue) socket.emit('match:status', status);
  }

  startMatch() {
    const bots = this.bots;
    this.disarm();
    const humans = this.queue.splice(0, PUBLIC_PLAYERS);
    if (!humans.length) return;
    const room = this.createRoom();
    if (!room) {
      for (const { socket } of humans) socket.emit('match:failed');
      return;
    }
    const seated = humans.map(({ socket, name }) => ({ socket, player: room.join(name).player }));
    for (const bot of bots) if (room.players.length < PUBLIC_PLAYERS) room.addBot(bot.name);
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
