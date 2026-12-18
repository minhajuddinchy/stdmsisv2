import { adminDb, adminAuth, bucket } from '@/lib/admin';
import { sendSMS, T } from '@/lib/sms';
import { pushTo } from '@/lib/push';
import { FieldValue } from 'firebase-admin/firestore';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { randomBytes, timingSafeEqual } from 'crypto';
export const maxDuration = 60;
const ymOf = ts => new Date(ts + 6 * 36e5).toISOString().slice(0, 7);
const addM = (m, k) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo - 1 + k, 1)).toISOString().slice(0, 7); };
let logoP; const getLogo = () => logoP ||= fetch(`${process.env.SITE_URL}/logo.png`).then(r => r.ok ? r.arrayBuffer() : null).catch(() => null); // fetched once per run
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const smsOk = r => /"response_code"\s*:\s*202/.test(String(r));
async function pool(items, n, fn, alive) { for (let i = 0; i < items.length; i += n) { if (!alive()) return false; await Promise.all(items.slice(i, i + n).map(fn)); } return true; }

export async function GET(req) {
  // the secret must exist (an empty/unset CRON_SECRET must never let anyone in) and is compared in constant time
  const want = Buffer.from('Bearer ' + (process.env.CRON_SECRET || '')), got = Buffer.from(req.headers.get('authorization') || '');
  if ((process.env.CRON_SECRET || '').length < 16 || want.length !== got.length || !timingSafeEqual(want, got)) return new Response('unauthorized', { status: 401 });
  const t0 = Date.now(), alive = () => Date.now() - t0 < 45000;
  const bd = new Date(Date.now() + 6 * 36e5), day = bd.getUTCDate(), ym = bd.toISOString().slice(0, 7), ymd = bd.toISOString().slice(0, 10);
  const lastDay = new Date(Date.UTC(bd.getUTCFullYear(), bd.getUTCMonth() + 1, 0)).getUTCDate();
  const prev = new Date(Date.UTC(bd.getUTCFullYear(), bd.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  const repYm = day === lastDay ? ym : day === 1 ? prev : null; // day 1 = retry for anything missed
  const students = (await adminDb.collection('students').where('active', '==', true).get()).docs.map(d => ({ id: d.id, ...d.data() }));
  const log = { due: 0, report: 0, routine: 0, warned: 0, deactivated: 0, failed: 0, partial: false };
  const upd = (s, o) => adminDb.doc(`students/${s.id}`).update(o);
  const note = async (s, text) => { await adminDb.collection('notifications').add({ studentUid: s.id, aud: s.id, title: text.slice(0, 70), body: text.length > 70 ? text : '', createdAt: Date.now() }); await pushTo(s.id, text.slice(0, 70), text.length > 70 ? text : ''); }; // saved in the app + pushed to the phone
  const sms = async (s, kind, text) => {
    const r = await sendSMS(s.parentPhone, text), ok = smsOk(r);
    await adminDb.collection('smsLogs').add({ studentUid: s.id, kind, to: s.parentPhone, ok, res: String(r).slice(0, 200), createdAt: Date.now() });
    if (!ok) log.failed++; return ok;
  };

  // Monthly fee: added to due on the 1st, once per student per month
  if (day === 1) await pool(students.filter(s => s.fee > 0 && s.lastFee !== ym), 20, s => upd(s, { due: FieldValue.increment(s.paid?.[ym] ? 0 : s.fee), lastFee: ym }), alive);
  // Due reminders: 6th–8th, once per student per month (failed ones retry next day)
  if (day >= 6 && day <= 8) {
    const todo = students.filter(s => s.due > 0 && s.lastDueSms !== ym);
    const done = await pool(todo, 10, async s => {
      const t = T.due(s);
      if (await sms(s, 'due', t)) { await upd(s, { lastDueSms: ym }); await note(s, t); log.due++; }
    }, alive); if (!done) log.partial = true;
  }
  // Monthly PDF report: last day of month (+ retry on the 1st), once per student per month
  if (repYm) {
    const todo = students.filter(s => s.lastReport !== repYm);
    const done = await pool(todo, 5, async s => {
      const sc = (await adminDb.collection('scores').where('studentUid', '==', s.id).where('month', '==', repYm).get()).docs.map(d => d.data());
      const att = (await adminDb.doc(`attendance/${s.id}_${repYm}`).get()).data()?.days || {};
      const present = Object.values(att).filter(Boolean).length, total = Object.keys(att).length;
      const pdf = await PDFDocument.create(), pg = pdf.addPage([420, 560]), f = await pdf.embedFont(StandardFonts.Helvetica);
      let y = 520; const line = (t, sz = 12) => { pg.drawText(String(t).replace(/[^\x20-\x7E]/g, '') || '-', { x: 40, y, size: sz, font: f }); y -= sz + 10; };
      try { const lb = await getLogo(); if (lb) { const img = await pdf.embedPng(lb), sc = Math.min(110 / img.width, 36 / img.height); pg.drawImage(img, { x: 420 - 40 - img.width * sc, y: 560 - 22 - img.height * sc, width: img.width * sc, height: img.height * sc }); } } catch { } // logo, top right
      line(`Monthly Report - ${repYm}`, 18); line(`${s.name}   ID: ${s.sid}   Class ${s.classNo}`);
      line(`Attendance: ${present}/${total} days`); line(`Due: ${s.due} BDT`); y -= 8; line('Results:', 14);
      sc.forEach(r => line(`${r.title}: ${r.marks}/${r.total} (${Math.round(r.marks / r.total * 100)}%)`));
      if (!sc.length) line('No exams this month');
      const tk = randomBytes(9).toString('base64url'), path = `reports/${s.sid}-${repYm}-${tk}.pdf`, file = bucket.file(path);
      await file.save(Buffer.from(await pdf.save()), { contentType: 'application/pdf' }); await adminDb.doc(`reportLinks/${tk}`).set({ path, exp: Date.now() + 30 * 864e5 });
      if (await sms(s, 'report', T.report(s, repYm, `${process.env.SITE_URL}/r/${tk}`))) { await upd(s, { lastReport: repYm }); await note(s, `আপনার ${repYm} মাসের রিপোর্ট অভিভাবকের ফোনে পাঠানো হয়েছে।`); log.report++; }
    }, alive); if (!done) log.partial = true;
  }
  // Overdue accounts (only students with the tuition ledger): warn at 3 unpaid months, deactivate when MORE than 3 are unpaid
  // and the warning is at least 3 days old.
  await pool(students.filter(s => s.fee > 0 && s.joinMonth), 20, async s => {
    let unpaid = 0; for (let m = s.joinMonth; m <= ym; m = addM(m, 1)) if (!s.paid?.[m]) unpaid++;
    if (unpaid < 3) { if (s.deactWarnAt) await upd(s, { deactWarnAt: FieldValue.delete() }); return; }
    if (!s.deactWarnAt) { await note(s, `আপনার ${unpaid} মাসের বেতন বাকি। ৩ মাসের বেশি বাকি থাকলে প্রোফাইল নিষ্ক্রিয় হয়ে যাবে। অনুগ্রহ করে দ্রুত পরিশোধ করুন।`); await sms(s, 'warn', T.warn(s, unpaid)); await upd(s, { deactWarnAt: Date.now() }); log.warned++; }
    else if (unpaid > 3 && Date.now() - s.deactWarnAt >= 3 * 864e5) { await adminAuth.updateUser(s.id, { disabled: true }).catch(() => { }); await upd(s, { active: false }); await sms(s, 'off', T.off(s)); log.deactivated++; }
  }, alive);
  // Tomorrow's routine, once per student per day
  const tom = DAYS[new Date(bd.getTime() + 864e5).getUTCDay()];
  const tomYmd = new Date(bd.getTime() + 864e5).toISOString().slice(0, 10);
  const closedAud = new Set((await adminDb.collection('closures').where('dates', 'array-contains', tomYmd).get()).docs.map(d => d.data().aud));
  const routines = {}; (await adminDb.collection('routines').get()).forEach(d => routines[d.id] = d.data().items || []);
  await pool(students.filter(s => s.lastRoutine !== ymd), 20, async s => {
    const it = (routines[s.batchId] || []).filter(i => i.day === tom);
    if (it.length) { const closed = closedAud.has('all') || closedAud.has(s.classNo) || closedAud.has(s.batchId); await note(s, closed ? `কাল (${tom}) ক্লাস বন্ধ।` : `কালকের ক্লাস (${tom}): ` + it.map(i => `${i.time} ${i.subject}`).join(', ')); log.routine++; }
    await upd(s, { lastRoutine: ymd });
  }, alive);
  // housekeeping: notifications expire after 15 days; snapshot expected income for the finished month
  for (let k = 0; k < 10 && alive(); k++) {
    const old = await adminDb.collection('notifications').where('createdAt', '<', Date.now() - 15 * 864e5).limit(400).get();
    if (!old.size) break; const b = adminDb.batch(); old.docs.forEach(d => b.delete(d.ref)); await b.commit();
  }
  if (repYm) await adminDb.doc(`finance/${repYm}`).set({ expected: students.reduce((a, s) => a + (s.fee || 0), 0), dueSnap: students.reduce((a, s) => a + (s.due || 0), 0) }, { merge: true });
  return Response.json(log);
}
