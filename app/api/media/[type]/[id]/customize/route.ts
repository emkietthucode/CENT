import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { upsertMediaCustomization, getMediaCustomization, supabase, STATIC_USER_ID } from "@/lib/supabase";

// TMDB image paths look like "/abc123.jpg"; null resets to the default artwork.
const imagePath = z.string().regex(/^\/[\w.-]{1,200}$/).nullable();

const customizationSchema = z.object({
  custom_poster_path: imagePath.optional(),
  custom_backdrop_path: imagePath.optional(),
  season_group_id: z.string().regex(/^[A-Za-z0-9]{1,64}$/).nullable().optional(),
  custom_season_names: z
    .record(z.string().regex(/^\d{1,3}$/), z.string().max(200))
    .refine((names) => Object.keys(names).length <= 200, "Too many season names")
    .optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ type: string; id: string }> }
) {
  const { type, id } = await params;

  if (!/^\d{1,10}$/.test(id)) {
    return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
  }
  const tmdbIdNum = parseInt(id, 10);

  if (type !== "movie" && type !== "tv") {
    return NextResponse.json({ error: "Invalid media type" }, { status: 400 });
  }

  const parsed = customizationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid customization payload" }, { status: 400 });
  }

  try {
    const { custom_poster_path, custom_backdrop_path, season_group_id, custom_season_names } = parsed.data;

    // Retrieve existing customization to prevent resetting other values
    const existing = await getMediaCustomization(tmdbIdNum, type);

    // Build payload by merging new request fields with existing database fields
    const payload = {
      tmdb_id: tmdbIdNum,
      media_type: type,
      custom_poster_path: custom_poster_path !== undefined ? custom_poster_path : (existing ? existing.custom_poster_path : null),
      custom_backdrop_path: custom_backdrop_path !== undefined ? custom_backdrop_path : (existing ? existing.custom_backdrop_path : null),
      season_group_id: season_group_id !== undefined ? season_group_id : (existing ? existing.season_group_id : null),
      custom_season_names: custom_season_names !== undefined ? custom_season_names : (existing ? existing.custom_season_names : {}),
    };

    const saved = await upsertMediaCustomization(payload);

    if (!saved) {
      return NextResponse.json({ error: "Failed to save customization to database" }, { status: 500 });
    }

    // Synchronize poster_path to existing diary_entries and watchlist if changed.
    // For multi-season TV entries (season_number IS NOT NULL), keep their per-season posters intact.
    if (custom_poster_path !== undefined) {
      let diarySyncQuery = supabase
        .from("diary_entries")
        .update({ poster_path: custom_poster_path })
        .eq("user_id", STATIC_USER_ID)
        .eq("tmdb_id", tmdbIdNum)
        .eq("media_type", type);

      if (type === "tv") {
        diarySyncQuery = diarySyncQuery.is("season_number", null);
      }

      await Promise.all([
        diarySyncQuery,
        supabase
          .from("watchlist")
          .update({ poster_path: custom_poster_path })
          .eq("user_id", STATIC_USER_ID)
          .eq("tmdb_id", tmdbIdNum)
          .eq("media_type", type),
      ]);
    }

    return NextResponse.json({ success: true, customization: saved });
  } catch (err) {
    console.error(`Failed to customize ${type} ${id}:`, err);
    return NextResponse.json({ error: "Failed to customize" }, { status: 500 });
  }
}
