-- The shared-login demo is replaced by a demo that runs in the visitor's browser.
select cron.unschedule('reset-public-demo');
drop trigger guard_demo_login on auth.users;
drop trigger guard_demo_page on public.pharmacies;
drop trigger guard_demo_size on public.medicines;
create or replace function public.owns_folder(folder text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select 1 from public.pharmacies where id::text = folder and owner_id = auth.uid())
$$;
drop function public.guard_demo_login(), public.guard_demo_page(), public.guard_demo_size(),
  public.set_public_demo(text, boolean), public.reset_public_demo(), public.is_public_demo();
drop table public.public_demo;

alter table public.pharmacies drop constraint pharmacies_slug_not_reserved;
alter table public.pharmacies add constraint pharmacies_slug_not_reserved
  check (slug not in ('admin', 'demo', 'pharmacy', 'supabase', 'assets'));
