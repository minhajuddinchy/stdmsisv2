'use client';
import { useEffect, useState } from 'react';
import { Ic } from './Icon';
import { TAB_ICON } from '@/lib/icons';
import { TAB_LABEL } from '@/lib/bn';
// remembers the open tab, so a page reload stays on the same tab
export function useTab(key, initial, valid) {
  const [tab, set] = useState(initial);
  useEffect(() => { try { const t = localStorage.getItem(key); if (t && valid.includes(t)) set(t); } catch { } }, []);
  return [tab, t => { set(t); try { localStorage.setItem(key, t); } catch { } }];
}
// light / dark switch (choice is remembered in localStorage, see the inline script in app/layout.js)
export function Theme() {
  const [t, setT] = useState('light');
  useEffect(() => setT(document.documentElement.dataset.theme || 'light'), []);
  return <button className="icon" aria-label="থিম বদলান" onClick={() => { const n = t === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = n; try { localStorage.theme = n; } catch { } setT(n); }}><Ic n={t === 'dark' ? 'light_mode' : 'dark_mode'} /></button>;
}
// Page frame: header, tabs (top bar on desktop, hamburger drawer on phones/tablets) and toast
export function Shell({ title, sub, right, tabs, tab, setTab, onLogout, toast, children }) {
  const [menu, setMenu] = useState(false);
  useEffect(() => { // lock page scroll while the drawer is open, close it with Esc
    document.body.style.overflow = menu ? 'hidden' : ''; const k = e => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', k); return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [menu]);
  const go = t => { setTab(t); setMenu(false); window.scrollTo({ top: 0 }); };
  const items = cls => tabs.map(t => <button key={t} className={cls + (tab === t ? ' on' : '')} onClick={() => go(t)}><Ic n={TAB_ICON[t] || 'dashboard'} /><span>{TAB_LABEL[t] || t}</span></button>);
  return <div className="wrap"><header className="top"><div className="row" style={{ flexWrap: 'nowrap', minWidth: 0 }}>{tabs && <button className="icon menu-btn" aria-label="মেনু খুলুন" onClick={() => setMenu(true)}><Ic n="menu" /></button>}
    <div className="brand"><span className="logo">S</span><div>{title}{sub && <div className="mut" style={{ fontWeight: 400, fontSize: 13 }}>{sub}</div>}</div></div></div>
    <div className="row" style={{ flexWrap: 'nowrap' }}>{right}<Theme />{onLogout && <button className="ghost" onClick={onLogout} aria-label="লগআউট"><Ic n="logout" /><span className="lbl">লগআউট</span></button>}</div></header>
    {tabs && <nav className="tabs">{items('tab')}</nav>}
    {tabs && <><div className={'scrim' + (menu ? ' open' : '')} onClick={() => setMenu(false)} /><aside className={'drawer' + (menu ? ' open' : '')} aria-hidden={!menu}><div className="drawer-h"><span className="logo">S</span><b>{title}</b><button className="icon" aria-label="মেনু বন্ধ করুন" onClick={() => setMenu(false)}><Ic n="close" /></button></div><nav>{items('dtab')}</nav></aside></>}
    <main key={tab} className="fade">{children}</main>
    {toast && <div className={'toast ' + (toast.type || 'ok')} role="status"><Ic n={toast.type === 'err' ? 'error' : 'check_circle'} /><span>{toast.msg ?? toast}</span></div>}</div>;
}
export const Skeleton = () => <div className="wrap"><div className="sk" /><div className="sk" /><div className="sk" /></div>;
