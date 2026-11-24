-- Reuse follow_artists.country as the user-managed artist type.
-- Safe to run repeatedly.

ALTER TABLE follow_artists ALTER COLUMN country SET DEFAULT 'VPOP';

UPDATE follow_artists
SET country = CASE UPPER(COALESCE(country, ''))
  WHEN 'KR' THEN 'KPOP'
  WHEN 'KOREA' THEN 'KPOP'
  WHEN 'JP' THEN 'JPOP'
  WHEN 'JAPAN' THEN 'JPOP'
  WHEN 'US' THEN 'USUK'
  WHEN 'UK' THEN 'USUK'
  WHEN 'USA' THEN 'USUK'
  WHEN 'KPOP' THEN 'KPOP'
  WHEN 'USUK' THEN 'USUK'
  WHEN 'RAP' THEN 'RAP'
  WHEN 'JPOP' THEN 'JPOP'
  ELSE 'VPOP'
END;

ALTER TABLE follow_artists DROP CONSTRAINT IF EXISTS follow_artists_country_check;
ALTER TABLE follow_artists
  ADD CONSTRAINT follow_artists_country_check
  CHECK (country IN ('KPOP', 'USUK', 'VPOP', 'RAP', 'JPOP'));
