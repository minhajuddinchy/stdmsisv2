'use client';
import { useEffect, useRef, useState } from 'react';
import { Mascot } from './Mascot';
import { Ic } from './Icon';
// Study timer. It stores TIMESTAMPS (not a counting number), so it keeps running while this tab is in the background, another app is open,
// or the page is reloaded. Time studied today is saved on this device (localStorage) and shown under the timer.
const KEY = 'studyTimer', DEF = { dur: 1500, state: 'idle', left: 1500 };
const dayKey = () => 'study_' + new Date(Date.now() + 6 * 36e5).toISOString().slice(0, 10);
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || DEF; } catch { return DEF; } };
const todayStored = () => { try { return +localStorage.getItem(dayKey()) || 0; } catch { return 0; } };
const addStudy = sec => { if (!(sec > 0)) return; try { localStorage.setItem(dayKey(), String(todayStored() + Math.round(sec))); } catch { } };
const fmt = sec => { const m = Math.floor(sec / 60), h = Math.floor(m / 60); return h ? `${h} ঘণ্টা ${m % 60} মিনিট` : `${m} মিনিট`; };
// end-of-timer sound (generated, no audio file). A phone needs one tap before it may play sound — the Start button unlocks it.
let actx;
const unlock = () => { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.resume) actx.resume(); } catch { } };
const chime = () => {
  try { unlock(); const t = actx.currentTime; [880, 1174.66, 1567.98, 1174.66, 1567.98].forEach((f, i) => { const o = actx.createOscillator(), g = actx.createGain(), a = t + i * .28; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.35, a + .03); g.gain.exponentialRampToValueAtTime(.001, a + .26); o.connect(g); g.connect(actx.destination); o.start(a); o.stop(a + .3); }); if (navigator.vibrate) navigator.vibrate([250, 120, 250]); } catch { }
};
const notify = () => { // a quiet system notification too, in case the app is in the background
  try { if (Notification.permission === 'granted' && navigator.serviceWorker) navigator.serviceWorker.ready.then(r => r.showNotification('টাইমার শেষ!', { body: 'পড়ার সময় শেষ। এবার একটু বিরতি নাও।', icon: '/icon-192.png', badge: '/badge-96.png', tag: 'study-timer', data: { link: '/student' } })); } catch { }
};
export default function StudyTimer() {
  const [st, setSt] = useState(DEF), [now, setNow] = useState(Date.now()), ref = useRef(DEF);
  const upd = n => { ref.current = n; setSt(n); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { } };
  const finish = (s, late) => { addStudy((s.endAt - s.startedAt) / 1000); upd({ ...s, state: 'done', left: 0 }); if (!late || Date.now() - s.endAt < 6e5) { chime(); notify(); } };
  useEffect(() => { const s = load(); ref.current = s; setSt(s); if (s.state === 'run' && Date.now() >= s.endAt) finish(s, true); }, []); // came back after reload / another app
  useEffect(() => {
    const tick = () => { setNow(Date.now()); const s = ref.current; if (s.state !== 'run') return; if (Date.now() >= s.endAt) finish(s, false); else if (Date.now() - s.startedAt > 20000) { addStudy((Date.now() - s.startedAt) / 1000); upd({ ...s, startedAt: Date.now() }); } }; // checkpoint every 20s so nothing is lost
    const id = setInterval(tick, 500); document.addEventListener('visibilitychange', tick); return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);
  const running = st.state === 'run', done = st.state === 'done', paused = st.state === 'pause', canEdit = st.state === 'idle' || done;
  const left = running ? Math.max(0, Math.ceil((st.endAt - now) / 1000)) : done ? 0 : st.left, C = 2 * Math.PI * 88, frac = st.dur ? 1 - left / st.dur : 0;
  const start = () => { unlock(); const t = Date.now(); upd(paused ? { ...st, state: 'run', startedAt: t, endAt: t + st.left * 1000 } : { ...st, state: 'run', startedAt: t, endAt: t + st.dur * 1000, left: st.dur }); };
  const pause = () => { const t = Date.now(); addStudy((t - st.startedAt) / 1000); upd({ ...st, state: 'pause', left: Math.max(1, Math.round((st.endAt - t) / 1000)) }); };
  const reset = () => { if (running) addStudy((Date.now() - st.startedAt) / 1000); upd({ dur: st.dur, state: 'idle', left: st.dur }); };
  const setMin = m => { m = Math.min(300, Math.max(1, Math.round(m) || 1)); upd({ dur: m * 60, state: 'idle', left: m * 60 }); };
  const studied = todayStored() + (running ? Math.max(0, (Math.min(now, st.endAt) - st.startedAt) / 1000) : 0), mins = st.dur / 60;
  return <div className={'card timer' + (running ? ' on' : '')}><h3>পড়ার টাইমার</h3>
    <div className="study">{running && <div className="glow" />}<Mascot size={92} /><div className="book"><i /><i />{running && <b className="pencil" />}</div></div>
    <div className="ring"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="88" className="rbg" /><circle cx="100" cy="100" r="88" className="rfg" style={{ strokeDasharray: C, strokeDashoffset: C * frac }} /></svg>
      <div className="rt"><b>{String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}</b><span>{running ? 'টুনিও পড়ছে…' : done ? 'শেষ! বিরতি নাও' : paused ? 'থামানো আছে' : 'প্রস্তুত'}</span></div></div>
    {canEdit && <div className="tset">{[15, 25, 45, 60].map(m => <button key={m} className={'preset' + (mins === m ? ' on' : '')} onClick={() => setMin(m)}>{m}</button>)}
      <button className="icon" aria-label="৫ মিনিট কমান" onClick={() => setMin(mins - 5)}><Ic n="remove" /></button><input key={st.dur} type="number" min="1" max="300" inputMode="numeric" defaultValue={mins} aria-label="মিনিট" onBlur={e => setMin(+e.target.value)} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} /><span className="mut">মিনিট</span>
      <button className="icon" aria-label="৫ মিনিট বাড়ান" onClick={() => setMin(mins + 5)}><Ic n="add" /></button></div>}
    <div className="row" style={{ justifyContent: 'center' }}>{running ? <button onClick={pause}><Ic n="pause" /> থামান</button> : <button onClick={start}><Ic n="play_arrow" /> {paused ? 'চালিয়ে যান' : 'শুরু'}</button>}{(running || paused || done) && <button className="ghost" onClick={reset}>রিসেট</button>}</div>
    <div className="today"><Ic n="timer" s={18} /> আজ পড়েছ: <b>{fmt(studied)}</b></div></div>;
}
