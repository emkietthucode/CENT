import Link from 'next/link';
import { getNguoncDetail } from '@/lib/nguonc-watch';
import { NguoncPlayer } from '@/components/nguonc-player';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  try { const film = await getNguoncDetail((await params).slug); return { title: `${film.name} — Watch` }; } catch { return { title: 'Watch — NguonC' }; }
}
export default async function WatchDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  let film;
  try { film = await getNguoncDetail(slug); } catch {
    return <div className="py-16"><h1 className="text-2xl font-bold">Unable to load this title</h1><p className="my-4 text-muted-foreground">NguonC may be temporarily unavailable or this title has been removed.</p><Link href="/watch" className="text-primary underline">Back to browse</Link></div>;
  }
  return <>
    <Link href="/watch" className="text-sm text-primary">← Browse movies & series</Link>
    <div className="my-6 grid gap-6 sm:grid-cols-[160px_1fr]">{film.poster && <img src={film.poster} alt={film.name} className="hidden w-40 rounded-xl sm:block" />}
      <div><h1 className="text-3xl font-black">{film.name}</h1><p className="mt-2 text-lg text-muted-foreground">{film.originalName}</p><p className="mt-3 text-sm text-primary">{[film.quality, film.language, film.episode, film.duration].filter(Boolean).join(' · ')}</p><p className="mt-4 max-w-4xl whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{film.description}</p>{film.director && <p className="mt-3 text-sm">Director: {film.director}</p>}{film.casts && <p className="mt-2 text-sm text-muted-foreground">Cast: {film.casts}</p>}</div>
    </div>
    <NguoncPlayer key={slug} title={film.name} servers={film.servers} />
  </>;
}
