// Pages call appReady() once their first screen has its data; the splash screen (components/Preloader.js) waits for it.
export const appReady = () => { if (typeof window === 'undefined') return; window.__ready = true; window.dispatchEvent(new Event('app-ready')); };
