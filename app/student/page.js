'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut, updatePassword } from 'firebase/auth';
import { collection, doc, getDoc, updateDoc, query, where } from 'firebase/firestore';
import { app, auth, db, list } from '@/lib/firebase';
import { ymBD } from '@/lib/date';
import { Shell, Skeleton, useTab } from '@/components/Shell';
import { appReady } from '@/lib/ready';
import { Mascot } from '@/components/Mascot';
import Intro from '@/components/Intro';
import PushAsk from '@/components/PushAsk';
import { DAY_BN, LOCALE } from '@/lib/bn';
import { safeUrl } from '@/lib/safe';
import { APP_VERSION, HOME_VIDEO } from '@/lib/info';
import LoginVideo from '@/components/LoginVideo';
import StudyTimer from '@/components/StudyTimer';
import { Ic } from '@/components/Icon';
const ym = ymBD();
// Google Drive share link -> direct download link
const gd = u => { const m = String(u).match(/drive\.google\.com\/file\/d\/([\w-]+)/) || String(u).match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([\w-]+)/); return m ? `https://drive.google.com/uc?export=download&id=${m[1]}` : u; };
const ago = t => { const m = Math.floor((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.floor(m / 60) + 'h ago' : Math.floor(m / 1440) + 'd ago'; };
const linkify = t => String(t).split(/(https?:\/\/[^\s]+)/g).map((x, i) => /^https?:\/\//.test(x) ? <a key={i} href={x} target="_blank" rel="noreferrer" style={{ color: 'var(--pri)', wordBreak: 'break-all' }}>{x}</a> : x);
const STAB = ['home', 'results', 'attendance', 'resources', 'tools', 'profile'];
const sdate = x => x.date || new Date(x.createdAt + 6 * 36e5).toISOString().slice(0, 10); // exam date (older results fall back to the publish date)
const mLabel = m => m ? new Date(m + '-01T00:00:00Z').toLocaleDateString(LOCALE, { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';
const uniq = a => [...new Map(a.map(x => [x.id, x])).values()];
// Performance chart for ONE month (one point per exam).
//  x axis: exam dates in date order at EQUAL distances (first exam at the left end)    y axis: percentage (marks / full marks)
// It measures its own width, so it fits any screen; with many exams it keeps a minimum gap between points and scrolls sideways.
// Tap / click a point to see that exam's details (the latest exam is selected by default).
function Graph({ items }) {
  const box = useRef(null), [w, setW] = useState(320), [sel, setSel] = useState(null);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(Math.floor(el.clientWidth))); ro.observe(el); setW(Math.floor(el.clientWidth)); return () => ro.disconnect(); }, []);
  const pts = [...items].sort((a, b) => sdate(a).localeCompare(sdate(b)) || a.createdAt - b.createdAt).map(x => ({ d: sdate(x).slice(8) + '/' + sdate(x).slice(5, 7), v: Math.round(x.marks / x.total * 100), t: x.title, m: x.marks, tot: x.total }));
  const n = pts.length, L = 38, R = 18, T = 18, B = 32, H = 200, GAP = 46;
  const W = Math.max(w, 240, n > 1 ? L + R + (n - 1) * GAP : 0), step = n > 1 ? (W - L - R) / (n - 1) : 0;
  const X = i => n > 1 ? L + i * step : (L + W - R) / 2, Y = v => T + (100 - v) * (H - T - B) / 100, cur = sel != null && pts[sel] ? sel : n - 1;
  useEffect(() => { setSel(null); if (box.current) box.current.scrollLeft = box.current.scrollWidth; }, [items.length, W]); // new month -> reset, show the latest exams
  return <div ref={box} className="tw">{!n ? <p className="mut">এই মাসে কোনো পরীক্ষা হয়নি।</p> : <>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
      {[0, 25, 50, 75, 100].map(g => <g key={g}><line x1={L} x2={W - R} y1={Y(g)} y2={Y(g)} stroke="var(--bd)" /><text x={L - 6} y={Y(g) + 3} fontSize="10" textAnchor="end" fill="var(--mut)">{g}%</text></g>)}
      {n > 1 && <><polygon points={`${X(0)},${Y(0)} ${pts.map((p, i) => `${X(i)},${Y(p.v)}`).join(' ')} ${X(n - 1)},${Y(0)}`} fill="var(--pri)" opacity=".08" /><polyline fill="none" stroke="var(--pri)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={pts.map((p, i) => `${X(i)},${Y(p.v)}`).join(' ')} /></>}
      {pts.map((p, i) => <g key={i} onClick={() => setSel(i)} style={{ cursor: 'pointer' }}><circle cx={X(i)} cy={Y(p.v)} r="16" fill="transparent" /><circle cx={X(i)} cy={Y(p.v)} r={i === cur ? 6 : 4.5} fill="var(--pri)" stroke="var(--card)" strokeWidth="2" /><text x={X(i)} y={Y(p.v) - 11} fontSize="11" fontWeight={i === cur ? 700 : 400} textAnchor="middle" fill="var(--tx)">{p.v}%</text><text x={X(i)} y={H - 10} fontSize="10" textAnchor="middle" fill="var(--mut)">{p.d}</text></g>)}</svg></>}
    {n > 0 && <div className="mut" style={{ marginTop: 6, position: 'sticky', left: 0 }}>{pts[cur].d} · {pts[cur].t} · {pts[cur].m}/{pts[cur].tot} ({pts[cur].v}%)</div>}</div>;
}
// Monthly attendance calendar (week starts on Saturday).
//  green dot = present, red dot = absent, blue dot = class closed by notice. Class days come from the batch routine; other days are dimmed.
function AttCal({ attMap, routine, closed }) {
  const [m, setM] = useState(ym), [y, mo] = m.split('-').map(Number), dim = new Date(Date.UTC(y, mo, 0)).getUTCDate(), lead = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 1) % 7;
  const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], classDays = new Set(routine.map(i => i.day)), rec = attMap[m] || {}, min = Object.keys(attMap).sort()[0] || ym, todayStr = new Date(Date.now() + 6 * 36e5).toISOString().slice(0, 10);
  const shift = k => setM(new Date(Date.UTC(y, mo - 1 + k, 1)).toISOString().slice(0, 7)), P = Object.values(rec).filter(Boolean).length, A = Object.values(rec).length - P, C = closed.filter(x => x.startsWith(m)).length, rate = P + A ? Math.round(P / (P + A) * 100) : null;
  const cells = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)];
  return <div className="calbox" data-tour="cal"><div className="calmain">
    <div className="row" style={{ justifyContent: 'space-between' }}><button className="icon" aria-label="আগের মাস" disabled={m <= min} onClick={() => shift(-1)}><Ic n="chevron_left" /></button><b>{new Date(m + '-01T00:00:00Z').toLocaleDateString(LOCALE, { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b><button className="icon" aria-label="পরের মাস" disabled={m >= ym} onClick={() => shift(1)}><Ic n="chevron_right" /></button></div>
    <div className="cal">{['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map(w => <div key={w} className="h">{DAY_BN[w]}</div>)}
      {cells.map((dd, i) => { if (dd === null) return <div key={'e' + i} />; const key = String(dd).padStart(2, '0'), date = `${m}-${key}`, isClass = classDays.has(NAMES[new Date(`${date}T00:00:00Z`).getUTCDay()]), dot = closed.includes(date) ? 'b' : rec[key] === true ? 'g' : rec[key] === false ? 'r' : '';
        return <div key={dd} className={'d' + (isClass || dot ? '' : ' off') + (date === todayStr ? ' today' : '')}><span>{dd}</span>{dot && <i className={'dotc ' + dot} />}</div>; })}</div></div>
    <aside className="calside"><h3 style={{ margin: 0 }}>এই মাসের সারাংশ</h3>
      <div className="lg"><i className="dotc g" /> উপস্থিত <b>{P}</b></div><div className="lg"><i className="dotc r" /> অনুপস্থিত <b>{A}</b></div><div className="lg"><i className="dotc b" /> ক্লাস বন্ধ <b>{C}</b></div>
      <div><div className="row" style={{ justifyContent: 'space-between' }}><span className="mut">উপস্থিতির হার</span><b>{rate !== null ? rate + '%' : '—'}</b></div><div className="bar" style={{ marginTop: 6 }}><i style={{ width: (rate || 0) + '%' }} /></div></div></aside></div>;
}
function Tools() { // study timer + to-do list
  const [todos, setTodos] = useState([]), [v, setV] = useState('');
  useEffect(() => { try { setTodos(JSON.parse(localStorage.todos || '[]')); } catch { } }, []);
  const save = a => { setTodos(a); try { localStorage.todos = JSON.stringify(a); } catch { } };
  const add = () => { const t = v.trim().slice(0, 120); if (t) { save([...todos, { t, d: false }]); setV(''); } };
  return <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', alignItems: 'start' }}><StudyTimer />
    <div className="card"><h3>করণীয় তালিকা</h3><form className="row" onSubmit={e => { e.preventDefault(); add(); }}><input value={v} onChange={e => setV(e.target.value)} placeholder="নতুন কাজ" style={{ flex: 1 }} /><button>যোগ করুন</button></form>
      {todos.map((o, i) => <label key={i} className="row" style={{ padding: '6px 0', flexWrap: 'nowrap' }}><input type="checkbox" checked={o.d} onChange={() => save(todos.map((z, j) => j === i ? { ...z, d: !z.d } : z))} /><span style={{ flex: 1, textDecoration: o.d ? 'line-through' : '', opacity: o.d ? .5 : 1, overflowWrap: 'anywhere' }}>{o.t}</span><a style={{ cursor: 'pointer' }} onClick={e => { e.preventDefault(); save(todos.filter((_, j) => j !== i)); }}>✕</a></label>)}</div></div>;
}
export default function Student() {
  const r = useRouter(); const [s, setS] = useState(null), [tab, setTab] = useTab('studentTab', 'home', STAB, 12 * 36e5) /* after 12 hours away the site opens on Home */, [d, setD] = useState({ notes: [], scores: [], sheets: [], routine: [], routineAt: 0, closed: [], closedAll: [], pays: [], attMap: {}, att: {}, batch: '' }), [open, setOpen] = useState(false), [seen, setSeen] = useState(0), [rq, setRq] = useState(''), [rm, setRm] = useState(ym), [gm, setGm] = useState(ym), [perm, setPerm] = useState('default'), [pushOn, setPushOn] = useState(false), [intro, setIntro] = useState(false), [inst, setInst] = useState('other'), [instHelp, setInstHelp] = useState(false), [pushAsk, setPushAsk] = useState(null), [pushTried, setPushTried] = useState(false), [pushMsg, setPushMsg] = useState(''), [note, setNote] = useState(null), [err, setErr] = useState(''), [pw, setPw] = useState(''), [toast, setToast] = useState('');
  // notifications, sheets and closed-class dates come from the server (first call also records last login)
  const loadFeed = async first => { const r = await fetch('/api/student/feed' + (first ? '?login=1' : ''), { headers: { Authorization: 'Bearer ' + await auth.currentUser.getIdToken() } }); const j = await r.json(); if (j.error) throw new Error(j.error); setD(x => ({ ...x, notes: j.notes, sheets: j.sheets, closed: j.closed || [], closedAll: j.closedAll || [], pays: j.payments || [] })); };
  const flash = (t, type = 'ok') => { setToast({ msg: t, type }); setTimeout(() => setToast(null), 3500); };
  useEffect(() => onAuthStateChanged(auth, async u => {
    if (!u) return r.push('/login');
    const me = { id: u.uid, ...(await getDoc(doc(db, 'students', u.uid))).data() }; setS(me);
    setSeen(me.lastSeen || 0);
    const errs = [], L = (n, p) => p.catch(e => { console.error(n, e); errs.push(n + ': ' + (e.code || e.message)); return []; });
    const C = n => collection(db, n), mine = where('studentUid', '==', u.uid);
    const [scores, att, rt, bt] = await Promise.all([L('scores', list(query(C('scores'), mine))), L('attendance', list(query(C('attendance'), mine))), L('routines', list(query(C('routines'), where('batchId', '==', me.batchId)))), getDoc(doc(db, 'batches', me.batchId)).catch(() => ({ data: () => ({}) }))]);
    setD(x => ({ ...x, scores, routine: rt[0]?.items || [], routineAt: rt[0]?.updatedAt || 0, att: att.find(a => a.month === ym)?.days || {}, attMap: Object.fromEntries(att.map(a => [a.month, a.days || {}])), batch: bt.data()?.name || '' }));
    try { await loadFeed(true); } catch (e) { errs.push('notifications: ' + e.message); }
    setErr(errs.length ? [...new Set(errs)].join(' · ') : '');
    appReady(); // first screen is ready -> the splash screen can go
  }), []);
  // ---- push notifications (Firebase Cloud Messaging); the messaging code is loaded only when needed ----
  const registerToken = async () => {
    if (!process.env.NEXT_PUBLIC_FB_SENDER_ID) throw new Error('সেটআপ বাকি: Vercel-এ NEXT_PUBLIC_FB_SENDER_ID যোগ করে Redeploy করুন।');
    if (!process.env.NEXT_PUBLIC_FB_VAPID_KEY) throw new Error('সেটআপ বাকি: Vercel-এ NEXT_PUBLIC_FB_VAPID_KEY যোগ করে Redeploy করুন।');
    const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
    if (!(await isSupported())) { setPerm('unsupported'); throw new Error('এই ব্রাউজারে পুশ চলে না।'); }
    await navigator.serviceWorker.register('/sw.js'); // safe to call again; makes sure a worker exists
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('পুশ সার্ভিস চালু হয়নি। পেজটি রিলোড করুন।')), 10000))]);
    const token = await getToken(getMessaging(app), { vapidKey: process.env.NEXT_PUBLIC_FB_VAPID_KEY, serviceWorkerRegistration: reg });
    if (!token) throw new Error('পুশ টোকেন তৈরি হয়নি।');
    const r = await fetch('/api/student/push-token', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await auth.currentUser.getIdToken() }, body: JSON.stringify({ token }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'টোকেন সেভ করা যায়নি।');
    setPushOn(true); setPushMsg('');
  };
  const enablePush = async () => {
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator)) return setPerm('unsupported');
      const p = await Notification.requestPermission(); setPerm(p); if (p !== 'granted') return flash('নোটিফিকেশন বন্ধ করা আছে। ফোনের সেটিংসে চালু করুন।', 'err');
      await registerToken(); flash('নোটিফিকেশন চালু হয়েছে'); setPushAsk(null);
    } catch (e) { setPushMsg(e.message); flash(e.message, 'err'); }
  };
  const testPush = async () => { // sends a real push to this student's devices and tells what happened
    try { const j = await (await fetch('/api/student/push-test', { method: 'POST', headers: { Authorization: 'Bearer ' + await auth.currentUser.getIdToken() } })).json(); flash(j.ok > 0 ? 'টেস্ট পাঠানো হয়েছে — এখনই দেখতে পাবেন' : j.error || (j.tokens ? 'পুশ গ্রহণ করা হয়নি' : 'এই ডিভাইস এখনো নিবন্ধিত নয়'), j.ok > 0 ? 'ok' : 'err'); } catch (e) { flash(e.message, 'err'); }
  };
  useEffect(() => { // check push state at every login; re-register the device token if it is allowed
    if (!s) return; if (!('Notification' in window)) { setPerm('unsupported'); setPushTried(true); return; } setPerm(Notification.permission);
    if (Notification.permission === 'granted') registerToken().catch(e => setPushMsg(e.message)).finally(() => setPushTried(true)); else setPushTried(true);
  }, [s]);
  useEffect(() => { // push is off (never asked, blocked, or stopped working): Tuni asks on Home, once per visit, after the tour
    if (!s || intro || tab !== 'home' || !pushTried || pushOn || pushAsk || perm === 'unsupported') return;
    try { if (sessionStorage.getItem('pushLater')) return; } catch { }
    setPushAsk(perm === 'denied' ? 'denied' : 'ask');
  }, [s, intro, tab, pushTried, pushOn, perm]);
  useEffect(() => { if (perm === 'denied') setPushAsk(a => a ? 'denied' : a); }, [perm]);
  // can this device install the app / create a home-screen shortcut?
  useEffect(() => {
    const std = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone; if (std) { setInst('installed'); return; }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), upd = () => setInst(window.__installPrompt ? 'can' : ios ? 'ios' : 'other'), done = () => setInst('installed');
    upd(); window.addEventListener('install-ready', upd); window.addEventListener('app-installed', done);
    return () => { window.removeEventListener('install-ready', upd); window.removeEventListener('app-installed', done); };
  }, []);
  useEffect(() => { if (s) try { if (!localStorage.getItem('intro_' + s.id)) setIntro(true); } catch { } }, [s]); // first login: show the mascot tour once
  useEffect(() => { if (!s) return; const f = () => document.visibilityState === 'visible' && loadFeed().catch(() => { }); const i = setInterval(f, 90000); window.addEventListener('focus', f); return () => { clearInterval(i); window.removeEventListener('focus', f); }; }, [s]);
  if (!s) return <Skeleton />;
  const mS = d.scores.filter(x => x.month === ym), avg = mS.length ? Math.round(mS.reduce((a, x) => a + x.marks / x.total * 100, 0) / mS.length) : null;
  const days = Object.keys(d.att).sort(), pres = days.filter(k => d.att[k]).length;
  // today in Bangladesh time -> used to highlight today's routine row
  const bdNow = new Date(Date.now() + 6 * 36e5), ymdBD = bdNow.toISOString().slice(0, 10), todayName = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][bdNow.getUTCDay()], closedToday = d.closed.includes(ymdBD), todayItems = d.routine.filter(i => i.day === todayName);
  const sm = [...new Set([ym, ...d.scores.map(x => x.month).filter(Boolean)])].sort().reverse(); // months that have exams (for the month pickers)
  const install = async () => { const ev = window.__installPrompt; if (!ev) return setInstHelp(true); ev.prompt(); const r = await ev.userChoice.catch(() => ({})); window.__installPrompt = null; setInst(r.outcome === 'accepted' ? 'installed' : 'other'); };
  const pushLater = () => { try { sessionStorage.setItem('pushLater', '1'); } catch { } setPushAsk(null); }; // ask again on the next visit
  const closeIntro = () => { setIntro(false); try { localStorage.setItem('intro_' + s.id, '1'); } catch { } };
  const logout = () => signOut(auth).then(() => r.push('/login'));
  const unread = d.notes.filter(n => !n.read).length;
  const markRead = async ids => { const todo = ids.filter(i => d.notes.find(n => n.id === i && !n.read)); if (!todo.length) return; setD(x => ({ ...x, notes: x.notes.map(n => todo.includes(n.id) ? { ...n, read: true } : n) })); try { await fetch('/api/student/read', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await auth.currentUser.getIdToken() }, body: JSON.stringify({ ids: todo }) }); } catch { } };
  const openNote = n => { setNote(n); setOpen(false); markRead([n.id]); };
  const bell = <div className="bellw" data-tour="bell"><button className="icon" aria-label="নোটিফিকেশন" onClick={() => setOpen(!open)}><Ic n="notifications" />{unread > 0 && <i className="badge">{unread}</i>}</button>
    {open && <><div style={{ position: 'fixed', inset: 0, zIndex: 25 }} onClick={() => setOpen(false)} /><div className="card dd"><div className="row" style={{ justifyContent: 'space-between', paddingBottom: 6 }}><b>নোটিফিকেশন</b>{unread > 0 && <a style={{ cursor: 'pointer', color: 'var(--pri)', fontSize: 13 }} onClick={() => markRead(d.notes.map(n => n.id))}><Ic n="done_all" s={16} /> সব পড়া হয়েছে</a>}</div>
      {d.notes.map(n => <p key={n.id} className={n.read ? '' : 'new'} style={{ cursor: 'pointer', fontWeight: n.read ? 400 : 700 }} onClick={() => openNote(n)}>{!n.read && <span className="dot" />}<span className="ntitle">{n.title}</span></p>)}{!d.notes.length && <p className="mut">কোনো নোটিফিকেশন নেই।</p>}</div></>}</div>;
  return <Shell title={s.name} overlay={<>{intro && <Intro role="student" setTab={setTab} onClose={closeIntro} />}{pushAsk && !intro && <PushAsk mode={pushAsk} msg={pushMsg} onEnable={enablePush} onLater={pushLater} />}</>} sub={`ক্লাস ${s.classNo} · ${d.batch} · আইডি ${s.sid}`} right={bell} tabs={STAB} tab={tab} setTab={setTab} toast={toast}> 
    {err && <div className="card warn"><b>কিছু তথ্য লোড হয়নি ({err}).</b><div className="mut">সমস্যা চলতে থাকলে অ্যাডমিনকে জানান।</div></div>}
    {note && <div className="modal" onMouseDown={e => e.target === e.currentTarget && setNote(null)}><div className="card fade"><h3 style={{ overflowWrap: 'anywhere' }}>{linkify(note.title)}</h3><p className="mut">{new Date(note.createdAt).toLocaleString()}</p>{note.body && <p style={{ whiteSpace: 'pre-wrap' }}>{linkify(note.body)}</p>}<div className="row">{note.link && <button onClick={() => { const u = safeUrl(gd(note.link)); if (u) window.open(u, '_blank', 'noopener,noreferrer'); }}><Ic n="open_in_new" s={18} /> লিংক খুলুন</button>}<button className="ghost" onClick={() => setNote(null)}>বন্ধ করুন</button></div></div></div>}
    {tab === 'home' && <>
      <div className="hero"><Mascot size={60} /><div><b>হ্যালো, {(s.name || '').split(' ')[0]}!</b><div className="mut">{closedToday ? 'আজ ক্লাস বন্ধ।' : todayItems.length ? 'আজকের ক্লাস: ' + todayItems.map(i => `${i.time} ${i.subject}`).join(', ') : 'আজ কোনো ক্লাস নেই।'}</div></div></div>
      {s.due > 0 && <div className="card warn"><b>ডিউ আছে: {s.due} টাকা</b><div className="mut">অনুগ্রহ করে মাসের ৬ তারিখের মধ্যে পরিশোধ করুন।</div></div>}
      {closedToday && <div className="card" style={{ background: '#FCE2E2', color: '#161a29' }}><b><Ic n="event_busy" /> আজ ক্লাস বন্ধ</b></div>}
      {/* routine first: today's row is green (#50D4A2), red (#FCE2E2) when class is closed */}
      <div className="card tw" data-tour="routine"><h3>ক্লাস রুটিন</h3><table><tbody>{['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map(w => {
        const items = d.routine.filter(i => i.day === w), hl = w === todayName && items.length ? (closedToday ? '#FCE2E2' : '#50D4A2') : null, cs = hl ? { background: hl, color: '#161a29', fontWeight: 600 } : {};
        return <tr key={w}><th style={cs}>{DAY_BN[w]}</th><td style={{ whiteSpace: 'normal', ...cs }}>{closedToday && hl ? 'আজ বন্ধ' : items.map(i => `${i.time} ${i.subject}`).join(' · ') || '—'}</td></tr>; })}</tbody></table>
        {d.closed.length > 0 && <p style={{ marginBottom: 0 }}><Ic n="event_busy" s={18} /> ক্লাস বন্ধ: {d.closed.map(x => new Date(x + 'T00:00:00Z').toLocaleDateString(LOCALE, { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' })).join(', ')}</p>}
        {d.routineAt > 0 && <p className="mut" style={{ marginBottom: 0 }}>শেষ আপডেট: {new Date(d.routineAt).toLocaleDateString(LOCALE, { day: '2-digit', month: 'short', year: 'numeric' })}</p>}</div>
      <div className="card stats"><div><div className="mut">এই মাসের গড়</div><div className="big">{avg !== null ? avg + '%' : '—'}</div></div><div><div className="mut">অ্যাটেনডেন্স</div><div className="big">{days.length ? `${pres}/${days.length}` : '—'}</div></div><div><div className="mut">ডিউ</div><div className="big">{s.due || 0}</div></div></div>
      <div className="card" data-tour="graph"><div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}><h3 style={{ margin: 0 }}>মাসিক পারফরম্যান্স</h3><select value={gm} onChange={e => setGm(e.target.value)} style={{ margin: 0 }}>{sm.map(m => <option key={m} value={m}>{mLabel(m)}</option>)}</select></div><Graph items={d.scores.filter(x => x.month === gm)} /></div>
      <LoginVideo url={HOME_VIDEO} /></>}
    {tab === 'results' && (() => { const list = d.scores.filter(x => x.month === rm).sort((a, b) => sdate(a).localeCompare(sdate(b)) || a.createdAt - b.createdAt); return <>
      <div className="row" style={{ margin: '12px 0', justifyContent: 'space-between' }}><b>পরীক্ষার রেজাল্ট</b><select data-tour="rmonth" value={rm} onChange={e => setRm(e.target.value)} style={{ margin: 0 }}>{sm.map(m => <option key={m} value={m}>{mLabel(m)}</option>)}</select></div>
      {list.map((x, i) => <div key={x.id} className="card">
        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}><div style={{ minWidth: 0 }}><span className="chip">#{i + 1}</span> <b>{x.title}</b><div className="mut">{[x.subject, sdate(x)].filter(Boolean).join(' · ')}</div></div><div className="big">{Math.round(x.marks / x.total * 100)}%</div></div>
        <div className="grid" style={{ marginTop: 10, gridTemplateColumns: 'repeat(auto-fit,minmax(96px,1fr))' }}>
          {x.cq != null && <div><div className="mut">CQ</div><b>{x.cq}/{x.cqMax}</b></div>}{x.mcq != null && <div><div className="mut">MCQ</div><b>{x.mcq}/{x.mcqMax}</b></div>}<div><div className="mut">মোট</div><b>{x.marks}/{x.total}</b></div>
          {x.rankBatch && <div><div className="mut">ব্যাচে র‍্যাংক</div><b>{x.rankBatch}</b><span className="mut"> / {x.nBatch}</span></div>}{x.rankClass && <div><div className="mut">ক্লাসে র‍্যাংক</div><b>{x.rankClass}</b><span className="mut"> / {x.nClass}</span></div>}</div></div>)}
      {!list.length && <div className="card mut">এই মাসে কোনো পরীক্ষা হয়নি।</div>}</>; })()}
    {tab === 'attendance' && <div className="card"><AttCal attMap={d.attMap} routine={d.routine} closed={d.closedAll} /></div>}
    {tab === 'resources' && <div className="card"><h3>লেকচার শিট</h3><input data-tour="rsearch" placeholder="লেকচার শিট খুঁজুন…" value={rq} onChange={e => setRq(e.target.value)} style={{ width: '100%' }} />
      {d.sheets.filter(x => x.title.toLowerCase().includes(rq.toLowerCase())).map(x => <a key={x.id} href={safeUrl(gd(x.url)) || undefined} download target="_blank" rel="noreferrer" className="row" style={{ justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid var(--bd)', color: 'inherit', textDecoration: 'none' }}><span className="row" style={{ flexWrap: 'nowrap' }}><Ic n="description" />{x.title}</span><span className="mut">{new Date(x.createdAt).toLocaleDateString()} <Ic n="download" s={18} /></span></a>)}
      {!d.sheets.length && <p className="mut">এখনো কিছু নেই।</p>}</div>}
    {tab === 'tools' && <Tools />}
    {tab === 'profile' && <>
      <div className="card"><div className="row" style={{ gap: 14, flexWrap: 'nowrap' }}><span className="logo" style={{ width: 52, height: 52, fontSize: 22, flex: 'none' }}>{(s.name || '?')[0]}</span><div style={{ minWidth: 0 }}><b style={{ fontSize: 18 }}>{s.name}</b><div className="mut">আইডি: {s.sid}</div><div className="mut">ক্লাস {s.classNo} [{d.batch}]</div></div></div></div>
      {/* payment history: a new row appears as soon as the admin saves a payment */}
      <div className="card tw" data-tour="pay"><h3>পেমেন্টের হিসাব</h3><table><thead><tr><th>মাস</th><th>টাকা</th><th>তারিখ</th><th>সই</th></tr></thead><tbody>{d.pays.map((x, i) => <tr key={i}><td>{x.type === 'admission' ? 'ভর্তি ফি' : mLabel(x.month)}</td><td>{x.amount}</td><td>{new Date(x.date).toLocaleDateString(LOCALE)}</td><td>{x.sign || '—'}</td></tr>)}</tbody></table>{!d.pays.length && <p className="mut">এখনো কোনো পেমেন্ট নেই।</p>}{s.due > 0 && <p style={{ marginBottom: 0 }}><b>বর্তমান ডিউ: {s.due} টাকা</b></p>}</div>
      <button className="ghost" onClick={() => setIntro(true)} style={{ width: '100%' }}><Ic n="help" /> টিউটোরিয়াল আবার দেখুন</button>
      <div className="card"><h3>অ্যাপ ইনস্টল</h3><p className="mut" style={{ marginTop: 0 }}>ফোনের হোম স্ক্রিনে শর্টকাট বানিয়ে অ্যাপের মতো সরাসরি খুলুন।</p>
        {inst === 'installed' ? <span className="chip"><Ic n="check_circle" s={16} /> অ্যাপ ইনস্টল করা আছে</span> : <button onClick={install}><Ic n="download" /> ডাউনলোড / শর্টকাট বানান</button>}
        {instHelp && inst !== 'installed' && <p className="mut" style={{ marginBottom: 0 }}>{inst === 'ios' ? 'Safari-তে নিচের Share (⬆) বাটন চাপুন → "Add to Home Screen"।' : 'ব্রাউজারের মেনু (⋮) খুলুন → "Install app" অথবা "Add to Home screen" চাপুন।'}</p>}</div>
      <div className="card" style={{ maxWidth: 400 }}><h3>পাসওয়ার্ড বদলান</h3><input type="password" placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)" value={pw} onChange={e => setPw(e.target.value)} style={{ width: '100%' }} /><button disabled={pw.length < 6} onClick={async () => { try { await updatePassword(auth.currentUser, pw); flash('পাসওয়ার্ড বদলানো হয়েছে ✔'); setPw(''); } catch { flash('হয়নি — লগআউট করে আবার লগইন করে চেষ্টা করুন।', 'err'); } }}>বদলান</button></div>
      <button className="danger" onClick={logout} style={{ width: '100%' }}><Ic n="logout" /> লগআউট</button>
      <div className="mut" style={{ textAlign: 'center', marginTop: 20, fontSize: 12 }}>Version {APP_VERSION}<br />Developed by synapsedev</div></>}
  </Shell>;
}
