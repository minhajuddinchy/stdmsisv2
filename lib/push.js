import { adminDb, messaging } from '@/lib/admin';
// Sends a web-push notification. aud = 'all' | class number | batch id | student uid (same meaning as notifications.aud).
// Devices register in the "pushTokens" collection (see /api/student/push-token).
// Returns { tokens, ok, fail, error } so the admin panel can show what really happened.
export async function pushTo(aud, title, body = '', link = '/student') {
  const out = { tokens: 0, ok: 0, fail: 0, error: '' };
  try {
    const col = adminDb.collection('pushTokens');
    const qs = aud === 'all' ? [col] : typeof aud === 'number' ? [col.where('classNo', '==', aud)] : [col.where('batchId', '==', aud), col.where('uid', '==', aud)];
    const tokens = [...new Set((await Promise.all(qs.map(q => q.get()))).flatMap(s => s.docs.map(d => d.id)))], dead = [];
    out.tokens = tokens.length;
    for (let i = 0; i < tokens.length; i += 500) {
      const chunk = tokens.slice(i, i + 500);
      const res = await messaging.sendEachForMulticast({ tokens: chunk, data: { title: String(title).slice(0, 120), body: String(body).slice(0, 200), link }, webpush: { headers: { Urgency: 'high', TTL: '86400' } } });
      out.ok += res.successCount; out.fail += res.failureCount;
      res.responses.forEach((r, j) => { if (r.success) return; out.error ||= `${r.error?.code || ''} ${r.error?.message || ''}`.trim(); if (/not-registered|invalid-registration-token/.test(r.error?.code || '')) dead.push(chunk[j]); });
    }
    await Promise.all(dead.map(t => col.doc(t).delete())); // only tokens that Google says no longer exist
  } catch (e) { out.error = e.message; console.error('push failed', e); }
  return out;
}
