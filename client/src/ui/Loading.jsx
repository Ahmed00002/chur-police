import { useProgress } from '@react-three/drei';
import { useEffect, useState } from 'react';
import { LOADING_TIP } from '../text.js';

export default function Loading() {
  const { active, progress, loaded } = useProgress();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!active && loaded > 0) {
      const id = setTimeout(() => setDone(true), 400);
      return () => clearTimeout(id);
    }
  }, [active, loaded]);
  if (done) return null;
  return (
    <div className="loading">
      <h1 className="logo">চোর <span>পুলিশ</span></h1>
      <div className="bar"><i style={{ width: `${progress}%` }} /></div>
      <p className="tip">{LOADING_TIP}</p>
    </div>
  );
}
