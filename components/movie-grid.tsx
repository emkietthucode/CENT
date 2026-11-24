"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { Star, Tv, Film, Eye, RotateCcw } from "lucide-react";
import { getPosterUrl, getYear } from "@/lib/tmdb";
import { getOmdbData, parseOMDBRatings } from "@/lib/omdb";
import { getLoggedStatusMap, type LoggedStatus } from "@/lib/supabase";
import type { TMDBMovie } from "@/types";

interface MovieGridProps {
  movies: TMDBMovie[];
  title?: string;
  loading?: boolean;
}

export function MovieGrid({ movies, title, loading = false }: MovieGridProps) {
  if (loading) {
    return (
      <section className="w-full">
        {title && (
          <div className="mb-4 flex items-center justify-between">
            <h2 className="section-title">{title}</h2>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-[2/3] rounded-xl bg-secondary/80" />
              <div className="mt-1.5 space-y-1">
                <div className="h-2.5 w-3/4 rounded bg-secondary" />
                <div className="h-2 w-1/2 rounded bg-secondary" />
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="w-full">
      {title && (
        <div className="mb-4 flex items-center justify-between">
          <h2 className="section-title">{title}</h2>
          <span className="text-xs uppercase tracking-wider text-muted-foreground hover:text-white cursor-pointer transition-colors">
            More
          </span>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
        {movies.map((movie) => (
          <MovieCard key={`${movie.media_type ?? "movie"}-${movie.id}`} movie={movie} />
        ))}
      </div>
    </section>
  );
}

// Shared shape so that every poster badge lines up, whatever it contains.
const POSTER_CHIP =
  "absolute top-1.5 z-10 flex h-5 items-center gap-1 rounded-md px-1.5 text-[11px] leading-none backdrop-blur-sm select-none";

export function MovieCard({ movie, rank }: { movie: TMDBMovie; rank?: number }) {
  const posterUrl = getPosterUrl(movie.poster_path, "w342");
  const year = getYear(movie.release_date);
  const isTV = movie.media_type === "tv";
  const href = isTV ? `/tv/${movie.id}` : `/movie/${movie.id}`;

  // Điểm TMDB thô 0-10 và số lượng vote
  const tmdbRating = movie.vote_average ? movie.vote_average.toFixed(1) : "0.0";

  // OMDB Ratings State
  const [omdbRatings, setOmdbRatings] = useState<{ imdb?: string; rottenTomatoes?: string; metacritic?: string } | null>(null);

  // Trạng thái đã log / xem lại (badge trên poster)
  const [logged, setLogged] = useState<LoggedStatus | null>(null);

  useEffect(() => {
    let active = true;
    const loadOmdb = async () => {
      const y = getYear(movie.release_date);
      const data = await getOmdbData(movie.id, movie.title, y, movie.media_type ?? "movie");
      if (active && data) {
        setOmdbRatings(parseOMDBRatings(data));
      }
    };
    loadOmdb();
    return () => {
      active = false;
    };
  }, [movie]);

  // Đọc trạng thái log từ Map cache (1 query dùng chung cho cả trang)
  useEffect(() => {
    let logActive = true;
    const key = `${movie.media_type ?? "movie"}-${movie.id}`;
    getLoggedStatusMap()
      .then((map) => {
        if (logActive) setLogged(map.get(key) ?? null);
      })
      .catch(() => {});
    return () => {
      logActive = false;
    };
  }, [movie.id, movie.media_type]);

  return (
    <Link href={href} className="group/movie-card">
      <div className="poster-frame aspect-[2/3] border border-transparent transition-all duration-300 group-hover/movie-card:border-primary/60 group-hover/movie-card:shadow-lg group-hover/movie-card:shadow-primary/10">
        <Image
          src={posterUrl}
          alt={movie.title}
          fill
          className="object-cover transition-transform duration-300 group-hover/movie-card:scale-105"
          sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, 16vw"
        />

        {/* Góc trên phải: đã log / xem lại, kèm điểm của mình */}
        {logged?.logged && (
          <div
            className={`${POSTER_CHIP} right-1.5 bg-primary font-bold text-primary-foreground`}
            title={
              logged.rewatched
                ? `Logged (rewatched)${logged.rating ? ` · ${logged.rating}★` : ""}`
                : `Logged${logged.rating ? ` · ${logged.rating}★` : ""}`
            }
          >
            {logged.rewatched ? <RotateCcw className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            {logged.rating > 0 && (
              <span className="flex items-center gap-0.5 tabular-nums">
                {logged.rating}
                <Star className="h-2.5 w-2.5 fill-current" />
              </span>
            )}
          </div>
        )}

        {/* Góc trên trái: hạng trong bảng xếp hạng, hoặc loại phim */}
        {rank ? (
          <div className={`${POSTER_CHIP} left-1.5 min-w-5 justify-center bg-black/75 font-bold text-white tabular-nums`}>
            {rank}
          </div>
        ) : (
          <div className={`${POSTER_CHIP} left-1.5 bg-black/65 font-medium text-white`}>
            {isTV ? <Tv className="h-3 w-3" /> : <Film className="h-3 w-3" />}
            {isTV ? "TV" : "Movie"}
          </div>
        )}

        {/* Hover overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover/movie-card:opacity-100 transition-opacity duration-200">
          <div className="absolute bottom-0 left-0 right-0 p-2">
            <h3 className="text-sm font-medium text-white leading-tight line-clamp-2">{movie.title}</h3>
            {/* Tên gốc nếu khác tên tiếng Anh */}
            {movie.original_title && movie.original_title !== movie.title && (
              <p className="text-xs text-muted-foreground line-clamp-1">{movie.original_title}</p>
            )}
            {year && <p className="text-xs text-muted-foreground">{year}</p>}
          </div>
        </div>
      </div>

      {/* Stats — priority: IMDb → Tomato → TMDB → Metacritic */}
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground select-none">
        {/* 1. IMDb */}
        {omdbRatings?.imdb && (
          <span className="flex items-center gap-0.5 text-white font-medium" title="IMDb Rating">
            <span className="bg-[#f4c95d] text-black font-extrabold px-0.5 py-px rounded-[2px] text-[8px] leading-none tracking-tighter">IMDb</span>
            {omdbRatings.imdb}
          </span>
        )}

        {/* 2. Rotten Tomatoes */}
        {omdbRatings?.rottenTomatoes && (
          (() => {
            const score = parseInt(omdbRatings.rottenTomatoes.replace("%", ""), 10);
            const isFresh = score >= 60;
            return (
              <span className="flex items-center gap-0.5 text-white font-medium" title={`Rotten Tomatoes ${isFresh ? "Fresh" : "Rotten"}`}>
                <span className="text-[11px] leading-none">{isFresh ? "🍅" : "🤢"}</span>
                {omdbRatings.rottenTomatoes}
              </span>
            );
          })()
        )}

        {/* 3. TMDB */}
        <span className="flex items-center gap-0.5 text-white font-medium" title="TMDB Rating">
          <Star className="h-3.5 w-3.5 fill-accent text-accent" />
          {tmdbRating}
        </span>

        {/* 4. Metacritic (optional extra) */}
        {omdbRatings?.metacritic && (
          (() => {
            const score = parseInt(omdbRatings.metacritic, 10);
            let bgClass = "bg-red-500";
            if (score >= 61) bgClass = "bg-emerald-500";
            else if (score >= 40) bgClass = "bg-amber-400";
            return (
              <span className="flex items-center gap-0.5 text-white font-medium" title="Metascore">
                <span className={`${bgClass} text-black font-extrabold px-0.5 py-px rounded-[2px] text-[8px] leading-none`}>M</span>
                {score}
              </span>
            );
          })()
        )}
      </div>
    </Link>
  );
}
