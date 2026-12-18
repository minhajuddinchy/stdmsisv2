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
import Intro from '@/components/Intro';
import { DAY_BN, LOCALE } from '@/lib/bn';
import { APP_VERSION, DEV } from '@/lib/info';
import { Ic } from '@/components/Icon';
import { dialog } from '@/lib/dialog';
import { safeUrl, csvCell } from '@/lib/safe';
const ym = ymBD(), today = dayBD(), CLS = [6, 7, 8, 9, 10], DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const CC = { 6: '#CDE7F0', 7: '#F6EFC8', 8: '#3F7F86', 9: '#D4EBC8', 10: '#E1D5F0' }; // class colours, tuned to the teal theme
const ink = h => { const n = parseInt(h.slice(1), 16); return .299 * (n >> 16) + .587 * ((n >> 8) & 255) + .114 * (n & 255) > 150 ? '#161a29' : '#fff'; };
const risk = s => s.lastPct != null && (s.lastPct < 40 || (s.prevPct != null && s.prevPct - s.lastPct >= 15) || (s.due > 0 && s.lastPct < 55));
const B0 = { id: null, name: '', classNo: 6, start: '16:00', end: '17:30', days: {}, examDay: 'Fri', capacity: 100, admissionFee: 0, monthlyFee: 0 };
const S0 = { name: '', phone: '', parentPhone: '', classNo: 6, batchId: '', admissionFee: 0, discount: 0, firstPaid: false, fee: 0, note: '', discountNote: '', password: '' }, N = v => +v || 0;
const RF0 = () => ({ title: '', subject: '', type: 'cq', cqMax: '', mcqMax: '', date: `${ym}-${today}` }); // blank "new result" form
const ADMIN_TABS = ['overview', 'students', 'publish', 'attendance', 'routine', 'cash flow', 'notify', 'batches', 'logs'];
// a signature is a NAME: no e-mail domain, no digits
const fmtD = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : ''; // 2026-12-05 -> 05/12/2026
const cleanSign = t => String(t || '').split('@')[0].replace(/[0-9\u09E6-\u09EF]/g, '').replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
const typeBn = t => t === 'admission' ? 'ভর্তি' : 'মাসিক'; // payment type shown to humans
const dayLabel = x => new Date(x + 'T00:00:00Z').toLocaleDateString(LOCALE, { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' });
const ymOf = ts => new Date(ts + 6 * 36e5).toISOString().slice(0, 7); // timestamp -> 'YYYY-MM' (Bangladesh time)
const addM = (m, k) => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo - 1 + k, 1)).toISOString().slice(0, 7); };
const monthLabel = m => new Date(m + '-01T00:00:00Z').toLocaleDateString(LOCALE, { month: 'short', year: 'numeric', timeZone: 'UTC' });
// months shown as tick boxes: joining month ... current month + 2 (advance payment)
const monthsOf = st => { const out = []; for (let m = st.joinMonth || ymOf(st.createdAt || Date.now()); m <= addM(ym, 2) && out.length < 60; m = addM(m, 1)) out.push(m); return out; };
// merge payments saved together (same student, same moment) into ONE row: "admission + Dec 2026", "800 + 1200"
const groupPays = pays => { const mp = new Map(), out = []; pays.forEach(x => { const k = x.studentUid + '|' + x.createdAt; let g = mp.get(k); if (!g) { g = { id: k, studentUid: x.studentUid, name: x.name, sid: x.sid, createdAt: x.createdAt, items: [] }; mp.set(k, g); out.push(g); } g.items.push(x); }); out.forEach(g => g.items.sort((a, b) => (a.type === 'admission' ? 0 : 1) - (b.type === 'admission' ? 0 : 1) || (a.forMonth || '').localeCompare(b.forMonth || ''))); return out; };
const chunked = async fns => { for (let i = 0; i < fns.length; i += 450) { const b = writeBatch(db); fns.slice(i, i + 450).forEach(f => f(b)); await b.commit(); } };
const Modal = ({ onClose, children }) => { useEffect(() => { const k = e => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []); return <div className="modal" onMouseDown={e => e.target === e.currentTarget && onClose()}><div className="card fade">{children}</div></div>; }; // Esc closes it
export default function Admin() {
  const r = useRouter(); const [ok, setOk] = useState(false), [tab, setTab] = useTab('adminTab', 'overview', ADMIN_TABS), [batches, setB] = useState([]), [students, setS] = useState([]), [bid, setBid] = useState(''), [cnt, setCnt] = useState({ active: 0, per: {} }), [perf, setPerf] = useState({}), [toast, setToast] = useState(''), [busy, setBusy] = useState(false);
  const [bf, setBf] = useState(null), [sf, setSf] = useState(null), [editId, setEditId] = useState(null), [det, setDet] = useState(null), [q, setQ] = useState(''), [hit, setHit] = useState(null);
  const [kind, setKind] = useState('result'), [tg, setTg] = useState({ scope: 'class', classNo: 6, batchId: '' }), [p, setP] = useState({ title: '', total: 100, url: '', body: '' }), [pubS, setPubS] = useState([]), [exams, setExams] = useState([]), [marks, setMarks] = useState({}), [editExam, setEditExam] = useState(null);
  const [nt, setNt] = useState({ sid: '', text: '' }), [rt, setRt] = useState(''), [att, setAtt] = useState({}), [logs, setLogs] = useState([]);
  const [fm, setFm] = useState(ym), [fin, setFin] = useState({ sheetCost: 0, teacherCost: 0, electricity: 0, other: 0 }), [fx, setFx] = useState({ rec: 0, adm: 0, tui: 0, n: 0, n1: 0, n2: 0, still: 0, pays: [] }), [fxLoad, setFxLoad] = useState(false), [fxErr, setFxErr] = useState(''), [names, setNames] = useState({}), [fpm, setFpm] = useState(null), [openM, setOpenM] = useState({}), [oldM, setOldM] = useState({});
  // results: drafts list, the open draft (dr), save state (sv), details form (rf), batch filter, credentials dialog (cr), closed-class dates (cl)
  const [drafts, setDrafts] = useState([]), [dr, setDr] = useState(null), [sv, setSv] = useState('saved'), [rf, setRf] = useState(null), [bfil, setBfil] = useState(''), [cr, setCr] = useState(null), [cl, setCl] = useState({ on: false, dates: [], d: '' }), [intro, setIntro] = useState(false), [tk, setTk] = useState([]), [idq, setIdq] = useState(''), [up, setUp] = useState(false), [pg, setPg] = useState(0), [lpg, setLpg] = useState(0), saveT = useRef();
  const flash = (t, type = 'ok') => { setToast({ msg: t, type }); setTimeout(() => setToast(null), 6000); }; // type: 'ok' | 'err'
  const audit = (a, d = '') => addDoc(collection(db, 'auditLogs'), { by: auth.currentUser.email, a, d, at: Date.now() });
  // phone push for the same audience (aud = 'all' | class number | batch id | student uid); never blocks the main action
  const push = async (aud, title, body = '', link = '') => { try { return await fetch('/api/admin/push', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await auth.currentUser.getIdToken() }, body: JSON.stringify({ aud, title, body, link }) }).then(r => r.json()); } catch { return { ok: 0, tokens: 0, error: 'push request failed' }; } };
  const S = collection(db, 'students'), count = async q => (await getCountFromServer(q)).data().count;
  const loadB = async () => { const b = await list(collection(db, 'batches')); setB(b); setBid(x => x || b[0]?.id || ''); const per = {}; await Promise.all(b.map(async x => per[x.id] = await count(query(S, where('batchId', '==', x.id), where('active', '==', true))))); setCnt({ active: await count(query(S, where('active', '==', true))), per }); };
  const loadS = async () => { if (bid) setS((await list(query(S, where('batchId', '==', bid)))).sort((a, b) => a.sid.localeCompare(b.sid))); };
  useEffect(() => onAuthStateChanged(auth, async u => { if (!u) return r.push('/login'); if (!(await getDoc(doc(db, 'admins', u.uid))).exists()) return r.push('/student'); setOk(true); try { if (!localStorage.getItem('intro_' + u.uid)) setIntro(true); } catch { } loadB().finally(appReady); }), []);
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
  useEffect(() => { // keyboard: press / to jump to the search box (when not typing)
    const k = e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) { const el = document.querySelector('input[data-search]'); if (el) { e.preventDefault(); el.focus(); } } };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  if (!ok) return <Skeleton />;
  const closeIntro = () => { setIntro(false); try { localStorage.setItem('intro_' + auth.currentUser.uid, '1'); } catch { } };
  const bn = id => batches.find(b => b.id === id)?.name || '-', safe = fn => async (...a) => { setBusy(true); try { await fn(...a); } catch (e) { flash(e.message, 'err'); } setBusy(false); };
  const api = async (method, body) => { const res = await fetch('/api/admin/students', { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await auth.currentUser.getIdToken() }, body: JSON.stringify(body) }); const j = await res.json().catch(() => ({ error: 'সার্ভারে সমস্যা হয়েছে' })); if (j.error) throw new Error(j.error); return j; };
  const recalc = async uid => { const sc = (await list(query(collection(db, 'scores'), where('studentUid', '==', uid)))).sort((a, b) => a.createdAt - b.createdAt).map(x => Math.round(x.marks / x.total * 100)), sm = sc.reduce((a, c) => a + c, 0); await updateDoc(doc(db, 'students', uid), { progSum: sm, progCount: sc.length, progress: sc.length ? Math.round(sm / sc.length) : null, lastPct: sc.at(-1) ?? null, prevPct: sc.at(-2) ?? null }); };
  const tf = () => ({ aud: tg.scope === 'all' ? 'all' : tg.scope === 'class' ? +tg.classNo : (tg.batchId || batches[0]?.id) }); // audience: 'all' | class number | batch id
  const slip = (s, pw) => printHTML(`<h1>${esc(process.env.NEXT_PUBLIC_ORG_NAME || 'ভর্তি স্লিপ')}</h1><p class="m">ভর্তি স্লিপ · ${new Date().toLocaleDateString()}</p><h2>স্টুডেন্ট</h2><table>${[['নাম', s.name], ['স্টুডেন্টের ফোন', s.phone], ['অভিভাবকের ফোন', s.parentPhone], ['ক্লাস', s.classNo], ['ব্যাচ', `${bn(s.batchId)} (${batches.find(b => b.id === s.batchId)?.start || ''}–${batches.find(b => b.id === s.batchId)?.end || ''})`], ['ভর্তি ফি', s.admissionFee + ' BDT'], ['ছাড়', (s.discount || 0) + ' BDT'], ['ভর্তি ফি পরিশোধ', Math.max(0, N(s.admissionFee) - N(s.discount)) + ' BDT'], ['মাসিক বেতন', s.fee + ' BDT'], ['প্রথম মাসের ফি', s.firstPaid ? 'পরিশোধিত' : 'Due (' + s.fee + ' BDT)']].map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('')}</table>
    <div class="box"><b>লগইন</b><br>স্টুডেন্ট আইডি: <span class="pw">${esc(s.sid)}</span><br>পাসওয়ার্ড: <span class="pw">${esc(pw)}</span><br>ওয়েবসাইট: ${esc(location.origin)}<br>অ্যাপ: ${esc(process.env.NEXT_PUBLIC_APP_LINK || location.origin)} <span class="m">(ফোনের ব্রাউজারে খুলে → "Add to Home screen" দিন)</span></div><p class="m">প্রথমবার লগইনের পর পাসওয়ার্ড বদলে নিন।</p>`, 'Admission slip ' + s.sid, { slip: true }); // half-A4 slip
  const saveBatch = safe(async () => {
    const { id, ...d } = bf; if (!d.name.trim()) throw new Error('ব্যাচের নাম দিন');
    Object.assign(d, { classNo: +d.classNo, capacity: N(d.capacity), admissionFee: N(d.admissionFee), monthlyFee: N(d.monthlyFee) }); let i = id;
    if (id) await updateDoc(doc(db, 'batches', id), d); else i = (await addDoc(collection(db, 'batches'), d)).id;
    const items = [...Object.entries(d.days).map(([day, subject]) => ({ day, time: `${d.start}–${d.end}`, subject: subject || 'ক্লাস' })), { day: d.examDay, time: `${d.start}–${d.end}`, subject: 'পরীক্ষা' }];
    await saveRoutine(i, items, !!id); // notify students only when an existing batch changes
    audit(id ? 'edit batch' : 'add batch', d.name); setBf(null); flash('ব্যাচ সেভ হয়েছে · রুটিন তৈরি হয়েছে'); loadB();
  });
  const saveStudent = safe(async () => {
    if (!sf.name.trim() || !sf.batchId) throw new Error('নাম ও ব্যাচ দিন');
    if (editId) { await updateDoc(doc(db, 'students', editId), { name: sf.name, phone: sf.phone, parentPhone: sf.parentPhone, classNo: +sf.classNo, batchId: sf.batchId, fee: N(sf.fee) }); audit('edit student', sf.name); flash('আপডেট হয়েছে'); }
    else { const j = await api('POST', sf); audit('add student', `${sf.name} ${j.sid}`); setCr({ s: { ...sf, sid: j.sid }, pw: j.password }); slip({ ...sf, sid: j.sid }, j.password); }
    setSf(null); setEditId(null); loadB(); loadS();
  });
  const openDet = safe(async s0 => { const s = { id: s0.id, ...(await getDoc(doc(db, 'students', s0.id))).data() }; setTk([]); const [pay, at, sc] = await Promise.all(['payments', 'attendance', 'scores'].map(c => list(query(collection(db, c), where('studentUid', '==', s.id))))); setDet({ s, pay: pay.sort((a, b) => b.createdAt - a.createdAt), at: at.sort((a, b) => b.month.localeCompare(a.month)), sc: sc.sort((a, b) => b.createdAt - a.createdAt) }); });
  const printDet = () => { const { s, pay, at, sc } = det, row = a => `<tr>${a.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`; printHTML(`<h1>${esc(s.name)}</h1><p class="m">ID ${esc(s.sid)} · ক্লাস ${s.classNo} · ${esc(bn(s.batchId))}</p><h2>তথ্য</h2><table>${[['স্টুডেন্টের ফোন', s.phone], ['অভিভাবকের ফোন', s.parentPhone], ['ভর্তি ফি', s.admissionFee], ['মাসিক বেতন', s.fee], ['বর্তমান ডিউ', s.due]].map(([k, v]) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`).join('')}</table>
    <h2>পেমেন্ট</h2><table>${pay.map(x => row([new Date(x.createdAt).toLocaleDateString(), typeBn(x.type) + (x.forMonth ? ' · ' + monthLabel(x.forMonth) : ''), x.amount + ' BDT', x.signedBy ? 'সই: ' + cleanSign(x.signedBy) : ''])).join('') || row(['কিছু নেই'])}</table><h2>অ্যাটেনডেন্স</h2><table>${at.map(a => { const d = Object.values(a.days || {}); return row([a.month, `${d.filter(Boolean).length}/${d.length} দিন`]); }).join('') || row(['কিছু নেই'])}</table>
    <h2>পরীক্ষার রেজাল্ট</h2><table>${sc.map(x => row([fmtD(x.date) || x.month, x.title, `${x.marks}/${x.total}`, Math.round(x.marks / x.total * 100) + '%'])).join('') || row(['কিছু নেই'])}</table>`, 'Student ' + s.sid); };
  // ---------- small helpers ----------
  // Tuition: admin ticks the months being paid, signs, saves -> payments logged, due reduced, student notified instantly
  const savePayment = safe(async () => {
    const st = det.s, fee = N(st.fee), months = [...tk].sort(), amt = months.length * fee; if (!months.length) return; if (!fee) throw new Error('এই স্টুডেন্টের মাসিক বেতন ঠিক করা নেই');
    const sign = await dialog.prompt({ title: 'সই করে নিশ্চিত করুন', message: `${st.name}-এর কাছ থেকে ${months.map(monthLabel).join(', ')} মাসের জন্য ${amt} টাকা নিচ্ছেন।`, label: 'আপনার নাম (সই)', value: cleanSign(auth.currentUser.displayName || auth.currentUser.email), ok: 'সই করে সেভ করুন' });
    if (sign === null) return; const who = cleanSign(sign); if (!who) throw new Error('নাম দিয়ে সই করুন (শুধু অক্ষর — সংখ্যা বা ইমেইল চলবে না)');
    const now = Date.now(), dueNow = months.filter(m => m <= ym).length * fee; // advance months were never added to due, so they don't reduce it
    const ops = months.map(m => b => b.set(doc(collection(db, 'payments')), { studentUid: st.id, sid: st.sid, name: st.name, amount: fee, type: 'monthly', forMonth: m, month: ym, signedBy: who, createdAt: now }));
    ops.push(b => b.set(doc(db, 'students', st.id), { paid: Object.fromEntries(months.map(m => [m, true])), due: increment(-dueNow) }, { merge: true }));
    ops.push(b => b.set(doc(collection(db, 'notifications')), { studentUid: st.id, aud: st.id, title: 'বেতন জমা হয়েছে', body: `${months.map(monthLabel).join(', ')} মাসের বেতন (${amt} টাকা) জমা হয়েছে। ধন্যবাদ!\nগ্রহণ করেছেন: ${who}`, link: '', createdAt: now }));
    push(st.id, 'বেতন জমা হয়েছে', `${months.map(monthLabel).join(', ')} মাসের বেতন (${amt} টাকা) জমা হয়েছে। ধন্যবাদ!`); await chunked(ops); audit('tuition payment', `${st.sid} ${months.join(',')} ${amt}`); flash(`${amt} টাকা সেভ হয়েছে — ${st.name}-কে জানানো হয়েছে`); await openDet(st); loadS();
  });
  // saves a batch routine, stamps "last updated" and (optionally) tells the batch
  const saveRoutine = async (id, items, notify = true) => {
    await setDoc(doc(db, 'routines', id), { batchId: id, classNo: null, all: false, items, updatedAt: Date.now() });
    if (notify) await addDoc(collection(db, 'notifications'), { studentUid: null, aud: id, title: 'ক্লাস রুটিন বদলেছে', body: 'আপনার ক্লাস রুটিন বদলানো হয়েছে। হোম পেজে রুটিন দেখে নিন।', link: '', createdAt: Date.now() }); if (notify) push(id, 'ক্লাস রুটিন বদলেছে', 'আপনার ক্লাস রুটিন বদলানো হয়েছে।');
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
    const f = rf; if (!f.title.trim() || !f.subject.trim()) throw new Error('পরীক্ষার নাম ও বিষয় দিন');
    if ((hasCq(f) && N(f.cqMax) <= 0) || (hasMcq(f) && N(f.mcqMax) <= 0)) throw new Error('পূর্ণমান দিন');
    const nd = dr ? { ...dr, ...f } : { ...f, id: doc(collection(db, 'resultDrafts')).id, classNo: +tg.classNo, marks: {}, rows: [] };
    nd.updatedAt = Date.now(); await setDoc(doc(db, 'resultDrafts', nd.id), nd); setDr(nd); setRf(null); setSv('saved');
  });
  // keyboard flow for marks: Enter -> next box in the row, last box -> back to the ID box for the next student; Shift+Enter back; ↑/↓ same column
  const markKey = e => {
    const k = e.key; if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(k)) return; e.preventDefault();
    const box = [...e.target.closest('tr').querySelectorAll('input.mk')], col = e.target.id.endsWith('-mcq') ? '-mcq' : '-cq', all = [...document.querySelectorAll('input.mk')].filter(x => x.id.endsWith(col));
    let nxt; if (k === 'Enter') nxt = box[box.indexOf(e.target) + (e.shiftKey ? -1 : 1)]; else nxt = all[all.indexOf(e.target) + (k === 'ArrowUp' ? -1 : 1)];
    if (nxt) { nxt.focus(); nxt.select(); } else if (k === 'Enter' && !e.shiftKey) document.getElementById('idq')?.focus();
  };
  // ----- rows are added by typing a student ID (name + batch then appear automatically) -----
  const rowsOf = d => d.rows || Object.keys(d.marks || {});
  const addRow = v => {
    const t = v.replace(/\D/g, '').slice(0, 6); setIdq(t); if (t.length < 6) return;
    const st = pubS.find(x => x.sid === t); if (!st) return;
    if (rowsOf(dr).includes(st.id)) { flash(`${st.name} আগেই তালিকায় আছে`, 'err'); setIdq(''); return; }
    const nd = { ...dr, rows: [st.id, ...rowsOf(dr)], marks: { ...dr.marks, [st.id]: {} } }; setDr(nd); persist(nd); setIdq('');
    setTimeout(() => document.getElementById(`mk-${st.id}-${hasCq(nd) ? 'cq' : 'mcq'}`)?.focus(), 80); // jump to the first mark box
  };
  const removeRow = uid => { const { [uid]: _gone, ...rest } = dr.marks; const nd = { ...dr, rows: rowsOf(dr).filter(x => x !== uid), marks: rest }; setDr(nd); persist(nd); };
  const checkForm = f => { if (!f.title.trim() || !f.subject.trim()) throw new Error('পরীক্ষার নাম ও বিষয় দিন'); if ((hasCq(f) && N(f.cqMax) <= 0) || (hasMcq(f) && N(f.mcqMax) <= 0)) throw new Error('পূর্ণমান দিন'); };
  const openUpload = () => { try { if (!dr) checkForm(rf); setUp(true); } catch (e) { flash(e.message, 'err'); } };
  const templateCsv = () => { const d = dr || rf, head = d.type === 'both' ? 'Student ID,CQ marks,MCQ marks' : d.type === 'mcq' ? 'Student ID,MCQ marks' : 'Student ID,CQ marks', a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`${head}\n123456,${d.type === 'both' ? '35,12' : '35'}\n`], { type: 'text/csv' })); a.download = 'marks-template.csv'; a.click(); };
  // Upload sheet: column 1 = student ID, column 2 = CQ marks (MCQ marks for MCQ-only), column 3 = MCQ marks (only for CQ + MCQ).
  // The spreadsheet reader is loaded only now, so it never slows down the rest of the site.
  const doUpload = safe(async file => {
    const f = dr || rf; if (!dr) checkForm(rf); if (file.size > 2e6) throw new Error('ফাইলটি ২ MB-এর বেশি বড়');
    const XLSX = await import('xlsx'), wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }), data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); if (data.length > 3000) throw new Error('একসঙ্গে ৩০০০ সারির বেশি নেওয়া যাবে না');
    const bySid = Object.fromEntries(pubS.map(x => [x.sid, x])), nd = dr ? { ...dr, marks: { ...dr.marks }, rows: [...rowsOf(dr)] } : { ...rf, id: doc(collection(db, 'resultDrafts')).id, classNo: +tg.classNo, marks: {}, rows: [] };
    const ok = [], bad = [];
    data.forEach((r, i) => {
      const sid = String(r[0] ?? '').trim().replace(/\.0+$/, ''); if (!sid || (i === 0 && !/^\d+$/.test(sid))) return; // blank line or header row
      const st = bySid[sid]; if (!st) return bad.push(`${sid}: ক্লাস ${tg.classNo}-এ এই আইডির স্টুডেন্ট নেই`);
      const a = String(r[1] ?? '').trim(), b = String(r[2] ?? '').trim(), v = f.type === 'mcq' ? { mcq: a } : f.type === 'cq' ? { cq: a } : { cq: a, mcq: b };
      if (Object.values(v).some(x => x !== '' && isNaN(+x))) return bad.push(`${sid}: নম্বর সংখ্যায় হতে হবে`);
      if (!nd.rows.includes(st.id)) nd.rows.push(st.id); nd.marks[st.id] = v; ok.push(sid);
    });
    if (!ok.length) { await dialog.alert({ title: 'কিছুই আনা যায়নি', message: bad.slice(0, 8).join('\n') || 'প্রথম কলামে কোনো স্টুডেন্ট আইডি পাওয়া যায়নি।' }); return; }
    nd.updatedAt = Date.now(); await setDoc(doc(db, 'resultDrafts', nd.id), nd); setDr(nd); setRf(null); setUp(false); setSv('saved');
    if (bad.length) await dialog.alert({ title: `${ok.length}টি এসেছে, ${bad.length}টি বাদ গেছে`, message: bad.slice(0, 8).join('\n') + (bad.length > 8 ? `\n…আরও ${bad.length - 8}টি` : '') }); else flash(`${ok.length} জনের নম্বর এসেছে — মিলিয়ে নিয়ে পাবলিশ করুন`);
  });
  const backToList = () => { clearTimeout(saveT.current); if (dr) setDoc(doc(db, 'resultDrafts', dr.id), { ...dr, updatedAt: Date.now() }).catch(() => { }); setDr(null); setBfil(''); loadResults(); };
  const delDraft = safe(async d => { if (!await dialog.confirm({ title: 'ড্রাফট ডিলিট করবেন?', message: `"${d.title}" ও এ পর্যন্ত দেওয়া নম্বর মুছে যাবে।`, ok: 'ডিলিট', danger: true })) return; await deleteDoc(doc(db, 'resultDrafts', d.id)); setDrafts(x => x.filter(y => y.id !== d.id)); });
  const publishResult = safe(async () => {
    const d = dr, now = Date.now(), c = +d.classNo; clearTimeout(saveT.current);
    const rows = pubS.filter(st => isPresent(d, d.marks[st.id]));
    if (!rows.length) throw new Error('কমপক্ষে একজনের নম্বর দিন');
    for (const st of rows) { const m = d.marks[st.id]; if ((hasCq(d) && (N(m.cq) < 0 || N(m.cq) > N(d.cqMax))) || (hasMcq(d) && (N(m.mcq) < 0 || N(m.mcq) > N(d.mcqMax)))) throw new Error(`নম্বর পূর্ণমানের বেশি বা কম: ${st.sid} ${st.name}`); }
    if (!await dialog.confirm({ title: d.examId ? 'পাবলিশ করা রেজাল্টে পরিবর্তন সেভ করবেন?' : 'রেজাল্ট পাবলিশ করবেন?', message: `${rows.length} জন স্টুডেন্ট র‍্যাংকসহ "${d.title}" দেখতে পাবে।`, ok: 'পাবলিশ করুন' })) return;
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
    else ops.push(b => b.set(doc(collection(db, 'notifications')), { studentUid: null, aud: c, title: `রেজাল্ট পাবলিশ হয়েছে: ${d.title}`, body: `${d.subject} · ${fmtD(d.date)}\n"রেজাল্ট" ট্যাবে নিজের নম্বর ও র‍্যাংক দেখো।`, link: '', createdAt: now }));
    ops.push(b => b.delete(doc(db, 'resultDrafts', d.id)));
    await chunked(ops);
    if (!d.examId) push(c, `রেজাল্ট পাবলিশ হয়েছে: ${d.title}`, `${d.subject} · ${fmtD(d.date)} — "রেজাল্ট" ট্যাবে নিজের নম্বর ও র‍্যাংক দেখো।`);
    if (d.examId) await Promise.all(pubS.map(st => recalc(st.id))); // an edit changes old numbers, so rebuild each student's average
    audit(d.examId ? 'edit result' : 'publish result', `${d.title} class ${c}`); setDr(null); setRf(null); setBfil(''); await loadResults(); flash('রেজাল্ট পাবলিশ হয়েছে — স্টুডেন্টরা জানতে পেরেছে'); loadS();
  });
  // open a published result as an editable draft
  const editResult = safe(async e => {
    const sc = await list(query(collection(db, 'scores'), where('examId', '==', e.id))), type = e.type || 'cq', marks = {};
    sc.forEach(x => { marks[x.studentUid] = type === 'mcq' ? { mcq: x.mcq ?? x.marks } : type === 'both' ? { cq: x.cq ?? '', mcq: x.mcq ?? '' } : { cq: x.cq ?? x.marks }; });
    const nd = { id: doc(collection(db, 'resultDrafts')).id, examId: e.id, examCreatedAt: e.createdAt, classNo: e.classNo, title: e.title, subject: e.subject || '', type, cqMax: e.cqMax ?? e.total, mcqMax: e.mcqMax ?? '', date: e.date || `${e.month}-01`, marks, rows: Object.keys(marks), updatedAt: Date.now() };
    await setDoc(doc(db, 'resultDrafts', nd.id), nd); setDr(nd); setSv('saved');
  });
  const unpublish = safe(async e => { if (!await dialog.confirm({ title: 'রেজাল্টের পাবলিশ বাতিল করবেন?', message: `"${e.title}" সব স্টুডেন্টের রেজাল্ট ট্যাব থেকে সরে যাবে।`, ok: 'পাবলিশ বাতিল', danger: true })) return; const sc = await list(query(collection(db, 'scores'), where('examId', '==', e.id))); await chunked([...sc.map(x => b => b.delete(doc(db, 'scores', x.id))), b => b.delete(doc(db, 'exams', e.id))]); await Promise.all(pubS.map(st => recalc(st.id))); audit('delete result', e.title); flash('রেজাল্ট সরানো হয়েছে'); loadResults(); });
  // ---------- Lecture sheet / Notice ----------
  const publishOther = safe(async () => {
    const now = Date.now(), t = tf(); if (!p.title.trim()) throw new Error('শিরোনাম দিন');
    if ((p.url && !safeUrl(p.url)) || (p.link && !safeUrl(p.link))) throw new Error('লিংক http:// বা https:// দিয়ে শুরু হতে হবে');
    const note = (title, body = '', link = '') => b => b.set(doc(collection(db, 'notifications')), { studentUid: null, title, body, link, createdAt: now, ...t });
    const ops = []; let pa; // pa = push message for this publish
    if (kind === 'sheet') { ops.push(b => b.set(doc(collection(db, 'sheets')), { title: p.title, url: p.url, createdAt: now, ...t })); ops.push(note(`নতুন লেকচার শিট: ${p.title}`, 'নতুন লেকচার শিট যোগ হয়েছে। "লেকচার শিট" ট্যাব থেকে নামিয়ে নিন।', p.url)); pa = [`নতুন লেকচার শিট: ${p.title}`, 'নতুন লেকচার শিট যোগ হয়েছে।']; }
    else {
      if (cl.on && !cl.dates.length) throw new Error('বন্ধের অন্তত একটি তারিখ বাছুন');
      const body = cl.on ? `${p.body || ''}\n\nক্লাস বন্ধ থাকবে: ${cl.dates.map(dayLabel).join(', ')}`.trim() : p.body;
      ops.push(note(p.title, body, p.link)); pa = [p.title, body];
      if (cl.on) ops.push(b => b.set(doc(collection(db, 'closures')), { aud: t.aud, dates: cl.dates, title: p.title, createdAt: now })); // drives the red routine rows
    }
    await chunked(ops); const pr = pa ? await push(t.aud, pa[0], pa[1], '/student') : null; audit('publish ' + kind, p.title); setP({ title: '', total: 100, url: '', body: '' }); setCl({ on: false, dates: [], d: '' }); flash(pr?.error ? `পাবলিশ হয়েছে। ফোনে পুশে সমস্যা: ${pr.error}` : `পাবলিশ হয়েছে — স্টুডেন্টরা জানতে পেরেছে${pr ? ` · পুশ গেছে ${pr.ok}টি ডিভাইসে` : ''}`, pr?.error ? 'err' : 'ok');
  });
  const exportPays = () => { const q = csvCell, rows = fx.pays.map(x => { const st = names[x.studentUid] || {}; return [new Date(x.createdAt).toLocaleDateString(LOCALE), x.sid || st.sid || '', x.name || st.name || '', x.type || 'monthly', x.forMonth || '', x.amount, cleanSign(x.signedBy)].map(q).join(','); }); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + ['date,id,name,type,for month,amount,signed by', ...rows].join('\n')], { type: 'text/csv' })); a.download = `collections-${fm}.csv`; a.click(); };
  const exportCSV = safe(async () => { const all = await list(S), h = ['sid', 'name', 'classNo', 'batch', 'phone', 'parentPhone', 'admissionFee', 'fee', 'due', 'active'], q = csvCell; const csv = [h.join(','), ...all.map(s => [s.sid, s.name, s.classNo, bn(s.batchId), s.phone, s.parentPhone, s.admissionFee, s.fee, s.due, s.active].map(q).join(','))].join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = `students-${ym}.csv`; a.click(); });
  const sendNote = safe(async () => { const s = await list(query(S, where('sid', '==', nt.sid.trim()), limit(1))); if (!s[0]) throw new Error('এই আইডির কোনো স্টুডেন্ট নেই'); await addDoc(collection(db, 'notifications'), { studentUid: s[0].id, aud: s[0].id, title: nt.title || (nt.text.length > 30 ? nt.text.slice(0, 30) + '…' : nt.text), body: nt.text, link: '', createdAt: Date.now() }); const pr = await push(s[0].id, nt.title || (nt.text.length > 30 ? nt.text.slice(0, 30) + '…' : nt.text), nt.text); audit('notify', s[0].sid); setNt({ sid: '', text: '' }); flash(`${s[0].name}-কে পাঠানো হয়েছে · ফোনে পুশ: ${pr.ok || 0}টি ডিভাইস${pr.error ? ' — ' + pr.error : pr.tokens ? '' : ' (এই স্টুডেন্ট এখনো নোটিফিকেশন চালু করেনি)'}`, pr.ok ? 'ok' : 'err'); });
  // search by ID, mobile number (student or parent) or name (starts with)
  const search = safe(async e => {
    e.preventDefault(); const t = q.trim(); if (!t) return setHit(null);
    const L = c => list(query(S, ...c, limit(30))), cap = t[0].toUpperCase() + t.slice(1);
    const jobs = /^\d+$/.test(t) ? [L([where('sid', '==', t)]), L([where('phone', '==', t)]), L([where('parentPhone', '==', t)])] : [...new Set([t, cap, t.toLowerCase()])].map(v => L([where('name', '>=', v), where('name', '<=', v + '\uf8ff')]));
    const r = (await Promise.all(jobs)).flat(), seen = new Set(), out = r.filter(x => !seen.has(x.id) && seen.add(x.id));
    setHit(out); if (!out.length) flash('কোনো স্টুডেন্ট পাওয়া যায়নি', 'err');
  });
  const sorted = c => batches.filter(b => b.classNo === c).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  const Cards = ({ full }) => <>{CLS.map(c => sorted(c).length > 0 && <div key={c}><div className="mut" style={{ margin: '14px 0 6px' }}>ক্লাস {c}</div><div className="crow">{sorted(c).map(b => { const n = cnt.per[b.id] ?? 0, isFull = b.capacity && n >= b.capacity, pf = perf[b.id] || {}; return <div key={b.id} className={'bc' + (b.id === bid ? ' sel' : '')} style={{ background: CC[c], color: ink(CC[c]) }} onClick={() => setBid(b.id)}>
    <b>{b.name}</b>{isFull && <span className="chip fullc">ফুল</span>}<div>{b.start}–{b.end}</div><div>{n}/{b.capacity || '∞'} জন</div>
    {full && <><div style={{ opacity: .85 }}>{Object.keys(b.days || {}).map(k => DAY_BN[k]).join(', ') || '—'} · পরীক্ষা {DAY_BN[b.examDay]}</div><div>ফি {b.admissionFee || 0} + মাসে {b.monthlyFee || 0}</div><div>গড় অ্যাটেনডেন্স: <b>{pf.att != null ? pf.att + '%' : '—'}</b></div><div>গড় রেজাল্ট: <b>{pf.res != null ? Math.round(pf.res) + '%' : '—'}</b></div><button className="ghost" onClick={e => { e.stopPropagation(); setBf({ ...B0, ...b, id: b.id, days: b.days || {} }); }}>এডিট</button></>}</div>; })}</div></div>)}</>;
  const Pick = <select value={bid} onChange={e => setBid(e.target.value)}>{batches.map(b => <option key={b.id} value={b.id}>ক্লাস {b.classNo} · {b.name}</option>)}</select>;
  const I = (o, set, k, ph, x = {}) => <input placeholder={ph} value={o[k]} onChange={e => set({ ...o, [k]: e.target.value })} {...x} />;
  const bOpts = sf ? batches.filter(b => b.classNo === +sf.classNo && (b.id === sf.batchId || !b.capacity || (cnt.per[b.id] ?? 0) < b.capacity)).sort((a, b) => (a.start || '').localeCompare(b.start || '')) : [];
  // ---- collections table (one month) + collapsed earlier months ----
  const payTable = pays => { const g = groupPays(pays); return <>{g.length ? <div className="tw"><table><tbody>{g.slice(0, 50).map(x => { const st = names[x.studentUid] || {}, tot = x.items.reduce((a, i) => a + N(i.amount), 0); return <tr key={x.id}><td className="mut">{new Date(x.createdAt).toLocaleDateString(LOCALE)}</td><td>{x.name || st.name || '—'} <span className="mut">{x.sid || st.sid || ''}</span></td>
    <td><span className="chip">{x.items.map(i => i.type === 'admission' ? 'ভর্তি' : (i.forMonth ? monthLabel(i.forMonth) : 'মাসিক')).join(' + ')}</span></td><td><b>{x.items.map(i => i.amount).join(' + ')}</b>{x.items.length > 1 && <span className="mut"> = {tot}</span>}</td></tr>; })}</tbody></table></div> : <p className="mut">কোনো কালেকশন নেই।</p>}{g.length > 50 && <p className="mut">সর্বশেষ ৫০টি দেখানো হচ্ছে (মোট {g.length}) — সব পেতে CSV নামান।</p>}</>; };
  const prevMonths = []; for (let m = addM(fm, -1); fpm && m >= fpm && prevMonths.length < 24; m = addM(m, -1)) prevMonths.push(m);
  const toggleMonth = async m => { const open = !openM[m]; setOpenM(o => ({ ...o, [m]: open })); if (open && !oldM[m]) { try { const P = await list(query(collection(db, 'payments'), where('month', '==', m))); P.sort((a, b) => b.createdAt - a.createdAt); setOldM(o => ({ ...o, [m]: { pays: P, total: P.reduce((a, x) => a + N(x.amount), 0) } })); resolveNames(P); } catch (e) { flash(e.message, 'err'); } } };
  const cost = N(fin.sheetCost) + N(fin.teacherCost) + N(fin.electricity) + N(fin.other), list_ = hit || students, pages = Math.max(1, Math.ceil(list_.length / 10)), view = list_.slice(pg * 10, pg * 10 + 10), pubMap = Object.fromEntries(pubS.map(st => [st.id, st]));
  const pager = (n, per, p, set) => n > per && <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}><button className="ghost" disabled={p === 0} onClick={() => set(p - 1)}><Ic n="chevron_left" /> আগের</button><span className="mut">পাতা {p + 1} / {Math.ceil(n / per)} · মোট {n}</span><button className="ghost" disabled={(p + 1) * per >= n} onClick={() => set(p + 1)}>পরের <Ic n="chevron_right" /></button></div>;
  const StudentRows = <div className="card"><div className="tw"><table><tbody>{view.map(s => <tr key={s.id} style={{ opacity: s.active ? 1 : .5 }}><td>{s.sid}</td><td><a style={{ cursor: 'pointer', color: 'var(--pri)', fontWeight: 500 }} onClick={() => openDet(s)}>{s.name}</a></td><td className="mut">{bn(s.batchId)}</td><td><div className="row">
    <button className="ghost" onClick={() => { setSf({ ...S0, ...s }); setEditId(s.id); }}><Ic n="edit" /><span className="lbl">এডিট</span></button>
    <button className="ghost" onClick={safe(async () => { await api('PATCH', { uid: s.id, action: 'active', active: !s.active }); audit('toggle active', s.sid); loadB(); loadS(); setHit(null); })}><Ic n="block" /><span className="lbl">{s.active ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}</span></button>
    <button className="ghost" onClick={safe(async () => { if (await dialog.confirm({ title: 'পাসওয়ার্ড রিসেট করবেন?', message: `${s.name}-এর জন্য নতুন পাসওয়ার্ড তৈরি হবে।`, ok: 'রিসেট' })) { const j = await api('PATCH', { uid: s.id, action: 'reset' }); audit('reset password', s.sid); setCr({ s, pw: j.password, reset: true }); } })}><Ic n="lock_reset" /><span className="lbl">পাসওয়ার্ড রিসেট</span></button>
    <button className="danger" onClick={safe(async () => { if (await dialog.confirm({ title: 'স্টুডেন্ট ডিলিট করবেন?', message: `${s.name} ও তার সব তথ্য চিরতরে মুছে যাবে।`, ok: 'ডিলিট', danger: true })) { await api('DELETE', { uid: s.id }); audit('delete student', `${s.sid} ${s.name}`); setHit(null); loadB(); loadS(); } })}><Ic n="delete" /><span className="lbl">ডিলিট</span></button></div></td></tr>)}</tbody></table></div>{!list_.length && <p className="mut">কোনো স্টুডেন্ট পাওয়া যায়নি।</p>}{pager(list_.length, 10, pg, setPg)}</div>;
  return <Shell title="অ্যাডমিন" overlay={intro ? <Intro role="admin" setTab={setTab} onClose={closeIntro} /> : null} right={<button className="icon" aria-label="সাহায্য" onClick={() => setIntro(true)}><Ic n="help" /></button>} tabs={ADMIN_TABS} tab={tab} setTab={setTab} toast={toast} onLogout={() => signOut(auth).then(() => r.push('/login'))}>
    {['overview', 'students', 'attendance', 'routine'].includes(tab) && <div style={{ margin: '12px 0 0' }}>{Pick}</div>}
    {tab === 'overview' && <><div className="card" data-tour="active" style={{ marginTop: 12 }}><span className="mut">সক্রিয় স্টুডেন্ট</span><div className="big">{cnt.active}</div></div><Cards />
      {/* search any student by 6-digit ID */}
      <form className="row" data-tour="osearch" style={{ margin: '12px 0' }} onSubmit={search}><input data-search placeholder="আইডি, নাম বা মোবাইল দিয়ে খুঁজুন" value={q} onChange={e => setQ(e.target.value)} inputMode="numeric" style={{ flex: 1, minWidth: 160 }} /><button><Ic n="search" /> খুঁজুন</button>{hit && <button type="button" className="ghost" onClick={() => { setHit(null); setQ(''); }}>মুছুন</button>}</form>
      {hit ? StudentRows : <><div className="card tw"><table><thead><tr><th>আইডি</th><th>নাম</th><th>ডিউ</th><th>অগ্রগতি</th><th></th><th></th></tr></thead><tbody>{students.slice(pg * 10, pg * 10 + 10).map(s => <tr key={s.id}><td>{s.sid}</td><td>{s.name}</td><td>{s.due || 0}</td><td style={{ width: 150 }}><div className="bar"><i style={{ width: (s.progress || 0) + '%' }} /></div><span className="mut">{s.progress ?? '—'}%</span></td><td className="risk">{risk(s) ? <><Ic n="warning" s={18} /> ঝুঁকিতে</> : ''}</td>
        <td><button className="ghost" onClick={() => openDet(s)}><Ic n="payments" /> টাকা নিন</button></td></tr>)}</tbody></table></div>{pager(students.length, 10, pg, setPg)}</>}</>}
    {tab === 'students' && <><div className="row" style={{ margin: '12px 0' }}><button data-tour="newstu" onClick={() => { const b = batches.find(x => x.id === bid); setEditId(null); setSf({ ...S0, classNo: b?.classNo || 6 }); }}><Ic n="person_add" /> নতুন স্টুডেন্ট</button><button className="ghost" onClick={exportCSV}><Ic n="download" /> CSV নামান</button>
      <form className="row" onSubmit={search}><input data-search placeholder="আইডি, নাম বা মোবাইল দিয়ে খুঁজুন" value={q} onChange={e => setQ(e.target.value)} style={{ width: 240 }} /><button className="ghost"><Ic n="search" /> খুঁজুন</button>{hit && <button type="button" className="ghost" onClick={() => { setHit(null); setQ(''); }}>মুছুন</button>}</form></div>{StudentRows}</>}
    {tab === 'publish' && <>
      <div className="row" data-tour="pubsel" style={{ margin: '12px 0' }}>
        <select value={kind} disabled={!!dr} onChange={e => { const v = e.target.value; setKind(v); setTg(t => ({ ...t, scope: v === 'result' || (v === 'sheet' && t.scope === 'all') ? 'class' : t.scope })); }}><option value="result">রেজাল্ট</option><option value="sheet">লেকচার শিট</option><option value="notice">নোটিস</option></select>
        {kind !== 'result' && <select value={tg.scope} onChange={e => setTg({ ...tg, scope: e.target.value })}>{kind === 'notice' && <option value="all">সব স্টুডেন্ট</option>}<option value="class">পুরো ক্লাস</option><option value="batch">একটি ব্যাচ</option></select>}
        {tg.scope === 'class' && <select value={tg.classNo} disabled={!!dr} onChange={e => setTg({ ...tg, classNo: e.target.value })}>{CLS.map(c => <option key={c} value={c}>ক্লাস {c}</option>)}</select>}
        {tg.scope === 'batch' && <select value={tg.batchId || batches[0]?.id} onChange={e => setTg({ ...tg, batchId: e.target.value })}>{batches.map(b => <option key={b.id} value={b.id}>ক্লাস {b.classNo} · {b.name}</option>)}</select>}</div>
      {kind === 'result' ? <>
        {/* step 1: exam details form */}
        {rf && <div className="card fade"><h3>{dr ? 'পরীক্ষার তথ্য এডিট' : 'New result · Class ' + tg.classNo}</h3><div className="f2">
          <input placeholder="পরীক্ষার নাম" value={rf.title} onChange={e => setRf({ ...rf, title: e.target.value })} /><input placeholder="বিষয়" value={rf.subject} onChange={e => setRf({ ...rf, subject: e.target.value })} />
          <select value={rf.type} onChange={e => setRf({ ...rf, type: e.target.value })}><option value="cq">শুধু CQ</option><option value="mcq">শুধু MCQ</option><option value="both">CQ + MCQ</option></select>
          {rf.type !== 'mcq' && <input type="number" inputMode="decimal" placeholder="CQ পূর্ণমান" value={rf.cqMax} onChange={e => setRf({ ...rf, cqMax: e.target.value })} />}
          {rf.type !== 'cq' && <input type="number" inputMode="decimal" placeholder="MCQ পূর্ণমান" value={rf.mcqMax} onChange={e => setRf({ ...rf, mcqMax: e.target.value })} />}
          <label className="mut">পরীক্ষার তারিখ<input type="date" value={rf.date} onChange={e => setRf({ ...rf, date: e.target.value })} /></label></div>
          <div className="row" style={{ marginTop: 8 }}><button disabled={busy} onClick={saveForm}>{dr ? 'তথ্য সেভ করুন' : 'নম্বর দেওয়া শুরু করুন'}</button>{!dr && <button className="ghost" onClick={openUpload}><Ic n="upload_file" /> শিট আপলোড</button>}<button className="ghost" onClick={() => setRf(null)}>বাতিল</button></div></div>}
        {/* step 0: drafts + published list */}
        {!dr && !rf && <>
          <div className="card"><div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>রেজাল্ট · ক্লাস {tg.classNo}</h3><button onClick={() => setRf(RF0())}><Ic n="add" /> নতুন রেজাল্ট</button></div></div>
          {drafts.length > 0 && <div className="card"><h3>ড্রাফট <span className="mut">(নিজে নিজে সেভ হয়, স্টুডেন্টরা দেখে না)</span></h3>{drafts.map(d => <div key={d.id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0' }}><span>{d.title} <span className="mut">· {d.subject} · {Object.keys(d.marks || {}).length} জনের নম্বর দেওয়া হয়েছে{d.examId ? ' · পাবলিশ করা রেজাল্ট এডিট হচ্ছে' : ''}</span></span><span className="row"><button onClick={() => { setDr(d); setSv('saved'); }}>আবার শুরু</button><button className="danger" onClick={() => delDraft(d)}>ডিলিট</button></span></div>)}</div>}
          <div className="card"><h3>পাবলিশ করা</h3>{exams.map(e => <div key={e.id} className="row" style={{ justifyContent: 'space-between', padding: '6px 0' }}><span>{e.title} <span className="mut">· {e.subject || ''} {e.date || e.month} · /{e.total}</span></span><span className="row"><button className="ghost" onClick={() => editResult(e)}>এডিট</button><button className="danger" onClick={() => unpublish(e)}>পাবলিশ বাতিল</button></span></div>)}{!exams.length && <p className="mut">এখনো কিছু নেই।</p>}</div></>}
        {/* step 2: type a student ID -> name + batch appear -> enter marks (autosaved) */}
        {dr && !rf && <div className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}><div><b>{dr.title}</b><div className="mut">{dr.subject} · {fmtD(dr.date)} · {dr.type === 'both' ? 'CQ + MCQ' : dr.type.toUpperCase()} · পূর্ণমান {maxTotal(dr)}</div></div><span className={'chip sv ' + sv}>{sv === 'saving' ? 'সেভ হচ্ছে…' : sv === 'error' ? '⚠ সেভ হয়নি' : '✓ সেভ হয়েছে'}</span></div>
          <div className="row" style={{ margin: '10px 0' }}><input id="idq" placeholder="স্টুডেন্ট আইডি লিখুন" inputMode="numeric" maxLength={6} value={idq} onChange={e => addRow(e.target.value)} autoFocus style={{ width: 170 }} />
            <button className="ghost" onClick={() => setUp(true)}><Ic n="upload_file" /> শিট আপলোড</button>
            <button className="ghost" onClick={() => setRf({ title: dr.title, subject: dr.subject, type: dr.type, cqMax: dr.cqMax, mcqMax: dr.mcqMax, date: dr.date })}>তথ্য এডিট</button><button className="ghost" onClick={backToList}><Ic n="arrow_back" /> ফিরে যান</button></div>
          {idq.length === 6 && !pubS.some(st => st.sid === idq) && <p className="risk" style={{ margin: '0 0 8px' }}>ক্লাস {tg.classNo}-এ {idq} আইডির কোনো স্টুডেন্ট নেই</p>}
          {rowsOf(dr).length > 0 && <div className="tw"><table><thead><tr><th>আইডি</th><th>নাম</th><th>ব্যাচ</th>{hasCq(dr) && <th>CQ /{dr.cqMax}</th>}{hasMcq(dr) && <th>MCQ /{dr.mcqMax}</th>}<th>মোট</th><th></th></tr></thead>
            <tbody>{rowsOf(dr).map(uid => { const st = pubMap[uid], m = dr.marks[uid] || {}; if (!st) return null; return <tr key={uid}><td>{st.sid}</td><td>{st.name}</td><td className="mut">{bn(st.batchId)}</td>
              {hasCq(dr) && <td><input id={`mk-${uid}-cq`} onKeyDown={markKey} className="mk" type="number" inputMode="decimal" min="0" step="any" value={m.cq ?? ''} style={{ borderColor: N(m.cq) > N(dr.cqMax) ? 'var(--bad)' : undefined }} onChange={e => setMark(uid, 'cq', e.target.value)} /></td>}
              {hasMcq(dr) && <td><input id={`mk-${uid}-mcq`} onKeyDown={markKey} className="mk" type="number" inputMode="decimal" min="0" step="any" value={m.mcq ?? ''} style={{ borderColor: N(m.mcq) > N(dr.mcqMax) ? 'var(--bad)' : undefined }} onChange={e => setMark(uid, 'mcq', e.target.value)} /></td>}
              <td>{isPresent(dr, m) ? rowTotal(dr, m) : '—'}</td><td><button className="icon" aria-label="সরান" onClick={() => removeRow(uid)}><Ic n="close" /></button></td></tr>; })}</tbody></table></div>}
          {!rowsOf(dr).length && <p className="mut">ওপরে স্টুডেন্ট আইডি লিখুন — নাম ও ব্যাচ নিজে আসবে, তারপর নম্বর দিন। অথবা শিট আপলোড করুন।</p>}
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 10 }}><span className="mut">{rowsOf(dr).filter(uid => isPresent(dr, dr.marks[uid])).length}/{rowsOf(dr).length} জনের নম্বর দেওয়া হয়েছে · তালিকায় না থাকা স্টুডেন্ট অনুপস্থিত ধরা হবে</span><button disabled={busy} onClick={publishResult}>রেজাল্ট পাবলিশ করুন</button></div></div>}
      </> : <form className="card" onSubmit={e => { e.preventDefault(); if (!busy && p.title) publishOther(); }}>
        <input placeholder="শিরোনাম" value={p.title} onChange={e => setP({ ...p, title: e.target.value })} style={{ width: '100%' }} />
        {kind === 'sheet' && <input placeholder="লিংক (Google Drive-এর শেয়ার লিংক নিজে ডাউনলোড হবে)" value={p.url} onChange={e => setP({ ...p, url: e.target.value })} style={{ width: '100%' }} />}
        {kind === 'notice' && <>
          <textarea placeholder="নোটিসের বিস্তারিত (লিংক ক্লিক করা যাবে)" rows="4" style={{ width: '100%' }} value={p.body} onChange={e => setP({ ...p, body: e.target.value })} />
          <input placeholder="বাটনের লিংক (ঐচ্ছিক)" value={p.link || ''} onChange={e => setP({ ...p, link: e.target.value })} style={{ width: '100%' }} />
          {/* class-closed notice: chosen dates turn that day's routine row red for students */}
          <label className="row" style={{ margin: '8px 0' }}><input type="checkbox" checked={cl.on} onChange={e => setCl({ ...cl, on: e.target.checked })} style={{ margin: 0, minHeight: 0 }} /> এটি ক্লাস বন্ধের নোটিস</label>
          {cl.on && <div><div className="row"><input type="date" value={cl.d} onChange={e => setCl({ ...cl, d: e.target.value })} /><button type="button" className="ghost" onClick={() => cl.d && !cl.dates.includes(cl.d) && setCl({ ...cl, dates: [...cl.dates, cl.d].sort(), d: '' })}>দিন যোগ করুন</button></div>
            <div className="row" style={{ margin: '6px 0' }}>{cl.dates.map(x => <span key={x} className="chip" style={{ cursor: 'pointer', background: '#FCE2E2', color: '#161a29' }} onClick={() => setCl({ ...cl, dates: cl.dates.filter(y => y !== x) })}>{dayLabel(x)} ✕</span>)}{!cl.dates.length && <span className="mut">এখনো কোনো দিন বাছা হয়নি</span>}</div></div>}</>}
        <button disabled={busy || !p.title} style={{ marginTop: 8 }}>পাবলিশ করুন</button></form>}
    </>}
    {tab === 'attendance' && <div className="card" data-tour="att"><h3>অ্যাটেনডেন্স · {ym}-{today}</h3>{students.filter(s => s.active).map(s => <label key={s.id} className="row" style={{ padding: '4px 0' }}><input type="checkbox" checked={att[s.id] ?? true} onChange={e => setAtt({ ...att, [s.id]: e.target.checked })} />{s.sid} {s.name}</label>)}
      <button disabled={busy} style={{ marginTop: 10 }} onClick={safe(async () => { const act = students.filter(s => s.active), pr = act.filter(s => att[s.id] ?? true).length; await Promise.all([...act.map(s => setDoc(doc(db, 'attendance', `${s.id}_${ym}`), { studentUid: s.id, month: ym, days: { [today]: att[s.id] ?? true } }, { merge: true })), setDoc(doc(db, 'attendanceDays', `${bid}_${ym}`), { batchId: bid, month: ym, days: { [today]: { present: pr, total: act.length } } }, { merge: true })]); audit('attendance', bn(bid)); flash('সেভ হয়েছে'); })}>আজকের অ্যাটেনডেন্স সেভ করুন</button></div>}
    {tab === 'routine' && <div className="card"><h3>রুটিন <span className="mut">(ব্যাচের সময় থেকে নিজে তৈরি হয়; ইচ্ছামতো বদলান)</span></h3><p className="mut">প্রতি লাইনে একটি: দিন|সময়|বিষয় (দিন: Sat, Sun, Mon, Tue, Wed, Thu, Fri)</p><textarea rows="8" style={{ width: '100%' }} value={rt} onChange={e => setRt(e.target.value)} />
      <button onClick={safe(async () => { const items = rt.split('\n').map(l => l.split('|').map(x => x.trim())).filter(a => a.length === 3).map(([day, time, subject]) => ({ day, time, subject })); await saveRoutine(bid, items); audit('routine', bn(bid)); flash('রুটিন সেভ হয়েছে — স্টুডেন্টরা জানতে পেরেছে'); })}>সেভ করুন</button></div>}
    {tab === 'cash flow' && <><div className="row" style={{ margin: '12px 0' }}><input type="month" value={fm} max={ym} onChange={e => e.target.value && setFm(e.target.value)} />{fm !== ym && <button className="ghost" onClick={() => setFm(ym)}>এই মাস</button>}<button className="ghost" disabled={fxLoad} onClick={loadCash}>{fxLoad ? 'লোড হচ্ছে…' : <><Ic n="refresh" /> রিফ্রেশ</>}</button></div>
      {fxErr && <div className="card warn"><b>কিছু সংখ্যা লোড হয়নি</b><div className="mut">{fxErr}</div></div>}
      <div className="grid" data-tour="cash" style={{ opacity: fxLoad ? .5 : 1 }}>
        <div className="card"><div className="mut">নতুন ভর্তি</div><div className="big">{fx.n}</div><div className="mut">{fx.n1} জন প্রথম মাসের ফি দিয়েছে · {fx.n2} জনের বাকি</div></div>
        <div className="card"><div className="mut">আদায় হয়েছে</div><div className="big">{fx.rec}</div><div className="mut">ভর্তি {fx.adm} · বেতন {fx.tui}</div></div>
        <div className="card"><div className="mut">এখনো আদায় বাকি</div><div className="big">{fx.still ?? '—'}</div><div className="mut">অপরিশোধিত মাস ও প্রথম মাসের বকেয়া</div></div>
        <div className="card"><div className="mut">মোট প্রত্যাশিত</div><div className="big">{fx.still == null ? '—' : fx.rec + fx.still}</div></div></div>
      <div className="card"><h3>খরচ · {fm}</h3>{[['sheetCost', 'লেকচার শিট'], ['teacherCost', 'শিক্ষক'], ['electricity', 'বিদ্যুৎ বিল'], ['other', 'অন্যান্য']].map(([k, l]) => <div key={k} className="row" style={{ justifyContent: 'space-between' }}><span>{l}</span><input type="number" style={{ width: 140 }} value={fin[k]} onChange={e => setFin({ ...fin, [k]: e.target.value })} /></div>)}
        <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}><b>মোট খরচ</b><b>{cost}</b></div><div className="row" style={{ justifyContent: 'space-between' }}><b>লাভ (আদায় − খরচ)</b><b className={fx.rec - cost < 0 ? 'risk' : ''} style={{ fontSize: 22 }}>{fx.rec - cost}</b></div><div className="mut">সব আদায় হলে: {fx.still == null ? '—' : fx.rec + fx.still - cost}</div>
        <button style={{ marginTop: 10 }} onClick={safe(async () => { await setDoc(doc(db, 'finance', fm), { sheetCost: N(fin.sheetCost), teacherCost: N(fin.teacherCost), electricity: N(fin.electricity), other: N(fin.other), ...(fm === ym ? { dueSnap: fx.still } : {}) }, { merge: true }); audit('finance', fm); flash('সেভ হয়েছে'); })}>মাসের হিসাব সেভ করুন</button></div>
      <div className="card"><div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>কালেকশন · {monthLabel(fm)}</h3><button className="ghost" onClick={exportPays}><Ic n="download" /> CSV নামান</button></div>{payTable(fx.pays)}</div>
      {/* earlier months stay collapsed below; click one to open it */}
      {prevMonths.length > 0 && <div className="card"><h3>আগের মাসগুলো</h3>{prevMonths.map(m => <div key={m} style={{ borderTop: '1px solid var(--bd)' }}>
        <div className="row" style={{ justifyContent: 'space-between', padding: '10px 0', cursor: 'pointer' }} onClick={() => toggleMonth(m)}><b>{monthLabel(m)}</b><span className="mut">{oldM[m] ? `আদায় ${oldM[m].total}  ` : ''}{openM[m] ? '▲' : '▼'}</span></div>
        {openM[m] && (oldM[m] ? payTable(oldM[m].pays) : <p className="mut">লোড হচ্ছে…</p>)}</div>)}</div>}</>}
    {tab === 'notify' && <form className="card" style={{ maxWidth: 520 }} onSubmit={e => { e.preventDefault(); if (!busy && nt.sid.length === 6 && nt.text) sendNote(); }}><h3>একজন স্টুডেন্টকে মেসেজ</h3><input placeholder="স্টুডেন্ট আইডি (৬ ডিজিট)" value={nt.sid} onChange={e => setNt({ ...nt, sid: e.target.value })} /><input placeholder="শিরোনাম (ঐচ্ছিক)" style={{ width: '100%' }} value={nt.title || ''} onChange={e => setNt({ ...nt, title: e.target.value })} /><input placeholder="মেসেজ" style={{ width: '100%' }} value={nt.text} onChange={e => setNt({ ...nt, text: e.target.value })} /><button disabled={busy || nt.sid.length !== 6 || !nt.text} type="submit">পাঠান</button></form>}
    {tab === 'batches' && <><div style={{ margin: '12px 0' }}><button data-tour="newbatch" onClick={() => setBf(B0)}><Ic n="add" /> নতুন ব্যাচ</button></div><Cards full /></>}
    {tab === 'logs' && <><div className="card"><h3>কাজের লগ</h3><div className="tw"><table><tbody>{logs.slice(lpg * 20, lpg * 20 + 20).map(l => <tr key={l.id}><td className="mut">{new Date(l.at).toLocaleString()}</td><td>{l.by}</td><td>{l.a}</td><td className="mut">{l.d}</td></tr>)}</tbody></table></div>{pager(logs.length, 20, lpg, setLpg)}</div>
      <div className="card" style={{ textAlign: 'center' }}><div className="mut">Student Management System · Version {APP_VERSION}</div><div>Developed by <b>{DEV.name}</b></div><div className="mut">Email: <a href={`mailto:${DEV.email}`}>{DEV.email}</a> · WhatsApp: <a href={`https://wa.me/${DEV.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">{DEV.whatsapp}</a></div></div></>}
    {bf && <Modal onClose={() => setBf(null)}><form onSubmit={e => { e.preventDefault(); saveBatch(); }}><h3>{bf.id ? 'ব্যাচ এডিট' : 'নতুন ব্যাচ'}</h3><div className="f2">{I(bf, setBf, 'name', 'ব্যাচের নাম (যেমন: Eagle)', { autoFocus: true })}<select value={bf.classNo} onChange={e => setBf({ ...bf, classNo: e.target.value })}>{CLS.map(c => <option key={c} value={c}>ক্লাস {c}</option>)}</select>
      <label className="mut">শুরু<input type="time" value={bf.start} onChange={e => setBf({ ...bf, start: e.target.value })} /></label><label className="mut">শেষ<input type="time" value={bf.end} onChange={e => setBf({ ...bf, end: e.target.value })} /></label>
      {I(bf, setBf, 'capacity', 'আসন সংখ্যা', { type: 'number' })}{I(bf, setBf, 'admissionFee', 'ভর্তি ফি', { type: 'number' })}{I(bf, setBf, 'monthlyFee', 'মাসিক বেতন', { type: 'number' })}
      <label className="mut">পরীক্ষার দিন<select value={bf.examDay} onChange={e => setBf({ ...bf, examDay: e.target.value })}>{DAYS.map(d => <option key={d} value={d}>{DAY_BN[d]}</option>)}</select></label></div>
      <p className="mut" style={{ marginBottom: 2 }}>ক্লাসের দিন ও বিষয়</p>{DAYS.map(d => <div key={d} className="row"><label style={{ width: 60 }}><input type="checkbox" checked={d in bf.days} onChange={e => { const x = { ...bf.days }; e.target.checked ? x[d] = '' : delete x[d]; setBf({ ...bf, days: x }); }} /> {DAY_BN[d]}</label>{d in bf.days && <input placeholder="বিষয়" value={bf.days[d]} onChange={e => setBf({ ...bf, days: { ...bf.days, [d]: e.target.value } })} />}</div>)}
      <p className="mut">সেভ করলে এই ব্যাচের রুটিন নতুন করে তৈরি হবে।</p><div className="row"><button type="submit" disabled={busy}>ব্যাচ সেভ করুন</button><button type="button" className="ghost" onClick={() => setBf(null)}>বাতিল</button></div></form></Modal>}
    {sf && <Modal onClose={() => setSf(null)}><form onSubmit={e => { e.preventDefault(); saveStudent(); }}><h3>{editId ? 'স্টুডেন্ট এডিট' : 'নতুন স্টুডেন্ট'}</h3><div className="f2">{I(sf, setSf, 'name', 'স্টুডেন্টের নাম', { autoFocus: true })}{I(sf, setSf, 'phone', 'স্টুডেন্টের মোবাইল')}{I(sf, setSf, 'parentPhone', 'অভিভাবকের মোবাইল 01XXXXXXXXX')}
      <select value={sf.classNo} onChange={e => setSf({ ...sf, classNo: e.target.value, batchId: '' })}>{CLS.map(c => <option key={c} value={c}>ক্লাস {c}</option>)}</select>
      <select value={sf.batchId} onChange={e => { const b = batches.find(x => x.id === e.target.value); setSf({ ...sf, batchId: e.target.value, ...(editId || !b ? {} : { admissionFee: b.admissionFee || 0, fee: b.monthlyFee || 0 }) }); }}><option value="">ব্যাচ বাছুন (শুধু খালি আছে এমন)</option>{bOpts.map(b => <option key={b.id} value={b.id}>{b.name} · {b.start}–{b.end} · {(cnt.per[b.id] ?? 0)}/{b.capacity || '∞'}</option>)}</select>
      {!editId && I(sf, setSf, 'admissionFee', 'ভর্তি ফি', { type: 'number' })}{!editId && I(sf, setSf, 'discount', 'ভর্তি ফি-তে ছাড় (টাকা)', { type: 'number' })}{I(sf, setSf, 'fee', 'মাসিক বেতন', { type: 'number' })}{!editId && I(sf, setSf, 'password', 'পাসওয়ার্ড (ফাঁকা = নিজে তৈরি হবে)')}</div>
      {!editId && <><label className="row" style={{ margin: '8px 0' }}><input type="checkbox" checked={sf.firstPaid} onChange={e => setSf({ ...sf, firstPaid: e.target.checked })} style={{ margin: 0, minHeight: 0 }} /> প্রথম মাসের ফি দেওয়া হয়েছে</label>
        {/* type 1 = admission + first month now; type 2 = admission now, first month stays due */}
        <div className="box2"><span className="mut">এখন যা নিতে হবে</span><b>{Math.max(0, N(sf.admissionFee) - N(sf.discount)) + (sf.firstPaid ? N(sf.fee) : 0)} BDT</b><span className="mut">বাকি থাকবে (প্রথম মাস)</span><b>{sf.firstPaid ? 0 : N(sf.fee)} BDT</b></div></>}
      
      <div className="row" style={{ marginTop: 8 }}><button type="submit" disabled={busy}>{editId ? 'সেভ করুন' : 'তৈরি করুন ও স্লিপ প্রিন্ট করুন'}</button><button type="button" className="ghost" onClick={() => setSf(null)}>বাতিল</button></div></form></Modal>}
    {up && <Modal onClose={() => setUp(false)}><h3>নম্বরের শিট আপলোড</h3>
      <p className="mut" style={{ marginTop: 0 }}>Excel (.xlsx) বা CSV ফাইল, প্রতি সারিতে একজন স্টুডেন্ট, কলামগুলো এমন:</p>
      <div className="tw"><table><tbody><tr><th>কলাম ১</th><td>স্টুডেন্ট আইডি (৬ ডিজিট)</td></tr><tr><th>কলাম ২</th><td>{(dr || rf).type === 'mcq' ? 'MCQ নম্বর' : 'CQ নম্বর'}</td></tr><tr><th>কলাম ৩</th><td>{(dr || rf).type === 'both' ? 'MCQ নম্বর' : 'leave blank'}</td></tr></tbody></table></div>
      <p className="mut">প্রথম সারিতে শিরোনাম থাকলে সমস্যা নেই। নম্বর ফাঁকা মানে অনুপস্থিত। পাবলিশের আগে যেকোনো নম্বর ঠিক করা যাবে।</p>
      <div className="row"><button className="ghost" onClick={templateCsv}><Ic n="download" /> নমুনা ফাইল নামান</button></div>
      <input type="file" accept=".xlsx,.xls,.csv" style={{ width: '100%', marginTop: 10 }} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) doUpload(f); }} /></Modal>}
    {cr && <Modal onClose={() => setCr(null)}><h3>{cr.reset ? 'নতুন পাসওয়ার্ড তৈরি' : 'স্টুডেন্ট তৈরি হয়েছে'} ✓</h3><p className="mut" style={{ marginTop: 0 }}>{cr.s.name}</p>
      <div className="box2"><span className="mut">স্টুডেন্ট আইডি</span><b className="mono">{cr.s.sid}</b><span className="mut">পাসওয়ার্ড</span><b className="mono">{cr.pw}</b></div><p className="mut">লিখে রাখুন বা প্রিন্ট করুন — পাসওয়ার্ড আর দেখানো হবে না।</p>
      <div className="row"><button onClick={() => navigator.clipboard?.writeText(`আইডি: ${cr.s.sid}\nপাসওয়ার্ড: ${cr.pw}`).then(() => flash('কপি হয়েছে'))}>কপি</button>{!cr.reset && <button className="ghost" onClick={() => slip(cr.s, cr.pw)}>স্লিপ প্রিন্ট</button>}<button className="ghost" onClick={() => setCr(null)}>ঠিক আছে</button></div></Modal>}
    {det && <Modal onClose={() => setDet(null)}><div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ margin: 0 }}>{det.s.name} <span className="mut">· {det.s.sid}</span></h3><button onClick={printDet}>প্রিন্ট / PDF</button></div>
      <p className="mut">ক্লাস {det.s.classNo} · {bn(det.s.batchId)} · অভিভাবক {det.s.parentPhone} · স্টুডেন্ট {det.s.phone || '—'} · শেষ লগইন {det.s.lastLogin ? new Date(det.s.lastLogin).toLocaleString() : 'never'}</p><p>ভর্তি {det.s.admissionFee || 0} · মাসিক {det.s.fee || 0} · <b>ডিউ {det.s.due || 0}</b></p>
      <h3>বেতন · মাসে {det.s.fee || 0} টাকা</h3><p className="mut" style={{ marginTop: 0 }}>যে মাসের বেতন নিচ্ছেন তাতে টিক দিন, তারপর সেভ করে সই করুন। টিক না দেওয়া মাস বাকি থাকবে।</p>
      <div className="mgrid">{monthsOf(det.s).map(m => { const paid = det.s.paid?.[m], on = tk.includes(m), late = m <= ym; return <label key={m} className={'mchip ' + (paid ? 'paid' : on ? 'on' : late ? 'due' : '')}><input type="checkbox" disabled={!!paid} checked={!!paid || on} onChange={() => setTk(on ? tk.filter(x => x !== m) : [...tk, m])} />{monthLabel(m)}<small>{paid ? 'পরিশোধিত ✓' : late ? 'ডিউ' : 'অগ্রিম'}</small></label>; })}</div>
      {tk.length > 0 && <div className="row" style={{ justifyContent: 'space-between' }}><b>{tk.length} মাস = {tk.length * N(det.s.fee)} টাকা</b><button disabled={busy} onClick={savePayment}>পেমেন্ট সেভ করুন</button></div>}
      <h3>পেমেন্ট</h3>{det.pay.map(x => <div key={x.id} className="row" style={{ justifyContent: 'space-between' }}><span>{new Date(x.createdAt).toLocaleDateString()} <span className="chip">{typeBn(x.type)}{x.forMonth ? ' · ' + monthLabel(x.forMonth) : ''}</span>{x.signedBy && <span className="mut"> · সই {cleanSign(x.signedBy)}</span>}</span><b>{x.amount}</b></div>)}{!det.pay.length && <p className="mut">কিছু নেই।</p>}
      <h3>অ্যাটেনডেন্স</h3>{det.at.map(a => { const d = Object.values(a.days || {}); return <div key={a.id}>{a.month}: <b>{d.filter(Boolean).length}/{d.length}</b> দিন</div>; })}{!det.at.length && <p className="mut">কিছু নেই।</p>}
      <h3>রেজাল্ট</h3>{det.sc.map(x => <div key={x.id} className="row" style={{ justifyContent: 'space-between' }}><span>{fmtD(x.date) || x.month} · {x.title}</span><b>{x.marks}/{x.total} ({Math.round(x.marks / x.total * 100)}%)</b></div>)}{!det.sc.length && <p className="mut">কিছু নেই।</p>}</Modal>}
  </Shell>;
}
