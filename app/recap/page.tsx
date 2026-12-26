import type { Metadata } from "next";
import { getDiaryEntries } from "@/lib/supabase";
import { parseDiaryEntries } from "@/lib/recap-stats";
import { enrichRecapMediaMeta, type RecapMediaMeta } from "@/lib/recap-tmdb-server";
import { RecapClient } from "@/components/recap-client";
import type { DiaryEntry } from "@/types";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Year in Review · CENT",
  description: "Your personal Letterboxd-style Year in Review & 9:16 Story exporter.",
};

export default async function RecapPage() {
  let initialEntries: DiaryEntry[] = [];
  let initialMeta: Record<string, RecapMediaMeta> = {};

  try {
    initialEntries = await getDiaryEntries();
    // Pre-enrich the default year (2026, or newest available >= 2021) on the server
    // so Genres, Countries, Runtime Hours, and Hero Backdrop render immediately on first load.
    const parsed = parseDiaryEntries(initialEntries);
    const years = [...new Set(parsed.map((e) => e.watchedYear).filter((y): y is number => Boolean(y && y >= 2021)))].sort(
      (a, b) => b - a
    );
    const defaultYear = years.includes(2026) ? 2026 : years[0];
    if (defaultYear) {
      const targetItems = parsed
        .filter((e) => e.watchedYear === defaultYear)
        .map((e) => ({ media_type: e.media_type, tmdb_id: e.tmdb_id }));
      initialMeta = await enrichRecapMediaMeta(targetItems);
    }
  } catch (err) {
    console.error("[Recap] Failed to load recap data:", err);
  }

  return <RecapClient initialEntries={initialEntries} initialMeta={initialMeta} />;
}
