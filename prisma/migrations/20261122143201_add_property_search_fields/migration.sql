ALTER TABLE public.properties
  ADD COLUMN starting_price INTEGER,
  ADD COLUMN owner_whatsapp TEXT,
  ADD CONSTRAINT properties_starting_price_nonnegative_check
    CHECK (starting_price IS NULL OR starting_price >= 0),
  ADD CONSTRAINT properties_owner_whatsapp_format_check
    CHECK (owner_whatsapp IS NULL OR owner_whatsapp ~ '^[0-9]{8,15}$');
