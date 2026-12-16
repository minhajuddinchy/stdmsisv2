import './globals.css';
import { DialogHost } from '@/lib/dialog';
import Preloader from '@/components/Preloader';
import PWA from '@/components/PWA';
import { iconCssUrl } from '@/lib/icons';
import { Inter, Hind_Siliguri } from 'next/font/google';
const inter = Inter({ subsets: ['latin'], variable: '--f1', display: 'swap' });
const hind = Hind_Siliguri({ subsets: ['bengali', 'latin'], weight: ['400', '500', '600', '700'], variable: '--f2', display: 'swap' });
export const metadata = { title: 'স্টুডেন্ট ম্যানেজমেন্ট', manifest: '/manifest.webmanifest', icons: { icon: '/stdmsis-favicon.png', apple: '/stdmsis-favicon.png' } };
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0f766e' };
const init = `try{var t=localStorage.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');document.documentElement.dataset.theme=t}catch(e){}`;
export default function L({ children }) {
  return <html lang="bn" suppressHydrationWarning className={`${inter.variable} ${hind.variable}`}><head><script dangerouslySetInnerHTML={{ __html: init }} /><link rel="preconnect" href="https://fonts.googleapis.com" /><link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" /><link rel="stylesheet" href={iconCssUrl} /></head><body><div id="preload" aria-hidden="true"><div className="pl-logo">S</div><div className="pl-bar"><i /></div></div><noscript><style>{'#preload{display:none}'}</style></noscript>{children}<DialogHost /><Preloader /><PWA /></body></html>;
}
