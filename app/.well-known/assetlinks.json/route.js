// Digital Asset Links: proves the Android app belongs to this website (this removes the browser address bar inside the APK).
// Set ANDROID_PACKAGE and ANDROID_SHA256 (comma separated if several) in the environment variables.
export const dynamic = 'force-dynamic';
export function GET() {
  const pkg = process.env.ANDROID_PACKAGE, fp = (process.env.ANDROID_SHA256 || '').split(',').map(x => x.trim()).filter(Boolean);
  return Response.json(pkg && fp.length ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: pkg, sha256_cert_fingerprints: fp } }] : []);
}
