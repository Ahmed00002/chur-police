import { useState } from 'react';
import { isMuted, setMuted } from '../sound.js';
import { canFullscreen, toggleFullscreen } from './fullscreen.js';

export default function Tools({ children }) {
  const [muted, set] = useState(isMuted);
  return (
    <div className="tools">
      <button className="round" aria-label="শব্দ" onClick={() => { setMuted(!muted); set(!muted); }}>{muted ? '🔇' : '🔊'}</button>
      {canFullscreen() && <button className="round" aria-label="ফুল স্ক্রিন" onClick={toggleFullscreen}>⛶</button>}
      {children}
    </div>
  );
}
