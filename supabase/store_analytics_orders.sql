-- MATGRI: privacy-conscious storefront analytics and WhatsApp order tracking.
-- Run once in Supabase SQL Editor after the existing schema/security migrations.

create table if not exists public.storefront_events (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  event_type text not null check (event_type in ('visit','share','order_sent')),
  source text not null default 'direct' check (length(source) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists storefront_events_store_created_idx
  on public.storefront_events(store_id, created_at desc);
alter table public.storefront_events enable row level security;
revoke all on public.storefront_events from anon, authenticated;
grant select on public.storefront_events to authenticated;
drop policy if exists "owners read their store analytics" on public.storefront_events;
create policy "owners read their store analytics"
on public.storefront_events for select to authenticated
using (exists(select 1 from public.stores s where s.id=store_id and s.owner_id=(select auth.uid())));

create table if not exists public.store_orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  items jsonb not null,
  total numeric(12,2) not null check (total >= 0),
  status text not null default 'new' check (status in ('new','confirmed','completed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists store_orders_store_created_idx
  on public.store_orders(store_id, created_at desc);
alter table public.store_orders enable row level security;
revoke all on public.store_orders from anon, authenticated;
grant select on public.store_orders to authenticated;
grant update (status) on public.store_orders to authenticated;
drop policy if exists "owners read their store orders" on public.store_orders;
create policy "owners read their store orders"
on public.store_orders for select to authenticated
using (exists(select 1 from public.stores s where s.id=store_id and s.owner_id=(select auth.uid())));
drop policy if exists "owners update their store order status" on public.store_orders;
create policy "owners update their store order status"
on public.store_orders for update to authenticated
using (exists(select 1 from public.stores s where s.id=store_id and s.owner_id=(select auth.uid())))
with check (exists(select 1 from public.stores s where s.id=store_id and s.owner_id=(select auth.uid())));
drop trigger if exists store_orders_touch_updated_at on public.store_orders;
create trigger store_orders_touch_updated_at before update on public.store_orders
for each row execute function public.touch_updated_at();

-- Anonymous storefront events are aggregated without collecting visitor identity or IP.
create or replace function public.track_store_event(p_slug text, p_event_type text, p_source text default 'direct')
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare v_store_id uuid;
begin
  if p_event_type is null or p_event_type not in ('visit','share') then
    raise exception 'Invalid event type';
  end if;
  select id into v_store_id from public.stores
   where slug=p_slug and is_published=true limit 1;
  if v_store_id is null then return; end if;
  insert into public.storefront_events(store_id,event_type,source)
  values(v_store_id,p_event_type,left(coalesce(nullif(p_source,''),'direct'),80));
end;
$$;
revoke all on function public.track_store_event(text,text,text) from public;
grant execute on function public.track_store_event(text,text,text) to anon, authenticated;

-- Creates an order record before opening WhatsApp. Prices are recalculated server-side.
create or replace function public.create_store_order(p_slug text, p_items jsonb)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_store_id uuid;
  v_order_id uuid;
  v_items jsonb;
  v_total numeric(12,2);
  v_input_count integer;
  v_matched_count integer;
begin
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Invalid order items';
  end if;
  if jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>30 then
    raise exception 'Invalid order items';
  end if;
  select id into v_store_id from public.stores
   where slug=p_slug and is_published=true limit 1;
  if v_store_id is null then raise exception 'Store is not published'; end if;

  select count(*) into v_input_count from jsonb_to_recordset(p_items) as x(id uuid, quantity integer);
  if v_input_count=0 then raise exception 'Empty order'; end if;
  if exists(select 1 from jsonb_to_recordset(p_items) as x(id uuid, quantity integer)
            where x.quantity is null or x.quantity<1 or x.quantity>20 or x.id is null)
     or exists(select 1 from jsonb_to_recordset(p_items) as x(id uuid, quantity integer) group by x.id having sum(x.quantity)>20) then
    raise exception 'Invalid item quantity';
  end if;

  select count(*) into v_matched_count
  from (
    select distinct x.id
    from jsonb_to_recordset(p_items) as x(id uuid, quantity integer)
  ) x
  join public.products p on p.id=x.id and p.store_id=v_store_id and p.is_available=true;
  if v_matched_count <> (select count(distinct x.id) from jsonb_to_recordset(p_items) as x(id uuid, quantity integer)) then
    raise exception 'Some products are unavailable';
  end if;

  select
    jsonb_agg(jsonb_build_object(
      'id',p.id,'name',p.name,'quantity',q.quantity,
      'unit_price',p.price,'line_total',p.price*q.quantity
    ) order by p.sort_order),
    sum(p.price*q.quantity)
  into v_items,v_total
  from (
    select id,sum(quantity)::integer as quantity
    from jsonb_to_recordset(p_items) as x(id uuid, quantity integer)
    group by id
  ) q
  join public.products p on p.id=q.id and p.store_id=v_store_id and p.is_available=true;

  insert into public.store_orders(store_id,items,total)
  values(v_store_id,v_items,v_total)
  returning id into v_order_id;
  insert into public.storefront_events(store_id,event_type,source)
  values(v_store_id,'order_sent','whatsapp');
  return v_order_id;
end;
$$;
revoke all on function public.create_store_order(text,jsonb) from public;
grant execute on function public.create_store_order(text,jsonb) to anon, authenticated;
