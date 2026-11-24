import Link from 'next/link';
import type { ReactNode } from 'react';

export default function WatchLayout({ children }: { children: ReactNode }) {
  return <div className="cinematic-shell min-h-screen bg-background">
    <header className="border-b border-border bg-background/90"><nav className="cinematic-container flex h-16 items-center justify-between gap-4">
      <Link href="/watch" className="text-xl font-black tracking-widest text-primary">CENT <span className="text-white">WATCH</span></Link>
      <div className="flex gap-5 text-sm"><Link href="/watch" className="hover:text-primary">Browse</Link><Link href="/" className="text-muted-foreground hover:text-white">Back to tracker</Link></div>
    </nav></header>
    <main className="cinematic-container py-8">{children}</main>
    <footer className="cinematic-container border-t border-border py-8 text-sm text-muted-foreground">Movie information and playback provided by <a href="https://phim.nguonc.com/" target="_blank" rel="noreferrer" className="text-primary underline">NguonC</a>.</footer>
  </div>;
}
