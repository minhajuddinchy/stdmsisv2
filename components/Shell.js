'use client';
import { useEffect, useState } from 'react';
export function Theme() {
  const [t, setT] = useState('light');
  useEffect(() => setT(document.documentElement.dataset.theme || 'light'), []);
  return <button className="icon" aria-label="Toggle theme" onClick={() => { const n = t === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = n; try { localStorage.theme = n; } catch { } setT(n); }}>{t === 'dark' ? '☀' : '☾'}</button>;
}
export function Shell({ title, sub, right, tabs, tab, setTab, onLogout, toast, children }) {
  return <div className="wrap"><header className="top"><div className="brand"><span className="logo">S</span><div>{title}{sub && <div className="mut" style={{ fontWeight: 400, fontSize: 13 }}>{sub}</div>}</div></div>
    <div className="row">{right}<Theme />{onLogout && <button className="ghost" onClick={onLogout}>Logout</button>}</div></header>
    {tabs && <nav className="tabs">{tabs.map(t => <button key={t} className={'tab' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>{t}</button>)}</nav>}
    <main key={tab} className="fade">{children}</main>{toast && <div className={'toast ' + (toast.type || 'ok')} role="status"><span>{toast.type === 'err' ? '⚠' : '✓'}</span><span>{toast.msg ?? toast}</span></div>}</div>;
}
export const Skeleton = () => <div className="wrap"><div className="sk" /><div className="sk" /><div className="sk" /></div>;
