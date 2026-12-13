'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, writeBatch, query, where, orderBy, limit, getCountFromServer, getAggregateFromServer, sum, average, increment } from 'firebase/firestore';
import { auth, db, list } from '@/lib/firebase';
import { ymBD, dayBD } from '@/lib/date';
import { printHTML, esc } from '@/lib/print';
import { Shell, Skeleton, useTab } from '@/components/Shell';
import { appReady } from '@/lib/ready';
import { APP_VERSION, DEV } from '@/lib/info';
import { Ic } from '@/components/Icon';
import { dialog } from '@/lib/dialog';
const ym = ymBD(), today = dayBD(), CLS = [6, 7, 8, 9, 10], DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const CC = { 6: '#9FBAF1', 7: '#FDFDF5', 8: '#3D568F', 9: '#EAF3B2', 10: '#D8C6FF' };
const ink = h => { const n = parseInt(h.slice(1), 16); return .299 * (n >> 16) + .587 * ((n >> 8) & 255) + .114 * (n & 255) > 150 ? '#161a29' : '#fff'; };
const risk = s => s.lastPct != null && (s.lastPct < 40 || (s.prevPct != null && s.prevPct - s.lastPct >= 15) || (s.due > 0 && s.lastPct < 55));
const B0 = { id: null, name: '', classNo: 6, start: '16:00', end: '17:30', days: {}, examDay: 'Fri', capacity: 100, admissionFee: 0, monthlyFee: 0 };
const S0 = { name: '', phone: '', parentPhone: '', classNo: 6, batchId: '', admissionFee: 0, discount: 0, firstPaid: false, fee: 0, note: '', discountNote: '', password: '' }, N = v => +v || 0;
const RF0 = () => ({ title: '', subject: '', type: 'cq', cqMax: '', mcqMax: '', date: `${ym}-${today}` }); // blank "new result" form
const ADMIN_TABS = ['overview', 'students', 'publish', 'attendance', 'routine', 'cash flow', 'notify', 'batches', 'logs'];
// a signature is a NAME: no e-mail domain, no digits
const fmtD = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : ''; // 2026-12-05 -> 05/12/2026
const cleanSign = t => String(t || '').split('@')[0].replace(/[0-9\u09E6-\u09EF]/g, '').replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
const dayLabel = x => new Date(x + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' });
const ymOf = ts => new Date(ts + 6 * 36e5).toISOString().slice(0, 7); // timestamp -> 'YYYY-MM' (Bangladesh time)
const addM = (m, k) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo - 1 + k, 1)).toISOString().slice(0, 7); };
const monthLabel = m => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
// months shown as tick boxes: joining month ... current month + 2 (advance payment)
const monthsOf = st => { const out = []; for (let m = st.joinMonth || ymOf(st.createdAt || Date.now()); m <= addM(ym, 2) && out.length < 60; m = addM(m, 1)) out.push(m); return out; };
// merge payments saved together (same student, same moment) into ONE row: "admission + Dec 2026", "800 + 1200"
const groupPays = pays => { const mp = new Map(), out = []; pays.forEach(x => { const k = x.studentUid + '|' + x.createdAt; let g = mp.get(k); if (!g) { g = { id: k, studentUid: x.studentUid, name: x.name, sid: x.sid, createdAt: x.createdAt, items: [] }; mp.set(k, g); out.push(g); } g.items.push(x); }); out.forEach(g => g.items.sort((a, b) => (a.type === 'admission' ? 0 : 1) - (b.type === 'admission' ? 0 : 1) || (a.forMonth || '').localeCompare(b.forMonth || ''))); return out; };
const chunked = async fns => { for (let i = 0; i < fns.length; i += 450) { const b = writeBatch(db); fns.slice(i, i + 450).forEach(f => f(b)); await b.commit(); } };
const Modal = ({ onClose, children }) => <div className="modal" onMouseDown={e => e.target === e.currentTarget && onClose()}><div className="card fade">{children}</div></div>;
export default function Admin() {
  const r = useRouter(); const [ok, setOk] = useState(false), [tab, setTab] = useTab('adminTab', 'overview', ADMIN_TABS), [batches, setB] = useState([]), [students, setS] = useState([]), [bid, setBid] = useState(''), [cnt, setCnt] = useState({ active: 0, per: {} }), [perf, setPerf] = useState({}), [toast, setToast] = useState(''), [busy, setBusy] = useState(false);
  const [bf, setBf] = useState(null), [sf, setSf] = useState(null), [editId, setEditId] = useState(null), [det, setDet] = useState(null), [q, setQ] = useState(''), [hit, setHit] = useState(null);
  const [kind, setKind] = useState('result'), [tg, setTg] = useState({ scope: 'class', classNo: 6, batchId: '' }), [p, setP] = useState({ title: '', total: 100, url: '', body: '' }), [pubS, setPubS] = useState([]), [exams, setExams] = useState([]), [marks, setMarks] = useState({}), [editExam, setEditExam] = useState(null);
  const [nt, setNt] = useState({ sid: '', text: '' }), [rt, setRt] = useState(''), [att, setAtt] = useState({}), [logs, setLogs] = useState([]);
  const [fm, setFm] = useState(ym), [fin, setFin] = useState({ sheetCost: 0, teacherCost: 0, electricity: 0, other: 0 }), [fx, setFx] = useState({ rec: 0, adm: 0, tui: 0, n: 0, n1: 0, n2: 0, still: 0, pays: [] }), [fxLoad, setFxLoad] = useState(false), [fxErr, setFxErr] = useState(''), [names, setNames] = useState({}), [fpm, setFpm] = useState(null), [openM, setOpenM] = useState({}), [oldM, setOldM] = useState({});
  // results: drafts list, the open draft (dr), save state (sv), details form (rf), batch filter, credentials dialog (cr), closed-class dates (cl)
  const [drafts, setDrafts] = useState([]), [dr, setDr] = useState(null), [sv, setSv] = useState('saved'), [rf, setRf] = useState(null), [bfil, setBfil] = useState(''), [cr, setCr] = useState(null), [cl, setCl] = useState({ on: false, dates: [], d: '' }), [tk, setTk] = useState([]), [idq, setIdq] = useState(''), [up, setUp] = useState(false), [pg, setPg] = useState(0), [lpg, setLpg] = useState(0), saveT = useRef();
  const flash = (t, type = 'ok') => { setToast({ msg: t, type }); setTimeout(() => setToast(null), 6000); }; // type: 'ok' | 'err'
  const audit = (a, d = '') => addDoc(collection(db, 'auditLogs'), { by: auth.currentUser.email, a, d, at: Date.now() });
  // phone push for the same audience (aud = 'all' | class number | batch id | student uid); never blocks the main action
  const push = async (aud, title, body = '', link = '') => { try { return await fetch('/api/admin/push', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await auth.currentUser.getIdToken() }, body: JSON.stringify({ aud, title, body, link }) }).then(r => r.json()); } catch { return { ok: 0, tokens: 0, error: 'push request failed' }; } };
  const S = collection(db, 'students'), count = async q => (await getCountFromServer(q)).data().count;
  const loadB = async () => { const b = await list(collection(db, 'batches')); setB(b); setBid(x => x || b[0]?.id || ''); const per = {}; await Promise.all(b.map(async x => per[x.id] = await count(query(S, where('batchId', '==', x.id), where('active', '==', true))))); setCnt({ active: await count(query(S, where('active', '==', true))), per }); };
  const loadS = async () => { if (bid) setS((await list(query(S, where('batchId', '==', bid)))).sort((a, b) => a.sid.localeCompare(b.sid))); };
  useEffect(() => onAuthStateChanged(auth, async u => { if (!u) return r.push('/login'); if (!(await getDoc(doc(db, 'admins', u.uid))).exists()) return r.push('/student'); setOk(true); loadB().finally(appReady); }), []);
  useEffect(() => { if (!bid) return; loadS(); setAtt({}); getDoc(doc(db, 'routines', bid)).then(d => setRt((d.data()?.items || []).map(i => `${i.day}|${i.time}|${i.subject}`).join('\n'))); }, [bid]);
  useEffect(() => { if (tab === 'logs') list(query(collection(db, 'auditLogs'), orderBy('at', 'desc'), limit(200))).then(l => { setLogs(l); setLpg(0); }); }, [tab]);
  useEffect(() => setPg(0), [tab, bid, hit]); // back to page 1 when the list changes
  useEffect(() => { if (tab === 'batches' && batches.length) (async () => { const o = {}; await Promise.all(batches.map(async b => { const [a, at] = await Promise.all([getAggregateFromServer(query(S, where('batchId', '==', b.id)), { r: average('progress') }), getDoc(doc(db, 'attendanceDays', `${b.id}_${ym}`))]); let pr = 0, t = 0; Object.values(at.data()?.days || {}).forEach(x => { pr += x.present; t += x.total; }); o[b.id] = { res: a.data().r, att: t ? Math.round(pr / t * 100) : null }; })); setPerf(o); })(); }, [tab, batches]);
  // load the class roster + results whenever the Result view is opened / class changes
  useEffect(() => { if (tab !== 'publish' || kind !== 'result') return; (async () => { const c = +tg.classNo, st = await list(query(S, where('classNo', '==', c), where('active', '==', true))); setPubS(st.sort((a, b) => (a.batchId + a.sid).localeCompare(b.batchId + b.sid))); loadResults(); })(); }, [tab, kind, tg.classNo]);
  // ---------- Cash flow (one month) ----------
  // Every part loads on its own (allSettled), so one failing query shows a message instead of blanking the tab.
  // Only simple single-field queries are used, so no extra Firestore indexes are needed.
  // older payments were saved without a name: look the students up (only for the rows we show)
  const resolveNames = async arr => { const nm = {}; await Promise.all([...new Set(arr.slice(0, 50).filter(x => !x.name).map(x => x.studentUid))].map(async u => { try { const sd = await getDoc(doc(db, 'students', u)); if (sd.exists()) nm[u] = sd.data(); } catch { } })); setNames(n => ({ ...n, ...nm })); };
  const loadCash = async () => {
    setFxLoad(true); setOpenM({}); setOldM({}); const errs = [], cur = fm === ym;
    const t0 = Date.parse(fm + '-01T00:00:00+06:00'), t1 = Date.parse(addM(fm, 1) + '-01T00:00:00+06:00');
    const [fd, pays, joined, dueAgg, first] = await Promise.allSettled([
      getDoc(doc(db, 'finance', fm)),                                              // saved expenses
      list(query(collection(db, 'payments'), where('month', '==', fm))),           // money received in this month
      list(query(S, where('createdAt', '>=', t0), where('createdAt', '<', t1))),   // students admitted in this month
      cur ? list(query(S, where('due', '>', 0))) : Promise.resolve(null), // only students who still owe money (no extra index needed)
      list(query(collection(db, 'payments'), orderBy('createdAt', 'asc'), limit(1))), // oldest payment -> which earlier months exist
    ]);
    const ok = (r, name) => { if (r.status === 'fulfilled') return r.value; errs.push(`${name}: ${r.reason?.code || r.reason?.message}`); return null; };
    const d = ok(fd, 'expenses')?.data() || {}, P = ok(pays, 'payments') || [], J = ok(joined, 'admissions') || [], da = ok(dueAgg, 'dues');
    let still = cur ? (da ? da.filter(x => x.active !== false).reduce((a, x) => a + N(x.due), 0) : null) : (d.dueSnap ?? null); // past months use the month-end snapshot
    P.sort((a, b) => b.createdAt - a.createdAt);
    const adm = P.filter(x => x.type === 'admission').reduce((a, x) => a + N(x.amount), 0), rec = P.reduce((a, x) => a + N(x.amount), 0);
    setFin({ sheetCost: 0, teacherCost: 0, electricity: 0, other: 0, ...d });
    setFx({ rec, adm, tui: rec - adm, n: J.length, n1: J.filter(x => x.firstPaid).length, n2: J.filter(x => !x.firstPaid).length, still, pays: P });
    setFxErr(errs.join(' · ')); setFxLoad(false); const fp = ok(first, 'first payment')?.[0]; setFpm(fp ? ymOf(fp.createdAt) : null);
    resolveNames(P);
  };
  useEffect(() => { if (tab === 'cash flow') loadCash(); }, [tab, fm]);
  if (!ok) return <Skeleton />;
  const bn = id => batches.find(b => b.id === id)?.name || '-', safe = fn => async (...a) => { setBusy(true); try { await fn(...a); } catch (e) { flash(e.message, 'err'); } setBusy(false); };
  const api = async (method, body) => { const res = await fetch('/api/admin/students', { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await auth.currentUser.getIdToken() }, body: JSON.stringify(body) }); const j = await res.json().catch(() => ({ error: 'Server error — check terminal' })); if (j.error) throw new Error(j.error); return j; };
  const recalc = async uid => { const sc = (await list(query(collection(db, 'scores'), where('studentUid', '==', uid)))).sort((a, b) => a.createdAt - b.createdAt).map(x => Math.round(x.marks / x.total * 100)), sm = sc.reduce((a, c) => a + c, 0); await updateDoc(doc(db, 'students', uid), { progSum: sm, progCount: sc.length, progress: sc.length ? Math.round(sm / sc.length) : null, lastPct: sc.at(-1) ?? null, prevPct: sc.at(-2) ?? null }); };
  const tf = () => ({ aud: tg.scope === 'all' ? 'all' : tg.scope === 'class' ? +tg.classNo : (tg.batchId || batches[0]?.id) }); // audience: 'all' | class number | batch id
  const slip = (s, pw) => printHTML(`<h1>${esc(process.env.NEXT_PUBLIC_ORG_NAME || 'Admission Slip')}</h1><p class="m">Admission slip · ${new Date().toLocaleDateString()}</p><h2>Student</h2><table>${[['Name', s.name], ['Student phone', s.phone], ['Parent phone', s.parentPhone], ['Class', s.classNo], ['Batch', `${bn(s.batchId)} (${batches.find(b => b.id === s.batchId)?.start || ''}–${batches.find(b => b.id === s.batchId)?.end || ''})`], ['Admission fee', s.admissionFee + ' BDT'], ['Discount', (s.discount || 0) + ' BDT'], ['Admission paid', Math.max(0, N(s.admissionFee) - N(s.discount)) + ' BDT'], ['Monthly fee', s.fee + ' BDT'], ['First month fee', s.firstPaid ? 'Paid' : 'Due (' + s.fee + ' BDT)'], ['Special note', s.note], ['Discount note', s.discountNote]].map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('')}</table>
    <div class="box"><b>Login</b><br>Student ID: <span class="pw">${esc(s.sid)}</span><br>Password: <span class="pw">${esc(pw)}</span><br>Website: ${esc(location.origin)}<br>App: ${esc(process.env.NEXT_PUBLIC_APP_LINK || location.origin)} <span class="m">(open in phone browser → Add to Home screen)</span></div><p class="m">Please change your password after first login.</p>`, 'Admission slip ' + s.sid, { slip: true }); // half-A4 slip
  const saveBatch = safe(async () => {
    const { id, ...d } = bf; if (!d.name.trim()) throw new Error('Batch name required');
    Object.assign(d, { classNo: +d.classNo, capacity: N(d.capacity), admissionFee: N(d.admissionFee), monthlyFee: N(d.monthlyFee) }); let i = id;
    if (id) await updateDoc(doc(db, 'batches', id), d); else i = (await addDoc(collection(db, 'batches'), d)).id;
    const items = [...Object.entries(d.days).map(([day, subject]) => ({ day, time: `${d.start}–${d.end}`, subject: subject || 'Class' })), { day: d.examDay, time: `${d.start}–${d.end}`, subject: 'Exam' }];
    await saveRoutine(i, items, !!id); // notify students only when an existing batch changes
    audit(id ? 'edit batch' : 'add batch', d.name); setBf(null); flash('Batch saved · routine generated'); loadB();
  });
  const saveStudent = safe(async () => {
    if (!sf.name.trim() || !sf.batchId) throw new Error('Name and batch required');
    if (editId) { await updateDoc(doc(db, 'students', editId), { name: sf.name, phone: sf.phone, parentPhone: sf.parentPhone, classNo: +sf.classNo, batchId: sf.batchId, fee: N(sf.fee), note: sf.note, discountNote: sf.discountNote }); audit('edit student', sf.name); flash('Updated'); }
    else { const j = await api('POST', sf); audit('add student', `${sf.name} ${j.sid}`); setCr({ s: { ...sf, sid: j.sid }, pw: j.password }); slip({ ...sf, sid: j.sid }, j.password); }
    setSf(null); setEditId(null); loadB(); loadS();
  });
  const openDet = safe(async s0 => { const s = { id: s0.id, ...(await getDoc(doc(db, 'students', s0.id))).data() }; setTk([]); const [pay, at, sc] = await Promise.all(['payments', 'attendance', 'scores'].map(c => list(query(collection(db, c), where('studentUid', '==', s.id))))); setDet({ s, pay: pay.sort((a, b) => b.createdAt - a.createdAt), at: at.sort((a, b) => b.month.localeCompare(a.month)), sc: sc.sort((a, b) => b.createdAt - a.createdAt) }); });
  const printDet = () => { const { s, pay, at, sc } = det, row = a => `<tr>${a.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`; printHTML(`<h1>${esc(s.name)}</h1><p class="m">ID ${esc(s.sid)} · Class ${s.classNo} · ${esc(bn(s.batchId))}</p><h2>Information</h2><table>${[['Student phone', s.phone], ['Parent phone', s.parentPhone], ['Admission fee', s.admissionFee], ['Monthly fee', s.fee], ['Current due', s.due], ['Special note', s.note], ['Discount note', s.discountNote]].map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('')}</table>
    <h2>Payments</h2><table>${pay.map(x => row([new Date(x.createdAt).toLocaleDateString(), (x.type || 'monthly') + (x.forMonth ? ' · ' + monthLabel(x.forMonth) : ''), x.amount + ' BDT', x.signedBy ? 'signed: ' + cleanSign(x.signedBy) : ''])).join('') || row(['None'])}</table><h2>Attendance</h2><table>${at.map(a => { const d = Object.values(a.days || {}); return row([a.month, `${d.filter(Boolean).length}/${d.length} days`]); }).join('') || row(['None'])}</table>
    <h2>Exam results</h2><table>${sc.map(x => row([fmtD(x.date) || x.month, x.title, `${x.marks}/${x.total}`, Math.round(x.marks / x.total * 100) + '%'])).join('') || row(['None'])}</table>`, 'Student ' + s.sid); };
  // ---------- small helpers ----------
  // Tuition: admin ticks the months being paid, signs, saves -> payments logged, due reduced, student notified instantly
  const savePayment = safe(async () => {
    const st = det.s, fee = N(st.fee), months = [...tk].sort(), amt = months.length * fee; if (!months.length) return; if (!fee) throw new Error('This student has no monthly fee set');
    const sign = await dialog.prompt({ title: 'Sign to confirm', message: `Receiving ${amt} BDT for ${months.map(monthLabel).join(', ')} from ${st.name}.`, label: 'Your name (signature)', value: cleanSign(auth.currentUser.displayName || auth.currentUser.email), ok: 'Sign & save' });
    if (sign === null) return; const who = cleanSign(sign); if (!who) throw new Error('Please sign with your name (letters only — no numbers or e-mail)');
    const now = Date.now(), dueNow = months.filter(m => m <= ym).length * fee; // advance months were never added to due, so they don't reduce it
    const ops = months.map(m => b => b.set(doc(collection(db, 'payments')), { studentUid: st.id, sid: st.sid, name: st.name, amount: fee, type: 'monthly', forMonth: m, month: ym, signedBy: who, createdAt: now }));
    ops.push(b => b.set(doc(db, 'students', st.id), { paid: Object.fromEntries(months.map(m => [m, true])), due: increment(-dueNow) }, { merge: true }));
    ops.push(b => b.set(doc(collection(db, 'notifications')), { studentUid: st.id, aud: st.id, title: 'Tuition payment received', body: `Tuition for ${months.map(monthLabel).join(', ')} (${amt} BDT) received. Thank you!\nReceived by: ${who}`, link: '', createdAt: now }));
    push(st.id, 'Tuition payment received', `Tuition for ${months.map(monthLabel).join(', ')} (${amt} BDT) received. Thank you!`); await chunked(ops); audit('tuition payment', `${st.sid} ${months.join(',')} ${amt}`); flash(`Saved ${amt} BDT — ${st.name} notified`); await openDet(st); loadS();
  });
  // saves a batch routine, stamps "last updated" and (optionally) tells the batch
  const saveRoutine = async (id, items, notify = true) => {
    await setDoc(doc(db, 'routines', id), { batchId: id, classNo: null, all: false, items, updatedAt: Date.now() });
    if (notify) await addDoc(collection(db, 'notifications'), { studentUid: null, aud: id, title: 'Class routine updated', body: 'Your class routine has been changed. Please check the routine on your Home page.', link: '', createdAt: Date.now() }); if (notify) push(id, 'Class routine updated', 'Your class routine has been changed.');
  };

  // ---------- Results: form -> draft (autosaved) -> publish ----------
  const hasCq = d => d.type !== 'mcq', hasMcq = d => d.type !== 'cq';
  const maxTotal = d => (hasCq(d) ? N(d.cqMax) : 0) + (hasMcq(d) ? N(d.mcqMax) : 0);
  const rowTotal = (d, m = {}) => (hasCq(d) ? N(m.cq) : 0) + (hasMcq(d) ? N(m.mcq) : 0);
  const filled = v => v !== undefined && v !== null && v !== '';
  const isPresent = (d, m = {}) => (hasCq(d) && filled(m.cq)) || (hasMcq(d) && filled(m.mcq)); // blank = absent
  const loadResults = async () => { const c = +tg.classNo, [e, dd] = await Promise.all([list(query(collection(db, 'exams'), where('classNo', '==', c))), list(query(collection(db, 'resultDrafts'), where('classNo', '==', c)))]); setExams(e.sort((a, b) => b.createdAt - a.createdAt)); setDrafts(dd.sort((a, b) => b.updatedAt - a.updatedAt)); };
  // autosave: every keystroke is written to Firestore ~0.6s later, so reloading or leaving loses nothing
  const persist = d => { clearTimeout(saveT.current); setSv('saving'); saveT.current = setTimeout(() => setDoc(doc(db, 'resultDrafts', d.id), { ...d, updatedAt: Date.now() }).then(() => setSv('saved')).catch(() => setSv('error')), 600); };
  const setMark = (uid, k, v) => { const nd = { ...dr, marks: { ...dr.marks, [uid]: { ...dr.marks[uid], [k]: v } } }; setDr(nd); persist(nd); };
  const saveForm = safe(async () => {
    const f = rf; if (!f.title.trim() || !f.subject.trim()) throw new Error('Title and subject are required');
    if ((hasCq(f) && N(f.cqMax) <= 0) || (hasMcq(f) && N(f.mcqMax) <= 0)) throw new Error('Enter the full marks');
    const nd = dr ? { ...dr, ...f } : { ...f, id: doc(collection(db, 'resultDrafts')).id, classNo: +tg.classNo, marks: {}, rows: [] };
    nd.updatedAt = Date.now(); await setDoc(doc(db, 'resultDrafts', nd.id), nd); setDr(nd); setRf(null); setSv('saved');
  });
  // ----- rows are added by typing a student ID (name + batch then appear automatically) -----
  const rowsOf = d => d.rows || Object.keys(d.marks || {});
  const addRow = v => {
    const t = v.replace(/\D/g, '').slice(0, 6); setIdq(t); if (t.length < 6) return;
    const st = pubS.find(x => x.sid === t); if (!st) return;
    if (rowsOf(dr).includes(st.id)) { flash(`${st.name} is already in the list`, 'err'); setIdq(''); return; }
    const nd = { ...dr, rows: [st.id, ...rowsOf(dr)], marks: { ...dr.marks, [st.id]: {} } }; setDr(nd); persist(nd); setIdq('');
    setTimeout(() => document.getElementById(`mk-${st.id}-${hasCq(nd) ? 'cq' : 'mcq'}`)?.focus(), 80); // jump to the first mark box
  };
  const removeRow = uid => { const { [uid]: _gone, ...rest } = dr.marks; const nd = { ...dr, rows: rowsOf(dr).filter(x => x !== uid), marks: rest }; setDr(nd); persist(nd); };
  const checkForm = f => { if (!f.title.trim() || !f.subject.trim()) throw new Error('Title and subject are required'); if ((hasCq(f) && N(f.cqMax) <= 0) || (hasMcq(f) && N(f.mcqMax) <= 0)) throw new Error('Enter the full marks'); };
  const openUpload = () => { try { if (!dr) checkForm(rf); setUp(true); } catch (e) { flash(e.message, 'err'); } };
  const templateCsv = () => { const d = dr || rf, head = d.type === 'both' ? 'Student ID,CQ marks,MCQ marks' : d.type === 'mcq' ? 'Student ID,MCQ marks' : 'Student ID,CQ marks', a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`${head}\n123456,${d.type === 'both' ? '35,12' : '35'}\n`], { type: 'text/csv' })); a.download = 'marks-template.csv'; a.click(); };
  // Upload sheet: column 1 = student ID, column 2 = CQ marks (MCQ marks for MCQ-only), column 3 = MCQ marks (only for CQ + MCQ).
  // The spreadsheet reader is loaded only now, so it never slows down the rest of the site.
  const doUpload = safe(async file => {
    const f = dr || rf; if (!dr) checkForm(rf);
    const XLSX = await import('xlsx'), wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }), data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' });
    const bySid = Object.fromEntries(pubS.map(x => [x.sid, x])), nd = dr ? { ...dr, marks: { ...dr.marks }, rows: [...rowsOf(dr)] } : { ...rf, id: doc(collection(db, 'resultDrafts')).id, classNo: +tg.classNo, marks: {}, rows: [] };
    const ok = [], bad = [];
    data.forEach((r, i) => {
      const sid = String(r[0] ?? '').trim().replace(/\.0+$/, ''); if (!sid || (i === 0 && !/^\d+$/.test(sid))) return; // blank line or header row
      const st = bySid[sid]; if (!st) return bad.push(`${sid}: no such student in Class ${tg.classNo}`);
      const a = String(r[1] ?? '').trim(), b = String(r[2] ?? '').trim(), v = f.type === 'mcq' ? { mcq: a } : f.type === 'cq' ? { cq: a } : { cq: a, mcq: b };
      if (Object.values(v).some(x => x !== '' && isNaN(+x))) return bad.push(`${sid}: marks must be numbers`);
      if (!nd.rows.includes(st.id)) nd.rows.push(st.id); nd.marks[st.id] = v; ok.push(sid);
    });
    if (!ok.length) { await dialog.alert({ title: 'Nothing imported', message: bad.slice(0, 8).join('\n') || 'No student IDs were found in the first column.' }); return; }
    nd.updatedAt = Date.now(); await setDoc(doc(db, 'resultDrafts', nd.id), nd); setDr(nd); setRf(null); setUp(false); setSv('saved');
    if (bad.length) await dialog.alert({ title: `${ok.length} imported, ${bad.length} skipped`, message: bad.slice(0, 8).join('\n') + (bad.length > 8 ? `\n…and ${bad.length - 8} more` : '') }); else flash(`${ok.length} students imported — check the marks, then publish`);
  });
  const backToList = () => { clearTimeout(saveT.current); if (dr) setDoc(doc(db, 'resultDrafts', dr.id), { ...dr, updatedAt: Date.now() }).catch(() => { }); setDr(null); setBfil(''); loadResults(); };
  const delDraft = safe(async d => { if (!await dialog.confirm({ title: 'Delete draft?', message: `"${d.title}" and the marks entered so far will be removed.`, ok: 'Delete', danger: true })) return; await deleteDoc(doc(db, 'resultDrafts', d.id)); setDrafts(x => x.filter(y => y.id !== d.id)); });
  const publishResult = safe(async () => {
    const d = dr, now = Date.now(), c = +d.classNo; clearTimeout(saveT.current);
    const rows = pubS.filter(st => isPresent(d, d.marks[st.id]));
    if (!rows.length) throw new Error('Enter marks for at least one student');
    for (const st of rows) { const m = d.marks[st.id]; if ((hasCq(d) && (N(m.cq) < 0 || N(m.cq) > N(d.cqMax))) || (hasMcq(d) && (N(m.mcq) < 0 || N(m.mcq) > N(d.mcqMax)))) throw new Error(`Marks out of range: ${st.sid} ${st.name}`); }
    if (!await dialog.confirm({ title: d.examId ? 'Save changes to published result?' : 'Publish result?', message: `${rows.length} students will see "${d.title}" with their rank.`, ok: 'Publish' })) return;
    const id = d.examId || d.id, total = maxTotal(d), month = d.date.slice(0, 7), at = d.examCreatedAt || now;
    // ranking by TOTAL marks; equal totals share the same rank
    const sc = rows.map(st => ({ st, t: rowTotal(d, d.marks[st.id]) })), byB = {}; sc.forEach(x => (byB[x.st.batchId] = byB[x.st.batchId] || []).push(x));
    const rank = (arr, x) => 1 + arr.filter(y => y.t > x.t).length;
    const ops = [b => b.set(doc(db, 'exams', id), { classNo: c, title: d.title, subject: d.subject, type: d.type, cqMax: N(d.cqMax), mcqMax: N(d.mcqMax), total, date: d.date, month, createdAt: at })];
    sc.forEach(x => {
      const m = d.marks[x.st.id];
      ops.push(b => b.set(doc(db, 'scores', `${id}_${x.st.id}`), { studentUid: x.st.id, batchId: x.st.batchId, classNo: c, examId: id, title: d.title, subject: d.subject, type: d.type, date: d.date, month, cq: hasCq(d) ? N(m.cq) : null, mcq: hasMcq(d) ? N(m.mcq) : null, cqMax: N(d.cqMax), mcqMax: N(d.mcqMax), marks: x.t, total, rankBatch: rank(byB[x.st.batchId], x), nBatch: byB[x.st.batchId].length, rankClass: rank(sc, x), nClass: sc.length, createdAt: at }));
      if (!d.examId) { const pct = Math.round(x.t / total * 100), sm = (x.st.progSum || 0) + pct, n = (x.st.progCount || 0) + 1; ops.push(b => b.update(doc(db, 'students', x.st.id), { progSum: sm, progCount: n, progress: Math.round(sm / n), prevPct: x.st.lastPct ?? null, lastPct: pct })); }
    });
    if (d.examId) pubS.filter(st => !isPresent(d, d.marks[st.id])).forEach(st => ops.push(b => b.delete(doc(db, 'scores', `${id}_${st.id}`))));
    else ops.push(b => b.set(doc(collection(db, 'notifications')), { studentUid: null, aud: c, title: `Result published: ${d.title}`, body: `${d.subject} · ${d.date}\nOpen the Results tab to see your marks and rank.`, link: '', createdAt: now }));
    ops.push(b => b.delete(doc(db, 'resultDrafts', d.id)));
    await chunked(ops);
    if (!d.examId) push(c, `Result published: ${d.title}`, `${d.subject} · ${fmtD(d.date)}. Open the Results tab for your marks and rank.`);
    if (d.examId) await Promise.all(pubS.map(st => recalc(st.id))); // an edit changes old numbers, so rebuild each student's average
    audit(d.examId ? 'edit result' : 'publish result', `${d.title} class ${c}`); setDr(null); setRf(null); setBfil(''); await loadResults(); flash('Result published — students notified'); loadS();
  });
  // open a published result as an editable draft
  const editResult = safe(async e => {
    const sc = await list(query(collection(db, 'scores'), where('examId', '==', e.id))), type = e.type || 'cq', marks = {};
    sc.forEach(x => { marks[x.studentUid] = type === 'mcq' ? { mcq: x.mcq ?? x.marks } : type === 'both' ? { cq: x.cq ?? '', mcq: x.mcq ?? '' } : { cq: x.cq ?? x.marks }; });
    const nd = { id: doc(collection(db, 'resultDrafts')).id, examId: e.id, examCreatedAt: e.createdAt, classNo: e.classNo, title: e.title, subject: e.subject || '', type, cqMax: e.cqMax ?? e.total, mcqMax: e.mcqMax ?? '', date: e.date || `${e.month}-01`, marks, rows: Object.keys(marks), updatedAt: Date.now() };
    await setDoc(doc(db, 'resultDrafts', nd.id), nd); setDr(nd); setSv('saved');
  });
  const unpublish = safe(async e => { if (!await dialog.confirm({ title: 'Unpublish result?', message: `"${e.title}" will disappear from every student's Results tab.`, ok: 'Unpublish', danger: true })) return; const sc = await list(query(collection(db, 'scores'), where('examId', '==', e.id))); await chunked([...sc.map(x => b => b.delete(doc(db, 'scores', x.id))), b => b.delete(doc(db, 'exams', e.id))]); await Promise.all(pubS.map(st => recalc(st.id))); audit('delete result', e.title); flash('Result removed'); loadResults(); });
  // ---------- Lecture sheet / Notice ----------
  const publishOther = safe(async () => {
    const now = Date.now(), t = tf(); if (!p.title.trim()) throw new Error('Title required');
    const note = (title, body = '', link = '') => b => b.set(doc(collection(db, 'notifications')), { studentUid: null, title, body, link, createdAt: now, ...t });
    const ops = []; let pa; // pa = push message for this publish
    if (kind === 'sheet') { ops.push(b => b.set(doc(collection(db, 'sheets')), { title: p.title, url: p.url, createdAt: now, ...t })); ops.push(note(`New resource: ${p.title}`, 'A new lecture sheet was added. Open the Resources tab to download it.', p.url)); pa = [`New resource: ${p.title}`, 'A new lecture sheet was added.']; }
    else {
      if (cl.on && !cl.dates.length) throw new Error('Pick at least one closed date');
      const body = cl.on ? `${p.body || ''}\n\nClass closed on: ${cl.dates.map(dayLabel).join(', ')}`.trim() : p.body;
      ops.push(note(p.title, body, p.link)); pa = [p.title, body];
      if (cl.on) ops.push(b => b.set(doc(collection(db, 'closures')), { aud: t.aud, dates: cl.dates, title: p.title, createdAt: now })); // drives the red routine rows
    }
    await chunked(ops); const pr = pa ? await push(t.aud, pa[0], pa[1], '/student') : null; audit('publish ' + kind, p.title); setP({ title: '', total: 100, url: '', body: '' }); setCl({ on: false, dates: [], d: '' }); flash(pr?.error ? `Published. Phone push problem: ${pr.error}` : `Published — students notified${pr ? ` · push to ${pr.ok} device(s)` : ''}`, pr?.error ? 'err' : 'ok');
  });
  const exportPays = () => { const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`, rows = fx.pays.map(x => { const st = names[x.studentUid] || {}; return [new Date(x.createdAt).toLocaleDateString('en-GB'), x.sid || st.sid || '', x.name || st.name || '', x.type || 'monthly', x.forMonth || '', x.amount, cleanSign(x.signedBy)].map(q).join(','); }); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + ['date,id,name,type,for month,amount,signed by', ...rows].join('\n')], { type: 'text/csv' })); a.download = `collections-${fm}.csv`; a.click(); };
  const exportCSV = safe(async () => { const all = await list(S), h = ['sid', 'name', 'classNo', 'batch', 'phone', 'parentPhone', 'admissionFee', 'fee', 'due', 'active'], q = v => `"${String(v ?? '').replace(/"/g, '""')}"`; const csv = [h.join(','), ...all.map(s => [s.sid, s.name, s.classNo, bn(s.batchId), s.phone, s.parentPhone, s.admissionFee, s.fee, s.due, s.active].map(q).join(','))].join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = `students-${ym}.csv`; a.click(); });
  const sendNote = safe(async () => { const s = await list(query(S, where('sid', '==', nt.sid.trim()), limit(1))); if (!s[0]) throw new Error('No student with that ID'); await addDoc(collection(db, 'notifications'), { studentUid: s[0].id, aud: s[0].id, title: nt.title || (nt.text.length > 30 ? nt.text.slice(0, 30) + '…' : nt.text), body: nt.text, link: '', createdAt: Date.now() }); const pr = await push(s[0].id, nt.title || (nt.text.length > 30 ? nt.text.slice(0, 30) + '…' : nt.text), nt.text); audit('notify', s[0].sid); setNt({ sid: '', text: '' }); flash(`Sent to ${s[0].name} · phone push: ${pr.ok || 0} device(s)${pr.error ? ' — ' + pr.error : pr.tokens ? '' : ' (this student has not turned on notifications yet)'}`, pr.ok ? 'ok' : 'err'); });
  // search by ID, mobile number (student or parent) or name (starts with)
  const search = safe(async e => {
    e.preventDefault(); const t = q.trim(); if (!t) return setHit(null);
    const L = c => list(query(S, ...c, limit(30))), cap = t[0].toUpperCase() + t.slice(1);
    const jobs = /^\d+$/.test(t) ? [L([where('sid', '==', t)]), L([where('phone', '==', t)]), L([where('parentPhone', '==', t)])] : [...new Set([t, cap, t.toLowerCase()])].map(v => L([where('name', '>=', v), where('name', '<=', v + '\uf8ff')]));
    const r = (await Promise.all(jobs)).flat(), seen = new Set(), out = r.filter(x => !seen.has(x.id) && seen.add(x.id));
    setHit(out); if (!out.length) flash('No student found', 'err');
  });
  const sorted = c => batches.filter(b => b.classNo === c).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  const Cards = ({ full }) => <>{CLS.map(c => sorted(c).length > 0 && <div key={c}><div className="mut" style={{ margin: '14px 0 6px' }}>Class {c}</div><div className="crow">{sorted(c).map(b => { const n = cnt.per[b.id] ?? 0, isFull = b.capacity && n >= b.capacity, pf = perf[b.id] || {}; return <div key={b.id} className={'bc' + (b.id === bid ? ' sel' : '')} style={{ background: CC[c], color: ink(CC[c]) }} onClick={() => setBid(b.id)}>
    <b>{b.name}</b>{isFull && <span className="chip fullc">Full</span>}<div>{b.start}–{b.end}</div><div>{n}/{b.capacity || '∞'} students</div>
    {full && <><div style={{ opacity: .85 }}>{Object.keys(b.days || {}).join(', ') || '—'} · exam {b.examDay}</div><div>Fee {b.admissionFee || 0} + {b.monthlyFee || 0}/mo</div><div>Avg attendance: <b>{pf.att != null ? pf.att + '%' : '—'}</b></div><div>Avg result: <b>{pf.res != null ? Math.round(pf.res) + '%' : '—'}</b></div><button className="ghost" onClick={e => { e.stopPropagation(); setBf({ ...B0, ...b, id: b.id, days: b.days || {} }); }}>Edit</button></>}</div>; })}</div></div>)}</>;
  const Pick = <select value={bid} onChange={e => setBid(e.target.value)}>{batches.map(b => <option key={b.id} value={b.id}>Class {b.classNo} · {b.name}</option>)}</select>;
  const I = (o, set, k, ph, x = {}) => <input placeholder={ph} value={o[k]} onChange={e => set({ ...o, [k]: e.target.value })} {...x} />;
  const bOpts = sf ? batches.filter(b => b.classNo === +sf.classNo && (b.id === sf.batchId || !b.capacity || (cnt.per[b.id] ?? 0) < b.capacity)).sort((a, b) => (a.start || '').localeCompare(b.start || '')) : [];
  // ---- collections table (one month) + collapsed earlier months ----
  const payTable = pays => { const g = groupPays(pays); return <>{g.length ? <div className="tw"><table><tbody>{g.slice(0, 50).map(x => { const st = names[x.studentUid] || {}, tot = x.items.reduce((a, i) => a + N(i.amount), 0); return <tr key={x.id}><td className="mut">{new Date(x.createdAt).toLocaleDateString('en-GB')}</td><td>{x.name || st.name || '—'} <span className="mut">{x.sid || st.sid || ''}</span></td>
    <td><span className="chip">{x.items.map(i => i.type === 'admission' ? 'admission' : (i.forMonth ? monthLabel(i.forMonth) : 'monthly')).join(' + ')}</span></td><td><b>{x.items.map(i => i.amount).join(' + ')}</b>{x.items.length > 1 && <span className="mut"> = {tot}</span>}</td></tr>; })}</tbody></table></div> : <p className="mut">No collections.</p>}{g.length > 50 && <p className="mut">Showing the latest 50 of {g.length} — download the CSV for all.</p>}</>; };
  const prevMonths = []; for (let m = addM(fm, -1); fpm && m >= fpm && prevMonths.length < 24; m = addM(m, -1)) prevMonths.push(m);
  const toggleMonth = async m => { const open = !openM[m]; setOpenM(o => ({ ...o, [m]: open })); if (open && !oldM[m]) { try { const P = await list(query(collection(db, 'payments'), where('month', '==', m))); P.sort((a, b) => b.createdAt - a.createdAt); setOldM(o => ({ ...o, [m]: { pays: P, total: P.reduce((a, x) => a + N(x.amount), 0) } })); resolveNames(P); } catch (e) { flash(e.message, 'err'); } } };
  const cost = N(fin.sheetCost) + N(fin.teacherCost) + N(fin.electricity) + N(fin.other), list_ = hit || students, pages = Math.max(1, Math.ceil(list_.length / 10)), view = list_.slice(pg * 10, pg * 10 + 10), pubMap = Object.fromEntries(pubS.map(st => [st.id, st]));
  const pager = (n, per, p, set) => n > per && <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}><button className="ghost" disabled={p === 0} onClick={() => set(p - 1)}><Ic n="chevron_left" /> Prev</button><span className="mut">Page {p + 1} / {Math.ceil(n / per)} · {n} total</span><button className="ghost" disabled={(p + 1) * per >= n} onClick={() => set(p + 1)}>Next <Ic n="chevron_right" /></button></div>;
  const StudentRows = <div className="card"><div className="tw"><table><tbody>{view.map(s => <tr key={s.id} style={{ opacity: s.active ? 1 : .5 }}><td>{s.sid}</td><td><a style={{ cursor: 'pointer', color: 'var(--pri)', fontWeight: 500 }} onClick={() => openDet(s)}>{s.name}</a></td><td className="mut">{bn(s.batchId)}</td><td><div className="row">
    <button className="ghost" onClick={() => { setSf({ ...S0, ...s }); setEditId(s.id); }}><Ic n="edit" /><span className="lbl">Edit</span></button>
    <button className="ghost" onClick={safe(async () => { await api('PATCH', { uid: s.id, action: 'active', active: !s.active }); audit('toggle active', s.sid); loadB(); loadS(); setHit(null); })}><Ic n="block" /><span className="lbl">{s.active ? 'Deactivate' : 'Activate'}</span></button>
    <button className="ghost" onClick={safe(async () => { if (await dialog.confirm({ title: 'Reset password?', message: `A new password will be generated for ${s.name}.`, ok: 'Reset' })) { const j = await api('PATCH', { uid: s.id, action: 'reset' }); audit('reset password', s.sid); setCr({ s, pw: j.password, reset: true }); } })}><Ic n="lock_reset" /><span className="lbl">Reset password</span></button>
    <button className="danger" onClick={safe(async () => { if (await dialog.confirm({ title: 'Delete student?', message: `${s.name} and all their data will be permanently removed.`, ok: 'Delete', danger: true })) { await api('DELETE', { uid: s.id }); audit('delete student', `${s.sid} ${s.name}`); setHit(null); loadB(); loadS(); } })}><Ic n="delete" /><span className="lbl">Delete</span></button></div></td></tr>)}</tbody></table></div>{!list_.length && <p className="mut">No student found.</p>}{pager(list_.length, 10, pg, setPg)}</div>;
  return <Shell title="Admin" tabs={ADMIN_TABS} tab={tab} setTab={setTab} toast={toast} onLogout={() => signOut(auth).then(() => r.push('/login'))}>
    {['overview', 'students', 'attendance', 'routine'].includes(tab) && <div style={{ margin: '12px 0 0' }}>{Pick}</div>}
    {tab === 'overview' && <><div className="card" style={{ marginTop: 12 }}><span className="mut">Active students</span><div className="big">{cnt.active}</div></div><Cards />
      {/* search any student by 6-digit ID */}
      <form className="row" style={{ margin: '12px 0' }} onSubmit={search}><input placeholder="Search by ID, name or mobile" value={q} onChange={e => setQ(e.target.value)} inputMode="numeric" style={{ flex: 1, minWidth: 160 }} /><button><Ic n="search" /> Search</button>{hit && <button type="button" className="ghost" onClick={() => { setHit(null); setQ(''); }}>Clear</button>}</form>
      {hit ? StudentRows : <><div className="card tw"><table><thead><tr><th>ID</th><th>Name</th><th>Due</th><th>Progress</th><th></th><th></th></tr></thead><tbody>{students.slice(pg * 10, pg * 10 + 10).map(s => <tr key={s.id}><td>{s.sid}</td><td>{s.name}</td><td>{s.due || 0}</td><td style={{ width: 150 }}><div className="bar"><i style={{ width: (s.progress || 0) + '%' }} /></div><span className="mut">{s.progress ?? '—'}%</span></td><td className="risk">{risk(s) ? <><Ic n="warning" s={18} /> At risk</> : ''}</td>
        <td><button className="ghost" onClick={() => openDet(s)}><Ic n="payments" /> Collect</button></td></tr>)}</tbody></table></div>{pager(students.length, 10, pg, setPg)}</>}</>}
    {tab === 'students' && <><div className="row" style={{ margin: '12px 0' }}><button onClick={() => { const b = batches.find(x => x.id === bid); setEditId(null); setSf({ ...S0, classNo: b?.classNo || 6 }); }}><Ic n="person_add" /> New student</button><button className="ghost" onClick={exportCSV}><Ic n="download" /> Export CSV</button>
      <form className="row" onSubmit={search}><input placeholder="Search by ID, name or mobile" value={q} onChange={e => setQ(e.target.value)} style={{ width: 240 }} /><button className="ghost"><Ic n="search" /> Search</button>{hit && <button type="button" className="ghost" onClick={() => { setHit(null); setQ(''); }}>Clear</button>}</form></div>{StudentRows}</>}
    {tab === 'publish' && <>
      <div className="row" style={{ margin: '12px 0' }}>
        <select value={kind} disabled={!!dr} onChange={e => { const v = e.target.value; setKind(v); setTg(t => ({ ...t, scope: v === 'result' || (v === 'sheet' && t.scope === 'all') ? 'class' : t.scope })); }}><option value="result">Result</option><option value="sheet">Lecture sheet</option><option value="notice">Notice</option></select>
        {kind !== 'result' && <select value={tg.scope} onChange={e => setTg({ ...tg, scope: e.target.value })}>{kind === 'notice' && <option value="all">All students</option>}<option value="class">Whole class</option><option value="batch">One batch</option></select>}
        {tg.scope === 'class' && <select value={tg.classNo} disabled={!!dr} onChange={e => setTg({ ...tg, classNo: e.target.value })}>{CLS.map(c => <option key={c} value={c}>Class {c}</option>)}</select>}
        {tg.scope === 'batch' && <select value={tg.batchId || batches[0]?.id} onChange={e => setTg({ ...tg, batchId: e.target.value })}>{batches.map(b => <option key={b.id} value={b.id}>Class {b.classNo} · {b.name}</option>)}</select>}</div>
      {kind === 'result' ? <>
        {/* step 1: exam details form */}
        {rf && <div className="card fade"><h3>{dr ? 'Edit exam details' : 'New result · Class ' + tg.classNo}</h3><div className="f2">
          <input placeholder="Exam title" value={rf.title} onChange={e => setRf({ ...rf, title: e.target.value })} /><input placeholder="Subject" value={rf.subject} onChange={e => setRf({ ...rf, subject: e.target.value })} />
          <select value={rf.type} onChange={e => setRf({ ...rf, type: e.target.value })}><option value="cq">CQ only</option><option value="mcq">MCQ only</option><option value="both">CQ + MCQ</option></select>
          {rf.type !== 'mcq' && <input type="number" inputMode="decimal" placeholder="CQ full marks" value={rf.cqMax} onChange={e => setRf({ ...rf, cqMax: e.target.value })} />}
          {rf.type !== 'cq' && <input type="number" inputMode="decimal" placeholder="MCQ full marks" value={rf.mcqMax} onChange={e => setRf({ ...rf, mcqMax: e.target.value })} />}
          <label className="mut">Exam date<input type="date" value={rf.date} onChange={e => setRf({ ...rf, date: e.target.value })} /></label></div>
          <div className="row" style={{ marginTop: 8 }}><button disabled={busy} onClick={saveForm}>{dr ? 'Save details' : 'Start entering marks'}</button>{!dr && <button className="ghost" onClick={openUpload}><Ic n="upload_file" /> Upload sheet</button>}<button className="ghost" onClick={() => setRf(null)}>Cancel</button></div></div>}
        {/* step 0: drafts + published list */}
        {!dr && !rf && <>
          <div className="card"><div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>Results · Class {tg.classNo}</h3><button onClick={() => setRf(RF0())}><Ic n="add" /> New result</button></div></div>
          {drafts.length > 0 && <div className="card"><h3>Drafts <span className="mut">(auto-saved, not visible to students)</span></h3>{drafts.map(d => <div key={d.id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0' }}><span>{d.title} <span className="mut">· {d.subject} · {Object.keys(d.marks || {}).length} entered{d.examId ? ' · editing published' : ''}</span></span><span className="row"><button onClick={() => { setDr(d); setSv('saved'); }}>Resume</button><button className="danger" onClick={() => delDraft(d)}>Delete</button></span></div>)}</div>}
          <div className="card"><h3>Published</h3>{exams.map(e => <div key={e.id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0' }}><span>{e.title} <span className="mut">· {e.subject || ''} {e.date || e.month} · /{e.total}</span></span><span className="row"><button className="ghost" onClick={() => editResult(e)}>Edit</button><button className="danger" onClick={() => unpublish(e)}>Unpublish</button></span></div>)}{!exams.length && <p className="mut">None yet.</p>}</div></>}
        {/* step 2: type a student ID -> name + batch appear -> enter marks (autosaved) */}
        {dr && !rf && <div className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}><div><b>{dr.title}</b><div className="mut">{dr.subject} · {fmtD(dr.date)} · {dr.type === 'both' ? 'CQ + MCQ' : dr.type.toUpperCase()} · full marks {maxTotal(dr)}</div></div><span className={'chip sv ' + sv}>{sv === 'saving' ? 'Saving…' : sv === 'error' ? '⚠ Save failed' : '✓ Saved'}</span></div>
          <div className="row" style={{ margin: '10px 0' }}><input placeholder="Type student ID" inputMode="numeric" maxLength={6} value={idq} onChange={e => addRow(e.target.value)} autoFocus style={{ width: 170 }} />
            <button className="ghost" onClick={() => setUp(true)}><Ic n="upload_file" /> Upload sheet</button>
            <button className="ghost" onClick={() => setRf({ title: dr.title, subject: dr.subject, type: dr.type, cqMax: dr.cqMax, mcqMax: dr.mcqMax, date: dr.date })}>Edit details</button><button className="ghost" onClick={backToList}><Ic n="arrow_back" /> Back</button></div>
          {idq.length === 6 && !pubS.some(st => st.sid === idq) && <p className="risk" style={{ margin: '0 0 8px' }}>No student with ID {idq} in Class {tg.classNo}</p>}
          {rowsOf(dr).length > 0 && <div className="tw"><table><thead><tr><th>ID</th><th>Name</th><th>Batch</th>{hasCq(dr) && <th>CQ /{dr.cqMax}</th>}{hasMcq(dr) && <th>MCQ /{dr.mcqMax}</th>}<th>Total</th><th></th></tr></thead>
            <tbody>{rowsOf(dr).map(uid => { const st = pubMap[uid], m = dr.marks[uid] || {}; if (!st) return null; return <tr key={uid}><td>{st.sid}</td><td>{st.name}</td><td className="mut">{bn(st.batchId)}</td>
              {hasCq(dr) && <td><input id={`mk-${uid}-cq`} className="mk" type="number" inputMode="decimal" min="0" step="any" value={m.cq ?? ''} style={{ borderColor: N(m.cq) > N(dr.cqMax) ? 'var(--bad)' : undefined }} onChange={e => setMark(uid, 'cq', e.target.value)} /></td>}
              {hasMcq(dr) && <td><input id={`mk-${uid}-mcq`} className="mk" type="number" inputMode="decimal" min="0" step="any" value={m.mcq ?? ''} style={{ borderColor: N(m.mcq) > N(dr.mcqMax) ? 'var(--bad)' : undefined }} onChange={e => setMark(uid, 'mcq', e.target.value)} /></td>}
              <td>{isPresent(dr, m) ? rowTotal(dr, m) : '—'}</td><td><button className="icon" aria-label="Remove" onClick={() => removeRow(uid)}><Ic n="close" /></button></td></tr>; })}</tbody></table></div>}
          {!rowsOf(dr).length && <p className="mut">Type a student ID above — the name and batch appear automatically, then enter the marks. Or upload a sheet.</p>}
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 10 }}><span className="mut">{rowsOf(dr).filter(uid => isPresent(dr, dr.marks[uid])).length}/{rowsOf(dr).length} entered · students not listed are treated as absent</span><button disabled={busy} onClick={publishResult}>Publish result</button></div></div>}
      </> : <div className="card">
        <input placeholder="Title" value={p.title} onChange={e => setP({ ...p, title: e.target.value })} style={{ width: '100%' }} />
        {kind === 'sheet' && <input placeholder="Link (Google Drive share links download automatically)" value={p.url} onChange={e => setP({ ...p, url: e.target.value })} style={{ width: '100%' }} />}
        {kind === 'notice' && <>
          <textarea placeholder="Notice details (links become clickable)" rows="4" style={{ width: '100%' }} value={p.body} onChange={e => setP({ ...p, body: e.target.value })} />
          <input placeholder="Button link (optional)" value={p.link || ''} onChange={e => setP({ ...p, link: e.target.value })} style={{ width: '100%' }} />
          {/* class-closed notice: chosen dates turn that day's routine row red for students */}
          <label className="row" style={{ margin: '8px 0' }}><input type="checkbox" checked={cl.on} onChange={e => setCl({ ...cl, on: e.target.checked })} style={{ margin: 0, minHeight: 0 }} /> This is a class-closed notice</label>
          {cl.on && <div><div className="row"><input type="date" value={cl.d} onChange={e => setCl({ ...cl, d: e.target.value })} /><button className="ghost" onClick={() => cl.d && !cl.dates.includes(cl.d) && setCl({ ...cl, dates: [...cl.dates, cl.d].sort(), d: '' })}>Add day</button></div>
            <div className="row" style={{ margin: '6px 0' }}>{cl.dates.map(x => <span key={x} className="chip" style={{ cursor: 'pointer', background: '#FCE2E2', color: '#161a29' }} onClick={() => setCl({ ...cl, dates: cl.dates.filter(y => y !== x) })}>{dayLabel(x)} ✕</span>)}{!cl.dates.length && <span className="mut">No day selected yet</span>}</div></div>}</>}
        <button disabled={busy || !p.title} onClick={publishOther} style={{ marginTop: 8 }}>Publish</button></div>}
    </>}
    {tab === 'attendance' && <div className="card"><h3>Attendance · {ym}-{today}</h3>{students.filter(s => s.active).map(s => <label key={s.id} className="row" style={{ padding: '4px 0' }}><input type="checkbox" checked={att[s.id] ?? true} onChange={e => setAtt({ ...att, [s.id]: e.target.checked })} />{s.sid} {s.name}</label>)}
      <button disabled={busy} style={{ marginTop: 10 }} onClick={safe(async () => { const act = students.filter(s => s.active), pr = act.filter(s => att[s.id] ?? true).length; await Promise.all([...act.map(s => setDoc(doc(db, 'attendance', `${s.id}_${ym}`), { studentUid: s.id, month: ym, days: { [today]: att[s.id] ?? true } }, { merge: true })), setDoc(doc(db, 'attendanceDays', `${bid}_${ym}`), { batchId: bid, month: ym, days: { [today]: { present: pr, total: act.length } } }, { merge: true })]); audit('attendance', bn(bid)); flash('Saved'); })}>Save today</button></div>}
    {tab === 'routine' && <div className="card"><h3>Routine <span className="mut">(auto-made from batch time; edit freely)</span></h3><p className="mut">One per line: Day|Time|Subject</p><textarea rows="8" style={{ width: '100%' }} value={rt} onChange={e => setRt(e.target.value)} />
      <button onClick={safe(async () => { const items = rt.split('\n').map(l => l.split('|').map(x => x.trim())).filter(a => a.length === 3).map(([day, time, subject]) => ({ day, time, subject })); await saveRoutine(bid, items); audit('routine', bn(bid)); flash('Routine saved — students notified'); })}>Save</button></div>}
    {tab === 'cash flow' && <><div className="row" style={{ margin: '12px 0' }}><input type="month" value={fm} max={ym} onChange={e => e.target.value && setFm(e.target.value)} />{fm !== ym && <button className="ghost" onClick={() => setFm(ym)}>Current month</button>}<button className="ghost" disabled={fxLoad} onClick={loadCash}>{fxLoad ? 'Loading…' : <><Ic n="refresh" /> Refresh</>}</button></div>
      {fxErr && <div className="card warn"><b>Some numbers could not load</b><div className="mut">{fxErr}</div></div>}
      <div className="grid" style={{ opacity: fxLoad ? .5 : 1 }}>
        <div className="card"><div className="mut">New admissions</div><div className="big">{fx.n}</div><div className="mut">{fx.n1} paid 1st month · {fx.n2} 1st month due</div></div>
        <div className="card"><div className="mut">Collected</div><div className="big">{fx.rec}</div><div className="mut">Admission {fx.adm} · Tuition {fx.tui}</div></div>
        <div className="card"><div className="mut">Still to collect</div><div className="big">{fx.still ?? '—'}</div><div className="mut">unpaid months & first-month dues</div></div>
        <div className="card"><div className="mut">Expected total</div><div className="big">{fx.still == null ? '—' : fx.rec + fx.still}</div></div></div>
      <div className="card"><h3>Expenses · {fm}</h3>{[['sheetCost', 'Lecture sheets'], ['teacherCost', 'Teachers'], ['electricity', 'Electricity bill'], ['other', 'Other']].map(([k, l]) => <div key={k} className="row" style={{ justifyContent: 'space-between' }}><span>{l}</span><input type="number" style={{ width: 140 }} value={fin[k]} onChange={e => setFin({ ...fin, [k]: e.target.value })} /></div>)}
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}><b>Total expenses</b><b>{cost}</b></div><div className="row" style={{ justifyContent: 'space-between' }}><b>Profit (received − expenses)</b><b className={fx.rec - cost < 0 ? 'risk' : ''} style={{ fontSize: 22 }}>{fx.rec - cost}</b></div><div className="mut">If everything is collected: {fx.still == null ? '—' : fx.rec + fx.still - cost}</div>
        <button style={{ marginTop: 10 }} onClick={safe(async () => { await setDoc(doc(db, 'finance', fm), { sheetCost: N(fin.sheetCost), teacherCost: N(fin.teacherCost), electricity: N(fin.electricity), other: N(fin.other), ...(fm === ym ? { dueSnap: fx.still } : {}) }, { merge: true }); audit('finance', fm); flash('Saved'); })}>Save month</button></div>
      <div className="card"><div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>Collections · {monthLabel(fm)}</h3><button className="ghost" onClick={exportPays}><Ic n="download" /> Download CSV</button></div>{payTable(fx.pays)}</div>
      {/* earlier months stay collapsed below; click one to open it */}
      {prevMonths.length > 0 && <div className="card"><h3>Earlier months</h3>{prevMonths.map(m => <div key={m} style={{ borderTop: '1px solid var(--bd)' }}>
        <div className="row" style={{ justifyContent: 'space-between', padding: '10px 0', cursor: 'pointer' }} onClick={() => toggleMonth(m)}><b>{monthLabel(m)}</b><span className="mut">{oldM[m] ? `Collected ${oldM[m].total}  ` : ''}{openM[m] ? '▲' : '▼'}</span></div>
        {openM[m] && (oldM[m] ? payTable(oldM[m].pays) : <p className="mut">Loading…</p>)}</div>)}</div>}</>}
    {tab === 'notify' && <div className="card" style={{ maxWidth: 520 }}><h3>Message one student</h3><input placeholder="Student ID (6 digits)" value={nt.sid} onChange={e => setNt({ ...nt, sid: e.target.value })} /><input placeholder="Title (optional)" style={{ width: '100%' }} value={nt.title || ''} onChange={e => setNt({ ...nt, title: e.target.value })} /><input placeholder="Message" style={{ width: '100%' }} value={nt.text} onChange={e => setNt({ ...nt, text: e.target.value })} /><button disabled={busy || nt.sid.length !== 6 || !nt.text} onClick={sendNote}>Send</button></div>}
    {tab === 'batches' && <><div style={{ margin: '12px 0' }}><button onClick={() => setBf(B0)}><Ic n="add" /> New batch</button></div><Cards full /></>}
    {tab === 'logs' && <><div className="card"><h3>Activity log</h3><div className="tw"><table><tbody>{logs.slice(lpg * 20, lpg * 20 + 20).map(l => <tr key={l.id}><td className="mut">{new Date(l.at).toLocaleString()}</td><td>{l.by}</td><td>{l.a}</td><td className="mut">{l.d}</td></tr>)}</tbody></table></div>{pager(logs.length, 20, lpg, setLpg)}</div>
      <div className="card" style={{ textAlign: 'center' }}><div className="mut">Student Management System · Version {APP_VERSION}</div><div>Developed by <b>{DEV.name}</b></div><div className="mut">Email: <a href={`mailto:${DEV.email}`}>{DEV.email}</a> · WhatsApp: <a href={`https://wa.me/${DEV.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">{DEV.whatsapp}</a></div></div></>}
    {bf && <Modal onClose={() => setBf(null)}><h3>{bf.id ? 'Edit batch' : 'New batch'}</h3><div className="f2">{I(bf, setBf, 'name', 'Batch name (e.g. Eagle)')}<select value={bf.classNo} onChange={e => setBf({ ...bf, classNo: e.target.value })}>{CLS.map(c => <option key={c} value={c}>Class {c}</option>)}</select>
      <label className="mut">Start<input type="time" value={bf.start} onChange={e => setBf({ ...bf, start: e.target.value })} /></label><label className="mut">End<input type="time" value={bf.end} onChange={e => setBf({ ...bf, end: e.target.value })} /></label>
      {I(bf, setBf, 'capacity', 'Seat capacity', { type: 'number' })}{I(bf, setBf, 'admissionFee', 'Admission fee', { type: 'number' })}{I(bf, setBf, 'monthlyFee', 'Monthly fee', { type: 'number' })}
      <label className="mut">Exam day<select value={bf.examDay} onChange={e => setBf({ ...bf, examDay: e.target.value })}>{DAYS.map(d => <option key={d}>{d}</option>)}</select></label></div>
      <p className="mut" style={{ marginBottom: 2 }}>Class days & subject</p>{DAYS.map(d => <div key={d} className="row"><label style={{ width: 60 }}><input type="checkbox" checked={d in bf.days} onChange={e => { const x = { ...bf.days }; e.target.checked ? x[d] = '' : delete x[d]; setBf({ ...bf, days: x }); }} /> {d}</label>{d in bf.days && <input placeholder="Subject" value={bf.days[d]} onChange={e => setBf({ ...bf, days: { ...bf.days, [d]: e.target.value } })} />}</div>)}
      <p className="mut">Saving regenerates this batch's routine.</p><div className="row"><button disabled={busy} onClick={saveBatch}>Save batch</button><button className="ghost" onClick={() => setBf(null)}>Cancel</button></div></Modal>}
    {sf && <Modal onClose={() => setSf(null)}><h3>{editId ? 'Edit student' : 'New student'}</h3><div className="f2">{I(sf, setSf, 'name', 'Student name')}{I(sf, setSf, 'phone', 'Student mobile')}{I(sf, setSf, 'parentPhone', 'Parent mobile 01XXXXXXXXX')}
      <select value={sf.classNo} onChange={e => setSf({ ...sf, classNo: e.target.value, batchId: '' })}>{CLS.map(c => <option key={c} value={c}>Class {c}</option>)}</select>
      <select value={sf.batchId} onChange={e => { const b = batches.find(x => x.id === e.target.value); setSf({ ...sf, batchId: e.target.value, ...(editId || !b ? {} : { admissionFee: b.admissionFee || 0, fee: b.monthlyFee || 0 }) }); }}><option value="">Select batch (available only)</option>{bOpts.map(b => <option key={b.id} value={b.id}>{b.name} · {b.start}–{b.end} · {(cnt.per[b.id] ?? 0)}/{b.capacity || '∞'}</option>)}</select>
      {!editId && I(sf, setSf, 'admissionFee', 'Admission fee', { type: 'number' })}{!editId && I(sf, setSf, 'discount', 'Admission discount (BDT)', { type: 'number' })}{I(sf, setSf, 'fee', 'Monthly fee', { type: 'number' })}{!editId && I(sf, setSf, 'password', 'Password (blank = auto)')}</div>
      {!editId && <><label className="row" style={{ margin: '8px 0' }}><input type="checkbox" checked={sf.firstPaid} onChange={e => setSf({ ...sf, firstPaid: e.target.checked })} style={{ margin: 0, minHeight: 0 }} /> First month fee paid (প্রথম মাসের ফি দেওয়া হয়েছে)</label>
        {/* type 1 = admission + first month now; type 2 = admission now, first month stays due */}
        <div className="box2"><span className="mut">Collect now</span><b>{Math.max(0, N(sf.admissionFee) - N(sf.discount)) + (sf.firstPaid ? N(sf.fee) : 0)} BDT</b><span className="mut">Still due (first month)</span><b>{sf.firstPaid ? 0 : N(sf.fee)} BDT</b></div></>}
      {I(sf, setSf, 'note', 'Special note (optional)', { style: { width: '100%' } })}{I(sf, setSf, 'discountNote', 'Discount note (optional)', { style: { width: '100%' } })}
      <div className="row" style={{ marginTop: 8 }}><button disabled={busy} onClick={saveStudent}>{editId ? 'Save' : 'Create & print slip'}</button><button className="ghost" onClick={() => setSf(null)}>Cancel</button></div></Modal>}
    {up && <Modal onClose={() => setUp(false)}><h3>Upload marks sheet</h3>
      <p className="mut" style={{ marginTop: 0 }}>Excel (.xlsx) or CSV file, one student per row, with these columns:</p>
      <div className="tw"><table><tbody><tr><th>Column 1</th><td>Student ID (6 digits)</td></tr><tr><th>Column 2</th><td>{(dr || rf).type === 'mcq' ? 'MCQ marks' : 'CQ marks'}</td></tr><tr><th>Column 3</th><td>{(dr || rf).type === 'both' ? 'MCQ marks' : 'leave blank'}</td></tr></tbody></table></div>
      <p className="mut">A header row is fine. Blank marks mean absent. You can still correct any mark before publishing.</p>
      <div className="row"><button className="ghost" onClick={templateCsv}><Ic n="download" /> Download template</button></div>
      <input type="file" accept=".xlsx,.xls,.csv" style={{ width: '100%', marginTop: 10 }} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) doUpload(f); }} /></Modal>}
    {cr && <Modal onClose={() => setCr(null)}><h3>{cr.reset ? 'New password ready' : 'Student created'} ✓</h3><p className="mut" style={{ marginTop: 0 }}>{cr.s.name}</p>
      <div className="box2"><span className="mut">Student ID</span><b className="mono">{cr.s.sid}</b><span className="mut">Password</span><b className="mono">{cr.pw}</b></div><p className="mut">Write it down or print it — the password is not shown again.</p>
      <div className="row"><button onClick={() => navigator.clipboard?.writeText(`ID: ${cr.s.sid}\nPassword: ${cr.pw}`).then(() => flash('Copied'))}>Copy</button>{!cr.reset && <button className="ghost" onClick={() => slip(cr.s, cr.pw)}>Print slip</button>}<button className="ghost" onClick={() => setCr(null)}>Done</button></div></Modal>}
    {det && <Modal onClose={() => setDet(null)}><div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>{det.s.name} <span className="mut">· {det.s.sid}</span></h3><button onClick={printDet}>Print / PDF</button></div>
      <p className="mut">Class {det.s.classNo} · {bn(det.s.batchId)} · parent {det.s.parentPhone} · student {det.s.phone || '—'} · last login {det.s.lastLogin ? new Date(det.s.lastLogin).toLocaleString() : 'never'}</p><p>Admission {det.s.admissionFee || 0} · Monthly {det.s.fee || 0} · <b>Due {det.s.due || 0}</b></p>{det.s.note && <p>📝 {det.s.note}</p>}{det.s.discountNote && <p>🏷 {det.s.discountNote}</p>}
      <h3>Tuition fee · {det.s.fee || 0} BDT / month</h3><p className="mut" style={{ marginTop: 0 }}>Tick the months being paid, then save and sign. Unticked months stay due.</p>
      <div className="mgrid">{monthsOf(det.s).map(m => { const paid = det.s.paid?.[m], on = tk.includes(m), late = m <= ym; return <label key={m} className={'mchip ' + (paid ? 'paid' : on ? 'on' : late ? 'due' : '')}><input type="checkbox" disabled={!!paid} checked={!!paid || on} onChange={() => setTk(on ? tk.filter(x => x !== m) : [...tk, m])} />{monthLabel(m)}<small>{paid ? 'Paid ✓' : late ? 'Due' : 'Advance'}</small></label>; })}</div>
      {tk.length > 0 && <div className="row" style={{ justifyContent: 'space-between' }}><b>{tk.length} month{tk.length > 1 ? 's' : ''} = {tk.length * N(det.s.fee)} BDT</b><button disabled={busy} onClick={savePayment}>Save payment</button></div>}
      <h3>Payments</h3>{det.pay.map(x => <div key={x.id} className="row" style={{ justifyContent: 'space-between' }}><span>{new Date(x.createdAt).toLocaleDateString()} <span className="chip">{x.type || 'monthly'}{x.forMonth ? ' · ' + monthLabel(x.forMonth) : ''}</span>{x.signedBy && <span className="mut"> · signed {cleanSign(x.signedBy)}</span>}</span><b>{x.amount}</b></div>)}{!det.pay.length && <p className="mut">None.</p>}
      <h3>Attendance</h3>{det.at.map(a => { const d = Object.values(a.days || {}); return <div key={a.id}>{a.month}: <b>{d.filter(Boolean).length}/{d.length}</b> days</div>; })}{!det.at.length && <p className="mut">None.</p>}
      <h3>Results</h3>{det.sc.map(x => <div key={x.id} className="row" style={{ justifyContent: 'space-between' }}><span>{fmtD(x.date) || x.month} · {x.title}</span><b>{x.marks}/{x.total} ({Math.round(x.marks / x.total * 100)}%)</b></div>)}{!det.sc.length && <p className="mut">None.</p>}</Modal>}
  </Shell>;
}
