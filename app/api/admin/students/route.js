import { randomInt, randomBytes } from 'crypto';
import { adminDb, adminAuth } from '@/lib/admin';
async function guard(req) {
  const tok = (req.headers.get('authorization') || '').replace('Bearer ', '');
  const { uid, email } = await adminAuth.verifyIdToken(tok, true);
  if (!(await adminDb.doc(`admins/${uid}`).get()).exists) throw new Error('forbidden');
  return { uid, email };
}
// passwords use an alphabet WITHOUT look-alike characters (no 0/o, 1/l/i), so a printed slip is always readable
const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';
const newPw = () => Array.from({ length: 8 }, () => ALPHA[randomInt(ALPHA.length)]).join('');
// a signature is a NAME: no e-mail domain, no digits
const cleanSign = t => String(t || '').split('@')[0].replace(/[0-9\u09E6-\u09EF]/g, '').replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
const fail = e => Response.json({ error: e.code ? 'অনুরোধটি সম্পন্ন করা যায়নি' : String(e.message) }, { status: 400 }); // never leak internal error text
const isId = x => typeof x === 'string' && /^[\w-]{1,128}$/.test(x); // ids go into database paths: letters, digits, - and _ only
const ymBD = () => new Date(Date.now() + 6 * 36e5).toISOString().slice(0, 7);

export async function POST(req) {
  let sid;
  try {
    const { email } = await guard(req);
    const b = await req.json();
    if (!b.name?.trim() || b.name.length > 80) throw new Error('নাম দিন (৮০ অক্ষরের মধ্যে)');
    if (!isId(b.batchId)) throw new Error('সঠিক ব্যাচ বাছুন');
    const batch = (await adminDb.doc(`batches/${b.batchId}`).get()).data();
    if (!batch) throw new Error('সঠিক ব্যাচ বাছুন');
    if (batch.classNo !== Number(b.classNo)) throw new Error('এই ব্যাচ ওই ক্লাসের নয়');
    const n = (await adminDb.collection('students').where('batchId', '==', b.batchId).where('active', '==', true).count().get()).data().count;
    if (batch.capacity && n >= batch.capacity) throw new Error('এই ব্যাচে আর আসন খালি নেই');
    const pp = String(b.parentPhone || '').replace(/\s|-/g, '');
    if (!/^(\+?88)?01\d{9}$/.test(pp)) throw new Error('অভিভাবকের ফোন নম্বর 01XXXXXXXXX ধরনের হতে হবে');
    if (b.password && b.password.length < 6) throw new Error('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে');
    for (let i = 0; i < 20 && !sid; i++) { const c = String(randomInt(100000, 1000000)); try { await adminDb.doc(`sids/${c}`).create({ at: Date.now() }); sid = c; } catch { } }
    if (!sid) throw new Error('আইডি তৈরি করা যায়নি, আবার চেষ্টা করুন');
    const password = (b.password || '').trim() || newPw(), ym = ymBD(), fee = Number(b.fee) || 0, adm = Number(b.admissionFee) || 0, disc = Math.max(0, Number(b.discount) || 0), first = !!b.firstPaid, net = Math.max(0, adm - disc), now = Date.now();
    const u = await adminAuth.createUser({ email: `${sid}@sms.local`, password, displayName: b.name.trim() });
    await adminDb.doc(`students/${u.uid}`).set({
      sid, name: b.name.trim(), classNo: Number(b.classNo), batchId: b.batchId, phone: b.phone || '', parentPhone: pp,
      fee, admissionFee: adm, discount: disc, firstPaid: first, due: first ? 0 : fee, lastFee: ym, joinMonth: ym, paid: first ? { [ym]: true } : {}, note: b.note || '', discountNote: b.discountNote || '', active: true,
      progSum: 0, progCount: 0, progress: null, lastPct: null, prevPct: null, createdAt: now }); // same moment as the welcome notification, so it is the student's FIRST notice
    // Type 1 (first month paid): admission + first month are both collected now. Type 2: only admission; first month stays in `due`.
    const pay = (amount, type, forMonth) => adminDb.collection('payments').add({ studentUid: u.uid, sid, name: b.name.trim(), amount, type, forMonth: forMonth || null, month: ym, signedBy: cleanSign(email) || 'Admin', createdAt: now });
    if (net > 0) await pay(net, 'admission');
    if (first && fee > 0) await pay(fee, 'monthly', ym);
    if (net > 0 || (first && fee > 0)) await adminDb.collection('notifications').add({ studentUid: u.uid, aud: u.uid, title: 'ভর্তির টাকা জমা হয়েছে', body: `ভর্তি ফি ${net} টাকা${first ? ` ও প্রথম মাসের ফি ${fee} টাকা` : ''} জমা হয়েছে। স্বাগতম!`, link: '', createdAt: now });
    return Response.json({ sid, password });
  } catch (e) { if (sid) await adminDb.doc(`sids/${sid}`).delete().catch(() => { }); return fail(e); }
}

export async function PATCH(req) {
  try {
    await guard(req);
    const { uid, action, active } = await req.json(); if (!isId(uid)) throw new Error('bad request');
    if (!(await adminDb.doc(`students/${uid}`).get()).exists) throw new Error('স্টুডেন্ট পাওয়া যায়নি');
    if (action === 'reset') { const password = newPw(); await adminAuth.updateUser(uid, { password }); return Response.json({ password }); }
    if (action === 'active') { await adminAuth.updateUser(uid, { disabled: !active }); await adminDb.doc(`students/${uid}`).update({ active: !!active }); return Response.json({ ok: true }); }
    throw new Error('Unknown action');
  } catch (e) { return fail(e); }
}

export async function DELETE(req) {
  try {
    await guard(req);
    const { uid } = await req.json(); if (!isId(uid)) throw new Error('bad request');
    if (!(await adminDb.doc(`students/${uid}`).get()).exists) throw new Error('Student not found');
    for (const col of ['scores', 'notifications', 'attendance'] /* payments are kept on purpose: they are part of the accounts */) {
      const snap = await adminDb.collection(col).where('studentUid', '==', uid).get();
      for (let i = 0; i < snap.docs.length; i += 400) { const b = adminDb.batch(); snap.docs.slice(i, i + 400).forEach(d => b.delete(d.ref)); await b.commit(); }
    }
    await adminAuth.deleteUser(uid).catch(() => { });
    await adminDb.doc(`reads/${uid}`).delete().catch(() => { });
    await adminDb.doc(`students/${uid}`).delete();
    return Response.json({ ok: true });
  } catch (e) { return fail(e); }
}
