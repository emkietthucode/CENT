"use client";

import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Music,
  Search,
  CheckCircle2,
  Clock,
  CircleDashed,
  Plus,
  Trash2,
  Disc,
  LayoutGrid,
  List,
  ChevronDown,
  RefreshCw,
  ExternalLink,
  Loader2,
  Sparkles,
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

// ─── Spotify search result shape (from /api/music/search) ────────────────────
interface SpotifySearchResult {
  spotify_artist_id: string;
  artist_name: string;
  image_url: string | null;
  spotify_url: string | null;
  genres: string[];
  follower_count: number;
  popularity: number;
}

interface MusicClientProps {
  initialArtists: MusicArtist[];
  initialLoadError?: string;
}

const MUSIC_TYPES: MusicArtistType[] = ["KPOP", "USUK", "VPOP", "RAP", "JPOP"];

export function MusicClient({ initialArtists, initialLoadError }: MusicClientProps) {
  const [mounted, setMounted] = useState(false);
  const [artists, setArtists] = useState<MusicArtist[]>(initialArtists);
  const [loadError, setLoadError] = useState(initialLoadError ?? null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | MusicArtistType>("all");
  const [viewMode, setViewMode] = useState<"table" | "grid">("table");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [syncingArtistId, setSyncingArtistId] = useState<string | null>(null);
  const [trackingArtistId, setTrackingArtistId] = useState<string | null>(null);
  const [playlistArtist, setPlaylistArtist] = useState<MusicArtist | null>(null);

  // Add artist modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [spotifyQuery, setSpotifyQuery] = useState("");
  const [spotifyResults, setSpotifyResults] = useState<SpotifySearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [newArtistType, setNewArtistType] = useState<MusicArtistType>("VPOP");
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Delete confirmation dialog state
  const [deletingArtist, setDeletingArtist] = useState<{ id: string; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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
    setSyncMessage(null);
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
    setLoadError(null);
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
        setLoadError(json.error || "Unable to update Track Playlist.");
        return false;
      }
      setArtists((prev) =>
        prev.map((item) =>
          item.id === artist.id ? { ...json.data, releases: item.releases } : item
        )
      );
      setSyncMessage(
        releaseId === "none"
          ? `Cleared Track Playlist for ${artist.artist_name}.`
          : `Saved Track Playlist for ${artist.artist_name}.`
      );
      return true;
    } catch (err) {
      console.error("Failed to update tracked release:", err);
      setLoadError("Unable to update Track Playlist.");
      return false;
    } finally {
      setTrackingArtistId(null);
    }
  };

  const renderTrackPlaylistButton = (artist: MusicArtist, compact = false) => {
    const releases: ArtistRelease[] = artist.releases ?? [];
    const selectedRelease = releases.find((release) => release.id === artist.tracked_release_id);
    return (
      <button
        type="button"
        aria-label={`Choose Track Playlist for ${artist.artist_name}`}
        disabled={trackingArtistId === artist.id || releases.length === 0}
        onClick={() => setPlaylistArtist(artist)}
        className={`flex w-full items-center gap-3 rounded-xl border border-border/70 bg-background/70 text-left text-white transition-all hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-not-allowed disabled:opacity-50 ${
          compact ? "p-2" : "p-2.5"
        }`}
      >
        <div className={`${compact ? "h-9 w-9" : "h-11 w-11"} shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted/50`}>
          {selectedRelease?.cover_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={selectedRelease.cover_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center"><Disc className="h-4 w-4 text-muted-foreground" /></div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-bold">
            {selectedRelease?.title ?? (releases.length === 0 ? "Sync releases first" : "Choose a release")}
          </div>
          <div className="mt-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
            {selectedRelease ? `${selectedRelease.type} · ${selectedRelease.year}` : `${releases.length} releases`}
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
      if (json.success) {
        setArtists((prev) => prev.filter((item) => item.id !== deletingArtist.id));
      }
    } catch (err) {
      console.error("Failed to delete artist:", err);
    } finally {
      setIsDeleting(false);
      setDeletingArtist(null);
    }
  };

  // ─── Sync Latest Release (single artist) ──────────────────────────────────────

  const handleSyncOne = async (id: string) => {
    setSyncingArtistId(id);
    setLoadError(null);
    setSyncMessage(null);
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
        setSyncMessage(`Synced ${json.data.artist_name} from Spotify (${releaseCount} releases).`);
      } else {
        setSyncMessage(null);
        setLoadError(json.error || "Unable to sync Spotify releases. Please try again.");
      }
    } catch (err) {
      console.error("Failed to sync artist:", err);
      setSyncMessage(null);
      setLoadError("Unable to sync Spotify releases. Please try again.");
    } finally {
      setSyncingArtistId(null);
    }
  };

  // ─── Sync All Artists ─────────────────────────────────────────────────────────

  const handleSyncAll = async () => {
    setIsSyncingAll(true);
    setLoadError(null);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/music/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setArtists((prev) => {
          const updatedMap = new Map<string, MusicArtist>(
            json.data.map((a: MusicArtist) => [a.id, a])
          );
          return prev.map((item) => updatedMap.get(item.id) ?? item);
        });
        const failed = typeof json.failed === "number" ? json.failed : 0;
        const failedText = failed > 0 ? `, ${failed} failed` : "";
        setSyncMessage(`Synced ${json.synced ?? json.data.length}/${json.total ?? json.data.length} artists from Spotify${failedText}.`);
      } else {
        setSyncMessage(null);
        setLoadError(json.error || "Unable to sync Spotify releases. Please try again.");
      }
    } catch (err) {
      console.error("Failed to sync all:", err);
      setSyncMessage(null);
      setLoadError("Unable to sync Spotify releases. Please try again.");
    } finally {
      setIsSyncingAll(false);
    }
  };

  // ─── Spotify Search (debounced) ───────────────────────────────────────────────

  const handleSpotifySearch = useCallback((query: string) => {
    setSpotifyQuery(query);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    if (!query.trim()) {
      setSpotifyResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/music/search?q=${encodeURIComponent(query.trim())}`);
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          setSpotifyResults(json.data);
        }
      } catch (err) {
        console.error("Spotify search error:", err);
      } finally {
        setIsSearching(false);
      }
    }, 400);
  }, []);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  // ─── Add Artist from Spotify result ───────────────────────────────────────────

  const handleAddFromSpotify = async (result: SpotifySearchResult) => {
    const alreadyFollowed = artists.some(
      (a) => a.spotify_artist_id === result.spotify_artist_id
    );
    if (alreadyFollowed) return;

    setAddingId(result.spotify_artist_id);
    try {
      const payload = {
        spotify_artist_id: result.spotify_artist_id,
        artist_name: result.artist_name,
        image_url: result.image_url,
        spotify_url: result.spotify_url,
        genres: result.genres,
        follower_count: result.follower_count,
        popularity: result.popularity,
        country: newArtistType,
      };

      const res = await fetch("/api/music/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (json.success && json.data) {
        setArtists((prev) => [...prev, json.data]);
      }
    } catch (err) {
      console.error("Failed to add artist:", err);
    } finally {
      setAddingId(null);
    }
  };

  // ─── Format helpers ───────────────────────────────────────────────────────────

  const formatFollowers = (count: number | null) => {
    if (!count) return null;
    if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
    if (count >= 1_000) return `${(count / 1_000).toFixed(0)}K`;
    return String(count);
  };

  return (
    <div className="space-y-8 pb-16">
      {/* ═══════ Top Banner Header ═══════ */}
      <div className="relative overflow-hidden rounded-2xl border border-border/60 bg-card/60 p-6 md:p-8 backdrop-blur-xl shadow-2xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 h-64 w-64 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
              <Disc className="h-3.5 w-3.5 animate-spin-slow" />
              Music Library & Artist Tracker
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white md:text-4xl">
              Artists & Release Tracker
            </h1>
            <p className="max-w-xl text-sm text-muted-foreground">
              Monitor listening progress, track latest releases, singles, EPs, and discography updates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={handleRefresh}
              disabled={isRefreshing}
              variant="outline"
              size="sm"
              className="gap-2 border-border/80 bg-background/50 hover:bg-card"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
              Refresh
            </Button>

            <Button
              onClick={handleSyncAll}
              disabled={isSyncingAll}
              variant="outline"
              size="sm"
              className="gap-2 border-emerald-500/40 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 hover:text-emerald-300"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncingAll ? "animate-spin" : ""}`} />
              {isSyncingAll ? "Syncing..." : "Sync All Releases"}
            </Button>

            <Button
              onClick={() => {
                setIsAddModalOpen(true);
                setSpotifyQuery("");
                setSpotifyResults([]);
                setNewArtistType("VPOP");
              }}
              size="sm"
              className="gap-2 bg-primary font-semibold text-primary-foreground hover:brightness-110 shadow-lg shadow-primary/20"
            >
              <Plus className="h-4 w-4" />
              Add Artist
            </Button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          <div className="rounded-xl border border-border/50 bg-background/60 p-4 shadow-sm backdrop-blur-md">
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Total Artists</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black text-white">{stats.total}</span>
              <span className="text-xs text-muted-foreground">tracked</span>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 shadow-sm backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-400 uppercase tracking-wider">Completed</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black text-emerald-400">{stats.done}</span>
              <span className="text-xs text-emerald-400/80">({stats.percentDone}%)</span>
            </div>
          </div>

          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 shadow-sm backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-amber-400 uppercase tracking-wider">In Progress</span>
              <Clock className="h-4 w-4 text-amber-400" />
            </div>
            <div className="mt-1">
              <span className="text-2xl font-black text-amber-400">{stats.inProgress}</span>
            </div>
          </div>

          <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4 shadow-sm backdrop-blur-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-blue-400 uppercase tracking-wider">To Do</span>
              <CircleDashed className="h-4 w-4 text-blue-400" />
            </div>
            <div className="mt-1">
              <span className="text-2xl font-black text-blue-400">{stats.toDo}</span>
            </div>
          </div>

          <div className="col-span-2 sm:col-span-4 lg:col-span-1 rounded-xl border border-border/50 bg-background/60 p-4 shadow-sm backdrop-blur-md flex flex-col justify-center">
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Completion</div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-border/60">
              <div
                className="h-full bg-emerald-500 transition-all duration-500"
                style={{ width: `${stats.percentDone}%` }}
              />
            </div>
            <div className="mt-1 text-right text-[11px] font-mono text-muted-foreground">{stats.percentDone}%</div>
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

      {syncMessage && !loadError && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300">
          {syncMessage}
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
          {/* Artist Type Filter */}
          <label className="flex items-center gap-2 rounded-lg border border-border/70 bg-card/60 px-2.5 py-1.5 text-xs font-semibold text-muted-foreground">
            <span>Type</span>
            <select
              aria-label="Filter by artist type"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as "all" | MusicArtistType)}
              className="cursor-pointer bg-transparent font-bold text-white outline-none"
            >
              <option value="all" className="bg-card">All Types</option>
              {MUSIC_TYPES.map((type) => <option key={type} value={type} className="bg-card">{type}</option>)}
            </select>
          </label>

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

          {/* View Mode Toggle */}
          <div className="flex items-center rounded-lg border border-border/70 bg-card/60 p-1">
            <button
              onClick={() => setViewMode("table")}
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === "table" ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-white"
              }`}
              title="Table View"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              onClick={() => setViewMode("grid")}
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === "grid" ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-white"
              }`}
              title="Grid View"
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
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
            onClick={() => {
              setNewArtistType("VPOP");
              setIsAddModalOpen(true);
            }}
            size="sm"
            className="mt-4 gap-2 bg-primary text-primary-foreground"
          >
            <Plus className="h-4 w-4" /> Add Artist
          </Button>
        </div>
      ) : viewMode === "table" ? (
        /* ─── Table View ─── */
        <div className="overflow-hidden rounded-2xl border border-border/60 bg-card/50 shadow-xl backdrop-blur-xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] table-fixed text-left text-sm select-none">
              <colgroup>
                <col className="w-[5%]" />
                <col className="w-[23%]" />
                <col className="w-[14%]" />
                <col className="w-[30%]" />
                <col className="w-[20%]" />
                <col className="w-[8%]" />
              </colgroup>
              <thead className="border-b border-border/70 bg-muted/40 text-xs uppercase font-bold text-muted-foreground tracking-wider">
                <tr>
                  <th className="px-4 py-4">#</th>
                  <th className="px-4 py-4">Artist</th>
                  <th className="px-4 py-4">Status</th>
                  <th className="px-4 py-4">Track Playlist</th>
                  <th className="px-4 py-4">Latest Release</th>
                  <th className="px-4 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {filteredArtists.map((artist, idx) => (
                  <tr
                    key={artist.id}
                    className="group h-[88px] hover:bg-muted/20 transition-colors duration-150"
                  >
                    {/* # */}
                    <td className="px-4 py-4 text-xs font-mono text-muted-foreground/70">
                      {idx + 1}
                    </td>

                    {/* Artist */}
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted/60 overflow-hidden font-bold text-white shadow-inner">
                          {artist.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={artist.image_url}
                              alt={artist.artist_name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span>{artist.artist_name.charAt(0)}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-white text-[15px] group-hover:text-primary transition-colors flex items-center gap-2">
                            <Link href={`/music/${artist.id}`} className="truncate">{artist.artist_name}</Link>
                            {artist.spotify_url && (
                              <a
                                href={artist.spotify_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-muted-foreground/60 hover:text-[#1DB954] transition-colors shrink-0"
                                title="Open on Spotify"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            {artist.genres && artist.genres.length > 0 && (
                              <span className="truncate max-w-[180px]">
                                {artist.genres.slice(0, 2).join(", ")}
                              </span>
                            )}
                            {artist.follower_count ? (
                              <>
                                {artist.genres && artist.genres.length > 0 && <span className="text-border/80">•</span>}
                                <span>{formatFollowers(artist.follower_count)} followers</span>
                              </>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="px-4 py-4">
                      {renderStatusBadge(artist.status)}
                    </td>

                    {/* Track Playlist — choices come from artist_releases */}
                    <td className="px-4 py-4">
                      {renderTrackPlaylistButton(artist, true)}
                    </td>

                    {/* Latest Release */}
                    <td className="min-w-0 px-4 py-4">
                      {artist.latest_release_title ? (
                        <div className="space-y-0.5">
                          <div className="truncate font-semibold text-xs text-emerald-300" title={artist.latest_release_title}>
                            {artist.latest_release_title}
                          </div>
                          <div className="flex items-center gap-1.5">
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
                    <td className="px-4 py-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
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
      ) : (
        /* ─── Grid Card View ─── */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredArtists.map((artist) => (
            <div
              key={artist.id}
              className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border/60 bg-card/60 p-5 shadow-lg backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-primary/50 hover:shadow-primary/10"
            >
              <div className="space-y-4">
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-border/70 bg-muted/60 overflow-hidden font-bold text-white shadow-inner">
                      {artist.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={artist.image_url}
                          alt={artist.artist_name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="text-lg">{artist.artist_name.charAt(0)}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-white text-base group-hover:text-primary transition-colors truncate">
                        {artist.artist_name}
                      </h4>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        {artist.genres && artist.genres.length > 0 && (
                          <span className="truncate max-w-[140px]">
                            {artist.genres.slice(0, 2).join(", ")}
                          </span>
                        )}
                        {artist.follower_count ? (
                          <>
                            {artist.genres && artist.genres.length > 0 && <span>•</span>}
                            <span>{formatFollowers(artist.follower_count)}</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleSyncOne(artist.id)}
                      disabled={syncingArtistId === artist.id}
                      className="rounded-lg p-1.5 text-muted-foreground/60 opacity-0 group-hover:opacity-100 hover:bg-emerald-500/10 hover:text-emerald-400 transition-all disabled:opacity-50"
                      title="Fetch / Refresh Latest Release"
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${syncingArtistId === artist.id ? "animate-spin text-emerald-400" : ""}`}
                      />
                    </button>
                    <button
                      onClick={() => promptDelete(artist.id, artist.artist_name)}
                      className="rounded-lg p-1.5 text-muted-foreground/60 opacity-0 group-hover:opacity-100 hover:bg-red-500/10 hover:text-red-400 transition-all"
                      title="Remove artist"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Releases info block */}
                <div className="space-y-2">
                  {/* Track Playlist */}
                  <div className="rounded-xl border border-border/40 bg-background/50 p-3">
                    <div className="text-[10px] uppercase font-bold text-muted-foreground/70 tracking-wider mb-1">
                      Track Playlist
                    </div>
                    {renderTrackPlaylistButton(artist)}
                  </div>

                  {/* Latest Release */}
                  <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/5 p-3">
                    <div className="text-[10px] uppercase font-bold text-emerald-400/70 tracking-wider mb-1 flex items-center gap-1">
                      <Sparkles className="h-3 w-3" />
                      Latest Release
                    </div>
                    {artist.latest_release_title ? (
                      <div>
                        <div className="text-xs font-bold text-emerald-300 truncate">{artist.latest_release_title}</div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {artist.latest_release_type && (
                            <Badge variant="secondary" className="text-[9px] font-bold uppercase px-1.5 py-0 bg-emerald-500/15 text-emerald-400 border-none">
                              {artist.latest_release_type}
                            </Badge>
                          )}
                          {artist.latest_release_year && (
                            <span className="text-[10px] font-mono text-muted-foreground">{artist.latest_release_year}</span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs italic text-muted-foreground/40">—</div>
                    )}
                  </div>
                </div>
              </div>

              {/* Automatic Status */}
              <div className="mt-4 flex items-center justify-between border-t border-border/40 pt-3">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  <div>Status</div>
                </div>
                {renderStatusBadge(artist.status)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ═══════ Add Artist Modal — Spotify Search ═══════ */}
      {mounted && (
        <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
          <DialogContent className="sm:max-w-lg border-border/70 bg-card/95 backdrop-blur-2xl max-h-[80vh] overflow-hidden flex flex-col">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold text-white flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-primary" />
                Add Artist
              </DialogTitle>
              <DialogDescription>
                Search Spotify and add an artist to your private music tracker.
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
              <p className="text-[11px] text-muted-foreground">VPOP is selected by default. You can change it later.</p>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                type="text"
                autoFocus
                placeholder="Search Spotify for an artist..."
                value={spotifyQuery}
                onChange={(e) => handleSpotifySearch(e.target.value)}
                className="pl-9 pr-9 h-11 border-border/70 bg-background/60 focus-visible:ring-primary text-base"
              />
              {spotifyQuery && (
                <button
                  onClick={() => {
                    setSpotifyQuery("");
                    setSpotifyResults([]);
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
                  <span className="ml-2 text-sm text-muted-foreground">Searching Spotify...</span>
                </div>
              )}

              {!isSearching && spotifyQuery && spotifyResults.length === 0 && (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <Music className="h-8 w-8 text-muted-foreground/40 mb-2" />
                  <p className="text-sm text-muted-foreground">No artists found for &quot;{spotifyQuery}&quot;</p>
                </div>
              )}

              {!isSearching && spotifyResults.length > 0 && (
                <div className="space-y-2 py-2">
                  {spotifyResults.map((result) => {
                    const alreadyFollowed = artists.some(
                      (a) => a.spotify_artist_id === result.spotify_artist_id
                    );
                    const isAdding = addingId === result.spotify_artist_id;

                    return (
                      <div
                        key={result.spotify_artist_id}
                        className="flex items-center gap-3 rounded-xl border border-border/50 bg-background/40 p-3 hover:border-primary/40 hover:bg-muted/20 transition-all"
                      >
                        {/* Avatar */}
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border/60 bg-muted/50 overflow-hidden">
                          {result.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={result.image_url}
                              alt={result.artist_name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Music className="h-5 w-5 text-muted-foreground/60" />
                          )}
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <div className="font-bold text-white text-sm truncate">
                            {result.artist_name}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            {result.genres.length > 0 && (
                              <span className="truncate max-w-[160px]">
                                {result.genres.slice(0, 2).join(", ")}
                              </span>
                            )}
                            {result.follower_count > 0 && (
                              <>
                                {result.genres.length > 0 && <span className="text-border/80">•</span>}
                                <span>{formatFollowers(result.follower_count)}</span>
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
                            onClick={() => handleAddFromSpotify(result)}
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

              {!spotifyQuery && (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <Search className="h-8 w-8 text-muted-foreground/30 mb-2" />
                  <p className="text-sm text-muted-foreground">
                    Type an artist name to search Spotify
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
                      {release.cover_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={release.cover_url} alt={release.title} className="h-full w-full object-cover transition-transform group-hover/release:scale-105" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center"><Disc className="h-8 w-8 text-muted-foreground" /></div>
                      )}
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
