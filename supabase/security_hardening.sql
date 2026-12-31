-- MATGRI security hardening
-- Run after schema.sql and lifetime_plans.sql.
-- Keeps published storefronts public while hiding internal store columns
-- and prevents clients from listing every object in the public assets bucket.

-- 1) The base stores table is private to its owner for client-side reads.
drop policy if exists "public read published stores" on public.stores;
drop policy if exists "public read published paid stores" on public.stores;
drop policy if exists "owners read own store" on public.stores;

create policy "owners read own store"
on public.stores
for select
to authenticated
using ((select auth.uid()) = owner_id);

revoke all on table public.stores from anon;
-- Authenticated owners retain the existing table grants; RLS limits them to
-- their own store. The public view below is the only public store read surface.

-- 2) Expose only storefront-safe fields for published stores.
create or replace view public.public_stores
with (security_invoker = false, security_barrier = true)
as
select
  id,
  name,
  slug,
  description,
  logo_url,
  primary_color,
  whatsapp,
  opening_hours,
  delivery_areas
from public.stores
where is_published = true;

revoke all on table public.public_stores from public;
grant select on table public.public_stores to anon, authenticated;

-- 3) Keep public product visibility tied to the safe public store view.
drop policy if exists "public read products of published stores" on public.products;
drop policy if exists "public read published paid products" on public.products;

create policy "public read products of published stores"
on public.products
for select
to anon, authenticated
using (
  is_available = true
  and exists (
    select 1
    from public.public_stores s
    where s.id = products.store_id
  )
);

-- 4) The bucket remains public so product image URLs keep working on storefronts,
-- but clients can only list/read object metadata in their own user folder.
drop policy if exists "read store assets" on storage.objects;
drop policy if exists "store owners read own assets" on storage.objects;

create policy "store owners read own assets"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'store-assets'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
