"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Award,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  Film,
  Flame,
  Globe,
  Grid3X3,
  Layers,
  Loader2,
  RotateCcw,
  Search,
  Star,
  Tv,
  X,
} from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  buildHighestByGenre,
  buildHighestByNation,
  computeRecapStats,
  getAvailableRecapYears,
  MONTH_FULL_LABELS,
  MONTH_SHORT_LABELS,
  parseDiaryEntries,
  type HighestGroupStat,
  type ParsedDiaryEntry,
  type RecapMediaMeta,
} from "@/lib/recap-stats";
import {
  RECAP_THEMES,
  renderRecapStoryToCanvas,
  type RecapCustomOptions,
  type RecapSlideId,
  type RecapThemeId,
} from "@/lib/recap-canvas";
import type { DiaryEntry } from "@/types";

interface RecapClientProps {
  initialEntries: DiaryEntry[];
  initialMeta: Record<string, RecapMediaMeta>;
}

export function RecapClient({ initialEntries, initialMeta }: RecapClientProps) {
  const parsedAll = useMemo(() => parseDiaryEntries(initialEntries), [initialEntries]);
  // Only 2021+ years (plus All Time)
  const availableYears = useMemo(() => getAvailableRecapYears(parsedAll), [parsedAll]);

  const defaultYear: number | "all" = useMemo(() => {
    if (availableYears.includes(2026)) return 2026;
    return availableYears[0] ?? "all";
  }, [availableYears]);

  const [selectedYear, setSelectedYear] = useState<number | "all">(defaultYear);
  const [activeSlide, setActiveSlide] = useState<RecapSlideId>("overview");
  const [metaByKey, setMetaByKey] = useState<Record<string, RecapMediaMeta>>(initialMeta);
  const [isEnrichingMeta, setIsEnrichingMeta] = useState(false);

  // Story customization state
  const [themeId, setThemeId] = useState<RecapThemeId>("letterboxd");
  const [handle, setHandle] = useState("@FILMFAN_01");
  const [headline, setHeadline] = useState("");
  const [showRatings, setShowRatings] = useState(true);
  const [showWatermark, setShowWatermark] = useState(true);
  const [wallGrid, setWallGrid] = useState<"3x3" | "4x4">("3x3");

  // Web section filters (All / Movies / TV) for Highest by Genre & Nation
  const [genreMediaFilter, setGenreMediaFilter] = useState<"all" | "movie" | "tv">("all");
  const [nationMediaFilter, setNationMediaFilter] = useState<"all" | "movie" | "tv">("all");

  // Custom selected poster lists for Movies Wall, TV Wall & Year Releases Wall (keyed by year)
  const [pinnedMoviesByYear, setPinnedMoviesByYear] = useState<Record<string, string[]>>({});
  const [pinnedTvByYear, setPinnedTvByYear] = useState<Record<string, string[]>>({});
  const [pinnedReleasesByYear, setPinnedReleasesByYear] = useState<Record<string, string[]>>({});
  const [pinSearch, setPinSearch] = useState("");

  // Canvas & export state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderIdRef = useRef(0);
  const [isRendering, setIsRendering] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const stats = useMemo(
    () => computeRecapStats(parsedAll, selectedYear, metaByKey),
    [parsedAll, selectedYear, metaByKey]
  );

  // Track attempted TMDB metadata keys to avoid duplicate fetches on missing/failed items
  const attemptedMetaKeysRef = useRef<Set<string>>(new Set(Object.keys(initialMeta)));

  // Lazy-enrich TMDB genres/countries/runtime when switching to another year (2025..2021 / All Time)
  useEffect(() => {
    const missing: { media_type: "movie" | "tv"; tmdb_id: number }[] = [];
    for (const e of stats.entries) {
      const k = `${e.media_type}-${e.tmdb_id}`;
      if (metaByKey[k] || attemptedMetaKeysRef.current.has(k)) continue;
      attemptedMetaKeysRef.current.add(k);
      missing.push({ media_type: e.media_type, tmdb_id: e.tmdb_id });
    }
    if (missing.length === 0) return;

    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setIsEnrichingMeta(true);
      try {
        const res = await fetch("/api/recap/meta", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: missing.slice(0, 280) }),
        });
        const json = await res.json();
        if (!cancelled && json?.success && json.data) {
          setMetaByKey((prev) => ({ ...prev, ...json.data }));
        }
      } catch {
        // Ignore enrichment network errors; base stats still render cleanly
      } finally {
        if (!cancelled) setIsEnrichingMeta(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedYear, stats.entries, metaByKey]);

  const yearKey = String(selectedYear);
  const entryKey = (e: ParsedDiaryEntry) => `${e.media_type}-${e.tmdb_id}`;

  const movieMap = useMemo(() => {
    const m = new Map<string, ParsedDiaryEntry>();
    for (const e of stats.topMovies) m.set(entryKey(e), e);
    return m;
  }, [stats.topMovies]);

  const tvMap = useMemo(() => {
    const m = new Map<string, ParsedDiaryEntry>();
    for (const e of stats.topTvSeries) m.set(entryKey(e), e);
    return m;
  }, [stats.topTvSeries]);

  const slides = useMemo<{ id: RecapSlideId; label: string; short: string }[]>(
    () => [
      { id: "overview", label: "1. Overview", short: "Overview" },
      { id: "movies", label: "2. Movies Wall", short: "Movies" },
      { id: "tv", label: "3. TV Series Wall", short: "TV Series" },
      { id: "releases", label: `4. ${stats.releaseYear} Releases`, short: `${stats.releaseYear} Releases` },
    ],
    [stats.releaseYear]
  );

  const releaseMap = useMemo(() => {
    const m = new Map<string, ParsedDiaryEntry>();
    for (const e of stats.releasePosterPool) m.set(entryKey(e), e);
    return m;
  }, [stats.releasePosterPool]);

  const maxWallSlots = wallGrid === "4x4" ? 16 : 9;

  const pinnedMovies = useMemo(() => {
    const keys = pinnedMoviesByYear[yearKey];
    if (!keys) return stats.moviePosterPool.slice(0, maxWallSlots);
    const resolved = keys.map((k) => movieMap.get(k)).filter((e): e is ParsedDiaryEntry => Boolean(e));
    return resolved.length > 0 ? resolved : stats.moviePosterPool.slice(0, maxWallSlots);
  }, [pinnedMoviesByYear, yearKey, movieMap, stats.moviePosterPool, maxWallSlots]);

  const pinnedTv = useMemo(() => {
    const keys = pinnedTvByYear[yearKey];
    if (!keys) return stats.tvPosterPool.slice(0, maxWallSlots);
    const resolved = keys.map((k) => tvMap.get(k)).filter((e): e is ParsedDiaryEntry => Boolean(e));
    return resolved.length > 0 ? resolved : stats.tvPosterPool.slice(0, maxWallSlots);
  }, [pinnedTvByYear, yearKey, tvMap, stats.tvPosterPool, maxWallSlots]);

  const pinnedReleases = useMemo(() => {
    const keys = pinnedReleasesByYear[yearKey];
    if (!keys) return stats.releasePosterPool.slice(0, maxWallSlots);
    const resolved = keys.map((k) => releaseMap.get(k)).filter((e): e is ParsedDiaryEntry => Boolean(e));
    return resolved.length > 0 ? resolved : stats.releasePosterPool.slice(0, maxWallSlots);
  }, [pinnedReleasesByYear, yearKey, releaseMap, stats.releasePosterPool, maxWallSlots]);

  // Filtered Highest by Genre & Nation for Letterboxd-style web sections
  const filteredHighestByGenre = useMemo(() => {
    if (genreMediaFilter === "all") return stats.highestByGenre;
    const subset = stats.entries.filter((e) => e.media_type === genreMediaFilter);
    return buildHighestByGenre(subset, metaByKey, 12);
  }, [genreMediaFilter, stats.highestByGenre, stats.entries, metaByKey]);

  const filteredHighestByNation = useMemo(() => {
    if (nationMediaFilter === "all") return stats.highestByNation;
    const subset = stats.entries.filter((e) => e.media_type === nationMediaFilter);
    return buildHighestByNation(subset, metaByKey, 12);
  }, [nationMediaFilter, stats.highestByNation, stats.entries, metaByKey]);

  const customOptions: RecapCustomOptions = useMemo(
    () => ({
      themeId,
      handle,
      headline,
      showRatings,
      showWatermark,
      wallGrid,
      pinnedMovies,
      pinnedTv,
      pinnedReleases,
    }),
    [themeId, handle, headline, showRatings, showWatermark, wallGrid, pinnedMovies, pinnedTv, pinnedReleases]
  );

  // Live render onto the 1080x1920 Story Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const version = ++renderIdRef.current;
    setIsRendering(true);
    renderRecapStoryToCanvas(canvas, activeSlide, stats, customOptions)
      .catch((err) => console.error("[Recap canvas render]", err))
      .finally(() => {
        if (version === renderIdRef.current) setIsRendering(false);
      });
  }, [activeSlide, stats, customOptions]);

  // Top 20 Wall Picker helpers (Movies vs TV vs Releases)
  const pickerMode: "movies" | "tv" | "releases" =
    activeSlide === "tv" ? "tv" : activeSlide === "releases" ? "releases" : "movies";
  const activePinned =
    pickerMode === "tv" ? pinnedTv : pickerMode === "releases" ? pinnedReleases : pinnedMovies;
  const activePool =
    pickerMode === "tv"
      ? stats.tvPosterPool
      : pickerMode === "releases"
        ? stats.releasePosterPool
        : stats.moviePosterPool;
  const setActivePinnedMap =
    pickerMode === "tv"
      ? setPinnedTvByYear
      : pickerMode === "releases"
        ? setPinnedReleasesByYear
        : setPinnedMoviesByYear;
  const activePinnedMap =
    pickerMode === "tv"
      ? pinnedTvByYear
      : pickerMode === "releases"
        ? pinnedReleasesByYear
        : pinnedMoviesByYear;

  const activeSelectedKeys = useMemo(() => {
    const explicit = activePinnedMap[yearKey];
    if (explicit) return explicit;
    return activePool.slice(0, maxWallSlots).map(entryKey);
  }, [activePinnedMap, yearKey, activePool, maxWallSlots]);

  const top20PickerItems = useMemo(() => {
    const seen = new Set<string>();
    const out: ParsedDiaryEntry[] = [];
    // Include Top 20 from pool first
    for (const item of activePool.slice(0, 20)) {
      const k = entryKey(item);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(item);
      }
    }
    // Also surface any selected item outside Top 20 so it remains visible & toggleable
    for (const item of activePinned) {
      const k = entryKey(item);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(item);
      }
    }
    return out;
  }, [activePool, activePinned]);

  const handleToggleWallPoster = (entry: ParsedDiaryEntry) => {
    const k = entryKey(entry);
    const current = [...activeSelectedKeys];
    const idx = current.indexOf(k);
    if (idx !== -1) {
      current.splice(idx, 1);
      setActivePinnedMap((prev) => ({ ...prev, [yearKey]: current }));
      return;
    }
    if (current.length >= maxWallSlots) {
      toast.info(`Wall ${wallGrid} đã đủ ${maxWallSlots} poster — bấm bỏ chọn 1 phim trước khi thêm.`);
      return;
    }
    current.push(k);
    setActivePinnedMap((prev) => ({ ...prev, [yearKey]: current }));
  };

  const handleMovePin = (index: number, delta: -1 | 1) => {
    const list = [...activeSelectedKeys];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    const tmp = list[index];
    list[index] = list[target];
    list[target] = tmp;
    setActivePinnedMap((prev) => ({ ...prev, [yearKey]: list }));
  };

  const handleAddPinFromSearch = (entry: ParsedDiaryEntry) => {
    const k = entryKey(entry);
    const list = [...activeSelectedKeys];
    if (list.includes(k)) return;
    if (list.length >= maxWallSlots) {
      // Replace the last slot so search-to-add always works smoothly
      list[list.length - 1] = k;
    } else {
      list.push(k);
    }
    setActivePinnedMap((prev) => ({ ...prev, [yearKey]: list }));
    setPinSearch("");
  };

  const handleResetPins = () => {
    setActivePinnedMap((prev) => {
      const next = { ...prev };
      delete next[yearKey];
      return next;
    });
  };

  const pinSearchResults = useMemo(() => {
    const q = pinSearch.trim().toLowerCase();
    if (q.length < 1) return [];
    const selectedSet = new Set(activeSelectedKeys);
    return activePool
      .filter((e) => !selectedSet.has(entryKey(e)) && e.title.toLowerCase().includes(q))
      .slice(0, 6);
  }, [pinSearch, activePool, activeSelectedKeys]);

  // Export PNG helpers
  const downloadCanvasAsPng = (canvas: HTMLCanvasElement, filename: string) => {
    const url = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleExportCurrent = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setIsExporting(true);
    try {
      await renderRecapStoryToCanvas(canvas, activeSlide, stats, customOptions);
      const yearSlug = stats.year === "all" ? "all-time" : String(stats.year);
      downloadCanvasAsPng(canvas, `cent-recap-${yearSlug}-${activeSlide}.png`);
      toast.success(`Exported 1080×1920 Story (${activeSlide}).`);
    } catch {
      toast.error("Unable to export Story PNG.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportAll = async () => {
    setIsExporting(true);
    const toastId = toast.loading(`Rendering ${slides.length} Story PNGs (1080×1920)...`);
    try {
      const offscreen = document.createElement("canvas");
      const yearSlug = stats.year === "all" ? "all-time" : String(stats.year);
      for (let i = 0; i < slides.length; i += 1) {
        const slide = slides[i];
        toast.loading(`Exporting ${i + 1}/${slides.length}: ${slide.short}...`, { id: toastId });
        await renderRecapStoryToCanvas(offscreen, slide.id, stats, customOptions);
        downloadCanvasAsPng(offscreen, `cent-recap-${yearSlug}-${i + 1}-${slide.id}.png`);
        await new Promise((r) => setTimeout(r, 250));
      }
      toast.success(`Exported all ${slides.length} Story PNGs!`, { id: toastId });
    } catch {
      toast.error("Failed to export all slides.", { id: toastId });
    } finally {
      setIsExporting(false);
    }
  };

  const activeSlideIndex = slides.findIndex((s) => s.id === activeSlide);
  const goSlide = (delta: -1 | 1) => {
    const next = (activeSlideIndex + delta + slides.length) % slides.length;
    setActiveSlide(slides[next].id);
  };

  const maxMonth = Math.max(1, ...stats.monthlyCounts);
  const maxRatingBucket = Math.max(1, ...stats.ratingDistribution.map((d) => d.count));
  const yearDisplay = selectedYear === "all" ? "ALL-TIME" : String(selectedYear);

  return (
    <div className="min-h-screen bg-[#14181c] text-[#d8e0e8]">
      <Header
        searchQuery=""
        onSearchChange={(q) => {
          window.location.href = `/?search=${encodeURIComponent(q)}`;
        }}
        onLogClick={() => {
          window.location.href = "/diary";
        }}
      />

      {/* ═══════ Letterboxd-Style Title Page Hero ═══════ */}
      <section className="relative overflow-hidden border-b border-white/10">
        {stats.heroBackdropPath ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`https://image.tmdb.org/t/p/w1280${stats.heroBackdropPath}`}
            alt=""
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 blur-[2px] scale-105"
          />
        ) : null}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#14181c]/70 via-[#14181c]/85 to-[#14181c]" />
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-72 w-[680px] rounded-full bg-[#00e054]/10 blur-3xl" />

        <div className="relative z-10 mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 pt-12 pb-10">
          {/* Letterboxd 3-dot motif + Year Pills (2021+ & All Time only) */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded-full bg-[#ff8000]" />
                <span className="h-3 w-3 rounded-full bg-[#00e054]" />
                <span className="h-3 w-3 rounded-full bg-[#40bcf4]" />
              </div>
              <span className="font-mono text-xs font-bold uppercase tracking-[0.26em] text-[#9ab]">
                CENT · Year in Review
              </span>
              {isEnrichingMeta && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] text-[#9ab]">
                  <Loader2 className="h-3 w-3 animate-spin text-[#00e054]" />
                  Loading genres &amp; countries...
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1 rounded-full border border-white/10 bg-black/40 p-1 backdrop-blur">
              {availableYears.map((y) => (
                <button
                  key={y}
                  type="button"
                  onClick={() => setSelectedYear(y)}
                  className={`rounded-full px-3 py-1 font-mono text-xs font-bold transition-all ${
                    selectedYear === y
                      ? "bg-[#00e054] text-[#0c1116]"
                      : "text-[#9ab] hover:text-white"
                  }`}
                >
                  {y}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSelectedYear("all")}
                className={`rounded-full px-3 py-1 font-mono text-xs font-bold transition-all ${
                  selectedYear === "all"
                    ? "bg-[#00e054] text-[#0c1116]"
                    : "text-[#9ab] hover:text-white"
                }`}
              >
                All Time
              </button>
            </div>
          </div>

          {/* Monumental Title + Key Figures */}
          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-6 space-y-2">
              <div className="text-6xl sm:text-8xl font-black tracking-tighter text-white leading-none">
                {yearDisplay}
              </div>
              <p className="text-sm sm:text-base text-[#9ab] max-w-lg">
                Tổng kết hành trình điện ảnh &amp; truyền hình của bạn — từ thể loại yêu thích, bản đồ điện ảnh thế giới đến tường poster xuất Story 9:16.
              </p>
            </div>

            <div className="lg:col-span-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur">
                <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#9ab]">Total</div>
                <div className="mt-1 font-mono text-3xl font-black text-white">{stats.total}</div>
                {stats.yoyPercent !== null && typeof stats.year === "number" && (
                  <div className="mt-0.5 font-mono text-[11px] font-bold text-[#00e054]">
                    {stats.yoyPercent >= 0 ? "+" : ""}{stats.yoyPercent}% vs {stats.year - 1}
                  </div>
                )}
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur">
                <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#9ab]">Movies</div>
                <div className="mt-1 font-mono text-3xl font-black text-[#00e054]">{stats.movieCount}</div>
                <div className="mt-0.5 font-mono text-[11px] text-[#9ab]">
                  {stats.movieAvgRating > 0 ? `Avg ${stats.movieAvgRating.toFixed(2)}★` : "Films"}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur">
                <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#9ab]">TV Series</div>
                <div className="mt-1 font-mono text-3xl font-black text-[#40bcf4]">{stats.tvCount}</div>
                <div className="mt-0.5 font-mono text-[11px] text-[#9ab]">
                  {stats.tvAvgRating > 0 ? `Avg ${stats.tvAvgRating.toFixed(2)}★` : "Series"}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur">
                <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#9ab]">Est. Hours</div>
                <div className="mt-1 font-mono text-3xl font-black text-[#ff8000]">{stats.estimatedHours}h</div>
                <div className="mt-0.5 font-mono text-[11px] text-[#9ab]">
                  Avg {stats.avgRating.toFixed(2)}★
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 py-12 space-y-16">
        {/* ═══════ SECTION 01: 9:16 STORY STUDIO (3 Slides) ═══════ */}
        <section className="space-y-6">
          <div className="flex items-baseline gap-3 border-b border-white/10 pb-3">
            <span className="font-mono text-xs font-black text-[#00e054]">01</span>
            <h2 className="text-lg sm:text-xl font-black uppercase tracking-[0.18em] text-white">
              Story Studio · Export 9:16
            </h2>
            <span className="ml-auto hidden sm:inline font-mono text-xs text-[#9ab]">
              1080×1920 PNG · 4 Curated Slides
            </span>
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
            {/* Left: Interactive 9:16 Story Stage */}
            <div className="lg:col-span-5 flex flex-col items-center space-y-4">
              <div className="flex flex-wrap justify-center gap-1.5">
                {slides.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setActiveSlide(s.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all ${
                      activeSlide === s.id
                        ? "border-[#00e054]/70 bg-[#00e054]/15 text-[#00e054]"
                        : "border-white/10 bg-white/[0.03] text-[#9ab] hover:text-white"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="relative flex items-center justify-center w-full max-w-[360px]">
                <button
                  type="button"
                  onClick={() => goSlide(-1)}
                  aria-label="Previous slide"
                  className="absolute -left-3 sm:-left-11 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#1c2228]/90 text-white shadow-lg backdrop-blur hover:border-[#00e054] hover:text-[#00e054] transition-colors"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                <div className="relative w-full aspect-[9/16] overflow-hidden rounded-[26px] border border-white/15 bg-black shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
                  <canvas ref={canvasRef} className="h-full w-full block object-contain" />
                  {isRendering && (
                    <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-black/75 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur">
                      <Loader2 className="h-3 w-3 animate-spin text-[#00e054]" />
                      Rendering...
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => goSlide(1)}
                  aria-label="Next slide"
                  className="absolute -right-3 sm:-right-11 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#1c2228]/90 text-white shadow-lg backdrop-blur hover:border-[#00e054] hover:text-[#00e054] transition-colors"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Button
                  onClick={handleExportCurrent}
                  disabled={isExporting || stats.total === 0}
                  className="gap-2 bg-[#00e054] hover:bg-[#00c84b] text-[#0c1116] font-black shadow-lg shadow-[#00e054]/20"
                >
                  {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  Export PNG (1080×1920)
                </Button>
                <Button
                  onClick={handleExportAll}
                  disabled={isExporting || stats.total === 0}
                  variant="outline"
                  className="gap-2 border-white/15 bg-white/[0.04] text-white hover:bg-white/10"
                >
                  <Layers className="h-4 w-4" />
                  Export All 4
                </Button>
              </div>
            </div>

            {/* Right: Clean Customizer */}
            <div className="lg:col-span-7 space-y-5">
              {/* Themes */}
              <div className="rounded-2xl border border-white/10 bg-[#1c2228]/70 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#9ab]">
                    Theme
                  </span>
                  <span className="text-xs font-bold text-[#00e054]">{RECAP_THEMES[themeId].name}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(Object.keys(RECAP_THEMES) as RecapThemeId[]).map((id) => {
                    const t = RECAP_THEMES[id];
                    const active = themeId === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setThemeId(id)}
                        className={`flex flex-col items-start gap-2 rounded-xl border p-2.5 text-left transition-all ${
                          active
                            ? "border-[#00e054] bg-[#00e054]/10"
                            : "border-white/10 bg-black/25 hover:border-white/25"
                        }`}
                      >
                        <div className="h-8 w-full rounded-lg border border-white/10" style={{ background: t.swatch }} />
                        <span className="text-xs font-bold text-white">{t.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Copy & Options */}
              <div className="rounded-2xl border border-white/10 bg-[#1c2228]/70 p-5 space-y-4">
                <span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#9ab]">
                  Labels &amp; Grid
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-[#9ab]">Handle</label>
                    <Input
                      value={handle}
                      onChange={(e) => setHandle(e.target.value)}
                      maxLength={28}
                      placeholder="@FILMFAN_01"
                      className="h-9 border-white/15 bg-black/30 text-sm text-white"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold text-[#9ab]">Overview Eyebrow (optional)</label>
                    <Input
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      maxLength={32}
                      placeholder="YEAR IN FILM & TELEVISION"
                      className="h-9 border-white/15 bg-black/30 text-sm text-white"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-white font-medium">
                    <input
                      type="checkbox"
                      checked={showRatings}
                      onChange={(e) => setShowRatings(e.target.checked)}
                      className="h-4 w-4 accent-[#00e054] rounded"
                    />
                    Show Ratings (★)
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-white font-medium">
                    <input
                      type="checkbox"
                      checked={showWatermark}
                      onChange={(e) => setShowWatermark(e.target.checked)}
                      className="h-4 w-4 accent-[#00e054] rounded"
                    />
                    Show CENT Footer
                  </label>

                  <div className="ml-auto flex items-center gap-1.5">
                    <span className="text-[#9ab] font-semibold">Poster Wall:</span>
                    {(["3x3", "4x4"] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setWallGrid(g)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-bold ${
                          wallGrid === g
                            ? "border-[#00e054] bg-[#00e054]/15 text-[#00e054]"
                            : "border-white/15 text-[#9ab] hover:text-white"
                        }`}
                      >
                        <Grid3X3 className="h-3 w-3" />
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Top 20 Poster Wall Selector (Movies / TV Series / Year Releases) */}
              <div className="rounded-2xl border border-white/10 bg-[#1c2228]/70 p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#9ab] mr-1">
                      Top 20 Wall Picker:
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveSlide("movies")}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold ${
                        pickerMode === "movies" ? "bg-[#00e054]/20 text-[#00e054]" : "text-[#9ab] hover:text-white"
                      }`}
                    >
                      <Film className="h-3 w-3" /> Movies
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSlide("tv")}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold ${
                        pickerMode === "tv" ? "bg-[#40bcf4]/20 text-[#40bcf4]" : "text-[#9ab] hover:text-white"
                      }`}
                    >
                      <Tv className="h-3 w-3" /> TV Series
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSlide("releases")}
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold ${
                        pickerMode === "releases" ? "bg-[#ff8000]/20 text-[#ff8000]" : "text-[#9ab] hover:text-white"
                      }`}
                    >
                      <Calendar className="h-3 w-3" /> {stats.releaseYear} Releases
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-white">
                      {Math.min(activeSelectedKeys.length, maxWallSlots)} / {maxWallSlots}
                    </span>
                    {activePinnedMap[yearKey] && (
                      <button
                        type="button"
                        onClick={handleResetPins}
                        className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 text-[11px] font-semibold text-[#9ab] hover:text-white"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Auto
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-[11px] text-[#9ab]">
                  Bấm trực tiếp vào poster trong Top 20 để chọn/bỏ khỏi Wall ({wallGrid} = {maxWallSlots} ô, giữ nguyên tỉ lệ 2:3 không bị cắt).
                </p>

                {/* Optional quick search for titles outside Top 20 */}
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#9ab] pointer-events-none" />
                  <Input
                    value={pinSearch}
                    onChange={(e) => setPinSearch(e.target.value)}
                    placeholder={`Tìm thêm ${
                      pickerMode === "tv"
                        ? "TV Series"
                        : pickerMode === "releases"
                          ? `phim/series ra mắt ${stats.releaseYear}`
                          : "Movies"
                    } ngoài Top 20...`}
                    className="h-8 pl-8 border-white/15 bg-black/30 text-xs text-white"
                  />
                  {pinSearchResults.length > 0 && (
                    <div className="mt-1.5 rounded-xl border border-white/15 bg-[#14181c] p-1.5 space-y-1 shadow-xl">
                      {pinSearchResults.map((entry) => (
                        <button
                          key={entryKey(entry)}
                          type="button"
                          onClick={() => handleAddPinFromSearch(entry)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-white/10"
                        >
                          <span className="truncate font-semibold text-white">{entry.title}</span>
                          <span className="shrink-0 font-mono text-[11px] text-[#00e054]">
                            {entry.rating > 0 ? `${entry.rating.toFixed(1)}★ ` : ""}+ Add
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Compact Selected Order chips (reorder left/right or remove) */}
                {activePinned.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activePinned.slice(0, maxWallSlots).map((entry, idx) => (
                      <div
                        key={entryKey(entry)}
                        className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/35 pl-1.5 pr-1 py-0.5 text-[10px]"
                      >
                        <span
                          className={`font-mono font-black ${
                            pickerMode === "tv"
                              ? "text-[#40bcf4]"
                              : pickerMode === "releases"
                                ? "text-[#ff8000]"
                                : "text-[#00e054]"
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <span className="max-w-[96px] truncate font-semibold text-white">{entry.title}</span>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMovePin(idx, -1)}
                          title="Move left"
                          className="text-[#9ab] hover:text-white disabled:opacity-25"
                        >
                          <ChevronLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === Math.min(activePinned.length, maxWallSlots) - 1}
                          onClick={() => handleMovePin(idx, 1)}
                          title="Move right"
                          className="text-[#9ab] hover:text-white disabled:opacity-25"
                        >
                          <ChevronRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleWallPoster(entry)}
                          title="Remove from wall"
                          className="text-[#9ab] hover:text-red-400"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Visual Top 20 Poster Grid */}
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-[380px] overflow-y-auto pr-1">
                  {top20PickerItems.map((entry) => {
                    const k = entryKey(entry);
                    const selIdx = activeSelectedKeys.indexOf(k);
                    const isSelected = selIdx !== -1 && selIdx < maxWallSlots;
                    const accentRing =
                      pickerMode === "tv"
                        ? "border-[#40bcf4] ring-2 ring-[#40bcf4]/40"
                        : pickerMode === "releases"
                          ? "border-[#ff8000] ring-2 ring-[#ff8000]/40"
                          : "border-[#00e054] ring-2 ring-[#00e054]/40";
                    const accentBadge =
                      pickerMode === "tv"
                        ? "bg-[#40bcf4] text-[#0c1116]"
                        : pickerMode === "releases"
                          ? "bg-[#ff8000] text-[#0c1116]"
                          : "bg-[#00e054] text-[#0c1116]";
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => handleToggleWallPoster(entry)}
                        title={`${entry.title}${entry.rating > 0 ? ` (${entry.rating.toFixed(1)}★)` : ""}`}
                        className={`group relative flex flex-col overflow-hidden rounded-lg border text-left transition-all ${
                          isSelected
                            ? `${accentRing} opacity-100`
                            : "border-white/10 opacity-55 hover:opacity-100 hover:border-white/30"
                        }`}
                      >
                        <div className="relative aspect-[2/3] w-full bg-black/50 overflow-hidden">
                          {entry.poster_path ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={`https://image.tmdb.org/t/p/w342${entry.poster_path}`}
                              alt={entry.title}
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                          {isSelected ? (
                            <span
                              className={`absolute top-1 left-1 inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-black shadow ${accentBadge}`}
                            >
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                              {selIdx + 1}
                            </span>
                          ) : null}
                          {entry.rating > 0 && (
                            <span className="absolute bottom-1 right-1 rounded bg-black/85 px-1 py-0.5 font-mono text-[9px] font-bold text-white">
                              ★{entry.rating.toFixed(1)}
                            </span>
                          )}
                        </div>
                        <div className="truncate bg-[#14181c] px-1.5 py-1 text-[10px] font-semibold text-white">
                          {entry.title}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ═══════ SECTION 02: HIGHEST RATED BY CATEGORY (Top 10 Letterboxd Shelves) ═══════ */}
        {stats.highestByCategory.length > 0 && (
          <section className="space-y-6">
            <div className="flex items-baseline gap-3 border-b border-white/10 pb-3">
              <span className="font-mono text-xs font-black text-[#00e054]">02</span>
              <h2 className="text-lg sm:text-xl font-black uppercase tracking-[0.18em] text-white">
                Highest Rated by Category · Top 10
              </h2>
              <span className="ml-auto hidden sm:inline font-mono text-xs text-[#9ab]">
                Letterboxd Editorial Shelves · {yearDisplay}
              </span>
            </div>

            <div className="space-y-5">
              {stats.highestByCategory.map((group) => (
                <CategoryShelfCard key={group.key} group={group} />
              ))}
            </div>
          </section>
        )}

        {/* ═══════ SECTION 03: HIGHEST RATED BY GENRE (Top 5 / Top 10 Poster Shelves) ═══════ */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-center gap-3 border-b border-white/10 pb-3">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-xs font-black text-[#ff8000]">03</span>
              <h2 className="text-lg sm:text-xl font-black uppercase tracking-[0.18em] text-white">
                Highest Rated by Genre · Top 5 / 10
              </h2>
            </div>

            <div className="ml-auto flex items-center gap-1 rounded-full border border-white/10 bg-black/35 p-0.5">
              {(["all", "movie", "tv"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setGenreMediaFilter(f)}
                  className={`rounded-full px-3 py-1 font-mono text-[11px] font-bold uppercase transition-all ${
                    genreMediaFilter === f
                      ? "bg-[#ff8000] text-[#0c1116]"
                      : "text-[#9ab] hover:text-white"
                  }`}
                >
                  {f === "all" ? "All" : f === "movie" ? "Movies" : "TV"}
                </button>
              ))}
            </div>
          </div>

          {filteredHighestByGenre.length === 0 ? (
            <p className="text-xs text-[#9ab] py-4">Đang nạp dữ liệu thể loại từ TMDB...</p>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {filteredHighestByGenre.map((group) => (
                <HighestShelfCard key={group.key} group={group} accent="orange" />
              ))}
            </div>
          )}
        </section>

        {/* ═══════ SECTION 04: HIGHEST RATED BY NATION (Top 5 / Top 10 Poster Shelves) ═══════ */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-center gap-3 border-b border-white/10 pb-3">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-xs font-black text-[#40bcf4]">04</span>
              <h2 className="text-lg sm:text-xl font-black uppercase tracking-[0.18em] text-white">
                Highest Rated by Nation · Top 5 / 10
              </h2>
            </div>

            <div className="ml-auto flex items-center gap-1 rounded-full border border-white/10 bg-black/35 p-0.5">
              {(["all", "movie", "tv"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setNationMediaFilter(f)}
                  className={`rounded-full px-3 py-1 font-mono text-[11px] font-bold uppercase transition-all ${
                    nationMediaFilter === f
                      ? "bg-[#40bcf4] text-[#0c1116]"
                      : "text-[#9ab] hover:text-white"
                  }`}
                >
                  {f === "all" ? "All" : f === "movie" ? "Movies" : "TV"}
                </button>
              ))}
            </div>
          </div>

          {filteredHighestByNation.length === 0 ? (
            <p className="text-xs text-[#9ab] py-4">Đang nạp dữ liệu quốc gia từ TMDB...</p>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {filteredHighestByNation.map((group) => (
                <HighestShelfCard key={group.key} group={group} accent="blue" />
              ))}
            </div>
          )}
        </section>

        {/* ═══════ SECTION 05: THE RHYTHM, RATINGS, ERAS & MILESTONES ═══════ */}
        <section className="space-y-6">
          <div className="flex items-baseline gap-3 border-b border-white/10 pb-3">
            <span className="font-mono text-xs font-black text-[#00e054]">05</span>
            <h2 className="text-lg sm:text-xl font-black uppercase tracking-[0.18em] text-white">
              Watching Rhythm, Ratings &amp; Milestones
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* 12-Month Bar Chart */}
            <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#1c2228]/70 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#9ab]">
                  Monthly Cadence
                </h3>
                {stats.peakMonthCount > 0 && (
                  <span className="font-mono text-xs font-bold text-[#00e054]">
                    Peak: {MONTH_FULL_LABELS[stats.peakMonthIndex]} ({stats.peakMonthCount})
                  </span>
                )}
              </div>
              <div className="grid grid-cols-12 gap-2 items-end h-40 pt-4">
                {stats.monthlyCounts.map((count, m) => {
                  const pct = count > 0 ? Math.max(10, Math.round((count / maxMonth) * 100)) : 4;
                  const isPeak = m === stats.peakMonthIndex && count > 0;
                  return (
                    <div key={MONTH_SHORT_LABELS[m]} className="flex flex-col items-center gap-1.5 h-full justify-end">
                      <span className={`font-mono text-[10px] font-bold ${isPeak ? "text-[#00e054]" : "text-[#9ab]"}`}>
                        {count > 0 ? count : ""}
                      </span>
                      <div
                        className={`w-full rounded-t-md transition-all ${
                          isPeak ? "bg-[#00e054]" : count > 0 ? "bg-[#40bcf4]/50" : "bg-white/10"
                        }`}
                        style={{ height: `${pct}%` }}
                      />
                      <span className="font-mono text-[10px] text-[#9ab]">{MONTH_SHORT_LABELS[m]}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rating Distribution */}
            <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#1c2228]/70 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#9ab]">
                  Rating Distribution
                </h3>
                <span className="font-mono text-xs font-bold text-[#ff8000]">
                  Avg {stats.avgRating.toFixed(2)}★ ({stats.ratedCount})
                </span>
              </div>
              <div className="grid grid-cols-10 gap-1.5 items-end h-40 pt-4">
                {stats.ratingDistribution.map((b) => {
                  const pct = b.count > 0 ? Math.max(10, Math.round((b.count / maxRatingBucket) * 100)) : 4;
                  return (
                    <div key={b.rating} className="flex flex-col items-center gap-1.5 h-full justify-end">
                      <span className="font-mono text-[10px] font-bold text-[#9ab]">
                        {b.count > 0 ? b.count : ""}
                      </span>
                      <div
                        className={`w-full rounded-t-md ${b.rating >= 4 ? "bg-[#00e054]" : "bg-[#ff8000]/55"}`}
                        style={{ height: `${pct}%` }}
                      />
                      <span className="font-mono text-[10px] text-[#9ab]">{b.rating}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Milestones Row: First Watch, Latest Watch, Streak & Busiest Day */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { label: `First Watch of ${yearDisplay}`, entry: stats.firstWatch },
              { label: `Latest Watch of ${yearDisplay}`, entry: stats.lastWatch },
            ].map(({ label, entry }) => (
              <div key={label} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-[#1c2228]/70 p-4">
                <div className="h-20 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-black/40">
                  {entry?.poster_path ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`https://image.tmdb.org/t/p/w342${entry.poster_path}`}
                      alt={entry.title}
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#00e054]">{label}</div>
                  {entry ? (
                    <>
                      <Link
                        href={`/${entry.media_type}/${entry.tmdb_id}`}
                        className="mt-1 block truncate text-sm font-bold text-white hover:text-[#00e054] transition-colors"
                      >
                        {entry.title}
                      </Link>
                      <div className="mt-1 font-mono text-xs text-[#9ab]">
                        {entry.watched_on} {entry.rating > 0 ? `· ${entry.rating.toFixed(1)}★` : ""}
                      </div>
                    </>
                  ) : (
                    <div className="mt-1 text-xs text-[#9ab]">—</div>
                  )}
                </div>
              </div>
            ))}

            <div className="rounded-2xl border border-white/10 bg-[#1c2228]/70 p-4 flex flex-col justify-center gap-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#9ab]">
                  <Flame className="h-3.5 w-3.5 text-[#ff8000]" /> Longest Streak
                </span>
                <span className="font-mono font-bold text-white">{stats.longestStreakDays} days</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#9ab]">
                  <Calendar className="h-3.5 w-3.5 text-[#40bcf4]" /> Busiest Day
                </span>
                <span className="font-mono font-bold text-white">
                  {stats.busiestDay ? `${stats.busiestDay.label} (${stats.busiestDay.count})` : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#9ab]">
                  <Clock className="h-3.5 w-3.5 text-[#00e054]" /> 4★+ Standouts
                </span>
                <span className="font-mono font-bold text-white">{stats.highRatedCount} titles</span>
              </div>
            </div>
          </div>
        </section>

        {/* ═══════ SECTION 06: TOP DIRECTORS & RELEASE ERAS ═══════ */}
        <section className="space-y-6">
          <div className="flex items-baseline gap-3 border-b border-white/10 pb-3">
            <span className="font-mono text-xs font-black text-[#ff8000]">06</span>
            <h2 className="text-lg sm:text-xl font-black uppercase tracking-[0.18em] text-white">
              Release Eras &amp; Most Watched Directors
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {stats.eraBreakdown.map((era) => (
              <div key={era.label} className="rounded-2xl border border-white/10 bg-[#1c2228]/70 p-4 text-center">
                <div className="font-mono text-2xl font-black text-white">{era.count}</div>
                <div className="mt-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9ab]">
                  {era.label}
                </div>
              </div>
            ))}
          </div>

          {/* Most Watched Directors */}
          {stats.topDirectors.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-[#1c2228]/70 p-6 space-y-4">
              <h3 className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#9ab]">
                Most Watched Directors
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {stats.topDirectors.map((dir, i) => (
                  <div
                    key={dir.name}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-4 py-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono font-black text-[#ff8000]">0{i + 1}</span>
                      <span className="truncate font-bold text-white">{dir.name}</span>
                    </div>
                    <span className="shrink-0 font-mono text-[#9ab]">
                      {dir.count} {dir.avgRating > 0 ? `· ${dir.avgRating.toFixed(1)}★` : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}

/**
 * Letterboxd-style full-width Top 10 poster shelf for "Highest Rated by Category".
 */
function CategoryShelfCard({ group }: { group: HighestGroupStat }) {
  const items = group.topEntries;
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#1c2228]/80 p-5 shadow-lg">
      {group.winnerBackdrop ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`https://image.tmdb.org/t/p/w1280${group.winnerBackdrop}`}
          alt=""
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-12 blur-[3px] scale-105"
        />
      ) : null}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#14181c]/85 via-[#14181c]/90 to-[#14181c]/95" />

      <div className="relative z-10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <Award className="h-4 w-4 text-[#00e054]" />
            <h3 className="font-mono text-xs sm:text-sm font-black uppercase tracking-[0.18em] text-white">
              {group.label}
            </h3>
            <span className="rounded-full bg-[#00e054]/15 px-2 py-0.5 font-mono text-[10px] font-bold text-[#00e054]">
              Top {items.length}
            </span>
          </div>
          <span className="font-mono text-xs text-[#9ab]">{group.subtitle}</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-2.5">
          {items.map((entry, idx) => (
            <Link
              key={`${entry.media_type}-${entry.tmdb_id}`}
              href={`/${entry.media_type}/${entry.tmdb_id}`}
              className="group space-y-1.5"
            >
              <div
                className={`relative aspect-[2/3] overflow-hidden rounded-lg border bg-black/50 transition-all ${
                  idx === 0
                    ? "border-[#00e054]/70 ring-1 ring-[#00e054]/40"
                    : "border-white/10 group-hover:border-white/35"
                }`}
              >
                {entry.poster_path ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`https://image.tmdb.org/t/p/w342${entry.poster_path}`}
                    alt={entry.title}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : null}
                <span
                  className={`absolute top-1 left-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-black shadow ${
                    idx === 0
                      ? "bg-[#00e054] text-[#0c1116]"
                      : "bg-black/80 text-white"
                  }`}
                >
                  #{idx + 1}
                </span>
                {entry.rating > 0 && (
                  <span className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded bg-black/85 px-1 py-0.5 font-mono text-[9px] font-bold text-[#00e054]">
                    <Star className="h-2.5 w-2.5 fill-[#00e054]" />
                    {entry.rating.toFixed(1)}
                  </span>
                )}
              </div>
              <div className="truncate text-[11px] font-semibold text-white group-hover:text-[#00e054] transition-colors">
                {entry.title}
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Letterboxd-style Top 5 (expandable to Top 10) poster shelf card for Genre & Nation.
 */
function HighestShelfCard({
  group,
  accent,
}: {
  group: HighestGroupStat;
  accent: "orange" | "blue";
}) {
  const [expanded, setExpanded] = useState(false);
  const canExpand = group.topEntries.length > 5;
  const visible = expanded ? group.topEntries : group.topEntries.slice(0, 5);

  const accentText = accent === "orange" ? "text-[#ff8000]" : "text-[#40bcf4]";
  const accentBg = accent === "orange" ? "bg-[#ff8000]/15 text-[#ff8000]" : "bg-[#40bcf4]/15 text-[#40bcf4]";
  const accentTopBadge = accent === "orange" ? "bg-[#ff8000] text-[#0c1116]" : "bg-[#40bcf4] text-[#0c1116]";
  const accentRing =
    accent === "orange"
      ? "border-[#ff8000]/70 ring-1 ring-[#ff8000]/40"
      : "border-[#40bcf4]/70 ring-1 ring-[#40bcf4]/40";

  return (
    <div className="rounded-2xl border border-white/10 bg-[#1c2228]/75 p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {group.code ? (
            <span className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-black ${accentBg}`}>
              {group.code}
            </span>
          ) : (
            <Globe className={`h-3.5 w-3.5 shrink-0 ${accentText}`} />
          )}
          <h3 className="truncate text-sm font-black uppercase tracking-wide text-white">{group.label}</h3>
          <span className="shrink-0 font-mono text-[11px] text-[#9ab]">
            · {group.count} {group.avgRating > 0 ? `· Avg ${group.avgRating.toFixed(1)}★` : ""}
          </span>
        </div>

        {canExpand && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/30 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase transition-colors hover:text-white ${accentText}`}
          >
            {expanded ? (
              <>
                Top 5 <ChevronUp className="h-3 w-3" />
              </>
            ) : (
              <>
                Top {group.topEntries.length} <ChevronDown className="h-3 w-3" />
              </>
            )}
          </button>
        )}
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
        {visible.map((entry, idx) => (
          <Link
            key={`${entry.media_type}-${entry.tmdb_id}`}
            href={`/${entry.media_type}/${entry.tmdb_id}`}
            className="group space-y-1"
          >
            <div
              className={`relative aspect-[2/3] overflow-hidden rounded-lg border bg-black/50 transition-all ${
                idx === 0 ? accentRing : "border-white/10 group-hover:border-white/35"
              }`}
            >
              {entry.poster_path ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`https://image.tmdb.org/t/p/w342${entry.poster_path}`}
                  alt={entry.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : null}
              <span
                className={`absolute top-1 left-1 rounded px-1 py-0.5 font-mono text-[9px] font-black shadow ${
                  idx === 0 ? accentTopBadge : "bg-black/80 text-white"
                }`}
              >
                #{idx + 1}
              </span>
              {entry.rating > 0 && (
                <span className={`absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded bg-black/85 px-1 py-0.5 font-mono text-[9px] font-bold ${accentText}`}>
                  <Star className="h-2.5 w-2.5 fill-current" />
                  {entry.rating.toFixed(1)}
                </span>
              )}
            </div>
            <div className="truncate text-[10px] font-semibold text-white group-hover:text-[#00e054] transition-colors">
              {entry.title}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
