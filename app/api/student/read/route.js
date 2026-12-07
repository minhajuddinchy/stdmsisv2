import { adminDb } from '@/lib/admin';
import { who, err } from '@/lib/studentAuth';
// Marks notifications as read for this student: { ids: [...] }
export async function POST(req) {
  try {
    const { uid } = await who(req); const { ids } = await req.json();
    if (!Array.isArray(ids)) throw new Error('bad request');
    const o = {}, t = Date.now(); ids.slice(0, 100).forEach(i => { if (/^[\w-]{5,40}$/.test(i)) o[i] = t; });
    if (Object.keys(o).length) await adminDb.doc(`reads/${uid}`).set({ ids: o }, { merge: true });
    return Response.json({ ok: true });
  } catch (e) { return err(e); }
}
