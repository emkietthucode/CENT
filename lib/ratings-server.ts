/**
 * Server-side film ratings pipeline.
 * Shared by /api/omdb and movie/TV detail pages so scores stay consistent.
 *
 * Sources (IMDb fill priority):
 *  1. Local file cache / Supabase omdb_cache
 *  2. OMDb API
 *  3. Agregarr, which serves IMDb's daily ratings dataset by IMDb ID (fills the IMDb score only)
 */

import "server-only";
import path from "path";
import fs from "fs";
import { supabase } from "@/lib/supabase";
import { fetchIMDbId, fetchMovieDetails } from "@/lib/tmdb";
import { parseOMDBRatings, type OMDBRatings, type OmdbResponse } from "@/lib/omdb";
import { fetchOmdb } from "@/lib/omdb-server";

const LOCAL_CACHE_PATH = path.join(process.cwd(), "omdb_local_cache.json");
const IS_SERVERLESS_READONLY = Boolean(process.env.VERCEL);
const CACHE_MAX_AGE_DAYS = 7;

type MediaType = "movie" | "tv";

interface LocalCacheEntry {
  title: string;
  year: number | null;
  media_type: string;
  response: OmdbResponse;
  updated_at: string;
}

interface AgregarrRating {
  imdbId: string;
  rating: number | null;
  votes: number | null;
}

/** Movie and TV IDs overlap on TMDB, so cache entries are keyed by both. */
function cacheKey(tmdbId: number, mediaType: MediaType): string {
  return `${mediaType}-${tmdbId}`;
}

function isFresh(updatedAt: string): boolean {
  const ageMs = Math.abs(Date.now() - new Date(updatedAt).getTime());
  return Math.ceil(ageMs / (1000 * 60 * 60 * 24)) <= CACHE_MAX_AGE_DAYS;
}

function hasImdbRating(data: OmdbResponse | null | undefined): data is OmdbResponse {
  return !!(data && data.Response === "True" && data.imdbRating && data.imdbRating !== "N/A");
}

function readLocalCacheFile(): Record<string, LocalCacheEntry> {
  if (!fs.existsSync(LOCAL_CACHE_PATH)) return {};
  return JSON.parse(fs.readFileSync(LOCAL_CACHE_PATH, "utf-8"));
}

function getLocalCache(tmdbId: number, mediaType: MediaType): OmdbResponse | null {
  try {
    const cache = readLocalCacheFile();
    // Older entries were keyed by TMDB ID only; accept them only when the media type matches.
    const legacy = cache[String(tmdbId)];
    const cached = cache[cacheKey(tmdbId, mediaType)]
      ?? (legacy?.media_type === mediaType ? legacy : undefined);
    if (cached && isFresh(cached.updated_at) && hasImdbRating(cached.response)) {
      return cached.response;
    }
  } catch (err) {
    console.error("Failed to read local cache file:", err);
  }
  return null;
}

function saveLocalCache(
  tmdbId: number,
  title: string,
  year: number | null,
  mediaType: MediaType,
  response: OmdbResponse
) {
  if (IS_SERVERLESS_READONLY) return;
  try {
    const cache = readLocalCacheFile();
    cache[cacheKey(tmdbId, mediaType)] = {
      title,
      year,
      media_type: mediaType,
      response,
      updated_at: new Date().toISOString(),
    };
    // Write to a temp file first so an interrupted write cannot corrupt the cache.
    const tmpPath = `${LOCAL_CACHE_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(cache, null, 2), "utf-8");
    fs.renameSync(tmpPath, LOCAL_CACHE_PATH);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === "EROFS") return;
    console.error("Failed to write local cache file:", err);
  }
}

function sameTitle(a: string, b: string | undefined): boolean {
  const normalize = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  return !!b && normalize(a) === normalize(b);
}

/**
 * Looks a title up by its exact IMDb ID. OMDb's title search returns the closest match,
 * which can be another film ("Se7en" matched a podcast episode), so it is only used when
 * TMDB has no IMDb ID, and its result is kept only if the title is the same.
 */
async function fetchOmdbForTitle(
  imdbId: string | null,
  title: string,
  year: number | null,
  mediaType: MediaType
): Promise<OmdbResponse | null> {
  if (imdbId) return fetchOmdb<OmdbResponse>({ i: imdbId });

  const match = await fetchOmdb<OmdbResponse>({
    t: title,
    type: mediaType === "tv" ? "series" : "movie",
    ...(year ? { y: String(year) } : {}),
  });
  return match?.Response === "True" && !sameTitle(title, match.Title) ? null : match;
}

async function fetchAgregarrRating(imdbId: string): Promise<{ rating: string; votes: string } | null> {
  try {
    const res = await fetch(`https://api.agregarr.org/api/ratings?id=${imdbId}`, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const rows: AgregarrRating[] = await res.json();
    const match = Array.isArray(rows) ? rows.find((row) => row.imdbId === imdbId) : undefined;
    if (!match || typeof match.rating !== "number") return null;
    return {
      rating: match.rating.toFixed(1),
      votes: typeof match.votes === "number" ? match.votes.toLocaleString("en-US") : "N/A",
    };
  } catch (err) {
    console.warn("[ratings] Agregarr request failed:", err instanceof Error ? err.message : err);
    return null;
  }
}

function patchImdb(
  omdbResponse: OmdbResponse | null,
  title: string,
  year: number | null,
  imdbID: string,
  { rating, votes }: { rating: string; votes: string }
): OmdbResponse {
  if (!omdbResponse || omdbResponse.Response !== "True") {
    return {
      Response: "True",
      Title: title,
      Year: year ? String(year) : "",
      imdbID,
      imdbRating: rating,
      imdbVotes: votes,
      Ratings: [{ Source: "Internet Movie Database", Value: `${rating}/10` }],
      source: "agregarr",
    };
  }

  omdbResponse.imdbRating = rating;
  omdbResponse.imdbVotes = votes;
  omdbResponse.imdbID = imdbID;
  omdbResponse.source = "agregarr";
  if (!omdbResponse.Ratings) omdbResponse.Ratings = [];
  const idx = omdbResponse.Ratings.findIndex((r) => r.Source === "Internet Movie Database");
  if (idx > -1) {
    omdbResponse.Ratings[idx].Value = `${rating}/10`;
  } else {
    omdbResponse.Ratings.push({ Source: "Internet Movie Database", Value: `${rating}/10` });
  }
  return omdbResponse;
}

/**
 * OMDb country data can disagree with TMDB production countries, so Country is
 * replaced once and marked; cached responses that are already marked skip the TMDB call.
 */
async function applyTmdbCountries(
  response: OmdbResponse,
  tmdbId: number,
  mediaType: MediaType
): Promise<boolean> {
  if (response.Response !== "True" || response.countrySource === "tmdb") return false;
  try {
    const tmdbDetails = await fetchMovieDetails(tmdbId, mediaType);
    const countries = tmdbDetails.production_countries?.map((country) =>
      country.name === "United States of America" ? "United States" : country.name
    ) ?? [];
    if (countries.length === 0) return false;
    response.Country = countries.join(", ");
    response.countrySource = "tmdb";
    return true;
  } catch {
    // Ratings remain usable if the metadata refresh is temporarily unavailable.
    return false;
  }
}

export interface FilmRatingsResult {
  omdbData: OmdbResponse | null;
  ratings: OMDBRatings;
}

/**
 * Full ratings fetch used by API route + server detail pages.
 */
export async function fetchFilmRatingsServer(opts: {
  tmdbId: number;
  title: string;
  year: number | null;
  mediaType: MediaType;
}): Promise<FilmRatingsResult> {
  const { tmdbId, title, year, mediaType } = opts;
  const now = new Date();

  // 1. Local file cache
  const localCached = getLocalCache(tmdbId, mediaType);
  if (localCached) {
    if (await applyTmdbCountries(localCached, tmdbId, mediaType)) {
      saveLocalCache(tmdbId, title, year, mediaType, localCached);
    }
    return { omdbData: localCached, ratings: parseOMDBRatings(localCached) };
  }

  // 2. Supabase cache (tmdb_id is unique there, so a row for the other media type is a miss)
  let cachedRowExists = false;
  try {
    const { data, error } = await supabase
      .from("omdb_cache")
      .select("media_type, response, updated_at")
      .eq("tmdb_id", tmdbId)
      .maybeSingle();

    if (!error && data) {
      cachedRowExists = true;
      const res = data.response as OmdbResponse | null;
      if (data.media_type === mediaType && isFresh(data.updated_at) && hasImdbRating(res)) {
        await applyTmdbCountries(res, tmdbId, mediaType);
        saveLocalCache(tmdbId, title, year, mediaType, res);
        return { omdbData: res, ratings: parseOMDBRatings(res) };
      }
    }
  } catch (err) {
    console.warn("[ratings] Supabase cache read failed:", err);
  }

  // 3. OMDb API, trying each configured key
  const tmdbImdbId = await fetchIMDbId(tmdbId, mediaType).catch(() => null);
  let omdbResponse = await fetchOmdbForTitle(tmdbImdbId, title, year, mediaType);

  const omdbImdbId = omdbResponse?.Response === "True" ? omdbResponse.imdbID : undefined;

  // 4. Agregarr when OMDb has no IMDb score, which is common for new releases
  if (!hasImdbRating(omdbResponse)) {
    const imdbId = tmdbImdbId ?? omdbImdbId;
    const fallback = imdbId ? await fetchAgregarrRating(imdbId) : null;
    if (imdbId && fallback) {
      omdbResponse = patchImdb(omdbResponse, title, year, imdbId, fallback);
    }
  }

  // 5. Override Country from TMDB when possible
  if (omdbResponse) await applyTmdbCountries(omdbResponse, tmdbId, mediaType);

  if (omdbResponse) {
    saveLocalCache(tmdbId, title, year, mediaType, omdbResponse);
    try {
      if (cachedRowExists) {
        await supabase
          .from("omdb_cache")
          .update({ title, year, media_type: mediaType, response: omdbResponse, updated_at: now.toISOString() })
          .eq("tmdb_id", tmdbId);
      } else {
        await supabase.from("omdb_cache").insert({
          tmdb_id: tmdbId,
          title,
          year,
          media_type: mediaType,
          response: omdbResponse,
          updated_at: now.toISOString(),
        });
      }
    } catch (dbWriteErr) {
      console.warn("[ratings] Supabase cache write skipped:", dbWriteErr);
    }
  }

  return {
    omdbData: omdbResponse,
    ratings: parseOMDBRatings(omdbResponse),
  };
}
