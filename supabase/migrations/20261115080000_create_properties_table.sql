create schema if not exists extensions;

create extension if not exists postgis with schema extensions;

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  name text not null,
  description text,
  property_type text,
  property_category text,
  province text,
  city text,
  district text,
  subdistrict text,
  postal_code text,
  full_address text,
  location extensions.geography(Point, 4326),
  listing_status text not null default 'Draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint properties_code_unique unique (code),
  constraint properties_code_not_empty check (btrim(code) <> ''),
  constraint properties_name_not_empty check (btrim(name) <> ''),
  constraint properties_property_type_check
    check (property_type is null or property_type in ('Male', 'Female', 'Mixed')),
  constraint properties_property_category_check
    check (property_category is null or property_category in ('Exclusive', 'Standard')),
  constraint properties_listing_status_check
    check (listing_status in ('Draft', 'Published'))
);

comment on column public.properties.location is
  'Optional WGS84 point. Build from coordinates with ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::extensions.geography.';

create index properties_listing_status_idx
  on public.properties (listing_status);

create index properties_city_idx
  on public.properties (city);

create index properties_created_at_idx
  on public.properties (created_at desc);

create index properties_location_gist_idx
  on public.properties using gist (location);

create function public.set_properties_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger properties_set_updated_at
before update on public.properties
for each row
execute function public.set_properties_updated_at();

alter table public.properties enable row level security;

-- Intentionally no policies yet: RLS denies all access until policies are designed.
