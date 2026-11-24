import { NextResponse } from "next/server";
import {
  extractDeezerArtistId,
  getDeezerTrackPreview,
  isDeezerArtistId,
  resolveReleaseTracksFromDeezer,
} from "@/lib/deezer-server";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const deezerTrackId = searchParams.get("deezerTrackId")?.trim();

    if (deezerTrackId) {
      if (!isDeezerArtistId(deezerTrackId)) {
        return NextResponse.json({ success: false, error: "Invalid track ID" }, { status: 400 });
      }
      const previewUrl = await getDeezerTrackPreview(deezerTrackId);
      return NextResponse.json({ success: true, data: { preview_url: previewUrl } });
    }

    const artistName = searchParams.get("artistName")?.trim();
    const releaseTitle = searchParams.get("releaseTitle")?.trim();
    const rawArtistId = searchParams.get("spotifyArtistId")?.trim();

    if (!artistName || !releaseTitle || artistName.length > 200 || releaseTitle.length > 300) {
      return NextResponse.json(
        { success: false, error: "artistName and releaseTitle are required" },
        { status: 400 }
      );
    }

    const deezerArtistId = extractDeezerArtistId(rawArtistId);
    const tracks = await resolveReleaseTracksFromDeezer(artistName, releaseTitle, deezerArtistId);
    return NextResponse.json(
      { success: true, data: tracks },
      { headers: { "Cache-Control": "private, max-age=300" } }
    );
  } catch (error) {
    console.error("[Music tracks GET]", error);
    return NextResponse.json(
      { success: false, error: "Unable to load release tracks" },
      { status: 502 }
    );
  }
}
