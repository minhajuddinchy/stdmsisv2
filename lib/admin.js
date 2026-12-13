import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { getStorage } from 'firebase-admin/storage';
import { getMessaging } from 'firebase-admin/messaging';

function init() {
  if (getApps()[0]) return getApps()[0];
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT is missing in environment variables');
  let sa;
  try { sa = JSON.parse(raw.trim().replace(/^'|'$/g, '')); }
  catch { throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid one-line JSON'); }
  sa.private_key = sa.private_key.replace(/\\n/g, '\n');
  return initializeApp({ credential: cert(sa), storageBucket: process.env.FIREBASE_STORAGE_BUCKET });
}
const lazy = f => new Proxy({}, { get: (_, k) => { const o = f(), v = o[k]; return typeof v === 'function' ? v.bind(o) : v; } });
export const adminDb = lazy(() => getFirestore(init()));
export const adminAuth = lazy(() => getAuth(init()));
export const messaging = lazy(() => getMessaging(init()));
export const bucket = lazy(() => getStorage(init()).bucket());
