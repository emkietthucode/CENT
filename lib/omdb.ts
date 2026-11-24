export interface OMDBRatings {
  imdb?: string;
  rottenTomatoes?: string;
  metacritic?: string;
}

export interface OmdbRatingSource {
  Source: string;
  Value: string;
}

/** Subset of the OMDb response used by CENT, plus fields added by the ratings pipeline. */
export interface OmdbResponse {
  Response: "True" | "False";
  Error?: string;
  Title?: string;
  Year?: string;
  Type?: string;
  Genre?: string;
  Runtime?: string;
  Country?: string;
  imdbID?: string;
  imdbRating?: string;
  imdbVotes?: string;
  Metascore?: string;
  Ratings?: OmdbRatingSource[];
  /** "agregarr" when the IMDb rating and votes came from the Agregarr fallback. */
  source?: string;
  /** Set once Country has been replaced with TMDB production countries. */
  countrySource?: "tmdb";
  [key: string]: unknown;
}

export function parseOMDBRatings(data: OmdbResponse | null | undefined): OMDBRatings {
  if (!data) return {};
  const ratings: OMDBRatings = {};

  if (data.imdbRating && data.imdbRating !== "N/A") {
    ratings.imdb = data.imdbRating;
  }

  if (data.Ratings && Array.isArray(data.Ratings)) {
    const rt = data.Ratings.find((r) => r.Source === "Rotten Tomatoes");
    if (rt) ratings.rottenTomatoes = rt.Value; // e.g. "85%"

    const meta = data.Ratings.find((r) => r.Source === "Metacritic");
    if (meta) ratings.metacritic = meta.Value.split("/")[0]; // e.g. "72"
  }
  
  if (!ratings.metacritic && data.Metascore && data.Metascore !== "N/A") {
    ratings.metacritic = data.Metascore;
  }
  
  return ratings;
}

/**
 * Fetch OMDB data via Next.js API Route (/api/omdb) with localStorage fallback.
 */
export async function getOmdbData(
  tmdbId: number,
  title: string,
  year: number | null,
  mediaType: "movie" | "tv"
): Promise<OmdbResponse | null> {
  const now = new Date();
  // Movie and TV IDs overlap on TMDB, so the media type is part of the key.
  const localKey = `omdb_cache_${mediaType}_${tmdbId}`;

  // 1. Check LocalStorage First (Client-only)
  try {
    if (typeof window !== "undefined") {
      const localStr = localStorage.getItem(localKey);
      if (localStr) {
        const parsed = JSON.parse(localStr);
        const updatedAt = new Date(parsed.updated_at);
        const diffTime = Math.abs(now.getTime() - updatedAt.getTime());
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        if (diffDays <= 7) {
          const res = parsed.response;
          const hasRating = res && res.Response === "True" && res.imdbRating && res.imdbRating !== "N/A";
          if (hasRating) {
            return res;
          }
        }
      }
    }
  } catch {}

  const saveLocal = (response: OmdbResponse) => {
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem(
          localKey,
          JSON.stringify({
            response,
            updated_at: now.toISOString(),
          })
        );
      }
    } catch {}
  };

  // 2. Fetch from API Route if cache missed or expired
  try {
    const params = new URLSearchParams({ tmdbId: String(tmdbId), title, mediaType });
    if (year) params.set("year", String(year));
    const res = await fetch(`/api/omdb?${params.toString()}`);

    if (res.ok) {
      const omdbResponse: OmdbResponse = await res.json();
      saveLocal(omdbResponse);
      return omdbResponse;
    }
  } catch (err) {
    console.warn("API route failed:", err);
  }

  return null;
}
