"use client";

import Link from "next/link";
import { Heart, Github, Film } from "lucide-react";

export function Footer() {
  return (
    <footer className="relative mt-20 border-t border-border/70 bg-background/80 text-muted-foreground select-none">
      {/* Decorative top gradient line */}
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-accent via-primary to-indigo-400" />

      <div className="cinematic-container py-12">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-6">
          {/* Logo & Description Column */}
          <div className="md:col-span-2 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2 group">
              <div className="flex h-7 w-[92px] items-center justify-center overflow-hidden rounded-[12px] border border-border/60 bg-card/70 px-2 shadow-inner transition-transform duration-300 group-hover:scale-[1.03]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logo.svg"
                  alt="CEnt"
                  className="h-full w-full object-cover object-center"
                />
              </div>
              <span className="text-lg font-black text-white tracking-[0.28em] uppercase transition-colors duration-200 group-hover:text-primary">
                CEnt
              </span>
            </Link>
            <p className="text-sm max-w-sm leading-relaxed text-muted-foreground/80">
              Your personal entertainment dashboard. Track films, TV, music, and the stories that shape your watch-and-listen journey.
            </p>
          </div>

          {/* Quick Links Column */}
          <div className="space-y-4">
            <h4 className="text-xs font-black uppercase tracking-[0.28em] text-white">Navigation</h4>
            <ul className="space-y-2.5 text-sm">
              <li><Link href="/watch" className="hover:text-white transition-colors duration-200">Watch Movies</Link></li>
              <li>
                <Link href="/" className="hover:text-white transition-colors duration-200">
                  Discover Movies
                </Link>
              </li>
              <li>
                <Link href="/tv-series" className="hover:text-white transition-colors duration-200">
                  TV Series
                </Link>
              </li>
              <li>
                <Link href="/diary" className="hover:text-white transition-colors duration-200">
                  Diary
                </Link>
              </li>
              <li>
                <Link href="/watchlist" className="hover:text-white transition-colors duration-200">
                  Watchlist
                </Link>
              </li>
              <li>
                <Link href="/top-250-imdb" className="hover:text-white transition-colors duration-200">
                  IMDb Top 250
                </Link>
              </li>
            </ul>
          </div>

          {/* Music & Tools Column */}
          <div className="space-y-4">
            <h4 className="text-xs font-black uppercase tracking-[0.28em] text-white">Explore</h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link href="/music" className="transition-colors duration-200 hover:text-white">
                  Music Library
                </Link>
              </li>
              <li>
                <Link href="/tools" className="transition-colors duration-200 hover:text-white">
                  Tools & Mapper
                </Link>
              </li>
            </ul>
          </div>

          {/* Integration & Tech Info Column */}
          <div className="space-y-4">
            <h4 className="text-xs font-black uppercase tracking-[0.28em] text-white">API Sources</h4>
            <div className="space-y-3 text-xs leading-relaxed">
              <p>
                Film data and images are powered by{" "}
                <a
                  href="https://www.themoviedb.org"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-white underline decoration-border transition-all duration-200 hover:text-primary hover:decoration-primary"
                >
                  TMDB
                </a>.
              </p>
              <p>
                Ratings and extra metadata are dynamically fetched from the{" "}
                <a
                  href="http://www.omdbapi.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-white underline decoration-border transition-all duration-200 hover:text-indigo-300 hover:decoration-indigo-300"
                >
                  OMDb API
                </a>.
              </p>
            </div>
          </div>
        </div>

        {/* Bottom Section */}
        <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-border/40 pt-8 text-xs md:flex-row">
          <div className="flex items-center gap-1 select-none">
            <span>© 2026 CEnt. Made with</span>
            <Heart className="h-3.5 w-3.5 fill-red-400 text-red-400 animate-pulse" />
            <span>for entertainment lovers.</span>
          </div>

          <div className="flex items-center gap-6">
            <a
              href="https://github.com"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 hover:text-white transition-colors duration-200"
            >
              <Github className="h-4 w-4" />
              <span>GitHub</span>
            </a>
            <span className="text-border/40">|</span>
            <div className="flex items-center gap-1 text-[10px] uppercase font-bold tracking-wider text-muted-foreground/50">
              <Film className="h-3 w-3" />
              <span>Version 0.4</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
