/**
 * Nguonc API Client & TMDB Title Mapping Utility
 * Nguonc API: https://phim.nguonc.com/api/films/search?keyword={keyword}
 */

import { searchMovies } from "@/lib/tmdb";
import type { TMDBMovie } from "@/types";

export interface NguoncFilmItem {
  id: string;
  name: string;
  slug: string;
  original_name: string;
  thumb_url: string;
  poster_url: string;
  created: string;
  modified: string;
  description: string;
  total_episodes: number;
  current_episode: string;
  time: string;
  quality: string;
  language: string;
  director: string | null;
  casts: string | null;
}

export interface NguoncSearchResponse {
  status: string | boolean;
  paginate?: {
    current_page: number;
    total_page: number;
    total_items: number;
    items_per_page: number;
  };
  items?: NguoncFilmItem[];
}

export interface TitleMappingResult {
  inputTitle: string;
  nguoncMatch: {
    name: string;
    original_name: string;
    slug: string;
    thumb_url: string;
    poster_url: string;
    quality?: string;
    language?: string;
  } | null;
  tmdbMatch: {
    id: number;
    title: string;
    original_title: string;
    release_date: string;
    year: number | null;
    media_type: "movie" | "tv";
    poster_path: string | null;
    vote_average: number;
    overview: string;
  } | null;
  status: "matched" | "nguonc_only" | "not_found";
}

/** Search Nguonc API by keyword */
export async function searchNguoncFilms(keyword: string): Promise<NguoncFilmItem[]> {
  if (!keyword || !keyword.trim()) return [];
  try {
    const url = `https://phim.nguonc.com/api/films/search?keyword=${encodeURIComponent(keyword.trim())}`;
    const res = await fetch(url, {
      method: "GET",
      headers: { accept: "application/json" },
      next: { revalidate: 3600 },
    });
    if (!res.ok) return [];
    const data: NguoncSearchResponse = await res.json();
    if (data.status === "success" || data.status === true) {
      return data.items || [];
    }
    return [];
  } catch (err) {
    console.error(`[Nguonc API] Search error for "${keyword}":`, err);
    return [];
  }
}

/**
 * Maps an input title (Vietnamese or English) to Nguonc API -> Original Title -> TMDB ID
 */
export async function mapTitleToNguoncAndTmdb(inputTitle: string): Promise<TitleMappingResult> {
  const trimmed = inputTitle.trim();
  if (!trimmed) {
    return {
      inputTitle,
      nguoncMatch: null,
      tmdbMatch: null,
      status: "not_found",
    };
  }

  // 1. Step 1: Query Nguonc API
  const nguoncItems = await searchNguoncFilms(trimmed);
  let bestNguonc: NguoncFilmItem | null = null;

  if (nguoncItems.length > 0) {
    const lowerInput = trimmed.toLowerCase();
    bestNguonc =
      nguoncItems.find((item) => {
        const n = (item.name || "").toLowerCase();
        const orig = (item.original_name || "").toLowerCase();
        return n === lowerInput || orig === lowerInput;
      }) || nguoncItems[0];
  }

  const nguoncMatch = bestNguonc
    ? {
        name: bestNguonc.name,
        original_name: bestNguonc.original_name,
        slug: bestNguonc.slug,
        thumb_url: bestNguonc.thumb_url,
        poster_url: bestNguonc.poster_url,
        quality: bestNguonc.quality,
        language: bestNguonc.language,
      }
    : null;

  // 2. Step 2: Query TMDB
  // Try candidate search queries in priority:
  // A. Nguonc's original_name (most accurate for international films)
  // B. Input Title / Nguonc's name
  const queryCandidates = Array.from(
    new Set(
      [bestNguonc?.original_name, trimmed, bestNguonc?.name].filter(
        Boolean
      ) as string[]
    )
  );

  let tmdbResults: TMDBMovie[] = [];
  for (const q of queryCandidates) {
    try {
      const res = await searchMovies(q);
      if (res && res.length > 0) {
        tmdbResults = res;
        break;
      }
    } catch {
      // ignore & try next candidate
    }
  }

  let bestTmdb: TMDBMovie | null = null;
  if (tmdbResults.length > 0) {
    const origTarget = (bestNguonc?.original_name || trimmed).toLowerCase();
    bestTmdb =
      tmdbResults.find((m) => {
        const t = (m.title || "").toLowerCase();
        const ot = (m.original_title || "").toLowerCase();
        return t === origTarget || ot === origTarget;
      }) || tmdbResults[0];
  }

  const tmdbMatch = bestTmdb
    ? {
        id: bestTmdb.id,
        title: bestTmdb.title,
        original_title: bestTmdb.original_title || bestTmdb.title,
        release_date: bestTmdb.release_date || "",
        year: bestTmdb.release_date
          ? parseInt(bestTmdb.release_date.substring(0, 4)) || null
          : null,
        media_type: (bestTmdb.media_type === "tv" ? "tv" : "movie") as
          | "movie"
          | "tv",
        poster_path: bestTmdb.poster_path || null,
        vote_average: bestTmdb.vote_average || 0,
        overview: bestTmdb.overview || "",
      }
    : null;

  let status: "matched" | "nguonc_only" | "not_found" = "not_found";
  if (tmdbMatch) {
    status = "matched";
  } else if (nguoncMatch) {
    status = "nguonc_only";
  }

  return {
    inputTitle: trimmed,
    nguoncMatch,
    tmdbMatch,
    status,
  };
}

/** CSV Export helper for Title Mapping Results */
export function exportTitleMappingsToCSV(results: TitleMappingResult[]) {
  const headers = [
    "input_title",
    "nguonc_name",
    "nguonc_original_name",
    "tmdb_id",
    "tmdb_title",
    "tmdb_original_title",
    "release_year",
    "media_type",
    "tmdb_rating",
    "status",
    "tmdb_poster_path",
  ];

  const escapeCSV = (val: unknown) => {
    if (val === null || val === undefined) return "";
    const str = String(val);
    if (
      str.includes(",") ||
      str.includes('"') ||
      str.includes("\n") ||
      str.includes("\r")
    ) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = results.map((item) => [
    item.inputTitle,
    item.nguoncMatch?.name || "",
    item.nguoncMatch?.original_name || "",
    item.tmdbMatch?.id || "",
    item.tmdbMatch?.title || "",
    item.tmdbMatch?.original_title || "",
    item.tmdbMatch?.year || "",
    item.tmdbMatch?.media_type || "",
    item.tmdbMatch?.vote_average || "",
    item.status,
    item.tmdbMatch?.poster_path || "",
  ]);

  const csvContent = [
    headers.join(","),
    ...rows.map((r) => r.map(escapeCSV).join(",")),
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute(
    "download",
    `cent_title_tmdb_mappings_${new Date().toISOString().split("T")[0]}.csv`
  );
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
