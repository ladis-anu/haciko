-- Phase 2: normalized animal colors for faster, language-agnostic filtering.

ALTER TABLE public.animal
ADD COLUMN IF NOT EXISTS color_codes text[];

-- Backfill color_codes from existing free-text `color` values.
UPDATE public.animal
SET color_codes =
  CASE
    WHEN COALESCE(BTRIM(color), '') = '' THEN NULL
    ELSE NULLIF(
      ARRAY_REMOVE(
        ARRAY[
          CASE WHEN color ILIKE ANY (ARRAY['%black%', '%čern%', '%cern%']) THEN 'black' END,
          CASE WHEN color ILIKE ANY (ARRAY['%white%', '%bíl%', '%bil%']) THEN 'white' END,
          CASE WHEN color ILIKE ANY (ARRAY['%brown%', '%hněd%', '%hned%']) THEN 'brown' END,
          CASE WHEN color ILIKE ANY (ARRAY['%gray%', '%grey%', '%šed%', '%sed%']) THEN 'gray' END,
          CASE WHEN color ILIKE ANY (ARRAY['%ginger%', '%orange%', '%rez%', '%ryz%']) THEN 'ginger' END,
          CASE WHEN color ILIKE ANY (ARRAY['%golden%', '%gold%', '%zlat%']) THEN 'golden' END,
          CASE WHEN color ILIKE ANY (ARRAY['%cream%', '%krém%', '%krem%']) THEN 'cream' END,
          CASE WHEN color ILIKE ANY (ARRAY['%beige%', '%béž%', '%bez%']) THEN 'beige' END,
          CASE WHEN color ILIKE ANY (ARRAY['%tan%', '%plav%', '%písk%', '%pisk%']) THEN 'tan' END,
          CASE WHEN color ILIKE ANY (ARRAY['%red%', '%červ%', '%cerv%']) THEN 'red' END,
          CASE WHEN color ILIKE ANY (ARRAY['%blue%', '%modr%']) THEN 'blue' END
        ]::text[],
        NULL
      ),
      ARRAY[]::text[]
    )
  END
WHERE color_codes IS NULL;

CREATE INDEX IF NOT EXISTS animal_color_codes_gin_idx ON public.animal USING gin (color_codes);
