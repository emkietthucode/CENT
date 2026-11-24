import 'server-only';
import type { WatchServer } from '@/lib/watch-types';

export interface NguoncTitle {
  slug: string;
  name: string;
  originalName: string;
  poster: string | null;
  quality: string;
  language: string;
  episode: string;
}
export interface NguoncDetail extends NguoncTitle {
  description: string;
  director: string;
  casts: string;
  duration: string;
  servers: WatchServer[];
}
function text(value: unknown): string { return typeof value === 'string' ? value : ''; }
function url(value: unknown): string | null {
  try { const parsed = new URL(text(value)); return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed.href : null; } catch { return null; }
}
function title(item: Record<string, unknown>): NguoncTitle {
  return { slug: text(item.slug), name: text(item.name), originalName: text(item.original_name), poster: url(item.poster_url) || url(item.thumb_url), quality: text(item.quality), language: text(item.language), episode: text(item.current_episode) };
}
async function request(path: string) {
  const response = await fetch(`https://phim.nguonc.com${path}`, { next: { revalidate: 1800 }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('NguonC is unavailable. Please try again.');
  const data = await response.json();
  if (data.status !== 'success' && data.status !== true) throw new Error('NguonC could not load this content.');
  return data;
}
export async function getNguoncCatalog(query: string, page: number) {
  const data = await request(query ? `/api/films/search?keyword=${encodeURIComponent(query)}&page=${page}` : `/api/films/phim-moi-cap-nhat?page=${page}`);
  const items: NguoncTitle[] = (Array.isArray(data.items) ? data.items : []).map(title).filter((item: NguoncTitle) => /^[a-z0-9-]+$/i.test(item.slug));
  return { items, totalPages: Math.max(1, Number(data.paginate?.total_page) || 1) };
}
export async function getNguoncDetail(slug: string): Promise<NguoncDetail> {
  if (!/^[a-z0-9-]{1,200}$/i.test(slug)) throw new Error('Invalid movie address.');
  const data = await request(`/api/film/${encodeURIComponent(slug)}`);
  if (!data.movie) throw new Error('This title is not available on NguonC.');
  const movie = data.movie;
  const servers: WatchServer[] = (Array.isArray(movie.episodes) ? movie.episodes : []).map((server: { server_name?: string; items?: Record<string, unknown>[] }) => ({
    name: text(server.server_name),
    episodes: (Array.isArray(server.items) ? server.items : []).map(item => ({ name: text(item.name), slug: text(item.slug), embed: url(item.embed), video: url(item.m3u8) || url(item.link_m3u8) })).filter(item => item.embed || item.video),
  })).filter((server: WatchServer) => server.episodes.length);
  return { ...title(movie), slug, description: text(movie.description).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'), director: text(movie.director), casts: text(movie.casts), duration: text(movie.time), servers };
}
