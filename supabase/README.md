# Supabase Setup Guide for Grobaax

Your Grobaax backend is wired to your Supabase project via `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` stored in Google AI Studio **Settings → Secrets**.

## Administrator Lock

- Only Supabase Auth UID `a748c38c-3f2e-428d-bbd9-4ebedfd08907` is permitted to sign in as admin or hold `role = 'admin'`.
- All demo logins and mock user data have been permanently removed.
- Admin sign-in links are hidden from ordinary users, navigation bars, footers, and the standard login page.

## Step 1: Create the Database Tables (Required Once)

1. Open your **Supabase Dashboard → SQL Editor → New Query**.
2. Copy the full contents of **`supabase/schema.sql`**.
3. Paste it into the SQL Editor and click **Run**.

This safely creates all 21 Grobaax application tables (plus location tables), enables Row Level Security (RLS) on every table, locks `public.is_admin()` to your exact admin UID, seeds clean reference taxonomies and plans (zero mock users), and sets up automatic profile creation for Supabase Auth sign-ups. It is idempotent and will never wipe existing data if run again.

## Step 2: Optional Server-Side Background Persistence

For automatic server-side background sync, Paystack webhook persistence, and hydration across server restarts without needing a signed-in user token, add your Supabase Secret Key (`sb_secret_...` or `service_role` key) as **`SUPABASE_SECRET_KEY`** in Google AI Studio **Settings → Secrets**.

- Never put `SUPABASE_SECRET_KEY` in frontend code or `VITE_*` variables.
- Never paste database passwords or secret keys in chat.

Once you run `supabase/schema.sql`, Grobaax automatically begins syncing every new tutor profile, tutorial, booking request, exam, result, certificate, subscription, payment, notification, and setting straight to your Supabase PostgreSQL database while keeping an atomic local write-through mirror for zero data loss.

## Security Reminders

1. Keep `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and `PAYSTACK_SECRET_KEY` in **Settings → Secrets**.
2. If your database password was previously shared, reset it under **Project Settings → Database → Reset database password**.
