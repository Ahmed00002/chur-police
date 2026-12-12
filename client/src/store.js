import { create } from 'zustand';
import { io } from 'socket.io-client';
import { ERRORS } from './text.js';
import { buildShow } from './show.js';
import { voiceLeftMs } from './story.js';
import { PUBLIC_PLAYERS } from '../../shared/rules.js';

const KEY = 'chor-police-seat';
const seat = {
  read() { try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; } },
  write(v) {
    try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } catch { /* private mode */ }
  },
};

export const useGame = create(() => ({ room: null, deadline: null, queue: null, show: null, showAt: 0, connected: false, error: null }));

export const socket = io();

const showError = (code) => useGame.setState({ error: ERRORS[code] ?? 'কাজটা করা গেল না' });

export async function send(event, data = {}) {
  let res;
  try {
    if (!socket.connected) throw new Error('offline');
    res = await socket.timeout(5000).emitWithAck(event, data);
  } catch {
    res = { ok: false, error: 'OFFLINE' };
  }
  if (!res.ok) showError(res.error);
  else useGame.setState({ error: null });
  if (res.ok && res.token) seat.write({ code: res.code, token: res.token });
  return res;
}

// Public matchmaking. The queue screen is shown from the first tap.
export async function findMatch(name) {
  useGame.setState({ queue: { names: [name], size: PUBLIC_PLAYERS, since: Date.now(), me: name }, error: null });
  const res = await send('match:find', { name });
  if (!res.ok) useGame.setState({ queue: null });
}

export function cancelMatch() {
  socket.emit('match:cancel');
  useGame.setState({ queue: null });
}

export function leave() {
  socket.emit('room:leave');
  seat.write(null);
  useGame.setState({ room: null, deadline: null, show: null, showAt: 0, error: null });
}

socket.on('connect', async () => {
  useGame.setState({ connected: true });
  const saved = seat.read();
  if (!saved) return;
  const res = await send('room:resume', saved);
  if (!res.ok && res.error === 'SEAT_GONE') {
    seat.write(null);
    useGame.setState({ room: null });
  }
});
socket.on('disconnect', () => useGame.setState({ connected: false, queue: null }));
socket.on('match:status', ({ names, size }) => {
  // a status that was already on the way when the player cancelled is ignored
  const { queue } = useGame.getState();
  if (queue) useGame.setState({ queue: { ...queue, names, size } });
});
socket.on('match:found', ({ code, token }) => {
  seat.write({ code, token });
  useGame.setState({ queue: null, error: null });
});
socket.on('match:failed', () => {
  useGame.setState({ queue: null });
  showError('BUSY');
});
socket.on('room:state', (room) => {
  const { room: before, show, showAt } = useGame.getState();
  let scene = { show: null, showAt: 0 };
  if (room.phase === 'result') {
    // the scene plays once; after a reload or a reconnect it is already over
    scene = before?.phase === 'result' && show
      ? { show, showAt }
      // the scene starts once Montu Bhai has finished whatever he was saying
      : { show: buildShow(room.result), showAt: before && before.phase !== 'result' ? performance.now() + voiceLeftMs() : -1e9 };
  }
  useGame.setState({ room, ...scene, deadline: room.msLeft === null ? null : Date.now() + room.msLeft });
});

export const showTime = () => (performance.now() - useGame.getState().showAt) / 1000;
export const skipShow = () => useGame.setState({ showAt: -1e9 });
socket.on('room:kicked', () => {
  seat.write(null);
  useGame.setState({ room: null, error: 'অন্য ট্যাবে এই খেলা খোলা হয়েছে' });
});
