import "server-only";

import type { MusicReleaseType, ReleaseTrackItem } from "@/types";
import { isAltVersionTitle, isNonOriginalReleaseTitle, isNonOriginalTrackTitle, stripAltVersionSuffix } from "@/lib/music-filter";

const DEEZER_API = "https://api.deezer.com";
const DEEZER_ID_RE = /^\d+$/;
const MIN_REQUEST_INTERVAL_MS = 120;

let nextRequestAt = 0;
let requestQueue: Promise<unknown> = Promise.resolve();
const searchCache = new Map<string, { expiresAt: number; value: DeezerSearchArtist[] }>();
const pendingSearches = new Map<string, Promise<DeezerSearchArtist[]>>();

interface DeezerApiArtist {
  id?: number;
  name?: string;
  picture_medium?: string;
  picture_big?: string;
  nb_fan?: number;
  nb_album?: number;
}

interface DeezerApiAlbum {
  id?: number;
  title?: string;
  record_type?: string;
  release_date?: string;
  cover_medium?: string;
  cover_big?: string;
  nb_tracks?: number;
  fans?: number;
}

export interface DeezerSearchArtist {
  deezer_artist_id: string;
  artist_name: string;
  disambiguation: string;
  area: string;
  genres: string[];
  image_url: string | null;
  follower_count: number;
  source: "deezer";
}

export interface DeezerRelease {
  deezer_album_id: string;
  title: string;
  type: MusicReleaseType;
  year: number;
  release_date: string;
  cover_url: string | null;
  total_tracks: number;
  fans?: number;
}

export function isDeezerArtistId(value: unknown): value is string {
  return typeof value === "string" && DEEZER_ID_RE.test(value);
}

export function extractDeezerArtistId(spotifyArtistId: string | null | undefined): string | null {
  if (!spotifyArtistId) return null;
  const match = spotifyArtistId.match(/^dz_(\d+)$/);
  return match ? match[1] : null;
}

function cleanDeezerPicture(url: string | undefined): string | null {
  if (!url) return null;
  // Deezer placeholder URLs contain an empty hash segment like "/images/artist//250x250-..."
  if (url.includes("/images/artist//") || url.includes("/images/cover//")) return null;
  return url;
}

function normalizeName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function titleVariants(title: string): string[] {
  const variants = new Set<string>();
  const full = normalizeName(title);
  if (full) variants.add(full);
  // Strip parenthetical / bracketed parts, e.g. "춤 (CHOOM)" -> "춤"
  const withoutParens = normalizeName(title.replace(/\s*[\(\[][^\)\]]*[\)\]]\s*/g, " "));
  if (withoutParens) variants.add(withoutParens);
  // Also extract text inside parentheses, e.g. "춤 (CHOOM)" -> "choom"
  const parenMatches = title.match(/[\(\[]([^\)\]]+)[\)\]]/g) ?? [];
  for (const m of parenMatches) {
    const inner = normalizeName(m);
    if (inner.length >= 2) variants.add(inner);
  }
  return [...variants];
}

function titlesMatch(a: string, b: string): boolean {
  const varsA = titleVariants(a);
  const varsB = titleVariants(b);
  for (const va of varsA) {
    for (const vb of varsB) {
      if (va === vb) return true;
      if (va.length >= 3 && vb.length >= 3 && (va.includes(vb) || vb.includes(va))) return true;
    }
  }
  return false;
}

function normalizeReleaseDate(date: string): string {
  if (!date || date === "0000-00-00") return "0000-01-01";
  const parts = date.split("-");
  if (parts.length === 1) return `${parts[0]}-01-01`;
  if (parts.length === 2) return `${parts[0]}-${parts[1].padStart(2, "0")}-01`;
  return date;
}

function mapDeezerRecordType(recordType: string | undefined): MusicReleaseType | null {
  const t = (recordType ?? "").toLowerCase();
  if (t === "album") return "album";
  if (t === "ep") return "ep";
  if (t === "single") return "single";
  return null;
}

async function deezerFetch<T>(path: string, revalidate = 3600): Promise<T> {
  const run = async (): Promise<T> => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const delay = Math.max(0, nextRequestAt - Date.now());
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      nextRequestAt = Date.now() + MIN_REQUEST_INTERVAL_MS;

      const response = await fetch(`${DEEZER_API}${path}`, {
        headers: { Accept: "application/json" },
        next: { revalidate },
      });

      if (response.status === 429 && attempt < 2) {
        nextRequestAt = Date.now() + 1500 * (attempt + 1);
        continue;
      }
      if (!response.ok) {
        throw new Error(`Deezer request failed (${response.status})`);
      }

      const data = (await response.json()) as T & { error?: { message?: string; code?: number } };
      if (data && typeof data === "object" && "error" in data && data.error) {
        // Deezer error code 4 = Quota limit exceeded (50 req / 5s)
        if (data.error.code === 4 && attempt < 2) {
          nextRequestAt = Date.now() + 1500 * (attempt + 1);
          continue;
        }
        throw new Error(`Deezer API error (${data.error.code ?? "unknown"}): ${data.error.message ?? "failed"}`);
      }
      return data;
    }
    throw new Error("Deezer request failed after retries");
  };

  const result = requestQueue.then(run, run);
  requestQueue = result.catch(() => undefined);
  return result;
}

export async function searchDeezerArtists(query: string, limit = 8): Promise<DeezerSearchArtist[]> {
  const key = `${query.trim().toLocaleLowerCase()}:${limit}`;
  const cached = searchCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const pending = pendingSearches.get(key);
  if (pending) return pending;

  const search = (async () => {
    const params = new URLSearchParams({ q: query.trim(), limit: String(limit) });
    const data = await deezerFetch<{ data?: DeezerApiArtist[] }>(`/search/artist?${params}`, 900);
    return (data.data ?? [])
      .filter((artist) => typeof artist.id === "number" && typeof artist.name === "string")
      .map((artist) => ({
        deezer_artist_id: String(artist.id),
        artist_name: artist.name!,
        disambiguation: artist.nb_album ? `${artist.nb_album} releases` : "",
        area: "",
        genres: [],
        image_url: cleanDeezerPicture(artist.picture_medium ?? artist.picture_big),
        follower_count: artist.nb_fan ?? 0,
        source: "deezer" as const,
      }));
  })();

  pendingSearches.set(key, search);
  try {
    const value = await search;
    if (searchCache.size >= 150) searchCache.delete(searchCache.keys().next().value!);
    searchCache.set(key, { expiresAt: Date.now() + 15 * 60_000, value });
    return value;
  } finally {
    pendingSearches.delete(key);
  }
}

export async function getDeezerArtist(id: string): Promise<{
  deezer_artist_id: string;
  artist_name: string;
  image_url: string | null;
  follower_count: number;
}> {
  if (!isDeezerArtistId(id)) throw new Error("Invalid Deezer artist ID");
  const artist = await deezerFetch<DeezerApiArtist>(`/artist/${id}`, 3600);
  if (!artist.id || !artist.name) throw new Error("Deezer artist not found");
  return {
    deezer_artist_id: String(artist.id),
    artist_name: artist.name,
    image_url: cleanDeezerPicture(artist.picture_big ?? artist.picture_medium),
    follower_count: artist.nb_fan ?? 0,
  };
}

/**
 * Safely match an existing artist to a Deezer artist ID by exact normalized name.
 * Prefers the highest-fan exact match when unambiguous.
 */
export async function findDeezerArtistByExactName(artistName: string): Promise<DeezerSearchArtist | null> {
  const results = await searchDeezerArtists(artistName, 8);
  const target = normalizeName(artistName);
  const exactMatches = results
    .filter((item) => normalizeName(item.artist_name) === target)
    .sort((a, b) => b.follower_count - a.follower_count);
  return exactMatches[0] ?? null;
}

export async function fetchDeezerDiscography(artistId: string): Promise<DeezerRelease[]> {
  if (!isDeezerArtistId(artistId)) throw new Error("Invalid Deezer artist ID");

  const albums: DeezerApiAlbum[] = [];
  for (let index = 0; index < 300; index += 100) {
    const page = await deezerFetch<{ data?: DeezerApiAlbum[]; next?: string }>(
      `/artist/${artistId}/albums?limit=100&index=${index}`,
      1800
    );
    const items = page.data ?? [];
    albums.push(...items);
    if (!page.next || items.length < 100) break;
  }

  const mapped: DeezerRelease[] = [];
  for (const album of albums) {
    if (!album.id || !album.title) continue;
    const cleanTitle = album.title.trim();
    if (isNonOriginalReleaseTitle(cleanTitle)) continue;
    const type = mapDeezerRecordType(album.record_type);
    if (!type) continue;
    const date = album.release_date ?? "";
    const year = Number.parseInt(date.slice(0, 4), 10);
    if (!Number.isInteger(year) || year < 1900) continue;

    mapped.push({
      deezer_album_id: String(album.id),
      title: cleanTitle,
      type,
      year,
      release_date: date,
      cover_url: cleanDeezerPicture(album.cover_medium ?? album.cover_big),
      total_tracks: album.nb_tracks ?? 0,
      fans: typeof album.fans === "number" ? album.fans : undefined,
    });
  }

  // Prefer base releases over alt-version duplicates (e.g. "(JISOO ver.)")
  mapped.sort((a, b) => {
    const altDiff = (isAltVersionTitle(a.title) ? 1 : 0) - (isAltVersionTitle(b.title) ? 1 : 0);
    if (altDiff !== 0) return altDiff;
    const dateA = normalizeReleaseDate(a.release_date);
    const dateB = normalizeReleaseDate(b.release_date);
    return dateB > dateA ? 1 : dateB < dateA ? -1 : 0;
  });

  const seen = new Set<string>();
  const deduped = mapped.filter((release) => {
    const key = `${normalizeName(stripAltVersionSuffix(release.title))}\u0000${release.year}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return deduped.sort((a, b) => {
    const dateA = normalizeReleaseDate(a.release_date);
    const dateB = normalizeReleaseDate(b.release_date);
    return dateB > dateA ? 1 : dateB < dateA ? -1 : 0;
  });
}

export async function getDeezerAlbumPrimaryArtistId(albumId: string): Promise<string | null> {
  if (!isDeezerArtistId(albumId)) return null;
  try {
    const album = await deezerFetch<{ artist?: { id?: number } }>(`/album/${albumId}`, 3600);
    return typeof album.artist?.id === "number" ? String(album.artist.id) : null;
  } catch {
    return null;
  }
}

interface DeezerApiTrack {
  id?: number;
  title?: string;
  duration?: number;
  preview?: string;
  track_position?: number;
  artist?: { name?: string };
  contributors?: { name?: string }[];
}

const releaseTracksCache = new Map<string, { expiresAt: number; value: ReleaseTrackItem[] }>();
const MAX_CONTRIBUTOR_ENRICH_TRACKS = 25;

function formatContributors(
  contributors: { name?: string }[] | undefined,
  fallbackArtist: string | undefined
): string {
  const names = [...new Set(
    (contributors ?? [])
      .map((c) => c.name?.trim())
      .filter((name): name is string => Boolean(name))
  )];
  if (names.length > 0) return names.join(", ");
  return fallbackArtist?.trim() ?? "";
}

export async function fetchDeezerAlbumTracks(albumId: string): Promise<ReleaseTrackItem[]> {
  if (!isDeezerArtistId(albumId)) return [];
  const data = await deezerFetch<{ data?: DeezerApiTrack[] }>(`/album/${albumId}/tracks?limit=100`, 300);
  const rawTracks = (data.data ?? []).filter(
    (track) => typeof track.id === "number" && typeof track.title === "string"
  );

  // Deezer's /album/{id}/tracks omits featuring contributors; enrich via /track/{id}
  // (cached 1 hour) so collaborations like "Truc Nhan, Wren Evans" display in full.
  const enrichedArtists = new Map<number, string>();
  const toEnrich = rawTracks.slice(0, MAX_CONTRIBUTOR_ENRICH_TRACKS);
  await Promise.all(
    toEnrich.map(async (track) => {
      try {
        const detail = await deezerFetch<{ contributors?: { name?: string }[] }>(`/track/${track.id}`, 3600);
        const formatted = formatContributors(detail.contributors, track.artist?.name);
        if (formatted) enrichedArtists.set(track.id!, formatted);
      } catch {
        /* Fallback to main track.artist.name */
      }
    })
  );

  const allMapped = rawTracks.map((track, idx) => ({
    deezer_track_id: String(track.id),
    deezer_album_id: albumId,
    title: track.title!.trim(),
    artists: enrichedArtists.get(track.id!) ?? formatContributors(track.contributors, track.artist?.name),
    duration_sec: track.duration ?? 0,
    preview_url: track.preview || null,
    track_position: track.track_position ?? idx + 1,
  }));

  const originalsOnly = allMapped.filter((track) => !isNonOriginalTrackTitle(track.title));
  return originalsOnly.length > 0 ? originalsOnly : allMapped;
}

export async function resolveReleaseTracksFromDeezer(
  artistName: string,
  releaseTitle: string,
  deezerArtistId?: string | null
): Promise<ReleaseTrackItem[]> {
  const cacheKey = `${(deezerArtistId ?? artistName).toLowerCase()}::${releaseTitle.toLowerCase()}`;
  const cached = releaseTracksCache.get(cacheKey);
  // Short 10-minute cache because Deezer preview URLs carry signed expiry tokens.
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  let albumId: string | null = null;
  let resolvedArtistId = deezerArtistId && isDeezerArtistId(deezerArtistId) ? deezerArtistId : null;

  // For legacy artists (Spotify/MusicBrainz IDs), resolve their Deezer artist ID once
  // (cached 15 min) so we can match against their real Deezer discography accurately.
  if (!resolvedArtistId) {
    const matchedArtist = await findDeezerArtistByExactName(artistName).catch(() => null);
    resolvedArtistId = matchedArtist?.deezer_artist_id ?? null;
  }

  if (resolvedArtistId) {
    const discography = await fetchDeezerDiscography(resolvedArtistId).catch(() => []);
    const targetFull = normalizeName(releaseTitle);
    const exact = discography.find((rel) => normalizeName(rel.title) === targetFull);
    const fuzzy = exact ?? discography.find((rel) => titlesMatch(rel.title, releaseTitle));
    albumId = fuzzy?.deezer_album_id ?? null;
  }

  // Fallback 1: plain Deezer album search (no brittle quoted syntax).
  if (!albumId) {
    const cleanTitle = releaseTitle.replace(/["']/g, "").trim();
    const params = new URLSearchParams({
      q: `${artistName} ${cleanTitle}`,
      limit: "8",
    });
    const search = await deezerFetch<{ data?: { id?: number; title?: string; artist?: { name?: string } }[] }>(
      `/search/album?${params}`,
      600
    ).catch(() => ({ data: [] }));
    const targetArtist = normalizeName(artistName);
    const items = search.data ?? [];
    const matched =
      items.find(
        (item) => normalizeName(item.artist?.name ?? "") === targetArtist && titlesMatch(item.title ?? "", releaseTitle)
      ) ??
      items.find((item) => titlesMatch(item.title ?? "", releaseTitle));
    if (matched?.id) albumId = String(matched.id);
  }

  // Fallback 2: Deezer track search for singles that aren't indexed as standalone albums.
  let tracks: ReleaseTrackItem[] = albumId ? await fetchDeezerAlbumTracks(albumId) : [];
  if (tracks.length === 0) {
    const cleanTitle = releaseTitle.replace(/["']/g, "").trim();
    const params = new URLSearchParams({
      q: `${artistName} ${cleanTitle}`,
      limit: "5",
    });
    const trackSearch = await deezerFetch<{ data?: (DeezerApiTrack & { album?: { id?: number } })[] }>(
      `/search/track?${params}`,
      600
    ).catch(() => ({ data: [] }));
    const targetArtist = normalizeName(artistName);
    const match = (trackSearch.data ?? []).find(
      (t) => normalizeName(t.artist?.name ?? "") === targetArtist && titlesMatch(t.title ?? "", releaseTitle)
    );
    if (match?.album?.id) {
      tracks = await fetchDeezerAlbumTracks(String(match.album.id));
    } else if (match?.id && match.title) {
      tracks = [{
        deezer_track_id: String(match.id),
        deezer_album_id: String(match.album?.id ?? ""),
        title: match.title.trim(),
        artists: match.artist?.name?.trim() ?? artistName,
        duration_sec: match.duration ?? 0,
        preview_url: match.preview || null,
        track_position: 1,
      }];
    }
  }

  if (releaseTracksCache.size >= 200) releaseTracksCache.delete(releaseTracksCache.keys().next().value!);
  releaseTracksCache.set(cacheKey, { expiresAt: Date.now() + 10 * 60_000, value: tracks });
  return tracks;
}

export async function getDeezerTrackPreview(trackId: string): Promise<string | null> {
  if (!isDeezerArtistId(trackId)) return null;
  try {
    const data = await deezerFetch<{ preview?: string }>(`/track/${trackId}`, 60);
    return data.preview || null;
  } catch {
    return null;
  }
}
