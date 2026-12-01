import { q } from '../../../lib/db';
import { currentUser, can } from '../../../lib/auth';
import { redirect } from 'next/navigation';
import { VideoUpload } from './upload';
export const dynamic = 'force-dynamic';

export default async function Exercises() {
  const u = await currentUser(); if (!u?.tenant_id) redirect('/login');
  if (!can(u, 'workouts')) redirect('/portal');
  const exs = (await q(
    `SELECT id, name, muscle_group, equipment, media_url, (tenant_id IS NULL) AS global
     FROM exercises WHERE tenant_id IS NULL OR tenant_id=$1 ORDER BY name`, [u.tenant_id])).rows;
  const withVideo = exs.filter((e: any) => e.media_url).length;
  return (
    <>
      <div className="pagehead"><h1>Exercise library</h1><span className="mut sm">Demo videos members can play from their workout screens</span></div>
      <div className="card">
        <p className="sm mut" style={{ marginTop: 0 }}>
          {exs.length} exercises, {withVideo} with a demo video. Upload an mp4 or webm clip (max 25 MB) per exercise.
          Members see a Play demo button on their workout screens when a video exists.
          Videos are stored on this installation; production serves them from cloud storage.
        </p>
        <table className="tbl" style={{ width: '100%' }}>
          <thead><tr><th>Exercise</th><th>Muscle</th><th>Equipment</th><th>Video</th><th></th></tr></thead>
          <tbody>
            {exs.map((e: any) => (
              <tr key={e.id}>
                <td style={{ fontWeight: 600 }}>{e.name}{e.global ? <span className="sm mut"> (shared library)</span> : ''}</td>
                <td>{e.muscle_group || '-'}</td>
                <td>{e.equipment || '-'}</td>
                <td>{e.media_url ? <span className="pill ok">Has video</span> : <span className="sm mut">None</span>}</td>
                <td style={{ textAlign: 'right' }}><VideoUpload exerciseId={e.id} hasVideo={!!e.media_url} /></td>
              </tr>))}
          </tbody>
        </table>
      </div>
    </>
  );
}
