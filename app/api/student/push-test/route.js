import { pushTo } from '@/lib/push';
import { who, err } from '@/lib/studentAuth';
// "Send test notification" button in the student's Profile: pushes to the student's own registered devices and reports the result.
export async function POST(req) {
  try { const { uid } = await who(req); return Response.json(await pushTo(uid, 'Test notification', 'Push notifications are working on this device.')); } catch (e) { return err(e); }
}
