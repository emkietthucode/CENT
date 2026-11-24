-- Playlist tracks saved inside CENT, grouped by artist type (VPOP/KPOP/USUK/RAP/JPOP).
-- Safe to run repeatedly.

CREATE TABLE IF NOT EXISTS music_playlist_tracks (
  id                UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id           TEXT NOT NULL DEFAULT 'FILMFAN_01',
  playlist_type     TEXT NOT NULL CHECK (playlist_type IN ('KPOP', 'USUK', 'VPOP', 'RAP', 'JPOP')),
  artist_id         UUID REFERENCES follow_artists(id) ON DELETE SET NULL,
  artist_name       TEXT NOT NULL,
  release_title     TEXT NOT NULL,
  track_title       TEXT NOT NULL,
  track_artists     TEXT NOT NULL DEFAULT '',
  deezer_track_id   TEXT,
  deezer_album_id   TEXT,
  duration_sec      INTEGER DEFAULT 0,
  cover_url         TEXT,
  preview_url       TEXT,
  created_at        TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  CONSTRAINT music_playlist_tracks_unique UNIQUE(user_id, playlist_type, artist_name, track_title)
);

CREATE INDEX IF NOT EXISTS idx_music_playlist_tracks_user_type
  ON music_playlist_tracks(user_id, playlist_type, created_at DESC);

ALTER TABLE music_playlist_tracks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all operations for music_playlist_tracks" ON music_playlist_tracks;
CREATE POLICY "Allow all operations for music_playlist_tracks"
  ON music_playlist_tracks FOR ALL USING (true) WITH CHECK (true);
