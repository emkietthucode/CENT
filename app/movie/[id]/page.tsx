import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchMovieDetails, getDirector, getYear } from "@/lib/tmdb";
import type { TMDBMovieDetail } from "@/types";
import { MovieLogBox } from "@/components/movie-log-box";
import { MediaDetailView, uniquePeople } from "@/components/media-detail/media-detail-view";
import { getMediaCustomization } from "@/lib/supabase";
import { fetchFilmRatingsServer } from "@/lib/ratings-server";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;

  try {
    const movie = await fetchMovieDetails(id, "movie");
    const year = getYear(movie.release_date);
    return {
      title: year ? `${movie.title} (${year})` : movie.title,
    };
  } catch {
    return {
      title: "Movie",
    };
  }
}

export default async function MovieDetailPage({ params }: PageProps) {
  const { id } = await params;
  const tmdbIdNum = parseInt(id, 10);

  let movie: TMDBMovieDetail;
  try {
    movie = await fetchMovieDetails(id, "movie");
  } catch {
    notFound();
  }

  const year = getYear(movie.release_date);

  const customization = await getMediaCustomization(tmdbIdNum, "movie");
  const customPosterPath = customization?.custom_poster_path;
  const customBackdropPath = customization?.custom_backdrop_path;

  const crew = movie.credits?.crew ?? [];

  // ── Ratings: same pipeline as /film grid (cache → OMDb → Agregarr) ──
  const { omdbData, ratings } = await fetchFilmRatingsServer({
    tmdbId: tmdbIdNum,
    title: movie.title,
    year,
    mediaType: "movie",
  });

  return (
    <MediaDetailView
      media={movie}
      mediaType="movie"
      customPosterPath={customPosterPath}
      customBackdropPath={customBackdropPath}
      facts={movie.runtime > 0 ? [`${Math.floor(movie.runtime / 60)}h ${movie.runtime % 60}m`] : []}
      crew={[
        { label: "Director", people: uniquePeople(crew.filter((c) => c.job === "Director")) },
        {
          label: "Writer",
          people: uniquePeople(crew.filter((c) => ["Writer", "Screenplay", "Story"].includes(c.job))).slice(0, 4),
        },
        { label: "Producers", people: uniquePeople(crew.filter((c) => c.job === "Producer")).slice(0, 4) },
      ]}
      ratings={ratings}
      imdbVotes={omdbData?.imdbVotes}
      logBox={
        <MovieLogBox
          tmdbId={movie.id}
          mediaType="movie"
          title={movie.title}
          year={year}
          posterPath={customPosterPath || movie.poster_path}
          director={getDirector(movie)}
        />
      }
    />
  );
}
