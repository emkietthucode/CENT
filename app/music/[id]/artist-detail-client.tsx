"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Disc,
  ExternalLink,
  Calendar,
  Layers,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import type { MusicArtist } from "@/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface ArtistDetailClientProps {
  artist: MusicArtist;
}

export function ArtistDetailClient({ artist: initialArtist }: ArtistDetailClientProps) {
  const [artist, setArtist] = useState<MusicArtist>(initialArtist);
  const [isSyncing, setIsSyncing] = useState(false);
  const [filterType, setFilterType] = useState<string>("all");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const releases = artist.releases ?? [];

  const filteredReleases = releases.filter((rel) => {
    if (filterType === "all") return true;
    return rel.type === filterType;
  });

  const handleSync = async () => {
    setIsSyncing(true);
    setSyncError(null);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/music/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: artist.id }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        // Refetch detailed artist with releases
        const detailRes = await fetch(`/api/music/artist/${artist.id}`);
        const detailJson = await detailRes.json();
        if (detailJson.success && detailJson.data) {
          setArtist(detailJson.data);
        } else {
          setArtist(json.data);
        }
        const releaseCount = typeof json.releasesCount === "number" ? json.releasesCount : 0;
        setSyncMessage(`Synced ${releaseCount} Spotify releases.`);
      } else {
        setSyncError(json.error || "Unable to sync Spotify releases. Please try again.");
      }
    } catch (err) {
      console.error("Failed to sync artist detail:", err);
      setSyncError("Unable to sync Spotify releases. Please try again.");
    } finally {
      setIsSyncing(false);
    }
  };

  const formatFollowers = (count: number | null) => {
    if (!count) return null;
    if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
    if (count >= 1_000) return `${(count / 1_000).toFixed(0)}K`;
    return String(count);
  };

  const getReleaseTypeColor = (type: string) => {
    switch (type) {
      case "album":
        return "bg-purple-500/15 text-purple-300 border-purple-500/30";
      case "ep":
        return "bg-blue-500/15 text-blue-300 border-blue-500/30";
      case "single":
        return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
      default:
        return "bg-muted text-muted-foreground border-border/50";
    }
  };

  const statusLabel = artist.status === "done" ? "Done" : artist.status === "in_progress" ? "In Progress" : "To Do";
  const statusClass = artist.status === "done"
    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
    : artist.status === "in_progress"
      ? "border-amber-500/35 bg-amber-500/10 text-amber-300"
      : "border-sky-500/35 bg-sky-500/10 text-sky-300";

  return (
    <div className="space-y-8 pb-16">
      {/* Navigation & Actions */}
      <div className="flex items-center justify-between">
        <Link
          href="/music"
          className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Music Tracker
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

      {syncError && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {syncError}
        </div>
      )}

      {syncMessage && !syncError && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-300">
          {syncMessage}
        </div>
      )}

      {/* Artist Banner Header */}
      <div className="relative overflow-hidden rounded-3xl border border-border/60 bg-card/60 p-6 md:p-8 backdrop-blur-2xl shadow-2xl">
        <div className="absolute top-0 right-0 -mt-16 -mr-16 h-80 w-80 rounded-full bg-primary/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center">
          {/* Avatar */}
          <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl border-2 border-border/70 bg-muted/60 overflow-hidden shadow-2xl">
            {artist.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={artist.image_url}
                alt={artist.artist_name}
                className="h-full w-full object-cover"
              />
            ) : (
              <Disc className="h-12 w-12 text-muted-foreground" />
            )}
          </div>

          {/* Metadata */}
          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl md:text-4xl font-black text-white tracking-tight">
                {artist.artist_name}
              </h1>
              {artist.spotify_url && (
                <a
                  href={artist.spotify_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1DB954] hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Spotify Profile
                </a>
              )}
            </div>

            {/* Genres & Followers */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {artist.genres && artist.genres.map((genre) => (
                <Badge
                  key={genre}
                  variant="outline"
                  className="border-border/60 bg-background/50 text-muted-foreground capitalize"
                >
                  {genre}
                </Badge>
              ))}
              {artist.follower_count ? (
                <span className="font-mono text-white/80">
                  • {formatFollowers(artist.follower_count)} Followers
                </span>
              ) : null}
            </div>

            {/* Automatic status */}
            <div className="pt-1 flex items-center gap-3">
              <span className="text-xs font-medium text-muted-foreground">Status:</span>
              <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-bold ${statusClass}`}>{statusLabel}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Discography Header & Filter */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Disc className="h-5 w-5 text-primary" />
            Discography ({releases.length})
          </h2>
          <p className="text-xs text-muted-foreground">
            Complete list of Albums, EPs, and Singles stored in database
          </p>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center rounded-lg border border-border/70 bg-card/60 p-1">
          {[
            { id: "all", label: "All Releases" },
            { id: "album", label: "Albums" },
            { id: "ep", label: "EPs" },
            { id: "single", label: "Singles" },
          ].map((tab) => (
            <button
              key={tab.id}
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

      {/* Discography Grid */}
      {filteredReleases.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/60 bg-card/30 p-12 text-center">
          <Disc className="h-10 w-10 text-muted-foreground/40 mx-auto mb-2" />
          <p className="text-sm font-semibold text-white">No releases found</p>
          <p className="text-xs text-muted-foreground mt-1">
            Click &quot;Sync Discography&quot; above to fetch all releases from Spotify into the database.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {filteredReleases.map((release) => (
            <div
              key={release.id}
              className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border/60 bg-card/50 p-3 shadow-lg backdrop-blur-xl transition-all duration-300 hover:-translate-y-1 hover:border-primary/50"
            >
              {/* Cover Art */}
              <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-border/50 bg-muted/60 mb-3">
                {release.cover_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={release.cover_url}
                    alt={release.title}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-muted-foreground/50">
                    <Disc className="h-10 w-10" />
                  </div>
                )}

                {/* Type Badge on image */}
                <div className="absolute top-2 left-2">
                  <Badge
                    variant="outline"
                    className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 border ${getReleaseTypeColor(
                      release.type
                    )}`}
                  >
                    {release.type}
                  </Badge>
                </div>
              </div>

              {/* Info */}
              <div className="space-y-1 min-w-0">
                <h4 className="font-bold text-white text-xs leading-snug line-clamp-2 group-hover:text-primary transition-colors">
                  {release.title}
                </h4>
                <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                  <span>{release.year}</span>
                  {release.total_tracks > 1 && (
                    <span>{release.total_tracks} tracks</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
