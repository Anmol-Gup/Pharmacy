-- A demo account whose login is public. Nothing here applies until
-- set_public_demo() switches it on for a demo pharmacy.
create table public.public_demo (
  pharmacy_id uuid primary key references public.pharmacies(id) on delete cascade,
  owner_id uuid not null,
  snapshot jsonb not null
);
alter table public.public_demo enable row level security;
revoke all on public.public_demo from anon, authenticated;
grant select on public.public_demo to service_role;

-- Switching on saves the current data as the state to restore every hour.
create function public.set_public_demo(page text, enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
declare ph public.pharmacies%rowtype;
begin
  select * into ph from public.pharmacies where slug = page and is_demo for update;
  if not found then raise exception 'No demo pharmacy at that address.'; end if;
  delete from public.public_demo where pharmacy_id = ph.id;
  if not enabled then return; end if;
  if not ph.published then raise exception 'Publish the demo page first.'; end if;
  insert into public.public_demo values (ph.id, ph.owner_id, jsonb_build_object(
    'pharmacy', to_jsonb(ph),
    'medicines', (select coalesce(jsonb_agg(to_jsonb(m)), '[]') from public.medicines m where m.pharmacy_id = ph.id),
    'prices', (select coalesce(jsonb_agg(to_jsonb(p)), '[]') from public.medicine_prices p where p.pharmacy_id = ph.id)));
end $$;

create function public.reset_public_demo() returns void
language plpgsql security definer set search_path='' as $$
declare d public.public_demo%rowtype; s public.pharmacies%rowtype;
begin
  for d in select * from public.public_demo loop
    perform 1 from public.pharmacies where id = d.pharmacy_id for update;
    s := jsonb_populate_record(null::public.pharmacies, d.snapshot->'pharmacy');
    delete from public.medicines where pharmacy_id = d.pharmacy_id;
    insert into public.medicines select * from jsonb_populate_recordset(null::public.medicines, d.snapshot->'medicines');
    insert into public.medicine_prices select * from jsonb_populate_recordset(null::public.medicine_prices, d.snapshot->'prices');
    update public.pharmacies set name = s.name, licence_holder = s.licence_holder, address = s.address,
      phone = s.phone, opening_hours = s.opening_hours, drug_licences = s.drug_licences,
      pharmacist_name = s.pharmacist_name, pharmacist_reg_no = s.pharmacist_reg_no,
      pharmacist_photo_path = s.pharmacist_photo_path, extra_fields = s.extra_fields,
      hospital_mode = s.hospital_mode, published = true, stock_updated_at = now()
    where id = d.pharmacy_id;
    delete from public.stock_updates where pharmacy_id = d.pharmacy_id;
    insert into public.stock_updates (pharmacy_id, source, note) values (d.pharmacy_id, 'confirm', 'Demo data restored');
  end loop;
end $$;

-- Lets the dashboard explain what is switched off.
create function public.is_public_demo() returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select 1 from public.public_demo where owner_id = auth.uid())
$$;

revoke execute on function public.set_public_demo(text, boolean), public.reset_public_demo(), public.is_public_demo()
  from public, anon, authenticated;
grant execute on function public.set_public_demo(text, boolean), public.reset_public_demo() to service_role;
grant execute on function public.is_public_demo() to authenticated;

-- Guard: nobody can lock other visitors out of the shared account.
create function public.guard_demo_login() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists (select 1 from public.public_demo where owner_id = old.id) then
    raise exception 'The shared demo login cannot be changed.';
  end if;
  return new;
end $$;
create trigger guard_demo_login before update of email, encrypted_password, phone, email_change, phone_change
  on auth.users for each row
  when ((old.email, old.encrypted_password, old.phone, old.email_change, old.phone_change)
    is distinct from (new.email, new.encrypted_password, new.phone, new.email_change, new.phone_change))
  execute function public.guard_demo_login();

-- Guard: no uploading or deleting photo files.
create or replace function public.owns_folder(folder text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select 1 from public.pharmacies p where p.id::text = folder and p.owner_id = auth.uid()
    and not exists (select 1 from public.public_demo d where d.pharmacy_id = p.id))
$$;

-- Guard: the page stays published and keeps its photograph.
create function public.guard_demo_page() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is not null and exists (select 1 from public.public_demo where pharmacy_id = old.id) then
    new.published := true;
    new.pharmacist_photo_path := old.pharmacist_photo_path;
  end if;
  return new;
end $$;
create trigger guard_demo_page before update on public.pharmacies
  for each row execute function public.guard_demo_page();

-- Guard: a visitor cannot flood the list.
create function public.guard_demo_size() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists (select 1 from public.public_demo where pharmacy_id = new.pharmacy_id)
    and (select count(*) from public.medicines where pharmacy_id = new.pharmacy_id) >= 50 then
    raise exception 'The shared demo holds at most 50 medicines.';
  end if;
  return new;
end $$;
create trigger guard_demo_size before insert on public.medicines
  for each row execute function public.guard_demo_size();

create extension if not exists pg_cron;
select cron.schedule('reset-public-demo', '0 * * * *', 'select public.reset_public_demo()');
