import { useMemo, useState } from "react";
import { formatDate, robustParseDate } from "@/lib/utils";
import type { DiaryEntry } from "@/types";
import type { EnrichedDiaryEntry } from "./use-diary-enrichment";

// ─── Date normalizer: handle both "DD Mon YYYY" and "YYYY-MM-DD" formats ──────
export function normalizeWatchedOn(watchedOn: string): string {
  const parsed = robustParseDate(watchedOn);
  if (parsed) {
    return formatDate(parsed);
  }
  return watchedOn;
}

/** Filter/sort state, the options offered by each filter, and the resulting list. */
export function useDiaryFilters(entries: DiaryEntry[], entriesWithOmdb: EnrichedDiaryEntry[]) {
  // Filters state
  // Ô tìm kiếm nội bộ diary — lọc theo tên phim hoặc tmdb_id (dữ liệu đã tải sẵn)
  const [searchText, setSearchText] = useState<string>("");
  const [ratingFilter, setRatingFilter] = useState<string>("all");
  const [diaryYearFilter, setDiaryYearFilter] = useState<string>("all");
  const [decadeFilter, setDecadeFilter] = useState<string>("all");
  const [genreFilter, setGenreFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [countryFilter, setCountryFilter] = useState<string>("all");
  // Sort: watched date (default) or personal rating top-down / bottom-up
  const [sortBy, setSortBy] = useState<"date" | "rating">("date");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");

  // Extract dynamic filters
  const diaryYears = useMemo(() => {
    const years = new Set<string>();
    entries.forEach((e) => {
      const parts = normalizeWatchedOn(e.watched_on).split(" ");
      const y = parts[2];
      if (y) years.add(y);
    });
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [entries]);

  const movieDecades = useMemo(() => {
    const decades = new Set<number>();
    entries.forEach((e) => {
      if (e.year) {
        decades.add(Math.floor(e.year / 10) * 10);
      }
    });
    return Array.from(decades).sort((a, b) => b - a);
  }, [entries]);

  const allGenres = useMemo(() => {
    const genresSet = new Set<string>();
    entriesWithOmdb.forEach((entry) => {
      if (entry.genres) {
        entry.genres.forEach((g) => genresSet.add(g));
      }
    });
    return Array.from(genresSet).sort();
  }, [entriesWithOmdb]);

  const allCountries = useMemo(() => {
    const countriesSet = new Set<string>();
    entriesWithOmdb.forEach((entry) => {
      if (entry.countries) {
        entry.countries.forEach((c) => countriesSet.add(c));
      }
    });
    return Array.from(countriesSet).sort();
  }, [entriesWithOmdb]);

  // Handle Filtering & Sorting
  const filteredEntries = useMemo(() => {
    let result = [...entriesWithOmdb];

    // Tìm kiếm theo tên phim hoặc tmdb_id (dữ liệu diary đã tải sẵn — không gọi mạng)
    const q = searchText.trim().toLowerCase();
    if (q) {
      result = result.filter((e) => {
        const titleMatch = (e.title || "").toLowerCase().includes(q);
        const idMatch = String(e.tmdb_id) === q || String(e.tmdb_id).includes(q);
        return titleMatch || idMatch;
      });
    }

    if (ratingFilter !== "all") {
      result = result.filter((e) => e.rating === parseFloat(ratingFilter));
    }

    if (diaryYearFilter !== "all") {
      result = result.filter((e) => {
        const parts = normalizeWatchedOn(e.watched_on).split(" ");
        return parts[2] === diaryYearFilter;
      });
    }

    if (decadeFilter !== "all") {
      const dec = parseInt(decadeFilter);
      result = result.filter((e) => {
        if (!e.year) return false;
        return Math.floor(e.year / 10) * 10 === dec;
      });
    }

    if (genreFilter !== "all") {
      result = result.filter((e) => e.genres && e.genres.includes(genreFilter));
    }

    if (typeFilter !== "all") {
      result = result.filter((e) => e.media_type === typeFilter);
    }

    if (countryFilter !== "all") {
      result = result.filter((e) => e.countries && e.countries.includes(countryFilter));
    }

    // Sort: rating top-down, or watched date
    result.sort((a, b) => {
      if (sortBy === "rating") {
        const ratingDiff =
          sortOrder === "desc" ? (b.rating || 0) - (a.rating || 0) : (a.rating || 0) - (b.rating || 0);
        if (ratingDiff !== 0) return ratingDiff;
        // tie-break by watched date (newest first)
        const dateA = new Date(normalizeWatchedOn(a.watched_on)).getTime();
        const dateB = new Date(normalizeWatchedOn(b.watched_on)).getTime();
        return dateB - dateA;
      }

      const dateA = new Date(normalizeWatchedOn(a.watched_on)).getTime();
      const dateB = new Date(normalizeWatchedOn(b.watched_on)).getTime();
      return sortOrder === "desc" ? dateB - dateA : dateA - dateB;
    });

    return result;
  }, [entriesWithOmdb, searchText, ratingFilter, diaryYearFilter, decadeFilter, genreFilter, typeFilter, countryFilter, sortBy, sortOrder]);

  const filterKey = [searchText, ratingFilter, diaryYearFilter, decadeFilter, genreFilter, typeFilter, countryFilter, sortBy, sortOrder].join("|");

  return {
    searchText, setSearchText,
    ratingFilter, setRatingFilter,
    diaryYearFilter, setDiaryYearFilter,
    decadeFilter, setDecadeFilter,
    genreFilter, setGenreFilter,
    typeFilter, setTypeFilter,
    countryFilter, setCountryFilter,
    sortBy, setSortBy,
    sortOrder, setSortOrder,
    diaryYears, movieDecades, allGenres, allCountries,
    filteredEntries, filterKey,
  };
}

export type DiaryFilters = ReturnType<typeof useDiaryFilters>;
