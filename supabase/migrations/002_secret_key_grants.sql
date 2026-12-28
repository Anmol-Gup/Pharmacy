-- Hosted projects no longer grant table access automatically, so the setup scripts
-- (secret key, service_role) need it spelled out.
grant select, insert, update, delete
  on public.pharmacies, public.medicines, public.medicine_prices, public.stock_updates
  to service_role;
