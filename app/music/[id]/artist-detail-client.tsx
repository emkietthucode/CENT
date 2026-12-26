"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Disc,
  EyeOff,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Plus,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Star,
  Tag,
  X,
} from "lucide-react";
import type { ArtistRelease, MusicArtist, MusicArtistType, MusicPlaylistTrack, ReleaseTrackItem } from "@/types";
import { getArtistBadgeStyle, PRESET_ARTIST_BADGES, sortArtistBadges } from "@/components/music-badges";
import { KPOP_AGENCY_PRESETS } from "@/components/music-agencies";
import { MusicAgencyLogo } from "@/components/music-agency-logo";
import { Button } from "@/components/ui/button";
import { MusicPreviewPlayer, type PreviewTrackNowPlaying } from "@/components/music-preview-player";

const MUSIC_TYPES: MusicArtistType[] = ["KPOP", "USUK", "VPOP", "JPOP"];

interface ArtistDetailClientProps {
  artist: MusicArtist;
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "—";
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

function formatReleaseTypeLabel(type: string): string {
  switch (type) {
    case "album":
      return "Album";
    case "ep":
      return "EP";
    case "single":
      return "Single";
    default:
      return "Release";
  }
}

export function ArtistDetailClient({ artist: initialArtist }: ArtistDetailClientProps) {
  const [artist, setArtist] = useState<MusicArtist>(initialArtist);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isUpdatingType, setIsUpdatingType] = useState(false);
  const [isTogglingStar, setIsTogglingStar] = useState(false);
  const [isUpdatingBadges, setIsUpdatingBadges] = useState(false);
  const [isBadgeEditorOpen, setIsBadgeEditorOpen] = useState(false);
  const [customBadgeInput, setCustomBadgeInput] = useState("");
  const [isUpdatingAgency, setIsUpdatingAgency] = useState(false);
  const [isAgencyEditorOpen, setIsAgencyEditorOpen] = useState(false);
  const [customAgencyInput, setCustomAgencyInput] = useState("");
  const [trackingReleaseId, setTrackingReleaseId] = useState<string | null>(null);
  const [hidingReleaseId, setHidingReleaseId] = useState<string | null>(null);
  const [unhidingTitle, setUnhidingTitle] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>("all");

  // Tracklists keyed by release.id
  const [tracksByRelease, setTracksByRelease] = useState<Record<string, ReleaseTrackItem[]>>({});
  const [loadingTracksFor, setLoadingTracksFor] = useState<Record<string, boolean>>({});
  const [loadedTracksFor, setLoadedTracksFor] = useState<Record<string, boolean>>({});

  // Playlist state (track titles already saved in artist.country playlist)
  const [savedTrackKeys, setSavedTrackKeys] = useState<Set<string>>(new Set());
  const [addingKey, setAddingKey] = useState<string | null>(null);

  // 30s Preview player state
  const [nowPlaying, setNowPlaying] = useState<PreviewTrackNowPlaying | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const releases = artist.releases ?? [];

  const handleHideRelease = async (release: ArtistRelease) => {
    setHidingReleaseId(release.id);
    try {
      const res = await fetch(`/api/music/artist/${artist.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "hide_release", releaseId: release.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Unable to hide release.");
        return;
      }
      setArtist(json.data);
      toast.success(`Hidden "${release.title}" (excluded from future syncs).`);
    } catch {
      toast.error("Unable to hide release.");
    } finally {
      setHidingReleaseId(null);
    }
  };

  const handleUnhideRelease = async (title: string) => {
    setUnhidingTitle(title);
    try {
      const res = await fetch(`/api/music/artist/${artist.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unhide_release", title }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Unable to restore release.");
        return;
      }
      setArtist(json.data);
      toast.success(`Restored "${title}". Click Sync Discography to re-fetch it.`);
    } catch {
      toast.error("Unable to restore release.");
    } finally {
      setUnhidingTitle(null);
    }
  };

  const filteredReleases = releases.filter((rel) => {
    if (filterType === "all") return true;
    return rel.type === filterType;
  });

  // Load existing saved playlist tracks for this artist's type so checkmarks render accurately.
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/music/playlists?type=${encodeURIComponent(artist.country)}`)
      .then((res) => res.json())
      .then((json) => {
        if (cancelled || !json.success || !Array.isArray(json.data)) return;
        const keys = new Set<string>(
          (json.data as MusicPlaylistTrack[])
            .filter((t) => t.artist_name.toLowerCase() === artist.artist_name.toLowerCase())
            .map((t) => t.track_title.toLowerCase())
        );
        setSavedTrackKeys(keys);
      })
      .catch(() => { /* Non-fatal */ });
    return () => { cancelled = true; };
  }, [artist.country, artist.artist_name]);

  const loadReleaseTracks = useCallback(async (release: ArtistRelease): Promise<ReleaseTrackItem[]> => {
    if (loadedTracksFor[release.id]) {
      return tracksByRelease[release.id] ?? [];
    }
    setLoadingTracksFor((prev) => ({ ...prev, [release.id]: true }));
    try {
      const params = new URLSearchParams({
        artistName: artist.artist_name,
        releaseTitle: release.title,
        artistType: artist.country,
      });
      if (artist.spotify_artist_id) params.set("spotifyArtistId", artist.spotify_artist_id);
      const res = await fetch(`/api/music/tracks?${params.toString()}`);
      const json = await res.json();
      const items: ReleaseTrackItem[] = res.ok && json.success && Array.isArray(json.data) ? json.data : [];
      setTracksByRelease((prev) => ({ ...prev, [release.id]: items }));
      setLoadedTracksFor((prev) => ({ ...prev, [release.id]: true }));
      return items;
    } catch {
      setLoadedTracksFor((prev) => ({ ...prev, [release.id]: true }));
      return [];
    } finally {
      setLoadingTracksFor((prev) => ({ ...prev, [release.id]: false }));
    }
  }, [artist.artist_name, artist.country, artist.spotify_artist_id, loadedTracksFor, tracksByRelease]);

  // Auto-load tracklists for ALL visible releases automatically in small batches
  // so every release displays its tracklist without requiring a manual click.
  useEffect(() => {
    let cancelled = false;
    const pending = filteredReleases.filter(
      (rel) => !loadedTracksFor[rel.id] && !loadingTracksFor[rel.id]
    );
    if (pending.length === 0) return;

    (async () => {
      const BATCH_SIZE = 3;
      for (let i = 0; i < pending.length; i += BATCH_SIZE) {
        if (cancelled) break;
        const batch = pending.slice(i, i + BATCH_SIZE);
        await Promise.all(batch.map((rel) => loadReleaseTracks(rel)));
      }
    })();

    return () => { cancelled = true; };
  }, [filteredReleases, loadedTracksFor, loadingTracksFor, loadReleaseTracks]);

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch("/api/music/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: artist.id }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setArtist(json.data);
        const releaseCount = typeof json.releasesCount === "number" ? json.releasesCount : 0;
        toast.success(`Synced ${releaseCount} music releases.`);
      } else {
        toast.error(json.error || "Unable to sync music releases. Please try again.");
      }
    } catch (err) {
      console.error("Failed to sync artist detail:", err);
      toast.error("Unable to sync music releases. Please try again.");
    } finally {
      setIsSyncing(false);
    }
  };

  const handleArtistTypeChange = async (nextType: MusicArtistType) => {
    if (nextType === artist.country) return;
    setIsUpdatingType(true);
    try {
      const res = await fetch("/api/music/follow", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: artist.id, artist_type: nextType }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Unable to update artist type.");
        return;
      }
      setArtist((prev) => ({ ...json.data, releases: prev.releases }));
      toast.success(`Updated artist type to ${nextType}.`);
    } catch (err) {
      console.error("Failed to update artist type:", err);
      toast.error("Unable to update artist type.");
    } finally {
      setIsUpdatingType(false);
    }
  };

  const handleToggleStar = async () => {
    const nextStarred = !artist.is_starred;
    setIsTogglingStar(true);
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
      setArtist((prev) => ({ ...json.data, releases: prev.releases }));
      toast.success(
        nextStarred
          ? `Added ${artist.artist_name} to daily Telegram alerts.`
          : `Removed ${artist.artist_name} from daily Telegram alerts.`
      );
    } catch (err) {
      console.error("Failed to toggle star:", err);
      toast.error("Unable to update daily alert status.");
    } finally {
      setIsTogglingStar(false);
    }
  };

  const handleToggleTrackRelease = async (releaseId: string) => {
    const nextReleaseId = artist.tracked_release_id === releaseId ? null : releaseId;
    setTrackingReleaseId(releaseId);
    try {
      const res = await fetch("/api/music/follow", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: artist.id, tracked_release_id: nextReleaseId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        toast.error(json.error || "Unable to update Track Playlist.");
        return;
      }
      setArtist((prev) => ({ ...json.data, releases: prev.releases }));
      toast.success(
        nextReleaseId
          ? `Tracked "${json.data.tracked_release_title ?? "release"}".`
          : "Cleared tracked release."
      );
    } catch (err) {
      console.error("Failed to update tracked release:", err);
      toast.error("Unable to update Track Playlist.");
    } finally {
      setTrackingReleaseId(null);
    }
  };

  const handlePlayTrack = (release: ArtistRelease, track: ReleaseTrackItem) => {
    if (!track.preview_url) {
      toast.error(`No 30s preview available for "${track.title}".`);
      return;
    }
    const key = `${release.id}:${track.deezer_track_id}`;
    if (nowPlaying?.key === key) {
      setIsPlaying((prev) => !prev);
      return;
    }
    setNowPlaying({
      key,
      title: track.title,
      artists: track.artists || artist.artist_name,
      coverUrl: release.cover_url,
      previewUrl: track.preview_url,
    });
    setIsPlaying(true);
  };

  const handlePlayRelease = async (release: ArtistRelease) => {
    const tracks = loadedTracksFor[release.id]
      ? (tracksByRelease[release.id] ?? [])
      : await loadReleaseTracks(release);

    const playable = tracks.find((t) => !!t.preview_url);
    if (!playable) {
      toast.error(`No 30s preview available for "${release.title}".`);
      return;
    }
    handlePlayTrack(release, playable);
  };

  const handleAddTrackToPlaylist = async (release: ArtistRelease, track: ReleaseTrackItem) => {
    const key = `track:${track.deezer_track_id}`;
    setAddingKey(key);
    try {
      const res = await fetch("/api/music/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playlist_type: artist.country,
          track: {
            artist_id: artist.id,
            artist_name: artist.artist_name,
            release_title: release.title,
            track_title: track.title,
            track_artists: track.artists || artist.artist_name,
            deezer_track_id: track.deezer_track_id,
            deezer_album_id: track.deezer_album_id,
            duration_sec: track.duration_sec,
            cover_url: release.cover_url,
            preview_url: track.preview_url,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Unable to add track to playlist.");
        return;
      }
      setSavedTrackKeys((prev) => new Set([...prev, track.title.toLowerCase()]));
      toast.success(`Added "${track.title}" to ${artist.country} playlist.`);
    } catch {
      toast.error("Unable to add track to playlist.");
    } finally {
      setAddingKey(null);
    }
  };

  const handleAddReleaseToPlaylist = async (release: ArtistRelease) => {
    const key = `release:${release.id}`;
    setAddingKey(key);
    try {
      const tracks = loadedTracksFor[release.id]
        ? (tracksByRelease[release.id] ?? [])
        : await loadReleaseTracks(release);

      const payloadTracks = tracks.length > 0
        ? tracks.map((track) => ({
            artist_id: artist.id,
            artist_name: artist.artist_name,
            release_title: release.title,
            track_title: track.title,
            track_artists: track.artists || artist.artist_name,
            deezer_track_id: track.deezer_track_id,
            deezer_album_id: track.deezer_album_id,
            duration_sec: track.duration_sec,
            cover_url: release.cover_url,
            preview_url: track.preview_url,
          }))
        : [{
            artist_id: artist.id,
            artist_name: artist.artist_name,
            release_title: release.title,
            track_title: release.title,
            track_artists: artist.artist_name,
            cover_url: release.cover_url,
          }];

      const res = await fetch("/api/music/playlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playlist_type: artist.country,
          tracks: payloadTracks,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Unable to add to playlist.");
        return;
      }
      setSavedTrackKeys((prev) => {
        const next = new Set(prev);
        for (const t of payloadTracks) next.add(t.track_title.toLowerCase());
        return next;
      });
      const count = payloadTracks.length;
      toast.success(
        count > 1
          ? `Added ${count} tracks from "${release.title}" to ${artist.country} playlist.`
          : `Added "${release.title}" to ${artist.country} playlist.`
      );
    } catch {
      toast.error("Unable to add to playlist.");
    } finally {
      setAddingKey(null);
    }
  };

  const saveBadges = async (nextBadges: string[]) => {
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
      setArtist((prev) => ({
        ...json.data,
        badges: Array.isArray(json.data.badges) ? json.data.badges : nextBadges,
        releases: prev.releases,
      }));
    } catch (err) {
      console.error("Failed to update badges:", err);
      toast.error("Unable to update badges.");
    } finally {
      setIsUpdatingBadges(false);
    }
  };

  const handleToggleBadge = (badge: string) => {
    const current = artist.badges ?? [];
    const exists = current.some((b) => b.toLowerCase() === badge.toLowerCase());
    const next = exists
      ? current.filter((b) => b.toLowerCase() !== badge.toLowerCase())
      : [...current, badge].slice(0, 10);
    void saveBadges(next);
  };

  const handleAddCustomBadge = () => {
    const cleaned = customBadgeInput.trim();
    if (!cleaned) return;
    const current = artist.badges ?? [];
    if (current.some((b) => b.toLowerCase() === cleaned.toLowerCase())) {
      setCustomBadgeInput("");
      return;
    }
    setCustomBadgeInput("");
    void saveBadges([...current, cleaned].slice(0, 10));
  };

  const saveAgency = async (nextAgency: string | null) => {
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
      setArtist((prev) => ({ ...json.data, agency: savedAgency, releases: prev.releases }));
      setIsAgencyEditorOpen(false);
      setCustomAgencyInput("");
      toast.success(savedAgency ? `Updated agency to ${savedAgency}.` : "Cleared agency.");
    } catch (err) {
      console.error("Failed to update agency:", err);
      toast.error("Unable to update agency.");
    } finally {
      setIsUpdatingAgency(false);
    }
  };

  const statusLabel = artist.status === "done" ? "Done" : artist.status === "in_progress" ? "In Progress" : "To Do";
  const statusClass = artist.status === "done"
    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
    : artist.status === "in_progress"
      ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
      : "border-sky-500/35 bg-sky-500/10 text-sky-300";

  return (
    <div className="space-y-8 pb-24">
      {/* Navigation & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/music"
          className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Music Tracker
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href={`/music/playlists?type=${artist.country}`}
            className="inline-flex h-8 items-center gap-2 rounded-md border border-border/80 bg-background/50 px-3 text-xs font-semibold text-white transition-colors hover:border-primary/50 hover:bg-primary/10 hover:text-primary"
          >
            <ListMusic className="h-3.5 w-3.5" />
            {artist.country} Playlist
          </Link>

          <Button
            onClick={handleSync}
            disabled={isSyncing}
            variant="outline"
            size="sm"
            className="gap-2 border-emerald-500/40 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
          >
            <RefreshCw className={`h-4 w-4 ${isSyncing ? "animate-spin" : ""}`} />
            {isSyncing ? "Syncing..." : "Sync Discography"}
          </Button>
        </div>
      </div>

      {/* Artist Banner Header */}
      <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card/60 p-6 md:p-8 backdrop-blur-2xl shadow-2xl">
        <div className="absolute top-0 right-0 -mt-16 -mr-16 h-80 w-80 rounded-full bg-primary/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center">
          {/* Avatar */}
          <div className="relative flex h-24 w-24 md:h-28 md:w-28 shrink-0 items-center justify-center rounded-2xl border-2 border-border/70 bg-muted/60 overflow-hidden shadow-2xl">
            <Disc className="h-12 w-12 text-muted-foreground" />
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

          {/* Metadata */}
          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight">
                {artist.artist_name}
              </h1>
            </div>

            {/* Artist Badges (Active/Disband, GEN2/3/4, etc.) */}
            {artist.badges && artist.badges.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {sortArtistBadges(artist.badges).map((badge) => (
                  <span
                    key={badge}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getArtistBadgeStyle(badge)}`}
                  >
                    {badge}
                    {isBadgeEditorOpen && (
                      <button
                        type="button"
                        disabled={isUpdatingBadges}
                        onClick={() => handleToggleBadge(badge)}
                        aria-label={`Remove ${badge}`}
                        className="ml-0.5 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            ) : null}

            {/* Automatic status, Artist Type, Daily Alert & Badges Editor */}
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-muted-foreground">Status:</span>
                <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-bold ${statusClass}`}>{statusLabel}</span>
              </div>

              <label className="flex items-center gap-2 rounded-lg border border-border/70 bg-background/60 px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                <span>Type</span>
                <select
                  aria-label="Change artist type"
                  value={artist.country}
                  disabled={isUpdatingType}
                  onChange={(event) => handleArtistTypeChange(event.target.value as MusicArtistType)}
                  className="cursor-pointer bg-transparent font-bold text-white outline-none disabled:opacity-50"
                >
                  {MUSIC_TYPES.map((type) => (
                    <option key={type} value={type} className="bg-card">
                      {type}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                disabled={isTogglingStar}
                onClick={handleToggleStar}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                  artist.is_starred
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                    : "border-border/70 bg-background/60 text-muted-foreground hover:border-amber-500/40 hover:text-amber-300"
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${artist.is_starred ? "fill-amber-400 text-amber-400" : ""}`} />
                {artist.is_starred ? "Daily Alert: On" : "Daily Alert"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsBadgeEditorOpen((prev) => !prev);
                  setIsAgencyEditorOpen(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors ${
                  isBadgeEditorOpen
                    ? "border-primary/50 bg-primary/15 text-primary"
                    : "border-border/70 bg-background/60 text-muted-foreground hover:border-primary/40 hover:text-white"
                }`}
              >
                <Tag className="h-3.5 w-3.5" />
                {isBadgeEditorOpen ? "Done Editing Badges" : "Badges"}
              </button>

              {artist.country === "KPOP" && (
                <button
                  type="button"
                  onClick={() => {
                    setIsAgencyEditorOpen((prev) => !prev);
                    setIsBadgeEditorOpen(false);
                  }}
                  className="inline-flex items-center gap-1.5 transition-opacity hover:opacity-90"
                  title="Change KPOP agency"
                >
                  {artist.agency ? (
                    <MusicAgencyLogo agency={artist.agency} compact />
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border/70 bg-background/60 px-3 py-1 text-xs font-semibold text-muted-foreground hover:border-primary/40 hover:text-white">
                      <Building2 className="h-3.5 w-3.5" />
                      Agency
                    </span>
                  )}
                </button>
              )}
            </div>

            {/* Inline KPOP Agency Picker */}
            {artist.country === "KPOP" && isAgencyEditorOpen && (
              <div className="mt-3 rounded-xl border border-border/60 bg-background/70 p-3 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isUpdatingAgency}
                    onClick={() => void saveAgency(null)}
                    className={`inline-flex h-7 items-center gap-1 rounded-lg border border-dashed px-2.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                      !artist.agency
                        ? "border-primary bg-primary/15 text-primary"
                        : "border-border/70 text-muted-foreground hover:text-white"
                    }`}
                  >
                    <X className="h-3 w-3" />
                    None
                  </button>
                  {KPOP_AGENCY_PRESETS.map((preset) => {
                    const selected =
                      (artist.agency ?? "").toLowerCase() === preset.name.toLowerCase() ||
                      (artist.agency ?? "").toLowerCase() === preset.shortLabel.toLowerCase();
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        disabled={isUpdatingAgency}
                        onClick={() => void saveAgency(preset.name)}
                        className={`rounded-lg transition-all disabled:opacity-50 ${selected ? "ring-2 ring-primary" : ""}`}
                      >
                        <MusicAgencyLogo agency={preset.name} compact />
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 max-w-xs">
                  <input
                    type="text"
                    value={customAgencyInput}
                    maxLength={48}
                    onChange={(e) => setCustomAgencyInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && customAgencyInput.trim()) {
                        e.preventDefault();
                        void saveAgency(customAgencyInput.trim());
                      }
                    }}
                    placeholder="Custom agency name..."
                    className="h-8 flex-1 rounded-lg border border-border/70 bg-card/80 px-2.5 text-xs text-white placeholder:text-muted-foreground outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    disabled={isUpdatingAgency || !customAgencyInput.trim()}
                    onClick={() => void saveAgency(customAgencyInput.trim())}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Save
                  </button>
                </div>
              </div>
            )}

            {/* Inline Badge Picker */}
            {isBadgeEditorOpen && (
              <div className="mt-3 rounded-xl border border-border/60 bg-background/70 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {PRESET_ARTIST_BADGES.map((preset) => {
                    const active = (artist.badges ?? []).some((b) => b.toLowerCase() === preset.toLowerCase());
                    return (
                      <button
                        key={preset}
                        type="button"
                        disabled={isUpdatingBadges}
                        onClick={() => handleToggleBadge(preset)}
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-all disabled:opacity-50 ${
                          active
                            ? `${getArtistBadgeStyle(preset)} ring-1 ring-white/30`
                            : "border-border/60 bg-card/60 text-muted-foreground hover:text-white"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2 max-w-xs">
                  <input
                    type="text"
                    value={customBadgeInput}
                    maxLength={24}
                    onChange={(e) => setCustomBadgeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCustomBadge();
                      }
                    }}
                    placeholder="Add custom badge (e.g. OST, Indie)..."
                    className="h-8 flex-1 rounded-lg border border-border/70 bg-card/80 px-2.5 text-xs text-white placeholder:text-muted-foreground outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    disabled={isUpdatingBadges || !customBadgeInput.trim()}
                    onClick={handleAddCustomBadge}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-end">
        <div className="flex items-center rounded-lg border border-border/70 bg-card/60 p-1">
          {[
            { id: "all", label: "All" },
            { id: "album", label: "Albums" },
            { id: "ep", label: "EPs" },
            { id: "single", label: "Singles" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id)}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-all ${
                filterType === tab.id
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Spotify-Style Discography List View */}
      {filteredReleases.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/60 bg-card/30 p-12 text-center">
          <Disc className="h-10 w-10 text-muted-foreground/40 mx-auto mb-2" />
          <p className="text-sm font-semibold text-white">No releases found</p>
          <p className="text-xs text-muted-foreground mt-1">
            Click &quot;Sync Discography&quot; above to fetch available releases into the database.
          </p>
        </div>
      ) : (
        <div className="space-y-10">
          {filteredReleases.map((release) => {
            const isTracked = artist.tracked_release_id === release.id;
            const isSavingTrack = trackingReleaseId === release.id;
            const tracks = tracksByRelease[release.id] ?? [];
            const isTracksLoading = Boolean(loadingTracksFor[release.id]);
            const isTracksLoaded = Boolean(loadedTracksFor[release.id]);
            const trackCount = isTracksLoaded && tracks.length > 0 ? tracks.length : release.total_tracks;
            const isAddingRelease = addingKey === `release:${release.id}`;
            const isReleasePlaying = isPlaying && nowPlaying?.key.startsWith(`${release.id}:`);

            return (
              <section
                key={release.id}
                className={`rounded-2xl border p-5 md:p-6 transition-colors ${
                  isTracked
                    ? "border-primary/50 bg-primary/[0.04]"
                    : "border-border/50 bg-card/40"
                }`}
              >
                {/* Release Header (Spotify style) */}
                <div className="flex flex-col gap-5 sm:flex-row sm:items-end">
                  <div className="relative h-28 w-28 sm:h-32 sm:w-32 shrink-0 overflow-hidden rounded-xl border border-border/60 bg-muted/60 shadow-xl">
                    <div className="flex h-full w-full items-center justify-center text-muted-foreground/50">
                      <Disc className="h-10 w-10" />
                    </div>
                    {release.cover_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={release.cover_url}
                        alt={release.title}
                        className="absolute inset-0 h-full w-full object-cover"
                        onError={(event) => { event.currentTarget.style.display = "none"; }}
                      />
                    ) : null}
                  </div>

                  <div className="min-w-0 flex-1 space-y-2.5">
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight">
                      {release.title}
                    </h2>
                    <div className="text-xs text-muted-foreground font-medium">
                      {formatReleaseTypeLabel(release.type)} · {release.year}
                      {trackCount > 0 ? ` · ${trackCount} ${trackCount === 1 ? "track" : "tracks"}` : ""}
                    </div>

                    {/* Action Row: Play 30s, Add to {Type} Playlist, Tracked */}
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => handlePlayRelease(release)}
                        aria-label={`Play preview of ${release.title}`}
                        title="Play 30s highlight"
                        className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black shadow-md transition-transform hover:scale-105"
                      >
                        {isReleasePlaying ? (
                          <Pause className="h-4 w-4 fill-black" />
                        ) : (
                          <Play className="h-4 w-4 fill-black ml-0.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={addingKey !== null}
                        onClick={() => handleAddReleaseToPlaylist(release)}
                        title={`Add to ${artist.country} playlist`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border/80 bg-background/60 px-3.5 text-xs font-semibold text-muted-foreground transition-colors hover:border-primary/60 hover:text-white disabled:opacity-50"
                      >
                        {isAddingRelease ? (
                          <Loader2 className="h-4 w-4 animate-spin text-primary" />
                        ) : (
                          <PlusCircle className="h-4 w-4" />
                        )}
                        Add to {artist.country}
                      </button>

                      <button
                        type="button"
                        disabled={trackingReleaseId !== null}
                        onClick={() => handleToggleTrackRelease(release.id)}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                          isTracked
                            ? "border-primary/60 bg-primary/20 text-primary hover:bg-primary/30"
                            : "border-border/70 bg-background/50 text-muted-foreground hover:border-primary/50 hover:text-white"
                        }`}
                      >
                        {isTracked && <CheckCircle2 className="h-3.5 w-3.5" />}
                        {isSavingTrack ? "Saving..." : isTracked ? "Tracked" : "Set as Tracked"}
                      </button>

                      <button
                        type="button"
                        disabled={hidingReleaseId !== null}
                        onClick={() => handleHideRelease(release)}
                        title="Hide wrong/homonym release (excluded from future Sync & Cron)"
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border/60 bg-background/40 px-3 text-xs font-semibold text-muted-foreground transition-colors hover:border-red-500/50 hover:bg-red-500/10 hover:text-red-300 disabled:opacity-50"
                      >
                        {hidingReleaseId === release.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <EyeOff className="h-3.5 w-3.5" />
                        )}
                        Hide
                      </button>
                    </div>
                  </div>
                </div>

                {/* Tracklist Table */}
                <div className="mt-5">
                  {isTracksLoading || !isTracksLoaded ? (
                    <div className="flex items-center gap-2 py-4 text-xs text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                      Loading tracklist...
                    </div>
                  ) : tracks.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead className="border-b border-border/50 text-[11px] font-semibold text-muted-foreground">
                          <tr>
                            <th className="w-10 py-2 text-center">#</th>
                            <th className="py-2">Title</th>
                            <th className="w-24 py-2 text-right pr-2">Playlist</th>
                            <th className="w-16 py-2 text-right pr-2">
                              <Clock className="ml-auto h-3.5 w-3.5" />
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/25">
                          {tracks.map((track) => {
                            const trackKey = `${release.id}:${track.deezer_track_id}`;
                            const isThisPlaying = isPlaying && nowPlaying?.key === trackKey;
                            const isSaved = savedTrackKeys.has(track.title.toLowerCase());
                            const isAddingThis = addingKey === `track:${track.deezer_track_id}`;

                            return (
                              <tr
                                key={track.deezer_track_id}
                                className="group/row hover:bg-white/[0.04] transition-colors"
                              >
                                <td className="py-2.5 text-center font-mono text-xs text-muted-foreground">
                                  <button
                                    type="button"
                                    onClick={() => handlePlayTrack(release, track)}
                                    aria-label={`Play ${track.title}`}
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:text-white"
                                  >
                                    {isThisPlaying ? (
                                      <Pause className="h-3.5 w-3.5 fill-primary text-primary" />
                                    ) : (
                                      <>
                                        <span className="group-hover/row:hidden">{track.track_position}</span>
                                        <Play className="hidden h-3.5 w-3.5 fill-white text-white group-hover/row:block ml-0.5" />
                                      </>
                                    )}
                                  </button>
                                </td>

                                <td className="py-2.5 pr-4">
                                  <div className={`font-semibold text-sm leading-snug ${isThisPlaying ? "text-primary" : "text-white"}`}>
                                    {track.title}
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    {track.artists || artist.artist_name}
                                  </div>
                                </td>

                                <td className="py-2.5 pr-2 text-right">
                                  <button
                                    type="button"
                                    disabled={isAddingThis}
                                    onClick={() => handleAddTrackToPlaylist(release, track)}
                                    title={isSaved ? `Saved in ${artist.country} playlist` : `Add to ${artist.country} playlist`}
                                    className={`inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                                      isSaved
                                        ? "text-emerald-400"
                                        : "text-muted-foreground hover:text-white"
                                    }`}
                                  >
                                    {isAddingThis ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : isSaved ? (
                                      <Check className="h-4 w-4" />
                                    ) : (
                                      <PlusCircle className="h-4 w-4" />
                                    )}
                                  </button>
                                </td>

                                <td className="py-2.5 pr-2 text-right font-mono text-xs text-muted-foreground">
                                  {formatDuration(track.duration_sec)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="pt-2 text-xs text-muted-foreground/70">
                      Tracklist unavailable on Deezer for this release.
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Hidden / Excluded Releases Restore Strip */}
      {(artist.excluded_releases?.length ?? 0) > 0 && (
        <div className="rounded-2xl border border-border/50 bg-card/30 px-5 py-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
            <EyeOff className="h-3.5 w-3.5" />
            <span>Hidden releases ({artist.excluded_releases!.length}) — skipped on Sync &amp; Cron</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {artist.excluded_releases!.map((title) => (
              <button
                key={title}
                type="button"
                disabled={unhidingTitle === title}
                onClick={() => handleUnhideRelease(title)}
                title="Click to restore (then Sync Discography)"
                className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/50 px-3 py-1 text-xs text-muted-foreground transition-colors hover:border-primary/50 hover:text-white disabled:opacity-50"
              >
                {unhidingTitle === title ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <RotateCcw className="h-3 w-3" />
                )}
                <span>{title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Sticky Bottom 30s Highlight Audio Player */}
      <MusicPreviewPlayer
        track={nowPlaying}
        isPlaying={isPlaying}
        onTogglePlay={() => setIsPlaying((prev) => !prev)}
        onEnded={() => setIsPlaying(false)}
        onClose={() => {
          setIsPlaying(false);
          setNowPlaying(null);
        }}
      />
    </div>
  );
}
