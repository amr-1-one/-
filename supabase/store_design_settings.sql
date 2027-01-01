-- Storefront design palette controlled by the store owner and AI assistant.
alter table public.stores
  add column if not exists design_settings jsonb not null default
  '{"background":"#f6f7f3","header":"#ffffff","card":"#ffffff","text":"#202820","button":"#14231f","button_text":"#ffffff","footer":"#f6f7f3"}'::jsonb;

grant update (design_settings) on public.stores to authenticated;
