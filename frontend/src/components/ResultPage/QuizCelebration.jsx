'use client';
import { useEffect, useRef } from 'react';

export default function QuizCelebration({ completionId }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    if (!completionId || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let disposed = false;
    let burst;
    let timer;
    import('canvas-confetti').then(({ default: confetti }) => {
      if (disposed || !canvasRef.current) return;
      burst = confetti.create(canvasRef.current, { resize: true });
      const fire = () => {
        const options = { particleCount: 65, spread: 70, startVelocity: 35, gravity: .85, ticks: 200, shapes: ['square'], colors: ['#9b6ded', '#ffca58', '#ef86a8', '#64c9b1', '#b9a0ef'], disableForReducedMotion: true };
        burst({ ...options, angle: 60, origin: { x: 0, y: .5 } });
        burst({ ...options, angle: 120, origin: { x: 1, y: .5 } });
      };
      fire();
      timer = setTimeout(fire, 650);
    }).catch(() => {});
    return () => { disposed = true; clearTimeout(timer); burst?.reset(); };
  }, [completionId]);
  return <canvas ref={canvasRef} className="fixed inset-0 w-full h-full pointer-events-none z-[1010]" aria-hidden="true" />;
}
