-- Add is_starred flag for daily priority Telegram new-release alerts.
-- Safe to run repeatedly; existing rows default to false.

ALTER TABLE follow_artists
  ADD COLUMN IF NOT EXISTS is_starred BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_follow_artists_user_starred
  ON follow_artists(user_id, is_starred)
  WHERE is_starred = TRUE;
