import { useEffect, useState } from 'react';
import { num } from '../text.js';

// While the match fills, the yard itself is the waiting room: everyone who comes
// runs in and sits on a pira. This card only says who is here and how long it has been.
export default function Searching({ queue, onCancel }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  const waited = Math.max(0, Math.floor((now - queue.since) / 1000));
  return (
    <main className="searching">
      <div className="gathering">
        <h2>উঠানে সবাই জড়ো হচ্ছে…</h2>
        <div className="seats">
          {Array.from({ length: queue.size }, (_, i) => (
            <span key={i} className={queue.names[i] ? 'full' : ''}>{queue.names[i] ?? '…'}</span>
          ))}
        </div>
        <div className="row">
          <span className="waited">{num(waited)} সেকেন্ড</span>
          <button className="btn red" onClick={onCancel}>বাতিল করুন</button>
        </div>
      </div>
    </main>
  );
}
