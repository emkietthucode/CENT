import type { DiaryEntry } from "@/types";
import type { RecapMediaMeta } from "@/lib/recap-tmdb-server";

export type { RecapMediaMeta };

export interface ParsedDiaryEntry extends DiaryEntry {
  watchedDateObj: Date | null;
  watchedYear: number | null;
  watchedMonth: number | null; // 0-11
  watchedIsoDay: string | null; // YYYY-MM-DD
}

export interface DirectorStat {
  name: string;
  count: number;
  avgRating: number;
}

export interface CountStat {
  name: string;
  count: number;
  percent: number;
}

export interface HighestGroupStat {
  key: string;
  label: string;
  code?: string;
  subtitle: string;
  count: number;
  avgRating: number;
  winner: ParsedDiaryEntry;
  runnersUp: ParsedDiaryEntry[];
  topEntries: ParsedDiaryEntry[];
  winnerBackdrop: string | null;
}

export interface RecapStats {
  year: number | "all";
  entries: ParsedDiaryEntry[];
  total: number;
  movieCount: number;
  tvCount: number;
  movieAvgRating: number;
  tvAvgRating: number;
  estimatedHours: number;
  prevYearTotal: number | null;
  yoyPercent: number | null;
  ratedCount: number;
  avgRating: number;
  fiveStarCount: number;
  highRatedCount: number; // >= 4.0
  likedCount: number;
  rewatchCount: number;
  reviewCount: number;
  monthlyCounts: number[]; // length 12 (Jan..Dec)
  peakMonthIndex: number; // 0..11
  peakMonthCount: number;
  busiestDay: { label: string; count: number } | null;
  longestStreakDays: number;
  ratingDistribution: { rating: number; count: number }[];
  topGenres: CountStat[];
  topCountries: CountStat[];
  topDirectors: DirectorStat[];
  eraBreakdown: { label: string; count: number }[];
  topEraLabel: string;
  firstWatch: ParsedDiaryEntry | null;
  lastWatch: ParsedDiaryEntry | null;
  topMovies: ParsedDiaryEntry[];
  topTvSeries: ParsedDiaryEntry[];
  moviePosterPool: ParsedDiaryEntry[];
  tvPosterPool: ParsedDiaryEntry[];
  releaseYear: number;
  releaseCount: number;
  releaseAvgRating: number;
  releasePosterPool: ParsedDiaryEntry[];
  highestByCategory: HighestGroupStat[];
  highestByGenre: HighestGroupStat[];
  highestByNation: HighestGroupStat[];
  heroBackdropPath: string | null;
}

const COUNTRY_CODE_MAP: Record<string, string> = {
  "united states": "US",
  "united states of america": "US",
  "usa": "US",
  "south korea": "KR",
  "korea": "KR",
  "japan": "JP",
  "vietnam": "VN",
  "viet nam": "VN",
  "united kingdom": "UK",
  "uk": "UK",
  "france": "FR",
  "china": "CN",
  "hong kong": "HK",
  "taiwan": "TW",
  "thailand": "TH",
  "canada": "CA",
  "germany": "DE",
  "spain": "ES",
  "italy": "IT",
  "australia": "AU",
  "india": "IN",
  "sweden": "SE",
  "denmark": "DK",
  "norway": "NO",
  "mexico": "MX",
  "brazil": "BR",
  "philippines": "PH",
  "indonesia": "ID",
  "singapore": "SG",
  "malaysia": "MY",
  "ireland": "IE",
  "new zealand": "NZ",
  "belgium": "BE",
  "netherlands": "NL",
  "poland": "PL",
  "russia": "RU",
  "turkey": "TR",
  "argentina": "AR",
};

const ASIAN_COUNTRIES = new Set([
  "South Korea",
  "Japan",
  "Vietnam",
  "China",
  "Hong Kong",
  "Taiwan",
  "Thailand",
  "India",
  "Philippines",
  "Indonesia",
  "Singapore",
  "Malaysia",
]);

export function getCountryCode(name: string): string {
  const lower = name.trim().toLowerCase();
  if (COUNTRY_CODE_MAP[lower]) return COUNTRY_CODE_MAP[lower];
  const letters = name.replace(/[^A-Za-z]/g, "").toUpperCase();
  return letters.slice(0, 2) || "GL";
}

export const MIN_RECAP_YEAR = 2021;

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

export const MONTH_SHORT_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export const MONTH_FULL_LABELS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function parseWatchedOn(raw: string | null | undefined): Date | null {
  if (!raw) return null;
  const trimmed = raw.trim();

  const iso = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]) - 1;
    const d = Number(iso[3]);
    if (m >= 0 && m <= 11 && d >= 1 && d <= 31) {
      return new Date(Date.UTC(y, m, d));
    }
  }

  const dmy = trimmed.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (dmy) {
    const d = Number(dmy[1]);
    const m = MONTH_MAP[dmy[2].toLowerCase()];
    const y = Number(dmy[3]);
    if (m !== undefined && d >= 1 && d <= 31) {
      return new Date(Date.UTC(y, m, d));
    }
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
  }
  return null;
}

export function parseDiaryEntries(entries: DiaryEntry[]): ParsedDiaryEntry[] {
  return entries.map((entry) => {
    const dateObj = parseWatchedOn(entry.watched_on);
    const watchedYear = dateObj ? dateObj.getUTCFullYear() : null;
    const watchedMonth = dateObj ? dateObj.getUTCMonth() : null;
    const watchedIsoDay = dateObj
      ? `${dateObj.getUTCFullYear()}-${String(dateObj.getUTCMonth() + 1).padStart(2, "0")}-${String(dateObj.getUTCDate()).padStart(2, "0")}`
      : null;
    return {
      ...entry,
      watchedDateObj: dateObj,
      watchedYear,
      watchedMonth,
      watchedIsoDay,
    };
  });
}

/**
 * Only return 2021 and newer (per user preference; older logs remain part of All Time).
 */
export function getAvailableRecapYears(parsed: ParsedDiaryEntry[]): number[] {
  const years = new Set<number>();
  for (const e of parsed) {
    if (e.watchedYear && e.watchedYear >= MIN_RECAP_YEAR) years.add(e.watchedYear);
  }
  return [...years].sort((a, b) => b - a);
}

function computeLongestStreak(isoDays: string[]): number {
  const unique = [...new Set(isoDays)].sort();
  if (unique.length === 0) return 0;
  let best = 1;
  let cur = 1;
  for (let i = 1; i < unique.length; i += 1) {
    const prev = Date.parse(`${unique[i - 1]}T00:00:00Z`);
    const next = Date.parse(`${unique[i]}T00:00:00Z`);
    const diffDays = Math.round((next - prev) / 86_400_000);
    if (diffDays === 1) {
      cur += 1;
      if (cur > best) best = cur;
    } else if (diffDays > 1) {
      cur = 1;
    }
  }
  return best;
}

function dedupeSortedTop(list: ParsedDiaryEntry[]): ParsedDiaryEntry[] {
  const seen = new Set<string>();
  return [...list]
    .sort((a, b) => {
      if ((b.rating ?? 0) !== (a.rating ?? 0)) return (b.rating ?? 0) - (a.rating ?? 0);
      if (Number(Boolean(b.liked)) !== Number(Boolean(a.liked))) return Number(Boolean(b.liked)) - Number(Boolean(a.liked));
      if (Number(Boolean(b.poster_path)) !== Number(Boolean(a.poster_path))) {
        return Number(Boolean(b.poster_path)) - Number(Boolean(a.poster_path));
      }
      return (b.watchedDateObj?.getTime() ?? 0) - (a.watchedDateObj?.getTime() ?? 0);
    })
    .filter((e) => {
      const k = `${e.media_type}-${e.tmdb_id}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

function avgOf(list: ParsedDiaryEntry[]): number {
  const rated = list.filter((e) => typeof e.rating === "number" && e.rating > 0);
  if (rated.length === 0) return 0;
  return Math.round((rated.reduce((s, e) => s + e.rating, 0) / rated.length) * 100) / 100;
}

function makeHighestGroup(
  key: string,
  label: string,
  list: ParsedDiaryEntry[],
  metaByKey: Record<string, RecapMediaMeta>,
  subtitle?: string,
  code?: string
): HighestGroupStat | null {
  const ranked = dedupeSortedTop(list);
  if (ranked.length === 0) return null;
  const winner = ranked[0];
  const avg = avgOf(ranked);
  const winnerMeta = metaByKey[`${winner.media_type}-${winner.tmdb_id}`];
  return {
    key,
    label,
    code,
    subtitle: subtitle ?? `${ranked.length} title${ranked.length === 1 ? "" : "s"}${avg > 0 ? ` · Avg ${avg.toFixed(2)}★` : ""}`,
    count: ranked.length,
    avgRating: avg,
    winner,
    runnersUp: ranked.slice(1, 5),
    topEntries: ranked.slice(0, 10),
    winnerBackdrop: winnerMeta?.backdrop_path ?? null,
  };
}

export function buildHighestByGenre(
  entries: ParsedDiaryEntry[],
  metaByKey: Record<string, RecapMediaMeta>,
  limit = 12
): HighestGroupStat[] {
  const map = new Map<string, ParsedDiaryEntry[]>();
  for (const e of entries) {
    const meta = metaByKey[`${e.media_type}-${e.tmdb_id}`];
    if (!meta || meta.genres.length === 0) continue;
    for (const g of meta.genres) {
      const bucket = map.get(g);
      if (bucket) bucket.push(e);
      else map.set(g, [e]);
    }
  }
  const groups: HighestGroupStat[] = [];
  for (const [genre, list] of map.entries()) {
    const g = makeHighestGroup(`genre:${genre}`, genre, list, metaByKey);
    if (g) groups.push(g);
  }
  return groups
    .sort((a, b) => b.count - a.count || b.winner.rating - a.winner.rating || a.label.localeCompare(b.label))
    .slice(0, limit);
}

export function buildHighestByNation(
  entries: ParsedDiaryEntry[],
  metaByKey: Record<string, RecapMediaMeta>,
  limit = 12
): HighestGroupStat[] {
  const map = new Map<string, ParsedDiaryEntry[]>();
  for (const e of entries) {
    const meta = metaByKey[`${e.media_type}-${e.tmdb_id}`];
    if (!meta || meta.countries.length === 0) continue;
    for (const c of meta.countries) {
      const bucket = map.get(c);
      if (bucket) bucket.push(e);
      else map.set(c, [e]);
    }
  }
  const groups: HighestGroupStat[] = [];
  for (const [nation, list] of map.entries()) {
    const g = makeHighestGroup(
      `nation:${nation}`,
      nation,
      list,
      metaByKey,
      undefined,
      getCountryCode(nation)
    );
    if (g) groups.push(g);
  }
  return groups
    .sort((a, b) => b.count - a.count || b.winner.rating - a.winner.rating || a.label.localeCompare(b.label))
    .slice(0, limit);
}

export function buildHighestByCategory(
  entries: ParsedDiaryEntry[],
  year: number | "all",
  metaByKey: Record<string, RecapMediaMeta>
): HighestGroupStat[] {
  const targetYear = typeof year === "number" ? year : new Date().getFullYear();
  const movies = entries.filter((e) => e.media_type === "movie");
  const tv = entries.filter((e) => e.media_type === "tv");
  const newReleases = entries.filter((e) => typeof e.year === "number" && e.year >= targetYear);
  const catalogWatches = entries.filter((e) => typeof e.year === "number" && e.year < targetYear);
  const animation = entries.filter((e) =>
    metaByKey[`${e.media_type}-${e.tmdb_id}`]?.genres.includes("Animation")
  );
  const asianCinema = entries.filter((e) =>
    metaByKey[`${e.media_type}-${e.tmdb_id}`]?.countries.some((c) => ASIAN_COUNTRIES.has(c))
  );
  const documentary = entries.filter((e) =>
    metaByKey[`${e.media_type}-${e.tmdb_id}`]?.genres.includes("Documentary")
  );
  const rewatches = entries.filter((e) => Boolean(e.watched_before));

  const candidates = [
    makeHighestGroup("cat:movies", "Feature Films", movies, metaByKey),
    makeHighestGroup("cat:tv", "TV & Mini-Series", tv, metaByKey),
    makeHighestGroup(
      "cat:new",
      typeof year === "number" ? `${year} Releases` : `${targetYear} Releases`,
      newReleases,
      metaByKey
    ),
    makeHighestGroup(
      "cat:catalog",
      typeof year === "number" ? `Pre-${year} Discoveries` : "Catalog & Classics",
      catalogWatches,
      metaByKey
    ),
    makeHighestGroup("cat:asian", "Asian Cinema", asianCinema, metaByKey),
    makeHighestGroup("cat:animation", "Animation", animation, metaByKey),
    makeHighestGroup("cat:documentary", "Documentary", documentary, metaByKey),
    makeHighestGroup("cat:rewatch", "Rewatches", rewatches, metaByKey),
  ];

  return candidates.filter((c): c is HighestGroupStat => c !== null);
}

export function computeRecapStats(
  allParsed: ParsedDiaryEntry[],
  year: number | "all",
  metaByKey: Record<string, RecapMediaMeta> = {}
): RecapStats {
  const entries = allParsed
    .filter((e) => (year === "all" ? true : e.watchedYear === year))
    .sort((a, b) => {
      const ta = a.watchedDateObj?.getTime() ?? 0;
      const tb = b.watchedDateObj?.getTime() ?? 0;
      if (tb !== ta) return tb - ta;
      return (b.created_at ?? "").localeCompare(a.created_at ?? "");
    });

  const prevYearTotal =
    year === "all"
      ? null
      : allParsed.filter((e) => e.watchedYear === year - 1).length;

  const total = entries.length;
  const movieEntries = entries.filter((e) => e.media_type === "movie");
  const tvEntries = entries.filter((e) => e.media_type === "tv");
  const movieCount = movieEntries.length;
  const tvCount = tvEntries.length;
  const movieAvgRating = avgOf(movieEntries);
  const tvAvgRating = avgOf(tvEntries);

  const yoyPercent =
    prevYearTotal !== null && prevYearTotal > 0
      ? Math.round(((total - prevYearTotal) / prevYearTotal) * 100)
      : null;

  const rated = entries.filter((e) => typeof e.rating === "number" && e.rating > 0);
  const ratedCount = rated.length;
  const avgRating = avgOf(entries);
  const fiveStarCount = rated.filter((e) => e.rating >= 5).length;
  const highRatedCount = rated.filter((e) => e.rating >= 4).length;
  const likedCount = entries.filter((e) => Boolean(e.liked)).length;
  const rewatchCount = entries.filter((e) => Boolean(e.watched_before)).length;
  const reviewCount = entries.filter((e) => Boolean(e.review && e.review.trim())).length;

  const monthlyCounts = new Array<number>(12).fill(0);
  const dayCounts = new Map<string, { label: string; count: number }>();
  const isoDays: string[] = [];
  const genreCounts = new Map<string, number>();
  const countryCounts = new Map<string, number>();
  let totalMinutes = 0;

  for (const e of entries) {
    if (e.watchedMonth !== null) monthlyCounts[e.watchedMonth] += 1;
    if (e.watchedIsoDay) {
      isoDays.push(e.watchedIsoDay);
      const existing = dayCounts.get(e.watchedIsoDay);
      if (existing) existing.count += 1;
      else dayCounts.set(e.watchedIsoDay, { label: e.watched_on, count: 1 });
    }
    const meta = metaByKey[`${e.media_type}-${e.tmdb_id}`];
    if (meta) {
      totalMinutes += meta.runtimeMinutes;
      for (const g of meta.genres) {
        genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
      }
      for (const c of meta.countries) {
        countryCounts.set(c, (countryCounts.get(c) ?? 0) + 1);
      }
    } else {
      totalMinutes += e.media_type === "movie" ? 110 : 540;
    }
  }

  const estimatedHours = Math.round(totalMinutes / 60);

  const topGenres: CountStat[] = [...genreCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 12)
    .map(([name, count]) => ({
      name,
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
    }));

  const topCountries: CountStat[] = [...countryCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 10)
    .map(([name, count]) => ({
      name,
      count,
      percent: total > 0 ? Math.round((count / total) * 100) : 0,
    }));

  let peakMonthIndex = 0;
  let peakMonthCount = 0;
  for (let m = 0; m < 12; m += 1) {
    if (monthlyCounts[m] > peakMonthCount) {
      peakMonthCount = monthlyCounts[m];
      peakMonthIndex = m;
    }
  }

  let busiestDay: { label: string; count: number } | null = null;
  for (const item of dayCounts.values()) {
    if (!busiestDay || item.count > busiestDay.count) busiestDay = item;
  }

  const longestStreakDays = computeLongestStreak(isoDays);

  const ratingBuckets = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  const ratingDistribution = ratingBuckets.map((bucket) => ({
    rating: bucket,
    count: rated.filter((e) => Math.abs(e.rating - bucket) < 0.01).length,
  }));

  const dirMap = new Map<string, { count: number; ratingSum: number; ratedN: number }>();
  for (const e of entries) {
    const rawDir = (e.director ?? "").trim();
    if (!rawDir || /^unknown$/i.test(rawDir) || rawDir === "N/A") continue;
    for (const part of rawDir.split(",").map((s) => s.trim()).filter(Boolean)) {
      if (/^unknown$/i.test(part)) continue;
      const cur = dirMap.get(part) ?? { count: 0, ratingSum: 0, ratedN: 0 };
      cur.count += 1;
      if (e.rating > 0) {
        cur.ratingSum += e.rating;
        cur.ratedN += 1;
      }
      dirMap.set(part, cur);
    }
  }
  const topDirectors: DirectorStat[] = [...dirMap.entries()]
    .map(([name, d]) => ({
      name,
      count: d.count,
      avgRating: d.ratedN > 0 ? Math.round((d.ratingSum / d.ratedN) * 10) / 10 : 0,
    }))
    .sort((a, b) => b.count - a.count || b.avgRating - a.avgRating || a.name.localeCompare(b.name))
    .slice(0, 6);

  const targetYearNum = typeof year === "number" ? year : new Date().getFullYear();
  let newRel = 0;
  let era2020s = 0;
  let era2010s = 0;
  let classic = 0;
  for (const e of entries) {
    if (!e.year) continue;
    if (e.year >= targetYearNum) newRel += 1;
    else if (e.year >= 2020) era2020s += 1;
    else if (e.year >= 2010) era2010s += 1;
    else classic += 1;
  }
  const eraBreakdown = [
    { label: `${targetYearNum} New`, count: newRel },
    { label: "2020s", count: era2020s },
    { label: "2010s", count: era2010s },
    { label: "Classic", count: classic },
  ];
  const topEraLabel =
    [...eraBreakdown].sort((a, b) => b.count - a.count)[0]?.label ?? `${targetYearNum} New`;

  const chronological = [...entries].filter((e) => e.watchedDateObj !== null).sort((a, b) => {
    return (a.watchedDateObj?.getTime() ?? 0) - (b.watchedDateObj?.getTime() ?? 0);
  });
  const firstWatch = chronological[0] ?? entries[entries.length - 1] ?? null;
  const lastWatch = chronological[chronological.length - 1] ?? entries[0] ?? null;

  const topMovies = dedupeSortedTop(movieEntries);
  const topTvSeries = dedupeSortedTop(tvEntries);
  const moviePosterPool = topMovies.filter((e) => Boolean(e.poster_path));
  const tvPosterPool = topTvSeries.filter((e) => Boolean(e.poster_path));

  const releaseEntries = entries.filter(
    (e) => typeof e.year === "number" && e.year === targetYearNum
  );
  const releaseCount = releaseEntries.length;
  const releaseAvgRating = avgOf(releaseEntries);
  const releasePosterPool = dedupeSortedTop(releaseEntries).filter((e) => Boolean(e.poster_path));

  const highestByCategory = buildHighestByCategory(entries, year, metaByKey);
  const highestByGenre = buildHighestByGenre(entries, metaByKey, 12);
  const highestByNation = buildHighestByNation(entries, metaByKey, 12);

  // Find a rich backdrop from top-rated entries for the Letterboxd-style hero
  let heroBackdropPath: string | null = null;
  for (const e of [...topMovies, ...topTvSeries]) {
    const meta = metaByKey[`${e.media_type}-${e.tmdb_id}`];
    if (meta?.backdrop_path) {
      heroBackdropPath = meta.backdrop_path;
      break;
    }
  }

  return {
    year,
    entries,
    total,
    movieCount,
    tvCount,
    movieAvgRating,
    tvAvgRating,
    estimatedHours,
    prevYearTotal,
    yoyPercent,
    ratedCount,
    avgRating,
    fiveStarCount,
    highRatedCount,
    likedCount,
    rewatchCount,
    reviewCount,
    monthlyCounts,
    peakMonthIndex,
    peakMonthCount,
    busiestDay,
    longestStreakDays,
    ratingDistribution,
    topGenres,
    topCountries,
    topDirectors,
    eraBreakdown,
    topEraLabel,
    firstWatch,
    lastWatch,
    topMovies,
    topTvSeries,
    moviePosterPool,
    tvPosterPool,
    releaseYear: targetYearNum,
    releaseCount,
    releaseAvgRating,
    releasePosterPool,
    highestByCategory,
    highestByGenre,
    highestByNation,
    heroBackdropPath,
  };
}
