-- One-hour shareable preview links for unpaid Matgari stores.
alter table public.stores
  add column if not exists preview_token uuid not null default gen_random_uuid(),
  add column if not exists preview_expires_at timestamptz;

create unique index if not exists stores_preview_token_uidx
  on public.stores(preview_token);

-- The store owner can create or renew a link. Each call invalidates the previous link.
create or replace function public.create_store_preview(p_store_id uuid)
returns table(preview_token uuid, preview_expires_at timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  return query
  update public.stores s
     set preview_token = gen_random_uuid(),
         preview_expires_at = now() + interval '1 hour'
   where s.id = p_store_id
     and s.owner_id = auth.uid()
     and s.is_paid = false
  returning s.preview_token, s.preview_expires_at;
end;
$$;

revoke all on function public.create_store_preview(uuid) from public, anon;
grant execute on function public.create_store_preview(uuid) to authenticated;
