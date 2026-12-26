"use client";

import Image from "next/image";
import { Film, Heart, Tv } from "lucide-react";
import { DatePicker } from "@/components/date-picker";
import { getDirector, getPosterUrl, getSeasonPosterPath, getSeasonReleaseYear, getYear } from "@/lib/tmdb";
import type { DiaryEntry } from "@/types";
import type { TMDBMovieDetailWithSeasons } from "./load-media";
import { StarRating } from "./star-rating";

export function LogEntryStep({
  selectedMovie,
  existingLog,
  isEditing,
  customSeasonNames,
  selectedSeason,
  onSeasonChange,
  watchedOn,
  onWatchedOnChange,
  review,
  onReviewChange,
  rating,
  onRatingChange,
  liked,
  onLikedChange,
}: {
  selectedMovie: TMDBMovieDetailWithSeasons | null;
  existingLog: DiaryEntry | null;
  isEditing: boolean;
  customSeasonNames: Record<string, string>;
  selectedSeason: number | null;
  onSeasonChange: (season: number) => void;
  watchedOn: string;
  onWatchedOnChange: (date: string) => void;
  review: string;
  onReviewChange: (review: string) => void;
  rating: number;
  onRatingChange: (rating: number) => void;
  liked: boolean;
  onLikedChange: (liked: boolean) => void;
}) {
  const isTV = selectedMovie?.media_type === "tv";
  const numSeasons = selectedMovie?.number_of_seasons ?? 0;
  const director = selectedMovie ? getDirector(selectedMovie) : "";
  const year = selectedMovie ? getYear(selectedMovie.release_date) : null;
  const activeSeasonNumber = isTV && numSeasons > 1 ? selectedSeason : null;
  const previewPosterPath = selectedMovie
    ? getSeasonPosterPath(selectedMovie.seasons, activeSeasonNumber, selectedMovie.poster_path)
    : null;
  const displayYear = selectedMovie
    ? getSeasonReleaseYear(selectedMovie.seasons, activeSeasonNumber, year)
    : null;
  const seasonNumbers = (() => {
    const regular = (selectedMovie?.seasons ?? [])
      .filter((s) => s.season_number > 0)
      .map((s) => s.season_number)
      .sort((a, b) => a - b);
    return regular.length > 0 ? regular : Array.from({ length: numSeasons }, (_, i) => i + 1);
  })();

  return (
    <div className="flex gap-6">
      {/* Poster */}
      <div className="relative h-[300px] w-[200px] flex-shrink-0 overflow-hidden rounded-2xl border border-border/20 shadow-2xl">
        {selectedMovie && (
          <Image
            src={getPosterUrl(previewPosterPath, "w342")}
            alt={selectedMovie.title}
            fill
            sizes="200px"
            className="object-cover"
          />
        )}
      </div>

      {/* Form */}
      <div className="flex-1 space-y-5 min-w-0">
        {/* Title + Type Badge */}
        <div>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h2 className="text-2xl font-black leading-tight tracking-tight text-white">
              {selectedMovie?.title}
            </h2>
            {displayYear && <span className="text-lg font-bold text-muted-foreground">{displayYear}</span>}
          </div>
          <div className="flex items-center gap-2 mt-1.5">
            {isTV ? (
              <span className="flex items-center gap-1 rounded bg-indigo-400/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-200">
                <Tv className="h-3 w-3" /> TV Series
              </span>
            ) : (
              <span className="flex items-center gap-1 rounded bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                <Film className="h-3 w-3" /> Movie
              </span>
            )}
            {director && director !== "Unknown" && (
              <span className="text-xs text-muted-foreground">
                {isTV ? "Created by" : "Directed by"}{" "}
                <span className="text-white font-medium">{director}</span>
              </span>
            )}
          </div>
        </div>

        {existingLog && !isEditing && (
          <div className="rounded-md border border-primary/40 bg-primary/10 px-3.5 py-2.5 text-xs text-primary">
            <span className="font-bold uppercase tracking-wider">Previously logged</span>
            <span className="ml-2 text-foreground/80">
              Showing your latest log from {existingLog.watched_on}.
            </span>
          </div>
        )}

        {/* Season selection & Date picker Row */}
        <div className="flex flex-wrap items-center gap-3.5">
          
          {/* Watched On */}
          <div className="flex items-center gap-2.5 rounded-md border border-border/30 bg-card/60 px-3.5 py-1.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Watched on</span>
            <DatePicker
              value={watchedOn}
              onChange={onWatchedOnChange}
            />
          </div>
          
          {/* Dropdown Season Selection (Chỉ TV series nhiều season) */}
          {isTV && numSeasons > 1 && (
            <div className="flex items-center gap-2.5 rounded-md border border-border/30 bg-card/60 px-3.5 py-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Season</span>
              <select
                value={selectedSeason ?? seasonNumbers[0] ?? 1}
                onChange={(e) => onSeasonChange(Number(e.target.value))}
                className="cursor-pointer rounded border border-border/30 bg-card px-2.5 py-1 text-xs font-bold text-white transition-colors focus:border-primary focus:outline-none"
              >
                {seasonNumbers.map((s) => {
                  const customName = customSeasonNames[String(s)];
                  const TMDBName = selectedMovie.seasons?.find((x) => x.season_number === s)?.name;
                  const label = customName || TMDBName || `Season ${s}`;
                  return (
                    <option key={s} value={s}>
                      {label}
                    </option>
                  );
                })}
              </select>
            </div>
          )}  
        </div>

        {/* Review */}
        <textarea
          placeholder="Write your review..."
          value={review}
          onChange={(e) => onReviewChange(e.target.value)}
          className="h-28 w-full resize-none rounded-md border border-border/30 bg-card px-4 py-3 text-sm text-white placeholder:text-muted-foreground/50 transition-all duration-200 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/30"
        />

        {/* Rating + Like Box */}
        <div className="flex max-w-sm items-center gap-6 rounded-lg border border-border/30 bg-card/60 px-5 py-3.5">
          {/* Rating */}
          <div className="flex flex-col gap-1.5 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Rating</span>
            <div className="flex items-center h-8">
              <StarRating rating={rating} onRatingChange={onRatingChange} />
            </div>
          </div>

          {/* Vertical Divider */}
          <div className="w-[1px] h-9 bg-border/40" />

          {/* Like */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-center text-muted-foreground">Like</span>
            <div className="flex items-center justify-center h-8 w-12">
              <button 
                type="button" 
                onClick={() => onLikedChange(!liked)} 
                className="rounded-full p-1.5 text-muted-foreground transition-all hover:bg-white/10 hover:text-accent active:scale-95"
                title="Like this film"
              >
                <Heart
                  className={`h-6 w-6 transition-colors ${
                    liked ? "fill-accent text-accent" : "fill-transparent currentColor"
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
