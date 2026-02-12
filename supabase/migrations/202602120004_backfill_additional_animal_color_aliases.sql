-- Phase 2.3: backfill additional EN/CS color aliases for currently unmapped rows.
-- This keeps canonical values in `color_codes` while leaving raw `color` text intact.

WITH candidates AS (
  SELECT
    id,
    CONCAT(
      ' ',
      REGEXP_REPLACE(
        TRANSLATE(
          LOWER(COALESCE(color, '')),
          'áäčďéěëíĺľňóôöřŕšťúůüýž',
          'aacdeeeillnooorrstuuuyz'
        ),
        '[^a-z0-9]+',
        ' ',
        'g'
      ),
      ' '
    ) AS normalized_color
  FROM public.animal
  WHERE COALESCE(BTRIM(color), '') <> ''
    AND COALESCE(array_length(color_codes, 1), 0) = 0
),
mapped AS (
  SELECT
    id,
    NULLIF(
      ARRAY_REMOVE(
        ARRAY[
          CASE WHEN normalized_color ~ ' (black|ebony|jet|cern[a-z0-9]*) ' THEN 'black' END,
          CASE WHEN normalized_color ~ ' (white|ivory|bil[a-z0-9]*) ' THEN 'white' END,
          CASE WHEN normalized_color ~ ' (brown|hned[a-z0-9]*|choco[a-z0-9]*|chestnut|sable) ' THEN 'brown' END,
          CASE WHEN normalized_color ~ ' (gray|grey|sed[a-z0-9]*|silver|charcoal) ' THEN 'gray' END,
          CASE WHEN normalized_color ~ ' (ginger|orange|rez[a-z0-9]*|ryz[a-z0-9]*|apricot) ' THEN 'ginger' END,
          CASE WHEN normalized_color ~ ' (golden|gold|zlat[a-z0-9]*|blond[a-z0-9]*) ' THEN 'golden' END,
          CASE WHEN normalized_color ~ ' (cream|krem[a-z0-9]*) ' THEN 'cream' END,
          CASE WHEN normalized_color ~ ' (beige|bez[a-z0-9]*) ' THEN 'beige' END,
          CASE WHEN normalized_color ~ ' (tan|fawn|plav[a-z0-9]*|pisk[a-z0-9]*) ' THEN 'tan' END,
          CASE WHEN normalized_color ~ ' (red|cerv[a-z0-9]*|mahogany) ' THEN 'red' END,
          CASE WHEN normalized_color ~ ' (blue|modr[a-z0-9]*) ' THEN 'blue' END
        ]::text[],
        NULL
      ),
      ARRAY[]::text[]
    ) AS next_color_codes
  FROM candidates
)
UPDATE public.animal AS a
SET color_codes = mapped.next_color_codes
FROM mapped
WHERE a.id = mapped.id
  AND mapped.next_color_codes IS NOT NULL;
