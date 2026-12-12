import { Component, useCallback, useEffect, useState } from 'react';
import { useGame } from './store.js';
import { unlockAudio, playClips, stopClips } from './sound.js';
import { useDirector } from './director.js';
import { useStory } from './story.js';
import Narrator from './ui/Narrator.jsx';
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

// The clips of the comedy scene; everything else is cued by the director.
function useSceneSounds() {
  const show = useGame((s) => s.show);
  const showAt = useGame((s) => s.showAt);

  // the clips of the comedy scene; leaving the scene or skipping it cuts them off
  useEffect(() => {
    if (!show || showAt < 0) return;
    // the scene may start a moment later, after Montu Bhai's current line
    const delay = Math.max(0, showAt - performance.now()) / 1000;
    playClips(show.sounds.map((s) => ({ ...s, t: s.t + delay })));
    return stopClips;
  }, [show, showAt]);
}

export default function App() {
  const room = useGame((s) => s.room);
  const inGame = !!room?.you;
  const queue = useGame((s) => s.queue);
  const dark = useStory((s) => s.dark);
  const [insets, setInsets] = useState(NONE);
  const onInsets = useCallback((next) => setInsets((old) => (Math.abs(old.right - next.right) + Math.abs(old.bottom - next.bottom) < 2 ? old : next)), []);
  useSceneSounds();
  useDirector(inGame ? room : null, inGame ? null : queue);
  useEffect(() => {
    window.addEventListener('pointerdown', unlockAudio);
    return () => window.removeEventListener('pointerdown', unlockAudio);
  }, []);
  useEffect(() => { if (!inGame) setInsets(NONE); }, [inGame]);

  return (
    <div className="game">
      <div className="stage">
        <SceneGuard><Scene room={inGame ? room : null} insets={insets} queue={inGame ? null : queue} myName={queue?.me} /></SceneGuard>
      </div>
      <div className={`blackout ${dark ? 'on' : ''}`} aria-hidden="true" />
      <Narrator bottom={inGame ? insets.bottom : queue ? 150 : 0} />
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
