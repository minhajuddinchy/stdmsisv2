'use client';
import { useEffect } from 'react';
// registers the service worker (offline page + push) and keeps the browser's "install app" prompt for the Profile page button
export default function PWA() {
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { });
    const ready = e => { e.preventDefault(); window.__installPrompt = e; window.dispatchEvent(new Event('install-ready')); };
    const done = () => { window.__installPrompt = null; window.dispatchEvent(new Event('app-installed')); };
    window.addEventListener('beforeinstallprompt', ready); window.addEventListener('appinstalled', done);
    return () => { window.removeEventListener('beforeinstallprompt', ready); window.removeEventListener('appinstalled', done); };
  }, []);
  return null;
}
