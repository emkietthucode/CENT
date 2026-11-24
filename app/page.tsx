import type { Metadata } from "next";
// Server Component — fetch TMDB data server-side to prevent hydration mismatch
// and improve initial load performance
import { fetchTrending, fetchNowPlaying, fetchLatestByCountry } from "@/lib/tmdb";
import { getTopIMDBMovies } from "@/lib/top-imdb-data";
import { HomeClient } from "@/components/home-client";

export const metadata: Metadata = {
  title: "Films",
};

export default async function HomePage() {
  // Fetch all lists in parallel
  const [trending, nowPlaying, latestUSA] = await Promise.all([
    fetchTrending().catch(() => []),
    fetchNowPlaying().catch(() => []),
    fetchLatestByCountry("usa").catch(() => []),
  ]);

  return (
    <HomeClient
      initialTrending={trending}
      initialNowPlaying={nowPlaying}
      initialTopRated={getTopIMDBMovies(10)}
      initialLatestUSA={latestUSA}
    />
  );
}
