import "server-only";

const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const API_KEY = process.env.NEXT_PUBLIC_TMDB_API_KEY ?? "";

export interface RecapMediaMeta {
  genres: string[];
  countries: string[];
  language: string | null;
  runtimeMinutes: number; // movies: runtime; TV: episode_run_time * episodes (capped reasonably)
  backdrop_path: string | null;
}

const metaCache = new Map<string, RecapMediaMeta>();

const COUNTRY_NAME_MAP: Record<string, string> = {
  US: "USA",
  KR: "South Korea",
  JP: "Japan",
  VN: "Vietnam",
  GB: "UK",
  FR: "France",
  CN: "China",
  TW: "Taiwan",
  HK: "Hong Kong",
  TH: "Thailand",
  DE: "Germany",
  CA: "Canada",
  AU: "Australia",
  ES: "Spain",
  IT: "Italy",
  IN: "India",
};

function formatCountryName(codeOrName: string): string {
  const upper = codeOrName.trim().toUpperCase();
  return COUNTRY_NAME_MAP[upper] ?? codeOrName.trim();
}

async function fetchSingleMeta(
  mediaType: "movie" | "tv",
  tmdbId: number
): Promise<RecapMediaMeta | null> {
  if (!API_KEY || !Number.isInteger(tmdbId) || tmdbId <= 0) return null;
  const cacheKey = `${mediaType}-${tmdbId}`;
  const cached = metaCache.get(cacheKey);
  if (cached) return cached;

  try {
    const endpoint = mediaType === "tv" ? `/tv/${tmdbId}` : `/movie/${tmdbId}`;
    const res = await fetch(
      `${TMDB_BASE_URL}${endpoint}?api_key=${API_KEY}&language=en-US`,
      { next: { revalidate: 604800 } }
    );
    if (!res.ok) return null;
    const raw = (await res.json()) as {
      genres?: { id: number; name: string }[];
      origin_country?: string[];
      production_countries?: { iso_3166_1?: string; name?: string }[];
      original_language?: string;
      runtime?: number;
      episode_run_time?: number[];
      number_of_episodes?: number;
      number_of_seasons?: number;
      backdrop_path?: string | null;
    };

    const genres = (raw.genres ?? [])
      .map((g) => g.name?.trim())
      .filter((name): name is string => Boolean(name));

    const countryCodes =
      Array.isArray(raw.origin_country) && raw.origin_country.length > 0
        ? raw.origin_country
        : (raw.production_countries ?? [])
            .map((c) => c.iso_3166_1 || c.name || "")
            .filter(Boolean);

    const countries = [...new Set(countryCodes.map(formatCountryName))].slice(0, 2);

    let runtimeMinutes = 0;
    if (mediaType === "movie") {
      runtimeMinutes = typeof raw.runtime === "number" && raw.runtime > 0 ? raw.runtime : 110;
    } else {
      const epMin =
        Array.isArray(raw.episode_run_time) && raw.episode_run_time[0] > 0
          ? raw.episode_run_time[0]
          : 48;
      // Estimate 1 logged season (~10-16 eps) rather than multiplying all seasons of a 10-season show
      const epsPerSeason =
        raw.number_of_episodes && raw.number_of_seasons && raw.number_of_seasons > 0
          ? Math.round(raw.number_of_episodes / raw.number_of_seasons)
          : raw.number_of_episodes || 12;
      runtimeMinutes = Math.min(24, Math.max(4, epsPerSeason)) * epMin;
    }

    const meta: RecapMediaMeta = {
      genres,
      countries,
      language: raw.original_language ? raw.original_language.toUpperCase() : null,
      runtimeMinutes,
      backdrop_path: raw.backdrop_path ?? null,
    };

    if (metaCache.size >= 1500) metaCache.delete(metaCache.keys().next().value!);
    metaCache.set(cacheKey, meta);
    return meta;
  } catch {
    return null;
  }
}

/**
 * Enrich a list of unique (media_type, tmdb_id) entries with TMDB genres, countries,
 * runtime estimates, and backdrops in bounded parallel batches.
 */
export async function enrichRecapMediaMeta(
  items: { media_type: "movie" | "tv"; tmdb_id: number }[]
): Promise<Record<string, RecapMediaMeta>> {
  const unique = new Map<string, { media_type: "movie" | "tv"; tmdb_id: number }>();
  for (const item of items) {
    if (!item.tmdb_id || (item.media_type !== "movie" && item.media_type !== "tv")) continue;
    const key = `${item.media_type}-${item.tmdb_id}`;
    if (!unique.has(key)) unique.set(key, item);
  }

  const list = [...unique.entries()];
  const result: Record<string, RecapMediaMeta> = {};
  const BATCH_SIZE = 15;

  for (let i = 0; i < list.length; i += BATCH_SIZE) {
    const batch = list.slice(i, i + BATCH_SIZE);
    const fetched = await Promise.all(
      batch.map(async ([key, item]) => {
        const meta = await fetchSingleMeta(item.media_type, item.tmdb_id);
        return [key, meta] as const;
      })
    );
    for (const [key, meta] of fetched) {
      if (meta) result[key] = meta;
    }
  }

  return result;
}
