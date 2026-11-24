"use client";

import { useEffect, useRef, useState } from 'react';
import type { WatchServer } from '@/lib/watch-types';

export function NguoncPlayer({ title, servers }: { title: string; servers: WatchServer[] }) {
  const [server, setServer] = useState(0);
  const [episode, setEpisode] = useState(0);
  const [direct, setDirect] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const selected = servers[server]?.episodes[episode];
  const source = selected && (direct || !selected.embed) ? selected.video : null;
  useEffect(() => {
    const element = video.current;
    if (!source || !element) return;
    let cancelled = false;
    let destroy = () => {};
    if (/\.m3u8(?:\?|$)/i.test(source) && !element.canPlayType('application/vnd.apple.mpegurl')) {
      import('hls.js').then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) { setError('This browser cannot play this stream. Choose another server.'); return; }
        const hls = new Hls(); destroy = () => hls.destroy();
        hls.on(Hls.Events.ERROR, (_, data) => { if (data.fatal) { setError('The stream could not load. Retry or choose another server.'); hls.destroy(); } });
        hls.loadSource(source); hls.attachMedia(element);
      }).catch(() => { if (!cancelled) setError('Unable to load the player.'); });
    } else element.src = source;
    return () => { cancelled = true; destroy(); element.pause(); element.removeAttribute('src'); element.load(); };
  }, [source, retry]);
  if (!selected) return <div className="rounded-2xl border border-border p-12 text-center text-muted-foreground">No playable episodes are available from NguonC yet.</div>;
  return <section aria-label="NguonC player" className="mb-12 space-y-4">
    <div className="flex flex-wrap items-center gap-3"><h2 className="mr-auto text-xl font-bold">Now watching · {selected.name}</h2><button className="rounded-lg border border-border px-3 py-2 text-sm hover:border-primary" onClick={() => { setError(''); setRetry(value => value + 1); }}>Reload player</button>{selected.embed && selected.video && <button className="rounded-lg border border-border px-3 py-2 text-sm" onClick={() => { setDirect(!direct); setError(''); }}>{direct ? 'Embedded player' : 'Direct player'}</button>}</div>
    <div className="aspect-video overflow-hidden rounded-2xl border border-border bg-black">{source ? <video key={source} ref={video} controls playsInline preload="metadata" className="h-full w-full" onError={() => setError('Video playback failed. Retry or choose another server.')} /> : <iframe key={`${selected.embed}-${retry}`} src={selected.embed!} title={`${title} — ${selected.name}`} className="h-full w-full" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowFullScreen sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="strict-origin-when-cross-origin" />}</div>
    {error && <p role="alert" className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
    <p className="text-xs text-muted-foreground">If the provider player is unavailable, reload or try another server.{selected.embed && <> <a href={selected.embed} target="_blank" rel="noreferrer" className="text-primary underline">Open source player</a></>}</p>
    <div className="flex flex-wrap gap-2" aria-label="Servers">{servers.map((item, index) => <button key={index} aria-pressed={server === index} onClick={() => { setServer(index); setEpisode(0); setDirect(false); setError(''); }} className={`rounded-lg border px-4 py-2 text-sm ${server === index ? 'border-primary bg-primary/15 text-primary' : 'border-border bg-card'}`}>{item.name}</button>)}</div>
    <div className="max-h-72 overflow-y-auto rounded-xl border border-border bg-card/50 p-4"><h3 className="mb-3 text-sm font-bold">Episodes</h3><div className="flex flex-wrap gap-2">{servers[server].episodes.map((item, index) => <button key={`${item.slug}-${index}`} aria-pressed={episode === index} onClick={() => { setEpisode(index); setError(''); }} className={`min-w-12 rounded-lg border px-3 py-2 text-sm ${episode === index ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:border-primary'}`}>{item.name}</button>)}</div></div>
  </section>;
}
