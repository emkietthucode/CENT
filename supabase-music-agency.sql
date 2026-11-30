-- Add management agency / label column for KPOP artists.
-- Safe to run repeatedly; existing rows default to NULL.

ALTER TABLE follow_artists
  ADD COLUMN IF NOT EXISTS agency TEXT;
