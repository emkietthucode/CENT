"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { MovieGrid, MovieCard } from "@/components/movie-grid";
import { LogModal } from "@/components/log-modal";
import { searchMovies, fetchTrending, fetchTopRatedByYear, fetchLatestByCountry, isTheatricalFeatureFilm, calculateWeightedRating } from "@/lib/tmdb";
import { getOmdbData } from "@/lib/omdb";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import type { TMDBMovie } from "@/types";

/** Parse IMDb votes string (e.g. "1,234,567") to a number */
function parseImdbVotes(votesStr?: string | null): number {
  if (!votesStr || votesStr === "N/A") return 0;
  const num = parseInt(String(votesStr).replace(/,/g, "").trim(), 10);
  return isNaN(num) ? 0 : num;
}

interface HomeClientProps {
  initialTrending: TMDBMovie[];
  initialNowPlaying: TMDBMovie[];
  initialTopRated: TMDBMovie[];
  initialLatestUSA: TMDBMovie[];
}

export function HomeClient({ initialTrending, initialNowPlaying, initialTopRated, initialLatestUSA }: HomeClientProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [logModalOpen, setLogModalOpen] = useState(false);

  // Search state
  const [searchResults, setSearchResults] = useState<TMDBMovie[]>([]);
  const [loadingSearch, setLoadingSearch] = useState(false);

  // Trending state
  const [timeWindow, setTimeWindow] = useState<"day" | "week">("week");
  const [trendingMovies, setTrendingMovies] = useState<TMDBMovie[]>(initialTrending);
  const [loadingTrending, setLoadingTrending] = useState(false);

  // Now Playing state
  const [nowPlayingWindow, setNowPlayingWindow] = useState<"day" | "week">("week");

  // Top Rated state — nearest 5 calendar years (fixed base avoids SSR/client year drift)
  const topImdbYears = [2026, 2025, 2024, 2023, 2022];
  const [topRatedYear, setTopRatedYear] = useState<"all" | number>("all");
  const [topRatedMovies, setTopRatedMovies] = useState<TMDBMovie[]>(initialTopRated);
  const [loadingTopRated, setLoadingTopRated] = useState(false);

  // Latest by Country state
  const [latestCountry, setLatestCountry] = useState<"usa" | "vietnam" | "korea" | "japan">("usa");
  const [latestMovies, setLatestMovies] = useState<TMDBMovie[]>(initialLatestUSA);
  const [loadingLatest, setLoadingLatest] = useState(false);

  const carouselTrendingRef = useRef<HTMLDivElement>(null);
  const carouselNowPlayingRef = useRef<HTMLDivElement>(null);
  const carouselTopRatedRef = useRef<HTMLDivElement>(null);
  const carouselLatestRef = useRef<HTMLDivElement>(null);

  // ── Parse Search Query Parameter từ URL (để chuyển hướng từ trang khác về) ──
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const queryParam = params.get("search");
      if (queryParam) {
        // Reading the URL is a one-time sync from an external source after hydration.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSearchQuery(queryParam);
        // Clear query param để không bị kẹt khi reload
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, []);

  // ── Load Trending Data khi Tab (Today / This Week) thay đổi ──────────────────
  // Request counter ignores responses for tabs the user has already left.
  const trendingRequest = useRef(0);
  const selectTimeWindow = async (next: "day" | "week") => {
    if (next === timeWindow) return;
    setTimeWindow(next);
    const requestId = ++trendingRequest.current;
    setLoadingTrending(true);
    try {
      const fetched = await fetchTrending(next);
      if (requestId === trendingRequest.current) setTrendingMovies(fetched);
    } catch (err) {
      console.error("Failed to load trending data:", err);
    } finally {
      if (requestId === trendingRequest.current) setLoadingTrending(false);
    }
  };

  // ── Load Top Rated Data khi Filter theo năm thay đổi ────────────────────────
  const topRatedRequest = useRef(0);
  const selectTopRatedYear = (year: "all" | number) => {
    if (year === topRatedYear) return;
    setTopRatedYear(year);
    const requestId = ++topRatedRequest.current;
    if (year === "all") {
      setTopRatedMovies(initialTopRated);
      setLoadingTopRated(false);
      return;
    }

    const loadTopRated = async () => {
      setLoadingTopRated(true);
      try {
        const fetched = await fetchTopRatedByYear(year);

        // Fetch real IMDb scores and vote counts for the selected year
        const withImdb = await Promise.all(
          fetched.map(async (m) => {
            const y = m.release_date ? parseInt(m.release_date.substring(0, 4)) : null;
            const data = await getOmdbData(m.id, m.title, y, "movie");
            const ratingStr =
              data && data.imdbRating && data.imdbRating !== "N/A"
                ? data.imdbRating
                : String(m.vote_average);
            const rating = parseFloat(ratingStr) || 7.5;
            const votes = parseImdbVotes(data?.imdbVotes);
            return { ...m, imdbRating: rating, imdbVotes: votes, _omdbData: data };
          })
        );

        // Filter:
        // 1. Must be a Theatrical Feature Film (excludes documentaries, shorts < 40m, non-movies)
        // 2. Must have >= 1000 votes on IMDb (or TMDB vote count fallback)
        const candidates = withImdb.filter((m) => {
          if (!isTheatricalFeatureFilm(m, m._omdbData)) return false;
          const voteCount = m.imdbVotes || m.vote_count || 0;
          return voteCount >= 1000;
        });

        // Compute mean rating C across candidate pool
        const sumRatings = candidates.reduce((acc, m) => acc + m.imdbRating, 0);
        const C = candidates.length > 0 ? sumRatings / candidates.length : 7.0;

        // Compute Bayesian Weighted Rating (IMDb Top 250 Formula):
        // WR = (v / (v + m)) * R + (m / (v + m)) * C
        const weightedCandidates = candidates.map((m) => {
          const voteCount = m.imdbVotes || m.vote_count || 0;
          const wr = calculateWeightedRating(voteCount, m.imdbRating, 1000, C);
          return { ...m, weightedRating: wr };
        });

        // Sort strictly by Bayesian Weighted Rating descending
        const sorted = weightedCandidates.sort((a, b) => b.weightedRating - a.weightedRating);
        if (requestId === topRatedRequest.current) setTopRatedMovies(sorted.slice(0, 18));
      } catch (err) {
        console.error("Failed to load top rated by year:", err);
      } finally {
        if (requestId === topRatedRequest.current) setLoadingTopRated(false);
      }
    };
    loadTopRated();
  };

  // ── Load Latest by Country ──────────────────────────────────────────
  const latestRequest = useRef(0);
  const selectLatestCountry = async (next: "usa" | "vietnam" | "korea" | "japan") => {
    if (next === latestCountry) return;
    setLatestCountry(next);
    const requestId = ++latestRequest.current;
    setLoadingLatest(true);
    try {
      const fetched = await fetchLatestByCountry(next);
      if (requestId === latestRequest.current) setLatestMovies(fetched);
    } catch (err) {
      console.error("Failed to load latest movies by country:", err);
    } finally {
      if (requestId === latestRequest.current) setLoadingLatest(false);
    }
  };

  // ── Realtime Search (TMDB) ─────────────────────────────────────────────────
  // An empty query shows no results without clearing state in the effect
  const hasSearchQuery = searchQuery.trim().length > 0;
  const visibleSearchResults = hasSearchQuery ? searchResults : [];
  useEffect(() => {
    if (!hasSearchQuery) return;

    const timeout = setTimeout(async () => {
      setLoadingSearch(true);
      try {
        const results = await searchMovies(searchQuery);
        setSearchResults(results);
      } catch (err) {
        console.error("Search failed:", err);
        setSearchResults([]);
      } finally {
        setLoadingSearch(false);
      }
    }, 400); // Debounce 400ms

    return () => clearTimeout(timeout);
  }, [searchQuery, hasSearchQuery]);

  // ── Xử lý Trượt ngang Carousel bằng nút ấn ──────────────────────────────────
  const handleScroll = (ref: React.RefObject<HTMLDivElement | null>, direction: "left" | "right") => {
    if (ref.current) {
      const scrollAmount = 600; // Trượt 600px mỗi lần click
      ref.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
    }
  };

  // Now Playing Filter Logic
  const filteredNowPlaying = (() => {
    if (nowPlayingWindow === "day") {
      const now = new Date();
      return [...initialNowPlaying].filter((movie) => {
        if (!movie.release_date) return false;
        const relDate = new Date(movie.release_date);
        const diffTime = now.getTime() - relDate.getTime();
        const diffDays = diffTime / (1000 * 60 * 60 * 24);
        return diffDays >= 0 && diffDays <= 15;
      });
    }
    return initialNowPlaying;
  })();

  const finalNowPlaying = (() => {
    if (nowPlayingWindow === "day" && filteredNowPlaying.length < 5) {
      // Fallback: sort by release date descending (newest first)
      return [...initialNowPlaying].sort((a, b) => {
        const dateA = a.release_date ? new Date(a.release_date).getTime() : 0;
        const dateB = b.release_date ? new Date(b.release_date).getTime() : 0;
        return dateB - dateA;
      });
    }
    return filteredNowPlaying;
  })();

  // Chỉ lấy top 10 phim cho mỗi hàng
  const topTrending = trendingMovies.slice(0, 10);
  const topNowPlaying = finalNowPlaying.slice(0, 10);
  const topTopRated = topRatedMovies.slice(0, 10);

  return (
    <div className="cinematic-shell min-h-screen bg-background">
      <Header
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onLogClick={() => setLogModalOpen(true)}
      />

      <main className="cinematic-container py-8 sm:py-10">


        {/* Content: search results OR home content */}
        {searchQuery.trim() ? (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <h1 className="text-lg font-medium text-white">
                {loadingSearch
                  ? `Searching for "${searchQuery}"...`
                  : visibleSearchResults.length > 0
                  ? `Results for "${searchQuery}"`
                  : `No results found for "${searchQuery}"`}
              </h1>
              {!loadingSearch && visibleSearchResults.length > 0 && (
                <span className="text-sm text-muted-foreground">
                  {visibleSearchResults.length} {visibleSearchResults.length === 1 ? "movie" : "movies"}
                </span>
              )}
            </div>
            {loadingSearch ? (
              <MovieGrid movies={[]} loading={true} />
            ) : (
              visibleSearchResults.length > 0 && <MovieGrid movies={visibleSearchResults} />
            )}
          </div>
        ) : (
          <div className="space-y-12">
            
            {/* ── 1. SECTION TRENDING: Carousel Trượt ngang ── */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-5">
                <h2 className="section-title">
                  Trending
                </h2>
                
                {/* Capsules Toggles: Today / This Week */}
                <div className="flex items-center rounded-full border border-border/40 bg-card/70 p-0.5 shadow-inner backdrop-blur-sm">
                  <button
                    onClick={() => selectTimeWindow("day")}
                    className={`px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all duration-200 select-none ${
                      timeWindow === "day"
                        ? "bg-primary/15 text-primary font-extrabold shadow"
                        : "text-muted-foreground hover:text-white"
                    }`}
                  >
                    Today
                  </button>
                  <button
                    onClick={() => selectTimeWindow("week")}
                    className={`px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all duration-200 select-none ${
                      timeWindow === "week"
                        ? "bg-primary/15 text-primary font-extrabold shadow"
                        : "text-muted-foreground hover:text-white"
                    }`}
                  >
                    This Week
                  </button>
                </div>

                {loadingTrending && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              </div>

              {/* Container Carousel */}
              <div className="relative group/carousel-trending w-full overflow-hidden">
                {/* Left navigation button */}
                <button
                  onClick={() => handleScroll(carouselTrendingRef, "left")}
                  className="absolute left-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border/20 bg-black/65 text-white shadow-xl opacity-0 transition-all duration-200 hover:bg-black/90 focus:outline-none group-hover/carousel-trending:opacity-100 cursor-pointer"
                  title="Previous"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                {/* Right navigation button */}
                <button
                  onClick={() => handleScroll(carouselTrendingRef, "right")}
                  className="absolute right-2 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border/20 bg-black/65 text-white shadow-xl opacity-0 transition-all duration-200 hover:bg-black/90 focus:outline-none group-hover/carousel-trending:opacity-100 cursor-pointer"
                  title="Next"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>

                {/* Right edge glowing/fade overlay */}
                <div className="absolute right-0 top-0 bottom-0 z-10 w-24 pointer-events-none bg-gradient-to-l from-background to-transparent" />

                {/* List trượt ngang */}
                <div
                  ref={carouselTrendingRef}
                  className="flex gap-4 overflow-x-auto scroll-smooth py-2 pr-24 select-none"
                  style={{
                    scrollbarWidth: "none",
                    msOverflowStyle: "none",
                  }}
                >
                  {topTrending.map((movie) => (
                    <div
                      key={`trending-${movie.media_type ?? "movie"}-${movie.id}`}
                      className="w-[150px] sm:w-[170px] flex-shrink-0"
                    >
                      <MovieCard movie={movie} />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* ── 2. SECTION NOW PLAYING: Carousel Trượt ngang ── */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-5">
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                  Now Playing
                </h2>

                {/* Capsules Toggles: Today / This Week */}
                <div className="flex items-center rounded-full border border-border/40 bg-card/70 p-0.5 shadow-inner backdrop-blur-sm">
                  <button
                    onClick={() => setNowPlayingWindow("day")}
                    className={`px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all duration-200 select-none ${
                      nowPlayingWindow === "day"
                        ? "bg-primary/15 text-primary font-extrabold shadow"
                        : "text-muted-foreground hover:text-white"
                    }`}
                  >
                    Today
                  </button>
                  <button
                    onClick={() => setNowPlayingWindow("week")}
                    className={`px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all duration-200 select-none ${
                      nowPlayingWindow === "week"
                        ? "bg-primary/15 text-primary font-extrabold shadow"
                        : "text-muted-foreground hover:text-white"
                    }`}
                  >
                    This Week
                  </button>
                </div>
              </div>

              {/* Container Carousel */}
              <div className="relative group/carousel-nowplaying w-full overflow-hidden">
                {/* Left navigation button */}
                <button
                  onClick={() => handleScroll(carouselNowPlayingRef, "left")}
                  className="absolute left-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 hover:bg-black/90 border border-border/20 text-white shadow-xl opacity-0 group-hover/carousel-nowplaying:opacity-100 transition-all duration-200 focus:outline-none z-20 cursor-pointer"
                  title="Previous"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                {/* Right navigation button */}
                <button
                  onClick={() => handleScroll(carouselNowPlayingRef, "right")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 hover:bg-black/90 border border-border/20 text-white shadow-xl opacity-0 group-hover/carousel-nowplaying:opacity-100 transition-all duration-200 focus:outline-none z-20 cursor-pointer"
                  title="Next"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>

                {/* Right edge glowing/fade overlay */}
                <div className="absolute right-0 top-0 bottom-0 w-24 bg-gradient-to-l from-background to-transparent pointer-events-none z-10" />

                {/* List trượt ngang */}
                <div
                  ref={carouselNowPlayingRef}
                  className="flex gap-4 overflow-x-auto scroll-smooth py-2 pr-24 select-none"
                  style={{
                    scrollbarWidth: "none",
                    msOverflowStyle: "none",
                  }}
                >
                  {topNowPlaying.map((movie) => (
                    <div
                      key={`nowplaying-${movie.media_type ?? "movie"}-${movie.id}`}
                      className="w-[150px] sm:w-[170px] flex-shrink-0"
                    >
                      <MovieCard movie={movie} />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* ── 3. SECTION TOP IMDB: Carousel Trượt ngang ── */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex flex-wrap items-center gap-5">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                    Top IMDb
                  </h2>

                  {/* Capsules: All Time + nearest 5 years (e.g. 2026…2022) */}
                  <div className="flex flex-wrap items-center rounded-full border border-border/40 bg-card/70 p-0.5 shadow-inner backdrop-blur-sm">
                    <button
                      onClick={() => selectTopRatedYear("all")}
                      className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all duration-200 select-none ${
                        topRatedYear === "all"
                          ? "bg-primary/15 text-primary font-extrabold shadow"
                          : "text-muted-foreground hover:text-white"
                      }`}
                    >
                      All Time
                    </button>
                    {topImdbYears.map((year) => (
                      <button
                        key={year}
                        onClick={() => selectTopRatedYear(year)}
                        className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all duration-200 select-none ${
                          topRatedYear === year
                            ? "bg-primary/15 text-primary font-extrabold shadow"
                            : "text-muted-foreground hover:text-white"
                        }`}
                      >
                        {year}
                      </button>
                    ))}
                  </div>

                  {loadingTopRated && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                </div>

                <Link
                  href="/top-250-imdb"
                  className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground transition-colors border border-border/60 hover:border-primary/40 hover:text-primary px-3 py-1 rounded-full bg-card/50"
                >
                  More →
                </Link>
              </div>

              {/* Container Carousel */}
              <div className="relative group/carousel-topimdb w-full overflow-hidden">
                {/* Left navigation button */}
                <button
                  onClick={() => handleScroll(carouselTopRatedRef, "left")}
                  className="absolute left-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 hover:bg-black/90 border border-border/20 text-white shadow-xl opacity-0 group-hover/carousel-topimdb:opacity-100 transition-all duration-200 focus:outline-none z-20 cursor-pointer"
                  title="Previous"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                {/* Right navigation button */}
                <button
                  onClick={() => handleScroll(carouselTopRatedRef, "right")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 hover:bg-black/90 border border-border/20 text-white shadow-xl opacity-0 group-hover/carousel-topimdb:opacity-100 transition-all duration-200 focus:outline-none z-20 cursor-pointer"
                  title="Next"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>

                {/* Right edge glowing/fade overlay */}
                <div className="absolute right-0 top-0 bottom-0 w-24 bg-gradient-to-l from-background to-transparent pointer-events-none z-10" />

                {/* List trượt ngang */}
                <div
                  ref={carouselTopRatedRef}
                  className="flex gap-4 overflow-x-auto scroll-smooth py-2 pr-24 select-none"
                  style={{
                    scrollbarWidth: "none",
                    msOverflowStyle: "none",
                  }}
                >
                  {topTopRated.map((movie) => (
                    <div
                      key={`toprated-${movie.media_type ?? "movie"}-${movie.id}`}
                      className="w-[150px] sm:w-[170px] flex-shrink-0"
                    >
                      <MovieCard movie={movie} />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* ── 4. SECTION LATEST BY COUNTRY: Carousel Trượt ngang ── */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-5">
                <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                  Latest by Country
                </h2>

                {/* Capsules Toggles: USA / Vietnam / Korea / Japan */}
                <div className="flex items-center rounded-full border border-border/40 bg-card/70 p-0.5 shadow-inner backdrop-blur-sm">
                  <button
                    onClick={() => selectLatestCountry("usa")}
                    className={`px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all duration-200 select-none ${
                      latestCountry === "usa"
                        ? "bg-primary/15 text-primary font-extrabold shadow"
                        : "text-muted-foreground hover:text-white"
                    }`}
                  >
                    USA
                  </button>
                  <button
                    onClick={() => selectLatestCountry("vietnam")}
                    className={`px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all duration-200 select-none ${
                      latestCountry === "vietnam"
                        ? "bg-primary/15 text-primary font-extrabold shadow"
                        : "text-muted-foreground hover:text-white"
                    }`}
                  >
                    Vietnam
                  </button>
                  <button
                    onClick={() => selectLatestCountry("korea")}
                    className={`px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all duration-200 select-none ${
                      latestCountry === "korea"
                        ? "bg-primary/15 text-primary font-extrabold shadow"
                        : "text-muted-foreground hover:text-white"
                    }`}
                  >
                    Korea
                  </button>
                  <button
                    onClick={() => selectLatestCountry("japan")}
                    className={`px-4 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all duration-200 select-none ${
                      latestCountry === "japan"
                        ? "bg-primary/15 text-primary font-extrabold shadow"
                        : "text-muted-foreground hover:text-white"
                    }`}
                  >
                    Japan
                  </button>
                </div>

                {loadingLatest && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              </div>

              {/* Container Carousel */}
              <div className="relative group/carousel-latest w-full overflow-hidden">
                {/* Left navigation button */}
                <button
                  onClick={() => handleScroll(carouselLatestRef, "left")}
                  className="absolute left-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 hover:bg-black/90 border border-border/20 text-white shadow-xl opacity-0 group-hover/carousel-latest:opacity-100 transition-all duration-200 focus:outline-none z-20 cursor-pointer"
                  title="Previous"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                {/* Right navigation button */}
                <button
                  onClick={() => handleScroll(carouselLatestRef, "right")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-black/70 hover:bg-black/90 border border-border/20 text-white shadow-xl opacity-0 group-hover/carousel-latest:opacity-100 transition-all duration-200 focus:outline-none z-20 cursor-pointer"
                  title="Next"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>

                {/* Right edge glowing/fade overlay */}
                <div className="absolute right-0 top-0 bottom-0 w-24 bg-gradient-to-l from-background to-transparent pointer-events-none z-10" />

                {/* List trượt ngang */}
                <div
                  ref={carouselLatestRef}
                  className="flex gap-4 overflow-x-auto scroll-smooth py-2 pr-24 select-none"
                  style={{
                    scrollbarWidth: "none",
                    msOverflowStyle: "none",
                  }}
                >
                  {latestMovies.map((movie) => (
                    <div
                      key={`latest-${movie.media_type ?? "movie"}-${movie.id}`}
                      className="w-[150px] sm:w-[170px] flex-shrink-0"
                    >
                      <MovieCard movie={movie} />
                    </div>
                  ))}
                </div>
              </div>
            </div>

          </div>
        )}
      </main>

      {/* Log Modal */}
      <LogModal
        open={logModalOpen}
        onOpenChange={setLogModalOpen}
        onSaved={() => {}}
      />

      <Footer />
    </div>
  );
}
