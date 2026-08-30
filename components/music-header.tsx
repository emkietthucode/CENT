import Link from "next/link";
import { Disc3 } from "lucide-react";

export function MusicHeader() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/70 bg-background/90 backdrop-blur-xl">
      <div className="cinematic-container flex h-16 items-center justify-between">
        <Link href="/" className="group flex items-center" aria-label="Back to CEnt home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.svg"
            alt="CEnt"
            width={120}
            height={60}
            className="h-10 w-auto max-w-none transition-transform duration-300 group-hover:scale-[1.02] md:h-[60px]"
          />
        </Link>
        <div className="flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-primary">
          <Disc3 className="h-4 w-4" />
          Private Music
        </div>
      </div>
    </header>
  );
}
