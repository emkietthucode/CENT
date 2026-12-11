import { NextResponse } from "next/server";
import {
  getFollowedArtists,
  getFollowedArtistById,
  addFollowArtist,
  updateTrackedRelease,
  updateFollowArtist,
  deleteFollowArtist,
  saveMusicBrainzReleasesToDB,
  saveDeezerReleasesToDB,
  findFollowedMusicBrainzArtist,
  findFollowedDeezerArtist,
  findFollowedItunesArtist,
  isUuid,
  MUSIC_ARTIST_TYPES,
} from "@/lib/music-server";
import type { MusicArtistType } from "@/types";
import { fetchMusicBrainzDiscography, getMusicBrainzArtist, isMusicBrainzId, resolveArtistImage } from "@/lib/musicbrainz-server";
import { fetchDeezerDiscography, getDeezerArtist, isDeezerArtistId, type DeezerRelease } from "@/lib/deezer-server";
import {
  fetchItunesDiscographyByArtistId,
  fetchItunesDiscographyByArtistName,
  getItunesArtist,
  isItunesArtistId,
} from "@/lib/itunes-server";

export async function GET() {
  try {
    const artists = await getFollowedArtists();
    return NextResponse.json({ success: true, data: artists });
  } catch {
    return NextResponse.json(
      { success: false, error: "Failed to fetch artists" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
    }
    if (body.itunes_artist_id !== undefined) {
      if (!isItunesArtistId(body.itunes_artist_id) || !MUSIC_ARTIST_TYPES.includes(body.country)) {
        return NextResponse.json({ success: false, error: "Invalid Apple Music artist ID or artist type" }, { status: 400 });
      }
      const existingId = await findFollowedItunesArtist(body.itunes_artist_id);
      if (existingId) return NextResponse.json({ success: false, error: "Artist already added", id: existingId }, { status: 409 });
      const itunesCountry = body.country === "VPOP" || body.country === "RAP" ? "VN" : "US";
      const [artist, itunesReleases] = await Promise.all([
        getItunesArtist(body.itunes_artist_id, itunesCountry),
        fetchItunesDiscographyByArtistId(body.itunes_artist_id, itunesCountry),
      ]);
      const discography: DeezerRelease[] = itunesReleases.map((rel) => ({
        deezer_album_id: `itunes_${rel.itunes_collection_id}`,
        title: rel.title,
        type: rel.type,
        year: rel.year,
        release_date: rel.release_date,
        cover_url: rel.cover_url,
        total_tracks: rel.total_tracks,
      }));
      const latest = discography[0];
      const spotifyArtistId = `itunes_${artist.itunes_artist_id}`;
      const newArtist = await addFollowArtist({
        spotify_artist_id: spotifyArtistId,
        musicbrainz_artist_id: null,
        artist_name: artist.artist_name,
        image_url: artist.image_url,
        spotify_url: null,
        genres: artist.genres,
        follower_count: 0,
        country: body.country,
        latest_release_title: latest?.title ?? null,
        latest_release_type: latest?.type ?? null,
        latest_release_year: latest?.year ?? null,
        latest_release_date: latest?.release_date ?? null,
        latest_release_checked_at: new Date().toISOString(),
      });
      if (!newArtist) return NextResponse.json({ success: false, error: "Failed to add artist" }, { status: 500 });
      const saved = await saveDeezerReleasesToDB(newArtist.id, spotifyArtistId, discography, false);
      const artistWithReleases = await getFollowedArtistById(newArtist.id);
      return NextResponse.json({
        success: true,
        data: artistWithReleases ?? newArtist,
        warning: saved.success ? undefined : "Artist added, but releases could not be saved. Sync again later.",
      });
    }
    if (body.deezer_artist_id !== undefined) {
      if (!isDeezerArtistId(body.deezer_artist_id) || !MUSIC_ARTIST_TYPES.includes(body.country)) {
        return NextResponse.json({ success: false, error: "Invalid Deezer artist ID or artist type" }, { status: 400 });
      }
      const existingId = await findFollowedDeezerArtist(body.deezer_artist_id);
      if (existingId) return NextResponse.json({ success: false, error: "Artist already added", id: existingId }, { status: 409 });
      const [artist, deezerDiscography] = await Promise.all([
        getDeezerArtist(body.deezer_artist_id),
        fetchDeezerDiscography(body.deezer_artist_id),
      ]);
      let discography: DeezerRelease[] = deezerDiscography;
      if (discography.length === 0) {
        const itunesCountry = body.country === "VPOP" || body.country === "RAP" ? "VN" : "US";
        const itunesReleases = await fetchItunesDiscographyByArtistName(artist.artist_name, itunesCountry).catch(() => []);
        discography = itunesReleases.map((rel) => ({
          deezer_album_id: `itunes_${rel.itunes_collection_id}`,
          title: rel.title,
          type: rel.type,
          year: rel.year,
          release_date: rel.release_date,
          cover_url: rel.cover_url,
          total_tracks: rel.total_tracks,
        }));
      }
      const latest = discography[0];
      const spotifyArtistId = `dz_${artist.deezer_artist_id}`;
      const newArtist = await addFollowArtist({
        spotify_artist_id: spotifyArtistId,
        musicbrainz_artist_id: null,
        artist_name: artist.artist_name,
        image_url: artist.image_url,
        spotify_url: null,
        genres: [],
        follower_count: artist.follower_count,
        country: body.country,
        latest_release_title: latest?.title ?? null,
        latest_release_type: latest?.type ?? null,
        latest_release_year: latest?.year ?? null,
        latest_release_date: latest?.release_date ?? null,
        latest_release_checked_at: new Date().toISOString(),
      });
      if (!newArtist) return NextResponse.json({ success: false, error: "Failed to add artist" }, { status: 500 });
      const saved = await saveDeezerReleasesToDB(newArtist.id, spotifyArtistId, discography, false);
      const artistWithReleases = await getFollowedArtistById(newArtist.id);
      return NextResponse.json({
        success: true,
        data: artistWithReleases ?? newArtist,
        warning: saved.success ? undefined : "Artist added, but releases could not be saved. Sync again later.",
      });
    }
    if (body.musicbrainz_artist_id !== undefined) {
      if (!isMusicBrainzId(body.musicbrainz_artist_id) || !MUSIC_ARTIST_TYPES.includes(body.country)) {
        return NextResponse.json({ success: false, error: "Invalid MusicBrainz ID or artist type" }, { status: 400 });
      }
      const existingId = await findFollowedMusicBrainzArtist(body.musicbrainz_artist_id);
      if (existingId) return NextResponse.json({ success: false, error: "Artist already added", id: existingId }, { status: 409 });
      const [artist, discography] = await Promise.all([
        getMusicBrainzArtist(body.musicbrainz_artist_id),
        fetchMusicBrainzDiscography(body.musicbrainz_artist_id),
      ]);
      const latest = discography[0];
      const imageUrl = await resolveArtistImage(artist.wikidataId, artist.spotifyId);
      const newArtist = await addFollowArtist({
        musicbrainz_artist_id: artist.musicbrainz_artist_id,
        spotify_artist_id: `mb_${artist.musicbrainz_artist_id}`,
        artist_name: artist.artist_name,
        image_url: imageUrl,
        spotify_url: artist.spotifyId ? `https://open.spotify.com/artist/${artist.spotifyId}` : null,
        genres: artist.genres,
        country: body.country,
        latest_release_title: latest?.title ?? null,
        latest_release_type: latest?.type ?? null,
        latest_release_year: latest?.year ?? null,
        latest_release_date: latest?.release_date ?? null,
        latest_release_checked_at: new Date().toISOString(),
      });
      if (!newArtist) return NextResponse.json({ success: false, error: "Failed to add artist" }, { status: 500 });
      const saved = await saveMusicBrainzReleasesToDB(newArtist.id, artist.musicbrainz_artist_id, discography, false);
      const artistWithReleases = await getFollowedArtistById(newArtist.id);
      return NextResponse.json({ success: true, data: artistWithReleases ?? newArtist,
        warning: saved.success ? undefined : "Artist added, but releases could not be saved. Sync again later." });
    }
    return NextResponse.json(
      { success: false, error: "deezer_artist_id or musicbrainz_artist_id is required" },
      { status: 400 }
    );
  } catch (error) {
    console.error("[Music follow]", error);
    return NextResponse.json(
      { success: false, error: "Unable to add artist" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id } = body ?? {};
    if (!isUuid(id)) {
      return NextResponse.json(
        { success: false, error: "Invalid artist ID" },
        { status: 400 }
      );
    }
    let updated;
    if (Object.prototype.hasOwnProperty.call(body, "tracked_release_id")) {
      if (body.tracked_release_id !== null && !isUuid(body.tracked_release_id)) {
        return NextResponse.json(
          { success: false, error: "tracked_release_id must be a valid UUID or null" },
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
    } else if (Object.prototype.hasOwnProperty.call(body, "is_starred")) {
      if (typeof body.is_starred !== "boolean") {
        return NextResponse.json(
          { success: false, error: "is_starred must be a boolean" },
          { status: 400 }
        );
      }
      updated = await updateFollowArtist(id, { is_starred: body.is_starred });
    } else if (Object.prototype.hasOwnProperty.call(body, "badges")) {
      if (!Array.isArray(body.badges) || body.badges.length > 10) {
        return NextResponse.json(
          { success: false, error: "badges must be an array of up to 10 strings" },
          { status: 400 }
        );
      }
      const cleanedBadges: string[] = [...new Set<string>(
        (body.badges as unknown[])
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter((item) => item.length > 0 && item.length <= 24)
      )];
      updated = await updateFollowArtist(id, { badges: cleanedBadges });
    } else if (Object.prototype.hasOwnProperty.call(body, "agency")) {
      if (body.agency !== null && typeof body.agency !== "string") {
        return NextResponse.json(
          { success: false, error: "agency must be a string or null" },
          { status: 400 }
        );
      }
      const cleanedAgency = typeof body.agency === "string" ? body.agency.trim() : "";
      if (cleanedAgency.length > 48) {
        return NextResponse.json(
          { success: false, error: "agency must be at most 48 characters" },
          { status: 400 }
        );
      }
      updated = await updateFollowArtist(id, { agency: cleanedAgency || null });
    } else {
      return NextResponse.json(
        { success: false, error: "tracked_release_id, artist_type, is_starred, badges, or agency is required" },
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
  } catch {
    return NextResponse.json(
      { success: false, error: "Server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!isUuid(id)) {
      return NextResponse.json(
        { success: false, error: "Invalid artist ID" },
        { status: 400 }
      );
    }
    const success = await deleteFollowArtist(id);
    return NextResponse.json({ success });
  } catch {
    return NextResponse.json(
      { success: false, error: "Server error" },
      { status: 500 }
    );
  }
}
