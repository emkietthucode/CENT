/**
 * Shared filters to keep only original music releases & tracks
 * (excludes remixes, sped up/slowed, instrumentals, karaoke, live edits, and member/alt versions).
 */

const NON_ORIGINAL_RELEASE_RE =
  /[\(\[\-]\s*[^\)\]]*\b(remix|remixes|remixed|sped\s*up|slowed|reverb|instrumental|inst\.?|karaoke|acapella|a\s*cappella|radio\s*edit|extended\s*mix|club\s*mix|dub\s*mix|vip\s*mix|nightcore|8d\s*audio|live\s+at|live\s+in|live\s+session|studio\s+live)\b/i;

const NON_ORIGINAL_TRACK_RE =
  /[\(\[\-]\s*[^\)\]]*\b(remix|remixes|remixed|sped\s*up|slowed|reverb|instrumental|inst\.?|karaoke|acapella|a\s*cappella|radio\s*edit|extended\s*mix|club\s*mix|dub\s*mix|vip\s*mix|nightcore)\b/i;

export const ALT_VERSION_SUFFIX_RE =
  /\s*[\(\[][^\)\]]*\b(ver\.?|version|clean|explicit|instrumental|sped\s*up|slowed|karaoke|digital\s*edition|apple\s*music\s*edition)[^\)\]]*[\)\]]\s*$/i;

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
  return title.replace(ALT_VERSION_SUFFIX_RE, "").trim();
}
