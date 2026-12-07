import { adminDb } from '@/lib/admin';
import { who, err } from '@/lib/studentAuth';
export const dynamic = 'force-dynamic';
// Notifications + lecture sheets for the signed-in student (read server-side, so no Firestore-rules headaches)
export async function GET(req) {
  try {
    const { uid, s } = await who(req);
    const auds = ['all', s.classNo, s.batchId, uid].filter(x => x != null);
    const run = (c, legacy) => Promise.all([adminDb.collection(c).where('aud', 'in', auds).get(), ...legacy.filter(([, v]) => v != null).map(([f, v]) => adminDb.collection(c).where(f, '==', v).get())]).then(r => {
      const m = new Map(); r.forEach(q => q.docs.forEach(d => m.set(d.id, { id: d.id, ...d.data() }))); return [...m.values()].sort((a, b) => b.createdAt - a.createdAt);
    });
    const fresh = Date.now() - 15 * 864e5;
    const [n, sh, rd] = await Promise.all([run('notifications', [['studentUid', uid], ['batchId', s.batchId], ['classNo', s.classNo], ['all', true]]), run('sheets', [['batchId', s.batchId], ['classNo', s.classNo], ['all', true]]), adminDb.doc(`reads/${uid}`).get()]);
    const ids = rd.data()?.ids || {};
    const notes = n.filter(x => x.createdAt > fresh).slice(0, 60).map(x => ({ id: x.id, title: x.title || x.text || '', body: x.body || '', link: x.link || '', createdAt: x.createdAt, read: !!ids[x.id] }));
    return Response.json({ notes, sheets: sh.slice(0, 300).map(x => ({ id: x.id, title: x.title || '', url: x.url || '', createdAt: x.createdAt })) });
  } catch (e) { return err(e); }
}
