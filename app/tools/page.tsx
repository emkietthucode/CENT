"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Wrench,
  Search,
  Download,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Loader2,
  Plus,
  Star,
  Film,
  Tv,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { LogModal } from "@/components/log-modal";
import {
  mapTitleToNguoncAndTmdb,
  exportTitleMappingsToCSV,
  type TitleMappingResult,
} from "@/lib/nguonc";
import { getPosterUrl } from "@/lib/tmdb";

const SAMPLE_TITLES = [
  "Mai",
  "Avatar: The Last Airbender",
  "Đào, Phở và Piano",
  "Lật Mặt 7: Một Điều Ước",
  "Bố Già",
  "Interstellar",
  "Oppenheimer",
  "Nhà Bà Nữ",
];

export default function ToolsPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [selectedMediaForLog, setSelectedMediaForLog] = useState<any>(null);

  // Tool 1 State
  const [inputText, setInputText] = useState("");
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [results, setResults] = useState<TitleMappingResult[]>([]);
  const [filterStatus, setFilterStatus] = useState<"all" | "matched" | "not_found">("all");
  const [tableSearch, setTableSearch] = useState("");

  useEffect(() => {
    document.title = "Tools - CENT";
  }, []);

  const handleRunMapping = async () => {
    const lines = inputText
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) return;

    setProcessing(true);
    setProgress({ current: 0, total: lines.length });
    setResults([]);

    const mappedResults: TitleMappingResult[] = [];

    for (let i = 0; i < lines.length; i++) {
      const title = lines[i];
      try {
        const res = await mapTitleToNguoncAndTmdb(title);
        mappedResults.push(res);
      } catch (err) {
        mappedResults.push({
          inputTitle: title,
          nguoncMatch: null,
          tmdbMatch: null,
          status: "not_found",
        });
      }
      setProgress({ current: i + 1, total: lines.length });
      // Update intermediate state for live progress rendering
      setResults([...mappedResults]);
    }

    setProcessing(false);
  };

  const handleLoadSample = () => {
    setInputText(SAMPLE_TITLES.join("\n"));
  };

  const handleClear = () => {
    setInputText("");
    setResults([]);
    setProgress({ current: 0, total: 0 });
  };

  const handleOpenLogModal = (item: TitleMappingResult) => {
    if (item.tmdbMatch) {
      setSelectedMediaForLog({
        id: item.tmdbMatch.id,
        title: item.tmdbMatch.title,
        media_type: item.tmdbMatch.media_type,
        poster_path: item.tmdbMatch.poster_path,
        release_date: item.tmdbMatch.release_date,
      });
      setLogModalOpen(true);
    }
  };

  const filteredResults = results.filter((r) => {
    if (filterStatus === "matched" && r.status !== "matched") return false;
    if (filterStatus === "not_found" && r.status === "matched") return false;
    if (tableSearch.trim()) {
      const q = tableSearch.toLowerCase();
      const inInput = r.inputTitle.toLowerCase().includes(q);
      const inNguoncName = r.nguoncMatch?.name.toLowerCase().includes(q);
      const inNguoncOrig = r.nguoncMatch?.original_name.toLowerCase().includes(q);
      const inTmdbTitle = r.tmdbMatch?.title.toLowerCase().includes(q);
      const inTmdbId = String(r.tmdbMatch?.id || "").includes(q);
      return inInput || inNguoncName || inNguoncOrig || inTmdbTitle || inTmdbId;
    }
    return true;
  });

  const matchedCount = results.filter((r) => r.status === "matched").length;
  const nguoncOnlyCount = results.filter((r) => r.status === "nguonc_only").length;
  const notFoundCount = results.filter((r) => r.status === "not_found").length;

  return (
    <div className="cinematic-shell min-h-screen bg-background">
      <Header
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          window.location.href = `/?search=${encodeURIComponent(q)}`;
        }}
        onLogClick={() => {
          setSelectedMediaForLog(null);
          setLogModalOpen(true);
        }}
      />

      <main className="cinematic-container py-8">
        {/* Page Header Title */}
        <div className="mb-8 border-b border-border/70 pb-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <Wrench className="h-4 w-4" />
            </div>
            <h1 className="text-xl font-black tracking-[0.28em] text-white uppercase">
              TOOLS & UTILITIES
            </h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Metadata translation, Nguonc API mapping, and TMDB ID resolution generator.
          </p>
        </div>

        {/* Tool 1 Card Container */}
        <div className="space-y-8">
          {/* Tool Card Banner */}
          <div className="cinematic-surface rounded-2xl p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/50 pb-6">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded bg-primary/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-primary">
                    TOOL #1
                  </span>
                  <h2 className="text-lg font-bold text-white">
                    Nguonc API → TMDB Title Mapper & CSV Generator
                  </h2>
                </div>
                <p className="mt-1 text-xs text-muted-foreground max-w-2xl leading-relaxed">
                  Enter Vietnamese or English movie titles. This tool queries{" "}
                  <code className="text-primary font-mono text-[11px]">Nguonc API</code> to resolve original titles, maps them to official{" "}
                  <code className="text-indigo-300 font-mono text-[11px]">TMDB IDs</code>, and outputs a downloadable CSV.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleLoadSample}
                  disabled={processing}
                  className="flex items-center gap-1.5 rounded-md border border-border/60 bg-card/80 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground transition-all hover:border-border hover:text-white disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3 text-amber-400" />
                  Load Sample List
                </button>
                {inputText && (
                  <button
                    onClick={handleClear}
                    disabled={processing}
                    className="rounded-md border border-border/40 bg-card/50 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground hover:text-white disabled:opacity-50 cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Input & Action area */}
            <div className="mt-6 space-y-4">
              <label className="block text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Batch Movie / TV Titles (One per line)
              </label>
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                disabled={processing}
                placeholder={`Mai\nAvatar: The Last Airbender\nĐào, Phở và Piano\nLật Mặt 7: Một Điều Ước\nBố Già\nInterstellar`}
                rows={6}
                className="w-full rounded-xl border border-border/70 bg-card/70 p-4 font-mono text-xs text-white placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary/50 transition-all leading-relaxed"
              />

              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  {inputText
                    .split("\n")
                    .filter((l) => l.trim().length > 0).length}{" "}
                  titles entered
                </span>

                <button
                  onClick={handleRunMapping}
                  disabled={
                    processing ||
                    inputText.split("\n").filter((l) => l.trim().length > 0).length === 0
                  }
                  className="flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-primary-foreground shadow-lg transition-all hover:brightness-110 active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {processing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Mapping ({progress.current}/{progress.total})...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 fill-current" />
                      Start Nguonc → TMDB Mapping
                    </>
                  )}
                </button>
              </div>

              {/* Live Progress Bar */}
              {processing && (
                <div className="space-y-1.5 pt-2">
                  <div className="flex justify-between text-[11px] text-muted-foreground font-semibold">
                    <span>Processing Nguonc API & TMDB resolution...</span>
                    <span>
                      {Math.round((progress.current / progress.total) * 100)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full bg-gradient-to-r from-primary via-indigo-400 to-amber-400 transition-all duration-300"
                      style={{
                        width: `${(progress.current / progress.total) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Results Section */}
          {results.length > 0 && (
            <div className="cinematic-surface rounded-2xl p-6 sm:p-8 space-y-6">
              {/* Summary Stats & Export Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/50 pb-5">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5 rounded-full border border-border/60 bg-card/80 px-3 py-1 text-xs font-bold select-none">
                    <span className="text-muted-foreground">Total:</span>
                    <span className="text-white">{results.length}</span>
                  </div>
                  <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-400 select-none">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Matched TMDB: {matchedCount}</span>
                  </div>
                  {nguoncOnlyCount > 0 && (
                    <div className="flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-400 select-none">
                      <AlertCircle className="h-3.5 w-3.5" />
                      <span>Nguonc Only: {nguoncOnlyCount}</span>
                    </div>
                  )}
                  {notFoundCount > 0 && (
                    <div className="flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-xs font-bold text-red-400 select-none">
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>Not Found: {notFoundCount}</span>
                    </div>
                  )}
                </div>

                <button
                  onClick={() => exportTitleMappingsToCSV(results)}
                  className="flex items-center gap-2 rounded-full border border-primary/50 bg-primary/10 px-5 py-2 text-xs font-extrabold uppercase tracking-wider text-primary transition-all hover:bg-primary hover:text-primary-foreground active:scale-95 cursor-pointer shadow-md"
                >
                  <Download className="h-4 w-4" />
                  Export .CSV File
                </button>
              </div>

              {/* Table Filters & Search */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder="Search results..."
                    className="w-full rounded-md border border-border/50 bg-card/80 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-muted-foreground/60 focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1 rounded-full border border-border/40 bg-card/50 p-1">
                  <button
                    onClick={() => setFilterStatus("all")}
                    className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider transition-all select-none ${
                      filterStatus === "all"
                        ? "bg-primary/20 text-primary"
                        : "text-muted-foreground hover:text-white"
                    }`}
                  >
                    All ({results.length})
                  </button>
                  <button
                    onClick={() => setFilterStatus("matched")}
                    className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider transition-all select-none ${
                      filterStatus === "matched"
                        ? "bg-emerald-500/20 text-emerald-400"
                        : "text-muted-foreground hover:text-white"
                    }`}
                  >
                    Matched ({matchedCount})
                  </button>
                  <button
                    onClick={() => setFilterStatus("not_found")}
                    className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider transition-all select-none ${
                      filterStatus === "not_found"
                        ? "bg-red-500/20 text-red-400"
                        : "text-muted-foreground hover:text-white"
                    }`}
                  >
                    Unmatched ({nguoncOnlyCount + notFoundCount})
                  </button>
                </div>
              </div>

              {/* Results Table */}
              <div className="w-full overflow-x-auto rounded-xl border border-border/50">
                <table className="w-full border-collapse text-left text-xs text-muted-foreground min-w-[800px]">
                  <thead>
                    <tr className="h-10 border-b border-border/60 bg-card/60 text-[9px] font-bold uppercase tracking-widest text-muted-foreground select-none">
                      <th className="w-10 text-center">#</th>
                      <th className="pl-4">Input Title</th>
                      <th className="pl-4">Nguonc Match</th>
                      <th className="pl-4">TMDB Match & Poster</th>
                      <th className="w-24 text-center">TMDB ID</th>
                      <th className="w-24 text-center">Status</th>
                      <th className="w-20 text-center pr-4">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30">
                    {filteredResults.map((item, idx) => {
                      const tmdbPoster = item.tmdbMatch?.poster_path
                        ? getPosterUrl(item.tmdbMatch.poster_path, "w185")
                        : null;
                      const isTV = item.tmdbMatch?.media_type === "tv";
                      const href = item.tmdbMatch
                        ? isTV
                          ? `/tv/${item.tmdbMatch.id}`
                          : `/movie/${item.tmdbMatch.id}`
                        : null;

                      return (
                        <tr
                          key={`${item.inputTitle}-${idx}`}
                          className="h-16 transition-colors hover:bg-card/40"
                        >
                          <td className="text-center font-mono text-[11px] text-muted-foreground/60 select-none">
                            {idx + 1}
                          </td>

                          {/* Input Title */}
                          <td className="pl-4 font-semibold text-white">
                            {item.inputTitle}
                          </td>

                          {/* Nguonc Match */}
                          <td className="pl-4">
                            {item.nguoncMatch ? (
                              <div className="space-y-0.5">
                                <div className="font-medium text-foreground/90 line-clamp-1">
                                  {item.nguoncMatch.name}
                                </div>
                                {item.nguoncMatch.original_name && (
                                  <div className="text-[10px] text-primary font-mono line-clamp-1">
                                    {item.nguoncMatch.original_name}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10px] text-muted-foreground/40 italic">
                                No Nguonc result
                              </span>
                            )}
                          </td>

                          {/* TMDB Match */}
                          <td className="pl-4">
                            {item.tmdbMatch ? (
                              <div className="flex items-center gap-3 py-1">
                                {tmdbPoster ? (
                                  <div className="relative h-10 w-7 flex-shrink-0 overflow-hidden rounded border border-border/60">
                                    <Image
                                      src={tmdbPoster}
                                      alt={item.tmdbMatch.title}
                                      fill
                                      className="object-cover"
                                      sizes="28px"
                                    />
                                  </div>
                                ) : (
                                  <div className="flex h-10 w-7 flex-shrink-0 items-center justify-center rounded border border-border/40 bg-secondary text-[9px] font-bold">
                                    ?
                                  </div>
                                )}

                                <div className="min-w-0">
                                  {href ? (
                                    <Link
                                      href={href}
                                      className="block truncate font-extrabold text-white hover:text-primary transition-colors"
                                    >
                                      {item.tmdbMatch.title}
                                    </Link>
                                  ) : (
                                    <span className="block truncate font-extrabold text-white">
                                      {item.tmdbMatch.title}
                                    </span>
                                  )}
                                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                                    {item.tmdbMatch.year && (
                                      <span>{item.tmdbMatch.year}</span>
                                    )}
                                    {isTV ? (
                                      <span className="inline-flex items-center gap-0.5 text-indigo-300">
                                        <Tv className="h-2.5 w-2.5" /> TV
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-0.5 text-primary">
                                        <Film className="h-2.5 w-2.5" /> Movie
                                      </span>
                                    )}
                                    {item.tmdbMatch.vote_average > 0 && (
                                      <span className="inline-flex items-center gap-0.5 text-accent font-bold">
                                        <Star className="h-2.5 w-2.5 fill-accent" />
                                        {item.tmdbMatch.vote_average.toFixed(1)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <span className="text-[10px] text-muted-foreground/40 italic">
                                TMDB match not found
                              </span>
                            )}
                          </td>

                          {/* TMDB ID */}
                          <td className="text-center font-mono">
                            {item.tmdbMatch ? (
                              <span className="rounded bg-card px-2 py-1 font-bold text-white text-[11px] border border-border/60">
                                {item.tmdbMatch.id}
                              </span>
                            ) : (
                              <span className="text-muted-foreground/40">—</span>
                            )}
                          </td>

                          {/* Status */}
                          <td className="text-center">
                            {item.status === "matched" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-emerald-400 border border-emerald-500/30">
                                Matched
                              </span>
                            ) : item.status === "nguonc_only" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-amber-400 border border-amber-500/30">
                                Nguonc Only
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-red-400 border border-red-500/30">
                                Not Found
                              </span>
                            )}
                          </td>

                          {/* Quick Log Action */}
                          <td className="text-center pr-4">
                            {item.tmdbMatch ? (
                              <button
                                onClick={() => handleOpenLogModal(item)}
                                className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1 text-[10px] font-bold text-primary hover:bg-primary hover:text-primary-foreground transition-all cursor-pointer select-none"
                                title="Log this movie directly to Diary"
                              >
                                <Plus className="h-3 w-3" />
                                Log
                              </button>
                            ) : (
                              <span className="text-muted-foreground/30">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Log Modal for Quick Logging from Tool results */}
      <LogModal
        open={logModalOpen}
        onOpenChange={setLogModalOpen}
        onSaved={() => {}}
        initialMedia={selectedMediaForLog}
      />

      <Footer />
    </div>
  );
}
