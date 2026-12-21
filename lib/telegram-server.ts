import "server-only";

import type { MusicArtistType, MusicReleaseType } from "@/types";

export interface TelegramMusicReleaseAlert {
  artistName: string;
  artistType: MusicArtistType;
  isStarred?: boolean;
  followerCount?: number | null;
  popularity?: number | null;
  releaseTitle: string;
  releaseType: MusicReleaseType;
  releaseYear: number;
  releaseDate?: string | null;
  coverUrl?: string | null;
}

const MAX_ALERTS_PER_TYPE = 10;
const TELEGRAM_CAPTION_LIMIT = 1024;
const VARIANT_RE =
  /\b(remix|remixes|sped\s*up|slowed|reverb|instrumental|acoustic|live|karaoke|demo|version|ver\.?|edit|extended\s*mix|radio\s*edit|dub\s*mix|club\s*mix)\b/i;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function isRemixOrVariant(title: string): boolean {
  return VARIANT_RE.test(title);
}

function isTelegramFetchableCover(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    // Cover Art Archive redirects to archive.org which frequently times out on Telegram servers.
    if (parsed.hostname.includes("coverartarchive.org")) return false;
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function sortAlertsByPriority(alerts: TelegramMusicReleaseAlert[]): TelegramMusicReleaseAlert[] {
  return [...alerts].sort((a, b) => {
    // 1. Push remix/version/live/instrumental releases to the back.
    const aVariant = isRemixOrVariant(a.releaseTitle) ? 1 : 0;
    const bVariant = isRemixOrVariant(b.releaseTitle) ? 1 : 0;
    if (aVariant !== bVariant) return aVariant - bVariant;

    // 2. Prioritize user-starred artists.
    const aStar = a.isStarred ? 1 : 0;
    const bStar = b.isStarred ? 1 : 0;
    if (aStar !== bStar) return bStar - aStar;

    // 3. Prioritize hotter artists by follower count, then popularity.
    const aFollowers = a.followerCount ?? 0;
    const bFollowers = b.followerCount ?? 0;
    if (aFollowers !== bFollowers) return bFollowers - aFollowers;

    const aPop = a.popularity ?? 0;
    const bPop = b.popularity ?? 0;
    if (aPop !== bPop) return bPop - aPop;

    return a.artistName.localeCompare(b.artistName);
  });
}

function buildGroupCaption(
  groupTitle: string,
  items: TelegramMusicReleaseAlert[],
  overflowCount: number
): string {
  const lines = [
    `🎵 <b>CENT — ${escapeHtml(groupTitle)} (${items.length + overflowCount})</b>`,
    "",
    ...items.map((item) => {
      const star = item.isStarred ? "⭐ " : "";
      const dateLabel = item.releaseDate || String(item.releaseYear);
      return `• ${star}<b>${escapeHtml(item.artistName)}</b> — ${escapeHtml(item.releaseTitle)} <i>(${item.releaseType.toUpperCase()} · ${escapeHtml(dateLabel)})</i>`;
    }),
  ];

  if (overflowCount > 0) {
    lines.push("", `<i>…và ${overflowCount} nghệ sĩ khác.</i>`);
  }
  lines.push("", "🔔 Phát hành mới trong danh sách theo dõi CENT");
  return lines.join("\n");
}

async function sendTextMessage(token: string, chatId: string, text: string): Promise<boolean> {
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  });
  if (!response.ok) {
    console.error("[Telegram] sendMessage failed with HTTP status:", response.status);
    return false;
  }
  return true;
}

async function sendGroupAlert(
  token: string,
  chatId: string,
  groupTitle: string,
  rawItems: TelegramMusicReleaseAlert[]
): Promise<boolean> {
  const sorted = sortAlertsByPriority(rawItems);
  const capped = sorted.slice(0, MAX_ALERTS_PER_TYPE);
  const overflowCount = Math.max(0, sorted.length - capped.length);
  const fullCaption = buildGroupCaption(groupTitle, capped, overflowCount);

  const photos = capped
    .map((item) => item.coverUrl)
    .filter((url): url is string => isTelegramFetchableCover(url));

  try {
    if (photos.length === 1 && fullCaption.length <= TELEGRAM_CAPTION_LIMIT) {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          photo: photos[0],
          caption: fullCaption,
          parse_mode: "HTML",
        }),
      });
      if (res.ok) return true;
      console.warn("[Telegram] sendPhoto failed, falling back to text:", res.status);
    } else if (photos.length >= 2) {
      const captionFits = fullCaption.length <= TELEGRAM_CAPTION_LIMIT;
      const media = photos.slice(0, MAX_ALERTS_PER_TYPE).map((url, idx) => ({
        type: "photo",
        media: url,
        ...(idx === 0 && captionFits ? { caption: fullCaption, parse_mode: "HTML" } : {}),
      }));
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMediaGroup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          media,
        }),
      });
      if (res.ok) {
        if (!captionFits) {
          await sendTextMessage(token, chatId, fullCaption);
        }
        return true;
      }
      console.warn("[Telegram] sendMediaGroup failed, falling back to text:", res.status);
    }

    return await sendTextMessage(token, chatId, fullCaption);
  } catch (error) {
    console.error("[Telegram] sendGroupAlert error:", error);
    return false;
  }
}

/**
 * Send grouped Telegram notifications (with release cover art, priority ranking,
 * remix demotion, and a 10-artist cap per type) for artists that transitioned
 * from `done` -> `in_progress`.
 */
export async function sendNewMusicReleasesNotification(
  alerts: TelegramMusicReleaseAlert[]
): Promise<{ sent: boolean; skipped?: boolean }> {
  if (alerts.length === 0) return { sent: false, skipped: true };

  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!token || !chatId) {
    console.warn("[Telegram] Skipping music alert: TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is not configured");
    return { sent: false, skipped: true };
  }

  const byType = new Map<MusicArtistType, TelegramMusicReleaseAlert[]>();
  for (const alert of alerts) {
    const list = byType.get(alert.artistType) ?? [];
    list.push(alert);
    byType.set(alert.artistType, list);
  }

  let anySent = false;
  for (const [artistType, groupItems] of byType.entries()) {
    const ok = await sendGroupAlert(token, chatId, `Nhạc mới ${artistType}`, groupItems);
    if (ok) anySent = true;
  }

  return { sent: anySent };
}
