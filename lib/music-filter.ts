/**
 * Shared filters to keep only original music releases & tracks
 * (excludes remixes, sped up/slowed, instrumentals, karaoke, live edits, and member/alt versions).
 */

const NON_ORIGINAL_RELEASE_RE =
  /[\(\[\-]\s*[^\)\]]*\b(remix|remixes|remixed|sped\s*up|speed\s*up|slowed|reverb|instrumental|inst\.?|beat|karaoke|acapella|a\s*cappella|lofi|lo-fi|deep\s*house|vinahouse|piano\s+ver(?:sion)?|radio\s*edit|extended\s*mix|club\s*mix|dub\s*mix|vip\s*mix|lofi\s*mix|mix|nightcore|8d\s*audio|live|live\s+at|live\s+in|live\s+session|studio\s+live|xuân\s*phát\s*tài|thúy\s*nga|happyathome)\b/i;

const NON_ORIGINAL_TRACK_RE =
  /[\(\[\-]\s*[^\)\]]*\b(remix|remixes|remixed|sped\s*up|speed\s*up|slowed|reverb|instrumental|inst\.?|beat|karaoke|acapella|a\s*cappella|lofi|lo-fi|radio\s*edit|extended\s*mix|club\s*mix|dub\s*mix|vip\s*mix|nightcore)\b/i;

export const ALT_VERSION_SUFFIX_RE =
  /\s*[\(\[][^\)\]]*\b(ver\.?|version|clean|explicit|instrumental|sped\s*up|speed\s*up|slowed|karaoke|beat|lofi|lo-fi|maxi\s*single|digital\s*edition|apple\s*music\s*edition)[^\)\]]*[\)\]]\s*$/i;

const FEAT_SUFFIX_RE = /\s*[\(\[]\s*(?:feat\.?|ft\.?|featuring)\s+[^\)\]]+[\)\]]/gi;

export function isNonOriginalReleaseTitle(title: string): boolean {
  return NON_ORIGINAL_RELEASE_RE.test(title);
}

export function isNonOriginalTrackTitle(title: string): boolean {
  return NON_ORIGINAL_TRACK_RE.test(title);
}

export function isAltVersionTitle(title: string): boolean {
  return ALT_VERSION_SUFFIX_RE.test(title);
}

export function stripAltVersionSuffix(title: string): string {
  return title
    .replace(FEAT_SUFFIX_RE, " ")
    .replace(ALT_VERSION_SUFFIX_RE, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeExcludedReleaseKey(title: string): string {
  return stripAltVersionSuffix(title)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

export function isExcludedReleaseTitle(
  title: string,
  excludedReleases: string[] | null | undefined
): boolean {
  if (!excludedReleases || excludedReleases.length === 0) return false;
  const target = normalizeExcludedReleaseKey(title);
  if (!target) return false;
  return excludedReleases.some((item) => {
    const key = normalizeExcludedReleaseKey(item);
    return key.length > 0 && key === target;
  });
}
