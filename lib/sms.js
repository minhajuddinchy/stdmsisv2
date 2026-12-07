// bulksmsbd.co — numbers must look like 8801XXXXXXXXX. SMS_LANG=bn (default) or en
const bn = (process.env.SMS_LANG || 'bn') === 'bn';
export const T = {
  due: s => bn ? `বকেয়া ফি: ${s.name} (ID ${s.sid}) এর ${s.due} টাকা বকেয়া আছে। অনুগ্রহ করে দ্রুত পরিশোধ করুন।` : `Due payment reminder: ${s.name} (ID ${s.sid}) has ${s.due} BDT due. Please pay soon.`,
  report: (s, ym, url) => bn ? `${s.name} এর ${ym} মাসের রিপোর্ট: ${url}` : `${s.name} monthly report (${ym}): ${url}`,
};
export async function sendSMS(number, message) {
  let n = String(number || '').replace(/\D/g, '');
  if (n.startsWith('01')) n = '88' + n;
  if (!/^8801\d{9}$/.test(n)) return 'bad-number';
  const type = /[^\x00-\x7F]/.test(message) ? 'unicode' : 'text'; // Bangla needs unicode
  const p = new URLSearchParams({ api_key: process.env.BULKSMSBD_API_KEY, type, number: n, senderid: process.env.BULKSMSBD_SENDER_ID, message });
  try { return await (await fetch('http://bulksmsbd.net/api/smsapi?' + p)).text(); } catch (e) { return 'fail'; }
}
