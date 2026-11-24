"use client";

import Image from "next/image";
import { Film, Loader2, Tv } from "lucide-react";
import { Input } from "@/components/ui/input";
import { getPosterUrl, getYear } from "@/lib/tmdb";
import type { TMDBMovie } from "@/types";

export function LogSearchStep({
  query,
  onQueryChange,
  results,
  searching,
  detailLoading,
  onSelect,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  results: TMDBMovie[];
  searching: boolean;
  detailLoading: boolean;
  onSelect: (item: TMDBMovie) => void;
}) {
  return (
    <div className="flex flex-col items-center">
      <div className="relative w-full max-w-2xl">
        <Input
          type="text"
          placeholder="Search movies or TV series..."
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          className="h-12 w-full border border-border/40 bg-card/90 text-white placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary"
          autoFocus
        />
        {(searching || detailLoading) && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-primary" />
        )}
      </div>

      <p className="mt-2 text-xs text-muted-foreground">
        Supports Vietnamese, English, Chinese, Japanese, Korean and other languages
      </p>

      {/* Results */}
      {results.length > 0 && (
        <div className="mt-4 max-h-[340px] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border/40 bg-card divide-y divide-border/20">
          {results.map((item) => (
            <button
              key={`${item.media_type}-${item.id}`}
              onClick={() => onSelect(item)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-primary/8"
            >
              {/* Poster nhỏ */}
              <div className="relative h-16 w-11 flex-shrink-0 overflow-hidden rounded border border-border/30">
                <Image
                  src={getPosterUrl(item.poster_path, "w185")}
                  alt={item.title}
                  fill
                  sizes="44px"
                  className="object-cover"
                />
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-extrabold text-white truncate text-sm">{item.title}</p>
                  {/* Badge: TV Series hoặc Movie */}
                  {item.media_type === "tv" ? (
                    <span className="flex-shrink-0 flex items-center gap-1 rounded bg-indigo-400/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-indigo-200">
                      <Tv className="h-3 w-3" /> TV
                    </span>
                  ) : (
                    <span className="flex-shrink-0 flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary">
                      <Film className="h-3 w-3" /> Movie
                    </span>
                  )}
                </div>

                {/* Tên gốc (nếu khác tên tiếng Anh) */}
                {item.original_title && item.original_title !== item.title && (
                  <p className="text-xs text-muted-foreground truncate">{item.original_title}</p>
                )}

                <p className="text-xs text-muted-foreground mt-0.5">
                  {getYear(item.release_date) ?? "N/A"}
                  {item.vote_average > 0 && (
                    <span className="ml-2 font-semibold text-primary">★ {item.vote_average.toFixed(1)}</span>
                  )}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {query.trim() && !searching && results.length === 0 && (
        <p className="mt-6 text-sm text-muted-foreground">
          No results found for &quot;{query}&quot;
        </p>
      )}
    </div>
  );
}
