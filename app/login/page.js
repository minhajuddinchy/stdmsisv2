'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithEmailAndPassword, onAuthStateChanged, setPersistence, browserLocalPersistence, browserSessionPersistence } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { Shell, Skeleton } from '@/components/Shell';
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
    } catch { setErr('Wrong ID or password'); setBusy(false); }
  }
  if (checking) return <Skeleton />;
  return <Shell title="Student Portal"><form className="card" style={{ maxWidth: 380, margin: '48px auto' }} onSubmit={go}>
    <h3 style={{ fontSize: 22 }}>Welcome back</h3><p className="mut">Use your 6-digit student ID, or admin email.</p>
    <input name="username" autoComplete="username" list="hist" placeholder="Student ID / email" value={id} onChange={e => setId(e.target.value)} style={{ width: '100%' }} autoFocus />
    <datalist id="hist">{hist.map(h => <option key={h} value={h} />)}</datalist>
    {hist.length > 0 && <div className="row" style={{ margin: '2px 0 6px' }}><span className="mut">Recent:</span>{hist.map(h => <span key={h} className="chip" style={{ cursor: 'pointer' }} onClick={() => setId(h)}>{h}</span>)}<a className="mut" style={{ cursor: 'pointer', fontSize: 12 }} onClick={() => { localStorage.removeItem(HK); setHist([]); }}>clear</a></div>}
    <input name="password" autoComplete="current-password" type="password" placeholder="Password" value={pw} onChange={e => setPw(e.target.value)} style={{ width: '100%' }} />
    <label className="row mut" style={{ margin: '6px 0' }}><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} style={{ margin: 0, minHeight: 0 }} /> Keep me signed in on this device</label>
    <button style={{ width: '100%', marginTop: 8 }} disabled={busy || !id || !pw}>{busy ? 'Signing in…' : 'Sign in'}</button><p className="risk">{err}</p></form></Shell>;
}
