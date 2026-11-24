/**
 * Spotify Server-Side Utilities
 * Server-only — never expose client_secret to the browser.
 */

import "server-only";

let cachedToken: string | null = null;
let tokenExpiresAt = 0;

/**
 * Fetch Spotify access token via Client Credentials Flow (in-memory cached).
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
      console.error("[Spotify] Token request failed:", res.status);
      return null;
    }

    const json = (await res.json()) as { access_token: string; expires_in: number };
    cachedToken = json.access_token;
    tokenExpiresAt = Date.now() + (json.expires_in - 60) * 1000;
    return cachedToken;
  } catch (err) {
    console.error("[Spotify] Token fetch error:", err);
    return null;
  }
}

/**
 * Clean Spotify Artist ID by removing prefixes or full URLs if pasted accidentally.
 */
export function cleanSpotifyArtistId(rawId: string): string {
  if (!rawId) return "";
  let clean = rawId.trim();
  if (clean.includes("spotify.com/artist/")) {
    clean = clean.split("spotify.com/artist/")[1]?.split("?")[0] ?? clean;
  }
  return clean.replace(/^spotify:artist:/, "").replace(/\/+$/, "");
}
