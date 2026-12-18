# Security notes (v1.2.0)
Built in: deny-by-default Firestore rules (students only read their own data), tokens checked on the server (revoked/disabled accounts rejected), only http(s) links, CSV formula protection,
HTML escaping in print views, upload limits, CSP + clickjacking/nosniff/HSTS headers, constant-time cron secret check, same-site-only push links.
You should also do (outside the code):
1. Google Cloud Console > APIs & Services > Credentials > your Browser key > restrict to your website address (HTTP referrers) and to the Firebase APIs.
2. Use a strong, unique admin password; never share the service-account JSON (rotate it if it ever leaks).
3. Firebase > App Check (optional) to block requests that do not come from your site.
4. Set a billing budget alert; run `npm audit` now and then; keep CRON_SECRET at 16+ random characters.
If the site looks blank after a deploy, set CSP_MODE=report in Vercel and redeploy (the policy then only reports), and tell the developer.
