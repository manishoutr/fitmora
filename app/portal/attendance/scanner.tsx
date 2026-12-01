'use client';
import { useEffect, useRef, useState } from 'react';

type ScanResult = { result: string; msg: string; at: string };

// Live camera QR scanner for the front desk. Uses the built-in BarcodeDetector
// where the browser has one, with a jsQR fallback (Safari). Decoded tokens are
// posted to the portal check-in API; the page feed refreshes on each scan.
export default function Scanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<any>(null);
  const lastRef = useRef<{ token: string; at: number }>({ token: '', at: 0 });
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<ScanResult | null>(null);
  const [recent, setRecent] = useState<ScanResult[]>([]);

  async function start() {
    setErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setOn(true);
      const BD: any = (window as any).BarcodeDetector;
      let detector: any = null;
      let jsqr: any = null;
      if (BD) {
        detector = new BD({ formats: ['qr_code'] });
      } else {
        jsqr = (await import('jsqr')).default;
      }
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      timerRef.current = setInterval(async () => {
        const v = videoRef.current;
        if (!v || v.readyState < 2 || busy) return;
        canvas.width = v.videoWidth; canvas.height = v.videoHeight;
        ctx.drawImage(v, 0, 0);
        let token = '';
        try {
          if (detector) {
            const codes = await detector.detect(canvas);
            if (codes.length) token = codes[0].rawValue;
          } else if (jsqr) {
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsqr(img.data, img.width, img.height);
            if (code) token = code.data;
          }
        } catch { return; }
        token = (token || '').trim();
        if (!token) return;
        const now = Date.now();
        if (token === lastRef.current.token && now - lastRef.current.at < 5000) return;
        lastRef.current = { token, at: now };
        setBusy(true);
        try {
          const r = await fetch('/api/portal/checkin', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, source: 'qr_camera' }),
          });
          const j = await r.json();
          const entry = { result: j.result || 'error', msg: j.msg || j.error || 'Error', at: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) };
          setLast(entry);
          setRecent((rs) => [entry, ...rs].slice(0, 4));
        } catch {
          setLast({ result: 'error', msg: 'Network error, try again.', at: '' });
        } finally {
          setBusy(false);
        }
      }, 450);
    } catch (e: any) {
      setErr('Camera not available. Allow camera permission, or paste the token below.');
    }
  }

  function stop() {
    if (timerRef.current) clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setOn(false);
  }
  useEffect(() => () => stop(), []);

  const tone = last ? (last.result === 'ok' ? 'var(--green,#1E9E44)' : last.result === 'denied_duplicate' ? '#E58A00' : '#D70015') : '';
  return (
    <div>
      <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
        <h3 style={{ margin: 0 }}>Camera scanner</h3>
        {on
          ? <button type="button" className="btn sec sm" onClick={stop}>Stop camera</button>
          : <button type="button" className="btn sm" onClick={start}>Start camera</button>}
      </div>
      <div style={{ borderRadius: 14, overflow: 'hidden', background: '#111', aspectRatio: '4/3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <video ref={videoRef} muted playsInline style={{ width: '100%', display: on ? 'block' : 'none' }} />
        {!on && <span className="sm" style={{ color: '#888', padding: 20, textAlign: 'center' }}>Camera off. Point the member app QR at the camera to check in.</span>}
      </div>
      {err && <p className="sm" style={{ color: '#D70015', marginTop: 8 }}>{err}</p>}
      {last && (
        <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 12, background: 'var(--bg)', borderLeft: `4px solid ${tone}` }}>
          <b className="sm" style={{ color: tone }}>{last.result.replace(/_/g, ' ')}</b>
          <div className="sm">{last.msg}</div>
        </div>
      )}
      {recent.length > 1 && (
        <div style={{ marginTop: 10 }}>
          {recent.slice(1).map((r, i) => (
            <div key={i} className="sm mut" style={{ marginTop: 4 }}>{r.at} - {r.msg}</div>
          ))}
        </div>
      )}
    </div>
  );
}
