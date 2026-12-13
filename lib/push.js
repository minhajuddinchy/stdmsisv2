import { adminDb, messaging } from '@/lib/admin';
// Sends a web-push notification. aud = 'all' | class number | batch id | student uid (same meaning as notifications.aud).
// Devices register in the "pushTokens" collection (see /api/student/push-token). Dead tokens are cleaned up automatically.
export async function pushTo(aud, title, body = '', link = '/student') {
  try {
    const col = adminDb.collection('pushTokens');
    const qs = aud === 'all' ? [col] : typeof aud === 'number' ? [col.where('classNo', '==', aud)] : [col.where('batchId', '==', aud), col.where('uid', '==', aud)];
    const tokens = [...new Set((await Promise.all(qs.map(q => q.get()))).flatMap(s => s.docs.map(d => d.id)))], dead = [];
    for (let i = 0; i < tokens.length; i += 500) {
      const chunk = tokens.slice(i, i + 500);
      const res = await messaging.sendEachForMulticast({ tokens: chunk, data: { title: String(title).slice(0, 120), body: String(body).slice(0, 200), link }, webpush: { headers: { Urgency: 'high', TTL: '86400' } } });
      res.responses.forEach((r, j) => { if (!r.success && /not-registered|invalid-registration|invalid-argument/.test(r.error?.code || '')) dead.push(chunk[j]); });
    }
    await Promise.all(dead.map(t => col.doc(t).delete()));
    return tokens.length;
  } catch (e) { console.error('push failed', e.message); return 0; }
}
