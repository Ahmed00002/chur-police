import { useEffect, useState } from 'react';
import { num } from '../text.js';

export default function Searching({ queue, onCancel }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  const waited = Math.max(0, Math.floor((now - queue.since) / 1000));
  return (
    <main className="searching">
      <div className="board">
        <div className="spinner" aria-hidden="true" />
        <h2>খেলোয়াড় খোঁজা হচ্ছে…</h2>
        <p>{num(waited)} সেকেন্ড</p>
        <div className="seats">
          {Array.from({ length: queue.size }, (_, i) => (
            <span key={i} className={queue.names[i] ? 'full' : ''}>{queue.names[i] ?? '…'}</span>
          ))}
        </div>
        <button className="btn red" onClick={onCancel}>বাতিল করুন</button>
      </div>
    </main>
  );
}
