-- Apply before enabling MusicBrainz artist search/add/sync. Existing Spotify rows remain intact.
-- Safe to run repeatedly; no historical rows are rewritten or deleted.
ALTER TABLE follow_artists ADD COLUMN IF NOT EXISTS musicbrainz_artist_id UUID;
ALTER TABLE artist_releases ADD COLUMN IF NOT EXISTS musicbrainz_release_group_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS idx_follow_artists_user_musicbrainz
  ON follow_artists(user_id, musicbrainz_artist_id)
  WHERE musicbrainz_artist_id IS NOT NULL;
