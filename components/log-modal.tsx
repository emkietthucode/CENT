"use client";

import { useState, useEffect } from "react";
import { X, ChevronLeft, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { searchMovies, getDirector, getYear, getSeasonReleaseYear, getSeasonPosterPath } from "@/lib/tmdb";
import { addDiaryEntry, updateDiaryEntry, deleteDiaryEntry, refreshLoggedStatusMap, STATIC_USER_ID, supabase } from "@/lib/supabase";
import type { TMDBMovie, DiaryEntry } from "@/types";
import { useIsClient } from "@/hooks/use-is-client";
import { formatDate } from "@/lib/utils";
import { loadMediaWithCustomization, type TMDBMovieDetailWithSeasons } from "@/components/log/load-media";
import { LogEntryStep } from "@/components/log/log-entry-step";
import { LogSearchStep } from "@/components/log/log-search-step";

export interface LogModalInitialMedia {
  id: number;
  title: string;
  media_type?: "movie" | "tv";
  poster_path: string | null;
  release_date?: string;
}

interface LogModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  editEntry?: DiaryEntry | null;
  initialMedia?: LogModalInitialMedia | null;
}

export function LogModal({ open, onOpenChange, onSaved, editEntry, initialMedia }: LogModalProps) {
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1: Search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<TMDBMovie[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // Step 2: Selected item
  const [selectedMovie, setSelectedMovie] = useState<TMDBMovieDetailWithSeasons | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Form state. The modal renders only on the client (see useIsClient), so the
  // date default cannot cause a hydration mismatch.
  const [watchedOn, setWatchedOn] = useState(() => formatDate(new Date()));
  const [review, setReview] = useState("");
  const [rating, setRating] = useState(0);
  const [liked, setLiked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [existingLog, setExistingLog] = useState<DiaryEntry | null>(null);

  // State quản lý season chọn (TV series nhiều season)
  const [selectedSeason, setSelectedSeason] = useState<number | null>(null);

  // Customizations
  const [customSeasonNames, setCustomSeasonNames] = useState<Record<string, string>>({});
  const [customPosterPath, setCustomPosterPath] = useState<string | null>(null);

  // Edit entry whose values have been copied into the form
  const [prefilledEntry, setPrefilledEntry] = useState<DiaryEntry | null>(null);

  const isClient = useIsClient();

  const isTV = selectedMovie?.media_type === "tv";
  const numSeasons = selectedMovie?.number_of_seasons ?? 0;

  // Pre-fill the form from editEntry while rendering (no effect round-trip).
  if (open && editEntry && prefilledEntry !== editEntry) {
    setPrefilledEntry(editEntry);
    setWatchedOn(editEntry.watched_on);
    setReview(editEntry.review);
    setRating(editEntry.rating);
    setLiked(editEntry.liked);
    setSelectedSeason(editEntry.season_number ?? null);
    setStep(2);
  }

  /** Select a title; new selections default to season 1 for multi-season TV. */
  const selectMovie = (movie: TMDBMovieDetailWithSeasons | null, keepSeason = false) => {
    setSelectedMovie(movie);
    if (keepSeason) return;
    const multiSeason = movie?.media_type === "tv" && (movie.number_of_seasons ?? 0) > 1;
    setSelectedSeason(multiSeason ? 1 : null);
  };

  // Load details when opened for an existing entry or a preselected title
  useEffect(() => {
    if (!open || (!editEntry && !initialMedia)) return;
    let active = true;

    async function loadDetails() {
      setDetailLoading(true);
      if (editEntry) {
        const type = editEntry.media_type === "tv" ? "tv" : "movie";
        try {
          const loaded = await loadMediaWithCustomization(editEntry.tmdb_id, type);
          if (!active) return;
          setCustomSeasonNames(loaded.customSeasonNames);
          setCustomPosterPath(loaded.customPosterPath);
          selectMovie(loaded.movie, true);
        } catch (err) {
          console.error("Failed to load details for edit:", err);
          if (!active) return;
          selectMovie({
            id: editEntry.tmdb_id,
            title: editEntry.title.split(" — Season")[0],
            release_date: editEntry.year ? `${editEntry.year}-01-01` : "",
            poster_path: editEntry.poster_path,
            media_type: editEntry.media_type,
            credits: { cast: [], crew: [] },
          } as TMDBMovieDetailWithSeasons, true);
        }
      } else if (initialMedia) {
        const type = initialMedia.media_type === "tv" ? "tv" : "movie";
        try {
          const loaded = await loadMediaWithCustomization(initialMedia.id, type);
          if (!active) return;
          setCustomSeasonNames(loaded.customSeasonNames);
          setCustomPosterPath(loaded.customPosterPath);
          selectMovie(loaded.movie);
        } catch (err) {
          console.error("Failed to load initial media detail:", err);
          if (!active) return;
          selectMovie({
            id: initialMedia.id,
            title: initialMedia.title,
            release_date: initialMedia.release_date || "",
            poster_path: initialMedia.poster_path,
            media_type: initialMedia.media_type,
          } as TMDBMovieDetailWithSeasons);
        }
        setStep(2);
      }
      if (active) setDetailLoading(false);
    }

    loadDetails();
    return () => {
      active = false;
      // A closed modal must not keep showing a spinner for an abandoned request.
      setDetailLoading(false);
    };
  }, [open, editEntry, initialMedia]);

  // Load the latest existing log for the selected movie/season. This makes the
  // modal explicit about prior activity and exposes the saved state immediately.
  useEffect(() => {
    if (!selectedMovie || editEntry) return;

    let active = true;
    async function loadExistingLog() {
      let query = supabase
        .from("diary_entries")
        .select("*")
        .eq("user_id", STATIC_USER_ID)
        .eq("tmdb_id", selectedMovie.id)
        .eq("media_type", isTV ? "tv" : "movie");

      if (isTV && numSeasons > 1 && selectedSeason !== null) {
        query = query.eq("season_number", selectedSeason);
      } else {
        query = query.is("season_number", null);
      }

      const { data, error } = await query
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!active) return;
      if (!error && data) {
        const entry = data as DiaryEntry;
        setExistingLog(entry);
        setRating(entry.rating ?? 0);
        setLiked(entry.liked ?? false);
        setReview(entry.review ?? "");
        setWatchedOn(entry.watched_on || formatDate(new Date()));
      } else {
        setExistingLog(null);
        setRating(0);
        setLiked(false);
        setReview("");
        setWatchedOn(formatDate(new Date()));
      }
    }

    loadExistingLog();
    return () => { active = false; };
  }, [selectedSeason, selectedMovie, isTV, numSeasons, editEntry]);

  // Search debounce 350ms. An empty query shows no results without clearing state.
  const hasSearchQuery = searchQuery.trim().length > 0;
  const visibleSearchResults = hasSearchQuery ? searchResults : [];
  useEffect(() => {
    if (!hasSearchQuery) return;
    const t = setTimeout(async () => {
      setSearchLoading(true);
      try { setSearchResults(await searchMovies(searchQuery)); }
      catch { setSearchResults([]); }
      finally { setSearchLoading(false); }
    }, 350);
    return () => clearTimeout(t);
  }, [searchQuery, hasSearchQuery]);

  const resetForm = () => {
    setStep(1); setSearchQuery(""); setSearchResults([]);
    selectMovie(null); setWatchedOn(formatDate(new Date()));
    setReview("");
    setRating(0); setLiked(false); setSaving(false); setDeleting(false);
    setExistingLog(null);
    setCustomSeasonNames({});
    setCustomPosterPath(null);
    setPrefilledEntry(null);
  };

  const handleClose = () => { resetForm(); onOpenChange(false); };

  const handleSelectMovie = async (item: TMDBMovie) => {
    setDetailLoading(true);
    const type = item.media_type === "tv" ? "tv" : "movie";
    try {
      const loaded = await loadMediaWithCustomization(item.id, type);
      setCustomSeasonNames(loaded.customSeasonNames);
      setCustomPosterPath(loaded.customPosterPath);
      selectMovie(loaded.movie);
      setStep(2);
    } catch (err) {
      console.error("Failed to load details in LogModal:", err);
      selectMovie(item as TMDBMovieDetailWithSeasons);
      setStep(2);
    } finally { setDetailLoading(false); }
  };

  const handleDelete = async () => {
    if (!editEntry?.id) return;
    if (!confirm("Are you sure you want to delete this log from your diary?")) return;
    
    setDeleting(true);
    const success = await deleteDiaryEntry(editEntry.id);
    setDeleting(false);
    
    if (success) {
      await refreshLoggedStatusMap();
      onSaved();
      handleClose();
    } else {
      alert("Delete failed. Please check your Supabase connection.");
    }
  };

  const handleSave = async () => {
    if (!selectedMovie) return;
    setSaving(true);
    const mediaType = selectedMovie.media_type ?? "movie";

    const baseTitle = selectedMovie.title.split(" — Season")[0];
    
    // Tìm tên của season được chọn (bao gồm tên tùy chỉnh của người dùng hoặc tên từ Episode Group)
    let seasonName = `Season ${selectedSeason}`;
    if (selectedSeason !== null && selectedMovie.seasons) {
      const customName = customSeasonNames[String(selectedSeason)];
      const TMDBName = selectedMovie.seasons.find((s) => s.season_number === selectedSeason)?.name;
      seasonName = customName || TMDBName || `Season ${selectedSeason}`;
    }

    const finalTitle = (isTV && numSeasons > 1 && selectedSeason !== null)
      ? `${baseTitle} — ${seasonName}`
      : baseTitle;

    const finalYear = (isTV && numSeasons > 1 && selectedSeason !== null)
      ? getSeasonReleaseYear(selectedMovie.seasons, selectedSeason, getYear(selectedMovie.release_date))
      : getYear(selectedMovie.release_date);

    const fallbackPoster = customPosterPath || selectedMovie.poster_path;
    const finalPosterPath = (isTV && numSeasons > 1 && selectedSeason !== null)
      ? getSeasonPosterPath(selectedMovie.seasons, selectedSeason, fallbackPoster)
      : fallbackPoster;

    const entryData = {
      user_id: STATIC_USER_ID,
      tmdb_id: selectedMovie.id,
      media_type: mediaType,
      title: finalTitle,
      year: finalYear,
      poster_path: finalPosterPath,
      director: getDirector(selectedMovie),
      watched_on: watchedOn,
      watched_before: false,
      review,
      tags: [] as string[],
      rating,
      liked,
      season_number: (isTV && numSeasons > 1) ? selectedSeason : null,
    };

    let saved = null;
    if (editEntry?.id) {
      // Sửa entry hiện tại
      saved = await updateDiaryEntry(editEntry.id, entryData);
    } else if (existingLog?.id) {
      // The modal is showing the latest saved state, so Save updates that log
      // instead of silently creating a duplicate entry.
      saved = await updateDiaryEntry(existingLog.id, entryData);
    } else {
      // Check trùng log (Requirement 4)
      try {
        let query = supabase
          .from("diary_entries")
          .select("*")
          .eq("user_id", STATIC_USER_ID)
          .eq("tmdb_id", selectedMovie.id);

        if (isTV && numSeasons > 1 && selectedSeason !== null) {
          query = query.eq("season_number", selectedSeason);
        } else {
          query = query.is("season_number", null);
        }

        const { data: existingEntries, error: checkError } = await query.limit(1);

        if (!checkError && existingEntries && existingEntries.length > 0) {
          // Phim đã được log: Thêm dòng mới với watched_before = true (không ghi đè dòng cũ)
          saved = await addDiaryEntry({
            ...entryData,
            watched_before: true
          });
        } else {
          // Chưa log: thêm mới
          saved = await addDiaryEntry(entryData);
        }
      } catch (err) {
        console.error("Error duplicate check:", err);
        saved = await addDiaryEntry(entryData);
      }
    }

    setSaving(false);
    if (saved) {
      await refreshLoggedStatusMap();
      onSaved();
      handleClose();
    }
    else alert("Save failed. Please check your Supabase connection.");
  };

  if (!isClient) return null;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      {/* sm:!max-w-[800px] ghi đè sm:max-w-lg trong DialogContent base class */}
      <DialogContent
        className="sm:!max-w-[800px] gap-0 overflow-hidden border border-border/40 bg-card p-0 sm:rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.45)]"
        showCloseButton={false}
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >

        {/* ── Header ── */}
        <div className="flex items-center justify-between border-b border-border/40 px-5 py-4 bg-background/60 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            {step === 2 && !editEntry && (
              <button
                onClick={() => { setStep(1); selectMovie(null); }}
                className="flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-primary-foreground transition-all hover:brightness-105 active:scale-95"
              >
                <ChevronLeft className="h-4 w-4" />
                BACK
              </button>
            )}
            <DialogTitle className="text-base font-extrabold uppercase tracking-[0.28em] text-white">
              {editEntry ? "Edit diary entry" : step === 1 ? "Add to diary" : "Log movie"}
            </DialogTitle>
          </div>
          <DialogDescription className="sr-only">
            Search for a movie or TV series, then set the season, watched date, rating, and review.
          </DialogDescription>
          <button onClick={handleClose} className="text-muted-foreground transition-colors hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* ── Content ── */}
        <div className="p-6">
          {step === 1 ? (
            <LogSearchStep
              query={searchQuery}
              onQueryChange={setSearchQuery}
              results={visibleSearchResults}
              searching={searchLoading}
              detailLoading={detailLoading}
              onSelect={handleSelectMovie}
            />
          ) : (
            <LogEntryStep
              selectedMovie={selectedMovie}
              existingLog={existingLog}
              isEditing={!!editEntry}
              customSeasonNames={customSeasonNames}
              selectedSeason={selectedSeason}
              onSeasonChange={setSelectedSeason}
              watchedOn={watchedOn}
              onWatchedOnChange={setWatchedOn}
              review={review}
              onReviewChange={setReview}
              rating={rating}
              onRatingChange={setRating}
              liked={liked}
              onLikedChange={setLiked}
            />
          )}
        </div>

        {/* ── Footer: Save & Delete buttons ── */}
        {step === 2 && (
          <div className="flex w-full items-center justify-between border-t border-border/40 bg-background/60 px-5 py-4">
            <div>
              {editEntry && (
                <button
                  onClick={handleDelete}
                  disabled={deleting || saving}
                  className="flex items-center gap-2 rounded-full bg-red-500 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-red-600/10 transition-all hover:bg-red-400 disabled:opacity-60 active:scale-95"
                >
                  {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Delete Log
                </button>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={handleSave}
                disabled={saving || deleting}
                className="flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground transition-all hover:brightness-105 disabled:opacity-60 active:scale-95"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {saving ? "Saving..." : "Save entry"}
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
