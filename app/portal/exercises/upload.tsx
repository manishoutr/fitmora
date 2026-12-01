'use client';
import { useRef, useState } from 'react';

export function VideoUpload({ exerciseId, hasVideo }: { exerciseId: string; hasVideo: boolean }) {
  const inp = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function upload(f: File) {
    setBusy(true); setMsg('');
    const fd = new FormData();
    fd.append('exercise_id', exerciseId);
    fd.append('file', f);
    const r = await fetch('/api/v1/exercises/video', { method: 'POST', body: fd });
    setBusy(false);
    if (r.ok) location.reload();
    else setMsg(((await r.json().catch(() => ({}))) as any).error || 'upload failed');
  }
  async function remove() {
    if (!confirm('Remove this demo video?')) return;
    setBusy(true);
    await fetch('/api/v1/exercises/video?exercise_id=' + exerciseId, { method: 'DELETE' });
    location.reload();
  }
  return (
    <span style={{ whiteSpace: 'nowrap' }}>
      <input ref={inp} type="file" accept="video/mp4,video/webm,video/quicktime" style={{ display: 'none' }}
        onChange={e => { const f = e.target.files?.[0]; if (f) upload(f); }} />
      <button className="btn sm" disabled={busy} onClick={() => inp.current?.click()}>{busy ? 'Uploading...' : hasVideo ? 'Replace video' : 'Upload video'}</button>
      {hasVideo && <>
        {' '}<a className="btn sec sm" href={`/api/v1/media/exercises/${exerciseId}`} target="_blank">Play</a>
        {' '}<button className="btn sec sm" disabled={busy} onClick={remove}>Remove</button>
      </>}
      {msg && <span className="sm" style={{ color: 'var(--bad)', marginLeft: 8 }}>{msg}</span>}
    </span>
  );
}
