-- Run this once in the Matgari Supabase project's SQL Editor.
-- Ten total successful opens of a shareable unpaid-store preview link.
alter table public.stores
  add column if not exists preview_token uuid not null default gen_random_uuid(),
  add column if not exists preview_visits integer not null default 0
    check (preview_visits between 0 and 10);

create unique index if not exists stores_preview_token_uidx
  on public.stores(preview_token);

create or replace function public.consume_store_preview(p_slug text, p_token uuid)
returns table(store_id uuid, visit_count integer)
language sql
security definer
set search_path = public
as $$
  update public.stores s
     set preview_visits = s.preview_visits + 1
   where s.slug = p_slug
     and s.preview_token = p_token
     and s.is_paid = false
     and s.preview_visits < 10
  returning s.id, s.preview_visits;
$$;

revoke all on function public.consume_store_preview(text, uuid) from public, anon, authenticated;
grant execute on function public.consume_store_preview(text, uuid) to service_role;
