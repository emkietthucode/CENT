import { NextResponse } from "next/server";
import {
  getFollowedArtistById,
  getFollowedArtists,
  reconcileTrackedReleaseStatus,
  saveArtistReleasesToDB,
  updateFollowArtist,
} from "@/lib/music-server";
import { fetchSpotifyDiscography, type SpotifyReleaseItem } from "@/lib/spotify-server";
import type { MusicArtist, MusicArtistUpdate } from "@/types";

function latestReleaseUpdates(latest: SpotifyReleaseItem): MusicArtistUpdate {
  return {
    latest_release_title: latest.title,
    latest_release_type: latest.type,
    latest_release_year: latest.year,
    latest_release_date: latest.release_date,
    latest_release_checked_at: new Date().toISOString(),
  };
}

async function syncArtist(artist: MusicArtist) {
  const discography = await fetchSpotifyDiscography(artist.spotify_artist_id);
  if (discography.length === 0) throw new Error(`Spotify returned no releases for ${artist.artist_name}`);

  const saved = await saveArtistReleasesToDB(artist.id, artist.spotify_artist_id, discography);
  if (!saved) throw new Error(`Failed to save releases for ${artist.artist_name}`);

  await updateFollowArtist(artist.id, latestReleaseUpdates(discography[0]));
  await reconcileTrackedReleaseStatus(artist.id);

  return {
    artist: await getFollowedArtistById(artist.id),
    releasesCount: discography.length,
  };
}

async function syncAllArtists() {
  const artists = (await getFollowedArtists()).filter(
    (artist) => artist.spotify_artist_id && !artist.spotify_artist_id.startsWith("local_")
  );
  const results: MusicArtist[] = [];
  let failed = 0;

  for (const artist of artists) {
    try {
      const result = await syncArtist(artist);
      if (result.artist) results.push(result.artist);
      else failed += 1;
    } catch (error) {
      console.error(`[Music sync] ${artist.artist_name}:`, error);
      failed += 1;
    }
  }

  if (artists.length > 0 && results.length === 0) {
    return NextResponse.json(
      { success: false, error: "Spotify data could not be synced for any artist", total: artists.length },
      { status: 502 }
    );
  }

  return NextResponse.json({ success: true, synced: results.length, total: artists.length, failed, data: results });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const artistId = typeof body.id === "string" ? body.id : null;
    if (!artistId) return syncAllArtists();

    const artist = (await getFollowedArtists()).find((item) => item.id === artistId);
    if (!artist) return NextResponse.json({ success: false, error: "Artist not found" }, { status: 404 });
    if (!artist.spotify_artist_id || artist.spotify_artist_id.startsWith("local_")) {
      return NextResponse.json(
        { success: false, error: "This artist does not have a valid Spotify ID" },
        { status: 400 }
      );
    }

    const result = await syncArtist(artist);
    return NextResponse.json({
      success: true,
      data: result.artist,
      synced: 1,
      releasesCount: result.releasesCount,
      savedToDB: true,
    });
  } catch (error) {
    console.error("[Music sync]", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Sync failed" },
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
    return await syncAllArtists();
  } catch (error) {
    console.error("[Music cron]", error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Cron sync failed" },
      { status: 500 }
    );
  }
}
