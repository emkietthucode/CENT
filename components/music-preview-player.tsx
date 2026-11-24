"use client";

import { useEffect, useRef, useState } from "react";
import { Disc, Pause, Play, Volume2, X } from "lucide-react";

export interface PreviewTrackNowPlaying {
  key: string;
  title: string;
  artists: string;
  coverUrl: string | null;
  previewUrl: string;
}

interface MusicPreviewPlayerProps {
  track: PreviewTrackNowPlaying | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onEnded: () => void;
  onClose: () => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function MusicPreviewPlayer({
  track,
  isPlaying,
  onTogglePlay,
  onEnded,
  onClose,
}: MusicPreviewPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(30);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !track) return;

    if (audio.src !== track.previewUrl) {
      audio.src = track.previewUrl;
      audio.currentTime = 0;
    }

    if (isPlaying) {
      audio.play().catch(() => {
        /* Browser autoplay policy or expired preview URL handled gracefully */
      });
    } else {
      audio.pause();
    }
  }, [track, isPlaying]);

  if (!track) return null;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="fixed bottom-4 left-1/2 z-50 w-[min(92vw,680px)] -translate-x-1/2 rounded-2xl border border-border/80 bg-card/95 px-4 py-3 shadow-2xl backdrop-blur-2xl">
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 30)}
        onEnded={onEnded}
      />

      <div className="flex items-center gap-3.5">
        <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-border/60 bg-muted/60">
          <div className="flex h-full w-full items-center justify-center text-muted-foreground">
            <Disc className="h-5 w-5" />
          </div>
          {track.coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={track.coverUrl}
              alt={track.title}
              className="absolute inset-0 h-full w-full object-cover"
              onError={(e) => { e.currentTarget.style.display = "none"; }}
            />
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-white">{track.title}</div>
              <div className="truncate text-[11px] text-muted-foreground">{track.artists}</div>
            </div>
            <span className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
              30s Preview
            </span>
          </div>

          <div className="mt-1.5 flex items-center gap-2">
            <span className="w-7 text-[10px] font-mono text-muted-foreground">
              {formatTime(currentTime)}
            </span>
            <button
              type="button"
              aria-label="Seek preview"
              onClick={(e) => {
                const audio = audioRef.current;
                if (!audio || !duration) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                audio.currentTime = ratio * duration;
                setCurrentTime(audio.currentTime);
              }}
              className="group relative h-1.5 flex-1 overflow-hidden rounded-full bg-border/70"
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-100"
                style={{ width: `${progressPct}%` }}
              />
            </button>
            <span className="w-7 text-right text-[10px] font-mono text-muted-foreground">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Volume2 className="h-3.5 w-3.5 text-muted-foreground hidden sm:block" />
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pause preview" : "Play preview"}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105"
          >
            {isPlaying ? <Pause className="h-4 w-4 fill-black" /> : <Play className="h-4 w-4 fill-black ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview player"
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted/60 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
