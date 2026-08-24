"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Header } from "@/components/header";
import { MovieCard } from "@/components/movie-grid";
import { topIMDBMovies, type TopIMDBMovie } from "@/lib/top-imdb-data";
import { Footer } from "@/components/footer";
import { Loader2 } from "lucide-react";
import { LogModal } from "@/components/log-modal";
import type { TMDBMovie } from "@/types";

/** Fill in TMDBMovie fields that TopIMDBMovie omits so MovieCard is happy. */
function toTMDBMovie(m: TopIMDBMovie): TMDBMovie {
  return {
    ...m,
    original_title: m.title,
    backdrop_path: null,
    overview: "",
    popularity: 0,
    original_language: "",
  };
}

export default function Top250IMDBPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(24);
  const [loading, setLoading] = useState(false);
  const observerTarget = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = "Top 250 IMDb - CENT";
  }, []);

  const loadMore = useCallback(() => {
    if (visibleCount >= topIMDBMovies.length) return;
    setLoading(true);
    // 400ms loading simulation to display spinner smoothly
    setTimeout(() => {
      setVisibleCount((prev) => Math.min(prev + 24, topIMDBMovies.length));
      setLoading(false);
    }, 400);
  }, [visibleCount]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loading) {
          loadMore();
        }
      },
      { threshold: 0.1 }
    );

    const currentTarget = observerTarget.current;
    if (currentTarget) {
      observer.observe(currentTarget);
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget);
      }
      observer.disconnect();
    };
  }, [loadMore, loading]);

  const visibleMovies = topIMDBMovies.slice(0, visibleCount);

  return (
    <div className="cinematic-shell min-h-screen bg-background">
      <Header
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          // When searching from this page, redirect to home page with query param
          window.location.href = `/?search=${encodeURIComponent(q)}`;
        }}
        onLogClick={() => setLogModalOpen(true)}
      />

      <main className="cinematic-container py-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-4">
          <div>
            <h1 className="text-2xl font-black text-white tracking-[0.22em] uppercase">Top 250 IMDb</h1>
            <p className="text-sm text-muted-foreground mt-1">
              The greatest movies of all time, ranked based on actual IMDb scores
            </p>
          </div>
          <span className="badge-logged select-none h-fit px-4 py-1.5 text-sm">
            {topIMDBMovies.length} MOVIES
          </span>
        </div>

        {/* 6 bộ một hàng */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {visibleMovies.map((movie, index) => (
            <div key={movie.id} className="relative">
              {/* IMDb Rank badge */}
              <div className="absolute -left-2 -top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 border-primary/80 bg-card text-primary font-black text-xs shadow-lg select-none leading-none">
                {index + 1}
              </div>
              <MovieCard movie={toTMDBMovie(movie)} />
            </div>
          ))}
        </div>

        {/* Observer target element */}
        <div ref={observerTarget} className="h-24 flex items-center justify-center mt-8">
          {loading && visibleCount < topIMDBMovies.length ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <span className="text-sm">Loading more movies...</span>
            </div>
          ) : visibleCount >= topIMDBMovies.length ? (
            <p className="text-xs text-muted-foreground select-none">You have reached the end of the Top 250 IMDb list</p>
          ) : null}
        </div>
      </main>

      <LogModal
        open={logModalOpen}
        onOpenChange={setLogModalOpen}
        onSaved={() => {}}
      />

      <Footer />
    </div>
  );
}
