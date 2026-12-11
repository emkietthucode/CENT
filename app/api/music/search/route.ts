import { NextResponse } from "next/server";
import { searchDeezerArtists } from "@/lib/deezer-server";
import { searchItunesArtists } from "@/lib/itunes-server";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim();
    const type = searchParams.get("type")?.trim().toUpperCase();

    if (!q || q.length < 2 || q.length > 100) {
      return NextResponse.json(
        { success: false, error: "Query must contain 2 to 100 characters" },
        { status: 400 }
      );
    }

    const useItunesVN = type === "VPOP" || type === "RAP";
    const results = useItunesVN
      ? await searchItunesArtists(q, "VN", 8)
      : await searchDeezerArtists(q, 8);
    return NextResponse.json({ success: true, data: results }, {
      headers: { "Cache-Control": "private, max-age=300, stale-while-revalidate=900" },
    });
  } catch (error) {
    console.error("[Music search]", error);
    return NextResponse.json(
      { success: false, error: "Artist search is temporarily unavailable" },
      { status: 502 }
    );
  }
}
