import { NextResponse } from "next/server";
import {
  getFollowedArtistById,
  getFollowedArtistForSyncById,
  getFollowedArtistsForSync,
  attachMusicBrainzArtistId,
  isUuid,
  reconcileTrackedReleaseStatus,
  saveMusicBrainzReleasesToDB,
  saveDeezerReleasesToDB,
  updateFollowArtist,
  type MusicSyncArtist,
} from "@/lib/music-server";
import {
  fetchMusicBrainzDiscography,
  findMusicBrainzArtistsBySpotifyIds,
  getMusicBrainzArtist,
  isSpotifyImageUrl,
  resolveArtistImage,
  resolveSpotifyOEmbedImage,
  type MusicBrainzRelease,
} from "@/lib/musicbrainz-server";
import {
  extractDeezerArtistId,
  fetchDeezerDiscography,
  findDeezerArtistByExactName,
  getDeezerArtist,
  type DeezerRelease,
} from "@/lib/deezer-server";
import {
  sendNewMusicReleasesNotification,
  type TelegramMusicReleaseAlert,
} from "@/lib/telegram-server";
import type { MusicArtistType, MusicArtistUpdate } from "@/types";
import { MUSIC_ARTIST_TYPES } from "@/lib/music-server";

export const maxDuration = 60;

const SPOTIFY_ID_RE = /^[A-Za-z0-9]{22}$/;

/**
 * Weekly schedule by Vietnam weekday (Asia/Ho_Chi_Minh, 13:00 VN / 06:00 UTC):
 * - Daily: all starred (`is_starred = true`) artists
 * - Mon (1): RAP (Vietnamese rap weekend drops)
 * - Wed (3): JPOP (New Release Wednesday in Japan)
 * - Fri (5): KPOP (KPOP Friday 11:00-12:00 VN drops)
 * - Sat (6): USUK (New Music Friday full coverage across US/UK timezones)
 * - Sun (0): VPOP (Thu/Fri/Sat evening Vietnamese drops)
 */
const WEEKLY_TYPE_SCHEDULE: Partial<Record<number, MusicArtistType[]>> = {
  0: ["VPOP"],
  1: ["RAP"],
  3: ["JPOP"],
  5: ["KPOP"],
  6: ["USUK"],
};

function getVietnamWeekday(now = new Date()): number {
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return vnTime.getUTCDay();
}

function normalizedDate(date: string | null | undefined): string {
  if (!date) return "0000-01-01";
  if (/^\d{4}$/.test(date)) return `${date}-01-01`;
  if (/^\d{4}-\d{2}$/.test(date)) return `${date}-01`;
  return date;
}

function extractSpotifyId(artist: Pick<MusicSyncArtist, "spotify_artist_id" | "spotify_url">): string | null {
  if (SPOTIFY_ID_RE.test(artist.spotify_artist_id)) return artist.spotify_artist_id;
  const fromUrl = artist.spotify_url?.match(/open\.spotify\.com\/artist\/([A-Za-z0-9]{22})/)?.[1];
  return fromUrl ?? null;
}

function latestReleaseUpdates(
  artist: MusicSyncArtist,
  latest: Pick<MusicBrainzRelease | DeezerRelease, "title" | "type" | "year" | "release_date">
): MusicArtistUpdate | null {
  if (artist.latest_release_date && normalizedDate(latest.release_date) < normalizedDate(artist.latest_release_date)) return null;
  const unchanged = artist.latest_release_title === latest.title
    && artist.latest_release_type === latest.type
    && artist.latest_release_year === latest.year
    && artist.latest_release_date === latest.release_date;
  if (unchanged) return null;
  return {
    latest_release_title: latest.title,
    latest_release_type: latest.type,
    latest_release_year: latest.year,
    latest_release_date: latest.release_date,
    latest_release_checked_at: new Date().toISOString(),
  };
}

/**
 * Priority for artist avatar:
 * 1. Keep existing Spotify CDN image (never overwrite with Deezer/Wikimedia).
 * 2. Spotify oEmbed if the artist has a Spotify ID/URL.
 * 3. Deezer CDN image as fast, up-to-date fallback.
 */
async function resolvePreferredArtistImage(
  artist: MusicSyncArtist,
  deezerImageUrl: string | null
): Promise<string | null> {
  if (isSpotifyImageUrl(artist.image_url)) return null;

  const spotifyId = extractSpotifyId(artist);
  if (spotifyId) {
    const spotifyOEmbed = await resolveSpotifyOEmbedImage(spotifyId);
    if (spotifyOEmbed && spotifyOEmbed !== artist.image_url) return spotifyOEmbed;
  }

  if (deezerImageUrl && (!artist.image_url || artist.image_url.includes("wikimedia.org"))) {
    return deezerImageUrl;
  }
  return null;
}

async function resolveDeezerArtistForSync(artist: MusicSyncArtist): Promise<{
  deezerId: string;
  image_url: string | null;
} | null> {
  const directId = extractDeezerArtistId(artist.spotify_artist_id);
  if (directId) {
    if (!artist.image_url) {
      const meta = await getDeezerArtist(directId).catch(() => null);
      return { deezerId: directId, image_url: meta?.image_url ?? null };
    }
    return { deezerId: directId, image_url: null };
  }
  const matched = await findDeezerArtistByExactName(artist.artist_name);
  if (!matched) return null;
  return {
    deezerId: matched.deezer_artist_id,
    image_url: matched.image_url,
  };
}

async function syncArtistViaDeezer(
  artist: MusicSyncArtist,
  latestOnly: boolean
): Promise<{ releasesCount: number; newReleaseAlert: TelegramMusicReleaseAlert | null } | null> {
  const deezer = await resolveDeezerArtistForSync(artist);
  if (!deezer) return null;

  const discography = await fetchDeezerDiscography(deezer.deezerId);
  const latest = discography[0];
  if (!latest) return null;

  if (latestOnly && artist.latest_release_date && normalizedDate(latest.release_date) < normalizedDate(artist.latest_release_date)) {
    return { releasesCount: discography.length, newReleaseAlert: null };
  }

  const saved = await saveDeezerReleasesToDB(
    artist.id,
    artist.spotify_artist_id || `dz_${deezer.deezerId}`,
    latestOnly ? [latest] : discography,
    latestOnly
  );
  if (!saved.success) throw new Error(`Failed to save Deezer releases for ${artist.artist_name}`);

  const updates = latestReleaseUpdates(artist, latest) ?? {};
  const preferredImage = await resolvePreferredArtistImage(artist, deezer.image_url);
  if (preferredImage) updates.image_url = preferredImage;

  if (Object.keys(updates).length && !await updateFollowArtist(artist.id, updates)) {
    throw new Error(`Failed to update ${artist.artist_name}`);
  }
  let newReleaseAlert: TelegramMusicReleaseAlert | null = null;
  if (!latestOnly || saved.changed) {
    const reconcile = await reconcileTrackedReleaseStatus(artist);
    if (!reconcile.ok) throw new Error("Status update failed");
    if (reconcile.transitionedFromDoneToInProgress) {
      newReleaseAlert = {
        artistName: artist.artist_name,
        artistType: artist.country,
        isStarred: Boolean(artist.is_starred),
        followerCount: artist.follower_count,
        popularity: artist.popularity,
        releaseTitle: latest.title,
        releaseType: latest.type,
        releaseYear: latest.year,
        releaseDate: latest.release_date,
        coverUrl: latest.cover_url,
      };
    }
  }
  return { releasesCount: discography.length, newReleaseAlert };
}

async function syncArtistViaMusicBrainz(
  artist: MusicSyncArtist,
  latestOnly: boolean
): Promise<{ releasesCount: number; newReleaseAlert: TelegramMusicReleaseAlert | null }> {
  let targetArtist = artist;
  if (!targetArtist.musicbrainz_artist_id && SPOTIFY_ID_RE.test(targetArtist.spotify_artist_id)) {
    const matches = await findMusicBrainzArtistsBySpotifyIds([targetArtist.spotify_artist_id]);
    const mbid = matches.get(targetArtist.spotify_artist_id);
    if (mbid && await attachMusicBrainzArtistId(targetArtist.id, mbid)) {
      targetArtist = { ...targetArtist, musicbrainz_artist_id: mbid };
    }
  }
  if (!targetArtist.musicbrainz_artist_id) {
    throw new Error(`No verified catalog match for ${targetArtist.artist_name}`);
  }

  const [discography, artistMetadata] = await Promise.all([
    fetchMusicBrainzDiscography(targetArtist.musicbrainz_artist_id),
    latestOnly || (isSpotifyImageUrl(targetArtist.image_url) && targetArtist.spotify_url)
      ? Promise.resolve(null)
      : getMusicBrainzArtist(targetArtist.musicbrainz_artist_id),
  ]);
  const latest = discography[0];
  if (!latest) throw new Error(`MusicBrainz returned no releases for ${targetArtist.artist_name}`);

  if (latestOnly && targetArtist.latest_release_date && normalizedDate(latest.release_date) < normalizedDate(targetArtist.latest_release_date)) {
    return { releasesCount: discography.length, newReleaseAlert: null };
  }

  const saved = await saveMusicBrainzReleasesToDB(
    targetArtist.id,
    targetArtist.musicbrainz_artist_id,
    latestOnly ? [latest] : discography,
    latestOnly
  );
  if (!saved.success) throw new Error(`Failed to save releases for ${targetArtist.artist_name}`);

  const updates = latestReleaseUpdates(targetArtist, latest) ?? {};
  if (artistMetadata?.spotifyId && !targetArtist.spotify_url) {
    updates.spotify_url = `https://open.spotify.com/artist/${artistMetadata.spotifyId}`;
  }
  if (artistMetadata && !isSpotifyImageUrl(targetArtist.image_url)) {
    const imageUrl = await resolveArtistImage(artistMetadata.wikidataId, artistMetadata.spotifyId);
    if (imageUrl && imageUrl !== targetArtist.image_url) updates.image_url = imageUrl;
  }

  if (Object.keys(updates).length && !await updateFollowArtist(targetArtist.id, updates)) {
    throw new Error(`Failed to update ${targetArtist.artist_name}`);
  }
  let newReleaseAlert: TelegramMusicReleaseAlert | null = null;
  if (!latestOnly || saved.changed) {
    const reconcile = await reconcileTrackedReleaseStatus(targetArtist);
    if (!reconcile.ok) throw new Error("Status update failed");
    if (reconcile.transitionedFromDoneToInProgress) {
      newReleaseAlert = {
        artistName: targetArtist.artist_name,
        artistType: targetArtist.country,
        isStarred: Boolean(targetArtist.is_starred),
        followerCount: targetArtist.follower_count,
        popularity: targetArtist.popularity,
        releaseTitle: latest.title,
        releaseType: latest.type,
        releaseYear: latest.year,
        releaseDate: latest.release_date,
        coverUrl: latest.cover_url,
      };
    }
  }
  return { releasesCount: discography.length, newReleaseAlert };
}

async function syncArtist(artist: MusicSyncArtist, latestOnly: boolean) {
  try {
    const deezerResult = await syncArtistViaDeezer(artist, latestOnly);
    if (deezerResult) return { ...deezerResult, source: "deezer" as const };
  } catch (error) {
    // If Deezer fails and the artist has a MusicBrainz ID, fall back gracefully.
    if (!artist.musicbrainz_artist_id) throw error;
    console.warn(`[Music sync] Deezer failed for ${artist.artist_name}, falling back to MusicBrainz:`, error);
  }
  const mbResult = await syncArtistViaMusicBrainz(artist, latestOnly);
  return { ...mbResult, source: "musicbrainz" as const };
}

interface SyncAllSummary {
  success: boolean;
  error?: string;
  synced: number;
  total: number;
  failed: number;
  failedArtists: string[];
  unmatched: number;
  unmatchedArtists: string[];
  notified?: number;
  telegramSent?: boolean;
}

async function runSyncAll(
  onProgress?: (event: {
    type: "start" | "progress";
    current: number;
    total: number;
    artistName?: string;
    status?: "synced" | "failed";
  }) => void,
  filterFn?: (artist: MusicSyncArtist) => boolean
): Promise<{ status: number; summary: SyncAllSummary }> {
  const allArtists = await getFollowedArtistsForSync();
  const artists = filterFn ? allArtists.filter(filterFn) : allArtists;
  const total = artists.length;
  onProgress?.({ type: "start", current: 0, total });

  let synced = 0;
  const failedArtists: string[] = [];
  const telegramAlerts: TelegramMusicReleaseAlert[] = [];

  for (let i = 0; i < artists.length; i += 1) {
    const artist = artists[i];
    try {
      const result = await syncArtist(artist, true);
      synced += 1;
      if (result.newReleaseAlert) {
        telegramAlerts.push(result.newReleaseAlert);
      }
      onProgress?.({
        type: "progress",
        current: i + 1,
        total,
        artistName: artist.artist_name,
        status: "synced",
      });
    } catch (error) {
      console.error(`[Music sync] ${artist.artist_name}:`, error);
      failedArtists.push(artist.artist_name);
      onProgress?.({
        type: "progress",
        current: i + 1,
        total,
        artistName: artist.artist_name,
        status: "failed",
      });
    }
  }

  const telegramResult = telegramAlerts.length > 0
    ? await sendNewMusicReleasesNotification(telegramAlerts)
    : { sent: false };

  if (total > 0 && synced === 0) {
    return {
      status: 502,
      summary: {
        success: false,
        error: "Music sync failed for all artists",
        synced: 0,
        total,
        failed: failedArtists.length,
        failedArtists,
        unmatched: 0,
        unmatchedArtists: [],
        notified: 0,
        telegramSent: false,
      },
    };
  }

  return {
    status: 200,
    summary: {
      success: true,
      synced,
      total,
      failed: failedArtists.length,
      failedArtists,
      unmatched: 0,
      unmatchedArtists: [],
      notified: telegramAlerts.length,
      telegramSent: telegramResult.sent,
    },
  };
}

function streamSyncAll() {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      };
      try {
        const { summary } = await runSyncAll((event) => send(event));
        send({ type: "done", ...summary });
      } catch (error) {
        console.error("[Music sync stream]", error);
        send({ type: "done", success: false, error: "Music sync failed", synced: 0, total: 0, failed: 0, failedArtists: [], unmatched: 0, unmatchedArtists: [] });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
  }
  if (body.id !== undefined && !isUuid(body.id)) {
    return NextResponse.json({ success: false, error: "Invalid artist ID" }, { status: 400 });
  }
  try {
    const artistId = typeof body.id === "string" ? body.id : null;
    if (!artistId) {
      if (body.stream === true) return streamSyncAll();
      const { status, summary } = await runSyncAll();
      return NextResponse.json(summary, { status });
    }

    const artist = await getFollowedArtistForSyncById(artistId);
    if (!artist) return NextResponse.json({ success: false, error: "Artist not found" }, { status: 404 });

    const result = await syncArtist(artist, false);
    const telegramResult = result.newReleaseAlert
      ? await sendNewMusicReleasesNotification([result.newReleaseAlert])
      : { sent: false };
    const refreshedArtist = await getFollowedArtistById(artist.id);
    return NextResponse.json({
      success: true,
      data: refreshedArtist,
      synced: 1,
      releasesCount: result.releasesCount,
      source: result.source,
      notified: result.newReleaseAlert ? 1 : 0,
      telegramSent: telegramResult.sent,
      savedToDB: true,
    });
  } catch (error) {
    console.error("[Music sync]", error);
    if (error instanceof Error && (error.message.startsWith("MusicBrainz returned no releases") || error.message.startsWith("Deezer returned no releases"))) {
      return NextResponse.json({ success: false, error: "No eligible releases found for this artist" }, { status: 422 });
    }
    if (error instanceof Error && error.message.startsWith("No verified catalog match")) {
      return NextResponse.json({ success: false, error: "No verified catalog match for this artist" }, { status: 422 });
    }
    return NextResponse.json(
      { success: false, error: "Music sync failed" },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET ?? process.env.BOT_CRON_SECRET;
  if (!cronSecret) {
    console.error("[Music cron] Missing CRON_SECRET");
    return NextResponse.json({ success: false, error: "Cron is not configured" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const forceAll = searchParams.get("all") === "true";
    const onlyStarred = searchParams.get("starred") === "true";
    const explicitType = searchParams.get("type")?.trim().toUpperCase();

    if (explicitType && !MUSIC_ARTIST_TYPES.includes(explicitType as MusicArtistType)) {
      return NextResponse.json({ success: false, error: "Invalid artist type filter" }, { status: 400 });
    }

    const scheduledTypes = WEEKLY_TYPE_SCHEDULE[getVietnamWeekday()] ?? [];
    const filterFn = forceAll
      ? undefined
      : onlyStarred
        ? (artist: MusicSyncArtist) => Boolean(artist.is_starred)
        : explicitType
          ? (artist: MusicSyncArtist) => artist.country === explicitType
          : (artist: MusicSyncArtist) => Boolean(artist.is_starred) || scheduledTypes.includes(artist.country);

    const { status, summary } = await runSyncAll(undefined, filterFn);
    return NextResponse.json(
      { ...summary, scheduledTypes: forceAll ? MUSIC_ARTIST_TYPES : explicitType ? [explicitType] : scheduledTypes },
      { status }
    );
  } catch (error) {
    console.error("[Music cron]", error);
    return NextResponse.json(
      { success: false, error: "Cron sync failed" },
      { status: 500 }
    );
  }
}
