import { adminDb, bucket } from '@/lib/admin';
// Private, expiring short link for monthly report PDFs (replaces public storage URLs)
export async function GET(_, { params }) {
  if (!/^[\w-]{8,40}$/.test(params.token)) return new Response('Not found', { status: 404 }); // tokens are random ids, nothing else is looked up
  const x = (await adminDb.doc(`reportLinks/${params.token}`).get()).data();
  if (!x || x.exp < Date.now()) return new Response('Link expired', { status: 404 });
  const [buf] = await bucket.file(x.path).download();
  return new Response(buf, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="report.pdf"', 'Cache-Control': 'private, no-store' } });
}
