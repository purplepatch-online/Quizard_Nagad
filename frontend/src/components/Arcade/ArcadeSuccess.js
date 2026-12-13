'use client';

import { useEffect, useRef } from 'react';
import '@/styles/arcade.css';

const COINS = [8, 22, 37, 51, 64, 78, 90];

/**
 * Gold "PLAYER READY" popup. Shows for `ms` milliseconds with a draining bar, then goes to the game.
 * The redirect runs from a plain timer so it happens even if anything else on the page fails.
 */
export default function ArcadeSuccess({ serviceName, href, onPlay, ms = 3000 }) {
  const done = useRef(false);

  useEffect(() => {
    const go = () => {
      if (done.current) return;
      done.current = true;
      try { onPlay?.(); } catch { /* fall through to the hard redirect */ }
      window.location.replace(href);
    };
    const timer = setTimeout(go, ms);
    return () => clearTimeout(timer);
  }, [href, ms, onPlay]);

  function playNow() {
    if (done.current) return;
    done.current = true;
    try { onPlay?.(); } catch { /* ignore */ }
    window.location.replace(href);
  }

  return (
    <div className="arc-overlay" role="dialog" aria-modal="true" aria-labelledby="arc-success-title">
      <div className="arc-cabinet is-gold">
        <div className="arc-coins" aria-hidden="true">
          {COINS.map((left, index) => <span key={left} style={{ left: `${left}%`, animationDelay: `${index * 0.3}s` }} />)}
        </div>
        <div className="arc-trophy" aria-hidden="true">🏆</div>
        <p className="arc-eyebrow">PAYMENT SUCCESS</p>
        <h2 id="arc-success-title" className="arc-title">PLAYER READY</h2>
        <p className="arc-text"><strong>{serviceName || 'কুইজ'}</strong> চালু হয়েছে। নগদে পেমেন্ট সফল!</p>
        <button type="button" className="arc-btn is-pulse" onClick={playNow} autoFocus>▶ Play Now</button>
        <div className="arc-bar" aria-hidden="true" style={{ '--arc-ms': `${ms}ms` }}><i /></div>
      </div>
    </div>
  );
}
