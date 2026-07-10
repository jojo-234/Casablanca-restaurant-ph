# Casablanca Restaurant Sports Bar & Karaoke — Full Platform

Single-codebase, multi-file build: public website + online ordering + accounts +
loyalty + admin dashboard, all running on Supabase. No build step — deploy by
dragging the folder into Netlify.

## Folder structure
```
index.html            → public site + ordering + cart + checkout + reservations + accounts
js/app.js              → all customer-facing logic (Supabase calls, cart, auth, dashboard)
admin/index.html        → staff/admin dashboard (separate URL, not linked from public nav)
admin/js/admin.js       → all admin logic (orders, menu, gallery, coupons, CMS, roles, audit log)
assets/logo.jpg         → your official logo (used everywhere, never recreated)
manifest.json / sw.js   → PWA support (installable, works offline for static content)
robots.txt / sitemap.xml→ SEO
supabase/schema.sql     → full database schema — run this FIRST in Supabase SQL Editor
```

## 1. Deploy
1. Run `supabase/schema.sql` once in your Supabase project's SQL Editor
   (project `coggfmkixbsbrxnzbuka` — already wired into the code).
2. Drag this whole folder into Netlify (or any static host). No build command needed.
3. Your site is live at `index.html`; the staff dashboard is at `/admin/`.

## 2. Create your first Admin account
The Staff & Roles page can only promote people who already have a customer
account, and only staff can open that page — so the very first admin has to be
created by hand, once:
1. Sign up normally on the live site (Account → Sign Up) with the email you want
   to use as admin.
2. In Supabase → SQL Editor, run:
   ```sql
   update public.profiles set role = 'admin' where email = 'you@example.com';
   ```
3. Log into `/admin/` with that email. From then on, use **Staff & Roles** in
   the dashboard to promote anyone else (manager, cashier, kitchen, rider, admin).

## 3. Payments
- **Paystack**: replace `PAYSTACK_PUBLIC_KEY` in `js/app.js` with your real
  publishable key from the Paystack dashboard. Never put your *secret* key in
  this file — it's public-facing code.
- **Flutterwave**: currently recorded as the chosen method on the order, same
  as bank transfer/cash — wire up Flutterwave's inline checkout the same way
  as the Paystack block in `js/app.js` once you have your public key.
- **Bank Transfer**: shows your OPay details and asks the customer to send
  proof via WhatsApp — matches how Harhin's Collections handles transfers.
- **Cash on Delivery**: no online step, order goes straight to "pending".

## 4. What's included
**Public site:** Home, full ordering menu with search/filter/cart/checkout,
reservations (with area + occasion), Sports Bar (fixtures), Karaoke, Gallery,
Events, Reviews, QR "Scan & Connect" section, App download teaser, Contact + map.

**Customer accounts:** signup/login/forgot password, order history, saved
reservations, favorites, saved addresses, loyalty points + wallet balance,
notifications, editable profile.

**Loyalty:** 1 point per ₦1,000 spent, auto-credited on paid orders; tier and
balance shown on the dashboard. Extend the tier logic in `app.js` /
`loyalty_events` table as your program grows.

**Admin dashboard (`/admin/`):** analytics overview, order management with
live status updates, reservation management, menu manager (full CRUD),
gallery manager, event manager, coupon manager, customer list, review
approval, QR code manager (edit target URLs/images — no code required),
site settings CMS (hero text, contact info, announcement banner, feature
toggles), staff & role management, activity/audit log.

**Security:** Supabase Auth (real accounts, not hardcoded checks), Row Level
Security on every table (see `schema.sql`), role-gated admin panel, `noindex`
on the admin folder, HTTPS via Netlify by default.

**SEO:** Restaurant schema.org markup, Open Graph tags, meta description,
sitemap.xml, robots.txt (blocks `/admin/` from indexing).

**PWA:** manifest + service worker, installable, static pages cached for
offline use (live data — orders, menu — always goes to the network first).

## 5. What's intentionally left to you
- A payment gateway needs your live keys — I can't create merchant accounts
  for you. Placeholder is clearly marked in `js/app.js`.
- Native Android/iOS apps: not built here, but every screen in this site talks
  to Supabase over its REST API, so a future mobile app can reuse the exact
  same backend and tables without any changes.
- Replace `casablancaph.com` in `sitemap.xml` / `robots.txt` with your real
  domain once you have one.

## 6. Making future changes
Same pattern as your other projects: SQL changes go in a **new** query in the
Supabase SQL Editor (never appended to `schema.sql`), and the HTML/JS files
get patched directly — don't rebuild working features from scratch.
