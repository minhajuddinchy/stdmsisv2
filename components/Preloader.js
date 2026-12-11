'use client';
import { useEffect } from 'react';
// hides the splash screen (#preload, rendered by app/layout.js) once the app is ready
export default function Preloader() {
  useEffect(() => { const el = document.getElementById('preload'); if (!el) return; const t = setTimeout(() => { el.classList.add('off'); setTimeout(() => el.remove(), 450); }, 250); return () => clearTimeout(t); }, []);
  return null;
}
