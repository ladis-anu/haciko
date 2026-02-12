-- Phase 2.2: operational reporting for color normalization quality.

-- Coverage overview for raw `color` -> canonical `color_codes` mapping.
CREATE OR REPLACE VIEW public.animal_color_mapping_stats_v AS
WITH base AS (
  SELECT
    COUNT(*) FILTER (WHERE COALESCE(BTRIM(color), '') <> '') AS records_with_color_text,
    COUNT(*) FILTER (
      WHERE COALESCE(BTRIM(color), '') <> ''
        AND COALESCE(array_length(color_codes, 1), 0) > 0
    ) AS mapped_records,
    COUNT(*) FILTER (
      WHERE COALESCE(BTRIM(color), '') <> ''
        AND COALESCE(array_length(color_codes, 1), 0) = 0
    ) AS unmapped_records
  FROM public.animal
)
SELECT
  records_with_color_text,
  mapped_records,
  unmapped_records,
  ROUND(
    CASE
      WHEN records_with_color_text = 0 THEN 0
      ELSE mapped_records::numeric * 100 / records_with_color_text
    END,
    2
  ) AS mapped_percent
FROM base;

-- Top raw free-text values that currently do not map to any canonical color code.
CREATE OR REPLACE VIEW public.animal_unmapped_colors_v AS
SELECT
  LOWER(BTRIM(color)) AS color_text,
  COUNT(*) AS occurrences,
  MIN(created) AS first_seen_at,
  MAX(created) AS last_seen_at
FROM public.animal
WHERE COALESCE(BTRIM(color), '') <> ''
  AND COALESCE(array_length(color_codes, 1), 0) = 0
GROUP BY LOWER(BTRIM(color));

-- Canonical color code usage distribution.
CREATE OR REPLACE VIEW public.animal_color_codes_distribution_v AS
SELECT
  code AS color_code,
  COUNT(*) AS occurrences
FROM public.animal
CROSS JOIN LATERAL UNNEST(COALESCE(color_codes, ARRAY[]::text[])) AS code
GROUP BY code;
