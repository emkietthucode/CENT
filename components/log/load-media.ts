import { episodeGroupToSeasons, fetchMovieDetails, fetchTVEpisodeGroupDetails } from "@/lib/tmdb";
import { getMediaCustomization } from "@/lib/supabase";
import type { TMDBMovieDetail, TMDBSeason } from "@/types";

export type TMDBMovieDetailWithSeasons = TMDBMovieDetail & {
  seasons?: TMDBSeason[];
};

/** TMDB details plus the user's customization (poster, season group, season names). */
export async function loadMediaWithCustomization(id: number, type: "movie" | "tv") {
  const [detail, customization] = await Promise.all([
    fetchMovieDetails(id, type) as Promise<TMDBMovieDetailWithSeasons>,
    getMediaCustomization(id, type),
  ]);

  let seasons = detail.seasons || [];
  if (type === "tv" && customization?.season_group_id) {
    try {
      const groupDetails = await fetchTVEpisodeGroupDetails(customization.season_group_id);
      if (groupDetails?.groups) seasons = episodeGroupToSeasons(groupDetails.groups);
    } catch (err) {
      console.error("Error fetching custom season group in LogModal:", err);
    }
  }

  const regularSeasonsCount =
    type === "tv"
      ? seasons.filter((s) => s.season_number > 0).length || detail.number_of_seasons || 0
      : detail.number_of_seasons;

  const movie: TMDBMovieDetailWithSeasons = {
    ...detail,
    media_type: type,
    seasons,
    number_of_seasons: regularSeasonsCount,
    poster_path: customization?.custom_poster_path || detail.poster_path,
  };
  return {
    movie,
    customSeasonNames: customization?.custom_season_names || {},
    customPosterPath: customization?.custom_poster_path || null,
  };
}
