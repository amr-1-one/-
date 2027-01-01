-- One-time lifetime activation codes for Matjari.
create extension if not exists pgcrypto;

create table if not exists public.store_activation_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  plan text not null check (plan in ('pro','premium')),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null,
  store_id uuid references public.stores(id) on delete set null,
  revoked_at timestamptz,
  constraint activation_code_use_state check (
    (used_at is null and used_by is null and store_id is null)
    or (used_at is not null and used_by is not null and store_id is not null)
  )
);
create index if not exists store_activation_codes_created_idx
  on public.store_activation_codes(created_at desc);
alter table public.store_activation_codes enable row level security;
revoke all on table public.store_activation_codes from anon, authenticated, public;

create or replace function public.redeem_store_activation_code(p_owner_id uuid, p_code_hash text)
returns table(store_id uuid, plan text, max_products integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code public.store_activation_codes%rowtype;
  v_store public.stores%rowtype;
  v_max integer;
begin
  select * into v_code
  from public.store_activation_codes
  where code_hash = p_code_hash
  for update;

  if not found or v_code.used_at is not null or v_code.revoked_at is not null
     or (v_code.expires_at is not null and v_code.expires_at <= now()) then
    raise exception 'كود التفعيل غير صالح أو مستخدم أو منتهي الصلاحية.';
  end if;

  select * into v_store
  from public.stores
  where owner_id = p_owner_id
  for update;

  if not found then
    raise exception 'أنشئ متجرك واحفظ بياناته أولاً ثم استخدم كود التفعيل.';
  end if;

  if v_store.is_paid and v_store.plan = 'premium' then
    raise exception 'متجرك مشترك بالفعل في Premium.';
  end if;

  if v_store.is_paid and v_store.plan = 'pro' and v_code.plan = 'pro' then
    raise exception 'متجرك مشترك بالفعل في Pro.';
  end if;

  v_max := case when v_code.plan = 'premium' then 200 else 50 end;

  update public.stores
  set is_paid = true,
      paid_at = coalesce(paid_at, now()),
      plan = v_code.plan,
      max_products = v_max,
      is_published = true
  where id = v_store.id;

  update public.store_activation_codes
  set used_at = now(), used_by = p_owner_id, store_id = v_store.id
  where id = v_code.id;

  return query select v_store.id, v_code.plan, v_max;
end;
$$;

revoke all on function public.redeem_store_activation_code(uuid,text) from public, anon, authenticated;
grant execute on function public.redeem_store_activation_code(uuid,text) to service_role;
