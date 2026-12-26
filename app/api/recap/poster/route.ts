import { NextResponse } from "next/server";

const POSTER_PATH_RE = /^\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/i;
const ALLOWED_SIZES = new Set(["w342", "w500", "w780"]);

/**
 * Same-origin proxy for TMDB poster images used by the /recap 1080x1920 Canvas Story exporter
 * so exported PNGs never hit cross-origin canvas tainting.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const posterPath = searchParams.get("path")?.trim() ?? "";
  const rawSize = searchParams.get("size")?.trim() ?? "w500";
  const size = ALLOWED_SIZES.has(rawSize) ? rawSize : "w500";

  if (!POSTER_PATH_RE.test(posterPath)) {
    return NextResponse.json({ error: "Invalid poster path" }, { status: 400 });
  }

  try {
    const upstream = await fetch(`https://image.tmdb.org/t/p/${size}${posterPath}`, {
      next: { revalidate: 86400 },
    });
    if (!upstream.ok) {
      return NextResponse.json({ error: "Poster not found" }, { status: upstream.status });
    }
    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    const buffer = await upstream.arrayBuffer();
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to fetch poster" }, { status: 502 });
  }
}
