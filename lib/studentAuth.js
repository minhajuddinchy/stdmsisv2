import { adminDb, adminAuth } from '@/lib/admin';
// Verifies the Firebase ID token in "Authorization: Bearer <token>" and returns the active student.
export async function who(req) {
  const tok = (req.headers.get('authorization') || '').replace('Bearer ', '');
  const { uid } = await adminAuth.verifyIdToken(tok, true);
  const s = (await adminDb.doc(`students/${uid}`).get()).data();
  if (!s || s.active === false) throw new Error('forbidden');
  return { uid, s };
}
export const err = e => Response.json({ error: e.code ? 'অনুরোধটি সম্পন্ন করা যায়নি' : String(e.message) }, { status: e.message === 'forbidden' ? 403 : 400 }); // never leak internal error text
