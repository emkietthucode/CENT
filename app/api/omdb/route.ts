import { NextRequest, NextResponse } from "next/server";
import { fetchFilmRatingsServer } from "@/lib/ratings-server";

const MAX_TITLE_LENGTH = 300;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tmdbIdStr = searchParams.get("tmdbId") ?? "";
  const title = searchParams.get("title")?.trim() ?? "";
  const yearStr = searchParams.get("year");
  const mediaType = searchParams.get("mediaType") || "movie";

  if (!/^\d{1,10}$/.test(tmdbIdStr) || !title || title.length > MAX_TITLE_LENGTH) {
    return NextResponse.json({ error: "Missing or invalid params" }, { status: 400 });
  }
  if (mediaType !== "movie" && mediaType !== "tv") {
    return NextResponse.json({ error: "Invalid media type" }, { status: 400 });
  }
  if (yearStr && !/^\d{4}$/.test(yearStr)) {
    return NextResponse.json({ error: "Invalid year" }, { status: 400 });
  }

  try {
    const { omdbData } = await fetchFilmRatingsServer({
      tmdbId: parseInt(tmdbIdStr, 10),
      title,
      year: yearStr ? parseInt(yearStr, 10) : null,
      mediaType,
    });

    if (!omdbData) {
      return NextResponse.json({ Response: "False", Error: "No ratings found" });
    }

    return NextResponse.json(omdbData);
  } catch (err) {
    console.error("API Route /api/omdb error:", err);
    return NextResponse.json({ error: "Failed to load ratings" }, { status: 500 });
  }
}
