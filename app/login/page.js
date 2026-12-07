'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { Shell } from '@/components/Shell';
export default function Login() {
  const [id, setId] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), r = useRouter();
  async function go(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const c = await signInWithEmailAndPassword(auth, id.includes('@') ? id.trim() : `${id.trim()}@sms.local`, pw);
      r.push((await getDoc(doc(db, 'admins', c.user.uid))).exists() ? '/admin' : '/student');
    } catch { setErr('Wrong ID or password'); setBusy(false); }
  }
  return <Shell title="Student Portal"><form className="card" style={{ maxWidth: 380, margin: '60px auto' }} onSubmit={go}>
    <h3 style={{ fontSize: 22 }}>Welcome back</h3><p className="mut">Use your 6-digit student ID, or admin email.</p>
    <input placeholder="Student ID / email" value={id} onChange={e => setId(e.target.value)} style={{ width: '100%' }} autoFocus />
    <input type="password" placeholder="Password" value={pw} onChange={e => setPw(e.target.value)} style={{ width: '100%' }} />
    <button style={{ width: '100%', marginTop: 8 }} disabled={busy || !id || !pw}>{busy ? 'Signing in…' : 'Sign in'}</button><p className="risk">{err}</p></form></Shell>;
}
