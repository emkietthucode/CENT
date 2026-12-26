# CENT — Project History & Context

> **Purpose:** Single source of truth for this codebase so future sessions can load context cheaply (read this file first, then only open the specific files a task needs). Keep the **Architecture Snapshot** current; **append** to the **Change History** log — never rewrite past entries.

_Last synced with code: 2026-08-24_

---

## Change History Log

### 2026-12-26 (4) — /recap Top 20 Wall Picker, 3×3 Zero-Crop Walls, Editorial Overview & Highest by Category/Genre/Nation
- **Zero-crop `3×3` / `4×4` Poster Walls & visual Overview (`lib/recap-canvas.ts`):** replaced `3×4` with `3×3` (alongside `4×4`) using exact `2:3` poster cell sizing so posters are never cropped. Kept the top year + 4-KPI header on Slide 1 (`Overview`) and redesigned everything below it with a 3-poster Highest Rated Spotlight, segmented Genre DNA bar + World Cinema ISO chips, and a Letterboxd-style Star Rating Curve + milestones stack.
- **Top 20 Wall Picker & Letterboxd Year in Review leaderboards (`lib/recap-stats.ts`, `components/recap-client.tsx`):** replaced the 6-item pin list with a visual Top 20 poster grid picker (click to select/deselect up to 9 or 16 posters, reorder chips, plus search outside Top 20). Added full Letterboxd-inspired web sections for **Highest Rated by Category**, **Highest Rated by Genre** (`All / Movies / TV`), and **Highest Rated by Nation** (`All / Movies / TV`) with `#1` spotlights and `#2–#4` runners-up.

### 2026-12-26 (3) — Per-season TMDB posters for multi-season TV series
- **Per-season poster resolution (`lib/tmdb.ts`, `components/log/load-media.ts`, `components/log/log-entry-step.tsx`, `components/log-modal.tsx`, `components/movie-log-box.tsx`, `app/tv/[id]/page.tsx`):** added `getSeasonPosterPath` reading each season's `poster_path` from TMDB `/tv/{id}` (`seasons[]`) with fallback to the custom/series poster when a season has none. Switching seasons in `LogModal` now live-previews the selected season's poster and release year, and both `LogModal` and `MovieLogBox` persist the per-season poster to `diary_entries`. Normalized regular season counts (excluding `season_number === 0` Specials and honoring custom episode groups) so multi-season dropdowns stay accurate.
- **Preserve & backfill existing season posters (`components/diary/diary-poster-thumb.tsx`, `components/diary/diary-table.tsx`, `app/api/media/[type]/[id]/customize/route.ts`, `app/api/diary/sync-season-posters/route.ts`, `components/diary-section.tsx`, `components/diary/diary-filters-bar.tsx`):** missing-poster recovery in Diary now restores the season's poster; customizing series-level TV artwork only syncs unseasoned (`season_number IS NULL`) diary entries so per-season posters are preserved; added `POST /api/diary/sync-season-posters` and a 1-click `Season Posters` sync button in `/diary` to backfill already-logged multi-season TV entries (automatically reflected in `/diary` and `/recap`).

### 2026-12-26 (cont.) — Letterboxd-style /recap redesign, TMDB Genre/Country enrichment & 3 focused Story slides
- **TMDB Genre/Country/Runtime enrichment (`lib/recap-tmdb-server.ts`, `app/api/recap/meta/route.ts`, `app/recap/page.tsx`, `lib/recap-stats.ts`):** enriched watched entries with real TMDB genres, countries, estimated hours, and hero backdrops (pre-enriched on SSR for 2026, lazy-loaded for `2021–2025` & `All Time`; dropped pre-2021 standalone year filters).
- **3 focused 9:16 Story slides (`lib/recap-canvas.ts`) & Letterboxd Year in Review UI (`components/recap-client.tsx`):** replaced fluff quotes/redundant slides with `1. Overview` (KPIs, Top 5 Genres, World Cinema Countries, Highlights, 12-Month Rhythm), `2. Movies Poster Wall`, and `3. TV Series Poster Wall` (each customizable with `3×4`/`4×4` grid and pinned poster ordering), wrapped in a `#14181c` Letterboxd-inspired editorial title page + 4-section web breakdown.

### 2026-12-26 — New /recap Film & TV Wrapped Story Studio
- **New `/recap` route (`app/recap/page.tsx`, `components/recap-client.tsx`, `lib/recap-stats.ts`, `lib/recap-canvas.ts`, `app/api/recap/poster/route.ts`, `components/header.tsx`):** built an interactive year-in-film Recap/Wrapped studio powered by Supabase `diary_entries` (defaulting to `2026`, with year selector and All/Movies/TV scope). Includes a same-origin TMDB poster proxy (`/api/recap/poster`) so the `1080×1920` (9:16) HTML5 Canvas Story exporter renders real movie posters, blurred ambient backdrops, 4 editorial themes (`Obsidian Gold`, `Midnight Neon`, `Crimson Cinema`, `Criterion Paper`), 5 shareable slides (`Overview`, `Top Picks`, `Watching Pulse`, `Poster Wall`, `First & Latest`), custom copy/handle/ratings toggles, custom Top Picks reordering/swapping, and 1-click single or batch PNG download.

### 2026-12-23 — 1-click Hide/Exclude wrong releases on /music/[id]
- **Per-artist `excluded_releases` (`supabase-music-excluded-releases.sql`, `supabase-schema.sql`, `types/index.ts`, `lib/music-filter.ts`, `lib/music-server.ts`, `app/api/music/artist/[id]/route.ts`, `app/api/music/sync/route.ts`, `app/music/[id]/artist-detail-client.tsx`):** added a `Hide` button on every release card on `/music/[id]` that deletes the mis-attributed/homonym release, recomputes `latest_release_*` & `status`, and records its normalized title in `follow_artists.excluded_releases` so all 4 sync paths (Deezer, Apple Music, MusicBrainz, merged) permanently skip it. Added a restore strip at the bottom of `/music/[id]` to unhide any release with 1 click.

### 2026-12-21 (3) — Convert RAP from artist Type to Badge with dedicated Monday Cron
- **Removed `RAP` from `MusicArtistType` (`types/index.ts`, `lib/music-server.ts`, `components/music-client.tsx`, `app/music/[id]/artist-detail-client.tsx`, `app/music/playlists/*`, `app/api/music/*`):** narrowed artist types to `KPOP`, `USUK`, `VPOP`, `JPOP` (legacy `RAP` rows normalize to `VPOP`) and added `"RAP"` as a styled preset in `components/music-badges.ts`.
- **Dedicated Monday Cron for `RAP`-badged artists (`app/api/music/sync/route.ts`):** Monday (`weekday === 1` VN) now scans all artists carrying the `RAP` badge (supporting `?type=RAP` override), while Sunday (`VPOP`) explicitly excludes `RAP`-badged artists so they remain separated from regular `VPOP` syncs.

### 2026-12-21 (cont.) — New Releases (14-day) notification bell, Latest Release sort & Cron concurrency
- **New Releases notification center & Latest Release sort (`components/music-client.tsx`):** added a `Latest Release` sortable column (defaulting to newest-first) with full `YYYY-MM-DD` date display + `NEW` pill for releases within the last 14 days, plus a header Notification Bell button with live count badge opening a 14-day New Releases dialog (filterable by `All`/`KPOP`/`VPOP`/etc., linking directly to `/music/[id]`).
- **Faster Cron with monthly Disband/Retired check (`app/api/music/sync/route.ts`):** updated `runSyncAll` to process artists in bounded parallel batches of 3 (relying on Deezer's internal 120ms request queue), and updated the daily Cron filter to skip `Disband`/`Retired` artists during regular weeks while still checking them automatically during the 1st week of every month (days 1–7 VN) so anniversary comebacks are never missed.

### 2026-12-21 — Telegram new-release alerts for all followed artists (all statuses)
- **All-status Telegram notifications (`app/api/music/sync/route.ts`, `lib/telegram-server.ts`):** updated `shouldSendReleaseAlert` across Deezer, Apple Music, MusicBrainz, and merged sync paths so Telegram alerts fire for any followed artist (`To Do`, `In Progress`, or `Done`) whenever a strictly newer `release_date` is discovered (or when `Done` transitions to `In Progress`), while avoiding repeat alerts on unchanged releases or first-time backfills (`latest_release_date === null`). Updated the Telegram caption footer to reflect all-status alerts.

### 2026-12-12 (cont.) — Direct Apple Music VN search & add for VPOP/RAP
- **Apple Music VN artist search & follow (`lib/itunes-server.ts`, `lib/music-server.ts`, `app/api/music/search/route.ts`, `app/api/music/follow/route.ts`, `app/api/music/sync/route.ts`, `components/music-client.tsx`):** added `searchItunesArtists`, `getItunesArtist`, `fetchItunesDiscographyByArtistId`, and `itunes_<id>` support. Selecting `VPOP` or `RAP` in the Add Artist modal now searches Apple Music VN directly (with official 600×600 portraits, proper Vietnamese diacritics, and exact ID lookup on add & sync), while `KPOP`/`USUK`/`JPOP` continue using Deezer.
- **Read-only serverless OMDb cache guard (`lib/ratings-server.ts`):** skipped local `omdb_local_cache.json` writes when `process.env.VERCEL` is set (and silenced `EROFS`), eliminating read-only filesystem error spam in Vercel `/api/omdb` logs while keeping local atomic cache writes and Supabase `omdb_cache` intact.

### 2026-12-12 — Apple iTunes VN primary for VPOP/RAP & expanded VPOP release filters
- **Apple iTunes VN primary for `VPOP` & `RAP` (`app/api/music/sync/route.ts`):** switched `latestOnly` sync (`Sync All` / Cron) and `syncArtistFullMerged` merge priority to prefer Apple iTunes VN first for `VPOP` and `RAP` artists, falling back to Deezer only when iTunes VN returns no catalog.
- **Expanded original-music filter & feat-aware dedup (`lib/music-filter.ts`):** added VPOP-specific non-original patterns (`Beat`, `Speed Up`, `Lofi`, `Piano Version`, `Live`, `Xuân Phát Tài`, `Thúy Nga`, `#HappyAtHome`, `Mix` in parens/brackets) and stripped `(feat. ...)` / `(ft. ...)` in `stripAltVersionSuffix` so Deezer + iTunes duplicates collapse into a single release.
- **VPOP DB cleanup:** removed non-original noise and same-year `(feat. ...)` duplicates across all 19 `VPOP` artists in Supabase while preserving `tracked_release_id`.

### 2026-12-08 (cont.) — Type-scoped /music stats, Artist/Status column sorting, Disband sync skip & VPOP catalog sync
- **Type-scoped summary stats & table sorting (`components/music-client.tsx`):** scoped `Total / Done / In Progress / To Do` counts and the completion bar to the currently selected `typeFilter` (e.g., `KPOP` shows only KPOP totals while `By Type` chips keep global counts), and added clickable sort controls on the `Artist` (`A↔Z`) and `Status` (`In Progress → To Do → Done` / reverse) columns.
- **Disband/Retired sync skip (`lib/music-server.ts`, `app/api/music/sync/route.ts`):** included `badges` in `MusicSyncArtist` so `latestOnly` sync skips the 180-day Apple iTunes stale-catalog fallback for `Disband` and `Retired` artists.
- **VPOP catalog cleanup:** migrated `Soobin Hoàng Sơn` → `SOOBIN` (`dz_8621616`), merged missing Apple iTunes VN discography for `SOOBIN`, `Amee`, `Touliver`, `Son Tung M-TP`, `Binz`, `HIEUTHUHAI`, and `Grey D`, and removed polluted `2006 City` from `APJ`.

### 2026-12-08 — Apple iTunes stale-catalog fallback during latestOnly sync
- **Stale Deezer catalog fallback (`app/api/music/sync/route.ts`):** when `Sync All` / Cron (`latestOnly: true`) sees a Deezer latest release older than 180 days (e.g., artists whose Deezer profile split or stopped updating after switching labels, such as MOMOLAND stuck at 2022), it now cross-checks Apple iTunes and saves any newer release found. Also synced MOMOLAND's full 23-release Apple iTunes discography (2016–2026, including `Great!`, `Fun to the World`, `FESTIVALAND`, `RODEO`, `white spring`, `Still Valid`) and normalized `artist_name` to `MOMOLAND`.

### 2026-11-30 — Guard against Deezer homonym/spam collaborations
- **Deezer homonym collab filter (`lib/deezer-server.ts`, `app/api/music/sync/route.ts`):** added `fans` metadata and `getDeezerAlbumPrimaryArtistId` in `lib/deezer-server.ts`, plus `filterSuspiciousDeezerSingles` in `app/api/music/sync/route.ts`. Low-fan Deezer singles (`fans <= 15`) whose primary album artist is not the followed artist are cross-checked against Apple iTunes and dropped if absent from the artist's iTunes catalog (fixing `RAANI MERI` by `Zas` polluting K-pop `UNIS`'s Deezer profile without adding overhead to normal releases).

### 2026-11-27 (cont.) — Full KPOP agency logo library (57 logos, 74/74 artists assigned)
- **Expanded `public/agencies/` & `components/music-agencies.ts`:** expanded from 10 to **57 verified dark-mode-ready logos** (`.svg` and transparent `.png`), normalized filenames to lowercase without spaces/special characters, added missing `viewBox` attributes on 7 SVGs (`asnd`, `jyp`, `starship`, `theblacklabel`, `titan`, `shofar`, `fnf`), stripped opaque backgrounds (`fnc`, `kq`, `mysticstory`, `ynb`, `yh`, `inyeon`, `xgalx`), trimmed `Entertainment` from `c9.svg`, stacked `s2.png` vertically to match the official stacked mark, and upgraded `fantagio` and `wakeone` to SVG.
- **100% KPOP agency coverage:** assigned management agencies for all remaining unassigned `KPOP` artists in Supabase (`74/74` covered) without overwriting existing user selections.

### 2026-11-27 — KPOP management agency logos, picker, and badge styling
- **KPOP Agency column & monochrome SVG logos:** added `supabase-music-agency.sql` (`agency TEXT`), `PATCH /api/music/follow` validation, 10 official monochrome-adapted SVG logos in `public/agencies/` (`sm`, `yg`, `jyp`, `hybe`, `bighit`, `pledis`, `starship`, `cube`, `theblacklabel`, `pnation`), `components/music-agencies.ts` (31 K-pop label presets + custom input), and `components/music-agency-logo.tsx` using uniform white-on-dark rendering (`brightness-0 invert`) with clean monochrome wordmark fallback. Shown exclusively for `KPOP` artists on `/music` (dedicated `Agency` column + filter + 1-click picker modal) and `/music/[id]`.
- **Badge polish:** added signature fandom-color gradient/glow themes for K-pop group & crew badges (`BLACKPINK`, `BTS`, `TWICE`, `aespa`, `NewJeans`, `IVE`, `IZ*ONE`, etc.), priority sorting (`Group/Crew → GEN → Solo/Group → Activity Status`), `Inactive` / `Retired` status presets, and a quick `Badge` edit dialog directly on `/music`.

### 2026-11-26 — iTunes fallback for hidden Deezer tracks, artist badges, and type summary
- **Apple iTunes hybrid integration (`lib/itunes-server.ts`):** switched `/api/music/tracks` to prefer Apple iTunes first (fast single-call tracklists, full featuring artists, non-expiring 30s `.m4a` previews, no region locks for Cherry Bullet / IZ\*ONE / BLACKPINK) with Deezer fallback. Single-artist `Sync Discography` now merges Deezer + iTunes discographies in parallel so hidden/region-locked releases are never missed, while `Sync All` / Cron keeps fast Deezer-first with iTunes and MusicBrainz fallback.
- **Artist badges replacing follower counts:** added rerunnable `supabase-music-badges.sql` (`badges TEXT[]`), `PATCH /api/music/follow` validation, and `components/music-badges.ts` presets (`Active`, `Hiatus`, `Disband`, `GEN1`–`GEN5`, `Solo`, `Group`) plus custom badges. Replaced follower counts on `/music` and `/music/[id]` with colored badges and an inline badge editor on `/music/[id]`.
- **Original-music filtering (`lib/music-filter.ts`):** excluded remix, sped-up, slowed/reverb, instrumental, karaoke, acapella, radio/club/extended mix, live session, and member/alternate version (`(JISOO ver.)`, `(Clean)`, etc.) releases and tracks across Deezer, iTunes, and merged sync so only original music is stored and displayed.
- **Per-type summary breakdown & badge filtering:** added a clickable `By Type` breakdown (`KPOP`, `USUK`, `VPOP`, `RAP`, `JPOP` counts) inside the `/music` summary header bar, badge search + toolbar/pill badge filter on `/music`, and iTunes 30s preview fallback when Deezer returns `readable: false` tracks with empty preview URLs.

### 2026-11-25 — Scheduled Telegram photo alerts, starred daily artists, and cleaner /music UI
- **Daily starred + weekly per-type cron schedule:** switched `vercel.json` to a single daily 13:00 VN (`0 6 * * *` UTC) cron that runs starred artists (`is_starred = true`) every day plus type-specific weekly windows (Wed: `JPOP`, Fri: `KPOP`/`USUK`, Sat: `VPOP`/`RAP`), with optional `?all=true`, `?type=`, and `?starred=true` overrides. Added rerunnable `supabase-music-starred.sql` migration and `is_starred` PATCH support (with graceful read fallback if the column is not yet applied).
- **Rich Telegram photo alerts (`lib/telegram-server.ts`):** sends release cover art via `sendPhoto` / `sendMediaGroup` (with automatic `sendMessage` fallback), groups alerts per artist type, demotes remix/version/live/instrumental releases to the end, prioritizes starred and higher-follower artists first, and caps at 10 artists per type.
- **`/music` UI cleanup:** removed Grid View and view toggle, converted the Type filter into button tabs matching Status tabs, hid auto-fetched artist genre tags on `/music` and `/music/[id]`, and added ⭐ Daily Alert toggles on both views.
- **Separate 5-day type schedule, compact stats bar, Spotify-style discography, 30s audio previews & CENT Playlists:** split weekly cron into 5 separate days (Mon `RAP`, Wed `JPOP`, Fri `KPOP`, Sat `USUK`, Sun `VPOP`, plus daily starred), centered and widened `/music` Table View (`max-w-[1440px]`), replaced the 5-card stats grid with a compact single-strip header + multi-segment bar, rebuilt `/music/[id]` into a Spotify-style discography list with on-demand Deezer tracklists and 30s MP3 highlight playback (`components/music-preview-player.tsx`, `/api/music/tracks`), and added type-based CENT Playlists (`supabase-music-playlists.sql`, `/api/music/playlists`, `/music/playlists`).

### 2026-11-24 — Fix /music bugs, clear music lint, and harden music sync/UI
- **Lint & API hardening:** cleared all remaining ESLint `no-explicit-any` errors across `app/music/page.tsx`, `app/api/music/artist/[id]/route.ts`, and `lib/spotify-server.ts`. Added UUID validation (`isUuid`) to `PATCH`/`DELETE /api/music/follow`, `GET`/`DELETE /api/music/artist/[id]`, and `POST /api/music/sync`, and replaced raw error messages in `/api/music/artist/[id]` with generic responses.
- **Release sorting & sync correctness:** added `nullsFirst: false` to Postgres `release_date DESC` queries in `lib/music-server.ts`, normalized partial release dates with deterministic comparisons in `lib/music-server.ts` and `lib/musicbrainz-server.ts`, preserved existing Spotify metadata during `latestOnly` MusicBrainz sync by looking up an exact `(artist_id, title, type, year)` match before upserting, set `tracked_at` to `null` when adding untracked artists, set `latest_release_checked_at` on MusicBrainz artist adds, and always reconcile tracked status on single-artist sync.
- **Dashboard & artist detail UI:** linked artist names in Grid View to `/music/[id]`, displayed persisted `tracked_release_type` and `tracked_release_year` on the Track Playlist button before discography is loaded, surfaced delete errors, reset Add Artist modal state consistently and kept newly added artists alphabetically sorted, and added Artist Type editing plus tracked-release highlighting and selection on `/music/[id]`.
- **Dev memory stability:** disabled `experimental.turbopackFileSystemCacheForDev` in `next.config.mjs` to prevent `.next/dev` cache growth (>1 GB) and heavy compaction memory spikes on Windows during `npm run dev`.
- **Deezer-first catalog, streaming Sync All, toasts, and /music cleanup:** switched all artist search, add (`dz_<id>`), and primary sync to Deezer's public API (`lib/deezer-server.ts`, with 120ms request spacing and 429/quota retry) while keeping MusicBrainz as fallback for legacy artists. Artist avatars prioritize preserving existing Spotify CDN images, then Spotify oEmbed (when a Spotify ID/URL is present), then Deezer CDN. Added NDJSON streaming progress to `POST /api/music/sync` (`{ stream: true }`) with a live progress bar in `/music`, moved sync/track/delete/type feedback to bottom-right `sonner` toasts, and removed dead music code (`saveArtistReleasesToDB`, `saveLatestArtistReleaseToDB`, legacy CSV parsers, 403 Spotify catalog functions, unused `searchMusicBrainzArtists`, and unused types).
- **Tracked release race fix & cleaner artist header:** `reconcileTrackedReleaseStatus` now always reads fresh `tracked_release_id` and `tracked_release_title` from Supabase (preventing long-running `Sync All` from overwriting user tracking changes made mid-sync, and preserving legacy `tracked_release_title` rows). Removed the Spotify logo button next to artist names on `/music` and `/music/[id]`.
- **Instant Track Playlist covers on F5:** `getFollowedArtists` now performs one lightweight primary-key `IN (...)` lookup on `artist_releases` for `tracked_release_id`s to attach `tracked_release_cover_url` without joining full discographies, so Track Playlist thumbnails render immediately on reload.
- **Weekly cron & Telegram new-release alerts:** updated `vercel.json` cron to weekly (`0 6 * * 1`), set `maxDuration = 60` on `/api/music/sync`, moved `Sync All` live progress into an in-place updating `sonner` toast (no inline layout shift), and added `lib/telegram-server.ts`. When sync discovers a new release for an artist whose status was `done` and transitions it to `in_progress`, CENT sends a grouped Telegram alert via `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` (skipping `to_do` and already `in_progress` artists).

### 2026-11-04 — Exact IMDb matching, poster badges, pre-music cleanup
- **Wrong OMDb matches:** OMDb's title search returns the closest record, so "Schindler's List" and "Se7en" matched other titles with no rating, and some films showed another title's score. `lib/ratings-server.ts` and the TV season route now look up by TMDB's `imdb_id`; title search is used only when TMDB has no ID, and its result is kept only if the title is the same. Wrong entries already cached expire within 7 days.
- **Poster badges (`MovieCard`):** all badges share one shape. Type is a neutral chip, the logged badge uses the primary color, and a new `rank` prop replaces the type chip on Top 250 instead of an overlapping circle.
- **Toasts:** mounted the `sonner` `Toaster` in `app/layout.tsx`. It was missing, so `toast` calls from the artwork customizer and the seasons section showed nothing.
- **Cleanup:** removed the unused `TMDBPersonMovieCredit` type, a stale `.gitignore` entry for the deleted scraper, `scratch/` (one-off patch scripts and research files), stale `tsconfig.*-check*.tsbuildinfo`, and the empty `postman/` and `.cache/` folders.

### 2026-11-04 — Remove unused IMDb scraper
- Deleted `scripts/fetch_imdb.py` and removed the Python scraper from `CLAUDE.md`, `AGENTS.md` and the `change-media-feature` skills, which now name Agregarr as the IMDb fallback. Removed leftover OPhim references from the architecture snapshot.

### 2026-11-04 — Agregarr rating fallback and OMDb key rotation
- `lib/omdb-server.ts` calls OMDb with `OMDB_API_KEY`, then `OMDB_API_KEY_2ND` and `OMDB_API_KEY_3RD`. A key that returns 401 or a limit error is skipped for an hour. `lib/ratings-server.ts` and the TV season route both use it. `scripts/update-top-imdb.mjs` still uses the first key only.
- When OMDb has no IMDb score, `lib/ratings-server.ts` now asks Agregarr by IMDb ID (from OMDb, otherwise TMDB's `external_ids`) and fills `imdbRating` and `imdbVotes`, marked `source: "agregarr"`. Rotten Tomatoes and Metacritic still come from OMDb only.
- The Python scraper is out of the pipeline because IMDb answers it with HTTP 403. `scripts/fetch_imdb.py` remains in the repo, unused. The `tmdbRating` parameter, which only served the scraper, was removed.
- TasteDive (recommendations, no scores) and Watchmode (own scores, no IMDb score) were reviewed and not adopted.

### 2026-11-04 — Redesign movie and TV detail pages
- `app/movie/[id]/page.tsx` and `app/tv/[id]/page.tsx` now only load data and render a shared `components/media-detail/media-detail-view.tsx`, so both pages use the same layout: poster, info, then log box on desktop, stacked on phones and tablets.
- `components/media-detail/media-ratings.tsx` replaces the four differently styled rating cards with one strip: source, score, a bar on a common 0-100 scale, and votes or verdict. Sources without a score are left out.
- Phones now show the poster, and the movie page has its log box there. The TV page renders one `MovieLogBox` instead of a desktop and a mobile instance.
- Crew and details share one row style, every crew member links to their person page, repeated crew are merged, and TV separates "Created by" from "Director".
- **Episode ratings:** removed an IMDb value computed from the TMDB score when no real rating existed. Episodes now show only real scores.

### 2026-11-04 — First live Top 250 generation
- `lib/top-imdb-data.json` now holds the first list generated from live TMDB and OMDb data, replacing the previous data.
- `scripts/update-top-imdb.mjs` also excludes movies whose OMDb genre includes Documentary, matching `isTheatricalFeatureFilm`. TMDB tags some of these only as Music, which let a concert film through.
- The two movies this rule catches (*Bo Burnham: Inside*, *Taylor Swift: The Eras Tour*) were removed from the generated file, leaving 248 entries until the next full run refills the list to 250.
- Verified against the real Supabase project and live OMDb: diary, watchlist, movie pages and ratings load. The GitHub workflow and its secrets are still unverified.

### 2026-11-04 — Split diary and log modal, automate Top 250 list
- **`components/diary-section.tsx`** (about 1270 → 145 lines) now composes `components/diary/`: `diary-csv.ts`, `use-diary-enrichment.ts`, `use-diary-filters.ts`, `diary-filters-bar.tsx`, `diary-table.tsx`, `diary-table-cells.tsx`, `diary-poster-thumb.tsx`, `diary-dialogs.tsx`. Seven identical select blocks became one `FilterSelect`; the month badge is computed without mutating a render variable.
- **`components/log-modal.tsx`** (about 725 → 440 lines) keeps state and saving; `components/log/` holds `load-media.ts`, `star-rating.tsx`, `log-search-step.tsx` and `log-entry-step.tsx`. Fixed a spinner left running when the modal closed during a detail request, a regression from the earlier effect refactor.
- **Top 250 data:** the list moved to `lib/top-imdb-data.json`, served through server-only `getTopIMDBMovies()`, so it is no longer in client JavaScript (the home page sends only 10 movies). `scripts/update-top-imdb.mjs` replaces the deleted `scratch/generate_top_imdb.js`: it links TMDB top-rated movies to OMDb by exact `imdb_id`, requires a real rating and 25,000 votes, excludes documentaries and shorts, ranks with the IMDb Top 250 formula, and keeps the current file on any failure. `.github/workflows/update-top-imdb.yml` runs it monthly and needs repository secrets `TMDB_API_KEY` and `OMDB_API_KEY`. This is a computed approximation, not IMDb's official chart. The committed JSON is still the previous data until the first run.
- Verified with a local mock Supabase and real TMDB: diary filters, sort, search, edit, delete, inline rating/like, new TV log and Top 250 infinite scroll. The generator was tested with mocked OMDb only, because `OMDB_API_KEY` is not set locally. The configured Supabase host currently does not resolve (`ENOTFOUND`).
- Removed root `C.svg`, a byte-identical copy of the logo in use at `public/logo.svg`.

### 2026-11-04 — Harden ratings pipeline and clear non-music lint
- **Command injection fixed:** the Python IMDb scraper now runs through `execFile` with an argument array instead of a shell string, so titles from `/api/omdb` cannot execute commands (verified with POSIX `$(...)` and Windows `" & ..."` payloads). `/api/omdb` validates `tmdbId`, `mediaType`, `year`, `tmdbRating` and title length.
- **No mislabelled IMDb scores:** scraper results flagged `fallback` (the TMDB score echoed back when IMDb is unreachable; IMDb currently answers HTTP 403) are ignored instead of being saved as IMDb ratings.
- **Hardcoded keys removed:** the TMDB and OMDb fallback keys are gone from `lib/tmdb.ts`, `lib/ratings-server.ts`, the TV season route and `diary-section.tsx`. OMDb is skipped with a warning when `OMDB_API_KEY` is missing. The removed keys remain in git history and should be rotated.
- **Ratings cache keyed by media type:** local file and browser caches use `${media_type}-${tmdb_id}` (legacy entries are accepted only when their media type matches); the unique-per-`tmdb_id` Supabase row is ignored on a media-type mismatch. Country is replaced from TMDB once and marked `countrySource: "tmdb"`, avoiding a TMDB request on every cache hit. Local cache writes are atomic (temp file + rename).
- **Route hardening:** media image/customize and TV season routes validate IDs and bodies (zod for customization) and return generic error messages.
- **Lint/type cleanup (music excluded):** replaced `any` with TMDB/OMDb types, removed unused code, and replaced synchronous effect state updates with render-time prop sync, derived state, `useSyncExternalStore` (`hooks/use-is-client.ts`, `hooks/use-mobile.ts`) or event handlers (home/TV tab switching, with stale-response guards). Episode loading ignores stale season responses. Remaining lint errors are only in music files.
- **Config:** `tsconfig.json` excludes `UI_sample` and `scratch`; the no-op `proxy.ts` was removed; `.gitignore` had a UTF-16 `.cache/` entry that never applied and is now plain text. `/diary`, `/watchlist`, `/tools` and `/top-250-imdb` use `metadata` titles via thin server pages. Added root `app/not-found.tsx` and `app/error.tsx`. The home page no longer fetches an unused TMDB top-rated list.
- **Organization pass:** shared helpers now live in one place: `episodeGroupToSeasons` and `getSeasonReleaseYear` in `lib/tmdb.ts`, `toTMDBMovie` in `lib/top-imdb-data.ts`, `STAR_PATH` in `components/star-path.ts`, and diary dates use `formatDate` from `lib/utils.ts`. Removed dead code (`fetchTopRated`, `normalizeRating`, `getOrderedScores`, `isMovieLogged`, two unused date converters) and unused files (`components/theme-provider.tsx`, duplicate `components/ui/use-toast.ts` and `components/ui/use-mobile.tsx`).

### 2026-10-19 — Restore ESLint and verify hydration source
- Added ESLint 9 with the Next.js 16 flat config, excluding generated files and prototype directories. The music files touched in this work lint clean; full-project lint remains red on pre-existing rules in legacy media and UI code.
- Replaced `/music`'s mount-state effect with `useSyncExternalStore`, preserving server/client initial markup without a synchronous effect update. Music follow routes now use a concrete Spotify release type and generic error responses.
- Verified the reported hydration warning diff contains only `bis_skin_checked`, injected after server rendering; the served HTML has no such attribute. App-level suppression was not expanded because it would hide unrelated hydration faults.

### 2026-10-19 — Keep MusicBrainz and Spotify artist sources linked
- Artist lookup retains the exact Spotify profile URL associated with the MusicBrainz artist ID. Spotify oEmbed is the preferred image source; Spotify Web API and linked Wikidata/Wikimedia are fallbacks. Only the image URL is persisted, and manual sync can replace an older Wikimedia image without changing progress fields.
- Verified the three recently added artists, JISOO, ROSÉ, and JENNIE, now have Spotify CDN artist images. The local Spotify Web API artist endpoint returned HTTP 403, while official oEmbed returned thumbnails.
- Added Spotify's official white full-logo asset beside linked artist images and display Spotify thumbnails without cropping.
- Kpop Wiki/Fandom API returned HTTP 403 in the local environment, so it remains an optional reference rather than an automatic catalog source.

### 2026-10-19 — Restore music artwork and cache artist search
- New and manually synced MusicBrainz artists resolve images from an exact Wikidata relation and Wikimedia Commons, then from an exact Spotify relation when available; the URL is persisted without changing user-managed fields.
- Release groups use Cover Art Archive cover URLs, preserving existing Spotify covers. Broken or unavailable remote images fall back to a local icon.
- Repeated artist searches reuse a bounded 15-minute server cache and browser session cache; the search response also provides private HTTP caching. No cookie or extra Supabase read is needed for search.

### 2026-10-19 — Restore MusicBrainz search and migrate legacy music sync safely
- MusicBrainz requests now use a repository-contact User-Agent by default, so search works without an extra environment variable. A configured `MUSICBRAINZ_USER_AGENT` still overrides it.
- Sync resolves old Spotify artist IDs through exact MusicBrainz Spotify-URL relationships in batches, stores only verified MusicBrainz IDs, and no longer sends release requests to Spotify (which returned HTTP 403 in local verification).
- Existing Spotify release IDs, cover art, track counts, dates, and tracked selection are preserved when an equivalent MusicBrainz release is linked. Older MusicBrainz catalog dates do not replace a newer stored latest release.
- Sync reports unmatched artists and artists without eligible MusicBrainz releases. Local verification: search returned eight results; one artist sync retained its tracked release; full sync completed 30/32 matched artists with two unmatched and two without eligible releases.

### 2026-10-19 — MusicBrainz catalog and lower Supabase I/O for /music
- New artist search/add and release sync use MusicBrainz IDs and release groups. Existing Spotify artists keep their stored identities and Spotify sync; historical matching requires a separate migration. No tracked release is rewritten.
- Added a rerunnable SQL migration for nullable MusicBrainz IDs, with setup guidance and a required identifying User-Agent.
- Dashboard/refresh now load artist rows only; the release picker fetches one artist's discography on demand. Detail sync reuses its response rather than refetching.
- Daily sync compares only the latest stored release, performs no write for unchanged data, and combines latest snapshot/status changes into one artist update. Full discography comparison remains limited to add/manual sync.
- Artist adds are insert-only so a duplicate request cannot reset tracked progress or other user-managed fields.

### 2026-09-17 — Standalone NguonC watch area
- Added `/watch` for latest releases, title search and pagination, and `/watch/[slug]` for NguonC-only metadata and server/episode playback. Identity now uses the original provider slug; no TMDB lookup or title mapping participates in playback.
- Removed playback from TMDB movie/TV details. Added Watch navigation and a dedicated watch header. Subtitles and local video are absent from this viewing flow.
- Provider metadata is cached for 30 minutes with timeout/error states; streams are not proxied or stored in Supabase. Added reload and source-player fallback for unavailable embeds.

### 2026-09-17 — Automatically load NguonC player
- Detail players resolve the current title on mount and immediately load the unique exact NguonC match, with cancellation and retry handling. Removed manual Find sources search; ambiguous matches require confirmation to avoid playing a different title.
- Removed local video inputs and object URLs. Kept local subtitle files and provider server/episode selection.
- Existing detail routes currently carry TMDB IDs rather than NguonC slugs, so cached title resolution bridges these identifiers.

### 2026-09-17 — On-demand movie/TV playback and dual subtitles
- Added a bottom-of-detail player to existing movie and TV routes, with explicit NguonC title/server/episode selection and cached server-side metadata requests.
- Supports provider embeds, native/HLS.js direct streams when available, and local video. Two independent English/Vietnamese/Korean SRT/VTT tracks render against video time with individual offsets and container fullscreen.
- Added OpenSubtitles search/download endpoints using a server-only API key, explicit download actions, quota errors and local-file fallback. Embedded cross-origin players clearly explain that external dual subtitles cannot synchronize.
- No database or media-storage writes; documented API setup and external-player constraints in `WATCH_SETUP.md`.

### 2026-09-12 — Reduce Supabase Disk IO from daily music sync
- **Latest-only cron:** the daily job fetches only Spotify's first page of newest candidates, reads one newest stored release per artist, and writes at most one release when that snapshot differs. Full discography sync is now limited to Add Artist and explicit manual sync.
- **Diff-only release writes:** daily Spotify sync compares stored release snapshots and only upserts new or changed rows; unchanged discographies now produce zero `artist_releases` writes.
- **Removed destructive write amplification:** an upsert error no longer deletes and reinserts an artist's complete catalogue, protecting both Disk IO and tracked release references.
- **Smaller sync reads:** background sync no longer joins every release onto every followed artist, status reconciliation reads only artist metadata plus the newest release ID, and batch responses no longer serialize full catalogues.
- **Targeted index:** added a rerunnable `(artist_id, release_date DESC)` index migration for newest-release lookups.

### 2026-08-30 — Hidden artist type field and production music sync readiness
- **Cleaner library views:** removed the artist Type field from both table rows and grid cards while retaining the type filter and the required VPOP-default choice in Add Artist.
- **Verified daily refresh:** `/api/music/sync` remains scheduled by `vercel.json` at 06:00 UTC daily; each run refreshes `artist_releases`, the latest-release snapshot, and automatic tracking status.
- **Production environment contract:** documented `CRON_SECRET` and the server-only Supabase service-role key, removed the unused Spotify redirect URI, and deduplicated Spotify credentials in `.env.example`. Spotify uses Client Credentials Flow and has no callback route.

### 2026-08-30 — Artist Type classification and filtering
- **Country column reused safely:** `follow_artists.country` now stores the user-managed artist type `KPOP`, `USUK`, `VPOP`, `RAP`, or `JPOP`; legacy country values are normalized on read and covered by a rerunnable SQL migration.
- **Deployment migration:** `supabase-music-artist-types.sql` updates the default, maps legacy values, and adds the five-value check constraint without creating a new column.
- **Add and edit workflow:** Add Artist defaults to VPOP and exposes a five-option type selector. Type remains editable from both table and grid views through a validated PATCH request.
- **Type filter:** `/music` can filter the library by artist type alongside the existing status and text filters.

### 2026-08-29 — Automatic music progress, chronological picker, and stable table UI
- **Automatic status lifecycle:** tracked release selection now owns status: no selection is `to_do`, selecting the newest release is `done`, and selecting any older release is `in_progress`. Spotify sync re-evaluates the status so a newly discovered release moves a previously completed artist back to `in_progress`.
- **Daily Vercel refresh:** added a protected GET sync path and `vercel.json` cron schedule for 06:00 UTC daily. It accepts Vercel `CRON_SECRET` and the existing `BOT_CRON_SECRET` fallback.
- **Progressive release picker:** artists without a tracked release see releases oldest-to-newest; tracked artists see only the range from their selected release through the newest release.
- **Table and language pass:** the desktop table now uses a fixed column grid, stable row height, bounded text, linked artist names, automatic status badges, and a narrower cover-first playlist control. Music UI copy is English except artist and release names.

### 2026-08-29 — Allow 127.0.0.1 development hydration for /music
- **Environment mismatch fixed:** local music/Spotify development uses `http://127.0.0.1:3000`, while Next.js was blocking dev resources requested from that origin. `allowedDevOrigins` now explicitly permits `127.0.0.1`.
- **Verification target corrected:** interactive `/music` tests now use the same 127.0.0.1 origin as the user's browser instead of localhost, preventing false positives from testing a different origin/bundle.

### 2026-08-29 — Restore pointer affordance for interactive controls
- **Root cause:** Tailwind's base reset left native buttons with `cursor: default`, making enabled `/music` actions appear non-interactive even though hit-testing reached the correct button and no overlay blocked pointer events.
- **Global interaction affordance:** enabled buttons, links, and ARIA buttons now use the pointer cursor; disabled controls use the not-allowed cursor.
- **Mouse-level verification:** `/music` controls are checked through coordinate hit-testing and physical pointer clicks, not only DOM enabled state.

### 2026-08-29 — Visual Track Playlist picker and private music header
- **Cover-first playlist picker:** Track Playlist now opens a horizontally scrollable release gallery sourced from `artist_releases`, including album/single/EP artwork, type, year, current selection, and a clear option.
- **Persisted UI feedback:** selecting a release saves the tracked release snapshot through the scoped music PATCH route, updates the local artist state immediately, and shows a visible success or error message.
- **Hidden music navigation:** `/music` and artist details now use a dedicated minimal header whose logo returns home. Music was removed from the main header navigation and remains accessible from the footer.

### 2026-08-29 — Restore /music interactions and database-backed Track Playlist
- **Hydration restored:** `/music` and `/music/[id]` now use the client-side detail header wrapper instead of passing event handlers from Server Components into `Header`, allowing Add Artist, Sync, filters, dialogs, and row actions to hydrate and respond normally.
- **Track Playlist selector:** the music dashboard loads each artist's `artist_releases`, exposes those releases in table/grid selectors, and persists the selected release ID plus its title/type/year snapshot to `follow_artists`.
- **Safer updates:** the music PATCH route accepts only status or tracked-release selection and verifies that a selected release belongs to the artist before saving it.

### 2026-08-29 — Harden /music sync persistence and feedback
- **Server-only Supabase writes:** music data access now uses a server-only Supabase client that prefers `SUPABASE_SERVICE_ROLE_KEY` for sync writes, with anon fallback for local dev. This keeps `/api/music/sync` from depending on browser/anon permissions when saving `artist_releases`.
- **Visible sync result:** `/music` and `/music/[id]` now show explicit sync success/error banners, including synced artist/release counts, so failed saves are no longer hidden in the console.
- **Manual verification:** local `/api/music/sync` returns success for all 3 followed Spotify artists and persisted releases are readable through `/api/music/artist/[id]`.

### 2026-08-26 — Fix Spotify discography sync pagination
- **Root cause fixed:** Spotify now limits `GET /artists/{id}/albums` to 10 results; the prior `limit=50` request received `400 Invalid limit`, so no releases were ever saved.
- **Complete sync:** fetches every Spotify discography page using `limit=10`, `offset`, and the configured VN market before deduplicating and persisting releases.
- **Truthful sync responses:** single and batch sync now report Spotify/save failures rather than updating the checked timestamp and claiming success with zero releases. The music UI displays those sync errors with its existing retry banner.

### 2026-08-26 — Make /music data-load failures recoverable
- **Honest failure handling:** `getFollowedArtists()` now surfaces Supabase query failures instead of silently returning an empty library; `/api/music/follow` therefore returns its existing error response correctly.
- **Resilient music page:** `/music` preserves the dashboard shell on an initial server fetch failure and shows a retryable error. Refresh now reports API failures rather than leaving stale/empty data with no explanation.
- **Server boundaries:** marked the privileged music service and Spotify integration as server-only.

### 2026-08-26 — Update artist_releases SQL schema in supabase-schema.sql
- **Rebuilt `artist_releases` Table Schema**: Updated `supabase-schema.sql` with updated table definition for `artist_releases`, adding explicit type check constraints (`single`, `ep`, `album`, `other`), `cover_url` for album art, `total_tracks`, `release_date`, and indexes (`artist_id`, `spotify_artist_id`, `release_date`).

### 2026-08-26 — Discography DB persistence & Radix AlertDialog delete confirmation
- **Artist Discography Persistence in DB**: Saved full Spotify discography fetched during follow (`POST /api/music/follow`) and sync (`POST /api/music/sync`) directly to the Supabase `artist_releases` table via `saveArtistReleasesToDB`.
- **Radix UI AlertDialog for Deleting Artists**: Replaced native browser `confirm()` in `components/music-client.tsx` with `@radix-ui/react-alert-dialog` component (`AlertDialog`, `AlertDialogContent`, `AlertDialogAction`, etc.) providing confirmation with artist name and loading state.

### 2026-08-26 — Music UI overhaul: latest release auto-fetch, multi-group sorting & sync API
- **Fix Latest Release Sorting**: Refactored `fetchLatestRelease()` in `lib/spotify-server.ts` to fetch 50 items (including both `album` and `single`/`ep` groups) and sort client-side by `release_date desc`. This guarantees Singles and EPs take priority over older Albums when they are the true latest release.
- **Sync API Route (`app/api/music/sync/route.ts`)**: Created `POST /api/music/sync` supporting single-artist sync (`{ id }`) or batch sync across all artists (`{}`).
- **On-Demand Sync Buttons**: Added "Sync All Releases" button in the top banner and individual sync (refresh icon) buttons on each row/card to let users manually trigger latest release updates anytime.
- **Auto-Fetch on Add**: Integrated `fetchLatestRelease()` into `POST /api/music/follow` so adding a new artist from Spotify automatically populates their latest release title, type, and year upon insertion.

### 2026-08-26 — Music UI overhaul: all columns, latest release, Spotify search Add Artist
- **Table Columns Merged & Cleaned**: Removed standalone Gender and Country columns from the table/grid. Merged artist avatar, name, genres, follower count, and Spotify external link into a single "Artist" column. Added "Latest Release" column showing `latest_release_title`, `latest_release_type`, `latest_release_year` with emerald color coding.
- **Add Artist via Spotify Search**: Replaced manual-entry form with a live Spotify search modal (debounced 400ms) that queries `GET /api/music/search?q=...`. Results show avatar, name, genres, followers; one-click "Add" inserts to Supabase with full Spotify metadata. Already-followed artists show a green "Added" badge.
- **Spotify Server Integration**: Created `lib/spotify-server.ts` with `getSpotifyAccessToken()` (client credentials flow, in-memory token cache) and `searchSpotifyArtists()`. Created `app/api/music/search/route.ts` endpoint.
- **Grid View Updated**: Both Tracked Release and Latest Release cards shown in grid cards with distinct styling.
- **Typecheck**: `npx tsc --noEmit` passes with zero production errors (only pre-existing `UI_sample/` errors).

### 2026-08-25 — Create new /music path and modern follow_artists UI
- **Data Access Layer**: Created `lib/music-server.ts` with Supabase CRUD operations (`getFollowedArtists`, `addFollowArtist`, `updateFollowArtist`, `deleteFollowArtist`) for `follow_artists` table using `STATIC_USER_ID = "FILMFAN_01"`.
- **API Route**: Created `app/api/music/follow/route.ts` supporting GET, POST, PATCH, DELETE requests.
- **Modern Music UI Dashboard**: Built `components/music-client.tsx` featuring stats cards (Total, Done, In Progress, To Do, completion bar), status filter tabs, gender filter, Table & Grid view toggle, and Add Artist modal.
- **RSC Route**: Created `app/music/page.tsx` with server-side pre-fetching to prevent hydration flashes.
- **Header Navigation**: Added `Music` link to top navigation bar in `components/header.tsx`.

### 2026-08-24 — Music Tracker Enhancements & Fixes
- **Artist Discography Isolation:** Restricted `fetchAndCrossCheckDiscography` in `lib/music-releases.ts` to strictly derive releases from the artist's Spotify ID (`spotifyId`), preventing cross-artist collisions (e.g. SOOBIN VN vs SOOBIN TXT). External music sources (MusicBrainz, Last.fm, iTunes) are now strictly used to verify release years/dates/covers rather than inserting loose name-matched albums.
- **Title Cleaning:** Strip redundant release suffix badges (e.g., `- Single`, `(EP)`, `- Album`) from release titles using `cleanReleaseTitle`.
- **UI Toggle Improvements:** Updated tracklist expansion button in `app/music/[id]/artist-detail-client.tsx` to hide for single-track releases (`total_tracks <= 1` or `type === "single"`).
- **SSR Pre-fetching & Hydration:** Handled initial artist data pre-fetching in `app/music/page.tsx` (RSC) to prevent client-side SSR hydration attribute mismatch errors.

---

## 1. What is CENT?

A **premium personal media tracker / catalog** (private, single-user app). It aggregates **Movies, TV Series, Comics, and Music** from public APIs and lets the user log, rate, and curate what they watch/read/listen to.

- **Framework:** Next.js **16** (App Router, RSC) + React **19** + TypeScript **5.7**
- **Styling:** Tailwind CSS **v4** (`@tailwindcss/postcss`), `tw-animate-css`, dark theme forced (`<html class="dark">`)
- **UI kit:** shadcn/ui-style components (Radix primitives) in `components/ui/*` + `lucide-react` icons
- **Backend/DB:** **Supabase** (Postgres) — diary, watchlist, media customizations, music artists, OMDb cache
- **Fonts:** Space Grotesk (sans), IBM Plex Mono (mono)
- **Deploy:** Vercel (cron in `vercel.json` → daily music refresh at 06:00 UTC)
- **Build note:** `next.config.mjs` sets `typescript.ignoreBuildErrors: true` (TS errors won't block builds).

### Domains / features
1. **Films (Movies + TV)** — trending / now playing / top rated / latest-by-country, search (multi-language), detail pages with aggregated ratings, seasons/episodes, artwork customization.
2. **Diary** — log watched films/TV (rating 0–5 half-stars, review, tags, liked, rewatch, season#).
3. **Watchlist** — save-for-later.
4. **Comics** — search + read (via OTruyen), "clean catalog" filter (completed only, excludes adult/BL genres).
5. **Music** — K-pop/artist release tracker (Supabase table + MusicBrainz/Spotify latest-release resolver, bulk Excel-paste editor).
6. **Person pages** — TMDB person detail + combined credits.
7. **Top 250 IMDb** — curated list page.

---

## 2. External APIs / Data Sources

| Source | Used for | Key/env | Notes |
|---|---|---|---|
| **TMDB** | Movie/TV/person metadata, images | `NEXT_PUBLIC_TMDB_API_KEY` (required, no fallback) | Native-language poster resolution logic |
| **OMDb** | IMDb / RT / Metacritic ratings | `OMDB_API_KEY`, optional `OMDB_API_KEY_2ND`, `OMDB_API_KEY_3RD` (OMDb skipped if none set) | Cached 7 days, keyed by media type + TMDB ID; next key used when one runs out |
| **OTruyen** (`otruyenapi.com`) | Comics search / detail / chapters | none | Clean-catalog genre filter |
| **MusicBrainz** | Latest release resolution (primary) | UA string | Disambiguation ranking |
| **Spotify** | Latest release fallback + artist name | `SPOTIFY_CLIENT_ID`/`SPOTIFY_CLIENT_SECRET` | Client-credentials flow |
| **Agregarr** | IMDb rating and votes when OMDb has none | None (`api.agregarr.org`) | Serves IMDb's daily ratings dataset by IMDb ID; failures leave the IMDb score hidden |
| **Supabase** | Persistence | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Static user id `FILMFAN_01`, open RLS |

**Ratings pipeline priority** (`lib/ratings-server.ts`): local file cache → Supabase `omdb_cache` → OMDb API → Agregarr. Display order (`lib/omdb.ts`): IMDb → RT → TMDB → Metacritic. Never fakes IMDb from TMDB.

---

## 3. Project Tree (key paths)

```
CEnt/
├─ app/                              # Next.js App Router
│  ├─ layout.tsx                     # Root layout, fonts, metadata (title "CENT"), forced dark
│  ├─ page.tsx                       # Home (RSC): trending/nowPlaying/topRated/latestVietnam → HomeClient
│  ├─ globals.css                    # Tailwind v4 theme tokens
│  ├─ movie/[id]/page.tsx            # Movie detail
│  ├─ tv/[id]/page.tsx               # TV detail (seasons/episodes)
│  ├─ person/[id]/
│  │  ├─ page.tsx  · person-client.tsx   # Person detail + combined credits
│  ├─ comic/
│  │  ├─ page.tsx · comic-search-client.tsx · layout.tsx
│  │  └─ [slug]/page.tsx · [slug]/chapter/[id]/   # Comic detail + reader
│  ├─ music/    page.tsx · layout.tsx            # Music artist tracker
│  ├─ diary/    page.tsx                          # Watch diary
│  ├─ watchlist/page.tsx
│  ├─ tv-series/page.tsx · top-250-imdb/page.tsx
│  └─ api/                           # Route handlers
│     ├─ omdb/route.ts               # GET ratings (→ ratings-server)
│     ├─ media/[type]/[id]/images/route.ts   # posters/backdrops + original_language
│     ├─ tv/[id]/season/[seasonNumber]/route.ts
│     ├─ comic/{search,demo,[slug]}/route.ts · comic/chapter/[id]/route.ts
│     ├─ ophim/route.ts · ophim/[slug]/route.ts
│     └─ music/latest-release/route.ts        # cron target (?all=1)
├─ components/
│  ├─ ui/*                           # ~55 shadcn/Radix primitives
│  ├─ home-client.tsx · header.tsx · footer.tsx · movie-grid.tsx
│  ├─ detail-header.tsx · comic-header.tsx
│  ├─ artwork-customizer.tsx · customizable-poster.tsx
│  ├─ tv-seasons-section.tsx · tv-series-client.tsx
│  ├─ diary-section.tsx · log-modal.tsx · movie-log-box.tsx · date-picker.tsx
│  ├─ music-bulk-editor.tsx · theme-provider.tsx
├─ lib/
│  ├─ tmdb.ts                        # TMDB client, search, detail, native-poster resolution
│  ├─ omdb.ts                        # OMDb parse + score ordering + client fetch (localStorage cache)
│  ├─ ratings-server.ts             # Server ratings pipeline (cache→OMDb→Agregarr)
│  ├─ music.ts · music-releases.ts   # Music artist CRUD / latest-release resolver
│  ├─ supabase.ts                    # Client + Diary/Watchlist/Customization CRUD
│  ├─ top-imdb-data.ts + .json · utils.ts
├─ types/index.ts                    # All shared TS types (TMDB*, DiaryEntry, MusicArtist, …)
├─ scratch/                          # experiments (rt html/svg)
├─ UI_sample/                        # Reference/prototype UI (NOT the live app)
├─ public/                           # logo.svg, no-poster.svg
├─ postman/                          # Postman workspace (collections/envs/etc — currently empty)
├─ supabase-schema.sql               # Film schema: diary_entries, omdb_cache, watchlist, media_customizations
├─ supabase-music-schema.sql         # music_artists schema + migrations
├─ omdb_local_cache.json             # Local file cache for ratings
├─ next.config.mjs · vercel.json · tsconfig.json · components.json · package.json
└─ task.md                           # Current sprint task list (Phase 2)
```

---

## 4. Supabase Schema (summary)

- **`diary_entries`** — user_id, tmdb_id, media_type (movie|tv), title, year, poster_path, director, watched_on, watched_before, review, tags[], `rating REAL 0–5` (half-star), liked, `season_number`.
- **`watchlist`** — user_id, tmdb_id, media_type, title, year, poster_path; UNIQUE(user_id, tmdb_id, media_type).
- **`omdb_cache`** — tmdb_id UNIQUE, response JSONB, updated_at (7-day TTL).
- **`media_customizations`** — custom_poster_path, custom_backdrop_path, season_group_id, custom_season_names JSONB; UNIQUE(user_id, tmdb_id, media_type).
- **`music_artists`** — artist metadata, target release + latest release, spotify_id, musicbrainz_id, progress/status, generation, country/genre.
- RLS enabled but **open** (`USING(true)`) — single private user (`FILMFAN_01`), no auth yet.

---

## 5. Conventions & Gotchas

- **Bilingual code:** Comments/notes are often in **Vietnamese**; identifiers/UI in English.
- **TV normalization:** TV responses are normalized to the `TMDBMovie` shape (`name→title`, `first_air_date→release_date`) via `normalizeTV()` in `lib/tmdb.ts`.
- **Server vs client OMDb:** `lib/omdb.ts` = client-side (localStorage 7-day cache, hits `/api/omdb`). `lib/ratings-server.ts` = server pipeline (file + Supabase cache, Agregarr fallback).
- **Images:** allowed remote hosts declared in `next.config.mjs`. `getPosterUrl()` handles TMDB relative paths, full URLs, data URLs, and local placeholders.
- **No auth:** everything scoped to `STATIC_USER_ID = "FILMFAN_01"`.
- **`UI_sample/`** is a prototype/reference — do **not** treat as production code.
- **TS build errors ignored** — don't rely on `next build` to catch type errors.

---

## 6. Change History (append-only — newest at top)

> Format: `### YYYY-MM-DD — short title` then bullets of what changed + files. Add a new entry each session; never edit older ones.

### 2026-08-24 — Server-Side Pre-fetching (RSC) & Instant Data Loading for Music
- **RSC Pre-fetching & Hydration Optimization**:
  - `app/music/page.tsx`: Updated to fetch followed artists directly from Supabase DB via `getFollowedArtists()` on the server side before rendering, eliminating client-side fetch delay and hydration mismatches.
  - `app/music/music-client.tsx`: Updated component props to accept `initialArtists`, rendering instantly with pre-loaded database data on SSR without relying solely on client-side `useEffect` API calls.
- **Build & Typecheck**: `npx tsc --noEmit` verifies zero production errors outside legacy `UI_sample/` prototype.
- **Full Discography & Cover Art Upsert**:
  - `lib/music-releases.ts`: Increased Spotify discography fetch pagination limit (10 pages / 500 items max) so an artist's full discography is completely resolved.
  - `lib/music-server.ts`: Changed `addFollowArtist()` to use `.upsert(releaseRows, { onConflict: "artist_id,title,type,year" })` instead of `.insert()`, ensuring album covers (`cover_url`), tracks count, and release items are durably saved to Supabase without silent drop errors.
- **Tracklist Resolution Endpoint & Full Track Display**:
  - `lib/music-releases.ts`: Added `fetchSpotifyAlbumTracks(spotifyAlbumId)` to query Spotify API for the complete tracklist of any Album or EP.
  - Created `/api/music/albums/[id]/tracks/route.ts` API endpoint.
  - `app/music/[id]/artist-detail-client.tsx`: Added expandable tracklist section under each EP/Album showing all tracks in order with duration and explicit tags.
- **Horizontal Row Layout for Discography**:
  - Redesigned `/music/[id]` discography section from grid cards to compact horizontal rows featuring cover thumbnails, release type tags, dates, track counts, expand tracklist toggles, and one-click tracking buttons.
- **Click-to-Select Progress Tracking**:
  - `app/music/music-client.tsx`: Replaced manual free-text input box in Quick Progress Edit Modal with a direct release dropdown picker loaded directly from the artist's real discography, preventing arbitrary text input errors.
- **Build & Typecheck**: `npx tsc --noEmit` and `npm run build` pass cleanly with zero production errors.

### 2026-08-24 — Fix SSR hydration attribute mismatches & SUPABASE_SERVICE_ROLE_KEY fallback
- **SSR Hydration Fixes**:
  - `components/ui/calendar.tsx`: Replaced non-deterministic `toLocaleDateString()` on `data-day` attribute with deterministic ISO `YYYY-MM-DD` string, fixing the React 19 hydration mismatch error where server and browser locale formatting differed.
  - `components/tv-seasons-section.tsx`: Replaced `toLocaleDateString("en-US", ...)` in `formatAirDate()` with static string splitting to prevent timezone shift mismatches between server Node.js and browser rendering.
  - `app/layout.tsx`: Added `suppressHydrationWarning` to `<body>` to handle browser-extension attribute injections.
- **Supabase Admin Client Fallback**: updated `lib/music-server.ts` and `lib/spotify-server.ts` to fall back to `NEXT_PUBLIC_SUPABASE_ANON_KEY` if `SUPABASE_SERVICE_ROLE_KEY` is omitted from `.env`.
- **Music Releases Service**: exported `fetchLatestFromSpotify(spotifyId)` in `lib/music-releases.ts` for `lib/spotify-server.ts`.
- **Build & Typecheck**: `npx tsc --noEmit` and `npm run build` pass with zero production errors.

### 2026-08-24 — Bayesian Weighted Rating & Theatrical Feature Film filter for Top IMDb by year
- **Bayesian Weighted Rating (IMDb Top 250 Formula)**: added `calculateWeightedRating(v, R, m, C)` in `lib/tmdb.ts`. Formula: `WR = (v / (v + m)) * R + (m / (v + m)) * C` where `v = voteCount`, `m = 1000`, `R = imdbRating`, and `C = poolMeanRating`. In `components/home-client.tsx`, year-based Top IMDb filtering sorts candidate movies strictly by Bayesian Weighted Rating (`WR`).
- **Theatrical Feature Film Filter**: added `isTheatricalFeatureFilm()` in `lib/tmdb.ts` to exclude documentaries, short films (<40 min runtime), non-movie types, and music documentaries/concert films.
- **Candidate Pool Expansion**: `fetchTopRatedByYear()` in `lib/tmdb.ts` queries 3 pages from TMDB discover to build a rich candidate pool before applying feature film filtering and Bayesian Weighted Rating sorting.
- **Build & Typecheck**: `npx next build` and `npx tsc --noEmit` pass with zero production errors.

### 2026-08-24 — Sleek Card Blocks rating score UI for /movie/[id] and /tv/[id]
- **Ratings UI Upgrade**: redesigned score rating badges on both movie (`app/movie/[id]/page.tsx`) and TV series (`app/tv/[id]/page.tsx`) detail pages to use sleek backdrop-blurred card blocks. Includes platform brand colors (IMDb gold, Rotten Tomatoes red, TMDB sky blue, Metacritic emerald/amber/red), bold numerical typography, and subtle vote count subtexts.
- **Build & Typecheck**: `npx next build` and `npx tsc --noEmit` pass with zero production errors.

### 2026-08-24 — Top IMDb year filter vote count threshold (>1000 votes)
- **Top IMDb Year Filter (>1000 IMDb votes)**: in `components/home-client.tsx`, when filtering Top IMDb by year (e.g. 2026, 2025, 2024...), movies are parsed for `imdbVotes` from OMDb data and must have > 1,000 votes/reviews (`imdbVotes > 1000`) to qualify. Niche/obscure films with artificially high ratings from few reviews are excluded.
- **Candidate Pool (`lib/tmdb.ts`)**: `fetchTopRatedByYear()` now queries 2 pages of TMDB discover results (`vote_count.gte: 50`) to provide a broader pool of candidates before filtering by OMDb IMDb votes (>1000) and music documentaries.
- **Build & Typecheck**: `npx next build` and `npx tsc --noEmit` pass with zero production errors.

### 2026-08-24 — Top IMDb music doc filter & Latest by Country USA priority
- **Top IMDb Music Documentary Filter**: created `isMusicDocumentary` in `lib/tmdb.ts` to detect films with both `Music` (10402) and `Documentary` (99) tags. Filtered out concert documentaries (e.g. Taylor Swift concert films) from `lib/top-imdb-data.ts`, `fetchTopRated()`, `fetchTopRatedByYear()`, and `home-client.tsx` year filtering.
- **Latest by Country USA Priority**: updated `app/page.tsx` and `components/home-client.tsx` to default to USA as the primary country (`fetchLatestByCountry("usa")`), reordering tabs to USA → Vietnam → Korea → Japan.
- **Build & Typecheck**: `npx next build` and `npx tsc --noEmit` pass with zero production errors.

### 2026-08-24 — Remove /comic domain, OPhim, and OTruyen integrations
- **Comic domain deletion**: deleted `app/comic/` (all pages, layouts, client components), `app/api/comic/` (search, detail, chapter, demo routes), `components/comic-header.tsx`, and `lib/otruyen.ts`. Removed `/comic` link from `components/footer.tsx`.
- **OPhim integration deletion**: deleted `lib/ophim.ts` and `app/api/ophim/` routes. Removed OPhim IMDb fallback step from `lib/ratings-server.ts`.
- **Config & Domain cleanup**: removed `img.ophim.live`, `img.otruyenapi.com`, and `sv1.otruyencdn.com` from `next.config.mjs` remotePatterns. Updated `CLAUDE.md`.
- **Typecheck & Build**: `npx tsc --noEmit` and `npm run build` pass cleanly without errors.

### 2026-08-24 — Fix TypeScript compilation errors for /comic and /film paths
- `app/top-250-imdb/page.tsx`: added `toTMDBMovie()` converter to bridge `TopIMDBMovie` → `TMDBMovie` (fixes `original_title`, `backdrop_path`, `overview`, `popularity`, `original_language` mismatch), removed `as any` cast.
- `components/home-client.tsx`: same `toTMDBMovie()` converter replacing `topIMDBMovies as any` casts (both initial state and reset-to-all branches).
- `hooks/use-mobile.ts`: created standard shadcn `useIsMobile` hook (required by `components/ui/sidebar.tsx`).
- `hooks/use-toast.ts`: created standard shadcn `useToast` hook + `toast()` function (required by `components/ui/toaster.tsx`).
- Typecheck: `npx tsc --noEmit` shows only pre-existing `UI_sample/` errors (prototype, not production).
- Build: `npm run build` succeeds — all routes (/comic, /film, API) compile cleanly.

### 2026-08-24 — Fix localhost development redirect loop
- `proxy.ts`: removed the development-only redirect from `localhost` to `127.0.0.1`, which returned `307 Location: /` and prevented the local site from loading.

### 2026-08-12 — Movie route resilience, authoritative countries, and existing-log modal
- `lib/tmdb.ts`: retries transient TMDB 403/429/5xx responses and falls back from the large appended detail request to base metadata, preventing valid movie routes such as `/movie/43347` from becoming a local 404/403 failure when optional credits/images are denied.
- `lib/ratings-server.ts`: refreshes country metadata from TMDB production countries even on local/Supabase rating-cache hits, preventing stale OMDb/OPhim country fallbacks.
- `components/diary-section.tsx`: country filtering now uses every TMDB `production_countries` value, uses `origin_country` only as a TV fallback, and versions the browser cache so stale merged values are discarded. Multi-country films remain filterable under every country.
- `components/log-modal.tsx`: loads and displays the latest existing log for the selected movie/season, visibly marks it as previously logged, pre-fills saved state, and updates that entry on Save.
- Per request, no tests were added or run.

### 2026-08-11 — Diary & film "logged" indicators + diary search (Phase 2)
Focus: `/diary`, `/` (films) and film/TV content. Bug fixes + optimizations.

- **"Logged / rewatch" badge on poster cards** — users can now see at a glance which films/TV they've already logged (previously invisible on home + search grids).
  - `lib/supabase.ts`: new `LoggedStatus` type + `getLoggedStatusMap()` / `refreshLoggedStatusMap()`. Loads the whole diary once into a module-cached `Map` keyed `${media_type}-${tmdb_id}` (single query for the entire page — perf/token-friendly). Tracks `logged`, `rewatched` (any entry with `watched_before`), and highest `rating`.
  - `components/movie-grid.tsx` (`MovieCard`): reads the cached map and renders a green top-right badge — `Eye` icon = logged, `RotateCcw` = rewatched, plus the user's star rating. Shows everywhere `MovieCard` is used (home carousels, search results). Cache resets on full page reload (detail pages already `window.location.reload()` after logging).
- **Diary local search bar** — `/diary` previously had no in-page search (the header box just redirected to home).
  - `components/diary-section.tsx`: added a `searchText` input in the filter bar that filters the already-loaded diary entries by **title (substring)** OR **tmdb_id** — pure client-side over loaded DB data, no extra network call. Includes a clear (✕) button; wired into the `filteredEntries` memo + pagination reset.
- **Rating sort in /diary** — verified already implemented (`sortBy: "date" | "rating"` + asc/desc toggle, rating high→low default, tie-break by watched date). Left as-is; confirmed working.
- Typecheck: `npx tsc --noEmit` shows no new errors in the edited files. Remaining errors are pre-existing/stale (`.next/types`, `top-250-imdb`, `music-bulk-editor`, `UI_sample/`) and unrelated.

### 2026-08-11 — Baseline documentation created
- Read entire codebase and created this `PROJECT_HISTORY.md` as the persistent context/changelog. No source code changed (read-only phase).
- Captured architecture snapshot, external APIs, project tree, Supabase schema, and conventions as of this date.
- Existing `task.md` (Phase 2) items already marked done in that file (not re-verified here):
  - `getOmdbData` localStorage-first optimization (`lib/omdb.ts`)
  - `/api/omdb` in-memory caching (`app/api/omdb/route.ts`)
  - `/api/media/[type]/[id]/images` returns `original_language` (route)
  - `ArtworkCustomizer` sorting/limits (`components/artwork-customizer.tsx`)
  - Person page: split Variety/Game Shows + dedupe Crew credits (`app/person/[id]/person-client.tsx`)
```
