import { randomInt, randomBytes } from 'crypto';
import { adminDb, adminAuth } from '@/lib/admin';
async function guard(req) {
  const tok = (req.headers.get('authorization') || '').replace('Bearer ', '');
  const { uid } = await adminAuth.verifyIdToken(tok);
  if (!(await adminDb.doc(`admins/${uid}`).get()).exists) throw new Error('forbidden');
}
const newPw = () => randomBytes(6).toString('base64url');
const fail = e => Response.json({ error: String(e.message) }, { status: 400 });
const ymBD = () => new Date(Date.now() + 6 * 36e5).toISOString().slice(0, 7);

export async function POST(req) {
  let sid;
  try {
    await guard(req);
    const b = await req.json();
    if (!b.name?.trim()) throw new Error('Name required');
    const batch = (await adminDb.doc(`batches/${b.batchId}`).get()).data();
    if (!batch) throw new Error('Select a valid batch');
    if (batch.classNo !== Number(b.classNo)) throw new Error('Batch does not belong to that class');
    const n = (await adminDb.collection('students').where('batchId', '==', b.batchId).where('active', '==', true).count().get()).data().count;
    if (batch.capacity && n >= batch.capacity) throw new Error('This batch is full');
    const pp = String(b.parentPhone || '').replace(/\s|-/g, '');
    if (!/^(\+?88)?01\d{9}$/.test(pp)) throw new Error('Parent phone must be like 01XXXXXXXXX');
    if (b.password && b.password.length < 6) throw new Error('Password needs 6+ characters');
    for (let i = 0; i < 20 && !sid; i++) { const c = String(randomInt(100000, 1000000)); try { await adminDb.doc(`sids/${c}`).create({ at: Date.now() }); sid = c; } catch { } }
    if (!sid) throw new Error('Could not allocate ID, retry');
    const password = b.password || newPw(), ym = ymBD(), fee = Number(b.fee) || 0, adm = Number(b.admissionFee) || 0;
    const u = await adminAuth.createUser({ email: `${sid}@sms.local`, password, displayName: b.name.trim() });
    await adminDb.doc(`students/${u.uid}`).set({
      sid, name: b.name.trim(), classNo: Number(b.classNo), batchId: b.batchId, phone: b.phone || '', parentPhone: pp,
      fee, admissionFee: adm, due: fee, lastFee: ym, note: b.note || '', discountNote: b.discountNote || '', active: true,
      progSum: 0, progCount: 0, progress: null, lastPct: null, prevPct: null, createdAt: Date.now() });
    if (adm > 0) await adminDb.collection('payments').add({ studentUid: u.uid, amount: adm, type: 'admission', month: ym, createdAt: Date.now() });
    return Response.json({ sid, password });
  } catch (e) { if (sid) await adminDb.doc(`sids/${sid}`).delete().catch(() => { }); return fail(e); }
}

export async function PATCH(req) {
  try {
    await guard(req);
    const { uid, action, active } = await req.json();
    if (!(await adminDb.doc(`students/${uid}`).get()).exists) throw new Error('Student not found');
    if (action === 'reset') { const password = newPw(); await adminAuth.updateUser(uid, { password }); return Response.json({ password }); }
    if (action === 'active') { await adminAuth.updateUser(uid, { disabled: !active }); await adminDb.doc(`students/${uid}`).update({ active: !!active }); return Response.json({ ok: true }); }
    throw new Error('Unknown action');
  } catch (e) { return fail(e); }
}

export async function DELETE(req) {
  try {
    await guard(req);
    const { uid } = await req.json();
    if (!(await adminDb.doc(`students/${uid}`).get()).exists) throw new Error('Student not found');
    for (const col of ['scores', 'notifications', 'attendance', 'payments']) {
      const snap = await adminDb.collection(col).where('studentUid', '==', uid).get();
      for (let i = 0; i < snap.docs.length; i += 400) { const b = adminDb.batch(); snap.docs.slice(i, i + 400).forEach(d => b.delete(d.ref)); await b.commit(); }
    }
    await adminAuth.deleteUser(uid).catch(() => { });
    await adminDb.doc(`reads/${uid}`).delete().catch(() => { });
    await adminDb.doc(`students/${uid}`).delete();
    return Response.json({ ok: true });
  } catch (e) { return fail(e); }
}
