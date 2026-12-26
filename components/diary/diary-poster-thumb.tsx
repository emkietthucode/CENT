"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { fetchMovieDetails, getPosterUrl, getSeasonPosterPath } from "@/lib/tmdb";
import { updateDiaryEntry } from "@/lib/supabase";

const NO_POSTER = "/no-poster.svg";

/** Safe diary poster — handles null/empty/full-URL paths and load failures */
export function DiaryPosterThumb({
  posterPath,
  title,
  href,
  tmdbId,
  mediaType,
  seasonNumber,
  entryId,
}: {
  posterPath: string | null | undefined;
  title: string;
  href: string;
  tmdbId?: number;
  mediaType?: "movie" | "tv";
  seasonNumber?: number | null;
  entryId?: string;
}) {
  const [src, setSrc] = useState(() => getPosterUrl(posterPath, "w185"));
  const [prevPosterPath, setPrevPosterPath] = useState(posterPath);
  if (posterPath !== prevPosterPath) {
    setPrevPosterPath(posterPath);
    setSrc(getPosterUrl(posterPath, "w185"));
  }
  const isLocal = src.startsWith("/") || src.startsWith("data:");
  const isTmdb = src.includes("image.tmdb.org");

  // Recover missing posters from TMDB and optionally persist back to diary entry
  useEffect(() => {
    const missing =
      !posterPath ||
      !String(posterPath).trim() ||
      String(posterPath).trim() === "null";
    if (!missing || !tmdbId) return;

    let cancelled = false;
    (async () => {
      try {
        const type = mediaType === "tv" ? "tv" : "movie";
        const details = await fetchMovieDetails(tmdbId, type);
        const resolvedPoster =
          type === "tv" && seasonNumber != null
            ? getSeasonPosterPath(details?.seasons, seasonNumber, details?.poster_path ?? null)
            : (details?.poster_path ?? null);
        if (cancelled || !resolvedPoster) return;
        setSrc(getPosterUrl(resolvedPoster, "w185"));
        if (entryId) {
          // Best-effort fix so next load has the poster
          updateDiaryEntry(entryId, { poster_path: resolvedPoster }).catch(() => {});
        }
      } catch {
        // ignore — keep placeholder
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [posterPath, tmdbId, mediaType, seasonNumber, entryId]);

  return (
    <Link
      href={href}
      className="relative h-12 w-8 flex-shrink-0 overflow-hidden rounded border border-border/60 shadow transition-colors hover:border-primary bg-secondary/40"
    >
      <Image
        src={src || NO_POSTER}
        alt={title}
        fill
        sizes="32px"
        className="object-cover"
        unoptimized={isLocal || !isTmdb}
        onError={() => {
          if (src !== NO_POSTER) setSrc(NO_POSTER);
        }}
      />
    </Link>
  );
}
