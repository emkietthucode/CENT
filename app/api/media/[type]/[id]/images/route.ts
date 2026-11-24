import { NextRequest, NextResponse } from "next/server";
import { fetchMediaImages, fetchMovieDetails } from "@/lib/tmdb";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ type: string; id: string }> }
) {
  const { type, id } = await params;

  if (type !== "movie" && type !== "tv") {
    return NextResponse.json({ error: "Invalid media type" }, { status: 400 });
  }
  if (!/^\d{1,10}$/.test(id)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }

  try {
    const [details, images] = await Promise.all([
      fetchMovieDetails(id, type),
      fetchMediaImages(id, type)
    ]);
    return NextResponse.json({
      original_language: details.original_language,
      posters: images.posters || [],
      backdrops: images.backdrops || []
    });
  } catch (err) {
    console.error(`Failed to fetch images for ${type} ${id}:`, err);
    return NextResponse.json({ error: "Failed to fetch images" }, { status: 500 });
  }
}
