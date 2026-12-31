-- Matgari plans: free (7), Pro (50), Premium (200), one-time payment only.
-- Safe migration: preserve all stores, products, owners, and payment history.
alter table public.stores drop constraint if exists stores_max_products_check;
alter table public.stores drop constraint if exists stores_plan_check;

update public.stores
set plan = case
  when plan = 'plus' then 'premium'
  when plan = 'basic' then case when is_paid then 'pro' else 'free' end
  else plan
end,
max_products = case
  when is_paid and (plan = 'plus' or plan = 'premium') then 200
  when is_paid then 50
  else 7
end;

alter table public.stores
  alter column max_products set default 7,
  alter column plan set default 'free';

alter table public.stores
  add constraint stores_max_products_check check (max_products in (7,50,200)),
  add constraint stores_plan_check check (plan in ('free','pro','premium'));

-- Public visibility is controlled by is_published, not by payment status.
drop policy if exists "public read published paid stores" on public.stores;
drop policy if exists "public read published stores" on public.stores;
create policy "public read published stores" on public.stores
for select to anon, authenticated using (is_published = true);

drop policy if exists "public read products of published paid stores" on public.products;
drop policy if exists "public read products of published stores" on public.products;
create policy "public read products of published stores" on public.products
for select to anon, authenticated
using (is_available = true and exists (
  select 1 from public.stores s
  where s.id = store_id and s.is_published = true
));

-- Enforce limits in the database, including simultaneous inserts.
create or replace function public.enforce_store_product_limit()
returns trigger language plpgsql set search_path = '' as $$
declare product_limit integer; current_count integer;
begin
  if tg_op = 'UPDATE' and old.store_id = new.store_id then return new; end if;
  select case when s.is_paid then s.max_products else 7 end
    into product_limit from public.stores s where s.id = new.store_id for update;
  if product_limit is null then raise exception 'المتجر غير موجود'; end if;
  select count(*) into current_count from public.products p where p.store_id = new.store_id;
  if current_count >= product_limit then
    raise exception 'وصلت إلى الحد الأقصى لمنتجات باقتك (%).', product_limit;
  end if;
  return new;
end; $$;

-- Existing unpaid stores become public-capable; no products or accounts are deleted.
