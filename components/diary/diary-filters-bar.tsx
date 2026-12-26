"use client";

import type { ChangeEvent, ReactNode } from "react";
import { ChevronDown, Download, RefreshCw, Search, Upload, X } from "lucide-react";
import { exportToCSV } from "./diary-csv";
import type { DiaryFilters } from "./use-diary-filters";
import type { DiaryEntry } from "@/types";

function FilterSelect({
  value,
  onChange,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <div className="relative shrink-0">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none rounded-md border border-border/40 bg-card/80 pl-2.5 pr-6 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground transition-all hover:border-border/80 hover:text-white cursor-pointer focus:border-primary/60 focus:outline-none"
      >
        {children}
      </select>
      <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
    </div>
  );
}

export function DiaryFiltersBar({
  entries,
  filters,
  onImportCSV,
  onSyncSeasonPosters,
  syncingSeasonPosters = false,
}: {
  entries: DiaryEntry[];
  filters: DiaryFilters;
  onImportCSV: (e: ChangeEvent<HTMLInputElement>) => void;
  onSyncSeasonPosters?: () => void;
  syncingSeasonPosters?: boolean;
}) {
  const hasSeasonedTvEntries = entries.some(
    (entry) => entry.media_type === "tv" && typeof entry.season_number === "number" && entry.season_number > 0
  );
  const {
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
  } = filters;

  return (
    <div 
      className="flex flex-nowrap items-center gap-2 overflow-x-auto border-b border-border/50 pb-4 select-none"
      style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
    >
      {/* Search Input */}
      <div className="relative shrink-0">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder="Search title or TMDB ID"
          className="w-44 rounded-md border border-border/40 bg-card/80 py-1.5 pl-8 pr-7 text-[11px] font-medium text-white placeholder:text-muted-foreground/70 transition-all hover:border-border/80 focus:border-primary/60 focus:outline-none sm:w-52"
        />
        {searchText && (
          <button
            type="button"
            onClick={() => setSearchText("")}
            className="absolute right-1.5 top-1/2 flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-white"
            title="Clear search"
          >
            <X className="h-3 w-3" />
          </button>
        )}
      </div>

      {/* Export / Import */}
      <button
        onClick={() => exportToCSV(entries)}
        className="flex shrink-0 items-center gap-1.5 rounded-md border border-border/40 bg-card/80 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground transition-all hover:border-border/80 hover:text-white cursor-pointer"
        title="Export diary as CSV file"
      >
        <Download className="h-3 w-3 text-primary" />
        Export
      </button>
      <label className="flex shrink-0 items-center gap-1.5 rounded-md border border-border/40 bg-card/80 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground transition-all hover:border-border/80 hover:text-white cursor-pointer">
        <Upload className="h-3 w-3 text-indigo-300" />
        Import
        <input type="file" accept=".csv" onChange={onImportCSV} className="hidden" />
      </label>

      {hasSeasonedTvEntries && onSyncSeasonPosters && (
        <button
          type="button"
          onClick={onSyncSeasonPosters}
          disabled={syncingSeasonPosters}
          className="flex shrink-0 items-center gap-1.5 rounded-md border border-border/40 bg-card/80 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground transition-all hover:border-border/80 hover:text-white disabled:opacity-50 cursor-pointer"
          title="Sync per-season posters from TMDB for logged TV series"
        >
          <RefreshCw className={`h-3 w-3 text-primary ${syncingSeasonPosters ? "animate-spin" : ""}`} />
          {syncingSeasonPosters ? "Syncing..." : "Season Posters"}
        </button>
      )}

      {/* Type */}
      <FilterSelect value={typeFilter} onChange={setTypeFilter}>
        <option value="all">TYPE</option>
        <option value="movie">MOVIE</option>
        <option value="tv">TV SERIES</option>
        </FilterSelect>

      {/* Rating */}
      <FilterSelect value={ratingFilter} onChange={setRatingFilter}>
        <option value="all">RATING</option>
        {[5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map((val) => (
          <option key={val} value={val}>{val} ★</option>
        ))}
        </FilterSelect>

      {/* Diary Year */}
      <FilterSelect value={diaryYearFilter} onChange={setDiaryYearFilter}>
        <option value="all">YEAR</option>
        {diaryYears.map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
        </FilterSelect>

      {/* Decade */}
      <FilterSelect value={decadeFilter} onChange={setDecadeFilter}>
        <option value="all">DECADE</option>
        {movieDecades.map((dec) => (
          <option key={dec} value={dec}>{dec}s</option>
        ))}
        </FilterSelect>

      {/* Genre */}
      <FilterSelect value={genreFilter} onChange={setGenreFilter}>
        <option value="all">GENRE</option>
        {allGenres.map((g) => (
          <option key={g} value={g}>{g}</option>
        ))}
        </FilterSelect>

      {/* Country */}
      <FilterSelect value={countryFilter} onChange={setCountryFilter}>
        <option value="all">COUNTRY</option>
        {allCountries.map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
        </FilterSelect>

      {/* Single Merged Sort Box */}
      <FilterSelect
          value={`${sortBy}_${sortOrder}`}
          onChange={(value) => {
            const [by, order] = value.split("_");
            setSortBy(by as typeof sortBy);
            setSortOrder(order as typeof sortOrder);
          }}
        >
          <option value="date_desc">SORT: DATE ▼</option>
          <option value="date_asc">SORT: DATE ▲</option>
          <option value="rating_desc">SORT: RATING ▼</option>
          <option value="rating_asc">SORT: RATING ▲</option>
        </FilterSelect>
    </div>
  );
}
