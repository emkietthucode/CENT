-- ═══════════════════════════════════════════════════════════════
-- CEnt — Supabase Schema (Full + Migration)
-- ═══════════════════════════════════════════════════════════════

-- ── Tạo bảng mới (nếu chưa có) ──────────────────────────────────
CREATE TABLE IF NOT EXISTS diary_entries (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id       TEXT NOT NULL DEFAULT 'FILMFAN_01',

  -- Thông tin từ TMDB
  tmdb_id       INTEGER NOT NULL,
  media_type    TEXT NOT NULL DEFAULT 'movie',  -- 'movie' | 'tv'
  title         TEXT NOT NULL,
  year          INTEGER,
  poster_path   TEXT,
  director      TEXT DEFAULT '',

  -- Nhật ký cá nhân
  watched_on    TEXT NOT NULL,
  watched_before BOOLEAN DEFAULT FALSE,
  review        TEXT DEFAULT '',
  tags          TEXT[] DEFAULT '{}',
  -- REAL để hỗ trợ half-star: 0, 0.5, 1, 1.5, ..., 5
  rating        REAL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  liked         BOOLEAN DEFAULT FALSE,

  created_at    TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ── Indexes ─────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_diary_entries_user_id   ON diary_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_diary_entries_created   ON diary_entries(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_diary_entries_tmdb_id   ON diary_entries(tmdb_id);
CREATE INDEX IF NOT EXISTS idx_diary_entries_media_type ON diary_entries(media_type);

-- ── Row Level Security ──────────────────────────────────────────
ALTER TABLE diary_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all operations for now"
  ON diary_entries FOR ALL
  USING (true) WITH CHECK (true);


-- ═══════════════════════════════════════════════════════════════
-- MIGRATION: Chạy nếu bảng đã tồn tại từ lần trước
-- ═══════════════════════════════════════════════════════════════

-- 1. Thêm cột media_type (nếu chưa có)
ALTER TABLE diary_entries
  ADD COLUMN IF NOT EXISTS media_type TEXT NOT NULL DEFAULT 'movie';

-- 2. Đổi kiểu rating từ INTEGER → REAL (để hỗ trợ 0.5 half-star)
--    Chạy từng lệnh một nếu cần:
ALTER TABLE diary_entries
  ALTER COLUMN rating TYPE REAL USING rating::REAL;

-- 3. Update constraint để REAL vẫn valid
ALTER TABLE diary_entries
  DROP CONSTRAINT IF EXISTS diary_entries_rating_check;
ALTER TABLE diary_entries
  ADD CONSTRAINT diary_entries_rating_check CHECK (rating >= 0 AND rating <= 5);


-- ── Bảng omdb_cache để lưu cache OMDB 7 ngày ───────────────────
CREATE TABLE IF NOT EXISTS omdb_cache (
  id            UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  tmdb_id       INTEGER UNIQUE NOT NULL,
  title         TEXT NOT NULL,
  year          INTEGER,
  media_type    TEXT NOT NULL DEFAULT 'movie',
  response      JSONB NOT NULL,
  updated_at    TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_omdb_cache_tmdb_id ON omdb_cache(tmdb_id);

-- Cho phép tất cả thao tác (RLS tạm thời)
ALTER TABLE omdb_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all operations for omdb_cache"
  ON omdb_cache FOR ALL
  USING (true) WITH CHECK (true);


-- ── Bảng watchlist để lưu danh sách xem sau ───────────────────
CREATE TABLE IF NOT EXISTS watchlist (
  id          UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id     TEXT NOT NULL DEFAULT 'FILMFAN_01',
  tmdb_id     INTEGER NOT NULL,
  media_type  TEXT NOT NULL DEFAULT 'movie',
  title       TEXT NOT NULL,
  year        INTEGER,
  poster_path TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE(user_id, tmdb_id, media_type)
);

-- RLS cho watchlist
ALTER TABLE watchlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow all operations for watchlist"
  ON watchlist FOR ALL
  USING (true) WITH CHECK (true);


-- ── MIGRATIONS CHO DIARY ENTRIES ──────────────────────────────────
-- 4. Thêm cột season_number cho TV series có nhiều season
ALTER TABLE diary_entries
  ADD COLUMN IF NOT EXISTS season_number INTEGER;


-- ── Verify ──────────────────────────────────────────────────────
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_name IN ('diary_entries', 'omdb_cache', 'watchlist')
ORDER BY table_name, ordinal_position;


-- ── Bảng follow_artists lưu danh sách theo dõi nghệ sĩ Music ───────────────
CREATE TABLE IF NOT EXISTS follow_artists (
  id                        UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id                   TEXT NOT NULL DEFAULT 'FILMFAN_01',
  spotify_artist_id         TEXT NOT NULL,
  musicbrainz_artist_id     UUID,
  artist_name               TEXT NOT NULL,
  image_url                 TEXT,
  spotify_url               TEXT,
  genres                    TEXT[] DEFAULT '{}',
  follower_count            INTEGER,
  popularity                INTEGER,
  gender                    TEXT DEFAULT 'unknown', -- 'male' | 'female' | 'mix' | 'unknown'
  country                   TEXT DEFAULT 'VPOP', -- Artist type: KPOP | USUK | VPOP | RAP | JPOP
  status                    TEXT DEFAULT 'to_do',   -- 'to_do' | 'in_progress' | 'done'
  is_starred                BOOLEAN NOT NULL DEFAULT FALSE,
  badges                    TEXT[] NOT NULL DEFAULT '{}',
  agency                    TEXT,
  excluded_releases         TEXT[] NOT NULL DEFAULT '{}',

  -- Tracked progress (From album.csv: Single/Album/EP, Last Updated Name, Last Updated)
  tracked_release_id        UUID,
  tracked_release_title     TEXT,
  tracked_release_type      TEXT, -- 'single' | 'ep' | 'album'
  tracked_release_year      INTEGER,
  tracked_at                TIMESTAMPTZ,

  -- Latest release auto-fetched from Spotify (From album.csv: Single/Album/EP 2, Latest Single/Album/EP)
  latest_release_title      TEXT,
  latest_release_type       TEXT, -- 'single' | 'ep' | 'album'
  latest_release_year       INTEGER,
  latest_release_date       TEXT,
  latest_release_checked_at TIMESTAMPTZ,

  created_at                TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at                TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE(user_id, spotify_artist_id)
);
ALTER TABLE follow_artists ADD COLUMN IF NOT EXISTS musicbrainz_artist_id UUID;
ALTER TABLE follow_artists ADD COLUMN IF NOT EXISTS is_starred BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE follow_artists ADD COLUMN IF NOT EXISTS badges TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE follow_artists ADD COLUMN IF NOT EXISTS agency TEXT;

-- RLS cho follow_artists
ALTER TABLE follow_artists ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all operations for follow_artists" ON follow_artists;
CREATE POLICY "Allow all operations for follow_artists" ON follow_artists FOR ALL USING (true) WITH CHECK (true);

-- Reuse legacy country as the user-managed artist type.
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
  ADD CONSTRAINT follow_artists_country_check CHECK (country IN ('KPOP', 'USUK', 'VPOP', 'RAP', 'JPOP'));

-- ── Bảng artist_releases lưu đĩa nhạc (Album / EP / Single) ────────────────
CREATE TABLE IF NOT EXISTS artist_releases (
  id                        UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  artist_id                 UUID REFERENCES follow_artists(id) ON DELETE CASCADE,
  spotify_artist_id         TEXT NOT NULL,
  spotify_album_id          TEXT,
  musicbrainz_release_group_id UUID,
  title                     TEXT NOT NULL,
  type                      TEXT NOT NULL CHECK (type IN ('single', 'ep', 'album', 'other')), -- 'single' | 'ep' | 'album' | 'other'
  year                      INTEGER NOT NULL,
  release_date              TEXT,       -- Ngày phát hành đầy đủ (ví dụ: '2024-05-18')
  cover_url                 TEXT,       -- Link ảnh bìa đĩa nhạc (Album cover art)
  total_tracks              INTEGER DEFAULT 1,
  sources_verified          TEXT[] DEFAULT '{"spotify"}',
  cross_check_notes         TEXT,
  created_at                TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  CONSTRAINT artist_releases_unique_release UNIQUE(artist_id, title, type, year)
);
ALTER TABLE artist_releases ADD COLUMN IF NOT EXISTS musicbrainz_release_group_id UUID;

-- Indexes tối ưu hiệu năng truy vấn
CREATE INDEX IF NOT EXISTS idx_artist_releases_artist_id ON artist_releases(artist_id);
CREATE INDEX IF NOT EXISTS idx_artist_releases_spotify_artist_id ON artist_releases(spotify_artist_id);
CREATE INDEX IF NOT EXISTS idx_artist_releases_release_date ON artist_releases(release_date DESC);
CREATE INDEX IF NOT EXISTS idx_artist_releases_artist_latest ON artist_releases(artist_id, release_date DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_follow_artists_user_musicbrainz ON follow_artists(user_id, musicbrainz_artist_id) WHERE musicbrainz_artist_id IS NOT NULL;

-- RLS cho artist_releases
ALTER TABLE artist_releases ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all operations for artist_releases" ON artist_releases;
CREATE POLICY "Allow all operations for artist_releases" ON artist_releases FOR ALL USING (true) WITH CHECK (true);

-- ── Bảng music_playlist_tracks lưu bài hát trong 5 playlist theo type ───────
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
