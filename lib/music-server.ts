import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { STATIC_USER_ID } from "@/lib/supabase";
import type { ArtistRelease, MusicArtist, MusicArtistType, NewMusicArtist, MusicArtistUpdate, MusicGender, MusicStatus, MusicReleaseType } from "@/types";
import type { SpotifyReleaseItem } from "@/lib/spotify-server";
import { cleanSpotifyArtistId } from "@/lib/spotify-server";

let musicSupabaseClient: SupabaseClient | null = null;

export const MUSIC_ARTIST_TYPES: MusicArtistType[] = ["KPOP", "USUK", "VPOP", "RAP", "JPOP"];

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
    .select("*, releases:artist_releases(*)")
    .eq("user_id", STATIC_USER_ID)
    .order("artist_name", { ascending: true });

  if (error) {
    console.error("[Supabase] getFollowedArtists error:", error.message);
    throw new Error("Unable to load followed artists");
  }
  return (data ?? []).map((artist) => {
    const releases = sortArtistReleases(artist.releases);
    return {
      ...artist,
      country: normalizeMusicArtistType(artist.country),
      status: statusFromTrackedRelease(artist.tracked_release_id, releases),
      releases,
    };
  });
}

function normalizeReleaseDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "0000-01-01";
  const parts = dateStr.split("-");
  if (parts.length === 1) return `${parts[0]}-01-01`;
  if (parts.length === 2) return `${parts[0]}-${parts[1].padStart(2, "0")}-01`;
  return dateStr;
}

function sortArtistReleases(releases: ArtistRelease[] | null | undefined): ArtistRelease[] {
  return [...(releases ?? [])].sort((a, b) =>
    normalizeReleaseDate(b.release_date).localeCompare(normalizeReleaseDate(a.release_date))
  );
}

function statusFromTrackedRelease(
  trackedReleaseId: string | null | undefined,
  releases: ArtistRelease[]
): MusicStatus {
  if (!trackedReleaseId) return "to_do";
  return releases[0]?.id === trackedReleaseId ? "done" : "in_progress";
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
    data.releases = sortArtistReleases(data.releases);
    data.country = normalizeMusicArtistType(data.country);
    data.status = statusFromTrackedRelease(data.tracked_release_id, data.releases);
  }

  return data;
}

/**
 * Thêm nghệ sĩ mới vào bảng follow_artists
 */
export async function addFollowArtist(artist: Partial<NewMusicArtist>): Promise<MusicArtist | null> {
  const cleanId = cleanSpotifyArtistId(artist.spotify_artist_id || "") || `local_${Date.now()}`;

  const payload = {
    user_id: STATIC_USER_ID,
    spotify_artist_id: cleanId,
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
    tracked_at: artist.tracked_at || new Date().toISOString(),
    latest_release_title: artist.latest_release_title || null,
    latest_release_type: artist.latest_release_type || null,
    latest_release_year: artist.latest_release_year || null,
    latest_release_date: artist.latest_release_date || null,
    latest_release_checked_at: artist.latest_release_checked_at || null,
  };

  // Try upsert first
  const { data, error } = await getMusicSupabaseClient()
    .from("follow_artists")
    .upsert([payload], { onConflict: "user_id,spotify_artist_id" })
    .select()
    .single();

  if (!error && data) return data;

  console.warn("[Supabase] addFollowArtist upsert error, falling back to insert:", error?.message);

  // Fallback insert if ON CONFLICT index does not exist in DB
  const { data: insertData, error: insertError } = await getMusicSupabaseClient()
    .from("follow_artists")
    .insert([payload])
    .select()
    .single();

  if (insertError) {
    console.error("[Supabase] addFollowArtist insert fallback error:", insertError.message);
    return null;
  }

  return insertData;
}

/**
 * Lưu danh sách đĩa nhạc của nghệ sĩ vào bảng artist_releases trong Supabase DB
 */
export async function saveArtistReleasesToDB(
  artistId: string,
  spotifyArtistId: string,
  releases: SpotifyReleaseItem[]
): Promise<boolean> {
  if (releases.length === 0) return true;

  const cleanId = cleanSpotifyArtistId(spotifyArtistId);

  const rows = releases.map((rel) => ({
    artist_id: artistId,
    spotify_artist_id: cleanId,
    spotify_album_id: rel.spotify_album_id,
    title: rel.title,
    type: rel.type,
    year: rel.year,
    release_date: rel.release_date,
    cover_url: rel.cover_url,
    total_tracks: rel.total_tracks,
    sources_verified: ["spotify"],
  }));

  // 1. Thu nghiem upsert voi constraint (artist_id, title, type, year)
  const { error: upsertError } = await getMusicSupabaseClient()
    .from("artist_releases")
    .upsert(rows, { onConflict: "artist_id,title,type,year" });

  if (!upsertError) return true;

  console.warn("[Supabase] saveArtistReleasesToDB upsert failed, trying delete + insert fallback:", upsertError.message);

  // 2. Fallback: Xoa sach dia nhac cu cua artist roi insert lai bat chap constraint
  const { error: deleteError } = await getMusicSupabaseClient()
    .from("artist_releases")
    .delete()
    .eq("artist_id", artistId);

  if (deleteError) {
    console.error("[Supabase] saveArtistReleasesToDB delete step error:", deleteError.message);
  }

  const { error: insertError } = await getMusicSupabaseClient()
    .from("artist_releases")
    .insert(rows);

  if (insertError) {
    console.error("[Supabase] saveArtistReleasesToDB insert fallback error:", insertError.message);
    return false;
  }

  return true;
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
    return updateFollowArtist(artistId, {
      tracked_release_id: null,
      tracked_release_title: null,
      tracked_release_type: null,
      tracked_release_year: null,
      tracked_at: null,
      status: "to_do",
    });
  }

  const { data: releases, error } = await getMusicSupabaseClient()
    .from("artist_releases")
    .select("id, title, type, year, release_date")
    .eq("artist_id", artistId)
    .order("release_date", { ascending: false });

  const release = releases?.find((item) => item.id === releaseId);
  const latestRelease = releases?.[0];
  if (error || !release || !latestRelease) {
    console.error("[Supabase] updateTrackedRelease release lookup error:", error?.message);
    return null;
  }

  return updateFollowArtist(artistId, {
    tracked_release_id: release.id,
    tracked_release_title: release.title,
    tracked_release_type: release.type,
    tracked_release_year: release.year,
    tracked_at: new Date().toISOString(),
    status: release.id === latestRelease.id ? "done" : "in_progress",
  });
}

export async function reconcileTrackedReleaseStatus(
  artistId: string
): Promise<MusicArtist | null> {
  const artist = await getFollowedArtistById(artistId);
  if (!artist) return null;

  const latestReleaseId = artist.releases?.[0]?.id ?? null;
  const status: MusicStatus = !artist.tracked_release_id
    ? "to_do"
    : artist.tracked_release_id === latestReleaseId
      ? "done"
      : "in_progress";

  if (artist.status === status) return artist;
  const updated = await updateFollowArtist(artistId, { status });
  return updated ? { ...artist, ...updated, releases: artist.releases } : null;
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

/**
 * Chuyển đổi nhãn tiếng Việt từ album.csv sang enum chuẩn
 */
export function parseStatusFromVN(statusStr: string): MusicStatus {
  const normalized = (statusStr || "").toLowerCase().trim();
  if (normalized.includes("hoàn thành") || normalized.includes("đã hoàn")) return "done";
  if (normalized.includes("thực hiện") || normalized.includes("đang")) return "in_progress";
  return "to_do";
}

export function parseGenderFromVN(genderStr: string): MusicGender {
  const normalized = (genderStr || "").toLowerCase().trim();
  if (normalized === "nam") return "male";
  if (normalized === "nữ" || normalized === "nu") return "female";
  if (normalized === "nhóm" || normalized === "mix" || normalized === "ban nhạc") return "mix";
  return "unknown";
}

export function parseReleaseType(typeStr: string): MusicReleaseType {
  const normalized = (typeStr || "").toLowerCase().trim();
  if (normalized === "single") return "single";
  if (normalized === "ep") return "ep";
  if (normalized === "album") return "album";
  return "other";
}
