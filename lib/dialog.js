'use client';
import { useEffect, useState } from 'react';
// Pretty replacements for window.confirm / window.prompt.
//   await dialog.confirm({ title, message, ok, danger })  -> true | false
//   await dialog.prompt({ title, message, label, type })  -> string | null
let open = null;
export const dialog = {
  confirm: o => new Promise(r => open ? open({ ...o, kind: 'confirm', r }) : r(window.confirm(o.message || o.title))),
  alert: o => new Promise(r => open ? open({ ...o, kind: 'confirm', info: true, r }) : r(window.alert(o.message || o.title))),
  prompt: o => new Promise(r => open ? open({ ...o, kind: 'prompt', r }) : r(window.prompt(o.title))),
};
// Mounted once in app/layout.js
export function DialogHost() {
  const [d, setD] = useState(null), [v, setV] = useState('');
  useEffect(() => { open = x => { setV(x.value || ''); setD(x); }; return () => { open = null; }; }, []);
  useEffect(() => { if (!d) return; const k = e => { if (e.key === 'Escape') { e.stopPropagation(); d.r(d.kind === 'confirm' ? false : null); setD(null); } }; window.addEventListener('keydown', k, true); return () => window.removeEventListener('keydown', k, true); }, [d]); // Esc = cancel
  if (!d) return null;
  const done = val => { d.r(val); setD(null); }, no = () => done(d.kind === 'confirm' ? false : null);
  return <div className="modal center" style={{ zIndex: 60 }} onMouseDown={e => e.target === e.currentTarget && no()}>
    <form className="card fade dlg" onSubmit={e => { e.preventDefault(); done(d.kind === 'confirm' ? true : v); }}>
      <h3>{d.title}</h3>{d.message && <p className="mut" style={{ marginTop: 0, whiteSpace: 'pre-line' }}>{d.message}</p>}
      {d.kind === 'prompt' && <input autoFocus type={d.type || 'text'} inputMode={d.type === 'number' ? 'decimal' : undefined} placeholder={d.label} value={v} onChange={e => setV(e.target.value)} style={{ width: '100%' }} />}
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>{!d.info && <button type="button" className="ghost" onClick={no}>বাতিল</button>}<button className={d.danger ? 'dangerfill' : ''} autoFocus={d.kind === 'confirm'}>{d.ok || 'ঠিক আছে'}</button></div>
    </form></div>;
}
