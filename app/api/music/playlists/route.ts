import { NextResponse } from "next/server";
import {
  addTracksToPlaylist,
  getPlaylistTracks,
  isUuid,
  MUSIC_ARTIST_TYPES,
  removePlaylistTrack,
  type NewPlaylistTrackInput,
} from "@/lib/music-server";
import type { MusicArtistType } from "@/types";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawType = searchParams.get("type")?.trim().toUpperCase();
    if (rawType && !MUSIC_ARTIST_TYPES.includes(rawType as MusicArtistType)) {
      return NextResponse.json({ success: false, error: "Invalid playlist type" }, { status: 400 });
    }
    const tracks = await getPlaylistTracks(rawType ? (rawType as MusicArtistType) : undefined);
    return NextResponse.json({ success: true, data: tracks });
  } catch (error) {
    console.error("[Music playlists GET]", error);
    return NextResponse.json({ success: false, error: "Unable to load playlists" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
    }

    const playlistType = String(body.playlist_type ?? "").trim().toUpperCase();
    if (!MUSIC_ARTIST_TYPES.includes(playlistType as MusicArtistType)) {
      return NextResponse.json(
        { success: false, error: "playlist_type must be KPOP, USUK, VPOP, RAP, or JPOP" },
        { status: 400 }
      );
    }

    const rawTracks: unknown[] = Array.isArray(body.tracks)
      ? body.tracks
      : body.track && typeof body.track === "object"
        ? [body.track]
        : [];

    if (rawTracks.length === 0 || rawTracks.length > 100) {
      return NextResponse.json(
        { success: false, error: "Provide between 1 and 100 tracks" },
        { status: 400 }
      );
    }

    const tracks: NewPlaylistTrackInput[] = [];
    for (const item of rawTracks) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const artistName = typeof record.artist_name === "string" ? record.artist_name.trim() : "";
      const releaseTitle = typeof record.release_title === "string" ? record.release_title.trim() : "";
      const trackTitle = typeof record.track_title === "string" ? record.track_title.trim() : "";
      if (!artistName || !releaseTitle || !trackTitle) continue;
      tracks.push({
        artist_id: typeof record.artist_id === "string" ? record.artist_id : null,
        artist_name: artistName,
        release_title: releaseTitle,
        track_title: trackTitle,
        track_artists: typeof record.track_artists === "string" ? record.track_artists : artistName,
        deezer_track_id: typeof record.deezer_track_id === "string" ? record.deezer_track_id : null,
        deezer_album_id: typeof record.deezer_album_id === "string" ? record.deezer_album_id : null,
        duration_sec: typeof record.duration_sec === "number" ? record.duration_sec : 0,
        cover_url: typeof record.cover_url === "string" ? record.cover_url : null,
        preview_url: typeof record.preview_url === "string" ? record.preview_url : null,
      });
    }

    if (tracks.length === 0) {
      return NextResponse.json({ success: false, error: "No valid tracks provided" }, { status: 400 });
    }

    const result = await addTracksToPlaylist(playlistType as MusicArtistType, tracks);
    if (result.error) {
      const hint = result.error.includes("music_playlist_tracks")
        ? "Please run supabase-music-playlists.sql in Supabase SQL Editor first."
        : "Unable to add tracks to playlist";
      return NextResponse.json({ success: false, error: hint }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      data: result.added,
      addedCount: result.added.length,
      playlistType,
    });
  } catch (error) {
    console.error("[Music playlists POST]", error);
    return NextResponse.json({ success: false, error: "Unable to add to playlist" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!isUuid(id)) {
      return NextResponse.json({ success: false, error: "Invalid track ID" }, { status: 400 });
    }
    const success = await removePlaylistTrack(id);
    return NextResponse.json({ success });
  } catch (error) {
    console.error("[Music playlists DELETE]", error);
    return NextResponse.json({ success: false, error: "Unable to remove track" }, { status: 500 });
  }
}
