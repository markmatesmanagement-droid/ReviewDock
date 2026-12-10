'use client';
import { useState } from 'react';

// Email button style form with a live preview of the call to action button.
export default function CtaFields({ bg, color, radius, label }: { bg: string; color: string; radius: number; label: string }) {
  const [b, setB] = useState(bg), [c, setC] = useState(color), [r, setR] = useState(radius), [l, setL] = useState(label);
  return (
    <div className="grid g2">
      <div>
        <div className="grid g2">
          <div><label>Button color</label><input name="cta_bg" type="color" value={b} onChange={(e) => setB(e.target.value)} style={{ height: 40 }} /></div>
          <div><label>Button text color</label><input name="cta_text" type="color" value={c} onChange={(e) => setC(e.target.value)} style={{ height: 40 }} /></div>
          <div><label>Corner radius (0 to 40)</label><input name="cta_radius" type="number" min={0} max={40} value={r} onChange={(e) => setR(Number(e.target.value))} /></div>
          <div><label>Button label</label><input name="cta_label" value={l} maxLength={40} onChange={(e) => setL(e.target.value)} /></div>
        </div>
      </div>
      <div>
        <label>Preview</label>
        <div style={{ border: '1px solid var(--line)', borderRadius: 10, padding: 18, background: '#fff', fontSize: 15 }}>
          <p style={{ margin: '0 0 8px' }}>Hi Sam,</p>
          <p style={{ margin: '0 0 8px' }}>Thanks for choosing us. Would you share your experience?</p>
          <p style={{ margin: '16px 0' }}>
            <span style={{ display: 'inline-block', padding: '13px 26px', background: b, color: c, borderRadius: r, fontWeight: 600 }}>{l || 'Leave a review'}</span>
          </p>
        </div>
      </div>
    </div>
  );
}
