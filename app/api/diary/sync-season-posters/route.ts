import { NextResponse } from "next/server";
import {
  episodeGroupToSeasons,
  fetchMovieDetails,
  fetchTVEpisodeGroupDetails,
  getSeasonPosterPath,
} from "@/lib/tmdb";
import { getMediaCustomization, STATIC_USER_ID, supabase } from "@/lib/supabase";
import type { TMDBSeason } from "@/types";

interface SeasonedDiaryRow {
  id: string;
  tmdb_id: number;
  season_number: number;
  poster_path: string | null;
}

export async function POST() {
  try {
    const { data, error } = await supabase
      .from("diary_entries")
      .select("id, tmdb_id, season_number, poster_path")
      .eq("user_id", STATIC_USER_ID)
      .eq("media_type", "tv")
      .gt("season_number", 0);

    if (error) {
      console.error("[SyncSeasonPosters] Failed to query diary_entries:", error.message);
      return NextResponse.json({ error: "Failed to load TV diary entries" }, { status: 500 });
    }

    const entries = (data ?? []) as SeasonedDiaryRow[];
    if (entries.length === 0) {
      return NextResponse.json({
        success: true,
        total: 0,
        updated: 0,
        unchanged: 0,
        skipped: 0,
        failed: 0,
      });
    }

    // Group entries by TMDB TV ID so each show is fetched only once
    const byShow = new Map<number, SeasonedDiaryRow[]>();
    for (const row of entries) {
      const list = byShow.get(row.tmdb_id);
      if (list) list.push(row);
      else byShow.set(row.tmdb_id, [row]);
    }

    const showIds = [...byShow.keys()];
    const BATCH_SIZE = 5;

    let updated = 0;
    let unchanged = 0;
    let skipped = 0;
    let failed = 0;

    for (let i = 0; i < showIds.length; i += BATCH_SIZE) {
      const batch = showIds.slice(i, i + BATCH_SIZE);
      await Promise.all(
        batch.map(async (tmdbId) => {
          const rows = byShow.get(tmdbId) ?? [];
          try {
            const [detail, customization] = await Promise.all([
              fetchMovieDetails(tmdbId, "tv"),
              getMediaCustomization(tmdbId, "tv"),
            ]);

            let seasons: TMDBSeason[] = detail.seasons ?? [];
            if (customization?.season_group_id) {
              try {
                const groupDetails = await fetchTVEpisodeGroupDetails(customization.season_group_id);
                if (groupDetails?.groups?.length) {
                  seasons = episodeGroupToSeasons(groupDetails.groups);
                }
              } catch (groupErr) {
                console.error(`[SyncSeasonPosters] Episode group fetch failed for TV ${tmdbId}:`, groupErr);
              }
            }

            await Promise.all(
              rows.map(async (row) => {
                const seasonPoster = getSeasonPosterPath(seasons, row.season_number, null);
                if (!seasonPoster) {
                  skipped += 1;
                  return;
                }
                if (seasonPoster === row.poster_path) {
                  unchanged += 1;
                  return;
                }

                const { error: updateError } = await supabase
                  .from("diary_entries")
                  .update({ poster_path: seasonPoster })
                  .eq("id", row.id)
                  .eq("user_id", STATIC_USER_ID);

                if (updateError) {
                  console.error(`[SyncSeasonPosters] Update failed for entry ${row.id}:`, updateError.message);
                  failed += 1;
                } else {
                  updated += 1;
                }
              })
            );
          } catch (err) {
            console.error(`[SyncSeasonPosters] Failed to fetch TV ${tmdbId}:`, err);
            failed += rows.length;
          }
        })
      );
    }

    return NextResponse.json({
      success: true,
      total: entries.length,
      updated,
      unchanged,
      skipped,
      failed,
    });
  } catch (err) {
    console.error("[SyncSeasonPosters] Unexpected error:", err);
    return NextResponse.json({ error: "Failed to sync season posters" }, { status: 500 });
  }
}
