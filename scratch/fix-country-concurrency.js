const fs = require("fs");
const path = "components/diary-section.tsx";
let s = fs.readFileSync(path, "utf8");

const startMarker = "const CONCURRENCY = 6;";
const endMarker = "if (active) {\r\n        setEntriesWithOmdb(updated);";

const start = s.indexOf(startMarker);
const end = s.indexOf(endMarker);

if (start === -1 || end === -1) {
  console.error("Markers not found", { start, end });
  process.exit(1);
}

// The clean replacement block (indented to match: 6 spaces base inside fetchAllData).
const replacement = [
  "// Giới hạn số request đồng thời để tránh rate-limit TMDB/OMDb.",
  "      // Trước đây tất cả (hàng trăm) entries fire cùng lúc -> nhiều request 429/lỗi",
  "      // -> countries rỗng -> bộ lọc Country trông như \"không hoạt động\". Đây là fix gốc.",
  "      const CONCURRENCY = 6;",
  "",
  "      const mapEntry = async (entry: DiaryEntry) => {",
  "        try {",
  "          const [omdbData, countries] = await Promise.all([",
  "            getOmdbData(entry.tmdb_id, entry.title, entry.year, entry.media_type, String(entry.rating * 2)),",
  "            fetchOriginCountry(entry.tmdb_id, entry.media_type),",
  "          ]);",
  "          const genres = omdbData?.Genre && omdbData.Genre !== \"N/A\"",
  "            ? omdbData.Genre.split(\",\").map((g: string) => g.trim())",
  "            : [];",
  "          return { ...entry, genres, countries };",
  "        } catch (err) {",
  "          console.error(\"Failed to load data for entry:\", entry.title, err);",
  "          return { ...entry, genres: [], countries: [] };",
  "        }",
  "      };",
  "",
  "      // Chạy theo từng lô (batch) CONCURRENCY entries một lúc, giữ nguyên thứ tự.",
  "      const updated: (DiaryEntry & { genres?: string[]; countries?: string[] })[] = [];",
  "      for (let i = 0; i < entries.length; i += CONCURRENCY) {",
  "        if (!active) break;",
  "        const batch = entries.slice(i, i + CONCURRENCY);",
  "        const results = await Promise.all(batch.map(mapEntry));",
  "        updated.push(...results);",
  "      }",
  "",
  "      ",
].join("\r\n");

s = s.slice(0, start) + replacement + s.slice(end);
fs.writeFileSync(path, s, "utf8");
console.log("Replaced region successfully. New length:", s.length);
