/**
 * Spotify Server-Side Utilities
 * Chỉ chạy server-side — không expose client_secret ra browser.
 */

import "server-only";

// ─── Token Cache ────────────────────────────────────────────────────────────────

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

/**
 * Lấy Spotify access token (Client Credentials Flow).
 * Token được cache trong bộ nhớ cho đến khi hết hạn.
 */
export async function getSpotifyAccessToken(): Promise<string | null> {
  if (cachedToken && Date.now() < tokenExpiresAt) {
    return cachedToken;
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    console.error("[Spotify] Missing SPOTIFY_CLIENT_ID or SPOTIFY_CLIENT_SECRET in environment variables");
    return null;
  }

  try {
    const res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      },
      body: "grant_type=client_credentials",
    });

    if (!res.ok) {
      console.error("[Spotify] Token request failed:", res.status, await res.text());
      return null;
    }

    const json = await res.json();
    cachedToken = json.access_token;
    // Hết hạn sớm 60s để an toàn
    tokenExpiresAt = Date.now() + (json.expires_in - 60) * 1000;
    return cachedToken;
  } catch (err) {
    console.error("[Spotify] Token fetch error:", err);
    return null;
  }
}

/**
 * Clean Spotify Artist ID by removing prefixes or full URLs if pasted accidentally
 */
export function cleanSpotifyArtistId(rawId: string): string {
  if (!rawId) return "";
  let clean = rawId.trim();
  if (clean.includes("spotify.com/artist/")) {
    clean = clean.split("spotify.com/artist/")[1]?.split("?")[0] ?? clean;
  }
  return clean.replace(/^spotify:artist:/, "").replace(/\/+$/, "");
}

// ─── Search Artists ──────────────────────────────────────────────────────────────

export interface SpotifySearchArtist {
  spotify_artist_id: string;
  artist_name: string;
  image_url: string | null;
  spotify_url: string | null;
  genres: string[];
  follower_count: number;
  popularity: number;
}

/**
 * Tìm kiếm nghệ sĩ trên Spotify. Trả về danh sách tối đa `limit` kết quả.
 */
export async function searchSpotifyArtists(
  query: string,
  limit = 8
): Promise<SpotifySearchArtist[]> {
  const token = await getSpotifyAccessToken();
  if (!token) return [];

  try {
    const params = new URLSearchParams({
      q: query,
      type: "artist",
      limit: String(limit),
    });

    const res = await fetch(
      `https://api.spotify.com/v1/search?${params.toString()}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!res.ok) {
      console.error("[Spotify] Search failed:", res.status);
      return [];
    }

    const json = await res.json();
    const items: any[] = json?.artists?.items ?? [];

    return items.map((item) => ({
      spotify_artist_id: item.id,
      artist_name: item.name,
      image_url: item.images?.[0]?.url ?? null,
      spotify_url: item.external_urls?.spotify ?? null,
      genres: item.genres ?? [],
      follower_count: item.followers?.total ?? 0,
      popularity: item.popularity ?? 0,
    }));
  } catch (err) {
    console.error("[Spotify] Search error:", err);
    return [];
  }
}

// ─── Fetch Full Discography ─────────────────────────────────────────────────────

export interface SpotifyReleaseItem {
  spotify_album_id: string;
  title: string;
  type: "single" | "ep" | "album" | "other";
  year: number;
  release_date: string;
  cover_url: string | null;
  total_tracks: number;
}

/**
 * Map Spotify album_type → our MusicReleaseType.
 * Spotify gộp cả single lẫn EP vào album_type = "single",
 * phân biệt bằng total_tracks (EP thường > 3 tracks).
 */
function mapSpotifyAlbumType(
  albumType: string,
  totalTracks: number
): "single" | "ep" | "album" | "other" {
  const t = (albumType ?? "").toLowerCase();
  if (t === "single") return totalTracks > 3 ? "ep" : "single";
  if (t === "album") return "album";
  if (t === "compilation") return "other";
  return "other";
}

/**
 * Chuẩn hóa ngày phát hành để so sánh chính xác theo thứ tự thời gian.
 * "2024" -> "2024-01-01", "2024-05" -> "2024-05-01"
 */
function normalizeReleaseDate(dateStr: string): string {
  if (!dateStr) return "0000-01-01";
  const parts = dateStr.split("-");
  if (parts.length === 1) return `${parts[0]}-01-01`;
  if (parts.length === 2) return `${parts[0]}-${parts[1].padStart(2, "0")}-01`;
  return dateStr;
}

/**
 * Lấy toàn bộ danh sách đĩa nhạc (album, EP, single) của 1 nghệ sĩ từ Spotify.
 * Sắp xếp mới nhất xếp trước (release_date desc).
 */
export async function fetchSpotifyDiscography(
  rawArtistId: string
): Promise<SpotifyReleaseItem[]> {
  const cleanId = cleanSpotifyArtistId(rawArtistId);
  if (!cleanId) return [];

  const token = await getSpotifyAccessToken();
  if (!token) {
    console.error(`[Spotify] Cannot fetch discography for ${cleanId}: No Spotify token`);
    return [];
  }

  try {
    const items: any[] = [];
    let offset = 0;

    // Spotify currently limits this endpoint to 10 albums per page. Follow the
    // response pagination so artists with a larger discography remain complete.
    while (true) {
      const params = new URLSearchParams({
        include_groups: "album,single,compilation",
        limit: "10",
        offset: String(offset),
        market: "VN",
      });
      const res = await fetch(
        `https://api.spotify.com/v1/artists/${cleanId}/albums?${params.toString()}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (!res.ok) {
        console.error(`[Spotify] Fetch discography failed for ${cleanId}: HTTP ${res.status}`);
        return [];
      }

      const json = await res.json();
      const pageItems: any[] = json?.items ?? [];
      items.push(...pageItems);

      if (!json?.next || pageItems.length === 0) break;
      offset += pageItems.length;
    }

    // Sort by release_date descending (newest first)
    items.sort((a, b) => {
      const dateA = normalizeReleaseDate(a.release_date ?? "");
      const dateB = normalizeReleaseDate(b.release_date ?? "");
      return dateB.localeCompare(dateA);
    });

    // Deduplicate by normalized title
    const seen = new Set<string>();
    const results: SpotifyReleaseItem[] = [];

    for (const item of items) {
      const title = item.name ?? "Unknown";
      const normKey = title.toLowerCase().trim();
      if (seen.has(normKey)) continue;
      seen.add(normKey);

      const releaseDate: string = item.release_date ?? "";
      const year = releaseDate ? parseInt(releaseDate.substring(0, 4), 10) : 0;
      const totalTracks = item.total_tracks ?? 1;

      results.push({
        spotify_album_id: item.id,
        title,
        type: mapSpotifyAlbumType(item.album_type, totalTracks),
        year: year || new Date().getFullYear(),
        release_date: releaseDate,
        cover_url: item.images?.[0]?.url ?? null,
        total_tracks: totalTracks,
      });
    }

    return results;
  } catch (err) {
    console.error("[Spotify] Fetch discography error:", err);
    return [];
  }
}

/**
 * Lấy bản phát hành mới nhất của nghệ sĩ từ Spotify.
 */
export async function fetchLatestRelease(
  spotifyArtistId: string
): Promise<SpotifyReleaseItem | null> {
  const discography = await fetchSpotifyDiscography(spotifyArtistId);
  return discography.length > 0 ? discography[0] : null;
}
