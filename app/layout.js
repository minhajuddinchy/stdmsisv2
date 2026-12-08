import './globals.css';
import { DialogHost } from '@/lib/dialog';
import { Inter, Hind_Siliguri } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
const inter = Inter({ subsets: ['latin'], variable: '--f1', display: 'swap' });
const hind = Hind_Siliguri({ subsets: ['bengali', 'latin'], weight: ['400', '500', '600', '700'], variable: '--f2', display: 'swap' });
export const metadata = { title: 'Student Management' };
export const viewport = { width: 'device-width', initialScale: 1 };
const init = `try{var t=localStorage.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');document.documentElement.dataset.theme=t}catch(e){}`;
export default function L({ children }) {
  return <html lang="en" suppressHydrationWarning className={`${inter.variable} ${hind.variable}`}><head><script dangerouslySetInnerHTML={{ __html: init }} /></head><body>{children}<DialogHost /><Analytics /></body></html>;
}
