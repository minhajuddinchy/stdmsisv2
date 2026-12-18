import { adminDb, adminAuth } from '@/lib/admin';
import { pushTo } from '@/lib/push';
// Admin panel calls this after saving a notification, so phones get the push message too.
export async function POST(req) {
  try {
    const { uid } = await adminAuth.verifyIdToken((req.headers.get('authorization') || '').replace('Bearer ', ''), true);
    if (!(await adminDb.doc(`admins/${uid}`).get()).exists) throw new Error('forbidden');
    const { aud, title, body, link } = await req.json();
    if (!title || String(title).length > 200 || (aud !== 'all' && typeof aud !== 'number' && !(typeof aud === 'string' && aud.length <= 128))) throw new Error('bad request');
    return Response.json(await pushTo(aud, title, body || '', link || '/student'));
  } catch (e) { return Response.json({ error: String(e.message) }, { status: 400 }); }
}
