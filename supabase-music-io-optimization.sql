-- Reduce artist release lookup IO for daily sync and Track Playlist status checks.
-- Safe to run repeatedly. This does not rewrite or delete existing rows.

CREATE INDEX IF NOT EXISTS idx_artist_releases_artist_latest
  ON artist_releases(artist_id, release_date DESC);
