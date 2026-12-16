'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithEmailAndPassword, onAuthStateChanged, setPersistence, browserLocalPersistence, browserSessionPersistence } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { Shell, Skeleton } from '@/components/Shell';
import { Mascot } from '@/components/Mascot';
import LoginVideo from '@/components/LoginVideo';
import { appReady } from '@/lib/ready';
const HK = 'loginHistory'; // only IDs/emails are remembered on this device — never passwords
const readHist = () => { try { return JSON.parse(localStorage.getItem(HK) || '[]'); } catch { return []; } };
export default function Login() {
  const [id, setId] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [remember, setRemember] = useState(true), [hist, setHist] = useState([]), [checking, setChecking] = useState(true), r = useRouter();
  useEffect(() => {
    setHist(readHist());
    // already signed in (remembered session)? go straight to the right dashboard
    return onAuthStateChanged(auth, async u => { if (!u) { setChecking(false); appReady(); return; } r.replace((await getDoc(doc(db, 'admins', u.uid))).exists() ? '/admin' : '/student'); });
  }, []);
  async function go(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
      await signInWithEmailAndPassword(auth, id.includes('@') ? id.trim() : `${id.trim()}@sms.local`, pw);
      if (remember) localStorage.setItem(HK, JSON.stringify([id.trim(), ...readHist().filter(x => x !== id.trim())].slice(0, 5)));
    } catch { setErr('আইডি বা পাসওয়ার্ড ভুল হয়েছে। আবার দেখে লিখুন।'); setBusy(false); }
  }
  if (checking) return <Skeleton />;
  return <Shell title="স্টুডেন্ট পোর্টাল"><div className="auth">
    <section className="auth-hero"><Mascot size={92} /><div className="bubble"><b>আমি টুনি!</b><p>তোমার পড়াশোনার সঙ্গী। লগইন করলেই আমি সব ঘুরিয়ে দেখাব।</p></div></section>
    <form className="card auth-form" onSubmit={go}>
      <h2>লগইন করুন</h2><p className="mut">আপনার ৬ ডিজিটের স্টুডেন্ট আইডি দিন। অ্যাডমিন হলে ইমেইল দিন।</p>
      <label className="fld">স্টুডেন্ট আইডি / ইমেইল<input name="username" autoComplete="username" list="hist" inputMode="text" value={id} onChange={e => setId(e.target.value)} autoFocus /></label>
      <datalist id="hist">{hist.map(h => <option key={h} value={h} />)}</datalist>
      {hist.length > 0 && <div className="row" style={{ margin: '0 0 8px' }}><span className="mut">সাম্প্রতিক:</span>{hist.map(h => <span key={h} className="chip" style={{ cursor: 'pointer' }} onClick={() => setId(h)}>{h}</span>)}<a className="mut" style={{ cursor: 'pointer', fontSize: 12 }} onClick={() => { localStorage.removeItem(HK); setHist([]); }}>মুছুন</a></div>}
      <label className="fld">পাসওয়ার্ড<input name="password" autoComplete="current-password" type="password" value={pw} onChange={e => setPw(e.target.value)} /></label>
      <label className="row mut" style={{ margin: '6px 0 12px' }}><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} style={{ margin: 0, minHeight: 0 }} /> এই ডিভাইসে লগইন করে রাখুন</label>
      <button style={{ width: '100%' }} disabled={busy || !id || !pw}>{busy ? 'লগইন হচ্ছে…' : 'লগইন করুন'}</button>{err && <p className="risk" role="alert">{err}</p>}</form>
    <div className="auth-vid"><LoginVideo /></div></div></Shell>;
}
