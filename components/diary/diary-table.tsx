"use client";

import Link from "next/link";
import { Film, MessageSquare, Pencil, RotateCcw, Trash2, Tv } from "lucide-react";
import { DiaryPosterThumb } from "./diary-poster-thumb";
import { TableLikeToggle, TableStarRating } from "./diary-table-cells";
import { normalizeWatchedOn } from "./use-diary-filters";
import type { DiaryEntry } from "@/types";

export function DiaryTable({
  entries,
  onEdit,
  onRequestDelete,
}: {
  entries: DiaryEntry[];
  onEdit: (entry: DiaryEntry) => void;
  onRequestDelete: (id: string) => void;
}) {
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs text-muted-foreground min-w-[700px]">
        <thead>
          <tr className="h-10 select-none border-b border-border/60 text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
            <th className="w-20 text-center">Month</th>
            <th className="w-12 text-center">Day</th>
            <th className="pl-4">Film</th>
            <th className="w-20 text-center">Released</th>
            <th className="w-32 text-center">Rating</th>
            <th className="w-12 text-center">Like</th>
            <th className="w-16 text-center">Rewatch</th>
            <th className="w-16 text-center">Review</th>
            <th className="w-20 text-center pr-2">Edit</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/30">
          {entries.map((entry, index) => {
            // Parse date parts (normalize ISO format)
            const parts = normalizeWatchedOn(entry.watched_on).split(" ");
            const day = parts[0] || "";
            const month = parts[1] || "";
            const year = parts[2] || "";
            
            const currentMonthYear = `${month} ${year}`;
            const prevParts = index > 0 ? normalizeWatchedOn(entries[index - 1].watched_on).split(" ") : null;
            const showMonthBadge = !prevParts || `${prevParts[1] || ""} ${prevParts[2] || ""}` !== currentMonthYear;
            
            const isTV = entry.media_type === "tv";
            const href = isTV ? `/tv/${entry.tmdb_id}` : `/movie/${entry.tmdb_id}`;
            
            return (
              <tr
                key={entry.id}
                className="h-16 group/row transition-colors hover:bg-card/40"
              >
                {/* Month badge */}
                <td className="align-middle text-center w-20">
                  {showMonthBadge && (
                    <div className="mx-auto flex h-13 w-16 flex-col items-center justify-center rounded border border-border/40 border-t-4 border-t-primary bg-card text-center select-none shadow-md">
                      <div className="text-[10px] font-black tracking-widest text-white uppercase leading-none mt-1">{month.substring(0, 3)}</div>
                      <div className="text-[9px] font-bold text-muted-foreground mt-1 leading-none mb-1">{year}</div>
                    </div>
                  )}
                </td>
                
                {/* Day number */}
                <td className="align-middle text-center text-lg font-bold text-muted-foreground/80 tabular-nums">
                  {day}
                </td>
                
                {/* Film Poster & Title */}
                <td className="align-middle pl-4">
                  <div className="flex items-center gap-3">
                    <DiaryPosterThumb
                      posterPath={entry.poster_path}
                      title={entry.title}
                      href={href}
                      tmdbId={entry.tmdb_id}
                      mediaType={entry.media_type}
                      seasonNumber={entry.season_number}
                      entryId={entry.id}
                    />
                    
                    {/* Title */}
                    <div className="min-w-0">
                      <Link href={href} className="block truncate text-sm font-extrabold text-white transition-colors hover:text-primary">
                        {entry.title}
                      </Link>
                      {!isTV ? (
                        <span className="mt-0.5 inline-flex items-center gap-0.5 rounded bg-primary/10 px-1.5 py-0.5 text-[8px] font-semibold leading-none text-primary select-none">
                          <Film className="h-2 w-2" /> Movie
                        </span>
                      ) : (
                        <span className="mt-0.5 inline-flex items-center gap-0.5 rounded bg-indigo-400/10 px-1.5 py-0.5 text-[8px] font-semibold leading-none text-indigo-300 select-none">
                          <Tv className="h-2 w-2" /> TV Series
                        </span>
                      )}
                    </div>
                  </div>
                </td>
                
                {/* Release Year */}
                <td className="align-middle text-center font-bold text-muted-foreground/80">
                  {entry.year || "—"}
                </td>
                
                {/* Stars rating */}
                <td className="align-middle text-center">
                  <TableStarRating
                    entryId={entry.id!}
                    initialRating={entry.rating}
                  />
                </td>
                
                {/* Like */}
                <td className="align-middle text-center">
                  <TableLikeToggle
                    entryId={entry.id!}
                    initialLiked={entry.liked}
                  />
                </td>
                
                {/* Rewatch */}
                <td className="align-middle text-center">
                  {entry.watched_before && (
                    <RotateCcw className="mx-auto h-3.5 w-3.5 select-none text-indigo-300" />
                  )}
                </td>
                
                {/* Review snippet icon */}
                <td className="align-middle text-center">
                  {entry.review ? (
                    <div className="relative group/tooltip inline-block">
                      <MessageSquare className="mx-auto h-3.5 w-3.5 cursor-help text-muted-foreground transition-colors hover:text-primary" />
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 p-2 rounded bg-black/95 text-white border border-border text-[10px] leading-relaxed shadow-xl opacity-0 group-hover/tooltip:opacity-100 transition-opacity pointer-events-none z-50 text-left">
                        {entry.review}
                      </div>
                    </div>
                  ) : (
                    "—"
                  )}
                </td>
                
                {/* Edit / Actions */}
                <td className="align-middle text-center pr-2">
                  <div className="flex items-center justify-center gap-1.5 opacity-0 group-hover/row:opacity-100 transition-opacity">
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onEdit(entry);
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-black/40 text-muted-foreground transition-colors hover:bg-black/60 hover:text-primary cursor-pointer"
                      title="Edit entry"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onRequestDelete(entry.id!);
                        }}
                      className="h-7 w-7 flex items-center justify-center rounded-full bg-black/40 text-muted-foreground hover:text-red-400 hover:bg-black/60 transition-colors cursor-pointer"
                      title="Delete entry"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
