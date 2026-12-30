-- ============================================================================
-- Grobaax — Complete Supabase / PostgreSQL Schema with Strict Admin UID Lock
-- Authorized Admin UID: a748c38c-3f2e-428d-bbd9-4ebedfd08907
--
-- Run this SQL once inside your Supabase Dashboard → SQL Editor → New Query.
-- Do NOT share or expose database passwords or service_role keys in frontend code.
-- ============================================================================

-- 0. Strict Single-Admin Authorization Helper
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select auth.uid() = 'a748c38c-3f2e-428d-bbd9-4ebedfd08907'::uuid;
$$;

-- 1. Locations (Nigerian States, LGAs, Cities)
create table if not exists public.states (
  id text primary key,
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.local_governments (
  id text primary key,
  state_id text not null references public.states(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (state_id, name)
);
create index if not exists idx_lga_state on public.local_governments(state_id);

create table if not exists public.cities (
  id text primary key,
  lga_id text not null references public.local_governments(id) on delete cascade,
  state_id text not null references public.states(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_cities_lga on public.cities(lga_id);

-- 2. Educational Taxonomies (Primary, Secondary, Exam Prep, Practical Skills — No Higher Institution)
create table if not exists public.categories (
  id text primary key,
  name text not null unique,
  slug text not null unique,
  education_level text not null check (education_level in ('primary_school', 'secondary_school', 'exam_preparation', 'skills_vocational')),
  description text,
  icon_name text default 'book',
  is_popular boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id text primary key,
  category_id text references public.categories(id) on delete set null,
  name text not null unique,
  education_level text check (education_level in ('primary_school', 'secondary_school', 'exam_preparation', 'skills_vocational')),
  created_at timestamptz not null default now()
);

create table if not exists public.exam_types (
  id text primary key,
  name text not null unique,
  full_title text not null,
  description text,
  created_at timestamptz not null default now()
);

-- 3. Users / Profiles (linked to Supabase Auth auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  phone text,
  avatar_url text,
  role text not null default 'learner' check (role in ('learner', 'tutor', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  state text not null default '',
  lga text not null default '',
  city text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_profiles_location on public.profiles(state, lga, city);

-- Prevent ANY user other than UID a748c38c-3f2e-428d-bbd9-4ebedfd08907 from ever holding role = 'admin'
create or replace function public.enforce_admin_uid_on_profiles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'admin' and new.id <> 'a748c38c-3f2e-428d-bbd9-4ebedfd08907'::uuid then
    raise exception 'Only the authorized administrator UID may hold the admin role.';
  end if;
  -- Non-admins cannot change their own role or account status
  if tg_op = 'UPDATE' and not public.is_admin() then
    new.role := old.role;
    new.status := old.status;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_enforce_admin_uid_on_profiles on public.profiles;
create trigger trg_enforce_admin_uid_on_profiles
  before insert or update on public.profiles
  for each row execute function public.enforce_admin_uid_on_profiles();

-- Automatically create a profile row when a new user signs up with Supabase Auth
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, phone, role, state, lga, city)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(new.email, '@', 1)),
    lower(new.email),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    case
      when new.id = 'a748c38c-3f2e-428d-bbd9-4ebedfd08907'::uuid then 'admin'
      else 'learner'
    end,
    coalesce(trim(new.raw_user_meta_data ->> 'state'), ''),
    coalesce(trim(new.raw_user_meta_data ->> 'lga'), ''),
    coalesce(trim(new.raw_user_meta_data ->> 'city'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Tutor Applications & Tutor Profiles (Public location: City, LGA, State only)
create table if not exists public.tutor_applications (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  full_name text not null,
  avatar_url text,
  phone text not null,
  whatsapp_number text not null,
  state text not null,
  lga text not null,
  city text not null,
  education_level text not null check (education_level in ('primary_school', 'secondary_school', 'exam_preparation', 'skills_vocational')),
  exam_types text[] default '{}',
  subjects text[] default '{}',
  academic_status text check (academic_status in ('current_student', 'graduate', 'professional_tutor')),
  portfolio_url text,
  bio text not null,
  experience text,
  teaching_mode text not null check (teaching_mode in ('online', 'physical', 'both')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  admin_note text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null
);

create table if not exists public.tutor_profiles (
  id text primary key,
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  full_name text not null,
  avatar_url text,
  phone text not null,
  whatsapp_number text not null,
  state text not null,
  lga text not null,
  city text not null,
  education_levels text[] default '{}',
  exam_types text[] default '{}',
  expertise text[] default '{}',
  academic_status text check (academic_status in ('current_student', 'graduate', 'professional_tutor')),
  portfolio_url text,
  bio text not null,
  experience text,
  teaching_mode text not null check (teaching_mode in ('online', 'physical', 'both')),
  status text not null default 'approved' check (status in ('pending', 'approved', 'rejected', 'suspended')),
  organization_name text,
  logo_url text,
  signature_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_tutor_profiles_location on public.tutor_profiles(state, lga, city);

-- 5. Tutorials
create table if not exists public.tutorials (
  id text primary key,
  tutor_profile_id text not null references public.tutor_profiles(id) on delete cascade,
  tutor_user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  category text not null,
  education_level text not null check (education_level in ('primary_school', 'secondary_school', 'exam_preparation', 'skills_vocational')),
  exam_types text[] default '{}',
  subject text,
  short_description text not null,
  detailed_description text not null,
  skills_covered text[] default '{}',
  keywords text[] default '{}',
  teaching_mode text not null check (teaching_mode in ('online', 'physical', 'both')),
  state text not null,
  lga text not null,
  city text not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'unpublished', 'inactive_expired', 'suspended')),
  admin_flag_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_tutorials_public_search on public.tutorials(status, education_level, state, lga, city);

-- 6. Subscription Plans, Subscriptions & Payments (NGN / Paystack)
create table if not exists public.subscription_plans (
  id text primary key,
  name text not null,
  billing_cycle text not null check (billing_cycle in ('monthly', 'quarterly', 'annual')),
  price_ngn integer not null check (price_ngn >= 0),
  duration_days integer not null check (duration_days >= 1),
  features text[] default '{}',
  is_active boolean not null default true,
  is_recommended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id text primary key,
  tutor_user_id uuid not null references public.profiles(id) on delete cascade,
  tutor_profile_id text not null references public.tutor_profiles(id) on delete cascade,
  plan_id text not null references public.subscription_plans(id),
  price_ngn integer not null,
  status text not null check (status in ('active', 'expired', 'cancelled')),
  started_at timestamptz not null,
  expires_at timestamptz not null,
  last_payment_ref text,
  source text not null check (source in ('paystack', 'sandbox', 'admin_manual')),
  reminders_sent integer[] default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_subscriptions_expiry on public.subscriptions(status, expires_at);

create table if not exists public.payments (
  id text primary key,
  reference text not null unique,
  tutor_user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id text not null references public.subscription_plans(id),
  amount_ngn integer not null,
  currency text not null default 'NGN',
  gateway text not null check (gateway in ('paystack', 'sandbox', 'admin_manual')),
  status text not null check (status in ('pending', 'verified', 'failed')),
  authorization_url text,
  paid_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

-- 7. Learner-Tutor Connections & Learning Records
create table if not exists public.tutor_learner_connections (
  id text primary key,
  tutor_user_id uuid not null references public.profiles(id) on delete cascade,
  tutor_profile_id text not null references public.tutor_profiles(id) on delete cascade,
  learner_user_id uuid not null references public.profiles(id) on delete cascade,
  tutorial_id text references public.tutorials(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  invited_at timestamptz not null default now(),
  responded_at timestamptz
);

create table if not exists public.learning_records (
  id text primary key,
  connection_id text not null references public.tutor_learner_connections(id) on delete cascade,
  tutor_user_id uuid not null references public.profiles(id) on delete cascade,
  learner_user_id uuid not null references public.profiles(id) on delete cascade,
  tutorial_id text references public.tutorials(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'completed')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. Examinations, Questions & Attempts (Server-graded, max 10 questions)
create table if not exists public.examinations (
  id text primary key,
  tutor_user_id uuid not null references public.profiles(id) on delete cascade,
  learner_user_id uuid not null references public.profiles(id) on delete cascade,
  learning_record_id text not null references public.learning_records(id) on delete cascade,
  tutorial_id text references public.tutorials(id) on delete set null,
  title text not null,
  description text,
  pass_mark_percent integer not null default 50 check (pass_mark_percent between 10 and 100),
  duration_minutes integer,
  max_attempts integer not null default 2 check (max_attempts between 1 and 10),
  certificate_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.examinations_questions (
  id text primary key,
  examination_id text not null references public.examinations(id) on delete cascade,
  order_index integer not null check (order_index between 1 and 10),
  type text not null check (type in ('objective', 'fill_in_gap')),
  prompt text not null,
  options text[] default '{}',
  correct_answer text not null,
  acceptable_answers text[] default '{}',
  marks integer not null default 1 check (marks > 0)
);

create table if not exists public.examination_attempts (
  id text primary key,
  examination_id text not null references public.examinations(id) on delete cascade,
  learner_user_id uuid not null references public.profiles(id) on delete cascade,
  attempt_number integer not null,
  answers jsonb not null default '[]'::jsonb,
  score integer not null,
  max_score integer not null,
  percentage integer not null,
  passed boolean not null,
  started_at timestamptz,
  submitted_at timestamptz not null default now()
);

-- 9. Certificates, Notifications, Reports, Audit Logs & Platform Settings
create table if not exists public.certificates (
  id text primary key,
  certificate_number text not null unique,
  type text not null check (type in ('examination', 'manual')),
  status text not null default 'valid' check (status in ('valid', 'revoked')),
  tutor_user_id uuid not null references public.profiles(id),
  tutor_profile_id text not null references public.tutor_profiles(id),
  learner_user_id uuid not null references public.profiles(id),
  examination_id text references public.examinations(id) on delete set null,
  tutorial_title text not null,
  certificate_title text not null,
  organization_name text,
  tutor_logo_url text,
  tutor_signature_url text,
  description text,
  template text not null default 'classic_blue',
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoke_reason text
);
create index if not exists idx_certificates_number on public.certificates(certificate_number);

create table if not exists public.notifications (
  id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  message text not null,
  action_route text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id text primary key,
  reporter_user_id uuid references public.profiles(id) on delete set null,
  target_type text not null check (target_type in ('tutorial', 'tutor', 'certificate', 'user')),
  target_id text not null,
  target_label text not null,
  reason text not null,
  status text not null default 'open' check (status in ('open', 'reviewed', 'resolved')),
  admin_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.audit_logs (
  id text primary key,
  actor_user_id uuid references public.profiles(id) on delete set null,
  actor_name text not null,
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  details text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_settings (
  id text primary key default 'global',
  platform_name text not null default 'Grobaax',
  slogan text not null default 'Find Your Tutor. Learn Better. Achieve More.',
  primary_color text not null default '#1769E8',
  deep_color text not null default '#0B47A1',
  light_color text not null default '#60A5FA',
  ice_color text not null default '#F5F8FF',
  support_email text not null default 'support@grobaax.com',
  allow_reapply_after_rejection boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (id) values ('global') on conflict (id) do nothing;

-- ============================================================================
-- 10. Row Level Security (RLS) on ALL tables
-- ============================================================================
alter table public.states enable row level security;
alter table public.local_governments enable row level security;
alter table public.cities enable row level security;
alter table public.categories enable row level security;
alter table public.subjects enable row level security;
alter table public.exam_types enable row level security;
alter table public.profiles enable row level security;
alter table public.tutor_applications enable row level security;
alter table public.tutor_profiles enable row level security;
alter table public.tutorials enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.tutor_learner_connections enable row level security;
alter table public.learning_records enable row level security;
alter table public.examinations enable row level security;
alter table public.examinations_questions enable row level security;
alter table public.examination_attempts enable row level security;
alter table public.certificates enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.audit_logs enable row level security;
alter table public.platform_settings enable row level security;

-- Public read-only taxonomies, locations, active plans & settings
create policy "Public read states" on public.states for select using (true);
create policy "Admin manage states" on public.states for all using (public.is_admin()) with check (public.is_admin());

create policy "Public read lgas" on public.local_governments for select using (true);
create policy "Admin manage lgas" on public.local_governments for all using (public.is_admin()) with check (public.is_admin());

create policy "Public read cities" on public.cities for select using (true);
create policy "Admin manage cities" on public.cities for all using (public.is_admin()) with check (public.is_admin());

create policy "Public read categories" on public.categories for select using (true);
create policy "Admin manage categories" on public.categories for all using (public.is_admin()) with check (public.is_admin());

create policy "Public read subjects" on public.subjects for select using (true);
create policy "Admin manage subjects" on public.subjects for all using (public.is_admin()) with check (public.is_admin());

create policy "Public read exam_types" on public.exam_types for select using (true);
create policy "Admin manage exam_types" on public.exam_types for all using (public.is_admin()) with check (public.is_admin());

create policy "Public read active plans" on public.subscription_plans for select using (is_active = true or public.is_admin());
create policy "Admin manage plans" on public.subscription_plans for all using (public.is_admin()) with check (public.is_admin());

create policy "Public read platform settings" on public.platform_settings for select using (true);
create policy "Admin manage platform settings" on public.platform_settings for all using (public.is_admin()) with check (public.is_admin());

-- Profiles (self read/update; admin full access)
create policy "Users view own profile or admin" on public.profiles
  for select using (auth.uid() = id or public.is_admin());
create policy "Users update own profile or admin" on public.profiles
  for update using (auth.uid() = id or public.is_admin())
  with check (auth.uid() = id or public.is_admin());
create policy "Users insert own learner profile" on public.profiles
  for insert with check (
    (auth.uid() = id and role = 'learner') or public.is_admin()
  );

-- Tutor applications
create policy "Users view own applications or admin" on public.tutor_applications
  for select using (auth.uid() = user_id or public.is_admin());
create policy "Users submit own application" on public.tutor_applications
  for insert with check (auth.uid() = user_id and status = 'pending');
create policy "Admin review applications" on public.tutor_applications
  for update using (public.is_admin()) with check (public.is_admin());
create policy "Admin delete applications" on public.tutor_applications
  for delete using (public.is_admin());

-- Tutor profiles
create policy "Public browse approved tutors" on public.tutor_profiles
  for select using (status = 'approved' or auth.uid() = user_id or public.is_admin());
create policy "Tutors update own profile or admin" on public.tutor_profiles
  for update using (auth.uid() = user_id or public.is_admin())
  with check (auth.uid() = user_id or public.is_admin());
create policy "Admin insert tutor profiles" on public.tutor_profiles
  for insert with check (public.is_admin());

-- Tutorials
create policy "Public browse published tutorials" on public.tutorials
  for select using (status = 'published' or auth.uid() = tutor_user_id or public.is_admin());
create policy "Tutors insert own tutorials" on public.tutorials
  for insert with check (auth.uid() = tutor_user_id or public.is_admin());
create policy "Tutors update own tutorials or admin" on public.tutorials
  for update using (auth.uid() = tutor_user_id or public.is_admin())
  with check (auth.uid() = tutor_user_id or public.is_admin());
create policy "Tutors delete own tutorials or admin" on public.tutorials
  for delete using (auth.uid() = tutor_user_id or public.is_admin());

-- Subscriptions & Payments (owner read; admin/server manage)
create policy "Tutors view own subscriptions or admin" on public.subscriptions
  for select using (auth.uid() = tutor_user_id or public.is_admin());
create policy "Admin manage subscriptions" on public.subscriptions
  for all using (public.is_admin()) with check (public.is_admin());

create policy "Tutors view own payments or admin" on public.payments
  for select using (auth.uid() = tutor_user_id or public.is_admin());
create policy "Admin manage payments" on public.payments
  for all using (public.is_admin()) with check (public.is_admin());

-- Learner-Tutor Connections & Learning Records
create policy "Participants view connections" on public.tutor_learner_connections
  for select using (auth.uid() = tutor_user_id or auth.uid() = learner_user_id or public.is_admin());
create policy "Tutors create invitations" on public.tutor_learner_connections
  for insert with check (auth.uid() = tutor_user_id or public.is_admin());
create policy "Participants update connections" on public.tutor_learner_connections
  for update using (auth.uid() = tutor_user_id or auth.uid() = learner_user_id or public.is_admin());

create policy "Participants view learning records" on public.learning_records
  for select using (auth.uid() = tutor_user_id or auth.uid() = learner_user_id or public.is_admin());
create policy "Tutors manage learning records" on public.learning_records
  for all using (auth.uid() = tutor_user_id or public.is_admin())
  with check (auth.uid() = tutor_user_id or public.is_admin());

-- Examinations (answers hidden from learners — only tutor owner/admin read examinations_questions directly)
create policy "Participants view examinations" on public.examinations
  for select using (auth.uid() = tutor_user_id or auth.uid() = learner_user_id or public.is_admin());
create policy "Tutors manage examinations" on public.examinations
  for all using (auth.uid() = tutor_user_id or public.is_admin())
  with check (auth.uid() = tutor_user_id or public.is_admin());

create policy "Tutors and admin access exam answer keys" on public.examinations_questions
  for all using (
    public.is_admin() or exists (
      select 1 from public.examinations e
      where e.id = examination_id and e.tutor_user_id = auth.uid()
    )
  )
  with check (
    public.is_admin() or exists (
      select 1 from public.examinations e
      where e.id = examination_id and e.tutor_user_id = auth.uid()
    )
  );

create policy "Participants view exam attempts" on public.examination_attempts
  for select using (
    auth.uid() = learner_user_id or public.is_admin() or exists (
      select 1 from public.examinations e
      where e.id = examination_id and e.tutor_user_id = auth.uid()
    )
  );
create policy "Learners record own attempts or admin" on public.examination_attempts
  for insert with check (auth.uid() = learner_user_id or public.is_admin());

-- Certificates (publicly verifiable by certificate number)
create policy "Public read certificates" on public.certificates
  for select using (true);
create policy "Tutors issue own certificates or admin" on public.certificates
  for insert with check (auth.uid() = tutor_user_id or public.is_admin());
create policy "Admin update certificates" on public.certificates
  for update using (public.is_admin()) with check (public.is_admin());

-- Notifications
create policy "Users view own notifications" on public.notifications
  for select using (auth.uid() = user_id or public.is_admin());
create policy "Users mark own notifications read" on public.notifications
  for update using (auth.uid() = user_id or public.is_admin());
create policy "Admin insert notifications" on public.notifications
  for insert with check (public.is_admin());

-- Reports (anyone authenticated may submit; only admin reads/manages)
create policy "Users submit reports" on public.reports
  for insert with check (reporter_user_id is null or auth.uid() = reporter_user_id);
create policy "Admin manage reports" on public.reports
  for all using (public.is_admin()) with check (public.is_admin());

-- Audit logs (strictly admin only)
create policy "Admin read audit logs" on public.audit_logs
  for select using (public.is_admin());
create policy "Admin insert audit logs" on public.audit_logs
  for insert with check (public.is_admin());
