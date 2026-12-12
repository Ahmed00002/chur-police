import { Component, useCallback, useEffect, useRef, useState } from 'react';
import { useGame } from './store.js';
import { sfx, unlockAudio, playClip, playClips, stopClips } from './sound.js';
import Scene from './scene/Scene.jsx';
import Home from './ui/Home.jsx';
import Loading from './ui/Loading.jsx';
import { TopBar, MyChit, Dock } from './ui/Hud.jsx';

const NONE = { right: 0, bottom: 0 };

// If a phone cannot run 3D, the game stays playable with the buttons.
class SceneGuard extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <p className="no3d">এই ব্রাউজারে 3D চলছে না। বোতাম দিয়ে খেলুন।</p> : this.props.children;
  }
}

function useSounds(room) {
  const last = useRef('');
  const standing = useRef(0);
  const show = useGame((s) => s.show);
  const showAt = useGame((s) => s.showAt);

  // the clips of the comedy scene; leaving the scene or skipping it cuts them off
  useEffect(() => {
    if (!show || showAt < 0) return;
    playClips(show.sounds);
    return stopClips;
  }, [show, showAt]);

  useEffect(() => {
    if (!room) { last.current = ''; standing.current = 0; return; }
    // someone got up to show who they are
    const up = room.players.filter((p) => p.role).length;
    if ((room.phase === 'reveal' || room.phase === 'guess') && up > standing.current) playClip('stand-up', { gain: 1.3 });
    standing.current = room.phase === 'pick' ? 0 : up;
    const key = `${room.phase}-${room.revealStep}-${room.round}`;
    if (key === last.current) return;
    last.current = key;
    if (room.phase === 'pick') sfx.rustle();
    if (room.phase === 'reveal') sfx.dhol();
    if (room.phase === 'guess') playClip('shocked', { t: 0.4, len: 1.25, gain: 0.7 });
    if (room.phase === 'final') { sfx.win(); playClip('laugh', { t: 0.8, len: 4 }); }
  }, [room]);
}

export default function App() {
  const room = useGame((s) => s.room);
  const inGame = !!room?.you;
  const [insets, setInsets] = useState(NONE);
  const onInsets = useCallback((next) => setInsets((old) => (Math.abs(old.right - next.right) + Math.abs(old.bottom - next.bottom) < 2 ? old : next)), []);
  useSounds(room);
  useEffect(() => {
    window.addEventListener('pointerdown', unlockAudio);
    return () => window.removeEventListener('pointerdown', unlockAudio);
  }, []);
  useEffect(() => { if (!inGame) setInsets(NONE); }, [inGame]);

  return (
    <div className="game">
      <div className="stage">
        <SceneGuard><Scene room={inGame ? room : null} insets={insets} /></SceneGuard>
      </div>
      <Loading />
      {inGame ? (
        <>
          <TopBar room={room} />
          <MyChit role={room.you.role} round={room.round} />
          <Dock room={room} onInsets={onInsets} />
        </>
      ) : <Home />}
    </div>
  );
}
