import { useEffect, useState } from 'react';
import { showTime, useGame } from '../store.js';
import { useStory } from '../story.js';

// Montu Bhai's subtitle at the bottom of the screen. During the result scene the lines
// come from the scene's own timeline, so they stay in step with what is happening.
export default function Narrator({ bottom = 0 }) {
  const line = useStory((s) => s.line);
  const show = useGame((s) => s.show);
  const showAt = useGame((s) => s.showAt);
  const [sceneLine, setSceneLine] = useState(null);

  useEffect(() => {
    if (!show || showAt < 0) { setSceneLine(null); return undefined; }
    const id = setInterval(() => {
      const t = showTime();
      const i = show.narration.findIndex((n) => t >= n.from && t < n.to);
      setSceneLine(i < 0 ? null : { text: show.narration[i].text, key: `s${i}`, kind: 'narrator' });
      if (t > show.end + 1) clearInterval(id);
    }, 120);
    return () => clearInterval(id);
  }, [show, showAt]);

  const said = sceneLine ?? line;
  if (!said) return null;
  return (
    <div className={`narrator ${said.kind}`} style={{ bottom: `calc(${Math.round(bottom)}px + max(12px, env(safe-area-inset-bottom)))` }} aria-live="polite">
      <p key={said.key}>
        <b>{said.kind === 'far' ? '🏠' : '🎙️ মন্টু ভাই'}</b>
        <span>{said.text}</span>
      </p>
    </div>
  );
}
