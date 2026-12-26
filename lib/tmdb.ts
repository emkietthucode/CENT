import type {
  TMDBGenre,
  TMDBMovie,
  TMDBMovieDetail,
  TMDBSearchResult,
  TMDBSeason,
} from "@/types";
import type { OmdbResponse } from "@/lib/omdb";

const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";
const API_KEY = process.env.NEXT_PUBLIC_TMDB_API_KEY ?? "";

if (!API_KEY) {
  console.error("[TMDB] NEXT_PUBLIC_TMDB_API_KEY is not set");
}

// ─── Raw TMDB response shapes ─────────────────────────────────────────────────

/** Raw list/detail item: movies use title/release_date, TV uses name/first_air_date. */
interface TMDBRawItem extends Omit<Partial<TMDBMovie>, "media_type"> {
  id: number;
  media_type?: string;
  name?: string;
  original_name?: string;
  first_air_date?: string;
  job?: string;
  character?: string;
}

export interface TMDBImage {
  file_path: string;
  iso_639_1: string | null;
  vote_average: number;
  vote_count?: number;
  width: number;
  height: number;
  aspect_ratio?: number;
}

export interface TMDBEpisodeGroupSummary {
  id: string;
  name: string;
  description?: string;
  episode_count: number;
  group_count: number;
  type: number;
}

export interface TMDBEpisodeGroup {
  id: string;
  name: string;
  order: number;
  overview?: string;
  air_date?: string | null;
  poster_path?: string | null;
  episodes: TMDBEpisode[];
}

export interface TMDBEpisodeGroupDetail {
  id: string;
  name: string;
  groups: TMDBEpisodeGroup[];
}

export interface TMDBPerson {
  id: number;
  name: string;
  biography: string;
  birthday: string | null;
  deathday: string | null;
  place_of_birth: string | null;
  profile_path: string | null;
  known_for_department: string;
  also_known_as?: string[];
  gender?: number;
  popularity?: number;
  imdb_id?: string | null;
}

export type TMDBPersonCredit = TMDBMovie & { job?: string; character?: string };

/**
 * Episode group → season rows (season numbers follow group order).
 * Group IDs are hex strings, so a stable index-based ID is the fallback.
 */
export function episodeGroupToSeasons(groups: TMDBEpisodeGroup[]): TMDBSeason[] {
  return groups.map((g, index) => ({
    id: parseInt(String(g.id ?? "").replace(/\D/g, ""), 10) || 1_000_000 + index,
    name: g.name,
    overview: g.overview || "",
    season_number: index + 1,
    air_date: g.episodes?.[0]?.air_date || null,
    poster_path: g.poster_path || null,
    episode_count: g.episodes?.length || 0,
  }));
}

/** Release year of one season, falling back to the series year. */
export function getSeasonReleaseYear(
  seasonsList: Pick<TMDBSeason, "season_number" | "air_date">[] | undefined,
  seasonNumber: number | null,
  fallbackYear: number | null
): number | null {
  if (!seasonsList || seasonNumber === null) return fallbackYear;
  const season = seasonsList.find((s) => s.season_number === seasonNumber);
  if (season && season.air_date) {
    const y = parseInt(season.air_date.substring(0, 4));
    return isNaN(y) ? fallbackYear : y;
  }
  return fallbackYear;
}

/** Poster path of one season, falling back to the series or custom poster. */
export function getSeasonPosterPath(
  seasonsList: Pick<TMDBSeason, "season_number" | "poster_path">[] | undefined,
  seasonNumber: number | null | undefined,
  fallbackPoster: string | null
): string | null {
  if (!seasonsList || seasonNumber == null) return fallbackPoster;
  const season = seasonsList.find((s) => s.season_number === seasonNumber);
  if (season?.poster_path && season.poster_path.trim()) {
    return season.poster_path;
  }
  return fallbackPoster;
}

/** Fields used by the genre/format filters below. */
type GenreInfo = { genre_ids?: number[]; genres?: TMDBGenre[] };
type OmdbFilterInfo = Pick<OmdbResponse, "Genre" | "Type" | "Runtime">;

function sortByVotes(images: TMDBImage[]): TMDBImage[] {
  return images.sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
}

// Helper to retrieve native language poster (e.g. Chinese for Chinese films, Japanese for Anime, etc.)
async function getNativePoster(
  id: number,
  mediaType: "movie" | "tv",
  originalLanguage: string | undefined,
  defaultPoster: string | null
): Promise<string | null> {
  if (!originalLanguage || originalLanguage === "en") return defaultPoster;
  try {
    const type = mediaType === "tv" ? "tv" : "movie";
    const url = new URL(`${TMDB_BASE_URL}/${type}/${id}/images`);
    url.searchParams.set("api_key", API_KEY);
    url.searchParams.set("include_image_language", `${originalLanguage},en,null`);
    
    const res = await fetch(url.toString(), { next: { revalidate: 3600 } });
    if (res.ok) {
      const data: { posters?: TMDBImage[] } = await res.json();
      if (data.posters && data.posters.length > 0) {
        const native = data.posters.filter((p) => p.iso_639_1 === originalLanguage);
        if (native.length > 0) {
          return sortByVotes(native)[0].file_path;
        }
      }
    }
  } catch (err) {
    console.error(`Failed to fetch native poster for ${mediaType} ${id}:`, err);
  }
  return defaultPoster;
}

export async function resolveNativePostersForList(list: TMDBMovie[]): Promise<TMDBMovie[]> {
  try {
    return await Promise.all(
      list.map(async (item) => {
        const nativePoster = await getNativePoster(item.id, item.media_type ?? "movie", item.original_language, item.poster_path);
        return { ...item, poster_path: nativePoster };
      })
    );
  } catch (err) {
    console.error("Failed to resolve native posters for list:", err);
    return list;
  }
}

// ─── Image helpers ────────────────────────────────────────────────────────────

export function getPosterUrl(
  posterPath: string | null | undefined,
  size: "w185" | "w342" | "w500" | "original" = "w342"
): string {
  if (posterPath == null) return "/no-poster.svg";
  const path = String(posterPath).trim();
  if (!path || path === "null" || path === "undefined") return "/no-poster.svg";

  // Full remote / data URL — use as-is (e.g. custom CDN, OMDb poster)
  if (/^https?:\/\//i.test(path) || path.startsWith("data:")) {
    return path;
  }

  // Local public asset
  if (path.startsWith("/no-poster") || path.startsWith("/placeholder")) {
    return path;
  }

  // TMDB relative path — ensure leading slash
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${TMDB_IMAGE_BASE}/${size}${normalized}`;
}

export function getBackdropUrl(backdropPath: string | null, size: "w780" | "w1280" | "original" = "w1280"): string {
  if (!backdropPath) return "";
  return `${TMDB_IMAGE_BASE}/${size}${backdropPath}`;
}

// ─── Generic fetcher (mặc định en-US) ────────────────────────────────────────

async function tmdbFetch<T>(
  endpoint: string,
  params: Record<string, string> = {},
  language = "en-US"
): Promise<T> {
  const url = new URL(`${TMDB_BASE_URL}${endpoint}`);
  url.searchParams.set("api_key", API_KEY);
  if (language) {
    url.searchParams.set("language", language);
  }
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  const res = await fetch(url.toString(), {
    headers: { accept: "application/json" },
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`TMDB ${res.status}: ${endpoint}`);
  return await res.json() as T;
}

// ─── Normalize TV response → TMDBMovie format ─────────────────────────────────

function normalizeTV(tv: TMDBRawItem): TMDBMovie {
  return {
    id: tv.id,
    media_type: "tv",
    // TV dùng "name" thay vì "title" — normalize về title
    title: tv.name ?? tv.title ?? "",
    original_title: tv.original_name ?? tv.original_title ?? "",
    // TV dùng "first_air_date" — normalize về release_date
    release_date: tv.first_air_date ?? tv.release_date ?? "",
    poster_path: tv.poster_path ?? null,
    backdrop_path: tv.backdrop_path ?? null,
    overview: tv.overview ?? "",
    vote_average: tv.vote_average ?? 0,
    vote_count: tv.vote_count ?? 0,
    popularity: tv.popularity ?? 0,
    original_language: tv.original_language ?? "",
    genre_ids: tv.genre_ids,
  };
}

function normalizeMovie(movie: TMDBRawItem): TMDBMovie {
  return { ...movie, media_type: "movie" as const } as TMDBMovie;
}

function hasGenre(genres: TMDBGenre[], id: number, name: string): boolean {
  return genres.some((g) => g.id === id || (!!g.name && String(g.name).toLowerCase() === name));
}

function omdbGenres(omdbData?: OmdbFilterInfo | null): string[] {
  if (!omdbData?.Genre || omdbData.Genre === "N/A") return [];
  return String(omdbData.Genre).split(",").map((g) => g.trim().toLowerCase());
}

/**
 * Helper to check if a movie has both MUSIC (10402) and DOCUMENTARY (99) tags.
 * Music documentaries/concert films are excluded from Top IMDb lists.
 */
export function isMusicDocumentary(movie: GenreInfo | null | undefined, omdbData?: OmdbFilterInfo | null): boolean {
  if (!movie) return false;

  // Check TMDB genre_ids array
  if (Array.isArray(movie.genre_ids)) {
    const hasDoc = movie.genre_ids.includes(99);
    const hasMusic = movie.genre_ids.includes(10402);
    if (hasDoc && hasMusic) return true;
  }

  // Check TMDB genres array
  if (Array.isArray(movie.genres)) {
    if (hasGenre(movie.genres, 99, "documentary") && hasGenre(movie.genres, 10402, "music")) return true;
  }

  // Check OMDb Genre string
  const genres = omdbGenres(omdbData);
  if (genres.includes("music") && genres.includes("documentary")) return true;

  return false;
}

/**
 * Filter for Theatrical Feature Films:
 * - Excludes Documentaries (genre 99 / "Documentary")
 * - Excludes Shorts (< 40 min runtime)
 * - Excludes non-movie types (series, episode, game)
 */
export function isTheatricalFeatureFilm(movie: GenreInfo | null | undefined, omdbData?: OmdbFilterInfo | null): boolean {
  if (!movie) return false;

  // 1. Exclude non-movie OMDb types
  if (omdbData?.Type && omdbData.Type !== "movie") return false;

  // 2. Exclude short films (< 40 minutes)
  if (omdbData?.Runtime && omdbData.Runtime !== "N/A") {
    const mins = parseInt(String(omdbData.Runtime), 10);
    if (!isNaN(mins) && mins < 40) return false;
  }

  // 3. Exclude documentaries
  if (Array.isArray(movie.genre_ids) && movie.genre_ids.includes(99)) return false;
  if (Array.isArray(movie.genres) && hasGenre(movie.genres, 99, "documentary")) {
    return false;
  }
  if (omdbGenres(omdbData).includes("documentary")) return false;

  // 4. Exclude Music Documentaries / concert films
  if (isMusicDocumentary(movie, omdbData)) return false;

  return true;
}

/**
 * Calculate Bayesian Weighted Rating (IMDb Top 250 Formula):
 * WR = (v / (v + m)) * R + (m / (v + m)) * C
 * v = vote count
 * m = minimum votes threshold (1000)
 * R = average rating (0-10)
 * C = mean rating across the candidate pool (~7.0)
 */
export function calculateWeightedRating(
  v: number,
  R: number,
  m: number = 1000,
  C: number = 7.0
): number {
  if (v < m) return 0;
  return (v / (v + m)) * R + (m / (v + m)) * C;
}

// ─── Internal search helpers (một ngôn ngữ) ────────────────────────────────────

async function searchMovieLang(query: string, lang: string, year?: number | null): Promise<TMDBMovie[]> {
  const params: Record<string, string> = { query, include_adult: "false" };
  if (year) {
    params["primary_release_year"] = String(year);
  }
  const data = await tmdbFetch<TMDBSearchResult>(
    "/search/movie",
    params,
    lang
  ).catch(() => ({ results: [] } as TMDBSearchResult));
  return data.results.map(normalizeMovie);
}

async function searchTVLang(query: string, lang: string, year?: number | null): Promise<TMDBMovie[]> {
  const params: Record<string, string> = { query, include_adult: "false" };
  if (year) {
    params["first_air_date_year"] = String(year);
  }
  const data = await tmdbFetch<{ results: TMDBRawItem[] }>(
    "/search/tv",
    params,
    lang
  ).catch(() => ({ results: [] }));
  return data.results.map(normalizeTV);
}

// ─── Public API ───────────────────────────────────────────────────────────────

/** Phim trending */
export async function fetchTrending(timeWindow: "day" | "week" = "week"): Promise<TMDBMovie[]> {
  const data = await tmdbFetch<TMDBSearchResult>(`/trending/movie/${timeWindow}`);
  const list = data.results.slice(0, 18).map(normalizeMovie);
  return resolveNativePostersForList(list);
}

/** Phim đang chiếu rạp */
export async function fetchNowPlaying(): Promise<TMDBMovie[]> {
  const data = await tmdbFetch<TMDBSearchResult>("/movie/now_playing");
  const list = data.results.slice(0, 18).map(normalizeMovie);
  return resolveNativePostersForList(list);
}

/** Phim Top Rated theo năm (lấy ứng viên để filter Theatrical Feature Films & tính Bayesian Weighted Rating) */
export async function fetchTopRatedByYear(year: number): Promise<TMDBMovie[]> {
  const [p1, p2, p3] = await Promise.all([
    tmdbFetch<TMDBSearchResult>("/discover/movie", {
      primary_release_year: String(year),
      sort_by: "vote_average.desc",
      "vote_count.gte": "50",
      page: "1",
    }).catch(() => ({ results: [] } as TMDBSearchResult)),
    tmdbFetch<TMDBSearchResult>("/discover/movie", {
      primary_release_year: String(year),
      sort_by: "vote_average.desc",
      "vote_count.gte": "50",
      page: "2",
    }).catch(() => ({ results: [] } as TMDBSearchResult)),
    tmdbFetch<TMDBSearchResult>("/discover/movie", {
      primary_release_year: String(year),
      sort_by: "vote_average.desc",
      "vote_count.gte": "50",
      page: "3",
    }).catch(() => ({ results: [] } as TMDBSearchResult)),
  ]);

  const combined = [...p1.results, ...p2.results, ...p3.results];
  const list = combined
    .map(normalizeMovie)
    .filter((m) => isTheatricalFeatureFilm(m));
  return resolveNativePostersForList(list);
}

/** Phim mới nhất theo quốc gia */
export async function fetchLatestByCountry(country: "vietnam" | "usa" | "korea" | "japan"): Promise<TMDBMovie[]> {
  const today = new Date().toISOString().substring(0, 10);
  const params: Record<string, string> = {
    sort_by: "release_date.desc",
    "release_date.lte": today,
    "vote_count.gte": "5",
  };

  if (country === "vietnam") {
    params["with_original_language"] = "vi";
    params["vote_count.gte"] = "0";
  } else if (country === "usa") {
    params["with_original_language"] = "en";
    params["with_origin_country"] = "US";
  } else if (country === "korea") {
    params["with_original_language"] = "ko";
  } else if (country === "japan") {
    params["with_original_language"] = "ja";
  }

  try {
    const data = await tmdbFetch<TMDBSearchResult>("/discover/movie", params);
    const list = data.results.slice(0, 10).map(normalizeMovie);
    return resolveNativePostersForList(list);
  } catch (err) {
    console.error(`Failed to fetch latest movies for ${country}:`, err);
    return [];
  }
}

/** TV Series Trending */
export async function fetchTrendingTV(timeWindow: "day" | "week" = "week"): Promise<TMDBMovie[]> {
  const data = await tmdbFetch<{ results: TMDBRawItem[] }>(`/trending/tv/${timeWindow}`);
  const list = data.results.slice(0, 18).map(normalizeTV);
  return resolveNativePostersForList(list);
}

/** TV Series Đang chiếu (On the Air) */
export async function fetchOnTheAirTV(): Promise<TMDBMovie[]> {
  const data = await tmdbFetch<{ results: TMDBRawItem[] }>("/tv/on_the_air");
  const list = data.results.slice(0, 18).map(normalizeTV);
  return resolveNativePostersForList(list);
}

/** TV Series Top Rated */
export async function fetchTopRatedTV(): Promise<TMDBMovie[]> {
  const data = await tmdbFetch<{ results: TMDBRawItem[] }>("/tv/top_rated");
  const list = data.results.slice(0, 18).map(normalizeTV);
  return resolveNativePostersForList(list);
}

/** TV Series mới nhất theo quốc gia */
export async function fetchLatestTVByCountry(country: "china" | "korea" | "japan"): Promise<TMDBMovie[]> {
  const today = new Date().toISOString().substring(0, 10);
  const params: Record<string, string> = {
    sort_by: "first_air_date.desc",
    "first_air_date.lte": today,
    "vote_count.gte": "2",
  };

  if (country === "china") {
    params["with_original_language"] = "zh";
    params["vote_count.gte"] = "1";
  } else if (country === "korea") {
    params["with_original_language"] = "ko";
  } else if (country === "japan") {
    params["with_original_language"] = "ja";
  }

  try {
    const data = await tmdbFetch<{ results: TMDBRawItem[] }>("/discover/tv", params);
    const list = data.results.slice(0, 10).map(normalizeTV);
    return resolveNativePostersForList(list);
  } catch (err) {
    console.error(`Failed to fetch latest TV shows for ${country}:`, err);
    return [];
  }
}

/** TV Series Top Rated theo năm */
export async function fetchTopRatedTVByYear(year: number): Promise<TMDBMovie[]> {
  const data = await tmdbFetch<{ results: TMDBRawItem[] }>("/discover/tv", {
    first_air_date_year: String(year),
    sort_by: "vote_average.desc",
    "vote_count.gte": "10",
  });
  const list = data.results.slice(0, 18).map(normalizeTV);
  return resolveNativePostersForList(list);
}


/**
 * Tìm kiếm phim + TV Series đa ngôn ngữ
 *
 * Tìm song song: Movie × 4 ngôn ngữ + TV × 4 ngôn ngữ = 8 requests đồng thời
 * Ngôn ngữ: en-US | vi-VN | zh-CN | zh-TW
 * → Bắt được: tên tiếng Anh, tiếng Việt (Trần Tình Lệnh), tiếng Trung (陈情令), v.v.
 * → Bắt được: phim lẫn TV series (ví dụ: Trần Tình Lệnh là TV series)
 *
 * TMDB search engine tự động tìm theo original_title bất kể language param
 * → Gõ tên gốc (陈情令) cũng tìm ra dù đang dùng en-US
 */
export async function searchMovies(query: string): Promise<TMDBMovie[]> {
  if (!query.trim()) return [];

  const q = query.trim();

  // Trích xuất năm phát hành (4 chữ số từ 1900 đến 2099)
  const yearMatch = q.match(/\b(19\d\d|20\d\d)\b/);
  const year = yearMatch ? parseInt(yearMatch[0], 10) : null;
  const cleanQuery = yearMatch 
    ? q.replace(yearMatch[0], "").replace(/\s+/g, " ").trim() 
    : q;

  // Nếu trích xuất năm xong mà query trống (ví dụ user chỉ gõ "2025"), ta dùng lại query gốc
  const finalQuery = cleanQuery || q;

  // 8 requests song song
  const [
    mvEn, mvVi, mvZhCN, mvZhTW,
    tvEn, tvVi, tvZhCN, tvZhTW,
  ] = await Promise.all([
    searchMovieLang(finalQuery, "en-US", year),
    searchMovieLang(finalQuery, "vi-VN", year),
    searchMovieLang(finalQuery, "zh-CN", year),
    searchMovieLang(finalQuery, "zh-TW", year),
    searchTVLang(finalQuery, "en-US", year),
    searchTVLang(finalQuery, "vi-VN", year),
    searchTVLang(finalQuery, "zh-CN", year),
    searchTVLang(finalQuery, "zh-TW", year),
  ]);

  // Merge + deduplicate bằng key `{media_type}-{id}`
  const seen = new Set<string>();
  const merged: TMDBMovie[] = [];
  const enKeys = new Set<string>();

  // Ưu tiên en-US trước để có tên tiếng Anh sẵn
  for (const list of [mvEn, tvEn]) {
    for (const item of list) {
      const key = `${item.media_type}-${item.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        enKeys.add(key);
        merged.push(item);
      }
    }
  }

  // Thêm các ngôn ngữ khác
  for (const list of [mvVi, tvVi, mvZhCN, tvZhCN, mvZhTW, tvZhTW]) {
    for (const item of list) {
      const key = `${item.media_type}-${item.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }
  }

  // Sắp xếp ưu tiên phim mới nhất phù hợp với từ khóa
  const topResults = merged
    .sort((a, b) => {
      const dateA = a.release_date ? new Date(a.release_date).getTime() : 0;
      const dateB = b.release_date ? new Date(b.release_date).getTime() : 0;
      return dateB - dateA;
    })
    .slice(0, 24);

  // Với những phim ở top 24 không có trong en-US search (do tìm bằng tiếng Việt/Trung/Hàn/...),
  // fetch English title của chúng để hiển thị tiếng Anh mặc định
  const nonEnItems = topResults.filter(
    (item) => !enKeys.has(`${item.media_type}-${item.id}`)
  );

  if (nonEnItems.length > 0) {
    await Promise.all(
      nonEnItems.map(async (item) => {
        try {
          const detail = await tmdbFetch<TMDBRawItem>(
            item.media_type === "tv" ? `/tv/${item.id}` : `/movie/${item.id}`,
            {},
            "en-US"
          );
          item.title = detail.name ?? detail.title ?? item.title;
          item.overview = detail.overview ?? item.overview;
        } catch (err) {
          console.error(
            `Failed to fetch English details for ${item.media_type}-${item.id}:`,
            err
          );
        }
      })
    );
  }

  return resolveNativePostersForList(topResults);
}

/**
 * Chi tiết phim hoặc TV Series
 * @param type 'movie' | 'tv' — dùng đúng endpoint tương ứng
 */
export async function fetchMovieDetails(
  id: number | string,
  type: "movie" | "tv" = "movie"
): Promise<TMDBMovieDetail> {
  const endpoint = type === "tv" ? `/tv/${id}` : `/movie/${id}`;
  const raw = await tmdbFetch<
    Omit<TMDBMovieDetail, "media_type" | "images"> &
      TMDBRawItem & {
        images?: { posters?: TMDBImage[]; backdrops?: TMDBImage[] };
        episode_run_time?: number[];
      }
  >(
    endpoint,
    {
      append_to_response: "credits,images,alternative_titles",
      include_image_language: "en,null,vi,ja,ko,zh,fr,es,de,it,ru,pt,th,hi,id"
    },
    "en-US"
  );

  // Ưu tiên poster có cùng ngôn ngữ gốc với nơi sản xuất phim
  let poster_path = raw.poster_path;
  if (raw.images?.posters && raw.original_language && raw.original_language !== "en") {
    const nativePosters = raw.images.posters.filter(
      (p) => p.iso_639_1 === raw.original_language
    );
    if (nativePosters.length > 0) {
      poster_path = sortByVotes(nativePosters)[0].file_path;
    }
  }

  if (type === "tv") {
    // Normalize TV detail để dùng chung interface TMDBMovieDetail
    return {
      ...raw,
      poster_path,
      media_type: "tv",
      title: raw.name ?? raw.title,
      original_title: raw.original_name ?? raw.original_title ?? "",
      release_date: raw.first_air_date ?? "",
      runtime: raw.episode_run_time?.[0] ?? 0,
    } as TMDBMovieDetail;
  }

  return { ...raw, poster_path, media_type: "movie" } as TMDBMovieDetail;
}

/** The IMDb ID TMDB has on record for a title, or null when it has none. */
export async function fetchIMDbId(id: number, type: "movie" | "tv"): Promise<string | null> {
  const ids = await tmdbFetch<{ imdb_id?: string | null }>(`/${type}/${id}/external_ids`);
  return ids.imdb_id && /^tt\d+$/.test(ids.imdb_id) ? ids.imdb_id : null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Lấy đạo diễn / người tạo ra phim hoặc TV series */
export function getDirector(movie: TMDBMovieDetail): string {
  // TV Series: dùng "created_by" thay vì crew Director
  if (movie.created_by?.length) {
    return movie.created_by[0].name;
  }
  return movie.credits?.crew?.find((c) => c.job === "Director")?.name ?? "Unknown";
}

/** Lấy năm từ release_date hoặc first_air_date */
export function getYear(releaseDate: string | undefined): number | null {
  if (!releaseDate) return null;
  const y = parseInt(releaseDate.substring(0, 4));
  return isNaN(y) ? null : y;
}

/** Format số lớn: 12345 → "12K", 1234567 → "1.2M" */
export function formatCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(0)}K`;
  return `${count}`;
}

// ─── TV Season/Episode helpers ────────────────────────────────────────────────

export interface TMDBEpisode {
  id: number;
  name: string;
  overview: string;
  episode_number: number;
  season_number: number;
  air_date: string | null;
  still_path: string | null;
  runtime: number | null;
  vote_average: number;
  vote_count: number;
}

export interface TMDBSeasonDetail {
  id: number;
  name: string;
  overview: string;
  season_number: number;
  air_date: string | null;
  poster_path: string | null;
  episodes: TMDBEpisode[];
}

/** Fetch chi tiết 1 season của TV Series (danh sách episodes) */
export async function fetchTVSeasonDetails(
  tvId: number | string,
  seasonNumber: number
): Promise<TMDBSeasonDetail> {
  return tmdbFetch<TMDBSeasonDetail>(
    `/tv/${tvId}/season/${seasonNumber}`,
    {},
    "en-US"
  );
}

/** Fetch danh sách ảnh (posters + backdrops) của phim/TV show */
export async function fetchMediaImages(
  id: number | string,
  mediaType: "movie" | "tv"
): Promise<{ posters: TMDBImage[]; backdrops: TMDBImage[] }> {
  const type = mediaType === "tv" ? "tv" : "movie";
  return tmdbFetch<{ posters: TMDBImage[]; backdrops: TMDBImage[] }>(
    `/${type}/${id}/images`,
    {}, // Omit language filters entirely so TMDB returns all images in all languages
    "" // Omit main language parameter
  );
}

/** Fetch danh sách các nhóm tập phim (alternative episode groups) của TV Show */
export async function fetchTVEpisodeGroups(tvId: number | string): Promise<{ results: TMDBEpisodeGroupSummary[] }> {
  return tmdbFetch<{ results: TMDBEpisodeGroupSummary[] }>(
    `/tv/${tvId}/episode_groups`,
    {},
    "en-US"
  );
}

/** Fetch chi tiết cấu trúc nhóm tập phim (seasons + episodes) của nhóm đó */
export async function fetchTVEpisodeGroupDetails(groupId: string): Promise<TMDBEpisodeGroupDetail> {
  return tmdbFetch<TMDBEpisodeGroupDetail>(
    `/tv/episode_group/${groupId}`,
    {},
    "en-US"
  );
}

export async function fetchPersonDetails(personId: string | number): Promise<TMDBPerson> {
  return tmdbFetch<TMDBPerson>(`/person/${personId}`, {}, "en-US");
}

export async function fetchPersonCredits(personId: string | number): Promise<{ cast: TMDBMovie[]; crew: TMDBPersonCredit[] }> {
  const data = await tmdbFetch<{ cast: TMDBRawItem[]; crew: TMDBRawItem[] }>(`/person/${personId}/combined_credits`, {}, "en-US");
  
  const cast = (data.cast || []).map((item) => {
    if (item.media_type === "tv") return normalizeTV(item);
    return normalizeMovie(item);
  });
  
  const crew = (data.crew || []).map((item) => {
    const norm = item.media_type === "tv" ? normalizeTV(item) : normalizeMovie(item);
    return { ...norm, job: item.job };
  });

  return { cast, crew };
}


