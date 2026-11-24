import { fetchMovieDetails, searchMovies } from "@/lib/tmdb";
import { formatDate, robustParseDate } from "@/lib/utils";
import type { DiaryEntry, NewDiaryEntry, TMDBMovie } from "@/types";

/** CSV rows carry no director/tags; addDiaryEntry sets user_id and the database fills defaults. */
export type ImportedDiaryEntry = Omit<NewDiaryEntry, "user_id" | "director" | "tags">;

function escapeCSV(val: unknown): string {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportToCSV(entries: DiaryEntry[]) {
  const headers = ["title", "year", "tmdb_id", "media_type", "rating", "liked", "watched_before", "watched_on", "review"];
  const rows = entries.map((entry) => [
    entry.title,
    entry.year ?? "",
    entry.tmdb_id,
    entry.media_type ?? "movie",
    entry.rating,
    entry.liked ? "true" : "false",
    entry.watched_before ? "true" : "false",
    entry.watched_on,
    entry.review ?? ""
  ]);

  const csvContent = [
    headers.join(","),
    ...rows.map(row => row.map(escapeCSV).join(","))
  ].join("\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", `cent_movie_diary_${new Date().toISOString().split('T')[0]}.csv`);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function parseCSV(csvText: string): string[][] {
  const result: string[][] = [];
  let row: string[] = [];
  let currentVal = "";
  let insideQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        currentVal += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === ',' && !insideQuotes) {
      row.push(currentVal.trim());
      currentVal = "";
    } else if ((char === '\n' || char === '\r') && !insideQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      row.push(currentVal.trim());
      if (row.length > 0 && row.some(cell => cell !== "")) {
        result.push(row);
      }
      row = [];
      currentVal = "";
    } else {
      currentVal += char;
    }
  }
  if (currentVal || row.length > 0) {
    row.push(currentVal.trim());
    if (row.some(cell => cell !== "")) {
      result.push(row);
    }
  }
  return result;
}

export async function importFromCSV(
  csvText: string,
  onAddEntry: (entry: ImportedDiaryEntry) => Promise<unknown>
): Promise<{ success: number; failed: number }> {
  const rows = parseCSV(csvText);
  if (rows.length < 2) {
    throw new Error("CSV file is empty or missing data rows.");
  }

  const headers = rows[0].map((h: string) => h.toLowerCase().trim());
  
  // Dynamic header mapping to support multiple names in English or Vietnamese
  const findHeaderIndex = (names: string[]) => {
    return headers.findIndex(h => names.some(n => h.includes(n) || n.includes(h)));
  };

  const titleIdx = findHeaderIndex(["title", "film", "name", "phim", "tiêu đề"]);
  const yearIdx = findHeaderIndex(["year", "released", "năm"]);
  const tmdbIdIdx = findHeaderIndex(["tmdb_id", "tmdbid", "id"]);
  const mediaTypeIdx = findHeaderIndex(["media_type", "mediatype", "type", "loại"]);
  const ratingIdx = findHeaderIndex(["rating", "score", "rate", "điểm", "đánh giá"]);
  const likedIdx = findHeaderIndex(["liked", "like", "thích", "tim"]);
  const watchedBeforeIdx = findHeaderIndex(["watched_before", "rewatch", "xem lại"]);
  const watchedOnIdx = findHeaderIndex(["watched_on", "watched_date", "date", "ngày", "ngày xem"]);
  const reviewIdx = findHeaderIndex(["review", "comment", "nhận xét", "bình luận"]);
  const posterPathIdx = findHeaderIndex(["poster_path", "poster"]);

  if (titleIdx === -1) {
    throw new Error("CSV must contain at least 'Title' or 'Film' column.");
  }

  let successCount = 0;
  let failedCount = 0;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length < 1) continue;

    try {
      const title = row[titleIdx]?.trim();
      if (!title) {
        failedCount++;
        continue;
      }

      // 1. Gather baseline attributes
      const year = yearIdx !== -1 && row[yearIdx] ? parseInt(row[yearIdx]) || null : null;
      let rating = 0;
      if (ratingIdx !== -1 && row[ratingIdx]) {
        const rawRating = row[ratingIdx].trim();
        // Match star characters e.g. "★★★½" or "★★★"
        if (rawRating.includes("★") || rawRating.includes("½")) {
          let stars = (rawRating.match(/★/g) || []).length;
          if (rawRating.includes("½") || rawRating.includes("1/2")) {
            stars += 0.5;
          }
          rating = stars;
        } else {
          const parsed = parseFloat(rawRating);
          if (!isNaN(parsed)) {
            rating = parsed > 5 ? parsed / 2 : parsed;
          }
        }
      }

      const liked = likedIdx !== -1 && row[likedIdx] ? row[likedIdx].toLowerCase() === "true" || row[likedIdx] === "1" : false;
      const watched_before = watchedBeforeIdx !== -1 && row[watchedBeforeIdx] ? row[watchedBeforeIdx].toLowerCase() === "true" || row[watchedBeforeIdx] === "1" : false;
      
      const now = new Date();
      const defaultWatchedOn = formatDate(now);
      let watched_on = defaultWatchedOn;

      if (watchedOnIdx !== -1 && row[watchedOnIdx]) {
        const rawDate = row[watchedOnIdx].trim();
        const parsedDate = robustParseDate(rawDate);
        if (parsedDate) {
          watched_on = formatDate(parsedDate);
        } else {
          watched_on = defaultWatchedOn;
        }
      }

      const review = reviewIdx !== -1 && row[reviewIdx] ? row[reviewIdx].trim() : "";

      // 2. Resolve TMDB metadata dynamically
      let tmdb_id = tmdbIdIdx !== -1 && row[tmdbIdIdx] ? parseInt(row[tmdbIdIdx]) : NaN;
      let media_type: "movie" | "tv" = mediaTypeIdx !== -1 && row[mediaTypeIdx]?.trim().toLowerCase() === "tv" ? "tv" : "movie";
      let poster_path = posterPathIdx !== -1 ? row[posterPathIdx] : null;

      if (isNaN(tmdb_id)) {
        // Lookup priority: tmdb_id (from CSV) → title+year → title only
        try {
          // Helper: score and pick the best TMDB match from a result set
          const pickBestMatch = (results: TMDBMovie[]) => {
            const titleLower = title.toLowerCase();
            let match = results[0];
            let bestScore = -1;
            for (const r of results) {
              let score = 0;
              const rTitle = (r.title || "").toLowerCase();
              const rOrigTitle = (r.original_title || "").toLowerCase();
              const rYear = r.release_date ? parseInt(r.release_date.substring(0, 4)) : null;
              // Title similarity
              if (rTitle === titleLower || rOrigTitle === titleLower) score += 100;
              else if (rTitle.includes(titleLower) || titleLower.includes(rTitle)) score += 50;
              else if (rOrigTitle.includes(titleLower) || titleLower.includes(rOrigTitle)) score += 40;
              // Year bonus
              if (year && rYear === year) score += 80;
              else if (year && rYear && Math.abs(rYear - year) <= 1) score += 30;
              // Popularity tiebreaker
              score += Math.min((r.popularity || 0) / 100, 5);
              if (score > bestScore) { bestScore = score; match = r; }
            }
            return match;
          };

          // Step A: search with title + year (most precise)
          let searchResults = year
            ? await searchMovies(`${title} ${year}`)
            : await searchMovies(title);

          // Step B: fallback to title-only if year+title returned no results
          if ((!searchResults || searchResults.length === 0) && year) {
            searchResults = await searchMovies(title);
          }

          if (searchResults && searchResults.length > 0) {
            const match = pickBestMatch(searchResults);
            tmdb_id = match.id;
            media_type = match.media_type === "tv" ? "tv" : "movie";
            poster_path = match.poster_path ?? null;
          } else {
            console.warn(`Could not find film on TMDB for title: "${title}"`);
            failedCount++;
            continue;
          }
        } catch (searchErr) {
          console.error(`Search error for title: "${title}":`, searchErr);
          failedCount++;
          continue;
        }
      }

      // 3. Luôn xác minh năm released từ TMDB (CSV có thể sai năm)
      //    Đồng thời lấy poster nếu chưa có
      let verifiedYear: number | null = year;
      if (tmdb_id) {
        try {
          const details = await fetchMovieDetails(tmdb_id, media_type);
          if (details?.release_date) {
            const tmdbYear = parseInt(details.release_date.substring(0, 4));
            if (!isNaN(tmdbYear)) {
              verifiedYear = tmdbYear;
            }
          }
          if (!poster_path && details?.poster_path) {
            poster_path = details.poster_path;
          }
        } catch (tmdbErr) {
          console.warn("Failed to verify year from TMDB:", tmdbErr);
        }
      }

      const entry = {
        tmdb_id,
        title,
        year: verifiedYear,
        poster_path,
        rating,
        liked,
        watched_before,
        watched_on,
        review,
        media_type
      };

      await onAddEntry(entry);
      successCount++;
    } catch (rowErr) {
      console.error(`Row ${i} import failed:`, rowErr);
      failedCount++;
    }
  }

  return { success: successCount, failed: failedCount };
}
