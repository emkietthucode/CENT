// ─────────────────────────────────────────────
// Types cho TMDB API response
// ─────────────────────────────────────────────

export interface TMDBMovie {
  id: number;
  media_type?: 'movie' | 'tv';    // 'tv' cho TV Series, 'movie' cho phim
  title: string;
  original_title: string;         // Tên gốc: 陈情令, 진격의 거인, v.v.
  release_date: string;           // "2024-03-01" (hoặc first_air_date cho TV đã normalize)
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  vote_average: number;           // 0–10 từ cộng đồng TMDB
  vote_count: number;             // Số votes trên TMDB
  genre_ids?: number[];
  genres?: TMDBGenre[];
  runtime?: number;
  popularity: number;
  original_language: string;
}

export interface TMDBGenre {
  id: number;
  name: string;
}

export interface TMDBCredits {
  cast: TMDBCastMember[];
  crew: TMDBCrewMember[];
}

export interface TMDBCastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
  order: number;
}

export interface TMDBCrewMember {
  id: number;
  name: string;
  job: string;
  department: string;
  profile_path: string | null;
}

export interface TMDBCreatedBy {
  id: number;
  name: string;
  profile_path: string | null;
}

export interface TMDBProductionCompany {
  id: number;
  name: string;
  logo_path: string | null;
  origin_country: string;
}

export interface TMDBProductionCountry {
  iso_3166_1: string;
  name: string;
}

export interface TMDBAlternativeTitle {
  iso_3166_1: string;
  title: string;
  type: string;
}

export interface TMDBSeason {
  id: number;
  name: string;
  overview: string;
  season_number: number;
  air_date: string | null;
  poster_path: string | null;
  episode_count: number;
}

export interface TMDBMovieDetail extends TMDBMovie {
  genres: TMDBGenre[];
  runtime: number;
  credits: TMDBCredits;
  tagline?: string;
  status?: string;
  production_companies?: TMDBProductionCompany[];
  production_countries?: TMDBProductionCountry[];
  alternative_titles?: { titles?: TMDBAlternativeTitle[]; results?: TMDBAlternativeTitle[] };
  images?: { backdrops?: { file_path: string; vote_average: number }[] };
  // TV-specific
  number_of_seasons?: number;
  number_of_episodes?: number;
  created_by?: TMDBCreatedBy[];
  networks?: { id: number; name: string; logo_path: string | null }[];
  seasons?: TMDBSeason[];
}

export interface TMDBSearchResult {
  page: number;
  results: TMDBMovie[];
  total_results: number;
  total_pages: number;
}

// ─────────────────────────────────────────────
// Types cho Supabase diary_entries
// ─────────────────────────────────────────────

export interface DiaryEntry {
  id?: string;
  user_id: string;
  tmdb_id: number;
  media_type: 'movie' | 'tv';  // Phân biệt phim và TV Series
  title: string;
  year: number | null;
  poster_path: string | null;
  director: string;
  watched_on: string;
  watched_before: boolean;
  review: string;
  tags: string[];
  rating: number;           // 0–5, hỗ trợ 0.5 (lưu REAL trong Supabase)
  liked: boolean;
  season_number?: number | null; // Số season đã xem cho TV Series
  created_at?: string;
}

export type NewDiaryEntry = Omit<DiaryEntry, 'id' | 'created_at'>;

// ─────────────────────────────────────────────
// Types cho Supabase follow_artists & artist_releases
// ─────────────────────────────────────────────

export type MusicGender = "male" | "female" | "mix" | "unknown";
export type MusicStatus = "to_do" | "in_progress" | "done";
export type MusicArtistType = "KPOP" | "USUK" | "VPOP" | "JPOP";
export type MusicReleaseType = "single" | "ep" | "album" | "other";

export interface ArtistRelease {
  id: string;
  artist_id: string;
  spotify_artist_id: string;
  spotify_album_id?: string | null;
  musicbrainz_release_group_id?: string | null;
  title: string;
  type: MusicReleaseType;
  year: number;
  release_date: string | null;
  cover_url: string | null;
  total_tracks: number;
  sources_verified: string[];
  cross_check_notes?: string | null;
  created_at?: string;
}

export interface MusicArtist {
  id: string;
  user_id: string;
  spotify_artist_id: string;
  musicbrainz_artist_id?: string | null;
  artist_name: string;
  spotify_url: string | null;
  image_url: string | null;
  genres: string[];
  follower_count: number | null;
  popularity: number | null;
  gender: MusicGender;
  country: MusicArtistType;
  status: MusicStatus;
  is_starred?: boolean;
  badges?: string[];
  agency?: string | null;
  excluded_releases?: string[];

  // Tracked progress
  tracked_release_id: string | null;
  tracked_release_title: string | null;
  tracked_release_type: MusicReleaseType | null;
  tracked_release_year: number | null;
  tracked_release_cover_url?: string | null;
  tracked_at: string | null;

  // System resolved latest release
  latest_release_title: string | null;
  latest_release_type: MusicReleaseType | null;
  latest_release_year: number | null;
  latest_release_date: string | null;
  latest_release_checked_at: string | null;

  created_at: string;
  updated_at: string;

  // Joined releases array
  releases?: ArtistRelease[];
}

export type NewMusicArtist = Omit<MusicArtist, "id" | "created_at" | "updated_at">;
export type MusicArtistUpdate = Partial<
  Omit<MusicArtist, "id" | "user_id" | "spotify_artist_id" | "created_at" | "updated_at">
>;

export interface MusicPlaylistTrack {
  id: string;
  user_id: string;
  playlist_type: MusicArtistType;
  artist_id: string | null;
  artist_name: string;
  release_title: string;
  track_title: string;
  track_artists: string;
  deezer_track_id: string | null;
  deezer_album_id: string | null;
  duration_sec: number;
  cover_url: string | null;
  preview_url: string | null;
  created_at: string;
}

export interface ReleaseTrackItem {
  deezer_track_id: string;
  deezer_album_id: string;
  title: string;
  artists: string;
  duration_sec: number;
  preview_url: string | null;
  track_position: number;
}

export interface TMDBPerson {
  id: number;
  name: string;
  profile_path: string | null;
  biography?: string;
  birthday?: string | null;
  deathday?: string | null;
  place_of_birth?: string | null;
  known_for_department?: string;
  popularity?: number;
}

