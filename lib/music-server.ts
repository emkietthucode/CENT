import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { STATIC_USER_ID } from "@/lib/supabase";
import type { ArtistRelease, MusicArtist, MusicArtistType, MusicPlaylistTrack, NewMusicArtist, MusicArtistUpdate, MusicStatus } from "@/types";
import { cleanSpotifyArtistId } from "@/lib/spotify-server";
import type { MusicBrainzRelease } from "@/lib/musicbrainz-server";
import type { DeezerRelease } from "@/lib/deezer-server";
import { isAltVersionTitle, isExcludedReleaseTitle, isNonOriginalReleaseTitle, normalizeExcludedReleaseKey, stripAltVersionSuffix } from "@/lib/music-filter";

let musicSupabaseClient: SupabaseClient | null = null;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export const MUSIC_ARTIST_TYPES: MusicArtistType[] = ["KPOP", "USUK", "VPOP", "JPOP"];
export type MusicSyncArtist = Pick<
  MusicArtist,
  | "id"
  | "spotify_artist_id"
  | "musicbrainz_artist_id"
  | "artist_name"
  | "country"
  | "is_starred"
  | "badges"
  | "excluded_releases"
  | "follower_count"
  | "popularity"
  | "image_url"
  | "spotify_url"
  | "tracked_release_id"
  | "status"
  | "latest_release_title"
  | "latest_release_type"
  | "latest_release_year"
  | "latest_release_date"
>;

export function normalizeMusicArtistType(value: unknown): MusicArtistType {
  const normalized = String(value ?? "").trim().toUpperCase();
  if (MUSIC_ARTIST_TYPES.includes(normalized as MusicArtistType)) return normalized as MusicArtistType;
  if (["KR", "KOREA", "KOREAN"].includes(normalized)) return "KPOP";
  if (["JP", "JAPAN", "JAPANESE"].includes(normalized)) return "JPOP";
  if (["US", "UK", "USA", "UNITED STATES", "UNITED KINGDOM"].includes(normalized)) return "USUK";
  return "VPOP";
}

function getMusicSupabaseClient(): SupabaseClient {
  if (musicSupabaseClient) return musicSupabaseClient;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error("Supabase music server configuration is missing");
  }

  musicSupabaseClient = createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return musicSupabaseClient;
}

/**
 * Lấy danh sách toàn bộ nghệ sĩ đang follow từ bảng follow_artists
 */
export async function getFollowedArtists(): Promise<MusicArtist[]> {
  const { data, error } = await getMusicSupabaseClient()
    .from("follow_artists")
    .select("*")
    .eq("user_id", STATIC_USER_ID)
    .order("artist_name", { ascending: true });

  if (error) {
    console.error("[Supabase] getFollowedArtists error:", error.message);
    throw new Error("Unable to load followed artists");
  }

  const artists = (data ?? []).map((artist) => ({
    ...artist,
    country: normalizeMusicArtistType(artist.country),
    is_starred: Boolean(artist.is_starred),
    badges: Array.isArray(artist.badges) ? artist.badges : [],
    agency: typeof artist.agency === "string" && artist.agency.trim() ? artist.agency.trim() : null,
  })) as MusicArtist[];

  // One tiny PK lookup for tracked release covers so thumbnails render immediately on F5
  // without joining the entire artist_releases table.
  const trackedIds = [...new Set(
    artists
      .map((artist) => artist.tracked_release_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0)
  )];

  if (trackedIds.length === 0) return artists;

  const { data: coverRows, error: coverError } = await getMusicSupabaseClient()
    .from("artist_releases")
    .select("id, cover_url")
    .in("id", trackedIds);

  if (coverError || !coverRows) {
    return artists;
  }

  const coverById = new Map(coverRows.map((row) => [row.id as string, (row.cover_url as string | null) ?? null]));
  return artists.map((artist) => ({
    ...artist,
    tracked_release_cover_url: artist.tracked_release_id ? (coverById.get(artist.tracked_release_id) ?? null) : null,
  }));
}

/**
 * Lightweight artist list for background sync. Discography is deliberately not
 * joined here: the sync loop only needs artist metadata and otherwise caused the
 * complete release catalogue to be read once before every daily run.
 */
const SYNC_ARTIST_COLUMNS =
  "id, spotify_artist_id, musicbrainz_artist_id, artist_name, country, is_starred, badges, excluded_releases, follower_count, popularity, image_url, spotify_url, tracked_release_id, status, latest_release_title, latest_release_type, latest_release_year, latest_release_date";
const SYNC_ARTIST_COLUMNS_LEGACY =
  "id, spotify_artist_id, musicbrainz_artist_id, artist_name, country, follower_count, popularity, image_url, spotify_url, tracked_release_id, status, latest_release_title, latest_release_type, latest_release_year, latest_release_date";

export async function getFollowedArtistsForSync(): Promise<MusicSyncArtist[]> {
  let { data, error } = await getMusicSupabaseClient()
    .from("follow_artists")
    .select(SYNC_ARTIST_COLUMNS)
    .eq("user_id", STATIC_USER_ID)
    .order("artist_name", { ascending: true });

  // Graceful fallback if optional migrations (is_starred / badges / excluded_releases) haven't been applied yet.
  if (
    error?.message?.includes("is_starred")
    || error?.message?.includes("badges")
    || error?.message?.includes("excluded_releases")
  ) {
    const fallback = await getMusicSupabaseClient()
      .from("follow_artists")
      .select(SYNC_ARTIST_COLUMNS_LEGACY)
      .eq("user_id", STATIC_USER_ID)
      .order("artist_name", { ascending: true });
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error) {
    console.error("[Supabase] getFollowedArtistsForSync error:", error.message);
    throw new Error("Unable to load artists for sync");
  }

  return ((data ?? []) as unknown as Record<string, unknown>[]).map((artist) => ({
    ...artist,
    country: normalizeMusicArtistType(artist.country),
    is_starred: Boolean(artist.is_starred),
    badges: Array.isArray(artist.badges) ? (artist.badges as string[]) : [],
    excluded_releases: Array.isArray(artist.excluded_releases) ? (artist.excluded_releases as string[]) : [],
  })) as MusicSyncArtist[];
}

export async function getFollowedArtistForSyncById(id: string): Promise<MusicSyncArtist | null> {
  let { data, error } = await getMusicSupabaseClient().from("follow_artists")
    .select(SYNC_ARTIST_COLUMNS)
    .eq("user_id", STATIC_USER_ID).eq("id", id).maybeSingle();

  if (
    error?.message?.includes("is_starred")
    || error?.message?.includes("badges")
    || error?.message?.includes("excluded_releases")
  ) {
    const fallback = await getMusicSupabaseClient().from("follow_artists")
      .select(SYNC_ARTIST_COLUMNS_LEGACY)
      .eq("user_id", STATIC_USER_ID).eq("id", id).maybeSingle();
    data = fallback.data as typeof data;
    error = fallback.error;
  }

  if (error) throw new Error("Unable to load artist for sync");
  if (!data) return null;
  const row = data as unknown as Record<string, unknown>;
  return {
    ...row,
    country: normalizeMusicArtistType(row.country),
    is_starred: Boolean(row.is_starred),
    badges: Array.isArray(row.badges) ? (row.badges as string[]) : [],
    excluded_releases: Array.isArray(row.excluded_releases) ? (row.excluded_releases as string[]) : [],
  } as MusicSyncArtist;
}

function normalizeReleaseDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "0000-01-01";
  const parts = dateStr.split("-");
  if (parts.length === 1) return `${parts[0]}-01-01`;
  if (parts.length === 2) return `${parts[0]}-${parts[1].padStart(2, "0")}-01`;
  return dateStr;
}

function sortArtistReleases<T extends { release_date: string | null }>(releases: T[] | null | undefined): T[] {
  return [...(releases ?? [])].sort((a, b) => {
    const dateA = normalizeReleaseDate(a.release_date);
    const dateB = normalizeReleaseDate(b.release_date);
    return dateB > dateA ? 1 : dateB < dateA ? -1 : 0;
  });
}

function statusFromTrackedRelease(
  trackedReleaseId: string | null | undefined,
  releases: ArtistRelease[]
): MusicStatus {
  if (!trackedReleaseId) return "to_do";
  return releases[0]?.id === trackedReleaseId ? "done" : "in_progress";
}

function filterOriginalReleases(
  releases: ArtistRelease[],
  trackedReleaseId: string | null | undefined
): ArtistRelease[] {
  const withoutRemixes = releases.filter(
    (rel) => rel.id === trackedReleaseId || !isNonOriginalReleaseTitle(rel.title)
  );

  // Deduplicate member/alt-version rows (e.g. "DEADLINE (JISOO ver.)") when base title exists in same year.
  const baseKeys = new Set<string>();
  for (const rel of withoutRemixes) {
    if (!isAltVersionTitle(rel.title)) {
      const base = stripAltVersionSuffix(rel.title)
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]/gu, "");
      if (base) baseKeys.add(`${base}\u0000${rel.year}`);
    }
  }

  return withoutRemixes.filter((rel) => {
    if (rel.id === trackedReleaseId || !isAltVersionTitle(rel.title)) return true;
    const base = stripAltVersionSuffix(rel.title)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, "");
    return !baseKeys.has(`${base}\u0000${rel.year}`);
  });
}

/**
 * Lấy thông tin 1 nghệ sĩ theo ID (UUID) kèm toàn bộ đĩa nhạc trong DB
 */
export async function getFollowedArtistById(id: string): Promise<MusicArtist | null> {
  const { data, error } = await getMusicSupabaseClient()
    .from("follow_artists")
    .select("*, releases:artist_releases(*)")
    .eq("id", id)
    .eq("user_id", STATIC_USER_ID)
    .maybeSingle();

  if (error) {
    console.error("[Supabase] getFollowedArtistById error:", error.message);
    return null;
  }

  if (data) {
    const excluded: string[] = Array.isArray(data.excluded_releases) ? data.excluded_releases : [];
    const original = filterOriginalReleases(sortArtistReleases(data.releases), data.tracked_release_id);
    data.releases = excluded.length > 0
      ? original.filter((rel) => rel.id === data.tracked_release_id || !isExcludedReleaseTitle(rel.title, excluded))
      : original;
    data.country = normalizeMusicArtistType(data.country);
    data.is_starred = Boolean(data.is_starred);
    data.badges = Array.isArray(data.badges) ? data.badges : [];
    data.excluded_releases = excluded;
    data.agency = typeof data.agency === "string" && data.agency.trim() ? data.agency.trim() : null;
    data.status = statusFromTrackedRelease(data.tracked_release_id, data.releases);
  }

  return data;
}

export async function findFollowedMusicBrainzArtist(id: string): Promise<string | null> {
  const { data, error } = await getMusicSupabaseClient().from("follow_artists")
    .select("id").eq("user_id", STATIC_USER_ID).eq("musicbrainz_artist_id", id).maybeSingle();
  if (error) throw new Error("Unable to check followed artist");
  return data?.id ?? null;
}

export async function findFollowedDeezerArtist(deezerId: string): Promise<string | null> {
  const { data, error } = await getMusicSupabaseClient().from("follow_artists")
    .select("id").eq("user_id", STATIC_USER_ID).eq("spotify_artist_id", `dz_${deezerId}`).maybeSingle();
  if (error) throw new Error("Unable to check followed artist");
  return data?.id ?? null;
}

export async function findFollowedItunesArtist(itunesId: string): Promise<string | null> {
  const { data, error } = await getMusicSupabaseClient().from("follow_artists")
    .select("id").eq("user_id", STATIC_USER_ID).eq("spotify_artist_id", `itunes_${itunesId}`).maybeSingle();
  if (error) throw new Error("Unable to check followed artist");
  return data?.id ?? null;
}

export async function attachMusicBrainzArtistId(artistId: string, musicBrainzId: string): Promise<boolean> {
  const { data, error } = await getMusicSupabaseClient().from("follow_artists")
    .update({ musicbrainz_artist_id: musicBrainzId })
    .eq("user_id", STATIC_USER_ID).eq("id", artistId)
    .is("musicbrainz_artist_id", null).select("id").maybeSingle();
  if (error) {
    console.error("[Supabase] MusicBrainz artist link failed:", error.message);
    return false;
  }
  return !!data;
}

/**
 * Thêm nghệ sĩ mới vào bảng follow_artists
 */
export async function addFollowArtist(artist: Partial<NewMusicArtist>): Promise<MusicArtist | null> {
  const cleanId = cleanSpotifyArtistId(artist.spotify_artist_id || "") || `local_${Date.now()}`;

  const payload = {
    user_id: STATIC_USER_ID,
    spotify_artist_id: cleanId,
    musicbrainz_artist_id: artist.musicbrainz_artist_id || null,
    artist_name: artist.artist_name || "Unknown Artist",
    image_url: artist.image_url || null,
    spotify_url: artist.spotify_url || null,
    genres: artist.genres || [],
    follower_count: artist.follower_count || 0,
    popularity: artist.popularity || 0,
    gender: artist.gender || "unknown",
    country: normalizeMusicArtistType(artist.country),
    status: artist.status || "to_do",
    tracked_release_title: artist.tracked_release_title || null,
    tracked_release_type: artist.tracked_release_type || null,
    tracked_release_year: artist.tracked_release_year || null,
    tracked_at: artist.tracked_release_id ? (artist.tracked_at || new Date().toISOString()) : null,
    latest_release_title: artist.latest_release_title || null,
    latest_release_type: artist.latest_release_type || null,
    latest_release_year: artist.latest_release_year || null,
    latest_release_date: artist.latest_release_date || null,
    latest_release_checked_at: artist.latest_release_checked_at || null,
  };

  // Insert only: a repeated add must never reset progress or other user fields.
  const { data: insertData, error: insertError } = await getMusicSupabaseClient()
    .from("follow_artists")
    .insert([payload])
    .select()
    .single();

  if (insertError) {
    console.error("[Supabase] addFollowArtist insert error:", insertError.message);
    return null;
  }

  return insertData;
}

function musicBrainzReleaseRow(
  artistId: string,
  musicBrainzArtistId: string,
  release: MusicBrainzRelease,
  existing?: {
    spotify_artist_id: string;
    spotify_album_id: string | null;
    release_date: string | null;
    cover_url: string | null;
    total_tracks: number | null;
    sources_verified: string[] | null;
  }
) {
  return {
    artist_id: artistId,
    spotify_artist_id: existing?.spotify_artist_id ?? `mb_${musicBrainzArtistId}`,
    spotify_album_id: existing?.spotify_album_id ?? null,
    musicbrainz_release_group_id: release.musicbrainz_release_group_id,
    title: release.title,
    type: release.type,
    year: release.year,
    release_date: existing?.spotify_album_id ? existing.release_date : release.release_date,
    cover_url: existing?.cover_url ?? release.cover_url,
    total_tracks: existing?.total_tracks && existing.total_tracks > 0 ? existing.total_tracks : release.total_tracks,
    sources_verified: [...new Set([...(existing?.sources_verified ?? []), "musicbrainz"])],
  };
}

export async function saveMusicBrainzReleasesToDB(
  artistId: string,
  musicBrainzArtistId: string,
  releases: MusicBrainzRelease[],
  latestOnly: boolean
): Promise<{ success: boolean; changed: boolean; latestReleaseId: string | null }> {
  if (releases.length === 0) return { success: true, changed: false, latestReleaseId: null };
  const candidates = latestOnly ? releases.slice(0, 1) : releases;
  let existingQuery = getMusicSupabaseClient()
    .from("artist_releases")
    .select("id, musicbrainz_release_group_id, spotify_artist_id, spotify_album_id, title, type, year, release_date, cover_url, total_tracks, sources_verified")
    .eq("artist_id", artistId);
  if (latestOnly) existingQuery = existingQuery.order("release_date", { ascending: false, nullsFirst: false }).limit(1);
  const { data: existing, error: readError } = await existingQuery;
  if (readError) {
    console.error("[Supabase] MusicBrainz release comparison failed:", readError.message);
    return { success: false, changed: false, latestReleaseId: null };
  }
  const byKey = new Map((existing ?? []).map((row) => [`${row.title}\u0000${row.type}\u0000${row.year}`, row]));
  if (latestOnly && candidates[0] && !byKey.has(`${candidates[0].title}\u0000${candidates[0].type}\u0000${candidates[0].year}`)) {
    const candidate = candidates[0];
    const { data: exactMatch, error: exactError } = await getMusicSupabaseClient()
      .from("artist_releases")
      .select("id, musicbrainz_release_group_id, spotify_artist_id, spotify_album_id, title, type, year, release_date, cover_url, total_tracks, sources_verified")
      .eq("artist_id", artistId)
      .eq("title", candidate.title)
      .eq("type", candidate.type)
      .eq("year", candidate.year)
      .maybeSingle();
    if (exactError) {
      console.error("[Supabase] MusicBrainz exact release lookup failed:", exactError.message);
      return { success: false, changed: false, latestReleaseId: null };
    }
    if (exactMatch) {
      byKey.set(`${exactMatch.title}\u0000${exactMatch.type}\u0000${exactMatch.year}`, exactMatch);
    }
  }
  const changed = candidates.filter((release) => {
    const row = byKey.get(`${release.title}\u0000${release.type}\u0000${release.year}`);
    if (!row) return true;
    const desired = musicBrainzReleaseRow(artistId, musicBrainzArtistId, release, row);
    return row.musicbrainz_release_group_id !== desired.musicbrainz_release_group_id
      || row.release_date !== desired.release_date || row.cover_url !== desired.cover_url
      || row.total_tracks !== desired.total_tracks
      || JSON.stringify(row.sources_verified ?? []) !== JSON.stringify(desired.sources_verified);
  });
  if (changed.length === 0) return { success: true, changed: false, latestReleaseId: latestOnly ? existing?.[0]?.id ?? null : null };
  const writeQuery = getMusicSupabaseClient().from("artist_releases")
    .upsert(changed.map((release) => musicBrainzReleaseRow(
      artistId, musicBrainzArtistId, release,
      byKey.get(`${release.title}\u0000${release.type}\u0000${release.year}`)
    )), {
      onConflict: "artist_id,title,type,year",
    });
  const { data: written, error } = await writeQuery.select("id");
  if (error) {
    console.error("[Supabase] MusicBrainz release upsert failed:", error.message);
    return { success: false, changed: false, latestReleaseId: null };
  }
  return { success: true, changed: true, latestReleaseId: latestOnly ? written?.[0]?.id ?? null : null };
}

function isSlowArchiveCover(url: string | null | undefined): boolean {
  return !!url && url.includes("coverartarchive.org");
}

function deezerReleaseRow(
  artistId: string,
  spotifyArtistId: string,
  release: DeezerRelease,
  existing?: {
    spotify_artist_id: string;
    spotify_album_id: string | null;
    musicbrainz_release_group_id: string | null;
    release_date: string | null;
    cover_url: string | null;
    total_tracks: number | null;
    sources_verified: string[] | null;
  }
) {
  const preferredCover = existing?.cover_url && !isSlowArchiveCover(existing.cover_url)
    ? existing.cover_url
    : (release.cover_url ?? existing?.cover_url ?? null);

  return {
    artist_id: artistId,
    spotify_artist_id: existing?.spotify_artist_id ?? spotifyArtistId,
    spotify_album_id: existing?.spotify_album_id ?? null,
    musicbrainz_release_group_id: existing?.musicbrainz_release_group_id ?? null,
    title: release.title,
    type: release.type,
    year: release.year,
    release_date: existing?.spotify_album_id ? existing.release_date : release.release_date,
    cover_url: preferredCover,
    total_tracks: existing?.total_tracks && existing.total_tracks > 0 ? existing.total_tracks : release.total_tracks,
    sources_verified: [...new Set([...(existing?.sources_verified ?? []), "deezer"])],
  };
}

export async function saveDeezerReleasesToDB(
  artistId: string,
  spotifyArtistId: string,
  releases: DeezerRelease[],
  latestOnly: boolean
): Promise<{ success: boolean; changed: boolean; latestReleaseId: string | null }> {
  if (releases.length === 0) return { success: true, changed: false, latestReleaseId: null };
  const candidates = latestOnly ? releases.slice(0, 1) : releases;
  let existingQuery = getMusicSupabaseClient()
    .from("artist_releases")
    .select("id, musicbrainz_release_group_id, spotify_artist_id, spotify_album_id, title, type, year, release_date, cover_url, total_tracks, sources_verified")
    .eq("artist_id", artistId);
  if (latestOnly) existingQuery = existingQuery.order("release_date", { ascending: false, nullsFirst: false }).limit(1);
  const { data: existing, error: readError } = await existingQuery;
  if (readError) {
    console.error("[Supabase] Deezer release comparison failed:", readError.message);
    return { success: false, changed: false, latestReleaseId: null };
  }
  const byKey = new Map((existing ?? []).map((row) => [`${row.title}\u0000${row.type}\u0000${row.year}`, row]));
  if (latestOnly && candidates[0] && !byKey.has(`${candidates[0].title}\u0000${candidates[0].type}\u0000${candidates[0].year}`)) {
    const candidate = candidates[0];
    const { data: exactMatch, error: exactError } = await getMusicSupabaseClient()
      .from("artist_releases")
      .select("id, musicbrainz_release_group_id, spotify_artist_id, spotify_album_id, title, type, year, release_date, cover_url, total_tracks, sources_verified")
      .eq("artist_id", artistId)
      .eq("title", candidate.title)
      .eq("type", candidate.type)
      .eq("year", candidate.year)
      .maybeSingle();
    if (exactError) {
      console.error("[Supabase] Deezer exact release lookup failed:", exactError.message);
      return { success: false, changed: false, latestReleaseId: null };
    }
    if (exactMatch) {
      byKey.set(`${exactMatch.title}\u0000${exactMatch.type}\u0000${exactMatch.year}`, exactMatch);
    }
  }
  const changed = candidates.filter((release) => {
    const row = byKey.get(`${release.title}\u0000${release.type}\u0000${release.year}`);
    if (!row) return true;
    const desired = deezerReleaseRow(artistId, spotifyArtistId, release, row);
    return row.release_date !== desired.release_date
      || row.cover_url !== desired.cover_url
      || row.total_tracks !== desired.total_tracks
      || JSON.stringify(row.sources_verified ?? []) !== JSON.stringify(desired.sources_verified);
  });
  if (changed.length === 0) return { success: true, changed: false, latestReleaseId: latestOnly ? existing?.[0]?.id ?? null : null };
  const writeQuery = getMusicSupabaseClient().from("artist_releases")
    .upsert(changed.map((release) => deezerReleaseRow(
      artistId, spotifyArtistId, release,
      byKey.get(`${release.title}\u0000${release.type}\u0000${release.year}`)
    )), {
      onConflict: "artist_id,title,type,year",
    });
  const { data: written, error } = await writeQuery.select("id");
  if (error) {
    console.error("[Supabase] Deezer release upsert failed:", error.message);
    return { success: false, changed: false, latestReleaseId: null };
  }
  return { success: true, changed: true, latestReleaseId: latestOnly ? written?.[0]?.id ?? null : null };
}

/**
 * Cập nhật thông tin / tiến độ của nghệ sĩ
 */
export async function updateFollowArtist(
  id: string,
  updates: MusicArtistUpdate
): Promise<MusicArtist | null> {
  const { data, error } = await getMusicSupabaseClient()
    .from("follow_artists")
    .update({
      ...updates,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", STATIC_USER_ID)
    .select()
    .single();

  if (error) {
    console.error("[Supabase] updateFollowArtist error:", error.message);
    return null;
  }
  return data;
}

export async function updateTrackedRelease(
  artistId: string,
  releaseId: string | null
): Promise<MusicArtist | null> {
  if (!releaseId) {
    const cleared = await updateFollowArtist(artistId, {
      tracked_release_id: null,
      tracked_release_title: null,
      tracked_release_type: null,
      tracked_release_year: null,
      tracked_at: null,
      status: "to_do",
    });
    return cleared ? { ...cleared, tracked_release_cover_url: null } : null;
  }

  const { data: releases, error } = await getMusicSupabaseClient()
    .from("artist_releases")
    .select("id, title, type, year, release_date, cover_url")
    .eq("artist_id", artistId)
    .order("release_date", { ascending: false, nullsFirst: false });

  const sortedReleases = sortArtistReleases(releases);
  const release = sortedReleases.find((item) => item.id === releaseId);
  const latestRelease = sortedReleases[0];
  if (error || !release || !latestRelease) {
    console.error("[Supabase] updateTrackedRelease release lookup error:", error?.message);
    return null;
  }

  const updated = await updateFollowArtist(artistId, {
    tracked_release_id: release.id,
    tracked_release_title: release.title,
    tracked_release_type: release.type,
    tracked_release_year: release.year,
    tracked_at: new Date().toISOString(),
    status: release.id === latestRelease.id ? "done" : "in_progress",
  });
  return updated ? { ...updated, tracked_release_cover_url: release.cover_url ?? null } : null;
}

export async function reconcileTrackedReleaseStatus(
  artist: Pick<MusicArtist, "id">
): Promise<{ ok: boolean; transitionedFromDoneToInProgress: boolean }> {
  // Always read fresh tracked_release_id & status so a long-running sync never
  // overwrites progress the user saved while sync was in flight.
  const [{ data: freshArtist, error: artistError }, { data: latestRelease, error: releaseError }] = await Promise.all([
    getMusicSupabaseClient()
      .from("follow_artists")
      .select("tracked_release_id, tracked_release_title, status")
      .eq("id", artist.id)
      .eq("user_id", STATIC_USER_ID)
      .maybeSingle(),
    getMusicSupabaseClient()
      .from("artist_releases")
      .select("id")
      .eq("artist_id", artist.id)
      .order("release_date", { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (artistError || releaseError) {
    console.error("[Supabase] reconcileTrackedReleaseStatus error:", artistError?.message || releaseError?.message);
    return { ok: false, transitionedFromDoneToInProgress: false };
  }
  if (!freshArtist) return { ok: true, transitionedFromDoneToInProgress: false };

  let trackedReleaseId: string | null = freshArtist.tracked_release_id ?? null;
  const updates: MusicArtistUpdate = {};

  // Preserve legacy tracked_release_title rows that don't yet have tracked_release_id linked.
  if (!trackedReleaseId && freshArtist.tracked_release_title) {
    const { data: matched } = await getMusicSupabaseClient()
      .from("artist_releases")
      .select("id")
      .eq("artist_id", artist.id)
      .ilike("title", freshArtist.tracked_release_title)
      .limit(1)
      .maybeSingle();
    if (matched?.id) {
      trackedReleaseId = matched.id;
      updates.tracked_release_id = matched.id;
    } else {
      // Keep existing status rather than forcing back to "to_do".
      return { ok: true, transitionedFromDoneToInProgress: false };
    }
  }

  const latestReleaseId = latestRelease?.id ?? null;
  const status: MusicStatus = !trackedReleaseId
    ? "to_do"
    : trackedReleaseId === latestReleaseId
      ? "done"
      : "in_progress";

  const transitionedFromDoneToInProgress = freshArtist.status === "done" && status === "in_progress";

  if (freshArtist.status !== status) {
    updates.status = status;
  }

  if (Object.keys(updates).length === 0) return { ok: true, transitionedFromDoneToInProgress: false };
  const updated = await updateFollowArtist(artist.id, updates);
  return {
    ok: updated !== null,
    transitionedFromDoneToInProgress: updated !== null && transitionedFromDoneToInProgress,
  };
}

/**
 * Xóa nghệ sĩ khỏi danh sách follow (tự động CASCADE xóa các releases trong artist_releases)
 */
export async function deleteFollowArtist(id: string): Promise<boolean> {
  const { error } = await getMusicSupabaseClient()
    .from("follow_artists")
    .delete()
    .eq("id", id)
    .eq("user_id", STATIC_USER_ID);

  if (error) {
    console.error("[Supabase] deleteFollowArtist error:", error.message);
    return false;
  }
  return true;
}

export async function getPlaylistTracks(
  playlistType?: MusicArtistType
): Promise<MusicPlaylistTrack[]> {
  let query = getMusicSupabaseClient()
    .from("music_playlist_tracks")
    .select("*")
    .eq("user_id", STATIC_USER_ID)
    .order("created_at", { ascending: false });

  if (playlistType) {
    query = query.eq("playlist_type", playlistType);
  }

  const { data, error } = await query;
  if (error) {
    if (error.message.includes("music_playlist_tracks")) {
      console.warn("[Supabase] music_playlist_tracks table not yet migrated");
      return [];
    }
    console.error("[Supabase] getPlaylistTracks error:", error.message);
    throw new Error("Unable to load playlist tracks");
  }
  return (data ?? []) as MusicPlaylistTrack[];
}

export interface NewPlaylistTrackInput {
  artist_id?: string | null;
  artist_name: string;
  release_title: string;
  track_title: string;
  track_artists?: string;
  deezer_track_id?: string | null;
  deezer_album_id?: string | null;
  duration_sec?: number;
  cover_url?: string | null;
  preview_url?: string | null;
}

export async function addTracksToPlaylist(
  playlistType: MusicArtistType,
  tracks: NewPlaylistTrackInput[]
): Promise<{ added: MusicPlaylistTrack[]; error?: string }> {
  if (tracks.length === 0) return { added: [] };

  const rows = tracks.map((track) => ({
    user_id: STATIC_USER_ID,
    playlist_type: playlistType,
    artist_id: track.artist_id && isUuid(track.artist_id) ? track.artist_id : null,
    artist_name: track.artist_name.trim(),
    release_title: track.release_title.trim(),
    track_title: track.track_title.trim(),
    track_artists: (track.track_artists ?? track.artist_name).trim(),
    deezer_track_id: track.deezer_track_id ?? null,
    deezer_album_id: track.deezer_album_id ?? null,
    duration_sec: Number.isFinite(track.duration_sec) ? Math.max(0, Math.round(track.duration_sec!)) : 0,
    cover_url: track.cover_url ?? null,
    preview_url: track.preview_url ?? null,
  }));

  const { data, error } = await getMusicSupabaseClient()
    .from("music_playlist_tracks")
    .upsert(rows, {
      onConflict: "user_id,playlist_type,artist_name,track_title",
      ignoreDuplicates: true,
    })
    .select();

  if (error) {
    console.error("[Supabase] addTracksToPlaylist error:", error.message);
    return { added: [], error: error.message };
  }
  return { added: (data ?? []) as MusicPlaylistTrack[] };
}

export async function removePlaylistTrack(id: string): Promise<boolean> {
  const { error } = await getMusicSupabaseClient()
    .from("music_playlist_tracks")
    .delete()
    .eq("id", id)
    .eq("user_id", STATIC_USER_ID);

  if (error) {
    console.error("[Supabase] removePlaylistTrack error:", error.message);
    return false;
  }
  return true;
}

/**
 * Permanently hide a mis-attributed/homonym release for an artist:
 * 1. Appends its title to `follow_artists.excluded_releases` so Sync & Cron skip it.
 * 2. Deletes it from `artist_releases`.
 * 3. Recomputes `latest_release_*` and `status` from remaining releases.
 */
export async function hideArtistRelease(
  artistId: string,
  releaseId: string
): Promise<{ success: boolean; hiddenTitle?: string; error?: string; status?: number }> {
  const supabase = getMusicSupabaseClient();

  const { data: artist, error: artistErr } = await supabase
    .from("follow_artists")
    .select("id, tracked_release_id, excluded_releases")
    .eq("id", artistId)
    .eq("user_id", STATIC_USER_ID)
    .maybeSingle();

  if (artistErr) {
    if (artistErr.message.includes("excluded_releases")) {
      return {
        success: false,
        status: 503,
        error: "Please run supabase-music-excluded-releases.sql in Supabase first.",
      };
    }
    return { success: false, status: 500, error: "Unable to load artist" };
  }
  if (!artist) return { success: false, status: 404, error: "Artist not found" };

  const { data: release, error: relErr } = await supabase
    .from("artist_releases")
    .select("id, title")
    .eq("id", releaseId)
    .eq("artist_id", artistId)
    .maybeSingle();

  if (relErr) return { success: false, status: 500, error: "Unable to load release" };
  if (!release) return { success: false, status: 404, error: "Release not found" };

  const currentExcluded: string[] = Array.isArray(artist.excluded_releases) ? artist.excluded_releases : [];
  const nextKey = normalizeExcludedReleaseKey(release.title);
  const alreadyPresent = currentExcluded.some((t) => normalizeExcludedReleaseKey(t) === nextKey);
  const nextExcluded = alreadyPresent ? currentExcluded : [...currentExcluded, release.title.trim()];

  const { error: delErr } = await supabase
    .from("artist_releases")
    .delete()
    .eq("id", releaseId)
    .eq("artist_id", artistId);
  if (delErr) return { success: false, status: 500, error: "Unable to remove release" };

  const { data: remaining } = await supabase
    .from("artist_releases")
    .select("id, title, type, year, release_date")
    .eq("artist_id", artistId)
    .order("release_date", { ascending: false, nullsFirst: false });

  const sortedRemaining = sortArtistReleases((remaining ?? []) as ArtistRelease[]);
  const latest = sortedRemaining[0] ?? null;
  const clearedTracked = artist.tracked_release_id === releaseId;
  const nextTrackedId = clearedTracked ? null : artist.tracked_release_id;
  const nextStatus = statusFromTrackedRelease(nextTrackedId, sortedRemaining);

  const artistUpdate: Record<string, unknown> = {
    excluded_releases: nextExcluded,
    status: nextStatus,
    latest_release_title: latest?.title ?? null,
    latest_release_type: latest?.type ?? null,
    latest_release_year: latest?.year ?? null,
    latest_release_date: latest?.release_date ?? null,
    updated_at: new Date().toISOString(),
  };
  if (clearedTracked) {
    artistUpdate.tracked_release_id = null;
    artistUpdate.tracked_release_title = null;
    artistUpdate.tracked_release_type = null;
    artistUpdate.tracked_release_year = null;
    artistUpdate.tracked_at = null;
  }

  const { error: updErr } = await supabase
    .from("follow_artists")
    .update(artistUpdate)
    .eq("id", artistId)
    .eq("user_id", STATIC_USER_ID);

  if (updErr) return { success: false, status: 500, error: "Unable to save hidden release" };
  return { success: true, hiddenTitle: release.title };
}

export async function unhideArtistRelease(
  artistId: string,
  title: string
): Promise<{ success: boolean; error?: string; status?: number }> {
  const supabase = getMusicSupabaseClient();
  const { data: artist, error } = await supabase
    .from("follow_artists")
    .select("id, excluded_releases")
    .eq("id", artistId)
    .eq("user_id", STATIC_USER_ID)
    .maybeSingle();

  if (error) {
    if (error.message.includes("excluded_releases")) {
      return { success: false, status: 503, error: "Please run supabase-music-excluded-releases.sql first." };
    }
    return { success: false, status: 500, error: "Unable to load artist" };
  }
  if (!artist) return { success: false, status: 404, error: "Artist not found" };

  const targetKey = normalizeExcludedReleaseKey(title);
  const currentExcluded: string[] = Array.isArray(artist.excluded_releases) ? artist.excluded_releases : [];
  const nextExcluded = currentExcluded.filter((item) => normalizeExcludedReleaseKey(item) !== targetKey);

  const { error: updErr } = await supabase
    .from("follow_artists")
    .update({ excluded_releases: nextExcluded, updated_at: new Date().toISOString() })
    .eq("id", artistId)
    .eq("user_id", STATIC_USER_ID);

  if (updErr) return { success: false, status: 500, error: "Unable to update hidden releases" };
  return { success: true };
}
