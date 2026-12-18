# Student Management System (Next.js + Firebase + Vercel)

## Quick setup
1. Firebase: enable Authentication (Email/Password), Firestore, Storage.
2. Firestore > Rules: paste `firestore.rules` and **Publish** (do this again after every update).
3. Create admin: Authentication > Add user, copy its UID, then Firestore > create `admins/<UID>` with field `role = admin`.
4. Copy `.env.example` to `.env.local` and fill every value. In Vercel add the same variables (SITE_URL = your Vercel link).
5. `npm install` then `npm run dev` (local) — or push to GitHub and import in Vercel.
6. Firebase > Authentication > Settings > Authorized domains: add your Vercel domain.
7. Daily automation runs through `vercel.json` (09:00 Bangladesh time). Test: Vercel > Settings > Cron Jobs > Run.

## Flow
Batches (class, time, days, seats, fees) -> Students (form + printable slip) -> Attendance / Publish / Cash flow.

## v7
- Admission discount + 'first month paid' type; cash flow: new admissions, collected (admission/tuition), still to collect
- Tuition month ticks in the student profile (sign & save, instant notification)

## v12
- Result "Upload sheet" (xlsx/csv) + ID-first manual entry; attendance calendar; paging (10/page, logs 20/page); search by ID/name/mobile
- Auto warning at 3 unpaid months, auto-deactivation when more than 3 (cron)
- Replace `public/logo.png` and `public/stdmsis-favicon.png` with your own images (same names). Edit developer details in `lib/info.js`.

## v13 - Android app (PWA + TWA) and push notifications
Set NEXT_PUBLIC_FB_VAPID_KEY (Firebase > Project settings > Cloud Messaging > Web Push certificates), then follow the APK guide.

Push needs 3 env vars: NEXT_PUBLIC_FB_VAPID_KEY, NEXT_PUBLIC_FB_SENDER_ID (+ Redeploy).

## v14 - Bangla UI + new "khata" theme
- Whole interface in Bangla (English words written in Bangla script where people say them that way). Labels live in the pages; tab/day names in `lib/bn.js`.
- Mascot "Tuni" + first-login tour (`components/Intro.js`), help button for admin, "tutorial again" button in student Profile.
- Login page video: paste a link in `lib/info.js` -> `LOGIN_VIDEO` (YouTube / Google Drive / .mp4). Empty = hidden.

## v15 (app version 1.1.0)
- Tuni guided tour walks through the real pages; push-ask popup after login; push card removed from Profile
- Notices reach a student only from the moment of admission (admission-fee notice is the first one)
- Student site opens on Home after 12 hours away; keyboard: Enter flow for marks / forms, Esc closes boxes, "/" focuses search
- Push icons: replace public/badge-96.png and public/icon-monochrome-512.png with a WHITE silhouette of your logo on a transparent background

## v1.2.0
- Study timer (background-safe, sound, minutes studied today), install/shortcut button in Profile, home video, header fix, Tuni tour fix (it was re-created on every tab change), security hardening (see SECURITY.md)
