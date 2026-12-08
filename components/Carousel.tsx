'use client';
import { useEffect, useState } from 'react';

export default function Carousel({ items, avg, count }: { items: any[]; avg: number; count: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (items.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % items.length), 5000);
    return () => clearInterval(t);
  }, [items.length]);
  const r = items[i];
  return (
    <div style={{ font: '13px system-ui,sans-serif', padding: 10, height: '100%', background: '#fff', borderRadius: 12, boxShadow: '0 4px 20px rgba(0,0,0,.18)', overflow: 'hidden' }}>
      <div><span style={{ color: '#f59e0b' }}>{'★'.repeat(Math.round(avg))}</span> <b>{avg ? avg.toFixed(1) : '-'}</b> <span style={{ color: '#64748b' }}>({count})</span></div>
      {r ? (
        <div style={{ marginTop: 6 }}>
          <div style={{ color: '#f59e0b' }}>{'★'.repeat(r.rating)}</div>
          <div style={{ maxHeight: 62, overflow: 'hidden' }}>{r.text}</div>
          <div style={{ color: '#64748b', marginTop: 4 }}>{r.name || 'Customer'}</div>
        </div>
      ) : <div style={{ color: '#64748b' }}>No reviews yet.</div>}
    </div>
  );
}
