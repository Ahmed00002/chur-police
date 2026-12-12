import { useEffect, useRef, useState } from 'react';
import { MIN_PLAYERS, MAX_PLAYERS, POINTS, POLICE_SECONDS } from '../../../shared/rules.js';
import { send, leave, findMatch, showTime, skipShow, useGame } from '../store.js';
import { ROLE, num } from '../text.js';
import Tools from './Tools.jsx';
import { JERA, REACT_COOLDOWN_MS } from '../../../shared/fun.js';

function Timer({ room }) {
  const deadline = useGame((s) => s.deadline);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((x) => x + 1), 200);
    return () => clearInterval(id);
  }, []);
  if (!deadline) return null;
  const left = Math.max(0, (deadline - Date.now()) / 1000);
  const total = room.phase === 'pick' ? 15 : room.phase === 'guess' ? room.policeSeconds : 10;
  const s = Math.ceil(left);
  return (
    <div className={`timer ${s <= 5 ? 'low' : ''}`} style={{ '--p': `${Math.min(100, (left / total) * 100)}%` }}>
      <span>{num(s)}</span>
    </div>
  );
}

const TITLE = {
  pick: () => 'চিট তোলার পালা',
  reveal: (room) => `${ROLE[room.revealStep]} পরিচয় দিচ্ছে`,
  guess: () => 'পুলিশ চোর খুঁজছে',
};

export function TopBar({ room }) {
  const [asking, setAsking] = useState(false);
  // leaving a public match gives the seat away, so ask until the match is over
  const mustAsk = room.isPublic ? room.phase !== 'final' : ['pick', 'reveal', 'guess'].includes(room.phase);
  return (
    <>
      <header className="top">
        <div className="badges">
          {!room.isPublic && <span className="pill">রুম <b>{room.code}</b></span>}
          {room.round > 0 && <span className="pill">রাউন্ড {num(room.round)}{room.maxRounds && `/${num(room.maxRounds)}`}</span>}
        </div>
        {!(room.isPublic && room.phase === 'result') && <Timer room={room} />}
        <Tools>
          <button className="round" aria-label="বের হন" onClick={() => (mustAsk ? setAsking(true) : leave())}>✕</button>
        </Tools>
      </header>
      {TITLE[room.phase] && <div className="banner" key={`${room.phase}-${room.revealStep}`}>{TITLE[room.phase](room)}</div>}
      {asking && (
        <div className="modal">
          <div className="board">
            <h2>খেলা ছেড়ে যাবেন?</h2>
            <p>{room.isPublic ? 'বের হলে আপনার জায়গায় অন্য কেউ খেলবে।' : 'বের হলে এই রাউন্ড বাতিল হবে।'}</p>
            <div className="row">
              <button className="btn red" onClick={leave}>বের হন</button>
              <button className="btn" onClick={() => setAsking(false)}>থাকুন</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function MyChit({ role, round }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [round]);
  if (!role) return null;
  return (
    <button className={`chit ${open ? 'open' : ''}`} onClick={() => setOpen(!open)}>
      {open
        ? <><b>{ROLE[role]}</b><span>{num(POINTS[role])} পয়েন্ট</span></>
        : <><b>আমার চিট</b><span>চাপ দিয়ে খুলুন</span></>}
    </button>
  );
}

function Lobby({ room, isHost }) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const link = `${location.origin}${location.pathname}?room=${room.code}`;
  const waiting = room.players.some((p) => !p.connected);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setManual(true); }
  };
  return (
    <div className="board compact">
      {room.notice && <p className="error">{room.notice.name} চলে যাওয়ায় রাউন্ড বাতিল হয়েছে</p>}
      <h2>{num(room.players.length)}/{num(MAX_PLAYERS)} জন বসেছে</h2>
      <div className="slots">
        {room.players.map((p) => <span key={p.id} className={p.connected ? '' : 'away'}>{p.id === room.hostId && '★ '}{p.name}</span>)}
      </div>
      <button className="btn blue" onClick={copy}>{copied ? 'লিংক কপি হয়েছে ✓' : 'বন্ধুদের লিংক পাঠান'}</button>
      {manual && <input readOnly value={link} onFocus={(e) => e.target.select()} aria-label="লিংক" />}
      <div className="row">
        <span>পুলিশের সময়</span>
        {POLICE_SECONDS.map((s) => (
          <button key={s} className={room.policeSeconds === s ? 'chip on' : 'chip'} disabled={!isHost}
            onClick={() => send('settings:update', { policeSeconds: s })}>{num(s)} সেকেন্ড</button>
        ))}
      </div>
      {isHost ? (
        <div className="row">
          <button className="btn green grow" disabled={room.players.length < MIN_PLAYERS || waiting} onClick={() => send('game:start')}>
            {room.players.length < MIN_PLAYERS ? `আরও ${num(MIN_PLAYERS - room.players.length)} জন লাগবে` : 'খেলা শুরু'}
          </button>
          {room.round > 0 && <button className="btn red" onClick={() => send('game:end')}>খেলা শেষ</button>}
        </div>
      ) : <p>হোস্ট শুরু করবে</p>}
    </div>
  );
}

function Pick({ room, me }) {
  if (me.picked) return <p className="hint">বাকিরা চিট তুলছে…</p>;
  // the chits stay shut while Montu Bhai says "chit tolo"
  const wait = room.waitMs > 0;
  return (
    <>
      <p className="hint">{wait ? 'মন্টু ভাই কী বলে শোনো…' : 'উড়ন্ত চিট ধরো! আগে যে ধরবে তার 🫳'}</p>
      <div className="row">
        {room.chits.map((c, i) => (
          <button key={i} className="chip paper" data-chit={i} disabled={!!c.takenBy || wait} onClick={() => send('chit:pick', { chit: i })}>{num(i + 1)}</button>
        ))}
      </div>
    </>
  );
}

function Reveal({ room }) {
  const { you, revealStep, waitMs } = room;
  if (you.role !== revealStep || you.revealed) return <p className="hint">অপেক্ষা করুন…</p>;
  // someone else is still standing up; the server tells us when it is over
  return waitMs > 0
    ? <button className="btn big" disabled>একটু দাঁড়াও…</button>
    : <button className="btn big pulse" onClick={() => send('role:reveal')}>আমি {ROLE[revealStep]}, দেখাই</button>;
}

// Shouts anyone can make while a round is on. The thief can shout "not me" too.
const SHOUTS = [['notme', '🙅', 'আমি না'], ['laugh', '😂', 'হাসি'], ['whisper', '🤫', 'ফিসফিস'], ['whistle', '😗', 'শিস']];
function ShoutBar({ room }) {
  const [cool, setCool] = useState(false);
  const [pointing, setPointing] = useState(false);
  const shout = (kind, targetId) => {
    setPointing(false);
    setCool(true);
    setTimeout(() => setCool(false), REACT_COOLDOWN_MS);
    send('shout', { kind, targetId });
  };
  const others = room.players.filter((p) => p.id !== room.you.id && (room.phase !== 'guess' || !p.role));
  if (pointing) {
    return (
      <div className="shouts">
        {others.map((p) => <button key={p.id} className="shout name" onClick={() => shout('point', p.id)}>👉 {p.name}</button>)}
        <button className="shout" aria-label="বাদ" onClick={() => setPointing(false)}>✕</button>
      </div>
    );
  }
  return (
    <div className="shouts">
      {SHOUTS.map(([kind, emoji, label]) => <button key={kind} className="shout" aria-label={label} title={label} disabled={cool} onClick={() => shout(kind)}>{emoji}</button>)}
      <button className="shout" aria-label="ওই যে চোর" title="ওই যে চোর!" disabled={cool} onClick={() => setPointing(true)}>👉</button>
    </div>
  );
}

// The suspect being questioned picks an answer.
function JeraReply({ jera }) {
  const q = JERA[jera.q];
  return (
    <div className="jera">
      <p className="hint">🔦 পুলিশ জেরা করছে: <b>{q.q}</b></p>
      <div className="row">
        {q.a.map((a, i) => <button key={a} className="btn" onClick={() => send('jera:reply', { choice: i })}>{a}</button>)}
      </div>
    </div>
  );
}

function Guess({ room }) {
  const { you, jera, asked = [] } = room;
  const suspects = room.players.filter((p) => !p.role);
  const wait = room.waitMs > 0;
  const name = (id) => room.players.find((p) => p.id === id)?.name;
  if (jera && jera.targetId === you.id && jera.answer === null) return <JeraReply jera={jera} />;
  if (you.role === 'police') {
    const busy = wait || !!jera;
    return (
      <>
        <p className="hint">{wait ? 'মন্টু ভাই কী বলে শোনো…' : jera ? `${name(jera.targetId)}-কে জেরা চলছে…` : 'চোর কে? ধরো, নাকি আগে জেরা করবে?'}</p>
        <div className="row">
          {suspects.map((p) => (
            <div key={p.id} className="suspect-pick">
              <button className="btn red big" data-suspect={p.id} disabled={busy} onClick={() => send('police:guess', { targetId: p.id })}>ধরো {p.name}</button>
              {!asked.includes(p.id) && <button className="btn blue small" data-ask={p.id} disabled={busy} onClick={() => send('police:ask', { targetId: p.id })}>🔦 জেরা</button>}
            </div>
          ))}
        </div>
      </>
    );
  }
  // the daroga and the citizens play goenda: a secret hunch, a star if right
  if (you.role === 'citizen' || you.role === 'daroga') {
    if (you.hunch) return <p className="hint">🕵️ তোমার ধারণা: {name(you.hunch)} (গোপন) 🤫</p>;
    return (
      <>
        <p className="hint">🕵️ গোয়েন্দা: তোমার ধারণা কে চোর? কেউ জানবে না</p>
        <div className="row">
          {suspects.map((p) => <button key={p.id} className="chip" data-hunch={p.id} onClick={() => send('goenda:hunch', { targetId: p.id })}>{p.name}</button>)}
        </div>
      </>
    );
  }
  return <p className="hint">চুপচাপ থাকো… নাকি ব্লাফ দেবে? 😏</p>;
}

function Scores({ players, points }) {
  const rows = [...players].sort((a, b) => b.total - a.total);
  const stars = players.some((p) => p.stars > 0);
  return (
    <div className="scroll">
      <table>
        <thead><tr><th>নাম</th>{points && <><th>রোল</th><th>এই রাউন্ড</th></>}{stars && <th>🕵️</th>}<th>মোট</th></tr></thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td>{points ? '' : `${num(1 + rows.filter((x) => x.total > p.total).length)}. `}{p.name}</td>
              {points && <><td>{ROLE[p.role]}</td><td>{num(points[p.id] ?? 0)}</td></>}
              {stars && <td>{p.stars ? `⭐${num(p.stars)}` : ''}</td>}
              <td><b>{num(p.total)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Verdict first, so the arrest or the escape can be watched; the score board follows.
function NextRound({ last }) {
  const deadline = useGame((s) => s.deadline);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.ceil((deadline - now) / 1000));
  const s = num(left);
  return (
    <>
      <span className="hint">{last ? `চূড়ান্ত ফল ${s} সেকেন্ডে` : `আরো এক রাউন্ড? ${s} সেকেন্ডে`}</span>
      {left > 0 && left <= 3 && <div className="countdown" key={left}>{s}</div>}
    </>
  );
}

function Result({ room, isHost }) {
  const { result, players } = room;
  const [board, setBoard] = useState(false);
  const timer = useRef();
  const show = useGame((s) => s.show);
  // the comedy scene plays first; the score board comes when it is over
  useEffect(() => {
    const wait = show ? Math.max(0, (show.end - showTime()) * 1000) + 800 : 0;
    timer.current = setTimeout(() => setBoard(true), wait);
    return () => clearTimeout(timer.current);
  }, [show]);
  const waiting = players.some((p) => !p.connected);
  const [playing, setPlaying] = useState(() => !!show && showTime() < show.end);
  const [arrest, setArrest] = useState(() => !!show && showTime() < show.marks.arrest);
  useEffect(() => {
    const id = setInterval(() => { setPlaying(!!show && showTime() < show.end); setArrest(!!show && showTime() < show.marks.arrest); }, 250);
    return () => clearInterval(id);
  }, [show]);
  const verdict = result.correct ? 'চোর ধরা পড়েছে!' : result.timedOut ? 'সময় শেষ, চোর পালিয়েছে!' : 'ভুল! চোর পালিয়েছে!';
  return (
    <>
      {!playing && <div className={`verdict ${result.correct ? 'good' : 'bad'}`}>{verdict}</div>}
      {playing && arrest && <div className="banner arrest">{result.timedOut ? 'সময় শেষ! পুলিশ কাউকে ধরতে পারেনি' : `পুলিশ ধরল ${players.find((p) => p.id === result.targetId)?.name}-কে!`}</div>}
      {playing && <button className="btn skip" onClick={() => { skipShow(); setBoard(true); }}>এড়িয়ে যান ⏭</button>}
      {board && (
        <div className="modal clear">
          <div className="board">
            <h2>রাউন্ড {num(room.round)} এর ফল</h2>
            <Scores players={players} points={result.points} />
          </div>
        </div>
      )}
      {!playing && <div className="row">
        <button className="btn blue" onClick={() => { clearTimeout(timer.current); setBoard(!board); }}>{board ? 'উঠান দেখুন' : 'স্কোর'}</button>
        {room.isPublic && <NextRound last={room.round >= room.maxRounds} />}
        {isHost && (
          <>
            <button className="btn green" disabled={players.length < MIN_PLAYERS || waiting} onClick={() => send('game:start')}>আরো এক রাউন্ড?</button>
            <button className="btn red" onClick={() => send('game:end')}>খেলা শেষ</button>
          </>
        )}
      </div>}
      {!isHost && !room.isPublic && <p className="hint">হোস্ট পরের রাউন্ড শুরু করবে</p>}
      {players.length < MIN_PLAYERS && <p className="hint">পরের রাউন্ডের জন্য আরও {num(MIN_PLAYERS - players.length)} জন লাগবে</p>}
    </>
  );
}

function Final({ room, me, isHost }) {
  const again = () => {
    leave();
    findMatch(me.name);
  };
  const best = Math.max(...room.players.map((p) => p.total));
  const sleuth = Math.max(0, ...room.players.map((p) => p.stars ?? 0));
  // the champions' line-up plays first; the score board follows
  const [board, setBoard] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setBoard(true), 7500);
    return () => clearTimeout(id);
  }, []);
  if (!board) return <button className="btn blue" onClick={() => setBoard(true)}>স্কোর দেখুন</button>;
  return (
    <div className="modal">
      <div className="board">
        <div className="trophy">🏆</div>
        <h2>{room.players.filter((p) => p.total === best).map((p) => p.name).join(', ')} জিতেছে!</h2>
        {sleuth > 0 && <p className="sleuth">🕵️ সেরা গোয়েন্দা: {room.players.filter((p) => p.stars === sleuth).map((p) => p.name).join(', ')} ⭐{num(sleuth)}</p>}
        <Scores players={room.players} />
        <div className="row">
          {isHost && <button className="btn green" onClick={() => send('game:again')}>আবার খেলুন</button>}
          {room.isPublic && <button className="btn green" onClick={again}>আবার খেলুন</button>}
          <button className="btn red" onClick={leave}>{room.isPublic ? 'প্রধান পাতা' : 'বের হয়ে যান'}</button>
        </div>
      </div>
    </div>
  );
}

// The action area at the bottom. It reports its size so the camera can keep the circle visible.
export function Dock({ room, onInsets }) {
  const error = useGame((s) => s.error);
  const connected = useGame((s) => s.connected);
  const ref = useRef();
  const me = room.players.find((p) => p.id === room.you.id);
  const isHost = room.hostId === room.you.id;
  const View = { lobby: Lobby, pick: Pick, reveal: Reveal, guess: Guess, result: Result, final: Final }[room.phase];

  useEffect(() => {
    const el = ref.current;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const side = r.width < innerWidth * 0.6 && r.height > innerHeight * 0.5;
      onInsets(side ? { right: innerWidth - r.left, bottom: 0 } : { right: 0, bottom: Math.min(innerHeight - r.top, innerHeight * 0.5) });
    };
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    window.addEventListener('resize', measure);
    return () => { watch.disconnect(); window.removeEventListener('resize', measure); };
  }, [onInsets]);

  return (
    <section ref={ref} className="dock" data-phase={room.phase}>
      {!connected && <p className="error">নেট নেই, আবার যোগ দেওয়ার চেষ্টা চলছে…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {['pick', 'reveal', 'guess'].includes(room.phase) && (room.phase !== 'pick' || me.picked) && <ShoutBar room={room} />}
      <View key={room.round} room={room} me={me} isHost={isHost} />
    </section>
  );
}
