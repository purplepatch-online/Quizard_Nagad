"use client";
import {useEffect, useRef, useState} from 'react';

// Mount once when near the viewport. Hidden sections do not start API requests.
export default function DeferredSection({children, label = 'তথ্য লোড হচ্ছে...', minHeight = 240}) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, {rootMargin: '150px'});
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return <section ref={ref} style={{minHeight: visible ? undefined : minHeight}}>
    {visible ? children : <div className="m-4 rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500" role="status">{label}</div>}
  </section>;
}
