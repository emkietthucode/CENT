"use client";

import { useState, useMemo, useCallback, useRef, useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Music,
  Search,
  Building2,
  CheckCircle2,
  ListMusic,
  Plus,
  Trash2,
  Disc,
  ChevronDown,
  RefreshCw,
  Loader2,
  Star,
  Tag,
  X,
  UserPlus,
  AlertTriangle,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Bell,
} from "lucide-react";
import type { ArtistRelease, MusicArtist, MusicArtistType, MusicStatus } from "@/types";
import { getArtistBadgeStyle, PRESET_ARTIST_BADGES, sortArtistBadges } from "@/components/music-badges";
import { KPOP_AGENCY_PRESETS } from "@/components/music-agencies";
import { MusicAgencyLogo } from "@/components/music-agency-logo";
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
  itunes_artist_id?: string;
  source?: "deezer" | "itunes" | "musicbrainz";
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

const MUSIC_TYPES: MusicArtistType[] = ["KPOP", "USUK", "VPOP", "JPOP"];
const subscribeToClient = () => () => {};

export function MusicClient({ initialArtists, initialLoadError }: MusicClientProps) {
  const mounted = useSyncExternalStore(subscribeToClient, () => true, () => false);
  const [artists, setArtists] = useState<MusicArtist[]>(initialArtists);
  const [loadError, setLoadError] = useState(initialLoadError ?? null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | MusicArtistType>("all");
  const [badgeFilter, setBadgeFilter] = useState<string>("all");
  const [agencyFilter, setAgencyFilter] = useState<string>("all");
  const [sortField, setSortField] = useState<"artist" | "status" | "latest_release">("artist");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [notifTypeFilter, setNotifTypeFilter] = useState<"all" | MusicArtistType>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [syncingArtistId, setSyncingArtistId] = useState<string | null>(null);
  const [starringArtistId, setStarringArtistId] = useState<string | null>(null);
  const [trackingArtistId, setTrackingArtistId] = useState<string | null>(null);
  const [playlistArtist, setPlaylistArtist] = useState<MusicArtist | null>(null);
  const [loadingPlaylistId, setLoadingPlaylistId] = useState<string | null>(null);
  const [badgeEditorArtist, setBadgeEditorArtist] = useState<MusicArtist | null>(null);
  const [isUpdatingBadges, setIsUpdatingBadges] = useState(false);
  const [customBadgeInput, setCustomBadgeInput] = useState("");
  const [agencyEditorArtist, setAgencyEditorArtist] = useState<MusicArtist | null>(null);
  const [isUpdatingAgency, setIsUpdatingAgency] = useState(false);
  const [customAgencyInput, setCustomAgencyInput] = useState("");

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

  // ─── Available badges for quick filtering ─────────────────────────────────────
  const availableBadges = useMemo(() => {
    const seen = new Map<string, string>();
    for (const artist of artists) {
      for (const badge of artist.badges ?? []) {
        const key = badge.toLowerCase();
        if (!seen.has(key)) seen.set(key, badge);
      }
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  }, [artists]);

  const showKpopAgencyCol = typeFilter === "KPOP";

  const availableAgencies = useMemo(() => {
    const seen = new Map<string, string>();
    for (const artist of artists) {
      if (artist.country !== "KPOP" || !artist.agency) continue;
      const key = artist.agency.toLowerCase();
      if (!seen.has(key)) seen.set(key, artist.agency);
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  }, [artists]);

  // ─── Recent releases helper (last 14 days) ────────────────────────────────────
  const RECENT_DAYS_WINDOW = 14;
  const getReleaseAgeDays = useCallback((dateStr: string | null | undefined): number | null => {
    if (!mounted || !dateStr) return null;
    const normalized = /^\d{4}$/.test(dateStr)
      ? `${dateStr}-01-01`
      : /^\d{4}-\d{2}$/.test(dateStr)
        ? `${dateStr}-01`
        : dateStr;
    const ms = Date.parse(`${normalized}T00:00:00Z`);
    if (!Number.isFinite(ms)) return null;
    const diffDays = Math.floor((Date.now() - ms) / 86_400_000);
    return diffDays;
  }, [mounted]);

  const recentReleases = useMemo(() => {
    if (!mounted) return [];
    return artists
      .map((artist) => ({
        artist,
        ageDays: getReleaseAgeDays(artist.latest_release_date),
      }))
      .filter((entry): entry is { artist: MusicArtist; ageDays: number } =>
        entry.ageDays !== null
        && entry.ageDays >= -1
        && entry.ageDays <= RECENT_DAYS_WINDOW
        && Boolean(entry.artist.latest_release_title)
      )
      .sort((a, b) => {
        const da = a.artist.latest_release_date ?? "";
        const db = b.artist.latest_release_date ?? "";
        if (db !== da) return db.localeCompare(da);
        return a.artist.artist_name.localeCompare(b.artist.artist_name, undefined, { sensitivity: "base" });
      });
  }, [artists, mounted, getReleaseAgeDays]);

  const filteredRecentReleases = useMemo(() => {
    if (notifTypeFilter === "all") return recentReleases;
    return recentReleases.filter((entry) => entry.artist.country === notifTypeFilter);
  }, [recentReleases, notifTypeFilter]);

  // ─── Filter & Sort logic ──────────────────────────────────────────────────────
  const handleSort = (field: "artist" | "status" | "latest_release") => {
    if (sortField === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir(field === "latest_release" ? "desc" : "asc");
    }
  };

  const filteredArtists = useMemo(() => {
    const statusRank: Record<MusicStatus, number> = {
      in_progress: 0,
      to_do: 1,
      done: 2,
    };
    const filtered = artists.filter((artist) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        artist.artist_name.toLowerCase().includes(q) ||
        (artist.tracked_release_title?.toLowerCase().includes(q)) ||
        (artist.latest_release_title?.toLowerCase().includes(q)) ||
        (artist.agency?.toLowerCase().includes(q)) ||
        (artist.badges?.some((badge) => badge.toLowerCase().includes(q)));

      const matchesStatus =
        statusFilter === "all" || artist.status === statusFilter;
      const matchesType = typeFilter === "all" || artist.country === typeFilter;
      const matchesBadge =
        badgeFilter === "all" ||
        (artist.badges ?? []).some((badge) => badge.toLowerCase() === badgeFilter.toLowerCase());
      const matchesAgency =
        !showKpopAgencyCol ||
        agencyFilter === "all" ||
        (artist.agency ?? "").toLowerCase() === agencyFilter.toLowerCase();

      return matchesSearch && matchesStatus && matchesType && matchesBadge && matchesAgency;
    });

    const dir = sortDir === "asc" ? 1 : -1;
    const sortableReleaseDate = (artist: MusicArtist) => {
      const raw = artist.latest_release_date;
      if (!raw) return artist.latest_release_year ? `${artist.latest_release_year}-01-01` : "0000-00-00";
      if (/^\d{4}$/.test(raw)) return `${raw}-01-01`;
      if (/^\d{4}-\d{2}$/.test(raw)) return `${raw}-01`;
      return raw;
    };
    return [...filtered].sort((a, b) => {
      if (sortField === "status") {
        const diff = (statusRank[a.status] - statusRank[b.status]) * dir;
        if (diff !== 0) return diff;
        return a.artist_name.localeCompare(b.artist_name, undefined, { sensitivity: "base" });
      }
      if (sortField === "latest_release") {
        const diff = sortableReleaseDate(a).localeCompare(sortableReleaseDate(b)) * dir;
        if (diff !== 0) return diff;
        return a.artist_name.localeCompare(b.artist_name, undefined, { sensitivity: "base" });
      }
      return a.artist_name.localeCompare(b.artist_name, undefined, { sensitivity: "base" }) * dir;
    });
  }, [artists, searchQuery, statusFilter, typeFilter, badgeFilter, agencyFilter, showKpopAgencyCol, sortField, sortDir]);

  // ─── Statistics ───────────────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const scoped = typeFilter === "all"
      ? artists
      : artists.filter((a) => a.country === typeFilter);
    const total = scoped.length;
    const done = scoped.filter((a) => a.status === "done").length;
    const inProgress = scoped.filter((a) => a.status === "in_progress").length;
    const toDo = scoped.filter((a) => a.status === "to_do").length;
    const percentDone = total > 0 ? Math.round((done / total) * 100) : 0;
    const byType: Record<MusicArtistType, number> = {
      KPOP: 0,
      USUK: 0,
      VPOP: 0,
      JPOP: 0,
    };
    for (const artist of artists) {
      byType[artist.country] = (byType[artist.country] ?? 0) + 1;
    }
    return { total, done, inProgress, toDo, percentDone, byType };
  }, [artists, typeFilter]);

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

  const saveArtistBadges = async (artist: MusicArtist, nextBadges: string[]) => {
    setIsUpdatingBadges(true);
    try {
      const res = await fetch("/api/music/follow", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: artist.id, badges: nextBadges }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Unable to update badges. Make sure supabase-music-badges.sql has been run.");
        return;
      }
      const savedBadges = Array.isArray(json.data.badges) ? json.data.badges : nextBadges;
      setArtists((prev) =>
        prev.map((item) => (item.id === artist.id ? { ...item, badges: savedBadges } : item))
      );
      setBadgeEditorArtist((prev) => (prev && prev.id === artist.id ? { ...prev, badges: savedBadges } : prev));
    } catch (err) {
      console.error("Failed to update badges:", err);
      toast.error("Unable to update badges.");
    } finally {
      setIsUpdatingBadges(false);
    }
  };

  const handleToggleArtistBadge = (artist: MusicArtist, badge: string) => {
    const current = artist.badges ?? [];
    const exists = current.some((b) => b.toLowerCase() === badge.toLowerCase());
    const next = exists
      ? current.filter((b) => b.toLowerCase() !== badge.toLowerCase())
      : [...current, badge].slice(0, 10);
    void saveArtistBadges(artist, next);
  };

  const handleAddCustomArtistBadge = () => {
    if (!badgeEditorArtist) return;
    const cleaned = customBadgeInput.trim();
    if (!cleaned) return;
    const current = badgeEditorArtist.badges ?? [];
    if (current.some((b) => b.toLowerCase() === cleaned.toLowerCase())) {
      setCustomBadgeInput("");
      return;
    }
    setCustomBadgeInput("");
    void saveArtistBadges(badgeEditorArtist, [...current, cleaned].slice(0, 10));
  };

  const saveArtistAgency = async (artist: MusicArtist, nextAgency: string | null) => {
    setIsUpdatingAgency(true);
    try {
      const res = await fetch("/api/music/follow", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: artist.id, agency: nextAgency }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Unable to update agency. Make sure supabase-music-agency.sql has been run.");
        return;
      }
      const savedAgency = typeof json.data.agency === "string" && json.data.agency.trim() ? json.data.agency.trim() : null;
      setArtists((prev) =>
        prev.map((item) => (item.id === artist.id ? { ...item, agency: savedAgency } : item))
      );
      setAgencyEditorArtist(null);
      toast.success(
        savedAgency
          ? `Set ${artist.artist_name} agency to ${savedAgency}.`
          : `Cleared agency for ${artist.artist_name}.`
      );
    } catch (err) {
      console.error("Failed to update agency:", err);
      toast.error("Unable to update agency.");
    } finally {
      setIsUpdatingAgency(false);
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
          : json.source === "itunes"
            ? "Apple Music"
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

  const handleCatalogSearch = useCallback((query: string, typeOverride?: MusicArtistType) => {
    const activeType = typeOverride ?? newArtistType;
    const version = ++searchVersionRef.current;
    setCatalogQuery(query);
    setCatalogError(null);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    if (query.trim().length < 2) {
      setCatalogResults([]);
      setIsSearching(false);
      return;
    }

    const providerKey = activeType === "VPOP" ? "itunes-vn" : "deezer";
    setIsSearching(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const cacheKey = `cent:music-search:v4:${providerKey}:${query.trim().toLocaleLowerCase()}`;
        try {
          const cached = JSON.parse(sessionStorage.getItem(cacheKey) ?? "null");
          if (cached && cached.expiresAt > Date.now() && Array.isArray(cached.data)) {
            if (version === searchVersionRef.current) setCatalogResults(cached.data);
            return;
          }
        } catch { /* Storage may be unavailable; network search still works. */ }
        const res = await fetch(`/api/music/search?q=${encodeURIComponent(query.trim())}&type=${encodeURIComponent(activeType)}`);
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
  }, [newArtistType]);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  // ─── Add Artist from catalog result ──────────────────────────────────────────

  const getCatalogResultKey = (result: CatalogSearchResult) =>
    result.itunes_artist_id
      ? `itunes:${result.itunes_artist_id}`
      : result.deezer_artist_id
        ? `dz:${result.deezer_artist_id}`
        : `mb:${result.musicbrainz_artist_id ?? result.artist_name}`;

  const isCatalogResultFollowed = (result: CatalogSearchResult) =>
    artists.some((a) =>
      (result.itunes_artist_id && a.spotify_artist_id === `itunes_${result.itunes_artist_id}`)
      || (result.deezer_artist_id && a.spotify_artist_id === `dz_${result.deezer_artist_id}`)
      || (result.musicbrainz_artist_id && a.musicbrainz_artist_id === result.musicbrainz_artist_id)
    );

  const handleAddFromCatalog = async (result: CatalogSearchResult) => {
    if (isCatalogResultFollowed(result)) return;

    const resultKey = getCatalogResultKey(result);
    setAddingId(resultKey);
    setCatalogError(null);
    try {
      const payload = result.itunes_artist_id
        ? {
            itunes_artist_id: result.itunes_artist_id,
            artist_name: result.artist_name,
            image_url: result.image_url,
            genres: result.genres,
            country: newArtistType,
          }
        : result.deezer_artist_id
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
            <button
              type="button"
              onClick={() => {
                setNotifTypeFilter("all");
                setIsNotifOpen(true);
              }}
              aria-label="New releases in the last 14 days"
              title="Phát hành mới trong 14 ngày gần nhất"
              className="relative inline-flex h-8 items-center gap-1.5 rounded-md border border-border/80 bg-background/50 px-2.5 text-xs font-semibold text-white transition-colors hover:border-emerald-500/50 hover:bg-emerald-500/10 hover:text-emerald-300"
            >
              <Bell className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New</span>
              {recentReleases.length > 0 && (
                <span className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-black leading-none text-zinc-950">
                  {recentReleases.length}
                </span>
              )}
            </button>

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
              <span>{typeFilter === "all" ? "Total" : `${typeFilter} Total`}</span>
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

        {/* Summary Breakdown by Artist Type */}
        <div className="relative z-10 mt-3 flex flex-wrap items-center gap-2 border-t border-border/35 pt-3 text-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
            By Type:
          </span>
          {MUSIC_TYPES.map((type) => {
            const count = stats.byType[type] ?? 0;
            const active = typeFilter === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setTypeFilter(active ? "all" : type)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 transition-colors ${
                  active
                    ? "border-primary/60 bg-primary/15 text-primary"
                    : "border-border/50 bg-background/40 text-muted-foreground hover:border-border hover:text-white"
                }`}
              >
                <span className="font-semibold">{type}</span>
                <span className="font-mono font-bold text-white">{count}</span>
              </button>
            );
          })}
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
            placeholder="Search artist, release, or badge (e.g. GEN4, Active)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-10 border-border/70 bg-card/70 focus-visible:ring-primary"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Agency Filter (KPOP only, shown when agencies exist) */}
          {showKpopAgencyCol && availableAgencies.length > 0 && (
            <label className="flex items-center gap-2 rounded-lg border border-border/70 bg-card/60 px-2.5 py-1.5 text-xs font-semibold text-muted-foreground">
              <span>Agency</span>
              <select
                aria-label="Filter by KPOP agency"
                value={agencyFilter}
                onChange={(event) => setAgencyFilter(event.target.value)}
                className="cursor-pointer bg-transparent font-bold text-white outline-none"
              >
                <option value="all" className="bg-card">All</option>
                {availableAgencies.map((agency) => (
                  <option key={agency} value={agency} className="bg-card">
                    {agency}
                  </option>
                ))}
              </select>
            </label>
          )}

          {/* Badge Filter (shown when badges exist) */}
          {availableBadges.length > 0 && (
            <label className="flex items-center gap-2 rounded-lg border border-border/70 bg-card/60 px-2.5 py-1.5 text-xs font-semibold text-muted-foreground">
              <span>Badge</span>
              <select
                aria-label="Filter by badge"
                value={badgeFilter}
                onChange={(event) => setBadgeFilter(event.target.value)}
                className="cursor-pointer bg-transparent font-bold text-white outline-none"
              >
                <option value="all" className="bg-card">All</option>
                {availableBadges.map((badge) => (
                  <option key={badge} value={badge} className="bg-card">
                    {badge}
                  </option>
                ))}
              </select>
            </label>
          )}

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
                <col className={showKpopAgencyCol ? "w-[22%]" : "w-[24%]"} />
                {showKpopAgencyCol && <col className="w-[12%]" />}
                <col className={showKpopAgencyCol ? "w-[11%]" : "w-[13%]"} />
                <col className={showKpopAgencyCol ? "w-[23%]" : "w-[27%]"} />
                <col className={showKpopAgencyCol ? "w-[17%]" : "w-[20%]"} />
                <col className="w-[10%]" />
              </colgroup>
              <thead className="border-b border-border/70 bg-muted/40 text-xs uppercase font-bold text-muted-foreground tracking-wider">
                <tr>
                  <th className="px-4 py-4 text-center">#</th>
                  <th className="px-4 py-4 text-left">
                    <button
                      type="button"
                      onClick={() => handleSort("artist")}
                      className={`inline-flex items-center gap-1.5 uppercase tracking-wider transition-colors hover:text-white ${
                        sortField === "artist" ? "text-white" : ""
                      }`}
                    >
                      <span>Artist</span>
                      {sortField === "artist" ? (
                        sortDir === "asc" ? <ArrowUp className="h-3.5 w-3.5 text-primary" /> : <ArrowDown className="h-3.5 w-3.5 text-primary" />
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                      )}
                    </button>
                  </th>
                  {showKpopAgencyCol && <th className="px-4 py-4 text-center">Agency</th>}
                  <th className="px-4 py-4 text-center">
                    <button
                      type="button"
                      onClick={() => handleSort("status")}
                      className={`inline-flex items-center justify-center gap-1.5 uppercase tracking-wider transition-colors hover:text-white ${
                        sortField === "status" ? "text-white" : ""
                      }`}
                    >
                      <span>Status</span>
                      {sortField === "status" ? (
                        sortDir === "asc" ? <ArrowUp className="h-3.5 w-3.5 text-primary" /> : <ArrowDown className="h-3.5 w-3.5 text-primary" />
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                      )}
                    </button>
                  </th>
                  <th className="px-4 py-4 text-center">Track Playlist</th>
                  <th className="px-4 py-4 text-center">
                    <button
                      type="button"
                      onClick={() => handleSort("latest_release")}
                      className={`inline-flex items-center justify-center gap-1.5 uppercase tracking-wider transition-colors hover:text-white ${
                        sortField === "latest_release" ? "text-white" : ""
                      }`}
                    >
                      <span>Latest Release</span>
                      {sortField === "latest_release" ? (
                        sortDir === "asc" ? <ArrowUp className="h-3.5 w-3.5 text-primary" /> : <ArrowDown className="h-3.5 w-3.5 text-primary" />
                      ) : (
                        <ArrowUpDown className="h-3.5 w-3.5 opacity-50" />
                      )}
                    </button>
                  </th>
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
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            {sortArtistBadges(artist.badges).slice(0, 3).map((badge) => {
                              const isActiveBadge = badgeFilter.toLowerCase() === badge.toLowerCase();
                              return (
                                <button
                                  key={badge}
                                  type="button"
                                  onClick={() => setBadgeFilter(isActiveBadge ? "all" : badge)}
                                  title={isActiveBadge ? "Clear badge filter" : `Filter by ${badge}`}
                                  className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold leading-none transition-opacity hover:opacity-90 ${getArtistBadgeStyle(badge)} ${isActiveBadge ? "ring-1 ring-white/50" : ""}`}
                                >
                                  {badge}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => {
                                setCustomBadgeInput("");
                                setBadgeEditorArtist(artist);
                              }}
                              title={`Edit badges for ${artist.artist_name}`}
                              className="inline-flex items-center gap-0.5 rounded-full border border-dashed border-border/70 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-muted-foreground hover:border-primary/60 hover:text-primary transition-colors"
                            >
                              <Tag className="h-2.5 w-2.5" />
                              {(artist.badges?.length ?? 0) === 0 ? "Badge" : "+"}
                            </button>
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Agency (KPOP only) */}
                    {showKpopAgencyCol && (
                      <td className="px-3 py-4 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setCustomAgencyInput("");
                            setAgencyEditorArtist(artist);
                          }}
                          title={artist.agency ? `${artist.agency} (Click to change)` : `Set agency for ${artist.artist_name}`}
                          className="inline-flex items-center justify-center"
                        >
                          {artist.agency ? (
                            <MusicAgencyLogo agency={artist.agency} compact />
                          ) : (
                            <span className="inline-flex h-7 w-24 items-center justify-center gap-1 rounded-lg border border-dashed border-border/70 text-[10px] font-semibold text-muted-foreground hover:border-primary/60 hover:text-primary transition-colors">
                              <Building2 className="h-3 w-3" />
                              Agency
                            </span>
                          )}
                        </button>
                      </td>
                    )}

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
                                {artist.latest_release_date || artist.latest_release_year}
                              </span>
                            )}
                            {(() => {
                              const age = getReleaseAgeDays(artist.latest_release_date);
                              if (age === null || age < -1 || age > RECENT_DAYS_WINDOW) return null;
                              return (
                                <span className="inline-flex items-center rounded-full border border-emerald-400/50 bg-emerald-500/20 px-1.5 py-0 text-[9px] font-black uppercase tracking-wider text-emerald-300">
                                  NEW
                                </span>
                              );
                            })()}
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
                {newArtistType === "VPOP"
                  ? "Search Apple Music VN and add an artist to your private music tracker."
                  : "Search Deezer and add an artist to your private music tracker."}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Artist Type</div>
              <div className="grid grid-cols-4 gap-1 rounded-xl border border-border/70 bg-background/50 p-1">
                {MUSIC_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      const prevItunes = newArtistType === "VPOP";
                      const nextItunes = type === "VPOP";
                      setNewArtistType(type);
                      if (prevItunes !== nextItunes && catalogQuery.trim().length >= 2) {
                        handleCatalogSearch(catalogQuery, type);
                      }
                    }}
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
              <p className="text-[11px] text-muted-foreground">
                {newArtistType === "VPOP"
                  ? "VPOP searches directly via Apple Music VN (official portraits & Vietnamese diacritics). Add the RAP badge if needed."
                  : "KPOP, USUK & JPOP search via Deezer with automatic Apple Music fallback."}
              </p>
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

      {/* ═══════ Quick Edit Badges Dialog ═══════ */}
      {mounted && (
        <Dialog
          open={!!badgeEditorArtist}
          onOpenChange={(open) => {
            if (!open && !isUpdatingBadges) setBadgeEditorArtist(null);
          }}
        >
          <DialogContent className="sm:max-w-md border-border/70 bg-card/95 backdrop-blur-2xl">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-white flex items-center gap-2">
                <Tag className="h-4 w-4 text-primary" />
                Badges · {badgeEditorArtist?.artist_name}
              </DialogTitle>
              <DialogDescription>
                Toggle presets or add your own custom badges (Active, Disband, GEN2/3/4, Solo...).
              </DialogDescription>
            </DialogHeader>

            {badgeEditorArtist && (
              <div className="space-y-4 pt-1">
                {(badgeEditorArtist.badges?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {sortArtistBadges(badgeEditorArtist.badges).map((badge) => (
                      <span
                        key={badge}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${getArtistBadgeStyle(badge)}`}
                      >
                        {badge}
                        <button
                          type="button"
                          disabled={isUpdatingBadges}
                          onClick={() => handleToggleArtistBadge(badgeEditorArtist, badge)}
                          aria-label={`Remove ${badge}`}
                          className="ml-0.5 hover:text-white"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Presets
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_ARTIST_BADGES.map((preset) => {
                      const active = (badgeEditorArtist.badges ?? []).some(
                        (b) => b.toLowerCase() === preset.toLowerCase()
                      );
                      return (
                        <button
                          key={preset}
                          type="button"
                          disabled={isUpdatingBadges}
                          onClick={() => handleToggleArtistBadge(badgeEditorArtist, preset)}
                          className={`rounded-full border px-2.5 py-1 text-xs font-bold transition-all disabled:opacity-50 ${
                            active
                              ? `${getArtistBadgeStyle(preset)} ring-1 ring-white/30`
                              : "border-border/60 bg-background/60 text-muted-foreground hover:text-white"
                          }`}
                        >
                          {active ? "✓ " : "+ "}
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Input
                    type="text"
                    value={customBadgeInput}
                    maxLength={24}
                    onChange={(e) => setCustomBadgeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCustomArtistBadge();
                      }
                    }}
                    placeholder="Custom badge (e.g. OST, Indie)..."
                    className="h-9 border-border/70 bg-background/60 text-sm"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={isUpdatingBadges || !customBadgeInput.trim()}
                    onClick={handleAddCustomArtistBadge}
                    className="gap-1 bg-primary text-primary-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      )}

      {/* ═══════ KPOP Agency Picker Dialog ═══════ */}
      {mounted && (
        <Dialog
          open={!!agencyEditorArtist}
          onOpenChange={(open) => {
            if (!open && !isUpdatingAgency) setAgencyEditorArtist(null);
          }}
        >
          <DialogContent className="sm:max-w-lg max-h-[82vh] overflow-hidden flex flex-col border-border/70 bg-card/95 backdrop-blur-2xl">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold text-white flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary" />
                Agency · {agencyEditorArtist?.artist_name}
              </DialogTitle>
              <DialogDescription>
                Choose a KPOP agency/label or enter a custom company name.
              </DialogDescription>
            </DialogHeader>

            {agencyEditorArtist && (
              <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={isUpdatingAgency}
                    onClick={() => saveArtistAgency(agencyEditorArtist, null)}
                    className={`flex h-9 items-center justify-center gap-1 rounded-lg border border-dashed text-xs font-semibold transition-colors disabled:opacity-50 ${
                      !agencyEditorArtist.agency
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-border/70 text-muted-foreground hover:border-border hover:text-white"
                    }`}
                  >
                    <X className="h-3.5 w-3.5" />
                    None
                  </button>
                  {KPOP_AGENCY_PRESETS.map((preset) => {
                    const selected =
                      (agencyEditorArtist.agency ?? "").toLowerCase() === preset.name.toLowerCase() ||
                      (agencyEditorArtist.agency ?? "").toLowerCase() === preset.shortLabel.toLowerCase();
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        disabled={isUpdatingAgency}
                        onClick={() => saveArtistAgency(agencyEditorArtist, preset.name)}
                        className={`flex items-center justify-center rounded-lg p-1 transition-all disabled:opacity-50 ${
                          selected ? "ring-2 ring-primary bg-primary/15" : "hover:bg-white/5"
                        }`}
                      >
                        <MusicAgencyLogo agency={preset.name} compact />
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-border/50">
                  <Input
                    type="text"
                    value={customAgencyInput}
                    maxLength={48}
                    onChange={(e) => setCustomAgencyInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && customAgencyInput.trim()) {
                        e.preventDefault();
                        void saveArtistAgency(agencyEditorArtist, customAgencyInput.trim());
                      }
                    }}
                    placeholder="Custom agency name..."
                    className="h-9 border-border/70 bg-background/60 text-sm"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={isUpdatingAgency || !customAgencyInput.trim()}
                    onClick={() => void saveArtistAgency(agencyEditorArtist, customAgencyInput.trim())}
                    className="gap-1 bg-primary text-primary-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Save
                  </Button>
                </div>
              </div>
            )}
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

      {/* ═══════ New Releases (Last 14 Days) Notification Modal ═══════ */}
      {mounted && (
        <Dialog open={isNotifOpen} onOpenChange={setIsNotifOpen}>
          <DialogContent className="border-border/70 bg-card/95 backdrop-blur-2xl sm:max-w-lg max-h-[80vh] flex flex-col">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-lg font-bold text-white">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
                  <Bell className="h-4 w-4" />
                </span>
                <span>New Releases · Last {RECENT_DAYS_WINDOW} Days</span>
                <span className="ml-auto rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-xs font-bold text-emerald-300">
                  {filteredRecentReleases.length}
                </span>
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Recent comebacks and singles from your followed artists in the past {RECENT_DAYS_WINDOW} days.
              </DialogDescription>
            </DialogHeader>

            {recentReleases.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pb-1">
                {(["all", ...MUSIC_TYPES] as const).map((tab) => {
                  const count = tab === "all"
                    ? recentReleases.length
                    : recentReleases.filter((entry) => entry.artist.country === tab).length;
                  if (tab !== "all" && count === 0) return null;
                  const active = notifTypeFilter === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setNotifTypeFilter(tab)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                        active
                          ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                          : "border-border/60 bg-background/40 text-muted-foreground hover:text-white"
                      }`}
                    >
                      <span>{tab === "all" ? "All" : tab}</span>
                      <span className="font-mono text-[11px] opacity-80">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex-1 overflow-y-auto -mx-1 px-1 space-y-2 min-h-0">
              {filteredRecentReleases.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center">
                  <Bell className="h-8 w-8 text-muted-foreground/40 mb-2" />
                  <p className="text-sm font-medium text-muted-foreground">
                    No new releases in the last {RECENT_DAYS_WINDOW} days.
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground/70">
                    Click &ldquo;Sync All&rdquo; to check for the latest drops.
                  </p>
                </div>
              ) : (
                filteredRecentReleases.map(({ artist, ageDays }) => {
                  const ageLabel = ageDays <= 0 ? "Today" : ageDays === 1 ? "Yesterday" : `${ageDays}d ago`;
                  return (
                    <Link
                      key={artist.id}
                      href={`/music/${artist.id}`}
                      onClick={() => setIsNotifOpen(false)}
                      className="flex items-center gap-3 rounded-xl border border-border/50 bg-background/40 p-3 transition-all hover:border-emerald-500/50 hover:bg-emerald-500/5"
                    >
                      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/60 bg-muted/50 font-bold text-white">
                        <span>{artist.artist_name.charAt(0)}</span>
                        {artist.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={artist.image_url}
                            alt={artist.artist_name}
                            className="absolute inset-0 h-full w-full object-cover"
                            onError={(event) => { event.currentTarget.style.display = "none"; }}
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-bold text-white">{artist.artist_name}</span>
                          <span className="shrink-0 rounded bg-muted/70 px-1.5 py-0.5 text-[10px] font-bold uppercase text-muted-foreground">
                            {artist.country}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-xs font-semibold text-emerald-300">
                          {artist.latest_release_title}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
                          {artist.latest_release_type && (
                            <span className="uppercase font-semibold">{artist.latest_release_type}</span>
                          )}
                          <span>·</span>
                          <span className="font-mono">{artist.latest_release_date}</span>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="inline-flex rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          {ageLabel}
                        </span>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
