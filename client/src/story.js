// The story layer on top of the game: the narrator's subtitle, players' bubbles,
// short gestures, a camera shot to hold, and the random event of each round.
// Nothing here changes the game; it only decides what is seen and heard.
import { create } from 'zustand';
import { playVoice, stopVoice } from './sound.js';
import { voiceWait } from '../../shared/voices.js';

export const useStory = create(() => ({
  line: null, // { text, kind, key }
  bubbles: {}, // id -> { text, until, key }
  gestures: {}, // id -> { arms, clip, until }
  shot: null, // { type, id, until }
  dark: false,
  event: null, // { type, at }
}));

const now = () => performance.now();
let lines = [];
let lineTimer = null;
let voiceEnds = 0;
let key = 0;

function next() {
  const item = lines.shift();
  lineTimer = null;
  if (!item) { useStory.setState({ line: null }); return; }
  useStory.setState({ line: { ...item, key: ++key } });
  if (item.voice) playVoice(item.voice, { far: item.kind === 'far' });
  // a recorded line is always heard to the end before anything else is said
  const ms = item.voice ? voiceWait(item.voice) : item.ms;
  if (item.voice) voiceEnds = now() + ms;
  lineTimer = setTimeout(() => { item.then?.(); next(); }, ms);
}

// Lines are said one after another, never over each other.
// `voice` names a recorded line (client/public/sounds/n-<voice>.mp3), played when the line shows.
// `now` drops lines still waiting (the one being said is always finished).
// `then` runs once the line is over, for what should happen after Montu Bhai has spoken.
export function say(text, { ms = 2600, kind = 'narrator', now: urgent = false, voice = null, then = null } = {}) {
  if (urgent) lines = lines.filter((l) => l.then);
  lines.push({ text, kind, ms, voice, then });
  if (!lineTimer) next();
}

// How long Montu Bhai still needs to finish the line he is saying.
export const voiceLeftMs = () => Math.max(0, voiceEnds - now());

export function bubble(id, text, ms = 2000) {
  const { bubbles } = useStory.getState();
  useStory.setState({ bubbles: { ...bubbles, [id]: { text, until: now() + ms, key: ++key } } });
  setTimeout(() => {
    const b = useStory.getState().bubbles;
    if (b[id] && b[id].until <= now() + 20) {
      const rest = { ...b };
      delete rest[id];
      useStory.setState({ bubbles: rest });
    }
  }, ms + 30);
}

export function gesture(id, look, ms = 1800) {
  const { gestures } = useStory.getState();
  useStory.setState({ gestures: { ...gestures, [id]: { ...look, until: now() + ms } } });
}

export const gestureOf = (id) => {
  const g = useStory.getState().gestures[id];
  return g && g.until > now() ? g : null;
};

export function holdShot(type, id, ms) {
  useStory.setState({ shot: { type, id, from: now(), until: now() + ms } });
}

export const shotNow = () => {
  const s = useStory.getState().shot;
  return s && s.until > now() ? s : null;
};

export function happen(type) {
  useStory.setState({ event: { type, at: now() } });
}

export function resetStory() {
  lines = [];
  clearTimeout(lineTimer);
  lineTimer = null;
  stopVoice();
  voiceEnds = 0;
  useStory.setState({ line: null, bubbles: {}, gestures: {}, shot: null, dark: false, event: null });
}

// The same small event for everyone in a room: it comes from the room code and round.
export const EVENTS = ['ma', 'dark', 'murgi'];
export function eventFor(code, round) {
  let h = round * 7919;
  for (const c of String(code)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return EVENTS[h % EVENTS.length];
}
