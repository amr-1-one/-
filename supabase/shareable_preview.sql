-- Secure, shareable one-hour preview links for unpublished MATGRI stores.
-- Run after preview_limit.sql and security_hardening.sql.

create or replace function public.get_store_preview(p_slug text, p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_store public.stores%rowtype;
  v_products jsonb;
begin
  select s.*
    into v_store
    from public.stores s
   where s.slug = p_slug
     and s.preview_token = p_token
     and s.preview_expires_at is not null
     and s.preview_expires_at > now()
   limit 1;

  if not found then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'description', p.description,
        'price', p.price,
        'image_url', p.image_url,
        'category', p.category,
        'is_available', p.is_available
      ) order by p.sort_order
    ),
    '[]'::jsonb
  )
  into v_products
  from public.products p
  where p.store_id = v_store.id
    and p.is_available = true;

  return jsonb_build_object(
    'store', jsonb_build_object(
      'id', v_store.id,
      'name', v_store.name,
      'slug', v_store.slug,
      'description', v_store.description,
      'logo_url', v_store.logo_url,
      'primary_color', v_store.primary_color,
      'design_settings', v_store.design_settings,
      'whatsapp', v_store.whatsapp,
      'opening_hours', v_store.opening_hours,
      'delivery_areas', v_store.delivery_areas
    ),
    'products', v_products
  );
end;
$$;

revoke all on function public.get_store_preview(text, uuid) from public;
grant execute on function public.get_store_preview(text, uuid) to anon, authenticated;
