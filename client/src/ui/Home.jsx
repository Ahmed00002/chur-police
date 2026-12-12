import { useRef, useState } from 'react';
import { cancelMatch, findMatch, send, useGame } from '../store.js';
import { num } from '../text.js';
import { enterFullscreen } from './fullscreen.js';
import Tools from './Tools.jsx';
import Searching from './Searching.jsx';

const NAME_KEY = 'chor-police-name';
const savedName = () => { try { return localStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } };

// The main screen: the character in the yard, one big start button, private rooms beside it.
export default function Home() {
  const invite = new URLSearchParams(location.search).get('room')?.toUpperCase() ?? '';
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(invite);
  const [panel, setPanel] = useState(!!invite);
  const [busy, setBusy] = useState(false);
  const input = useRef();
  const error = useGame((s) => s.error);
  const queue = useGame((s) => s.queue);

  const changeName = (value) => {
    setName(value);
    try { localStorage.setItem(NAME_KEY, value); } catch { /* private mode */ }
  };

  const run = async (action) => {
    if (!name.trim()) {
      useGame.setState({ error: 'আগে আপনার নাম লিখুন' });
      setPanel(false);
      input.current.focus();
      return;
    }
    // phones only: on a computer the player can use the fullscreen button
    if (window.matchMedia('(pointer: coarse)').matches) enterFullscreen();
    setBusy(true);
    await action();
    setBusy(false);
  };

  if (queue) return <Searching queue={queue} onCancel={cancelMatch} />;

  return (
    <main className="home">
      <header className="home-top">
        <label className="profile">
          <span className="avatar" aria-hidden="true">{[...name.trim()][0]?.toUpperCase() ?? '?'}</span>
          <input ref={input} value={name} onChange={(e) => changeName(e.target.value)} placeholder="আপনার নাম" maxLength={14} aria-label="আপনার নাম" />
        </label>
        <Tools />
      </header>
      <div className="title">
        <h1 className="logo">চোর <span>পুলিশ</span></h1>
        <p className="tagline">সন্ধ্যা নামলেই উঠানে, চিট আর হাসির খেলা</p>
      </div>

      <div className="home-bottom">
        {error && !panel && <p className="error" role="alert">{error}</p>}
        <div className="home-actions">
          <button className="btn blue" onClick={() => { useGame.setState({ error: null }); setPanel(true); }}>🔒 প্রাইভেট রুম</button>
          <button className="start chit-paper" disabled={busy} onClick={() => run(() => findMatch(name.trim()))}>
            <b>শুরু করুন</b>
            <span>অনলাইন ম্যাচ · {num(5)} জন · {num(5)} রাউন্ড</span>
          </button>
        </div>
      </div>

      {panel && (
        <div className="modal">
          <div className="board">
            <h2>প্রাইভেট রুম</h2>
            <p>বন্ধুদের নিয়ে খেলুন · {num(5)} থেকে {num(10)} জন</p>
            <div className="menu">
              {!name.trim() && <input value={name} onChange={(e) => changeName(e.target.value)} placeholder="আপনার নাম লিখুন" maxLength={14} aria-label="খেলোয়াড়ের নাম" />}
              <button className="btn big" disabled={busy || !name.trim()} onClick={() => run(() => send('room:create', { name }))}>নতুন রুম বানান</button>
              <div className="or"><span>অথবা কোড দিয়ে</span></div>
              <form onSubmit={(e) => { e.preventDefault(); run(() => send('room:join', { code, name })); }}>
                <input className="code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="রুম কোড" maxLength={6} aria-label="রুম কোড" />
                <button className="btn green" disabled={busy || !name.trim() || code.length !== 6}>যোগ দিন</button>
              </form>
              {error && <p className="error" role="alert">{error}</p>}
            </div>
            <button className="btn red" onClick={() => { useGame.setState({ error: null }); setPanel(false); }}>ফিরে যান</button>
          </div>
        </div>
      )}
    </main>
  );
}
