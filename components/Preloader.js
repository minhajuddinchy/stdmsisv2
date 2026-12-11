'use client';
import { useEffect } from 'react';
// Splash screen (#preload, rendered in app/layout.js). It fades away only when ALL of these are true:
//   1. the browser finished loading the page (window "load")   2. fonts are ready   3. the first screen has its data (appReady())
// A safety timer removes it after 8s so it can never get stuck.
export default function Preloader() {
  useEffect(() => {
    const el = document.getElementById('preload'); if (!el) return;
    const st = { load: document.readyState === 'complete', fonts: false, app: !!window.__ready }; let gone = false, t;
    const hide = () => { if (gone) return; gone = true; el.classList.add('off'); setTimeout(() => el.remove(), 500); };
    const check = () => { if (st.load && st.fonts && st.app) { clearTimeout(t); t = setTimeout(hide, 150); } };
    const onLoad = () => { st.load = true; check(); }, onApp = () => { st.app = true; check(); };
    window.addEventListener('load', onLoad); window.addEventListener('app-ready', onApp);
    (document.fonts?.ready || Promise.resolve()).then(() => { st.fonts = true; check(); });
    const fail = setTimeout(hide, 8000); check();
    return () => { window.removeEventListener('load', onLoad); window.removeEventListener('app-ready', onApp); clearTimeout(fail); clearTimeout(t); };
  }, []);
  return null;
}
