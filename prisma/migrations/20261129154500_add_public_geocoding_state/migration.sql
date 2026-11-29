CREATE TABLE public.public_geocoding_rate_limits (
    ip_hash CHAR(64) NOT NULL,
    window_started_at TIMESTAMPTZ(6) NOT NULL,
    request_count INTEGER NOT NULL,
    CONSTRAINT public_geocoding_rate_limits_pkey PRIMARY KEY (ip_hash),
    CONSTRAINT public_geocoding_rate_limits_count_check
        CHECK (request_count > 0)
);

CREATE INDEX public_geocoding_rate_limits_window_started_at_idx
    ON public.public_geocoding_rate_limits (window_started_at);

CREATE TABLE public.public_geocoding_cache (
    query_hash CHAR(64) NOT NULL,
    suggestions JSONB NOT NULL,
    expires_at TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT public_geocoding_cache_pkey PRIMARY KEY (query_hash),
    CONSTRAINT public_geocoding_cache_suggestions_array_check
        CHECK (jsonb_typeof(suggestions) = 'array')
);

CREATE INDEX public_geocoding_cache_expires_at_idx
    ON public.public_geocoding_cache (expires_at);

ALTER TABLE public.public_geocoding_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.public_geocoding_cache ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.public_geocoding_rate_limits FROM anon, authenticated;
REVOKE ALL ON TABLE public.public_geocoding_cache FROM anon, authenticated;
