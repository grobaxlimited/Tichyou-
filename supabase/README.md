# Supabase Setup Guide for Grobaax

Your Grobaax app is connected to your Supabase project via `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` stored in Google AI Studio **Settings → Secrets**.

## Administrator Lock

- Only Supabase Auth UID `a748c38c-3f2e-428d-bbd9-4ebedfd08907` is permitted to sign in as admin or hold `role = 'admin'`.
- All demo logins have been permanently removed.
- Admin sign-in links are hidden from ordinary users, navigation bars, footers, and the standard login page.

## How to Create the Tables

1. Open your **Supabase Dashboard → SQL Editor → New Query**.
2. Copy the full contents of **`supabase/schema.sql`**.
3. Paste it into the SQL Editor and click **Run**.

This creates all Grobaax tables (with **no** higher-institution tables), enables Row Level Security (RLS) on every table, locks `public.is_admin()` to your exact admin UID, and sets up automatic profile creation when users sign up with Supabase Auth.

## Storage Buckets to Create Later

- `tutor-avatars` (public read, owner write)
- `tutor-branding` (tutor logos & signatures; owner write, read for certificates)

## Security Reminders

1. Never paste your database password or `service_role` / secret key into frontend code or chat.
2. Keep `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `PAYSTACK_SECRET_KEY` in **Settings → Secrets**.
3. If your database password was previously shared, reset it under **Project Settings → Database → Reset database password**.
