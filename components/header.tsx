"use client";

import Link from "next/link";
import { Search, Plus, User } from "lucide-react";
import { Input } from "@/components/ui/input";

interface HeaderProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onLogClick: () => void;
}

export function Header({ searchQuery, onSearchChange, onLogClick }: HeaderProps) {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-border/70 bg-background/90 backdrop-blur-xl supports-[backdrop-filter]:bg-background/75">
      <div className="cinematic-container flex h-16 items-center justify-between">
        {/* Logo */}
        <div className="flex items-center">
          <Link href="/" className="group flex items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.svg"
              alt="CEnt"
              width={120}
              height={60}
              className="h-10 w-auto max-w-none transition-transform duration-300 group-hover:scale-[1.02] md:h-[60px]"
            />
          </Link>
        </div>

        {/* Center Navigation (Film specific) */}
        <div className="hidden items-center gap-1 md:flex">
          {/* Static Account Indicator */}
          <div className="flex items-center gap-2 rounded-full border border-border/70 bg-card/70 px-3 py-1.5 text-sm text-muted-foreground select-none shadow-inner backdrop-blur-sm">
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/15">
              <User className="h-3.5 w-3.5 text-primary" />
            </div>
            <span className="font-semibold text-white">FILMFAN_01</span>
          </div>

          {/* Navigation Links */}
          <nav className="flex items-center gap-4 pl-4">
            <Link href="/watch" className="text-sm font-semibold uppercase tracking-[0.22em] text-muted-foreground hover:text-primary transition-colors">Watch</Link>
            <Link
              href="/tv-series"
              className="text-sm font-semibold uppercase tracking-[0.22em] text-muted-foreground hover:text-primary transition-colors"
            >
              TV Series
            </Link>
            <Link
              href="/watchlist"
              className="text-sm font-semibold uppercase tracking-[0.22em] text-muted-foreground hover:text-primary transition-colors"
            >
              Watchlist
            </Link>
            <Link
              href="/diary"
              className="text-sm font-semibold uppercase tracking-[0.22em] text-muted-foreground hover:text-primary transition-colors"
            >
              Diary
            </Link>
            <Link
              href="/recap"
              className="text-sm font-semibold uppercase tracking-[0.22em] text-primary hover:brightness-110 transition-colors"
            >
              Recap
            </Link>
          </nav>
        </div>

        {/* Right side: Search + Log Button */}
        <div className="flex items-center gap-3">
          {/* Search */}
          <div className="relative hidden md:block">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
            <Input
              type="text"
              placeholder="Search films..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              className="h-8 w-[220px] rounded-full border border-border/70 bg-card/80 pl-8 pr-3 text-sm text-white placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-primary focus-visible:ring-offset-0"
            />
          </div>

          {/* Mobile search */}
          <button className="flex h-8 w-8 items-center justify-center rounded-sm text-muted-foreground hover:text-white transition-colors md:hidden">
            <Search className="h-4 w-4" />
          </button>

          {/* Log Button */}
          <button
            onClick={onLogClick}
            className="flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground transition-all hover:brightness-105 active:scale-95"
          >
            <Plus className="h-4 w-4" />
            LOG
          </button>
        </div>
      </div>
    </header>
  );
}
