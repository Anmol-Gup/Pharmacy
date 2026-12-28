-- Pharmacy transparency demo: schema, row level security, stock RPCs, photo storage.

create function public.valid_licences(v text[]) returns boolean language sql immutable as $$
  select coalesce(cardinality(v) between 1 and 10
    and (select bool_and(x is not null and length(btrim(x)) between 1 and 60) from unnest(v) x), false)
$$;

create function public.valid_extra_fields(v jsonb) returns boolean language sql immutable as $$
  select case when jsonb_typeof(v) <> 'array' then false
    when jsonb_array_length(v) > 10 then false
    else coalesce((select bool_and(
      jsonb_typeof(e->'label') is not distinct from 'string' and length(btrim(e->>'label')) between 1 and 60 and
      jsonb_typeof(e->'value') is not distinct from 'string' and length(btrim(e->>'value')) between 1 and 300)
      from jsonb_array_elements(v) e), true) end
$$;

create table public.pharmacies (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  name text not null check (length(btrim(name)) between 2 and 120),
  licence_holder text not null check (length(btrim(licence_holder)) between 2 and 120),
  address text not null check (length(btrim(address)) between 5 and 300),
  phone text not null check (phone ~ '^\+?[0-9][0-9 -]{6,18}$'),
  opening_hours text not null check (length(btrim(opening_hours)) between 2 and 200),
  drug_licences text[] not null check (public.valid_licences(drug_licences)),
  pharmacist_name text not null default '' check (length(pharmacist_name) <= 120),
  pharmacist_reg_no text not null default '' check (length(pharmacist_reg_no) <= 60),
  pharmacist_photo_path text check (pharmacist_photo_path is null or pharmacist_photo_path like id::text || '/%'),
  extra_fields jsonb not null default '[]' check (public.valid_extra_fields(extra_fields)),
  hospital_mode boolean not null default false,
  published boolean not null default false,
  is_demo boolean not null default false,
  stock_updated_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.medicines (
  id uuid primary key default gen_random_uuid(),
  pharmacy_id uuid not null references public.pharmacies(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  brand text not null check (length(btrim(brand)) between 1 and 120),
  generic_name text not null check (length(btrim(generic_name)) between 1 and 200),
  manufacturer text not null check (length(btrim(manufacturer)) between 1 and 120),
  category text not null check (length(btrim(category)) between 1 and 60),
  available boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (id, pharmacy_id)
);
create unique index medicines_identity on public.medicines
  (pharmacy_id, lower(name), lower(brand), lower(manufacturer));

-- Prices live apart from medicines so RLS can hide them unless hospital mode is on.
create table public.medicine_prices (
  medicine_id uuid primary key,
  pharmacy_id uuid not null,
  ptr numeric(10,2) not null check (ptr >= 0),
  ptc numeric(10,2) not null check (ptc >= 0),
  foreign key (medicine_id, pharmacy_id) references public.medicines(id, pharmacy_id) on delete cascade
);
create index on public.medicine_prices (pharmacy_id);

create table public.stock_updates (
  id bigint generated always as identity primary key,
  pharmacy_id uuid not null references public.pharmacies(id) on delete cascade,
  source text not null check (source in ('add','edit','availability','delete','bulk','confirm')),
  note text not null default '',
  added int not null default 0,
  updated int not null default 0,
  removed int not null default 0,
  created_at timestamptz not null default now()
);
create index on public.stock_updates (pharmacy_id, id desc);

-- Policy helpers. Definer rights so anonymous visitors never need access to owner_id.
create function public.owns_pharmacy(p uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select 1 from public.pharmacies where id = p and owner_id = auth.uid())
$$;
create function public.is_published(p uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select 1 from public.pharmacies where id = p and published)
$$;
create function public.shows_prices(p uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select 1 from public.pharmacies where id = p and published and hospital_mode)
$$;

alter table public.pharmacies enable row level security;
alter table public.medicines enable row level security;
alter table public.medicine_prices enable row level security;
alter table public.stock_updates enable row level security;

revoke all on public.pharmacies, public.medicines, public.medicine_prices, public.stock_updates
  from anon, authenticated;

grant select (id, slug, name, licence_holder, address, phone, opening_hours, drug_licences,
  pharmacist_name, pharmacist_reg_no, pharmacist_photo_path, extra_fields, hospital_mode,
  published, is_demo, stock_updated_at) on public.pharmacies to anon;
grant select on public.pharmacies to authenticated;
-- slug, owner_id, is_demo and stock_updated_at are deliberately not writable.
grant update (name, licence_holder, address, phone, opening_hours, drug_licences, pharmacist_name,
  pharmacist_reg_no, pharmacist_photo_path, extra_fields, hospital_mode, published)
  on public.pharmacies to authenticated;
-- Stock is read-only to clients; every write goes through the functions below.
grant select on public.medicines, public.medicine_prices to anon, authenticated;
grant select on public.stock_updates to authenticated;

create policy "public reads published" on public.pharmacies for select to anon using (published);
create policy "signed in reads published or own" on public.pharmacies for select to authenticated
  using (published or owner_id = (select auth.uid()));
create policy "owner updates own" on public.pharmacies for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "read published stock" on public.medicines for select to anon, authenticated
  using (public.is_published(pharmacy_id) or public.owns_pharmacy(pharmacy_id));
create policy "read hospital prices" on public.medicine_prices for select to anon, authenticated
  using (public.shows_prices(pharmacy_id) or public.owns_pharmacy(pharmacy_id));
create policy "owner reads history" on public.stock_updates for select to authenticated
  using (public.owns_pharmacy(pharmacy_id));

-- The caller's pharmacy, locked so concurrent stock writes serialise.
create function public.lock_my_pharmacy() returns public.pharmacies
language plpgsql security definer set search_path='' as $$
declare ph public.pharmacies%rowtype;
begin
  select * into ph from public.pharmacies where owner_id = auth.uid() for update;
  if not found then raise exception 'No pharmacy is linked to this account.'; end if;
  return ph;
end $$;

create function public.record_stock_update(p uuid, src text, label text, a int, u int, r int)
returns void language sql security definer set search_path='' as $$
  update public.pharmacies set stock_updated_at = now() where id = p;
  insert into public.stock_updates (pharmacy_id, source, note, added, updated, removed)
  values (p, src, label, a, u, r);
$$;

-- Add, edit and bulk upload. All rows succeed or none do. Never deletes.
create function public.save_medicines(items jsonb, src text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  ph public.pharmacies%rowtype;
  item jsonb;
  old public.medicines%rowtype;
  mid uuid;
  v_name text; v_brand text; v_generic text; v_maker text; v_category text;
  v_available boolean; v_ptr numeric; v_ptc numeric;
  changed boolean; price_changed int;
  a int := 0; u int := 0; same int := 0;
begin
  ph := public.lock_my_pharmacy();
  if src is null or src not in ('add','edit','bulk') then raise exception 'Unknown update type.'; end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 2000 then
    raise exception 'Send between 1 and 2000 medicines.';
  end if;
  if src <> 'bulk' and jsonb_array_length(items) <> 1 then raise exception 'Save one medicine at a time.'; end if;

  for item in select value from jsonb_array_elements(items) loop
    v_name := btrim(coalesce(item->>'name',''));
    v_brand := btrim(coalesce(item->>'brand',''));
    v_generic := btrim(coalesce(item->>'generic_name',''));
    v_maker := btrim(coalesce(item->>'manufacturer',''));
    v_category := btrim(coalesce(item->>'category',''));
    v_available := (item->>'available')::boolean;
    v_ptr := (item->>'ptr')::numeric;
    v_ptc := (item->>'ptc')::numeric;
    if v_available is null then raise exception 'Availability is required.'; end if;
    if (v_ptr is null) <> (v_ptc is null) then raise exception 'Enter both PTR and PTC, or neither.'; end if;

    old := null;
    if src = 'edit' then
      select * into old from public.medicines where id = (item->>'id')::uuid and pharmacy_id = ph.id;
      if not found then raise exception 'That medicine no longer exists.'; end if;
    elsif src = 'bulk' then
      select * into old from public.medicines where pharmacy_id = ph.id and lower(name) = lower(v_name)
        and lower(brand) = lower(v_brand) and lower(manufacturer) = lower(v_maker);
    end if;

    if old.id is null then
      if ph.hospital_mode and v_ptr is null then raise exception 'PTR and PTC are required in hospital mode.'; end if;
      insert into public.medicines (pharmacy_id, name, brand, generic_name, manufacturer, category, available)
      values (ph.id, v_name, v_brand, v_generic, v_maker, v_category, v_available) returning id into mid;
      changed := false;
    else
      mid := old.id;
      changed := (old.name, old.brand, old.generic_name, old.manufacturer, old.category, old.available)
        is distinct from (v_name, v_brand, v_generic, v_maker, v_category, v_available);
      if changed then
        update public.medicines set name = v_name, brand = v_brand, generic_name = v_generic,
          manufacturer = v_maker, category = v_category, available = v_available, updated_at = now()
        where id = mid;
      end if;
    end if;

    price_changed := 0;
    if ph.hospital_mode and v_ptr is not null then
      insert into public.medicine_prices as mp (medicine_id, pharmacy_id, ptr, ptc)
      values (mid, ph.id, v_ptr, v_ptc)
      on conflict (medicine_id) do update set ptr = excluded.ptr, ptc = excluded.ptc
      where (mp.ptr, mp.ptc) is distinct from (excluded.ptr, excluded.ptc);
      get diagnostics price_changed = row_count;
    end if;

    if old.id is null then a := a + 1;
    elsif changed or price_changed > 0 then u := u + 1;
    else same := same + 1;
    end if;
  end loop;

  perform public.record_stock_update(ph.id, src,
    case when src = 'bulk' then jsonb_array_length(items) || ' rows uploaded' else v_name end, a, u, 0);
  return jsonb_build_object('added', a, 'updated', u, 'unchanged', same);
end $$;

create function public.set_availability(medicine uuid, is_available boolean) returns void
language plpgsql security definer set search_path='' as $$
declare ph public.pharmacies%rowtype; label text;
begin
  ph := public.lock_my_pharmacy();
  update public.medicines set available = is_available, updated_at = now()
    where id = medicine and pharmacy_id = ph.id returning name into label;
  if not found then raise exception 'That medicine no longer exists.'; end if;
  perform public.record_stock_update(ph.id, 'availability',
    label || case when is_available then ' marked available' else ' marked out of stock' end, 0, 1, 0);
end $$;

create function public.delete_medicine(medicine uuid) returns void
language plpgsql security definer set search_path='' as $$
declare ph public.pharmacies%rowtype; label text;
begin
  ph := public.lock_my_pharmacy();
  delete from public.medicines where id = medicine and pharmacy_id = ph.id returning name into label;
  if not found then raise exception 'That medicine no longer exists.'; end if;
  perform public.record_stock_update(ph.id, 'delete', label, 0, 0, 1);
end $$;

create function public.confirm_stock() returns void
language plpgsql security definer set search_path='' as $$
declare ph public.pharmacies%rowtype;
begin
  ph := public.lock_my_pharmacy();
  perform public.record_stock_update(ph.id, 'confirm', 'Stock checked, no changes', 0, 0, 0);
end $$;

revoke execute on function public.lock_my_pharmacy(), public.record_stock_update(uuid,text,text,int,int,int),
  public.save_medicines(jsonb,text), public.set_availability(uuid,boolean),
  public.delete_medicine(uuid), public.confirm_stock() from public, anon, authenticated;
grant execute on function public.save_medicines(jsonb,text), public.set_availability(uuid,boolean),
  public.delete_medicine(uuid), public.confirm_stock() to authenticated;

-- Pharmacist photographs: public to view, writable only inside the owner's own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pharmacist-photos', 'pharmacist-photos', true, 2097152, array['image/jpeg','image/png','image/webp']);

create function public.owns_folder(folder text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select 1 from public.pharmacies where id::text = folder and owner_id = auth.uid())
$$;

create policy "owner lists own photos" on storage.objects for select to authenticated
  using (bucket_id = 'pharmacist-photos' and public.owns_folder((storage.foldername(name))[1]));
create policy "owner uploads own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'pharmacist-photos' and public.owns_folder((storage.foldername(name))[1]));
create policy "owner removes own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'pharmacist-photos' and public.owns_folder((storage.foldername(name))[1]));
