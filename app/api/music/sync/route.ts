import { NextResponse } from "next/server";
import {
  getFollowedArtistById,
  getFollowedArtistForSyncById,
  getFollowedArtistsForSync,
  attachMusicBrainzArtistId,
  isUuid,
  reconcileTrackedReleaseStatus,
  saveMusicBrainzReleasesToDB,
  saveDeezerReleasesToDB,
  updateFollowArtist,
  type MusicSyncArtist,
} from "@/lib/music-server";
import {
  fetchMusicBrainzDiscography,
  findMusicBrainzArtistsBySpotifyIds,
  getMusicBrainzArtist,
  isSpotifyImageUrl,
  resolveArtistImage,
  resolveSpotifyOEmbedImage,
  type MusicBrainzRelease,
} from "@/lib/musicbrainz-server";
import {
  extractDeezerArtistId,
  fetchDeezerDiscography,
  findDeezerArtistByExactName,
  getDeezerAlbumPrimaryArtistId,
  getDeezerArtist,
  type DeezerRelease,
} from "@/lib/deezer-server";
import {
  extractItunesArtistId,
  fetchItunesDiscographyByArtistId,
  fetchItunesDiscographyByArtistName,
} from "@/lib/itunes-server";
import { isAltVersionTitle, isExcludedReleaseTitle, isNonOriginalReleaseTitle, stripAltVersionSuffix } from "@/lib/music-filter";
import {
  sendNewMusicReleasesNotification,
  type TelegramMusicReleaseAlert,
} from "@/lib/telegram-server";
import type { MusicArtistType, MusicArtistUpdate } from "@/types";
import { MUSIC_ARTIST_TYPES } from "@/lib/music-server";

export const maxDuration = 60;

const SPOTIFY_ID_RE = /^[A-Za-z0-9]{22}$/;

/**
 * Weekly schedule by Vietnam weekday (Asia/Ho_Chi_Minh, 13:00 VN / 06:00 UTC):
 * - Daily: all starred (`is_starred = true`) artists
 * - Mon (1): artists tagged with the `RAP` badge (kept separate from Sunday VPOP)
 * - Wed (3): JPOP (New Release Wednesday in Japan)
 * - Fri (5): KPOP (KPOP Friday 11:00-12:00 VN drops)
 * - Sat (6): USUK (New Music Friday full coverage across US/UK timezones)
 * - Sun (0): VPOP (excluding artists with the `RAP` badge, which run on Monday)
 */
const WEEKLY_TYPE_SCHEDULE: Partial<Record<number, MusicArtistType[]>> = {
  0: ["VPOP"],
  3: ["JPOP"],
  5: ["KPOP"],
  6: ["USUK"],
};

const RAP_BADGE_CRON_WEEKDAY = 1; // Monday VN

function getVietnamWeekday(now = new Date()): number {
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return vnTime.getUTCDay();
}

function getVietnamDayOfMonth(now = new Date()): number {
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return vnTime.getUTCDate();
}

function isDisbandedOrRetiredArtist(artist: Pick<MusicSyncArtist, "badges">): boolean {
  return (artist.badges ?? []).some((b) => /^(disband|retired)$/i.test(b.trim()));
}

function hasRapBadge(artist: Pick<MusicSyncArtist, "badges">): boolean {
  return (artist.badges ?? []).some((b) => /^rap$/i.test(b.trim()));
}

function normalizedDate(date: string | null | undefined): string {
  if (!date) return "0000-01-01";
  if (/^\d{4}$/.test(date)) return `${date}-01-01`;
  if (/^\d{4}-\d{2}$/.test(date)) return `${date}-01`;
  return date;
}

function extractSpotifyId(artist: Pick<MusicSyncArtist, "spotify_artist_id" | "spotify_url">): string | null {
  if (SPOTIFY_ID_RE.test(artist.spotify_artist_id)) return artist.spotify_artist_id;
  const fromUrl = artist.spotify_url?.match(/open\.spotify\.com\/artist\/([A-Za-z0-9]{22})/)?.[1];
  return fromUrl ?? null;
}

function latestReleaseUpdates(
  artist: MusicSyncArtist,
  latest: Pick<MusicBrainzRelease | DeezerRelease, "title" | "type" | "year" | "release_date">
): MusicArtistUpdate | null {
  if (artist.latest_release_date && normalizedDate(latest.release_date) < normalizedDate(artist.latest_release_date)) return null;
  const unchanged = artist.latest_release_title === latest.title
    && artist.latest_release_type === latest.type
    && artist.latest_release_year === latest.year
    && artist.latest_release_date === latest.release_date;
  if (unchanged) return null;
  return {
    latest_release_title: latest.title,
    latest_release_type: latest.type,
    latest_release_year: latest.year,
    latest_release_date: latest.release_date,
    latest_release_checked_at: new Date().toISOString(),
  };
}

function shouldSendReleaseAlert(
  artist: MusicSyncArtist,
  latest: Pick<MusicBrainzRelease | DeezerRelease, "release_date">,
  transitionedFromDoneToInProgress: boolean
): boolean {
  if (transitionedFromDoneToInProgress) return true;
  if (!artist.latest_release_date) return false;
  return normalizedDate(latest.release_date) > normalizedDate(artist.latest_release_date);
}

/**
 * Priority for artist avatar:
 * 1. Keep existing Spotify CDN image (never overwrite with Deezer/Wikimedia).
 * 2. Spotify oEmbed if the artist has a Spotify ID/URL.
 * 3. Deezer CDN image as fast, up-to-date fallback.
 */
async function resolvePreferredArtistImage(
  artist: MusicSyncArtist,
  deezerImageUrl: string | null
): Promise<string | null> {
  if (isSpotifyImageUrl(artist.image_url)) return null;

  const spotifyId = extractSpotifyId(artist);
  if (spotifyId) {
    const spotifyOEmbed = await resolveSpotifyOEmbedImage(spotifyId);
    if (spotifyOEmbed && spotifyOEmbed !== artist.image_url) return spotifyOEmbed;
  }

  if (deezerImageUrl && (!artist.image_url || artist.image_url.includes("wikimedia.org"))) {
    return deezerImageUrl;
  }
  return null;
}

async function resolveDeezerArtistForSync(artist: MusicSyncArtist): Promise<{
  deezerId: string;
  image_url: string | null;
} | null> {
  const directId = extractDeezerArtistId(artist.spotify_artist_id);
  if (directId) {
    if (!artist.image_url) {
      const meta = await getDeezerArtist(directId).catch(() => null);
      return { deezerId: directId, image_url: meta?.image_url ?? null };
    }
    return { deezerId: directId, image_url: null };
  }
  const matched = await findDeezerArtistByExactName(artist.artist_name);
  if (!matched) return null;
  return {
    deezerId: matched.deezer_artist_id,
    image_url: matched.image_url,
  };
}

function normalizeTitleKey(title: string): string {
  return stripAltVersionSuffix(title)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/**
 * Filter out Deezer homonym/spam collaborations where another artist tags a
 * same-name artist as a contributor (e.g. a stranger tagging K-pop UNIS).
 * Only checks low-fan singles (fans <= 15) to avoid extra API calls on normal releases.
 */
async function filterSuspiciousDeezerSingles(
  artist: MusicSyncArtist,
  deezerId: string,
  releases: DeezerRelease[],
  opts: { latestOnly: boolean; knownItunesReleases?: DeezerRelease[] }
): Promise<DeezerRelease[]> {
  let itunesTitleKeys: Set<string> | null = opts.knownItunesReleases
    ? new Set(opts.knownItunesReleases.map((r) => normalizeTitleKey(r.title)))
    : null;

  const ensureItunesKeys = async (): Promise<Set<string>> => {
    if (itunesTitleKeys) return itunesTitleKeys;
    const country = artist.country === "VPOP" ? "VN" : "US";
    const itunes = await fetchItunesDiscographyByArtistName(artist.artist_name, country).catch(() => []);
    itunesTitleKeys = new Set(itunes.map((r) => normalizeTitleKey(r.title)));
    return itunesTitleKeys;
  };

  const kept: DeezerRelease[] = [];
  for (const rel of releases) {
    const isSuspicious =
      rel.type === "single"
      && typeof rel.fans === "number"
      && rel.fans <= 15
      && (!opts.latestOnly || kept.length === 0);

    if (isSuspicious) {
      const primaryId = await getDeezerAlbumPrimaryArtistId(rel.deezer_album_id);
      if (primaryId && primaryId !== deezerId) {
        const itunesKeys = await ensureItunesKeys();
        if (itunesKeys.size > 0 && !itunesKeys.has(normalizeTitleKey(rel.title))) {
          continue;
        }
      }
    }
    kept.push(rel);
    if (opts.latestOnly) break;
  }
  return kept;
}

async function syncArtistViaDeezer(
  artist: MusicSyncArtist,
  latestOnly: boolean
): Promise<{ releasesCount: number; newReleaseAlert: TelegramMusicReleaseAlert | null } | null> {
  const deezer = await resolveDeezerArtistForSync(artist);
  if (!deezer) return null;

  const rawDiscography = (await fetchDeezerDiscography(deezer.deezerId))
    .filter((rel) => !isExcludedReleaseTitle(rel.title, artist.excluded_releases));
  const discography = await filterSuspiciousDeezerSingles(artist, deezer.deezerId, rawDiscography, { latestOnly });
  let latest = discography[0];
  if (!latest) return null;

  // If Deezer's latest release looks stale (> 180 days old) during latestOnly sync,
  // check Apple iTunes in case Deezer split/stopped updating this artist's catalog (e.g. MOMOLAND 2025-2026).
  // Skip disbanded/retired artists so we don't waste iTunes requests on inactive groups.
  const isDisbandedOrRetired = isDisbandedOrRetiredArtist(artist);
  const latestMs = Date.parse(normalizedDate(latest.release_date));
  const isStaleOnDeezer = latestOnly && !isDisbandedOrRetired && Number.isFinite(latestMs) && Date.now() - latestMs > 180 * 86_400_000;
  let releaseToSave: DeezerRelease = latest;
  if (isStaleOnDeezer) {
    const itunesCountry = artist.country === "VPOP" ? "VN" : "US";
    const itunesReleases = (await fetchItunesDiscographyByArtistName(artist.artist_name, itunesCountry).catch(() => []))
      .filter((rel) => !isExcludedReleaseTitle(rel.title, artist.excluded_releases));
    const itunesLatest = itunesReleases[0];
    if (itunesLatest && normalizedDate(itunesLatest.release_date) > normalizedDate(latest.release_date)) {
      latest = {
        deezer_album_id: `itunes_${itunesLatest.itunes_collection_id}`,
        title: itunesLatest.title,
        type: itunesLatest.type,
        year: itunesLatest.year,
        release_date: itunesLatest.release_date,
        cover_url: itunesLatest.cover_url,
        total_tracks: itunesLatest.total_tracks,
      };
      releaseToSave = latest;
    }
  }

  if (latestOnly && artist.latest_release_date && normalizedDate(latest.release_date) < normalizedDate(artist.latest_release_date)) {
    return { releasesCount: discography.length, newReleaseAlert: null };
  }

  const saved = await saveDeezerReleasesToDB(
    artist.id,
    artist.spotify_artist_id || `dz_${deezer.deezerId}`,
    latestOnly ? [releaseToSave] : discography,
    latestOnly
  );
  if (!saved.success) throw new Error(`Failed to save Deezer releases for ${artist.artist_name}`);

  const updates = latestReleaseUpdates(artist, latest) ?? {};
  const preferredImage = await resolvePreferredArtistImage(artist, deezer.image_url);
  if (preferredImage) updates.image_url = preferredImage;

  if (Object.keys(updates).length && !await updateFollowArtist(artist.id, updates)) {
    throw new Error(`Failed to update ${artist.artist_name}`);
  }
  let newReleaseAlert: TelegramMusicReleaseAlert | null = null;
  if (!latestOnly || saved.changed) {
    const reconcile = await reconcileTrackedReleaseStatus(artist);
    if (!reconcile.ok) throw new Error("Status update failed");
    if (shouldSendReleaseAlert(artist, latest, reconcile.transitionedFromDoneToInProgress)) {
      newReleaseAlert = {
        artistName: artist.artist_name,
        artistType: artist.country,
        isStarred: Boolean(artist.is_starred),
        followerCount: artist.follower_count,
        popularity: artist.popularity,
        releaseTitle: latest.title,
        releaseType: latest.type,
        releaseYear: latest.year,
        releaseDate: latest.release_date,
        coverUrl: latest.cover_url,
      };
    }
  }
  return { releasesCount: discography.length, newReleaseAlert };
}

async function syncArtistViaMusicBrainz(
  artist: MusicSyncArtist,
  latestOnly: boolean
): Promise<{ releasesCount: number; newReleaseAlert: TelegramMusicReleaseAlert | null }> {
  let targetArtist = artist;
  if (!targetArtist.musicbrainz_artist_id && SPOTIFY_ID_RE.test(targetArtist.spotify_artist_id)) {
    const matches = await findMusicBrainzArtistsBySpotifyIds([targetArtist.spotify_artist_id]);
    const mbid = matches.get(targetArtist.spotify_artist_id);
    if (mbid && await attachMusicBrainzArtistId(targetArtist.id, mbid)) {
      targetArtist = { ...targetArtist, musicbrainz_artist_id: mbid };
    }
  }
  if (!targetArtist.musicbrainz_artist_id) {
    throw new Error(`No verified catalog match for ${targetArtist.artist_name}`);
  }

  const [rawDiscography, artistMetadata] = await Promise.all([
    fetchMusicBrainzDiscography(targetArtist.musicbrainz_artist_id),
    latestOnly || (isSpotifyImageUrl(targetArtist.image_url) && targetArtist.spotify_url)
      ? Promise.resolve(null)
      : getMusicBrainzArtist(targetArtist.musicbrainz_artist_id),
  ]);
  const discography = rawDiscography.filter((rel) => !isExcludedReleaseTitle(rel.title, targetArtist.excluded_releases));
  const latest = discography[0];
  if (!latest) throw new Error(`MusicBrainz returned no releases for ${targetArtist.artist_name}`);

  if (latestOnly && targetArtist.latest_release_date && normalizedDate(latest.release_date) < normalizedDate(targetArtist.latest_release_date)) {
    return { releasesCount: discography.length, newReleaseAlert: null };
  }

  const saved = await saveMusicBrainzReleasesToDB(
    targetArtist.id,
    targetArtist.musicbrainz_artist_id,
    latestOnly ? [latest] : discography,
    latestOnly
  );
  if (!saved.success) throw new Error(`Failed to save releases for ${targetArtist.artist_name}`);

  const updates = latestReleaseUpdates(targetArtist, latest) ?? {};
  if (artistMetadata?.spotifyId && !targetArtist.spotify_url) {
    updates.spotify_url = `https://open.spotify.com/artist/${artistMetadata.spotifyId}`;
  }
  if (artistMetadata && !isSpotifyImageUrl(targetArtist.image_url)) {
    const imageUrl = await resolveArtistImage(artistMetadata.wikidataId, artistMetadata.spotifyId);
    if (imageUrl && imageUrl !== targetArtist.image_url) updates.image_url = imageUrl;
  }

  if (Object.keys(updates).length && !await updateFollowArtist(targetArtist.id, updates)) {
    throw new Error(`Failed to update ${targetArtist.artist_name}`);
  }
  let newReleaseAlert: TelegramMusicReleaseAlert | null = null;
  if (!latestOnly || saved.changed) {
    const reconcile = await reconcileTrackedReleaseStatus(targetArtist);
    if (!reconcile.ok) throw new Error("Status update failed");
    if (shouldSendReleaseAlert(targetArtist, latest, reconcile.transitionedFromDoneToInProgress)) {
      newReleaseAlert = {
        artistName: targetArtist.artist_name,
        artistType: targetArtist.country,
        isStarred: Boolean(targetArtist.is_starred),
        followerCount: targetArtist.follower_count,
        popularity: targetArtist.popularity,
        releaseTitle: latest.title,
        releaseType: latest.type,
        releaseYear: latest.year,
        releaseDate: latest.release_date,
        coverUrl: latest.cover_url,
      };
    }
  }
  return { releasesCount: discography.length, newReleaseAlert };
}

async function syncArtistViaItunes(
  artist: MusicSyncArtist,
  latestOnly: boolean
): Promise<{ releasesCount: number; newReleaseAlert: TelegramMusicReleaseAlert | null } | null> {
  const country = artist.country === "VPOP" ? "VN" : "US";
  const directItunesId = extractItunesArtistId(artist.spotify_artist_id);
  const rawItunesReleases = directItunesId
    ? await fetchItunesDiscographyByArtistId(directItunesId, country)
    : await fetchItunesDiscographyByArtistName(artist.artist_name, country);
  const itunesReleases = rawItunesReleases.filter((rel) => !isExcludedReleaseTitle(rel.title, artist.excluded_releases));
  const latest = itunesReleases[0];
  if (!latest) return null;

  if (latestOnly && artist.latest_release_date && normalizedDate(latest.release_date) < normalizedDate(artist.latest_release_date)) {
    return { releasesCount: itunesReleases.length, newReleaseAlert: null };
  }

  const mappedAsDeezerShape: DeezerRelease[] = itunesReleases.map((rel) => ({
    deezer_album_id: `itunes_${rel.itunes_collection_id}`,
    title: rel.title,
    type: rel.type,
    year: rel.year,
    release_date: rel.release_date,
    cover_url: rel.cover_url,
    total_tracks: rel.total_tracks,
  }));

  const saved = await saveDeezerReleasesToDB(
    artist.id,
    artist.spotify_artist_id,
    latestOnly ? [mappedAsDeezerShape[0]] : mappedAsDeezerShape,
    latestOnly
  );
  if (!saved.success) throw new Error(`Failed to save iTunes releases for ${artist.artist_name}`);

  const updates = latestReleaseUpdates(artist, latest) ?? {};
  if (Object.keys(updates).length && !await updateFollowArtist(artist.id, updates)) {
    throw new Error(`Failed to update ${artist.artist_name}`);
  }
  let newReleaseAlert: TelegramMusicReleaseAlert | null = null;
  if (!latestOnly || saved.changed) {
    const reconcile = await reconcileTrackedReleaseStatus(artist);
    if (!reconcile.ok) throw new Error("Status update failed");
    if (shouldSendReleaseAlert(artist, latest, reconcile.transitionedFromDoneToInProgress)) {
      newReleaseAlert = {
        artistName: artist.artist_name,
        artistType: artist.country,
        isStarred: Boolean(artist.is_starred),
        followerCount: artist.follower_count,
        popularity: artist.popularity,
        releaseTitle: latest.title,
        releaseType: latest.type,
        releaseYear: latest.year,
        releaseDate: latest.release_date,
        coverUrl: latest.cover_url,
      };
    }
  }
  return { releasesCount: itunesReleases.length, newReleaseAlert };
}

function mergeDiscographies(primary: DeezerRelease[], secondary: DeezerRelease[]): DeezerRelease[] {
  const candidates = [...primary, ...secondary]
    .filter((rel) => !isNonOriginalReleaseTitle(rel.title))
    .sort((a, b) => (isAltVersionTitle(a.title) ? 1 : 0) - (isAltVersionTitle(b.title) ? 1 : 0));

  const seen = new Set<string>();
  const merged: DeezerRelease[] = [];
  const normKey = (rel: DeezerRelease) => {
    const base = stripAltVersionSuffix(rel.title);
    return `${base.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "")}\u0000${rel.year}`;
  };

  for (const rel of candidates) {
    const key = normKey(rel);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(rel);
  }
  merged.sort((a, b) => {
    const da = normalizedDate(a.release_date);
    const db = normalizedDate(b.release_date);
    return db > da ? 1 : db < da ? -1 : 0;
  });
  return merged;
}

async function syncArtistFullMerged(
  artist: MusicSyncArtist
): Promise<{ releasesCount: number; source: "deezer" | "itunes"; newReleaseAlert: TelegramMusicReleaseAlert | null } | null> {
  const itunesCountry = artist.country === "VPOP" ? "VN" : "US";
  const directItunesId = extractItunesArtistId(artist.spotify_artist_id);
  const [deezerRes, itunesRes] = await Promise.allSettled([
    // Artists linked directly to an Apple Music ID (itunes_<id>) skip Deezer during full sync
    // to prevent Deezer homonyms (e.g. Bích Phương vs Bích Phượng) from polluting their catalog.
    directItunesId
      ? Promise.resolve({ deezer: null, releases: [] as DeezerRelease[] })
      : (async () => {
          const deezer = await resolveDeezerArtistForSync(artist);
          if (!deezer) return { deezer: null, releases: [] as DeezerRelease[] };
          const releases = await fetchDeezerDiscography(deezer.deezerId);
          return { deezer, releases };
        })(),
    directItunesId
      ? fetchItunesDiscographyByArtistId(directItunesId, itunesCountry)
      : fetchItunesDiscographyByArtistName(artist.artist_name, itunesCountry),
  ]);

  const deezerData = deezerRes.status === "fulfilled" ? deezerRes.value : { deezer: null, releases: [] as DeezerRelease[] };
  const itunesReleases: DeezerRelease[] = (itunesRes.status === "fulfilled" ? itunesRes.value : []).map((rel) => ({
    deezer_album_id: `itunes_${rel.itunes_collection_id}`,
    title: rel.title,
    type: rel.type,
    year: rel.year,
    release_date: rel.release_date,
    cover_url: rel.cover_url,
    total_tracks: rel.total_tracks,
  }));

  const filteredDeezerReleases = deezerData.deezer
    ? await filterSuspiciousDeezerSingles(artist, deezerData.deezer.deezerId, deezerData.releases, {
        latestOnly: false,
        knownItunesReleases: itunesReleases,
      })
    : deezerData.releases;

  const preferItunesFirst = artist.country === "VPOP";
  const merged = (
    preferItunesFirst
      ? mergeDiscographies(itunesReleases, filteredDeezerReleases)
      : mergeDiscographies(filteredDeezerReleases, itunesReleases)
  ).filter((rel) => !isExcludedReleaseTitle(rel.title, artist.excluded_releases));
  const latest = merged[0];
  if (!latest) return null;

  const saved = await saveDeezerReleasesToDB(
    artist.id,
    artist.spotify_artist_id || (deezerData.deezer ? `dz_${deezerData.deezer.deezerId}` : ""),
    merged,
    false
  );
  if (!saved.success) throw new Error(`Failed to save releases for ${artist.artist_name}`);

  const updates = latestReleaseUpdates(artist, latest) ?? {};
  const preferredImage = await resolvePreferredArtistImage(artist, deezerData.deezer?.image_url ?? null);
  if (preferredImage) updates.image_url = preferredImage;

  if (Object.keys(updates).length && !await updateFollowArtist(artist.id, updates)) {
    throw new Error(`Failed to update ${artist.artist_name}`);
  }
  const reconcile = await reconcileTrackedReleaseStatus(artist);
  if (!reconcile.ok) throw new Error("Status update failed");

  const newReleaseAlert: TelegramMusicReleaseAlert | null = shouldSendReleaseAlert(
    artist,
    latest,
    reconcile.transitionedFromDoneToInProgress
  )
    ? {
        artistName: artist.artist_name,
        artistType: artist.country,
        isStarred: Boolean(artist.is_starred),
        followerCount: artist.follower_count,
        popularity: artist.popularity,
        releaseTitle: latest.title,
        releaseType: latest.type,
        releaseYear: latest.year,
        releaseDate: latest.release_date,
        coverUrl: latest.cover_url,
      }
    : null;

  return {
    releasesCount: merged.length,
    source: preferItunesFirst && itunesReleases.length > 0
      ? "itunes"
      : deezerData.releases.length > 0
        ? "deezer"
        : "itunes",
    newReleaseAlert,
  };
}

async function syncArtist(artist: MusicSyncArtist, latestOnly: boolean) {
  if (!latestOnly) {
    try {
      const mergedResult = await syncArtistFullMerged(artist);
      if (mergedResult) return mergedResult;
    } catch (error) {
      if (!artist.musicbrainz_artist_id) throw error;
      console.warn(`[Music sync] Merged Deezer+iTunes failed for ${artist.artist_name}, falling back to MusicBrainz:`, error);
    }
    const mbResult = await syncArtistViaMusicBrainz(artist, false);
    return { ...mbResult, source: "musicbrainz" as const };
  }

  // VPOP: prefer Apple iTunes VN first (cleaner Vietnamese diacritics & fewer Deezer homonyms/beats)
  if (artist.country === "VPOP") {
    try {
      const itunesResult = await syncArtistViaItunes(artist, true);
      if (itunesResult) return { ...itunesResult, source: "itunes" as const };
    } catch (error) {
      console.warn(`[Music sync] iTunes VN failed for ${artist.artist_name}, trying Deezer:`, error);
    }
    try {
      const deezerResult = await syncArtistViaDeezer(artist, true);
      if (deezerResult) return { ...deezerResult, source: "deezer" as const };
    } catch (error) {
      console.warn(`[Music sync] Deezer failed for ${artist.artist_name}, trying MusicBrainz:`, error);
    }
    const mbResult = await syncArtistViaMusicBrainz(artist, true);
    return { ...mbResult, source: "musicbrainz" as const };
  }

  try {
    const deezerResult = await syncArtistViaDeezer(artist, true);
    if (deezerResult) return { ...deezerResult, source: "deezer" as const };
  } catch (error) {
    console.warn(`[Music sync] Deezer failed for ${artist.artist_name}, trying iTunes/MusicBrainz:`, error);
  }
  try {
    const itunesResult = await syncArtistViaItunes(artist, true);
    if (itunesResult) return { ...itunesResult, source: "itunes" as const };
  } catch (error) {
    if (!artist.musicbrainz_artist_id) throw error;
    console.warn(`[Music sync] iTunes failed for ${artist.artist_name}, falling back to MusicBrainz:`, error);
  }
  const mbResult = await syncArtistViaMusicBrainz(artist, true);
  return { ...mbResult, source: "musicbrainz" as const };
}

interface SyncAllSummary {
  success: boolean;
  error?: string;
  synced: number;
  total: number;
  failed: number;
  failedArtists: string[];
  unmatched: number;
  unmatchedArtists: string[];
  notified?: number;
  telegramSent?: boolean;
}

async function runSyncAll(
  onProgress?: (event: {
    type: "start" | "progress";
    current: number;
    total: number;
    artistName?: string;
    status?: "synced" | "failed";
  }) => void,
  filterFn?: (artist: MusicSyncArtist) => boolean
): Promise<{ status: number; summary: SyncAllSummary }> {
  const allArtists = await getFollowedArtistsForSync();
  const artists = filterFn ? allArtists.filter(filterFn) : allArtists;
  const total = artists.length;
  onProgress?.({ type: "start", current: 0, total });

  let synced = 0;
  let completed = 0;
  const failedArtists: string[] = [];
  const telegramAlerts: TelegramMusicReleaseAlert[] = [];

  // Process up to 3 artists concurrently so Supabase & Apple Music I/O overlap cleanly
  // while Deezer's internal 120ms requestQueue still prevents rate-limit bursts.
  const SYNC_CONCURRENCY = 3;
  for (let i = 0; i < artists.length; i += SYNC_CONCURRENCY) {
    const batch = artists.slice(i, i + SYNC_CONCURRENCY);
    await Promise.all(
      batch.map(async (artist) => {
        try {
          const result = await syncArtist(artist, true);
          synced += 1;
          completed += 1;
          if (result.newReleaseAlert) {
            telegramAlerts.push(result.newReleaseAlert);
          }
          onProgress?.({
            type: "progress",
            current: completed,
            total,
            artistName: artist.artist_name,
            status: "synced",
          });
        } catch (error) {
          console.error(`[Music sync] ${artist.artist_name}:`, error);
          failedArtists.push(artist.artist_name);
          completed += 1;
          onProgress?.({
            type: "progress",
            current: completed,
            total,
            artistName: artist.artist_name,
            status: "failed",
          });
        }
      })
    );
  }

  const telegramResult = telegramAlerts.length > 0
    ? await sendNewMusicReleasesNotification(telegramAlerts)
    : { sent: false };

  if (total > 0 && synced === 0) {
    return {
      status: 502,
      summary: {
        success: false,
        error: "Music sync failed for all artists",
        synced: 0,
        total,
        failed: failedArtists.length,
        failedArtists,
        unmatched: 0,
        unmatchedArtists: [],
        notified: 0,
        telegramSent: false,
      },
    };
  }

  return {
    status: 200,
    summary: {
      success: true,
      synced,
      total,
      failed: failedArtists.length,
      failedArtists,
      unmatched: 0,
      unmatchedArtists: [],
      notified: telegramAlerts.length,
      telegramSent: telegramResult.sent,
    },
  };
}

function streamSyncAll() {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: unknown) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      };
      try {
        const { summary } = await runSyncAll((event) => send(event));
        send({ type: "done", ...summary });
      } catch (error) {
        console.error("[Music sync stream]", error);
        send({ type: "done", success: false, error: "Music sync failed", synced: 0, total: 0, failed: 0, failedArtists: [], unmatched: 0, unmatchedArtists: [] });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
  }
  if (body.id !== undefined && !isUuid(body.id)) {
    return NextResponse.json({ success: false, error: "Invalid artist ID" }, { status: 400 });
  }
  try {
    const artistId = typeof body.id === "string" ? body.id : null;
    if (!artistId) {
      if (body.stream === true) return streamSyncAll();
      const { status, summary } = await runSyncAll();
      return NextResponse.json(summary, { status });
    }

    const artist = await getFollowedArtistForSyncById(artistId);
    if (!artist) return NextResponse.json({ success: false, error: "Artist not found" }, { status: 404 });

    const result = await syncArtist(artist, false);
    const telegramResult = result.newReleaseAlert
      ? await sendNewMusicReleasesNotification([result.newReleaseAlert])
      : { sent: false };
    const refreshedArtist = await getFollowedArtistById(artist.id);
    return NextResponse.json({
      success: true,
      data: refreshedArtist,
      synced: 1,
      releasesCount: result.releasesCount,
      source: result.source,
      notified: result.newReleaseAlert ? 1 : 0,
      telegramSent: telegramResult.sent,
      savedToDB: true,
    });
  } catch (error) {
    console.error("[Music sync]", error);
    if (error instanceof Error && (error.message.startsWith("MusicBrainz returned no releases") || error.message.startsWith("Deezer returned no releases"))) {
      return NextResponse.json({ success: false, error: "No eligible releases found for this artist" }, { status: 422 });
    }
    if (error instanceof Error && error.message.startsWith("No verified catalog match")) {
      return NextResponse.json({ success: false, error: "No verified catalog match for this artist" }, { status: 422 });
    }
    return NextResponse.json(
      { success: false, error: "Music sync failed" },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET ?? process.env.BOT_CRON_SECRET;
  if (!cronSecret) {
    console.error("[Music cron] Missing CRON_SECRET");
    return NextResponse.json({ success: false, error: "Cron is not configured" }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const forceAll = searchParams.get("all") === "true";
    const onlyStarred = searchParams.get("starred") === "true";
    const explicitType = searchParams.get("type")?.trim().toUpperCase();

    if (explicitType && explicitType !== "RAP" && !MUSIC_ARTIST_TYPES.includes(explicitType as MusicArtistType)) {
      return NextResponse.json({ success: false, error: "Invalid artist type filter" }, { status: 400 });
    }

    const weekday = getVietnamWeekday();
    const scheduledTypes = WEEKLY_TYPE_SCHEDULE[weekday] ?? [];
    const isRapDay = weekday === RAP_BADGE_CRON_WEEKDAY;
    // Check Disband/Retired artists once a month (during the 1st week of each month, days 1-7 VN)
    // so anniversary comebacks are still caught without slowing down regular weekly cron runs.
    const includeDisbanded = forceAll || getVietnamDayOfMonth() <= 7;
    const isEligibleActivity = (artist: MusicSyncArtist) =>
      includeDisbanded || Boolean(artist.is_starred) || !isDisbandedOrRetiredArtist(artist);

    const filterFn = forceAll
      ? undefined
      : onlyStarred
        ? (artist: MusicSyncArtist) => Boolean(artist.is_starred)
        : explicitType === "RAP"
          ? (artist: MusicSyncArtist) => hasRapBadge(artist) && isEligibleActivity(artist)
          : explicitType
            ? (artist: MusicSyncArtist) =>
                artist.country === explicitType
                && !(explicitType === "VPOP" && hasRapBadge(artist))
                && isEligibleActivity(artist)
            : (artist: MusicSyncArtist) => {
                if (artist.is_starred) return true;
                if (!isEligibleActivity(artist)) return false;
                // Monday is dedicated to RAP-badged artists; Sunday VPOP excludes RAP-badged artists
                if (isRapDay) return hasRapBadge(artist);
                if (scheduledTypes.includes("VPOP") && artist.country === "VPOP") {
                  return !hasRapBadge(artist);
                }
                return scheduledTypes.includes(artist.country);
              };

    const { status, summary } = await runSyncAll(undefined, filterFn);
    const activeScheduleLabels = forceAll
      ? [...MUSIC_ARTIST_TYPES, "RAP"]
      : explicitType
        ? [explicitType]
        : isRapDay
          ? ["RAP"]
          : scheduledTypes;
    return NextResponse.json(
      {
        ...summary,
        scheduledTypes: activeScheduleLabels,
        includedDisbanded: includeDisbanded,
      },
      { status }
    );
  } catch (error) {
    console.error("[Music cron]", error);
    return NextResponse.json(
      { success: false, error: "Cron sync failed" },
      { status: 500 }
    );
  }
}
