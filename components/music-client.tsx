"use client";

import { useState, useMemo, useCallback, useRef, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Music,
  Search,
  CheckCircle2,
  ListMusic,
  Plus,
  Trash2,
  Disc,
  ChevronDown,
  RefreshCw,
  Loader2,
  Star,
  X,
  UserPlus,
  AlertTriangle,
} from "lucide-react";
import type { ArtistRelease, MusicArtist, MusicArtistType, MusicStatus } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// ─── Catalog search result shape (from /api/music/search) ─────────────────────
interface CatalogSearchResult {
  musicbrainz_artist_id?: string;
  deezer_artist_id?: string;
  source?: "deezer" | "musicbrainz";
  artist_name: string;
  disambiguation: string;
  area: string;
  image_url: string | null;
  genres: string[];
  follower_count: number;
  popularity?: number;
}

interface MusicClientProps {
  initialArtists: MusicArtist[];
  initialLoadError?: string;
}

const MUSIC_TYPES: MusicArtistType[] = ["KPOP", "USUK", "VPOP", "RAP", "JPOP"];
const subscribeToClient = () => () => {};

export function MusicClient({ initialArtists, initialLoadError }: MusicClientProps) {
  const mounted = useSyncExternalStore(subscribeToClient, () => true, () => false);
  const [artists, setArtists] = useState<MusicArtist[]>(initialArtists);
  const [loadError, setLoadError] = useState(initialLoadError ?? null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | MusicArtistType>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [syncingArtistId, setSyncingArtistId] = useState<string | null>(null);
  const [starringArtistId, setStarringArtistId] = useState<string | null>(null);
  const [trackingArtistId, setTrackingArtistId] = useState<string | null>(null);
  const [playlistArtist, setPlaylistArtist] = useState<MusicArtist | null>(null);
  const [loadingPlaylistId, setLoadingPlaylistId] = useState<string | null>(null);

  // Add artist modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogResults, setCatalogResults] = useState<CatalogSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [newArtistType, setNewArtistType] = useState<MusicArtistType>("VPOP");
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchVersionRef = useRef(0);

  // Delete confirmation dialog state
  const [deletingArtist, setDeletingArtist] = useState<{ id: string; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // ─── Filter logic ─────────────────────────────────────────────────────────────
  const filteredArtists = useMemo(() => {
    return artists.filter((artist) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        artist.artist_name.toLowerCase().includes(q) ||
        (artist.tracked_release_title?.toLowerCase().includes(q)) ||
        (artist.latest_release_title?.toLowerCase().includes(q));

      const matchesStatus =
        statusFilter === "all" || artist.status === statusFilter;
      const matchesType = typeFilter === "all" || artist.country === typeFilter;

      return matchesSearch && matchesStatus && matchesType;
    });
  }, [artists, searchQuery, statusFilter, typeFilter]);

  // ─── Statistics ───────────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const total = artists.length;
    const done = artists.filter((a) => a.status === "done").length;
    const inProgress = artists.filter((a) => a.status === "in_progress").length;
    const toDo = artists.filter((a) => a.status === "to_do").length;
    const percentDone = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, inProgress, toDo, percentDone };
  }, [artists]);

  // ─── Handlers ─────────────────────────────────────────────────────────────────

  const handleRefresh = async () => {
    setIsRefreshing(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/music/follow");
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setArtists(json.data);
      } else {
        setLoadError(json.error || "Unable to load your music library. Please try again.");
      }
    } catch (err) {
      console.error("Failed to refresh music data:", err);
      setLoadError("Unable to load your music library. Please try again.");
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleTrackRelease = async (artist: MusicArtist, releaseId: string): Promise<boolean> => {
    setTrackingArtistId(artist.id);
    try {
      const res = await fetch("/api/music/follow", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: artist.id,
          tracked_release_id: releaseId === "none" ? null : releaseId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Unable to update Track Playlist.");
        return false;
      }
      setArtists((prev) =>
        prev.map((item) =>
          item.id === artist.id ? { ...json.data, releases: item.releases } : item
        )
      );
      toast.success(
        releaseId === "none"
          ? `Cleared Track Playlist for ${artist.artist_name}.`
          : `Saved Track Playlist for ${artist.artist_name}.`
      );
      return true;
    } catch (err) {
      console.error("Failed to update tracked release:", err);
      toast.error("Unable to update Track Playlist.");
      return false;
    } finally {
      setTrackingArtistId(null);
    }
  };

  const openPlaylist = async (artist: MusicArtist) => {
    if (artist.releases) {
      setPlaylistArtist(artist);
      return;
    }
    setLoadingPlaylistId(artist.id);
    try {
      const response = await fetch(`/api/music/artist/${artist.id}`);
      const json = await response.json();
      if (!response.ok || !json.success || !json.data) throw new Error("Unable to load releases");
      setArtists((previous) => previous.map((item) => item.id === artist.id ? json.data : item));
      setPlaylistArtist(json.data);
    } catch {
      toast.error("Unable to load releases. Please try again.");
    } finally {
      setLoadingPlaylistId(null);
    }
  };

  const renderTrackPlaylistButton = (artist: MusicArtist, compact = false) => {
    const releases: ArtistRelease[] = artist.releases ?? [];
    const selectedRelease = releases.find((release) => release.id === artist.tracked_release_id);
    const coverUrl = selectedRelease?.cover_url ?? artist.tracked_release_cover_url ?? null;
    return (
      <button
        type="button"
        aria-label={`Choose Track Playlist for ${artist.artist_name}`}
        disabled={isSyncingAll || trackingArtistId === artist.id || loadingPlaylistId === artist.id}
        onClick={() => openPlaylist(artist)}
        className={`flex w-full items-center gap-3 rounded-xl border border-border/70 bg-background/70 text-left text-white transition-all hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-50 ${
          compact ? "p-2" : "p-2.5"
        }`}
      >
        <div className={`${compact ? "h-9 w-9" : "h-11 w-11"} relative shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted/50`}>
          <div className="flex h-full w-full items-center justify-center"><Disc className="h-4 w-4 text-muted-foreground" /></div>
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverUrl} alt="" className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-bold">
            {selectedRelease?.title ?? artist.tracked_release_title ?? "Choose a release"}
          </div>
          <div className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
            {selectedRelease
              ? `${selectedRelease.type} · ${selectedRelease.year}`
              : artist.tracked_release_title
                ? [artist.tracked_release_type, artist.tracked_release_year].filter(Boolean).join(" · ") || "Tracked release"
                : artist.releases
                  ? `${releases.length} releases`
                  : "Open release picker"}
          </div>
        </div>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
    );
  };

  const renderStatusBadge = (status: MusicStatus) => {
    const styles = status === "done"
      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
      : status === "in_progress"
        ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
        : "border-sky-500/35 bg-sky-500/10 text-sky-300";
    const label = status === "done" ? "Done" : status === "in_progress" ? "In Progress" : "To Do";
    return <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-bold ${styles}`}>{label}</span>;
  };

  const getTrackableReleases = (artist: MusicArtist | null): ArtistRelease[] => {
    if (!artist) return [];
    const chronological = [...(artist.releases ?? [])].reverse();
    if (!artist.tracked_release_id) return chronological;
    const trackedIndex = chronological.findIndex((release) => release.id === artist.tracked_release_id);
    return trackedIndex >= 0 ? chronological.slice(trackedIndex) : chronological;
  };

  const handleToggleStar = async (artist: MusicArtist) => {
    const nextStarred = !artist.is_starred;
    setStarringArtistId(artist.id);
    try {
      const res = await fetch("/api/music/follow", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: artist.id, is_starred: nextStarred }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Unable to update daily alert status.");
        return;
      }
      setArtists((prev) =>
        prev.map((item) =>
          item.id === artist.id
            ? { ...item, ...json.data, releases: item.releases, tracked_release_cover_url: item.tracked_release_cover_url }
            : item
        )
      );
      toast.success(
        nextStarred
          ? `Added ${artist.artist_name} to daily Telegram alerts.`
          : `Removed ${artist.artist_name} from daily Telegram alerts.`
      );
    } catch (err) {
      console.error("Failed to toggle star:", err);
      toast.error("Unable to update daily alert status.");
    } finally {
      setStarringArtistId(null);
    }
  };

  // Trigger Delete confirmation dialog
  const promptDelete = (id: string, name: string) => {
    setDeletingArtist({ id, name });
  };

  // Perform actual deletion
  const confirmDelete = async () => {
    if (!deletingArtist) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/music/follow?id=${deletingArtist.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setArtists((prev) => prev.filter((item) => item.id !== deletingArtist.id));
        toast.success(`Removed ${deletingArtist.name} from your music library.`);
      } else {
        toast.error(json.error || "Unable to remove artist. Please try again.");
      }
    } catch (err) {
      console.error("Failed to delete artist:", err);
      toast.error("Unable to remove artist. Please try again.");
    } finally {
      setIsDeleting(false);
      setDeletingArtist(null);
    }
  };

  // ─── Sync Latest Release (single artist) ──────────────────────────────────────

  const handleSyncOne = async (id: string) => {
    setSyncingArtistId(id);
    try {
      const res = await fetch("/api/music/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setArtists((prev) =>
          prev.map((item) => (item.id === id ? json.data : item))
        );
        const releaseCount = typeof json.releasesCount === "number" ? json.releasesCount : 0;
        const sourceLabel = json.source === "deezer"
          ? "Deezer"
          : json.data.musicbrainz_artist_id
            ? "MusicBrainz"
            : "Spotify";
        toast.success(`Synced ${json.data.artist_name} from ${sourceLabel} (${releaseCount} releases).`);
      } else {
        toast.error(json.error || "Unable to sync music releases. Please try again.");
      }
    } catch (err) {
      console.error("Failed to sync artist:", err);
      toast.error("Unable to sync music releases. Please try again.");
    } finally {
      setSyncingArtistId(null);
    }
  };

  // ─── Sync All Artists (streaming NDJSON progress) ─────────────────────────────

  const handleSyncAll = async () => {
    setIsSyncingAll(true);
    const toastId = toast.loading(`Syncing 0/${artists.length} artists...`);
    try {
      const res = await fetch("/api/music/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stream: true }),
      });
      if (!res.ok || !res.body) {
        const fallback = await res.json().catch(() => null);
        toast.error(fallback?.error || "Unable to sync music releases. Please try again.", { id: toastId });
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let summary: {
        success?: boolean;
        error?: string;
        synced?: number;
        total?: number;
        failed?: number;
        failedArtists?: string[];
      } | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const event = JSON.parse(line);
            if (event.type === "start") {
              const total = event.total ?? artists.length;
              toast.loading(`Syncing 0/${total} artists...`, { id: toastId });
            } else if (event.type === "progress") {
              const current = event.current ?? 0;
              const total = event.total ?? artists.length;
              const pct = total > 0 ? Math.round((current / total) * 100) : 0;
              const name = event.artistName ? ` · ${event.artistName}` : "";
              toast.loading(`Syncing ${current}/${total} (${pct}%)${name}`, { id: toastId });
            } else if (event.type === "done") {
              summary = event;
            }
          } catch { /* Ignore partial/malformed line */ }
        }
      }

      if (summary?.success) {
        const refreshed = await fetch("/api/music/follow").then((response) => response.json());
        if (refreshed.success && Array.isArray(refreshed.data)) {
          setArtists(refreshed.data);
        }
        const failed = typeof summary.failed === "number" ? summary.failed : 0;
        const failedText = failed > 0 ? `, ${failed} failed` : "";
        const details = summary.failedArtists ?? [];
        const msg = `Synced ${summary.synced ?? 0}/${summary.total ?? 0} artists${failedText}.${details.length ? ` Check: ${details.join(", ")}.` : ""}`;
        if (failed > 0) {
          toast.warning(msg, { id: toastId });
        } else {
          toast.success(msg, { id: toastId });
        }
      } else {
        toast.error(summary?.error || "Unable to sync music releases. Please try again.", { id: toastId });
      }
    } catch (err) {
      console.error("Failed to sync all:", err);
      toast.error("Unable to sync music releases. Please try again.", { id: toastId });
    } finally {
      setIsSyncingAll(false);
    }
  };

  // ─── Catalog Search (debounced Deezer search) ─────────────────────────────────

  const handleCatalogSearch = useCallback((query: string) => {
    const version = ++searchVersionRef.current;
    setCatalogQuery(query);
    setCatalogError(null);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    if (query.trim().length < 2) {
      setCatalogResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const cacheKey = `cent:music-search:v3:deezer:${query.trim().toLocaleLowerCase()}`;
        try {
          const cached = JSON.parse(sessionStorage.getItem(cacheKey) ?? "null");
          if (cached && cached.expiresAt > Date.now() && Array.isArray(cached.data)) {
            if (version === searchVersionRef.current) setCatalogResults(cached.data);
            return;
          }
        } catch { /* Storage may be unavailable; network search still works. */ }
        const res = await fetch(`/api/music/search?q=${encodeURIComponent(query.trim())}`);
        const json = await res.json();
        if (version !== searchVersionRef.current) return;
        if (res.ok && json.success && Array.isArray(json.data)) {
          setCatalogResults(json.data);
          try { sessionStorage.setItem(cacheKey, JSON.stringify({ expiresAt: Date.now() + 15 * 60_000, data: json.data })); } catch { /* Optional cache. */ }
        } else {
          setCatalogResults([]);
          setCatalogError(json.error || "Artist search failed.");
        }
      } catch (err) {
        if (version !== searchVersionRef.current) return;
        console.error("Artist search error:", err);
        setCatalogError("Artist search failed. Please try again.");
      } finally {
        if (version === searchVersionRef.current) setIsSearching(false);
      }
    }, 400);
  }, []);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  // ─── Add Artist from catalog result ──────────────────────────────────────────

  const getCatalogResultKey = (result: CatalogSearchResult) =>
    result.deezer_artist_id ? `dz:${result.deezer_artist_id}` : `mb:${result.musicbrainz_artist_id ?? result.artist_name}`;

  const isCatalogResultFollowed = (result: CatalogSearchResult) =>
    artists.some((a) =>
      (result.deezer_artist_id && a.spotify_artist_id === `dz_${result.deezer_artist_id}`)
      || (result.musicbrainz_artist_id && a.musicbrainz_artist_id === result.musicbrainz_artist_id)
    );

  const handleAddFromCatalog = async (result: CatalogSearchResult) => {
    if (isCatalogResultFollowed(result)) return;

    const resultKey = getCatalogResultKey(result);
    setAddingId(resultKey);
    setCatalogError(null);
    try {
      const payload = result.deezer_artist_id
        ? {
            deezer_artist_id: result.deezer_artist_id,
            artist_name: result.artist_name,
            image_url: result.image_url,
            follower_count: result.follower_count,
            country: newArtistType,
          }
        : {
            musicbrainz_artist_id: result.musicbrainz_artist_id,
            artist_name: result.artist_name,
            image_url: result.image_url,
            genres: result.genres,
            follower_count: result.follower_count,
            country: newArtistType,
          };

      const res = await fetch("/api/music/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setArtists((prev) =>
          [...prev, json.data].sort((a, b) => a.artist_name.localeCompare(b.artist_name))
        );
        if (json.warning) {
          toast.warning(json.warning);
        } else {
          toast.success(`Added ${json.data.artist_name} to your music library.`);
        }
      } else {
        setCatalogError(json.error || "Unable to add artist.");
      }
    } catch (err) {
      console.error("Failed to add artist:", err);
      setCatalogError("Unable to add artist. Please try again.");
    } finally {
      setAddingId(null);
    }
  };

  const openAddModal = () => {
    setCatalogQuery("");
    setCatalogResults([]);
    setCatalogError(null);
    setNewArtistType("VPOP");
    setIsAddModalOpen(true);
  };

  // ─── Format helpers ───────────────────────────────────────────────────────────

  const formatFollowers = (count: number | null) => {
    if (!count) return null;
    if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
    if (count >= 1_000) return `${(count / 1_000).toFixed(0)}K`;
    return String(count);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* ═══════ Compact Header & Inline Stats Bar ═══════ */}
      <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-card/60 px-5 py-4 md:px-6 md:py-5 backdrop-blur-xl shadow-xl">
        <div className="absolute top-0 right-0 -mt-16 -mr-16 h-56 w-56 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
              <Disc className="h-4 w-4 animate-spin-slow" />
            </div>
            <h1 className="text-xl font-black tracking-tight text-white md:text-2xl">
              Artists & Release Tracker
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/music/playlists"
              className="inline-flex h-8 items-center gap-2 rounded-md border border-border/80 bg-background/50 px-3 text-xs font-semibold text-white transition-colors hover:border-primary/50 hover:bg-primary/10 hover:text-primary"
            >
              <ListMusic className="h-3.5 w-3.5" />
              Playlists
            </Link>

            <Button
              onClick={handleRefresh}
              disabled={isRefreshing}
              variant="outline"
              size="sm"
              className="gap-2 border-border/80 bg-background/50 hover:bg-card"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
              Refresh
            </Button>

            <Button
              onClick={handleSyncAll}
              disabled={isSyncingAll}
              variant="outline"
              size="sm"
              className="gap-2 border-emerald-500/40 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 hover:text-emerald-300"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncingAll ? "animate-spin" : ""}`} />
              {isSyncingAll ? "Syncing..." : "Sync All"}
            </Button>

            <Button
              onClick={openAddModal}
              size="sm"
              className="gap-2 bg-primary font-semibold text-primary-foreground hover:brightness-110 shadow-lg shadow-primary/20"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Artist
            </Button>
          </div>
        </div>

        {/* Compact Single-Strip Stats */}
        <div className="relative z-10 mt-4 flex flex-col gap-3 border-t border-border/50 pt-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 transition-colors ${
                statusFilter === "all"
                  ? "border-white/25 bg-white/10 text-white"
                  : "border-border/50 bg-background/40 text-muted-foreground hover:text-white"
              }`}
            >
              <span className="font-mono font-bold text-white">{stats.total}</span>
              <span>Total</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter("done")}
              className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 transition-colors ${
                statusFilter === "done"
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-emerald-500/20 bg-emerald-500/5 text-emerald-400/90 hover:border-emerald-500/40"
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="font-mono font-bold">{stats.done}</span>
              <span>Done</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter("in_progress")}
              className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 transition-colors ${
                statusFilter === "in_progress"
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                  : "border-amber-500/20 bg-amber-500/5 text-amber-400/90 hover:border-amber-500/40"
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              <span className="font-mono font-bold">{stats.inProgress}</span>
              <span>In Progress</span>
            </button>

            <button
              type="button"
              onClick={() => setStatusFilter("to_do")}
              className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 transition-colors ${
                statusFilter === "to_do"
                  ? "border-sky-500/50 bg-sky-500/15 text-sky-300"
                  : "border-sky-500/20 bg-sky-500/5 text-sky-400/90 hover:border-sky-500/40"
              }`}
            >
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              <span className="font-mono font-bold">{stats.toDo}</span>
              <span>To Do</span>
            </button>
          </div>

          {/* Multi-segment inline completion bar */}
          <div className="flex items-center gap-3 lg:w-72">
            <div className="flex h-2 flex-1 overflow-hidden rounded-full bg-border/60">
              <div
                className="h-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${stats.total > 0 ? (stats.done / stats.total) * 100 : 0}%` }}
              />
              <div
                className="h-full bg-amber-400/80 transition-all duration-500"
                style={{ width: `${stats.total > 0 ? (stats.inProgress / stats.total) * 100 : 0}%` }}
              />
            </div>
            <span className="shrink-0 font-mono text-xs font-bold text-emerald-400">
              {stats.percentDone}%
            </span>
          </div>
        </div>
      </div>

      {loadError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <span>{loadError}</span>
          <Button onClick={handleRefresh} disabled={isRefreshing} size="sm" variant="outline">
            Try again
          </Button>
        </div>
      )}

      {/* ═══════ Filter & Toolbar ═══════ */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            type="text"
            placeholder="Search artist or release name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-10 border-border/70 bg-card/70 focus-visible:ring-primary"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Artist Type Tabs */}
          <div className="flex items-center rounded-lg border border-border/70 bg-card/60 p-1">
            {[
              { id: "all" as const, label: "All" },
              ...MUSIC_TYPES.map((type) => ({ id: type, label: type })),
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-all ${
                  typeFilter === tab.id
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Status Tabs */}
          <div className="flex items-center rounded-lg border border-border/70 bg-card/60 p-1">
            {[
              { id: "all", label: "All" },
              { id: "to_do", label: "To Do" },
              { id: "in_progress", label: "In Progress" },
              { id: "done", label: "Done" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-all ${
                  statusFilter === tab.id
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ═══════ Main Content ═══════ */}
      {filteredArtists.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/60 bg-card/30 p-12 text-center">
          <Music className="h-12 w-12 text-muted-foreground/50 mb-3" />
          <h3 className="text-lg font-bold text-white">No artists found</h3>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm">
            Try adjusting your filters or search for new artists to add.
          </p>
          <Button
            onClick={openAddModal}
            size="sm"
            className="mt-4 gap-2 bg-primary text-primary-foreground"
          >
            <Plus className="h-4 w-4" /> Add Artist
          </Button>
        </div>
      ) : (
        /* ─── Table View ─── */
        <div className="overflow-hidden rounded-2xl border border-border/60 bg-card/50 shadow-xl backdrop-blur-xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] table-fixed text-sm select-none">
              <colgroup>
                <col className="w-[5%]" />
                <col className="w-[24%]" />
                <col className="w-[13%]" />
                <col className="w-[27%]" />
                <col className="w-[20%]" />
                <col className="w-[11%]" />
              </colgroup>
              <thead className="border-b border-border/70 bg-muted/40 text-xs uppercase font-bold text-muted-foreground tracking-wider">
                <tr>
                  <th className="px-4 py-4 text-center">#</th>
                  <th className="px-4 py-4 text-left">Artist</th>
                  <th className="px-4 py-4 text-center">Status</th>
                  <th className="px-4 py-4 text-center">Track Playlist</th>
                  <th className="px-4 py-4 text-center">Latest Release</th>
                  <th className="px-4 py-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {filteredArtists.map((artist, idx) => (
                  <tr
                    key={artist.id}
                    className="group h-[88px] hover:bg-muted/20 transition-colors duration-150"
                  >
                    {/* # */}
                    <td className="px-4 py-4 text-center text-xs font-mono text-muted-foreground/70">
                      {idx + 1}
                    </td>

                    {/* Artist */}
                    <td className="px-4 py-4 text-left">
                      <div className="flex items-center gap-3">
                        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted/60 overflow-hidden font-bold text-white shadow-inner">
                          <span>{artist.artist_name.charAt(0)}</span>
                          {artist.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={artist.image_url}
                              alt={artist.artist_name}
                              className={`absolute inset-0 h-full w-full ${artist.image_url.includes("spotifycdn.com") || artist.image_url.includes("i.scdn.co") ? "object-contain bg-black" : "object-cover"}`}
                              onError={(event) => { event.currentTarget.style.display = "none"; }}
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-white text-[15px] group-hover:text-primary transition-colors flex items-center gap-2">
                            <Link href={`/music/${artist.id}`} className="truncate">{artist.artist_name}</Link>
                          </div>
                          {artist.follower_count ? (
                            <div className="text-xs text-muted-foreground">
                              {formatFollowers(artist.follower_count)} followers
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="px-4 py-4 text-center">
                      <div className="flex justify-center">
                        {renderStatusBadge(artist.status)}
                      </div>
                    </td>

                    {/* Track Playlist — choices come from artist_releases */}
                    <td className="px-4 py-4">
                      <div className="mx-auto max-w-[320px]">
                        {renderTrackPlaylistButton(artist, true)}
                      </div>
                    </td>

                    {/* Latest Release */}
                    <td className="min-w-0 px-4 py-4 text-center">
                      {artist.latest_release_title ? (
                        <div className="space-y-1 flex flex-col items-center">
                          <div className="max-w-full truncate font-semibold text-xs text-emerald-300" title={artist.latest_release_title}>
                            {artist.latest_release_title}
                          </div>
                          <div className="flex items-center justify-center gap-1.5">
                            {artist.latest_release_type && (
                              <Badge
                                variant="secondary"
                                className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0 bg-emerald-500/15 text-emerald-400 border-none"
                              >
                                {artist.latest_release_type}
                              </Badge>
                            )}
                            {artist.latest_release_year && (
                              <span className="text-[11px] font-mono text-muted-foreground">
                                {artist.latest_release_year}
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs italic text-muted-foreground/40">—</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-4 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleStar(artist)}
                          disabled={starringArtistId === artist.id}
                          className={`rounded-lg p-1.5 transition-colors disabled:opacity-50 ${
                            artist.is_starred
                              ? "text-amber-400 hover:bg-amber-500/15"
                              : "text-muted-foreground hover:bg-amber-500/10 hover:text-amber-300"
                          }`}
                          title={artist.is_starred ? "Remove from daily Telegram alerts" : "Star for daily Telegram alerts"}
                          aria-label={artist.is_starred ? `Unstar ${artist.artist_name}` : `Star ${artist.artist_name}`}
                        >
                          <Star className={`h-4 w-4 ${artist.is_starred ? "fill-amber-400" : ""}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSyncOne(artist.id)}
                          disabled={syncingArtistId === artist.id}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-emerald-500/10 hover:text-emerald-400 transition-colors disabled:opacity-50"
                          title="Fetch / Refresh Latest Release"
                        >
                          <RefreshCw
                            className={`h-4 w-4 ${syncingArtistId === artist.id ? "animate-spin text-emerald-400" : ""}`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => promptDelete(artist.id, artist.artist_name)}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-red-500/10 hover:text-red-400 transition-colors"
                          title="Remove artist"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════ Add Artist Modal — MusicBrainz Search ═══════ */}
      {mounted && (
        <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
          <DialogContent className="sm:max-w-lg border-border/70 bg-card/95 backdrop-blur-2xl max-h-[80vh] overflow-hidden flex flex-col">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold text-white flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-primary" />
                Add Artist
              </DialogTitle>
              <DialogDescription>
                Search Deezer and add an artist to your private music tracker.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Artist Type</div>
              <div className="grid grid-cols-5 gap-1 rounded-xl border border-border/70 bg-background/50 p-1">
                {MUSIC_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setNewArtistType(type)}
                    className={`rounded-lg px-2 py-2 text-[11px] font-bold transition-colors ${
                      newArtistType === type
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-white"
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">VPOP is selected by default. You can change it later on the artist page.</p>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                type="text"
                autoFocus
                placeholder="Search for an artist..."
                value={catalogQuery}
                onChange={(e) => handleCatalogSearch(e.target.value)}
                className="pl-9 pr-9 h-11 border-border/70 bg-background/60 focus-visible:ring-primary text-base"
              />
              {catalogQuery && (
                <button
                  onClick={() => {
                    setCatalogQuery("");
                    setCatalogResults([]);
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Results List */}
            <div className="flex-1 overflow-y-auto -mx-1 px-1 min-h-0">
              {isSearching && (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                  <span className="ml-2 text-sm text-muted-foreground">Searching artists...</span>
                </div>
              )}

              {catalogError && <p role="alert" className="py-2 text-sm text-red-400">{catalogError}</p>}

              {!isSearching && !catalogError && catalogQuery && catalogResults.length === 0 && (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Music className="h-8 w-8 text-muted-foreground/40 mb-2" />
                  <p className="text-sm text-muted-foreground">No artists found for &quot;{catalogQuery}&quot;</p>
                </div>
              )}

              {!isSearching && catalogResults.length > 0 && (
                <div className="space-y-2 py-2">
                  {catalogResults.map((result) => {
                    const resultKey = getCatalogResultKey(result);
                    const alreadyFollowed = isCatalogResultFollowed(result);
                    const isAdding = addingId === resultKey;

                    return (
                      <div
                        key={resultKey}
                        className="flex items-center gap-3 rounded-xl border border-border/50 bg-background/40 p-3 hover:border-primary/40 hover:bg-muted/20 transition-all"
                      >
                        {/* Avatar */}
                        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted/50 overflow-hidden">
                          <Music className="h-5 w-5 text-muted-foreground/60" />
                          {result.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={result.image_url}
                              alt={result.artist_name}
                              className="absolute inset-0 h-full w-full object-cover"
                              onError={(event) => { event.currentTarget.style.display = "none"; }}
                            />
                          ) : null}
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-white text-sm truncate">
                            {result.artist_name}
                          </div>
                          {(result.disambiguation || result.area) && (
                            <div className="truncate text-xs text-muted-foreground">
                              {[result.disambiguation, result.area].filter(Boolean).join(" · ")}
                            </div>
                          )}
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            {result.genres.length > 0 && (
                              <span className="truncate max-w-[160px]">
                                {result.genres.slice(0, 2).join(", ")}
                              </span>
                            )}
                            {result.follower_count > 0 && (
                              <>
                                {result.genres.length > 0 && <span className="text-border/80">•</span>}
                                <span>{formatFollowers(result.follower_count)} fans</span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Action Button */}
                        {alreadyFollowed ? (
                          <Badge variant="outline" className="border-emerald-500/40 text-emerald-400 text-[10px] font-bold px-2">
                            <CheckCircle2 className="h-3 w-3 mr-1" />
                            Added
                          </Badge>
                        ) : (
                          <Button
                            size="sm"
                            disabled={isAdding}
                            onClick={() => handleAddFromCatalog(result)}
                            className="gap-1.5 bg-primary text-primary-foreground font-semibold px-3 text-xs hover:brightness-110"
                          >
                            {isAdding ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Plus className="h-3.5 w-3.5" />
                            )}
                            {isAdding ? "Adding..." : "Add"}
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {!catalogQuery && (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <Search className="h-8 w-8 text-muted-foreground/30 mb-2" />
                  <p className="text-sm text-muted-foreground">
                    Type an artist name to search
                  </p>
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* ═══════ Visual Track Playlist picker ═══════ */}
      {mounted && (
        <Dialog
          open={!!playlistArtist}
          onOpenChange={(open) => {
            if (!open && !trackingArtistId) setPlaylistArtist(null);
          }}
        >
          <DialogContent className="max-w-[calc(100vw-2rem)] border-border/70 bg-card/95 backdrop-blur-2xl sm:max-w-4xl">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold text-white">
                Track Playlist · {playlistArtist?.artist_name}
              </DialogTitle>
              <DialogDescription>
                Choose your current release. The list runs chronologically from your tracked release to the newest one.
              </DialogDescription>
            </DialogHeader>

            <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-4 pt-2 overscroll-x-contain">
              <button
                type="button"
                disabled={!!trackingArtistId}
                onClick={async () => {
                  if (playlistArtist && await handleTrackRelease(playlistArtist, "none")) setPlaylistArtist(null);
                }}
                className="flex w-36 shrink-0 snap-start flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-background/50 p-3 text-center transition-colors hover:border-primary/60 hover:bg-primary/5 disabled:opacity-50"
              >
                <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-muted/50">
                  <X className="h-7 w-7 text-muted-foreground" />
                </div>
                <span className="mt-2 text-xs font-bold text-white">Not tracked</span>
              </button>

              {getTrackableReleases(playlistArtist).map((release) => {
                const selected = playlistArtist?.tracked_release_id === release.id;
                return (
                  <button
                    key={release.id}
                    type="button"
                    disabled={!!trackingArtistId}
                    onClick={async () => {
                      if (playlistArtist && await handleTrackRelease(playlistArtist, release.id)) setPlaylistArtist(null);
                    }}
                    className={`group/release w-36 shrink-0 snap-start rounded-2xl border p-2 text-left transition-all disabled:opacity-50 ${
                      selected ? "border-primary bg-primary/10 ring-2 ring-primary/30" : "border-border/60 bg-background/50 hover:border-primary/60"
                    }`}
                  >
                    <div className="relative aspect-square overflow-hidden rounded-xl bg-muted/50">
                      <div className="flex h-full w-full items-center justify-center"><Disc className="h-8 w-8 text-muted-foreground" /></div>
                      {release.cover_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={release.cover_url} alt={release.title} className="absolute inset-0 h-full w-full object-cover transition-transform group-hover/release:scale-105" onError={(event) => { event.currentTarget.style.display = "none"; }} />
                      ) : null}
                      {selected && <CheckCircle2 className="absolute right-2 top-2 h-5 w-5 fill-primary text-primary-foreground" />}
                    </div>
                    <div className="mt-2 line-clamp-2 min-h-8 text-xs font-bold text-white">{release.title}</div>
                    <div className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">{release.type} · {release.year}</div>
                  </button>
                );
              })}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* ═══════ Delete Confirmation Alert Dialog ═══════ */}
      {mounted && (
        <AlertDialog
          open={!!deletingArtist}
          onOpenChange={(open) => {
            if (!open) setDeletingArtist(null);
          }}
        >
          <AlertDialogContent className="border-border/70 bg-card/95 backdrop-blur-2xl sm:max-w-md">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-lg font-bold text-white flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-red-500/15 text-red-400 border border-red-500/30 shrink-0">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                Remove Artist?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-muted-foreground text-sm pt-2">
                Are you sure you want to remove{" "}
                <strong className="text-white font-bold">{deletingArtist?.name}</strong> from your music tracker list? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="pt-4 gap-2">
              <AlertDialogCancel disabled={isDeleting} className="border-border/70">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={confirmDelete}
                disabled={isDeleting}
                className="bg-red-600 hover:bg-red-700 text-white font-semibold gap-2"
              >
                {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                {isDeleting ? "Removing..." : "Remove Artist"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
