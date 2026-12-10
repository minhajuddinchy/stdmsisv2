'use client';
import { useEffect, useState } from 'react';
import { Ic } from './Icon';
import { TAB_ICON } from '@/lib/icons';
// light / dark switch (choice is remembered in localStorage, see the inline script in app/layout.js)
export function Theme() {
  const [t, setT] = useState('light');
  useEffect(() => setT(document.documentElement.dataset.theme || 'light'), []);
  return <button className="icon" aria-label="Toggle theme" onClick={() => { const n = t === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = n; try { localStorage.theme = n; } catch { } setT(n); }}><Ic n={t === 'dark' ? 'light_mode' : 'dark_mode'} /></button>;
}
// Page frame: header + tabs (top on desktop, bottom bar on phones) + toast
export function Shell({ title, sub, right, tabs, tab, setTab, onLogout, toast, children }) {
  return <div className="wrap"><header className="top"><div className="brand"><span className="logo">S</span><div>{title}{sub && <div className="mut" style={{ fontWeight: 400, fontSize: 13 }}>{sub}</div>}</div></div>
    <div className="row" style={{ flexWrap: 'nowrap' }}>{right}<Theme />{onLogout && <button className="ghost" onClick={onLogout} aria-label="Logout"><Ic n="logout" /><span className="lbl">Logout</span></button>}</div></header>
    {tabs && <nav className="tabs">{tabs.map(t => <button key={t} className={'tab' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}><Ic n={TAB_ICON[t] || 'dashboard'} /><span>{t}</span></button>)}</nav>}
    <main key={tab} className="fade">{children}</main>
    {toast && <div className={'toast ' + (toast.type || 'ok')} role="status"><Ic n={toast.type === 'err' ? 'error' : 'check_circle'} /><span>{toast.msg ?? toast}</span></div>}</div>;
}
export const Skeleton = () => <div className="wrap"><div className="sk" /><div className="sk" /><div className="sk" /></div>;
