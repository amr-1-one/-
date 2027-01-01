-- Matjari MVP: run once in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null default 'متجري',
  slug text not null unique,
  description text not null default '',
  logo_url text,
  primary_color text not null default '#14231f',
  design_settings jsonb not null default '{"background":"#f6f7f3","header":"#ffffff","card":"#ffffff","text":"#202820","button":"#14231f","button_text":"#ffffff","footer":"#f6f7f3"}'::jsonb,
  whatsapp text not null default '',
  opening_hours text not null default '',
  delivery_areas text[] not null default '{}',
  is_paid boolean not null default false,
  paid_at timestamptz,
  payment_ref text unique,
  max_products integer not null default 7 check (max_products in (7,50,200)),
  plan text not null default 'free' check (plan in ('free','pro','premium')),
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null,
  description text not null default '',
  price numeric(12,2) not null check (price >= 0),
  image_url text,
  category text not null default 'عام',
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists products_store_sort_idx on public.products(store_id,sort_order,created_at);
create index if not exists stores_slug_published_idx on public.stores(slug) where is_paid and is_published;

-- Serialize inserts per store to prevent simultaneous requests exceeding the quota.
create or replace function public.enforce_store_product_limit()
returns trigger language plpgsql set search_path = '' as $$
declare product_limit integer; current_count integer;
begin
  if tg_op = 'UPDATE' and old.store_id = new.store_id then return new; end if;
  select case when s.is_paid then s.max_products else 7 end into product_limit from public.stores s where s.id = new.store_id for update;
  if product_limit is null then raise exception 'المتجر غير موجود'; end if;
  select count(*) into current_count from public.products p where p.store_id = new.store_id;
  if current_count >= product_limit then raise exception 'وصلت إلى الحد الأقصى لمنتجات باقتك (%).', product_limit; end if;
  return new;
end; $$;
drop trigger if exists products_limit_before_write on public.products;
create trigger products_limit_before_write before insert or update of store_id on public.products
for each row execute function public.enforce_store_product_limit();

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;
drop trigger if exists stores_touch_updated_at on public.stores;
create trigger stores_touch_updated_at before update on public.stores for each row execute function public.touch_updated_at();
drop trigger if exists products_touch_updated_at on public.products;
create trigger products_touch_updated_at before update on public.products for each row execute function public.touch_updated_at();

alter table public.stores enable row level security;
alter table public.products enable row level security;
create policy "owners read own store" on public.stores for select to authenticated using ((select auth.uid()) = owner_id);
create policy "public read published stores" on public.stores for select to anon,authenticated using (is_published = true);
create policy "owners create own unpaid store" on public.stores for insert to authenticated
with check ((select auth.uid()) = owner_id and is_paid = false and paid_at is null and payment_ref is null and is_published = false and max_products = 7 and plan = 'free');
create policy "owners update own store settings" on public.stores for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

-- Critical: client roles cannot change is_paid, paid_at, payment_ref, max_products, or plan.
revoke all on public.stores from anon,authenticated;
grant select on public.stores to anon,authenticated;
grant insert (owner_id,name,slug,description,logo_url,primary_color,whatsapp,opening_hours,delivery_areas) on public.stores to authenticated;
grant update (name,slug,description,logo_url,primary_color,design_settings,whatsapp,opening_hours,delivery_areas,is_published) on public.stores to authenticated;

create policy "owners manage their products" on public.products for all to authenticated
using (exists(select 1 from public.stores s where s.id = store_id and s.owner_id = (select auth.uid())))
with check (exists(select 1 from public.stores s where s.id = store_id and s.owner_id = (select auth.uid())));
create policy "public read products of published stores" on public.products for select to anon,authenticated
using (is_available = true and exists(select 1 from public.stores s where s.id = store_id and s.is_published = true));

-- Assets are public URLs; object names use UUIDs. Product/store rows remain protected by RLS.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('store-assets','store-assets',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
create policy "store owners upload assets" on storage.objects for insert to authenticated
with check(bucket_id='store-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "store owners update assets" on storage.objects for update to authenticated
using(bucket_id='store-assets' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check(bucket_id='store-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "store owners delete assets" on storage.objects for delete to authenticated
using(bucket_id='store-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "read store assets" on storage.objects for select to anon,authenticated using(bucket_id='store-assets');

-- Payment status and plan fields are written only by the verified server-side payment webhook.
