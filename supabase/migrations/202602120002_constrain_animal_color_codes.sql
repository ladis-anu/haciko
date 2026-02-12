-- Phase 2.1: data quality guardrails for normalized color codes.
-- Keep this allow-list in sync with `ANIMAL_COLOR_KEYS` in `lib/animal-colors.ts`.

-- 1) Normalize existing data to allowed values only.
UPDATE public.animal AS a
SET color_codes = normalized.codes
FROM (
  SELECT
    id,
    NULLIF(
      ARRAY(
        SELECT code
        FROM UNNEST(COALESCE(color_codes, ARRAY[]::text[])) AS code
        WHERE code = ANY (
          ARRAY[
            'black',
            'white',
            'brown',
            'gray',
            'ginger',
            'golden',
            'cream',
            'beige',
            'tan',
            'red',
            'blue'
          ]::text[]
        )
      ),
      ARRAY[]::text[]
    ) AS codes
  FROM public.animal
) AS normalized
WHERE a.id = normalized.id
  AND a.color_codes IS DISTINCT FROM normalized.codes;

-- 2) Enforce valid values and array shape for future writes.
ALTER TABLE public.animal
  DROP CONSTRAINT IF EXISTS animal_color_codes_allowed_chk;

ALTER TABLE public.animal
  ADD CONSTRAINT animal_color_codes_allowed_chk
  CHECK (
    color_codes IS NULL
    OR (
      array_length(color_codes, 1) > 0
      AND array_position(color_codes, NULL) IS NULL
      AND color_codes <@ ARRAY[
        'black',
        'white',
        'brown',
        'gray',
        'ginger',
        'golden',
        'cream',
        'beige',
        'tan',
        'red',
        'blue'
      ]::text[]
    )
  );
