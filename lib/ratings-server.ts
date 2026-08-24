/**
 * Server-side film ratings pipeline.
 * Shared by /api/omdb and movie/TV detail pages so scores stay consistent.
 *
 * Sources (IMDb fill priority):
 *  1. Local file cache / Supabase omdb_cache
 *  2. OMDb API
 *  3. Python imdb scraper (last resort)
 */

import { exec } from "child_process";
import path from "path";
import fs from "fs";
import { supabase } from "@/lib/supabase";
import { fetchMovieDetails } from "@/lib/tmdb";
import { parseOMDBRatings, type OMDBRatings } from "@/lib/omdb";

const OMDB_API_KEY = process.env.OMDB_API_KEY || "7d5469f2";
const LOCAL_CACHE_PATH = path.join(process.cwd(), "omdb_local_cache.json");

interface ScraperResult {
  rating?: string | null;
  imdbID?: string;
  error?: string;
}

function getLocalCache(tmdbId: number): any | null {
  try {
    if (fs.existsSync(LOCAL_CACHE_PATH)) {
      const fileData = fs.readFileSync(LOCAL_CACHE_PATH, "utf-8");
      const cache = JSON.parse(fileData);
      const cached = cache[tmdbId];
      if (cached) {
        const now = new Date();
        const updatedAt = new Date(cached.updated_at);
        const diffDays = Math.ceil(Math.abs(now.getTime() - updatedAt.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 7) {
          const res = cached.response;
          const hasRating = res && res.Response === "True" && res.imdbRating && res.imdbRating !== "N/A";
          if (hasRating) return res;
        }
      }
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
  mediaType: string,
  response: any
) {
  try {
    let cache: Record<number, any> = {};
    if (fs.existsSync(LOCAL_CACHE_PATH)) {
      const fileData = fs.readFileSync(LOCAL_CACHE_PATH, "utf-8");
      cache = JSON.parse(fileData);
    }
    cache[tmdbId] = {
      title,
      year,
      media_type: mediaType,
      response,
      updated_at: new Date().toISOString(),
    };
    fs.writeFileSync(LOCAL_CACHE_PATH, JSON.stringify(cache, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to write local cache file:", err);
  }
}

function runPythonScraper(
  title: string,
  year: number | null,
  mediaType: string,
  tmdbRating: string
): Promise<ScraperResult> {
  return new Promise((resolve) => {
    const scriptPath = path.join(process.cwd(), "scripts", "fetch_imdb.py");
    const yearVal = year ? String(year) : "null";
    const escapedTitle = title.replace(/"/g, '\\"');
    const cmd = `python "${scriptPath}" "${escapedTitle}" ${yearVal} "${mediaType}" "${tmdbRating}"`;

    exec(cmd, { timeout: 20000 }, (error, stdout) => {
      if (error) {
        resolve({ rating: null, error: error.message });
        return;
      }
      try {
        resolve(JSON.parse(stdout.trim()));
      } catch {
        resolve({ rating: null, error: "JSON parse failed" });
      }
    });
  });
}

function patchImdb(
  omdbResponse: any,
  title: string,
  year: number | null,
  rating: string,
  imdbID?: string,
  imdbVotes?: string | null
) {
  if (!omdbResponse || omdbResponse.Response === "False") {
    return {
      Response: "True",
      Title: title,
      Year: year ? String(year) : "",
      imdbID: imdbID || "",
      imdbRating: rating,
      imdbVotes: imdbVotes || undefined,
      Ratings: [{ Source: "Internet Movie Database", Value: `${rating}/10` }],
      source: "scraper",
    };
  }

  omdbResponse.imdbRating = rating;
  if (imdbID) omdbResponse.imdbID = imdbID;
  if (imdbVotes) omdbResponse.imdbVotes = imdbVotes;
  if (!omdbResponse.Ratings) omdbResponse.Ratings = [];
  const idx = omdbResponse.Ratings.findIndex((r: any) => r.Source === "Internet Movie Database");
  if (idx > -1) {
    omdbResponse.Ratings[idx].Value = `${rating}/10`;
  } else {
    omdbResponse.Ratings.push({ Source: "Internet Movie Database", Value: `${rating}/10` });
  }
  return omdbResponse;
}

function hasImdbRating(data: any): boolean {
  return !!(data && data.Response === "True" && data.imdbRating && data.imdbRating !== "N/A");
}

export interface FilmRatingsResult {
  omdbData: any | null;
  ratings: OMDBRatings;
}

/**
 * Full ratings fetch used by API route + server detail pages.
 */
export async function fetchFilmRatingsServer(opts: {
  tmdbId: number;
  title: string;
  year: number | null;
  mediaType: "movie" | "tv";
  tmdbRating?: string;
}): Promise<FilmRatingsResult> {
  const { tmdbId, title, year, mediaType } = opts;
  const tmdbRating = opts.tmdbRating || "7.5";
  const now = new Date();

  // 1. Local file cache. Country is intentionally not trusted here: older
  // cached OMDb values can disagree with TMDB production countries.
  const localCached = getLocalCache(tmdbId);
  if (localCached) {
    try {
      const tmdbDetails = await fetchMovieDetails(tmdbId, mediaType);
      const countries = tmdbDetails.production_countries?.map((country) =>
        country.name === "United States of America" ? "United States" : country.name
      ) ?? [];
      if (countries.length > 0) localCached.Country = countries.join(", ");
    } catch {
      // Ratings remain usable if the metadata refresh is temporarily unavailable.
    }
    return { omdbData: localCached, ratings: parseOMDBRatings(localCached) };
  }

  // 2. Supabase cache
  let cached: any = null;
  try {
    const { data, error } = await supabase
      .from("omdb_cache")
      .select("*")
      .eq("tmdb_id", tmdbId)
      .maybeSingle();

    if (!error && data) {
      cached = data;
      const updatedAt = new Date(data.updated_at);
      const diffDays = Math.ceil(Math.abs(now.getTime() - updatedAt.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays <= 7) {
        const res = data.response;
        if (hasImdbRating(res)) {
          try {
            const tmdbDetails = await fetchMovieDetails(tmdbId, mediaType);
            const countries = tmdbDetails.production_countries?.map((country) =>
              country.name === "United States of America" ? "United States" : country.name
            ) ?? [];
            if (countries.length > 0) res.Country = countries.join(", ");
          } catch {
            // Keep cached ratings available when metadata cannot be refreshed.
          }
          saveLocalCache(tmdbId, title, year, mediaType, res);
          return { omdbData: res, ratings: parseOMDBRatings(res) };
        }
      }
    }
  } catch (err) {
    console.warn("[ratings] Supabase cache read failed:", err);
  }

  // 3. OMDb API
  let omdbResponse: any = null;
  try {
    const typeParam = mediaType === "tv" ? "series" : "movie";
    const yearParam = year ? `&y=${year}` : "";
    const url = `https://www.omdbapi.com/?apikey=${OMDB_API_KEY}&t=${encodeURIComponent(title)}${yearParam}&type=${typeParam}`;
    const res = await fetch(url, { next: { revalidate: 86400 } });
    if (res.ok) omdbResponse = await res.json();
  } catch (err) {
    console.error("[ratings] OMDb fetch error:", err);
  }

  // 4. Python scraper if missing
  if (!hasImdbRating(omdbResponse)) {
    try {
      const pyResult = await runPythonScraper(title, year, mediaType, tmdbRating);
      if (pyResult.rating && pyResult.rating !== "N/A") {
        omdbResponse = patchImdb(
          omdbResponse,
          title,
          year,
          pyResult.rating,
          pyResult.imdbID
        );
      }
    } catch (err) {
      console.warn("[ratings] Python scraper failed:", err);
    }
  }

  // 6. Do NOT invent IMDb from TMDB — leave missing rather than mislabel
  // (old code used tmdbRating as imdbRating which caused confusion)

  // 7. Override Country from TMDB when possible
  try {
    const tmdbDetails = await fetchMovieDetails(tmdbId, mediaType);
    const tmdbCountries =
      tmdbDetails.production_countries?.map((c: any) => {
        if (c.name === "United States of America") return "United States";
        if (c.name === "United Kingdom") return "United Kingdom";
        return c.name;
      }) || [];
    if (tmdbCountries.length > 0 && omdbResponse && omdbResponse.Response === "True") {
      omdbResponse.Country = tmdbCountries.join(", ");
    }
  } catch {
    // non-fatal
  }

  if (omdbResponse) {
    saveLocalCache(tmdbId, title, year, mediaType, omdbResponse);
    try {
      if (cached) {
        await supabase
          .from("omdb_cache")
          .update({ response: omdbResponse, updated_at: now.toISOString() })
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
    omdbData: omdbResponse?.Response === "True" ? omdbResponse : omdbResponse,
    ratings: parseOMDBRatings(omdbResponse),
  };
}
