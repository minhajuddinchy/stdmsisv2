'use client';
import { useEffect } from 'react';
// registers the service worker (offline page + push notifications)
export default function PWA() { useEffect(() => { if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => { }); }, []); return null; }
