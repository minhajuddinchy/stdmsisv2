import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
const app = getApps()[0] || initializeApp({
  apiKey: process.env.NEXT_PUBLIC_FB_API_KEY, authDomain: process.env.NEXT_PUBLIC_FB_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FB_PROJECT_ID, appId: process.env.NEXT_PUBLIC_FB_APP_ID,
  messagingSenderId: process.env.NEXT_PUBLIC_FB_SENDER_ID }); // needed for push notifications
export { app };
export const auth = getAuth(app);
export const db = getFirestore(app);
export const list = async (q) => (await (await import('firebase/firestore')).getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
