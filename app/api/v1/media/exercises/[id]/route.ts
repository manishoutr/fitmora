import { NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';
import { currentUser } from '../../../../../../lib/auth';
import { q } from '../../../../../../lib/db';

// Streams an exercise demo video from local disk. Signed-in users of the owning gym only.
// Local-only storage; production serves these from cloud object storage.
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: 'unauthenticated' }, { status: 401 });
  const id = params.id.replace(/[^0-9a-f-]/g, '');
  const ex = (await q('SELECT id FROM exercises WHERE id=$1', [id])).rows[0];
  if (!ex) return NextResponse.json({ error: 'not found' }, { status: 404 });
  if (u.role !== 'super_admin') {
    const own = (await q('SELECT id FROM exercises WHERE id=$1 AND tenant_id=$2', [id, u.tenant_id])).rows[0];
    if (!own) return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
  const dir = path.join(process.cwd(), 'data', 'uploads', 'exercises');
  for (const ext of ['.mp4', '.webm']) {
    const f = path.join(dir, id + ext);
    try {
      const buf = await readFile(f);
      return new Response(new Uint8Array(buf), {
        headers: {
          'Content-Type': ext === '.mp4' ? 'video/mp4' : 'video/webm',
          'Content-Length': String(buf.length),
          'Cache-Control': 'private, max-age=3600',
        },
      });
    } catch { }
  }
  return NextResponse.json({ error: 'not found' }, { status: 404 });
}
