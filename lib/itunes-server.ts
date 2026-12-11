import "server-only";

import type { MusicReleaseType, ReleaseTrackItem } from "@/types";
import { isAltVersionTitle, isNonOriginalReleaseTitle, isNonOriginalTrackTitle, stripAltVersionSuffix } from "@/lib/music-filter";

const ITUNES_API = "https://itunes.apple.com";
const ITUNES_ID_RE = /^\d+$/;

interface ItunesArtistResult {
  wrapperType?: string;
  artistType?: string;
  artistId?: number;
  artistName?: string;
  artistLinkUrl?: string;
  primaryGenreName?: string;
}

export interface ItunesSearchArtist {
  itunes_artist_id: string;
  artist_name: string;
  disambiguation: string;
  area: string;
  genres: string[];
  image_url: string | null;
  follower_count: number;
  source: "itunes";
}

export function isItunesArtistId(value: unknown): value is string {
  return typeof value === "string" && ITUNES_ID_RE.test(value);
}

export function extractItunesArtistId(spotifyArtistId: string | null | undefined): string | null {
  if (!spotifyArtistId) return null;
  const match = spotifyArtistId.match(/^itunes_(\d+)$/);
  return match ? match[1] : null;
}

const artistImageCache = new Map<string, { expiresAt: number; value: string | null }>();

async function fetchAppleMusicArtistImage(artistLinkUrl: string | undefined): Promise<string | null> {
  if (!artistLinkUrl) return null;
  const cached = artistImageCache.get(artistLinkUrl);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  let imageUrl: string | null = null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const response = await fetch(artistLinkUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
      },
      signal: controller.signal,
      next: { revalidate: 86400 },
    });
    clearTimeout(timer);
    if (response.ok) {
      const html = await response.text();
      const match =
        html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i) ??
        html.match(/<meta\s+content="([^"]+)"\s+property="og:image"/i);
      const raw = match?.[1];
      if (raw && raw.includes("mzstatic.com") && !raw.includes("apple-music") && !raw.includes("social-default")) {
        imageUrl = raw.replace(/\/\d+x\d+[a-z-]*\.(png|jpg|webp)$/i, "/600x600cc.jpg");
      }
    }
  } catch {
    imageUrl = null;
  }

  if (artistImageCache.size >= 300) artistImageCache.delete(artistImageCache.keys().next().value!);
  artistImageCache.set(artistLinkUrl, { expiresAt: Date.now() + 60 * 60_000, value: imageUrl });
  return imageUrl;
}

interface ItunesAlbumResult {
  wrapperType?: string;
  collectionType?: string;
  collectionId?: number;
  collectionName?: string;
  artistName?: string;
  artworkUrl100?: string;
  trackCount?: number;
  releaseDate?: string;
}

interface ItunesTrackResult {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  collectionId?: number;
  trackName?: string;
  artistName?: string;
  trackTimeMillis?: number;
  previewUrl?: string;
  trackNumber?: number;
}

export interface ItunesRelease {
  itunes_collection_id: string;
  title: string;
  type: MusicReleaseType;
  year: number;
  release_date: string;
  cover_url: string | null;
  total_tracks: number;
}

const tracksCache = new Map<string, { expiresAt: number; value: ReleaseTrackItem[] }>();

function normalizeName(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function baseTitleForDedup(title: string): string {
  return normalizeName(stripAltVersionSuffix(title));
}

function cleanItunesReleaseTitle(rawTitle: string): string {
  return rawTitle
    .replace(/\s*-\s*(Single|EP)$/i, "")
    .trim();
}

function inferItunesReleaseType(rawTitle: string, trackCount: number): MusicReleaseType {
  if (/\s*-\s*EP$/i.test(rawTitle)) return "ep";
  if (/\s*-\s*Single$/i.test(rawTitle)) return trackCount > 3 ? "ep" : "single";
  if (trackCount <= 3) return "single";
  if (trackCount <= 6) return "ep";
  return "album";
}

function upgradeArtworkUrl(url: string | undefined): string | null {
  if (!url) return null;
  return url.replace(/100x100bb\.jpg$/i, "500x500bb.jpg");
}

function titleVariants(title: string): string[] {
  const cleaned = cleanItunesReleaseTitle(title);
  const variants = new Set<string>();
  const full = normalizeName(cleaned);
  if (full) variants.add(full);
  const withoutParens = normalizeName(cleaned.replace(/\s*[\(\[][^\)\]]*[\)\]]\s*/g, " "));
  if (withoutParens) variants.add(withoutParens);
  const parenMatches = cleaned.match(/[\(\[]([^\)\]]+)[\)\]]/g) ?? [];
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

async function itunesFetch<T>(path: string, revalidate = 1800): Promise<T> {
  const response = await fetch(`${ITUNES_API}${path}`, {
    headers: { Accept: "application/json" },
    next: { revalidate },
  });
  if (!response.ok) {
    throw new Error(`iTunes request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export async function searchItunesArtists(
  query: string,
  country = "VN",
  limit = 8
): Promise<ItunesSearchArtist[]> {
  const params = new URLSearchParams({
    term: query.trim(),
    entity: "musicArtist",
    country,
    limit: String(limit),
  });
  const data = await itunesFetch<{ results?: ItunesArtistResult[] }>(`/search?${params}`, 900);
  const valid = (data.results ?? []).filter(
    (item): item is ItunesArtistResult & { artistId: number; artistName: string } =>
      typeof item.artistId === "number" && typeof item.artistName === "string"
  );

  const images = await Promise.all(
    valid.map((item) => fetchAppleMusicArtistImage(item.artistLinkUrl))
  );

  return valid.map((item, idx) => ({
    itunes_artist_id: String(item.artistId),
    artist_name: item.artistName.trim(),
    disambiguation: item.primaryGenreName ? `Apple Music · ${item.primaryGenreName}` : "Apple Music",
    area: country,
    genres: item.primaryGenreName ? [item.primaryGenreName] : [],
    image_url: images[idx] ?? null,
    follower_count: 0,
    source: "itunes" as const,
  }));
}

export async function getItunesArtist(
  artistId: string,
  country = "VN"
): Promise<{
  itunes_artist_id: string;
  artist_name: string;
  image_url: string | null;
  genres: string[];
}> {
  if (!isItunesArtistId(artistId)) throw new Error("Invalid iTunes artist ID");
  const lookup = await itunesFetch<{ results?: ItunesArtistResult[] }>(
    `/lookup?id=${artistId}&country=${encodeURIComponent(country)}`,
    3600
  );
  const artist = (lookup.results ?? []).find((item) => item.artistId && item.artistName);
  if (!artist?.artistId || !artist.artistName) throw new Error("Apple Music artist not found");
  const imageUrl = await fetchAppleMusicArtistImage(artist.artistLinkUrl);
  return {
    itunes_artist_id: String(artist.artistId),
    artist_name: artist.artistName.trim(),
    image_url: imageUrl,
    genres: artist.primaryGenreName ? [artist.primaryGenreName] : [],
  };
}

export async function fetchItunesDiscographyByArtistId(
  artistId: string,
  country = "VN"
): Promise<ItunesRelease[]> {
  if (!isItunesArtistId(artistId)) return [];
  const lookupParams = new URLSearchParams({
    id: artistId,
    entity: "album",
    country,
    limit: "200",
  });
  const lookup = await itunesFetch<{ results?: ItunesAlbumResult[] }>(
    `/lookup?${lookupParams}`,
    1800
  );

  const releases: ItunesRelease[] = [];
  for (const item of lookup.results ?? []) {
    if (item.wrapperType !== "collection" || !item.collectionId || !item.collectionName) continue;
    const cleanedTitle = cleanItunesReleaseTitle(item.collectionName);
    if (isNonOriginalReleaseTitle(cleanedTitle)) continue;
    const isoDate = item.releaseDate ?? "";
    const date = isoDate.slice(0, 10);
    const year = Number.parseInt(date.slice(0, 4), 10);
    if (!Number.isInteger(year) || year < 1900) continue;
    const trackCount = item.trackCount ?? 1;

    releases.push({
      itunes_collection_id: String(item.collectionId),
      title: cleanedTitle,
      type: inferItunesReleaseType(item.collectionName, trackCount),
      year,
      release_date: date,
      cover_url: upgradeArtworkUrl(item.artworkUrl100),
      total_tracks: trackCount,
    });
  }

  // Prefer base releases before member/alternate versions (e.g. "DEADLINE" over "DEADLINE (JISOO ver.)")
  releases.sort((a, b) => {
    const altDiff = (isAltVersionTitle(a.title) ? 1 : 0) - (isAltVersionTitle(b.title) ? 1 : 0);
    if (altDiff !== 0) return altDiff;
    return b.release_date > a.release_date ? 1 : b.release_date < a.release_date ? -1 : 0;
  });

  const seen = new Set<string>();
  const deduped = releases.filter((rel) => {
    const key = `${baseTitleForDedup(rel.title)}\u0000${rel.year}`;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return deduped.sort((a, b) => (b.release_date > a.release_date ? 1 : b.release_date < a.release_date ? -1 : 0));
}

/**
 * Fetch an artist's discography from Apple iTunes Search/Lookup API.
 * Used as primary for VPOP/RAP and fallback when Deezer has 0/hidden albums.
 */
export async function fetchItunesDiscographyByArtistName(
  artistName: string,
  country = "US"
): Promise<ItunesRelease[]> {
  const targetArtist = normalizeName(artistName);
  if (!targetArtist) return [];

  const artistParams = new URLSearchParams({
    term: artistName,
    entity: "musicArtist",
    country,
    limit: "5",
  });
  const artistSearch = await itunesFetch<{ results?: { artistId?: number; artistName?: string }[] }>(
    `/search?${artistParams}`,
    3600
  );

  const exactArtist = (artistSearch.results ?? []).find(
    (item) => item.artistId && normalizeName(item.artistName ?? "") === targetArtist
  );
  if (!exactArtist?.artistId) return [];

  return fetchItunesDiscographyByArtistId(String(exactArtist.artistId), country);
}

/**
 * Resolve a release's tracklist + 30s .m4a previews from Apple iTunes API.
 * Used as automatic fallback when Deezer has hidden/unavailable tracks.
 */
export async function resolveReleaseTracksFromItunes(
  artistName: string,
  releaseTitle: string,
  country = "US"
): Promise<ReleaseTrackItem[]> {
  const cacheKey = `${country}:${artistName.toLowerCase()}::${releaseTitle.toLowerCase()}`;
  const cached = tracksCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const targetArtist = normalizeName(artistName);
  const albumParams = new URLSearchParams({
    term: `${artistName} ${cleanItunesReleaseTitle(releaseTitle)}`,
    entity: "album",
    country,
    limit: "10",
  });
  const search = await itunesFetch<{ results?: ItunesAlbumResult[] }>(
    `/search?${albumParams}`,
    1800
  ).catch(() => ({ results: [] }));

  const albums = (search.results ?? []).filter((item) => item.wrapperType === "collection" && item.collectionId);
  const matched =
    albums.find(
      (item) => normalizeName(item.artistName ?? "") === targetArtist && titlesMatch(item.collectionName ?? "", releaseTitle)
    ) ??
    albums.find(
      (item) => normalizeName(item.artistName ?? "").includes(targetArtist) && titlesMatch(item.collectionName ?? "", releaseTitle)
    ) ??
    albums.find((item) => titlesMatch(item.collectionName ?? "", releaseTitle));

  let tracks: ReleaseTrackItem[] = [];
  if (matched?.collectionId) {
    const lookup = await itunesFetch<{ results?: ItunesTrackResult[] }>(
      `/lookup?id=${matched.collectionId}&entity=song&country=${encodeURIComponent(country)}`,
      1800
    ).catch(() => ({ results: [] }));

    const allTracks = (lookup.results ?? [])
      .filter((item) => item.wrapperType === "track" && item.kind === "song" && item.trackId && item.trackName)
      .map((item, idx) => ({
        deezer_track_id: `itunes_${item.trackId}`,
        deezer_album_id: `itunes_${matched.collectionId}`,
        title: item.trackName!.trim(),
        artists: item.artistName?.trim() || artistName,
        duration_sec: item.trackTimeMillis ? Math.round(item.trackTimeMillis / 1000) : 0,
        preview_url: item.previewUrl || null,
        track_position: item.trackNumber ?? idx + 1,
      }));
    const originalsOnly = allTracks.filter((track) => !isNonOriginalTrackTitle(track.title));
    tracks = originalsOnly.length > 0 ? originalsOnly : allTracks;
  }

  if (tracksCache.size >= 200) tracksCache.delete(tracksCache.keys().next().value!);
  tracksCache.set(cacheKey, { expiresAt: Date.now() + 15 * 60_000, value: tracks });
  return tracks;
}
