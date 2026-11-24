import "server-only";

import type { MusicReleaseType } from "@/types";
import { getSpotifyAccessToken } from "@/lib/spotify-server";

const API = "https://musicbrainz.org/ws/2";
const DEFAULT_USER_AGENT = "CENT/0.1.0 (https://github.com/emkietthucode/CENT)";
const MBID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
let nextRequestAt = 0;
let queue: Promise<unknown> = Promise.resolve();

export function isMusicBrainzId(value: unknown): value is string {
  return typeof value === "string" && MBID.test(value);
}

async function request<T>(path: string, notFoundValue?: T): Promise<T> {
  const userAgent = process.env.MUSICBRAINZ_USER_AGENT?.trim() || DEFAULT_USER_AGENT;
  const run = async () => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const delay = Math.max(0, nextRequestAt - Date.now());
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      nextRequestAt = Date.now() + 1100;
      const response = await fetch(`${API}${path}`, {
        headers: { "User-Agent": userAgent, Accept: "application/json" },
        next: { revalidate: 3600 },
      });
      if (response.ok) return response.json() as Promise<T>;
      if (response.status === 404 && notFoundValue !== undefined) return notFoundValue;
      if (attempt === 0 && [429, 503].includes(response.status)) {
        const retryAfter = Number(response.headers.get("retry-after"));
        nextRequestAt = Math.max(nextRequestAt, Date.now() + (Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 30) * 1000 : 2000));
        continue;
      }
      throw new Error(`MusicBrainz request failed (${response.status})`);
    }
    throw new Error("MusicBrainz request failed");
  };
  const result = queue.then(run, run);
  queue = result.catch(() => undefined);
  return result;
}

interface MBArtist {
  id: string;
  name: string;
  disambiguation?: string;
  country?: string;
  tags?: { name: string; count: number }[];
  genres?: { name: string; count: number }[];
  relations?: { type?: string; url?: { resource?: string }; ended?: boolean }[];
}

export async function getMusicBrainzArtist(id: string) {
  if (!isMusicBrainzId(id)) throw new Error("Invalid MusicBrainz artist ID");
  const artist = await request<MBArtist>(`/artist/${id}?inc=genres+url-rels&fmt=json`);
  const relations = (artist.relations ?? []).filter((relation) => !relation.ended);
  const wikidataId = relations.find((relation) => relation.type === "wikidata")?.url?.resource
    ?.match(/^https?:\/\/www\.wikidata\.org\/wiki\/(Q\d+)\/?$/)?.[1];
  const spotifyId = relations.find((relation) =>
    /^https:\/\/open\.spotify\.com\/artist\/[A-Za-z0-9]{22}\/?$/.test(relation.url?.resource ?? ""))
    ?.url?.resource?.match(/artist\/([A-Za-z0-9]{22})/)?.[1];
  return {
    musicbrainz_artist_id: artist.id,
    artist_name: artist.name,
    genres: (artist.genres ?? []).filter((tag) => tag.count > 0).slice(0, 3).map((tag) => tag.name),
    wikidataId,
    spotifyId,
  };
}

export async function resolveSpotifyOEmbedImage(spotifyId: string): Promise<string | null> {
  if (!/^[A-Za-z0-9]{22}$/.test(spotifyId)) return null;
  try {
    const artistUrl = `https://open.spotify.com/artist/${spotifyId}`;
    const response = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(artistUrl)}`, {
      next: { revalidate: 7 * 24 * 3600 },
    });
    if (response.ok) {
      const data = await response.json();
      const imageUrl = data?.thumbnail_url;
      if (typeof imageUrl === "string" && isSpotifyImageUrl(imageUrl)) return imageUrl;
    }
  } catch (error) {
    console.error("[Music image] Spotify oEmbed lookup failed:", error);
  }
  return null;
}

export async function resolveArtistImage(wikidataId?: string, spotifyId?: string): Promise<string | null> {
  if (spotifyId && /^[A-Za-z0-9]{22}$/.test(spotifyId)) {
    const oembedImage = await resolveSpotifyOEmbedImage(spotifyId);
    if (oembedImage) return oembedImage;
    const token = await getSpotifyAccessToken();
    if (token) {
      try {
        const response = await fetch(`https://api.spotify.com/v1/artists/${spotifyId}`, {
          headers: { Authorization: `Bearer ${token}` },
          next: { revalidate: 7 * 24 * 3600 },
        });
        if (response.ok) {
          const data = await response.json();
          const imageUrl = data?.images?.[0]?.url;
          if (typeof imageUrl === "string" && isSpotifyImageUrl(imageUrl)) return imageUrl;
        } else if (response.status === 403 || response.status === 429) {
          console.warn("[Music image] Spotify artist image unavailable:", response.status);
        }
      } catch (error) {
        console.error("[Music image] Spotify lookup failed:", error);
      }
    }
  }
  if (wikidataId && /^Q\d+$/.test(wikidataId)) {
    try {
      const response = await fetch(`https://www.wikidata.org/wiki/Special:EntityData/${wikidataId}.json`, {
        next: { revalidate: 7 * 24 * 3600 },
      });
      if (response.ok) {
        const data = await response.json();
        const filename = data?.entities?.[wikidataId]?.claims?.P18?.[0]?.mainsnak?.datavalue?.value;
        if (typeof filename === "string" && filename.length > 0) {
          return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(filename)}?width=500`;
        }
      }
    } catch (error) {
      console.error("[Music image] Wikidata lookup failed:", error);
    }
  }
  return null;
}

export function isSpotifyImageUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "i.scdn.co" || url.hostname.endsWith(".spotifycdn.com"));
  } catch {
    return false;
  }
}

interface MBUrl {
  resource?: string;
  relations?: { artist?: { id?: string }; ended?: boolean }[];
}

export async function findMusicBrainzArtistsBySpotifyIds(ids: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const validIds = [...new Set(ids.filter((id) => /^[A-Za-z0-9]{22}$/.test(id)))];
  for (let index = 0; index < validIds.length; index += 20) {
    const batch = validIds.slice(index, index + 20);
    const params = new URLSearchParams({ inc: "artist-rels", fmt: "json" });
    for (const id of batch) params.append("resource", `https://open.spotify.com/artist/${id}`);
    const data = await request<MBUrl & { urls?: MBUrl[] }>(`/url?${params}`, { urls: [] });
    for (const url of data.urls ?? (data.resource ? [data] : [])) {
      const spotifyId = url.resource?.match(/^https:\/\/open\.spotify\.com\/artist\/([A-Za-z0-9]{22})\/?$/)?.[1];
      if (!spotifyId) continue;
      const matches = [...new Set((url.relations ?? [])
        .filter((relation) => !relation.ended && isMusicBrainzId(relation.artist?.id))
        .map((relation) => relation.artist!.id!))];
      if (matches.length === 1) result.set(spotifyId, matches[0]);
    }
  }
  return result;
}

export interface MusicBrainzRelease {
  musicbrainz_release_group_id: string;
  title: string;
  type: MusicReleaseType;
  year: number;
  release_date: string;
  cover_url: string | null;
  total_tracks: number;
}

interface MBReleaseGroup {
  id: string;
  title: string;
  "primary-type"?: string;
  "first-release-date"?: string;
  "secondary-types"?: string[];
}

function mapRelease(group: MBReleaseGroup): MusicBrainzRelease | null {
  const type = group["primary-type"]?.toLowerCase();
  if (!isMusicBrainzId(group.id) || !type || !["single", "ep", "album"].includes(type)) return null;
  if (group["secondary-types"]?.some((value) => ["Compilation", "Live", "Remix", "Demo"].includes(value))) return null;
  const date = group["first-release-date"] ?? "";
  const year = Number.parseInt(date.slice(0, 4), 10);
  if (!Number.isInteger(year) || year < 1900) return null;
  return {
    musicbrainz_release_group_id: group.id,
    title: group.title,
    type: type as MusicReleaseType,
    year,
    release_date: date,
    cover_url: `https://coverartarchive.org/release-group/${group.id}/front-250`,
    total_tracks: 0,
  };
}

function normalizeReleaseDate(date: string): string {
  if (!date) return "0000-01-01";
  const parts = date.split("-");
  if (parts.length === 1) return `${parts[0]}-01-01`;
  if (parts.length === 2) return `${parts[0]}-${parts[1].padStart(2, "0")}-01`;
  return date;
}

export async function fetchMusicBrainzDiscography(artistId: string): Promise<MusicBrainzRelease[]> {
  if (!isMusicBrainzId(artistId)) throw new Error("Invalid MusicBrainz artist ID");
  const groups: MBReleaseGroup[] = [];
  for (let offset = 0; ; offset += 100) {
    const params = new URLSearchParams({ artist: artistId, limit: "100", offset: String(offset), fmt: "json" });
    const page = await request<{ "release-groups"?: MBReleaseGroup[]; "release-group-count"?: number }>(
      `/release-group?${params}`
    );
    const items = page["release-groups"] ?? [];
    groups.push(...items);
    if (items.length === 0 || offset + items.length >= (page["release-group-count"] ?? 0)) break;
  }
  const releases = groups.map(mapRelease).filter((item): item is MusicBrainzRelease => item !== null)
    .sort((a, b) => {
      const dateA = normalizeReleaseDate(a.release_date);
      const dateB = normalizeReleaseDate(b.release_date);
      return dateB > dateA ? 1 : dateB < dateA ? -1 : 0;
    });
  const seen = new Set<string>();
  return releases.filter((release) => {
    const key = `${release.title.toLocaleLowerCase()}\u0000${release.type}\u0000${release.year}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
