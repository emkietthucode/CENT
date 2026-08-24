import { NextRequest, NextResponse } from "next/server";
import { fetchFilmRatingsServer } from "@/lib/ratings-server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const tmdbIdStr = searchParams.get("tmdbId");
  const title = searchParams.get("title");
  const yearStr = searchParams.get("year");
  const mediaType = (searchParams.get("mediaType") || "movie") as "movie" | "tv";
  const tmdbRating = searchParams.get("tmdbRating") || "7.5";

  if (!tmdbIdStr || !title) {
    return NextResponse.json({ error: "Missing required params" }, { status: 400 });
  }

  const tmdbId = parseInt(tmdbIdStr, 10);
  const year = yearStr ? parseInt(yearStr, 10) : null;

  try {
    const { omdbData } = await fetchFilmRatingsServer({
      tmdbId,
      title,
      year,
      mediaType,
      tmdbRating,
    });

    if (!omdbData) {
      return NextResponse.json({ Response: "False", Error: "No ratings found" });
    }

    return NextResponse.json(omdbData);
  } catch (err: any) {
    console.error("API Route /api/omdb error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
