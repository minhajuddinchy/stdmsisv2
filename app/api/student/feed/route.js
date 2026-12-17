import { adminDb } from '@/lib/admin';
import { who, err } from '@/lib/studentAuth';
const cleanSign = t => String(t || '').split('@')[0].replace(/[0-9\u09E6-\u09EF]/g, '').replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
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
    // upcoming "class closed" dates for this student's audience (Bangladesh time)
    const todayBD = new Date(Date.now() + 6 * 36e5).toISOString().slice(0, 10);
    const cs = await adminDb.collection('closures').where('aud', 'in', auds).get();
    const closedAll = [...new Set(cs.docs.flatMap(d => d.data().dates || []))].sort(), closed = closedAll.filter(x => x >= todayBD); // closedAll feeds the attendance calendar
    // payment history for the profile page (students cannot read the payments collection directly)
    const payments = (await adminDb.collection('payments').where('studentUid', '==', uid).get()).docs.map(d => d.data()).map(x => ({ type: x.type || 'monthly', month: x.forMonth || x.month || '', amount: x.amount, date: x.createdAt, sign: cleanSign(x.signedBy) }))
      .sort((a, b) => (a.type === 'admission') - (b.type === 'admission') || b.month.localeCompare(a.month) || b.date - a.date);
    // remember the last login (the page asks with ?login=1 once per visit)
    if (new URL(req.url).searchParams.get('login')) adminDb.doc(`students/${uid}`).update({ lastLogin: Date.now() }).catch(() => { });
    const notes = n.filter(x => x.createdAt > fresh && x.createdAt >= (s.createdAt || 0)) /* nothing from before the admission */.slice(0, 60).map(x => ({ id: x.id, title: x.title || x.text || '', body: x.body || '', link: x.link || '', createdAt: x.createdAt, read: !!ids[x.id] }));
    return Response.json({ notes, closed, closedAll, payments, sheets: sh.slice(0, 300).map(x => ({ id: x.id, title: x.title || '', url: x.url || '', createdAt: x.createdAt })) });
  } catch (e) { return err(e); }
}
