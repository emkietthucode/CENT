import { useEffect, useMemo, useState } from "react";
import { getOmdbData } from "@/lib/omdb";
import type { DiaryEntry, TMDBProductionCountry } from "@/types";

export type EnrichedDiaryEntry = DiaryEntry & { genres?: string[]; countries?: string[] };

// ISO 3166-1 alpha-2 → full country name
const ISO_MAP: Record<string, string> = {
  AF:"Afghanistan",AL:"Albania",DZ:"Algeria",AR:"Argentina",AM:"Armenia",AU:"Australia",
  AT:"Austria",AZ:"Azerbaijan",BD:"Bangladesh",BY:"Belarus",BE:"Belgium",BO:"Bolivia",
  BA:"Bosnia and Herzegovina",BR:"Brazil",BG:"Bulgaria",KH:"Cambodia",CM:"Cameroon",
  CA:"Canada",CL:"Chile",CN:"China",CO:"Colombia",HR:"Croatia",CU:"Cuba",CY:"Cyprus",
  CZ:"Czech Republic",DK:"Denmark",DO:"Dominican Republic",EC:"Ecuador",EG:"Egypt",
  EE:"Estonia",ET:"Ethiopia",FI:"Finland",FR:"France",GE:"Georgia",DE:"Germany",GH:"Ghana",
  GR:"Greece",GT:"Guatemala",HK:"Hong Kong",HU:"Hungary",IS:"Iceland",IN:"India",
  ID:"Indonesia",IR:"Iran",IQ:"Iraq",IE:"Ireland",IL:"Israel",IT:"Italy",JM:"Jamaica",
  JP:"Japan",JO:"Jordan",KZ:"Kazakhstan",KE:"Kenya",KP:"North Korea",KR:"South Korea",
  KW:"Kuwait",LV:"Latvia",LB:"Lebanon",LT:"Lithuania",LU:"Luxembourg",MO:"Macao",
  MY:"Malaysia",MX:"Mexico",MA:"Morocco",NP:"Nepal",NL:"Netherlands",NZ:"New Zealand",
  NG:"Nigeria",NO:"Norway",PK:"Pakistan",PA:"Panama",PY:"Paraguay",PE:"Peru",PH:"Philippines",
  PL:"Poland",PT:"Portugal",QA:"Qatar",RO:"Romania",RU:"Russia",SA:"Saudi Arabia",
  RS:"Serbia",SG:"Singapore",SK:"Slovakia",SI:"Slovenia",ZA:"South Africa",ES:"Spain",
  LK:"Sri Lanka",SE:"Sweden",CH:"Switzerland",TW:"Taiwan",TH:"Thailand",TR:"Turkey",
  UA:"Ukraine",AE:"United Arab Emirates",GB:"United Kingdom",US:"United States",
  UY:"Uruguay",UZ:"Uzbekistan",VE:"Venezuela",VN:"Vietnam",PS:"Palestine",
};

// Fetch authoritative production countries directly from TMDB.
const fetchOriginCountry = async (tmdbId: number, mediaType: string): Promise<string[]> => {
  // Version the cache because the previous format merged origin_country with
  // production_countries and can contain incorrect or incomplete values.
  const cacheKey = `production_countries_v2_${mediaType}_${tmdbId}`;
  try {
    const stored = localStorage.getItem(cacheKey);
    if (stored) {
      const parsed = JSON.parse(stored);
      // Invalidate if cached value contains raw ISO codes (2-letter uppercase)
      const hasIsoCode = parsed.some((c: string) => /^[A-Z]{2}$/.test(c));
      if (!hasIsoCode && parsed.length > 0) return parsed;
      // Otherwise re-fetch
      localStorage.removeItem(cacheKey);
    }
  } catch {}
  try {
    const apiKey = process.env.NEXT_PUBLIC_TMDB_API_KEY ?? "";
    const endpoint = mediaType === "tv" ? "tv" : "movie";
    const res = await fetch(`https://api.themoviedb.org/3/${endpoint}/${tmdbId}?api_key=${apiKey}&language=en-US`);
    if (!res.ok) return [];
    const data: { production_countries?: TMDBProductionCountry[]; origin_country?: string[] } = await res.json();
    const prodCountries = data.production_countries || [];
    // Movies use production_countries as the authoritative source. Mixing in
    // origin_country introduced unrelated fallbacks (for example Uruguay).
    // TV does not always expose production_countries, so origin_country is a
    // fallback only when that authoritative list is empty.
    const sourceCountries = prodCountries.length > 0
      ? prodCountries
      : (data.origin_country || []).map((code: string) => ({
          iso_3166_1: code,
          name: ISO_MAP[code] || code,
        }));
    const countries = Array.from(new Set(sourceCountries.map((country) => {
      if (country.name === "United States of America") return "United States";
      return country.name || ISO_MAP[country.iso_3166_1] || country.iso_3166_1;
    }).filter(Boolean))) as string[];
    // Chỉ cache khi có dữ liệu thật — tránh cache [] vĩnh viễn khi response rỗng/lỗi tạm thời,
    // vì cache [] sẽ khiến entry biến mất khỏi bộ lọc Country mãi mãi.
    if (countries.length > 0) {
      try { localStorage.setItem(cacheKey, JSON.stringify(countries)); } catch {}
    }
    return countries;
  } catch {
    return [];
  }
};

/** Adds OMDb genres and TMDB countries to diary entries for the Genre/Country filters. */
export function useDiaryEnrichment(entries: DiaryEntry[]): EnrichedDiaryEntry[] {
  // Network-enriched entries, tagged with the entries array they were built from
  const [enriched, setEnriched] = useState<{ source: DiaryEntry[]; data: EnrichedDiaryEntry[] } | null>(null);

  // Fast pass: populate countries from localStorage immediately (no network)
  const fastEntries = useMemo<EnrichedDiaryEntry[]>(() => entries.map((entry) => {
      const cacheKey = `production_countries_v2_${entry.media_type}_${entry.tmdb_id}`;
      let countries: string[] = [];
      try {
        const stored = localStorage.getItem(cacheKey);
        if (stored) {
          const parsed = JSON.parse(stored);
          const hasIsoCode = parsed.some((c: string) => /^[A-Z]{2}$/.test(c));
          if (!hasIsoCode && parsed.length > 0) countries = parsed;
        }
      } catch {}
      return { ...entry, genres: [] as string[], countries };
    }), [entries]);

  useEffect(() => {
    let active = true;

    // Full pass: fetch OMDb genres + TMDB origin_country (network)
    const fetchAllData = async () => {
      // Giới hạn số request đồng thời để tránh rate-limit TMDB/OMDb.
      // Trước đây tất cả (hàng trăm) entries fire cùng lúc -> nhiều request 429/lỗi
      // -> countries rỗng -> bộ lọc Country trông như "không hoạt động". Đây là fix gốc.
      const CONCURRENCY = 6;

      const mapEntry = async (entry: DiaryEntry) => {
        try {
          const [omdbData, countries] = await Promise.all([
            getOmdbData(entry.tmdb_id, entry.title, entry.year, entry.media_type),
            fetchOriginCountry(entry.tmdb_id, entry.media_type),
          ]);
          const genres = omdbData?.Genre && omdbData.Genre !== "N/A"
            ? omdbData.Genre.split(",").map((g: string) => g.trim())
            : [];
          return { ...entry, genres, countries };
        } catch (err) {
          console.error("Failed to load data for entry:", entry.title, err);
          return { ...entry, genres: [], countries: [] };
        }
      };

      // Chạy theo từng lô (batch) CONCURRENCY entries một lúc, giữ nguyên thứ tự.
      const updated: EnrichedDiaryEntry[] = [];
      for (let i = 0; i < entries.length; i += CONCURRENCY) {
        if (!active) break;
        const batch = entries.slice(i, i + CONCURRENCY);
        const results = await Promise.all(batch.map(mapEntry));
        updated.push(...results);
      }

      if (active) {
        setEnriched({ source: entries, data: updated });
      }
    };
    fetchAllData();
    return () => {
      active = false;
    };
  }, [entries]);

  return enriched?.source === entries ? enriched.data : fastEntries;
}
