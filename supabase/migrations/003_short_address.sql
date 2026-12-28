-- Pharmacy pages live at /<slug>. Shorten the demo address without touching its data.
update public.pharmacies set slug = 'sharma' where slug = 'sharma-medical-store' and is_demo;

-- These addresses belong to the app itself.
alter table public.pharmacies add constraint pharmacies_slug_not_reserved
  check (slug not in ('admin', 'pharmacy', 'supabase', 'assets'));
