import Link from 'next/link';
import { getNguoncCatalog } from '@/lib/nguonc-watch';

export const metadata = { title: 'Watch — NguonC' };
export default async function WatchPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const params = await searchParams;
  const query = typeof params.q === 'string' ? params.q.trim().slice(0, 150) : '';
  const page = Math.min(10000, Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1));
  let catalog: Awaited<ReturnType<typeof getNguoncCatalog>> | null = null;
  let error = '';
  try { catalog = await getNguoncCatalog(query, page); } catch (cause) { error = cause instanceof Error ? cause.message : 'Unable to load movies.'; }
  const pageUrl = (value: number) => `/watch?${new URLSearchParams({ ...(query ? { q: query } : {}), page: String(value) })}`;
  return <>
    <div className="mb-8 rounded-2xl border border-border bg-card/60 p-6 sm:p-10"><p className="text-xs font-bold uppercase tracking-[0.3em] text-primary">Stream with NguonC</p><h1 className="mt-3 text-3xl font-black sm:text-5xl">Find your next watch.</h1><p className="mt-3 text-muted-foreground">Movies and series, straight from NguonC.</p>
      <form action="/watch" className="mt-6 flex gap-2"><input name="q" defaultValue={query} aria-label="Search NguonC movies and series" placeholder="Search by Vietnamese or original title…" maxLength={150} className="min-w-0 flex-1 rounded-xl border border-border bg-background px-4 py-3" /><button className="rounded-xl bg-primary px-5 py-3 font-bold text-primary-foreground">Search</button></form>
    </div>
    <h2 className="mb-5 text-xl font-bold">{query ? `Results for “${query}”` : 'Recently updated'}</h2>
    {error && <div role="alert" className="rounded-xl border border-border p-6"><p>{error}</p><Link href={pageUrl(page)} className="mt-3 inline-block text-primary underline">Try again</Link></div>}
    {catalog && !catalog.items.length && <p className="py-12 text-muted-foreground">No titles found. Try another name.</p>}
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">{catalog?.items.map(item => <Link key={item.slug} href={`/watch/${item.slug}`} prefetch={false} className="group overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-primary">
      <div className="relative aspect-[2/3] overflow-hidden bg-muted">{item.poster ? <img src={item.poster} alt={item.name} loading="lazy" className="h-full w-full object-cover transition-transform group-hover:scale-105" /> : <div className="flex h-full items-center justify-center p-4 text-center text-muted-foreground">{item.name}</div>}<span className="absolute left-2 top-2 rounded bg-black/80 px-2 py-1 text-[10px] font-bold text-white">{item.quality || 'NguonC'}</span></div>
      <div className="p-3"><h3 className="line-clamp-2 font-bold group-hover:text-primary">{item.name}</h3><p className="mt-1 truncate text-xs text-muted-foreground">{item.originalName}</p><p className="mt-2 text-[10px] text-primary">{[item.episode, item.language].filter(Boolean).join(' · ')}</p></div>
    </Link>)}</div>
    {catalog && <nav aria-label="Catalog pages" className="my-8 flex items-center justify-center gap-6">{page > 1 && <Link href={pageUrl(page - 1)} className="text-primary">Previous</Link>}<span className="text-sm text-muted-foreground">Page {page} / {catalog.totalPages}</span>{page < catalog.totalPages && <Link href={pageUrl(page + 1)} className="text-primary">Next</Link>}</nav>}
  </>;
}
