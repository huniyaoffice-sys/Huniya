BEGIN;

CREATE TABLE public.facilities (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'properties',
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT facilities_pkey PRIMARY KEY (id)
);

CREATE TABLE public.property_facilities (
  property_id UUID NOT NULL,
  facility_id UUID NOT NULL,
  created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT property_facilities_pkey PRIMARY KEY (property_id, facility_id),
  CONSTRAINT property_facilities_property_id_fkey
    FOREIGN KEY (property_id) REFERENCES public.properties(id)
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT property_facilities_facility_id_fkey
    FOREIGN KEY (facility_id) REFERENCES public.facilities(id)
    ON DELETE RESTRICT ON UPDATE NO ACTION
);

CREATE INDEX facilities_is_active_idx ON public.facilities(is_active);
CREATE INDEX property_facilities_facility_id_idx
  ON public.property_facilities(facility_id);

ALTER TABLE public.properties
  DROP CONSTRAINT IF EXISTS properties_property_type_check;

ALTER TABLE public.properties
  ADD CONSTRAINT properties_property_type_check
  CHECK (property_type IS NULL OR property_type IN ('Male', 'Female', 'Mixed', 'Texas'));

ALTER TABLE public.facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_facilities ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.facilities, public.property_facilities
  FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.facilities, public.property_facilities
  TO postgres, service_role;

COMMIT;
