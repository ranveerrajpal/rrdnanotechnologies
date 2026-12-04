# RRD Nanotechnologies — Vercel + Supabase deployment

This package preserves the existing RRD website frontend and moves contact-form storage/admin access from Flask + SQLite to Supabase Postgres + Edge Functions.

## Architecture

- **Vercel:** static website hosting.
- **Supabase Postgres:** stores submitted enquiries.
- **Supabase Edge Function `submit-enquiry`:** validates and stores public form submissions, with a honeypot and per-IP rate limiting.
- **Supabase Auth + Edge Function `admin-enquiries`:** private admin login and protected enquiry retrieval.
- **`admin.html`:** private-by-authentication admin dashboard with CSV export (opens in Excel).

The Supabase service-role key is used only inside Supabase Edge Functions. It must never be placed in `config.js`, frontend HTML/JS, GitHub, or Vercel public environment variables.

---

# Part A — Create the Supabase backend

## 1. Create a Supabase project

1. Go to https://supabase.com/dashboard and create/sign in to your account.
2. Create a new project.
3. Save the database password somewhere private.
4. Choose a region close to your users (India region if available for your account).
5. Wait until the project is ready.

In **Project Settings → API** (or **Data API / API Keys**, depending on dashboard layout), copy:
- Project URL, for example `https://abcdefgh.supabase.co`
- Publishable/anon public key (the browser-safe key)

You will later need the **service_role** secret key for Edge Function deployment. It is privileged: do not share it or put it in frontend code.

## 2. Create the database tables

1. Open your Supabase project.
2. Go to **SQL Editor → New query**.
3. Open `supabase/migrations/20261204000100_init_enquiries.sql` from this package.
4. Copy the complete SQL into the editor and click **Run**.

This creates:
- `public.enquiries` — customer application records.
- `public.enquiry_rate_limits` — hashed IP rate-limit records.
- `consume_enquiry_rate_limit()` — server-only rate-limit function.

Row Level Security is enabled. No `anon` or `authenticated` table policies are created, so the browser cannot query enquiry records directly. The Edge Functions use the service-role key server-side.

## 3. Create the administrator login

1. In Supabase, open **Authentication → Users**.
2. Add a user manually using the admin email address you control.
3. Set a strong unique password and confirm/verify the user if the dashboard offers that option.
4. Do not enable public sign-ups for this project. The admin account should be created by the project owner only.

The Edge Function checks the signed-in user's email against `ADMIN_EMAILS`. Merely having a Supabase account is not enough to view enquiries.

## 4. Install the Supabase CLI

Install Node.js LTS from https://nodejs.org/ if it is not already installed.

Open PowerShell in this website folder (the folder containing `vercel.json` and `supabase/`) and run:

```powershell
npx supabase --version
```

If prompted to install the Supabase CLI package, accept.

## 5. Link this folder to your Supabase project

Find your project reference in the Supabase project URL/dashboard. It is the subdomain before `.supabase.co`.

```powershell
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
```

Replace `YOUR_PROJECT_REF` with your actual project reference.

If the CLI asks for the database password, enter the password you created with the project.

## 6. Set backend-only secrets

Deploy the frontend to Vercel first (Part B) so you know its production URL, or temporarily use your planned Vercel URL.

Set these Edge Function secrets:

```powershell
npx supabase secrets set ADMIN_EMAILS="your-admin-email@example.com" ALLOWED_ORIGINS="https://YOUR-VERCEL-PROJECT.vercel.app"
```

Replace the email and URL with your real values. `ALLOWED_ORIGINS` is a comma-separated exact-origin allowlist. If you later add a custom domain, append it, for example:

```powershell
npx supabase secrets set ADMIN_EMAILS="your-admin-email@example.com" ALLOWED_ORIGINS="https://YOUR-VERCEL-PROJECT.vercel.app,https://www.yourdomain.com"
```

Supabase automatically provides `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Do not manually expose the service-role key.

## 7. Deploy the Edge Functions

From the same project folder:

```powershell
npx supabase functions deploy submit-enquiry
npx supabase functions deploy admin-enquiries
```

The `supabase/config.toml` in this package disables platform JWT pre-verification for these two endpoints because:
- Public form submissions do not require a visitor account.
- The admin function validates the bearer token itself with Supabase Auth and checks the user's email against the server-side `ADMIN_EMAILS` allowlist.

Do not remove the email allowlist check or expose the service-role key.

---

# Part B — Configure and deploy the frontend to Vercel

## 1. Configure the public Supabase settings

Open `config.js` in this folder. Replace the placeholders:

```javascript
window.RRD_CONFIG = {
  supabaseUrl: "https://YOUR_PROJECT_REF.supabase.co",
  supabaseAnonKey: "YOUR_SUPABASE_ANON_PUBLIC_KEY",
  functionsUrl: "https://YOUR_PROJECT_REF.supabase.co/functions/v1"
};
```

Use:
- `supabaseUrl`: your Supabase Project URL.
- `supabaseAnonKey`: your Supabase publishable/anon public key.
- `functionsUrl`: your Supabase Project URL followed by `/functions/v1`.

Only the public/anon key belongs here. Never put `service_role` here.

## 2. Upload to GitHub

Create a repository and upload the contents of this folder. Keep the repository private if you prefer.

The `.gitignore` excludes `.env`, local SQLite data, Python caches, and Vercel/Supabase local files. Do not add customer enquiry exports or secret keys to GitHub.

## 3. Deploy on Vercel

1. Go to https://vercel.com/ and sign in.
2. Import the GitHub repository.
3. Framework preset: **Other**.
4. Root directory: the folder containing `index.html`, `vercel.json`, and `config.js`.
5. Build command: leave empty.
6. Output directory: `.` (the project root).
7. Deploy.

Vercel will host the HTML/CSS/JS/images as static files. The form sends submissions directly to the Supabase Edge Function.

After deployment, copy the production URL (for example `https://your-project.vercel.app`) and ensure it exactly matches an entry in Supabase `ALLOWED_ORIGINS`. If you changed the value, update the secret and redeploy/update the functions if needed:

```powershell
npx supabase secrets set ALLOWED_ORIGINS="https://your-project.vercel.app"
```

## 4. Configure Supabase Auth URL settings

In Supabase **Authentication → URL Configuration**:
- Set the Site URL to your Vercel production URL.
- Add your Vercel production URL to the Redirect URLs list.
- Add any preview URL only if you intend to use it for admin sign-in.

The admin page uses email/password sign-in and does not require public registration.

---

# Part C — Test before going live

Use your Vercel production URL:

1. Open the homepage and check all pages/images/animations.
2. Open `/contact.html`, submit a test application with your own test details.
3. Confirm the success message appears only after Supabase confirms the insert.
4. In Supabase **Table Editor → enquiries**, confirm the row exists.
5. Open `/admin.html`.
6. Sign in using the admin email/password you created.
7. Confirm the enquiry appears and test **Download CSV for Excel**.
8. Sign out and verify the admin page no longer shows enquiry data.
9. Try opening Supabase tables using an unauthenticated browser session; the database tables should not be publicly readable.

Do not use real customer data for the first test.

---

# Existing SQLite enquiries (optional migration)

If you already have enquiries in a local `instance/enquiries.sqlite3` file, do not delete it.

1. Keep a copy of the SQLite database in a secure location.
2. Run the included export script:

```powershell
py scripts/export_sqlite_to_csv.py
```

It creates `enquiries-backup.csv` locally. Keep that CSV private.
3. In Supabase, open **Table Editor → enquiries → Insert → Import data from CSV** (the exact label may vary).
4. Import the CSV columns matching the table fields. If the importer asks about `id`, preserve IDs only if you need them; otherwise omit `id` and let Postgres generate new IDs. `created_at`, `name`, `organisation`, `email`, `phone`, `enquiry_type`, and `message` are the data columns.
5. Verify the imported rows in Table Editor before removing or archiving the CSV.

Never upload the SQLite database or CSV export to a public GitHub repository.

---

# Security and operational notes

- `config.js` contains only the Supabase URL and public anon key. These are designed to be public.
- The Supabase `service_role` key is privileged and must remain in Supabase's server-side Edge Function environment.
- Enquiry tables have RLS enabled and no public read/write policies.
- Public submissions are validated server-side and rate-limited (5 submissions per IP hash per rolling hour).
- The admin Edge Function verifies the Supabase access token and checks the user's email against `ADMIN_EMAILS`.
- Admin data is not cached; the dashboard is not linked in public navigation and includes `noindex`.
- Exported CSV files contain personal information. Store them securely and delete copies you no longer need.
- Set up a routine for downloading and securely storing enquiry exports. The Supabase Free plan does not include downloadable automatic database backups.
- Keep the Supabase project owner account protected with a unique password and MFA.

## Important free-plan limitations (read before production)

- **Supabase Free projects may be paused after about 7 days of low activity.** They do not have Render's 15-minute web-service sleep, but they are not guaranteed to remain active forever on the free plan. Supabase sends warning emails and a paused project can be resumed in the dashboard. See https://supabase.com/docs/guides/platform/free-project-pausing.
- Supabase Free does not include downloadable automatic database backups. Maintain independent exports/backups of enquiries.
- Vercel's Hobby plan is described by Vercel as intended for personal, non-commercial use. Because RRD Nanotechnologies is a company website, check Vercel's current plan terms and eligibility before using Hobby for the live business site. See https://vercel.com/docs/plans/hobby. A paid plan or a host whose free plan permits commercial use may be required.
- Free-plan quotas and platform terms can change. Check current provider limits before launch.

## Files added for this deployment

- `config.js` — public frontend configuration placeholders.
- `admin.html` — private-by-authentication enquiry dashboard.
- `vercel.json` — static deployment and security headers.
- `supabase/config.toml` — Edge Function configuration.
- `supabase/migrations/20261204000100_init_enquiries.sql` — database schema and rate-limit RPC.
- `supabase/functions/submit-enquiry/index.ts` — public submission endpoint.
- `supabase/functions/admin-enquiries/index.ts` — authenticated admin endpoint.
- `scripts/export_sqlite_to_csv.py` — optional export of old local SQLite records.
