# CENT — Project History & Context

> **Purpose:** Single source of truth for this codebase so future sessions can load context cheaply (read this file first, then only open the specific files a task needs). Keep the **Architecture Snapshot** current; **append** to the **Change History** log — never rewrite past entries.

_Last synced with code: 2026-08-24_

---

## Change History Log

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
| **TMDB** | Movie/TV/person metadata, images | `NEXT_PUBLIC_TMDB_API_KEY` (hardcoded fallback in `lib/tmdb.ts`) | Native-language poster resolution logic |
| **OMDb** | IMDb / RT / Metacritic ratings | `OMDB_API_KEY` (fallback `7d5469f2`) | Cached 7 days |
| **OPhim** (`ophim1.com`) | Secondary IMDb score + VN film meta | none | Fuzzy title/year/tmdb match scoring |
| **OTruyen** (`otruyenapi.com`) | Comics search / detail / chapters | none | Clean-catalog genre filter |
| **MusicBrainz** | Latest release resolution (primary) | UA string | Disambiguation ranking |
| **Spotify** | Latest release fallback + artist name | `SPOTIFY_CLIENT_ID`/`SPOTIFY_CLIENT_SECRET` | Client-credentials flow |
| **Python IMDb scraper** | Last-resort IMDb rating | `scripts/fetch_imdb.py` | Called via `child_process.exec` |
| **Supabase** | Persistence | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Static user id `FILMFAN_01`, open RLS |

**Ratings pipeline priority** (`lib/ratings-server.ts`): local file cache → Supabase `omdb_cache` → OMDb API → OPhim → Python scraper. Display order (`lib/omdb.ts`): IMDb → RT → TMDB → Metacritic. Never fakes IMDb from TMDB.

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
│  ├─ ratings-server.ts             # Server ratings pipeline (cache→OMDb→OPhim→scraper)
│  ├─ ophim.ts · otruyen.ts          # OPhim / OTruyen clients
│  ├─ music.ts · music-releases.ts   # Music artist CRUD / latest-release resolver
│  ├─ supabase.ts                    # Client + Diary/Watchlist/Customization CRUD
│  ├─ top-imdb-data.ts · utils.ts
├─ types/index.ts                    # All shared TS types (TMDB*, DiaryEntry, MusicArtist, …)
├─ scripts/fetch_imdb.py             # Last-resort IMDb scraper (called by ratings-server)
├─ scratch/                          # experiments (generate_top_imdb.js, rt html/svg)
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
- **Server vs client OMDb:** `lib/omdb.ts` = client-side (localStorage 7-day cache, hits `/api/omdb`). `lib/ratings-server.ts` = server pipeline (file + Supabase cache, scraper).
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
