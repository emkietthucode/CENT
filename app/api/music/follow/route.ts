import { NextResponse } from "next/server";
import {
  getFollowedArtists,
  getFollowedArtistById,
  addFollowArtist,
  updateTrackedRelease,
  updateFollowArtist,
  deleteFollowArtist,
  saveArtistReleasesToDB,
  MUSIC_ARTIST_TYPES,
} from "@/lib/music-server";
import type { MusicArtistType } from "@/types";
import { fetchSpotifyDiscography } from "@/lib/spotify-server";

export async function GET() {
  try {
    const artists = await getFollowedArtists();
    return NextResponse.json({ success: true, data: artists });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to fetch artists" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!body.artist_name) {
      return NextResponse.json(
        { success: false, error: "artist_name is required" },
        { status: 400 }
      );
    }

    const spotifyId: string | undefined = body.spotify_artist_id;

    // 1. Nếu có Spotify ID, lấy full discography từ Spotify
    let discography: any[] = [];
    if (spotifyId && !spotifyId.startsWith("local_")) {
      discography = await fetchSpotifyDiscography(spotifyId);
      if (discography.length > 0) {
        const latest = discography[0]; // đĩa nhạc mới nhất
        body.latest_release_title = latest.title;
        body.latest_release_type = latest.type;
        body.latest_release_year = latest.year;
        body.latest_release_date = latest.release_date;
        body.latest_release_checked_at = new Date().toISOString();
      }
    }

    // 2. Thêm nghệ sĩ vào bảng follow_artists
    const newArtist = await addFollowArtist(body);
    if (!newArtist) {
      return NextResponse.json(
        { success: false, error: "Failed to create artist" },
        { status: 500 }
      );
    }

    // 3. Lưu toàn bộ đĩa nhạc thu được vào bảng artist_releases trong DB Supabase
    if (discography.length > 0) {
      await saveArtistReleasesToDB(newArtist.id, spotifyId!, discography);
    }

    const artistWithReleases = await getFollowedArtistById(newArtist.id);
    return NextResponse.json({ success: true, data: artistWithReleases ?? newArtist });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || "Server error" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id } = body;
    if (!id) {
      return NextResponse.json(
        { success: false, error: "Artist ID is required" },
        { status: 400 }
      );
    }
    let updated;
    if (Object.prototype.hasOwnProperty.call(body, "tracked_release_id")) {
      if (body.tracked_release_id !== null && typeof body.tracked_release_id !== "string") {
        return NextResponse.json(
          { success: false, error: "tracked_release_id must be a string or null" },
          { status: 400 }
        );
      }
      updated = await updateTrackedRelease(id, body.tracked_release_id);
    } else if (Object.prototype.hasOwnProperty.call(body, "artist_type")) {
      if (!MUSIC_ARTIST_TYPES.includes(body.artist_type as MusicArtistType)) {
        return NextResponse.json(
          { success: false, error: "artist_type must be KPOP, USUK, VPOP, RAP, or JPOP" },
          { status: 400 }
        );
      }
      updated = await updateFollowArtist(id, { country: body.artist_type });
    } else {
      return NextResponse.json(
        { success: false, error: "tracked_release_id or artist_type is required" },
        { status: 400 }
      );
    }
    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Failed to update artist" },
        { status: 500 }
      );
    }
    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || "Server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { success: false, error: "Artist ID is required" },
        { status: 400 }
      );
    }
    const success = await deleteFollowArtist(id);
    return NextResponse.json({ success });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || "Server error" },
      { status: 500 }
    );
  }
}
