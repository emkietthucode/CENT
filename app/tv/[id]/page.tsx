import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  fetchMovieDetails,
  getYear,
  fetchTVEpisodeGroups,
  fetchTVEpisodeGroupDetails,
  episodeGroupToSeasons,
} from "@/lib/tmdb";
import type { TMDBMovieDetail, TMDBSeason } from "@/types";
import { MovieLogBox } from "@/components/movie-log-box";
import { TVSeasonsSection } from "@/components/tv-seasons-section";
import { MediaDetailView, uniquePeople } from "@/components/media-detail/media-detail-view";
import { getMediaCustomization } from "@/lib/supabase";
import { fetchFilmRatingsServer } from "@/lib/ratings-server";

interface PageProps {
  params: Promise<{ id: string }>;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;

  try {
    const show = await fetchMovieDetails(id, "tv");
    const year = getYear(show.release_date);
    return {
      title: year ? `${show.title} (${year})` : show.title,
    };
  } catch {
    return {
      title: "TV Series",
    };
  }
}

export default async function TVDetailPage({ params }: PageProps) {
  const { id } = await params;
  const tvIdNum = parseInt(id, 10);

  let show: TMDBMovieDetail;
  try {
    show = await fetchMovieDetails(id, "tv");
  } catch {
    notFound();
  }

  // Load customizations & episode groups
  const [customization, episodeGroupsData] = await Promise.all([
    getMediaCustomization(tvIdNum, "tv"),
    fetchTVEpisodeGroups(tvIdNum).catch(() => ({ results: [] })),
  ]);

  const customPosterPath = customization?.custom_poster_path;
  const customBackdropPath = customization?.custom_backdrop_path;
  const selectedGroupId = customization?.season_group_id || null;
  const customSeasonNames = customization?.custom_season_names || {};

  const year = getYear(show.release_date);
  const episodeGroups = episodeGroupsData?.results || [];

  // Crew
  const crew = show.credits?.crew ?? [];
  const creators = uniquePeople(show.created_by ?? []);
  const directors = uniquePeople(crew.filter((c) => ["Director", "Series Director"].includes(c.job)));
  const writers = uniquePeople(crew.filter((c) => ["Writer", "Screenplay", "Story"].includes(c.job))).slice(0, 4);
  const producers = uniquePeople(crew.filter((c) => ["Producer", "Executive Producer"].includes(c.job))).slice(0, 4);
  const directorLabel = uniquePeople([...creators, ...directors]).map((d) => d.name).join(", ") || "Unknown";

  const facts = [
    show.number_of_seasons ? plural(show.number_of_seasons, "season") : null,
    show.number_of_episodes ? plural(show.number_of_episodes, "episode") : null,
    show.runtime > 0 ? `~${show.runtime} min/ep` : null,
  ].filter((fact): fact is string => fact !== null);

  // ── Ratings: same pipeline as /film grid (cache → OMDb → Agregarr) ──
  const { omdbData, ratings } = await fetchFilmRatingsServer({
    tmdbId: tvIdNum,
    title: show.title,
    year,
    mediaType: "tv",
  });

  // Seasons data - Check if using custom episode group
  let rawSeasons: TMDBSeason[] = show.seasons ?? [];

  if (selectedGroupId) {
    try {
      const customGroupDetails = await fetchTVEpisodeGroupDetails(selectedGroupId);
      if (customGroupDetails && customGroupDetails.groups) {
        rawSeasons = episodeGroupToSeasons(customGroupDetails.groups);
      }
    } catch (err) {
      console.error("Error loading custom episode group details:", err);
    }
  }

  const regularSeasonCount = rawSeasons.filter((s) => s.season_number > 0).length;

  return (
    <MediaDetailView
      media={show}
      mediaType="tv"
      customPosterPath={customPosterPath}
      customBackdropPath={customBackdropPath}
      facts={facts}
      crew={[
        { label: "Created by", people: creators },
        { label: "Director", people: directors.filter((d) => !creators.some((c) => c.id === d.id)) },
        { label: "Writer", people: writers },
        { label: "Producers", people: producers },
      ]}
      ratings={ratings}
      imdbVotes={omdbData?.imdbVotes}
      logBox={
        <MovieLogBox
          tmdbId={show.id}
          mediaType="tv"
          title={show.title}
          year={year}
          posterPath={customPosterPath || show.poster_path}
          director={directorLabel}
          numberOfSeasons={regularSeasonCount > 0 ? regularSeasonCount : (show.number_of_seasons ?? 0)}
          seasons={rawSeasons}
          customSeasonNames={customSeasonNames}
        />
      }
    >
      {rawSeasons.length > 0 && (
        <TVSeasonsSection
          tvId={show.id}
          seasons={rawSeasons}
          episodeGroups={episodeGroups}
          selectedGroupId={selectedGroupId}
          customSeasonNames={customSeasonNames}
        />
      )}
    </MediaDetailView>
  );
}
