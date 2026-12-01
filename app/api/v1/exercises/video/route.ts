import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { q } from '../../../../../lib/db';
import { currentUser, can } from '../../../../../lib/auth';

// Upload a demo video for a library exercise. Staff only.
// multipart form: exercise_id, file (mp4/webm, max 25 MB).
// Stored on local disk under data/uploads; production moves this to cloud object storage (see PRD section 7).
const TYPES: Record<string, string> = { 'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mp4' };

export async function POST(req: NextRequest) {
  const u = await currentUser();
  if (!u || !u.tenant_id || !(can(u, 'workouts') || can(u, 'settings.view'))) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  let form: FormData;
  try { form = await req.formData(); } catch { return NextResponse.json({ error: 'expected multipart form' }, { status: 400 }); }
  const exerciseId = String(form.get('exercise_id') || '');
  const file = form.get('file') as File | null;
  if (!exerciseId || !file) return NextResponse.json({ error: 'exercise_id and file required' }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: 'mp4 or webm only' }, { status: 400 });
  if (file.size > 25 * 1024 * 1024) return NextResponse.json({ error: 'max 25 MB' }, { status: 400 });
  const ex = (await q('SELECT id FROM exercises WHERE id=$1 AND tenant_id=$2', [exerciseId, u.tenant_id])).rows[0];
  if (!ex) return NextResponse.json({ error: 'exercise not found' }, { status: 404 });
  const dir = path.join(process.cwd(), 'data', 'uploads', 'exercises');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, exerciseId + ext), Buffer.from(await file.arrayBuffer()));
  const url = `/api/v1/media/exercises/${exerciseId}`;
  await q('UPDATE exercises SET media_url=$1 WHERE id=$2 AND tenant_id=$3', [url, exerciseId, u.tenant_id]);
  return NextResponse.json({ ok: true, media_url: url });
}

export async function DELETE(req: NextRequest) {
  const u = await currentUser();
  if (!u || !u.tenant_id || !(can(u, 'workouts') || can(u, 'settings.view'))) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const { searchParams } = new URL(req.url);
  const exerciseId = String(searchParams.get('exercise_id') || '');
  if (!exerciseId) return NextResponse.json({ error: 'exercise_id required' }, { status: 400 });
  await q('UPDATE exercises SET media_url=NULL WHERE id=$1 AND tenant_id=$2', [exerciseId, u.tenant_id]);
  return NextResponse.json({ ok: true });
}
