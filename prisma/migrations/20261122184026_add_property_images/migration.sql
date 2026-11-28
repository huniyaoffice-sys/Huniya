CREATE TABLE public.property_images (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    property_id UUID NOT NULL,
    url TEXT NOT NULL,
    storage_key TEXT NOT NULL,
    position INTEGER NOT NULL,
    is_cover BOOLEAN NOT NULL DEFAULT false,
    category TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    file_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size INTEGER NOT NULL,
    created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT property_images_pkey PRIMARY KEY (id),
    CONSTRAINT property_images_category_check CHECK (
        category IN (
            'EXTERIOR',
            'BEDROOM',
            'BATHROOM',
            'KITCHEN',
            'PARKING',
            'COMMON_AREA',
            'FACILITIES',
            'OTHER'
        )
    ),
    CONSTRAINT property_images_mime_type_check CHECK (
        mime_type IN ('image/jpeg', 'image/png', 'image/webp')
    ),
    CONSTRAINT property_images_size_check CHECK (size BETWEEN 1 AND 5242880),
    CONSTRAINT property_images_position_check CHECK (position >= 0),
    CONSTRAINT property_images_caption_length_check CHECK (char_length(caption) <= 200),
    CONSTRAINT property_images_file_name_length_check CHECK (
        char_length(file_name) BETWEEN 1 AND 255
    ),
    CONSTRAINT property_images_storage_key_check CHECK (
        storage_key ~ '^properties/[0-9a-fA-F-]{36}/[0-9a-fA-F-]{36}\.(jpg|png|webp)$'
    )
);

ALTER TABLE public.property_images
    ADD CONSTRAINT property_images_property_id_fkey
    FOREIGN KEY (property_id)
    REFERENCES public.properties(id)
    ON DELETE CASCADE
    ON UPDATE NO ACTION;

CREATE UNIQUE INDEX property_images_storage_key_unique
    ON public.property_images (storage_key);

CREATE INDEX property_images_property_id_position_idx
    ON public.property_images (property_id, position);

CREATE UNIQUE INDEX property_images_one_cover_per_property_idx
    ON public.property_images (property_id)
    WHERE is_cover = true;

ALTER TABLE public.property_images ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.property_images FROM anon, authenticated;
