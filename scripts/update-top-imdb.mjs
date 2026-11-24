/**
 * Regenerates lib/top-imdb-data.json. Run by .github/workflows/update-top-imdb.yml
 * every month, or manually with `npm run update:top-imdb`.
 *
 * IMDb has no free chart API, so the list is computed: TMDB's top-rated movies form
 * the pool, TMDB's imdb_id links each one to its exact OMDb record, and movies are
 * ranked with IMDb's published Top 250 formula. The existing file is kept unless a
 * complete list was produced.
 *
 * Requires NEXT_PUBLIC_TMDB_API_KEY and OMDB_API_KEY. OMDb's free tier allows 1000
 * requests per day; the default pool uses about 600.
 */

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const TMDB_KEY = process.env.NEXT_PUBLIC_TMDB_API_KEY;
const OMDB_KEY = process.env.OMDB_API_KEY;

const { values: args } = parseArgs({
  options: {
    pages: { type: "string", default: "30" }, // 20 movies per TMDB page
    min: { type: "string", default: "200" }, // fewer results than this keeps the old file
    out: { type: "string" },
  },
});

const OUTPUT_PATH =
  args.out ?? join(dirname(fileURLToPath(import.meta.url)), "..", "lib", "top-imdb-data.json");
const LIST_SIZE = 250;
const MIN_IMDB_VOTES = 25000; // IMDb's own Top 250 eligibility threshold
const MIN_RUNTIME = 40;
const DOCUMENTARY_GENRE = 99;
const CONCURRENCY = 5;

/** Fatal errors stop the run so that a partial list never replaces the current one. */
class FatalError extends Error {}

async function getJson(url, label) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(url);
    if (res.ok) return res.json();
    if (res.status === 401) throw new FatalError(`${label}: API key was rejected`);
    if (res.status === 404) return null;
    if (res.status !== 429 && res.status < 500) throw new Error(`${label}: HTTP ${res.status}`);
    await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
  }
  throw new Error(`${label}: too many failed attempts`);
}

function tmdbUrl(path, params = {}) {
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  url.search = new URLSearchParams({ api_key: TMDB_KEY, language: "en-US", ...params }).toString();
  return url;
}

function nativePoster(details) {
  const lang = details.original_language;
  if (!lang || lang === "en") return details.poster_path ?? null;
  const posters = (details.images?.posters ?? []).filter((p) => p.iso_639_1 === lang);
  posters.sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
  return posters[0]?.file_path ?? details.poster_path ?? null;
}

/** Returns a ranked-list candidate, or null when the movie is not eligible. */
async function buildCandidate(movie) {
  const details = await getJson(
    tmdbUrl(`/movie/${movie.id}`, {
      append_to_response: "external_ids,images",
      include_image_language: `${movie.original_language || "en"},en,null`,
    }),
    `TMDB movie ${movie.id}`
  );
  const imdbId = details?.external_ids?.imdb_id;
  if (!imdbId) return null;
  if (details.genres?.some((g) => g.id === DOCUMENTARY_GENRE)) return null;
  if (details.runtime && details.runtime < MIN_RUNTIME) return null;

  const omdbUrl = new URL("https://www.omdbapi.com/");
  omdbUrl.search = new URLSearchParams({ apikey: OMDB_KEY, i: imdbId }).toString();
  const omdb = await getJson(omdbUrl, `OMDb ${imdbId}`);
  if (omdb?.Response === "False" && /limit/i.test(omdb.Error ?? "")) {
    throw new FatalError("OMDb daily request limit reached");
  }
  if (omdb?.Response !== "True" || omdb.Type !== "movie") return null;
  // TMDB tags some concert films as Music only; OMDb still lists them as documentaries.
  if (/documentary/i.test(omdb.Genre ?? "")) return null;

  const rating = parseFloat(omdb.imdbRating);
  const votes = parseInt(String(omdb.imdbVotes).replace(/,/g, ""), 10);
  if (!Number.isFinite(rating) || !(votes >= MIN_IMDB_VOTES)) return null;

  const releaseDate = details.release_date || movie.release_date || "";
  return {
    rating,
    votes,
    entry: {
      id: movie.id,
      title: details.title || movie.title,
      year: parseInt(releaseDate.substring(0, 4), 10) || 0,
      poster_path: nativePoster(details),
      imdbRating: omdb.imdbRating,
      media_type: "movie",
      vote_average: details.vote_average ?? 0,
      vote_count: details.vote_count ?? 0,
      release_date: releaseDate,
    },
  };
}

async function buildCandidates(pool) {
  const candidates = [];
  let failed = 0;
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < pool.length) {
        const movie = pool[next++];
        try {
          const candidate = await buildCandidate(movie);
          if (candidate) candidates.push(candidate);
        } catch (err) {
          if (err instanceof FatalError) throw err;
          failed += 1;
          console.warn(err.message);
        }
      }
    })
  );
  return { candidates, failed };
}

/** WR = (v / (v + m)) * R + (m / (v + m)) * C */
function rank(candidates) {
  const mean = candidates.reduce((sum, c) => sum + c.rating, 0) / candidates.length;
  const weighted = (c) =>
    (c.votes / (c.votes + MIN_IMDB_VOTES)) * c.rating +
    (MIN_IMDB_VOTES / (c.votes + MIN_IMDB_VOTES)) * mean;
  return candidates
    .map((c) => ({ ...c, score: weighted(c) }))
    .sort((a, b) => b.score - a.score || b.votes - a.votes);
}

async function main() {
  if (!TMDB_KEY || !OMDB_KEY) {
    throw new FatalError("NEXT_PUBLIC_TMDB_API_KEY and OMDB_API_KEY are required");
  }

  const pool = new Map();
  for (let page = 1; page <= Number(args.pages); page += 1) {
    const data = await getJson(tmdbUrl("/movie/top_rated", { page: String(page) }), `TMDB page ${page}`);
    for (const movie of data?.results ?? []) pool.set(movie.id, movie);
  }
  console.log(`Pool: ${pool.size} movies from TMDB`);

  const { candidates, failed } = await buildCandidates([...pool.values()]);
  console.log(`Eligible: ${candidates.length}, failed lookups: ${failed}`);

  const minimum = Number(args.min);
  if (candidates.length < minimum) {
    throw new FatalError(`Only ${candidates.length} eligible movies (need ${minimum}); keeping the current list`);
  }

  const list = rank(candidates).slice(0, LIST_SIZE).map((c) => c.entry);
  writeFileSync(OUTPUT_PATH, `${JSON.stringify(list, null, 2)}\n`, "utf-8");
  console.log(`Wrote ${list.length} movies. First: ${list[0].title}`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
