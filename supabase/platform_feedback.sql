-- User feedback for the Matgari platform (not individual storefront reviews).
create table if not exists public.platform_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text not null default 'مستخدم متجري',
  rating smallint not null check (rating between 1 and 5),
  message text not null check (char_length(btrim(message)) between 10 and 1000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists platform_feedback_public_idx
  on public.platform_feedback (created_at desc) where status = 'approved';

alter table public.platform_feedback enable row level security;

drop policy if exists "Anyone can read approved platform feedback" on public.platform_feedback;
drop policy if exists "Users can read their own platform feedback" on public.platform_feedback;
create policy "Users can read their own platform feedback"
  on public.platform_feedback for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Authenticated users submit their own feedback" on public.platform_feedback;
create policy "Authenticated users submit their own feedback"
  on public.platform_feedback for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and status = 'pending'
    and char_length(btrim(display_name)) between 1 and 40
    and char_length(btrim(message)) between 10 and 1000
  );

drop policy if exists "Users can edit their own pending feedback" on public.platform_feedback;
create policy "Users can edit their own pending feedback"
  on public.platform_feedback for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and status = 'pending'
    and char_length(btrim(display_name)) between 1 and 40
    and char_length(btrim(message)) between 10 and 1000
  );

revoke all on public.platform_feedback from anon, authenticated;
grant select on public.platform_feedback to authenticated;
grant insert (user_id, display_name, rating, message, status) on public.platform_feedback to authenticated;
grant update (display_name, rating, message, status) on public.platform_feedback to authenticated;

-- Admin moderation is performed from the trusted Supabase dashboard/service role.
-- Never grant anonymous users permission to approve, reject, or delete feedback.

-- Public-safe projection: never expose account UUIDs or moderation status.
create or replace view public.public_platform_feedback
with (security_invoker = false, security_barrier = true)
as
select id, display_name, rating, message, created_at
from public.platform_feedback
where status = 'approved';

revoke all on table public.public_platform_feedback from public;
grant select on table public.public_platform_feedback to anon, authenticated;
