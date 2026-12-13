import { adminDb } from '@/lib/admin';
import { who, err } from '@/lib/studentAuth';
// A student's device registers its push token here. The token remembers class + batch so admins can target audiences.
export async function POST(req) {
  try {
    const { uid, s } = await who(req); const { token } = await req.json();
    if (typeof token !== 'string' || token.length < 40 || token.length > 400 || token.includes('/')) throw new Error('bad token');
    await adminDb.doc(`pushTokens/${token}`).set({ uid, classNo: s.classNo ?? null, batchId: s.batchId ?? null, at: Date.now() }); // same device + new login = token moves to the new student
    return Response.json({ ok: true });
  } catch (e) { return err(e); }
}
