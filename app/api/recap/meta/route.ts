import { NextResponse } from "next/server";
import { enrichRecapMediaMeta } from "@/lib/recap-tmdb-server";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || !Array.isArray(body.items)) {
      return NextResponse.json({ success: false, error: "items array is required" }, { status: 400 });
    }

    const items = body.items
      .filter(
        (item: unknown): item is { media_type: "movie" | "tv"; tmdb_id: number } =>
          Boolean(item)
          && typeof item === "object"
          && ((item as { media_type?: unknown }).media_type === "movie"
            || (item as { media_type?: unknown }).media_type === "tv")
          && typeof (item as { tmdb_id?: unknown }).tmdb_id === "number"
          && Number.isInteger((item as { tmdb_id: number }).tmdb_id)
      )
      .slice(0, 300);

    const data = await enrichRecapMediaMeta(items);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("[Recap meta POST]", error);
    return NextResponse.json({ success: false, error: "Unable to load media metadata" }, { status: 500 });
  }
}
