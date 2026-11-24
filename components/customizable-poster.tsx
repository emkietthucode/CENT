"use client";

import { useState } from "react";
import Image from "next/image";
import { Edit2 } from "lucide-react";
import { ArtworkCustomizer } from "./artwork-customizer";

interface CustomizablePosterProps {
  tmdbId: number;
  mediaType: "movie" | "tv";
  title: string;
  defaultPosterPath: string | null;
  defaultBackdropPath: string | null;
  currentPosterPath: string | null;
  currentBackdropPath: string | null;
  posterUrl: string;
}

export function CustomizablePoster({
  tmdbId,
  mediaType,
  title,
  defaultPosterPath,
  defaultBackdropPath,
  currentPosterPath,
  currentBackdropPath,
  posterUrl,
}: CustomizablePosterProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <div 
        onClick={() => setIsOpen(true)}
        className="group relative aspect-[2/3] w-[112px] cursor-pointer overflow-hidden rounded-xl border border-border/60 shadow-2xl shadow-black/85 sm:w-[200px] sm:rounded-2xl"
      >
        <Image 
          src={posterUrl} 
          alt={title} 
          fill 
          className="object-cover group-hover:scale-105 transition-transform duration-500" 
          priority 
          sizes="(min-width: 640px) 200px, 112px"
        />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/65 opacity-0 backdrop-blur-[1px] transition-opacity duration-300 group-hover:opacity-100">
          <div className="scale-90 rounded-full bg-primary/90 p-2 text-primary-foreground shadow-lg shadow-primary/20 transition-transform duration-300 group-hover:scale-100">
            <Edit2 className="h-4 w-4 stroke-[2.5]" />
          </div>
          <span className="text-[10px] font-black uppercase tracking-widest text-primary">
            Edit Artwork
          </span>
        </div>
      </div>

      <ArtworkCustomizer
        tmdbId={tmdbId}
        mediaType={mediaType}
        defaultPosterPath={defaultPosterPath}
        defaultBackdropPath={defaultBackdropPath}
        currentPosterPath={currentPosterPath}
        currentBackdropPath={currentBackdropPath}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
      />
    </>
  );
}

