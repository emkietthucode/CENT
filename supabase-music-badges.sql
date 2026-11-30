-- Add user-managed artist badges (e.g. Active, Disband, GEN2, GEN3, GEN4, Solo, Group).
-- Safe to run repeatedly; existing rows default to an empty array.

ALTER TABLE follow_artists
  ADD COLUMN IF NOT EXISTS badges TEXT[] NOT NULL DEFAULT '{}';
