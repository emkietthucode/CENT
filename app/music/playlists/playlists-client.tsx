"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft,
  Clock,
  Disc,
  ListMusic,
  Loader2,
  Pause,
  Play,
  Search,
  Trash2,
} from "lucide-react";
import type { MusicArtistType, MusicPlaylistTrack } from "@/types";
import { Input } from "@/components/ui/input";
import { MusicPreviewPlayer, type PreviewTrackNowPlaying } from "@/components/music-preview-player";

const MUSIC_TYPES: MusicArtistType[] = ["VPOP", "KPOP", "USUK", "RAP", "JPOP"];

interface PlaylistsClientProps {
  initialTracks: MusicPlaylistTrack[];
  initialType: MusicArtistType;
}

function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "—";
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${rem.toString().padStart(2, "0")}`;
}

export function PlaylistsClient({ initialTracks, initialType }: PlaylistsClientProps) {
  const [tracks, setTracks] = useState<MusicPlaylistTrack[]>(initialTracks);
  const [activeType, setActiveType] = useState<MusicArtistType>(initialType);
  const [searchQuery, setSearchQuery] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [nowPlaying, setNowPlaying] = useState<PreviewTrackNowPlaying | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const countByType = useMemo(() => {
    const counts: Record<MusicArtistType, number> = { VPOP: 0, KPOP: 0, USUK: 0, RAP: 0, JPOP: 0 };
    for (const track of tracks) {
      counts[track.playlist_type] = (counts[track.playlist_type] ?? 0) + 1;
    }
    return counts;
  }, [tracks]);

  const visibleTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tracks.filter((track) => {
      if (track.playlist_type !== activeType) return false;
      if (!q) return true;
      return (
        track.track_title.toLowerCase().includes(q) ||
        track.artist_name.toLowerCase().includes(q) ||
        track.release_title.toLowerCase().includes(q)
      );
    });
  }, [tracks, activeType, searchQuery]);

  const handlePlayTrack = async (track: MusicPlaylistTrack) => {
    if (nowPlaying?.key === track.id) {
      setIsPlaying((prev) => !prev);
      return;
    }

    let previewUrl = track.preview_url;
    // Deezer preview URLs carry signed expiry timestamps; refresh by deezer_track_id if available.
    if (track.deezer_track_id) {
      setLoadingPreviewId(track.id);
      try {
        const res = await fetch(`/api/music/tracks?deezerTrackId=${encodeURIComponent(track.deezer_track_id)}`);
        const json = await res.json();
        if (res.ok && json.success && json.data?.preview_url) {
          previewUrl = json.data.preview_url;
        }
      } catch {
        /* Fallback to stored previewUrl */
      } finally {
        setLoadingPreviewId(null);
      }
    }

    if (!previewUrl) {
      toast.error(`No 30s preview available for "${track.track_title}".`);
      return;
    }

    setNowPlaying({
      key: track.id,
      title: track.track_title,
      artists: track.track_artists || track.artist_name,
      coverUrl: track.cover_url,
      previewUrl,
    });
    setIsPlaying(true);
  };

  const handleRemove = async (track: MusicPlaylistTrack) => {
    setRemovingId(track.id);
    try {
      const res = await fetch(`/api/music/playlists?id=${encodeURIComponent(track.id)}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error || "Unable to remove track.");
        return;
      }
      setTracks((prev) => prev.filter((item) => item.id !== track.id));
      if (nowPlaying?.key === track.id) {
        setIsPlaying(false);
        setNowPlaying(null);
      }
      toast.success(`Removed "${track.track_title}" from ${track.playlist_type} playlist.`);
    } catch {
      toast.error("Unable to remove track.");
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/music"
          className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Music Tracker
        </Link>
      </div>

      {/* Header */}
      <div className="rounded-2xl border border-border/60 bg-card/60 px-6 py-5 backdrop-blur-xl shadow-xl">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
              <ListMusic className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                {activeType} Playlist
              </h1>
              <p className="text-xs text-muted-foreground">
                {countByType[activeType]} saved {countByType[activeType] === 1 ? "track" : "tracks"}
              </p>
            </div>
          </div>

          {/* Type Playlist Tabs */}
          <div className="flex flex-wrap items-center rounded-lg border border-border/70 bg-background/60 p-1">
            {MUSIC_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setActiveType(type)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                  activeType === type
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-white"
                }`}
              >
                {type}
                <span className="ml-1.5 font-mono text-[10px] opacity-75">
                  {countByType[type]}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
        <Input
          type="text"
          placeholder={`Search tracks in ${activeType} playlist...`}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9 h-10 border-border/70 bg-card/70 focus-visible:ring-primary"
        />
      </div>

      {/* Tracklist */}
      {visibleTracks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/60 bg-card/30 p-12 text-center">
          <ListMusic className="h-10 w-10 text-muted-foreground/40 mx-auto mb-2" />
          <p className="text-sm font-semibold text-white">No tracks in {activeType} playlist yet</p>
          <p className="text-xs text-muted-foreground mt-1">
            Open any {activeType} artist page and click &quot;Add to {activeType}&quot; or the + icon on any track.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border/60 bg-card/50 shadow-xl backdrop-blur-xl">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-border/60 bg-muted/40 text-xs uppercase font-bold text-muted-foreground tracking-wider">
                <tr>
                  <th className="w-12 px-4 py-3 text-center">#</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Release</th>
                  <th className="w-20 px-4 py-3 text-right">
                    <Clock className="ml-auto h-3.5 w-3.5" />
                  </th>
                  <th className="w-16 px-4 py-3 text-center">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/35">
                {visibleTracks.map((track, idx) => {
                  const isThisPlaying = isPlaying && nowPlaying?.key === track.id;
                  const isLoadingPreview = loadingPreviewId === track.id;

                  return (
                    <tr
                      key={track.id}
                      className="group hover:bg-muted/20 transition-colors"
                    >
                      <td className="px-4 py-3 text-center font-mono text-xs text-muted-foreground">
                        <button
                          type="button"
                          disabled={isLoadingPreview}
                          onClick={() => handlePlayTrack(track)}
                          aria-label={`Play ${track.track_title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:text-white"
                        >
                          {isLoadingPreview ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                          ) : isThisPlaying ? (
                            <Pause className="h-3.5 w-3.5 fill-primary text-primary" />
                          ) : (
                            <>
                              <span className="group-hover:hidden">{idx + 1}</span>
                              <Play className="hidden h-3.5 w-3.5 fill-white text-white group-hover:block ml-0.5" />
                            </>
                          )}
                        </button>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted/50">
                            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                              <Disc className="h-4 w-4" />
                            </div>
                            {track.cover_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={track.cover_url}
                                alt={track.track_title}
                                className="absolute inset-0 h-full w-full object-cover"
                                onError={(e) => { e.currentTarget.style.display = "none"; }}
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <div className={`truncate font-bold text-sm ${isThisPlaying ? "text-primary" : "text-white"}`}>
                              {track.track_title}
                            </div>
                            <div className="truncate text-xs text-muted-foreground">
                              {track.artist_id ? (
                                <Link href={`/music/${track.artist_id}`} className="hover:text-white hover:underline">
                                  {track.track_artists || track.artist_name}
                                </Link>
                              ) : (
                                track.track_artists || track.artist_name
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {track.release_title}
                      </td>

                      <td className="px-4 py-3 text-right font-mono text-xs text-muted-foreground">
                        {formatDuration(track.duration_sec)}
                      </td>

                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          disabled={removingId === track.id}
                          onClick={() => handleRemove(track)}
                          aria-label={`Remove ${track.track_title}`}
                          className="rounded-lg p-1.5 text-muted-foreground hover:bg-red-500/10 hover:text-red-400 transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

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
