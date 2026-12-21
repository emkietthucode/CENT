export const PRESET_ARTIST_BADGES = [
  "Active",
  "Hiatus",
  "Inactive",
  "Retired",
  "Disband",
  "GEN1",
  "GEN2",
  "GEN3",
  "GEN4",
  "GEN5",
  "Solo",
  "Group",
  "RAP",
] as const;

const ACTIVITY_STATUS_SET = new Set(["active", "hiatus", "inactive", "retired", "disband", "disbanded"]);
const FORMAT_SET = new Set(["solo", "group", "duo", "band", "sub-unit", "subunit"]);

function getBadgeSortRank(badge: string): number {
  const normalized = badge.trim().toLowerCase();
  if (ACTIVITY_STATUS_SET.has(normalized)) return 3; // Activity status last
  if (FORMAT_SET.has(normalized)) return 2; // Solo/Group third
  if (/^gen\s*[1-5]$/.test(normalized)) return 1; // GEN second
  return 0; // Group/Crew & custom topic tags first
}

/**
 * Sort badges in display priority order:
 * 1. Group / Crew & custom tags (e.g. BLACKPINK, SpaceSpeakers)
 * 2. GEN1–GEN5
 * 3. Solo / Group
 * 4. Activity status (Active / Hiatus / Inactive / Retired / Disband)
 */
export function sortArtistBadges(badges: string[] | null | undefined): string[] {
  if (!badges || badges.length === 0) return [];
  return [...badges].sort((a, b) => getBadgeSortRank(a) - getBadgeSortRank(b));
}

/**
 * Signature official/fandom color themes for group & crew badges (e.g. JENNIE -> BLACKPINK).
 * Keys are normalized lowercase alphanumeric strings.
 */
const GROUP_BADGE_THEMES: Record<string, string> = {
  // Genre / Rap badge
  rap:
    "border-orange-500/75 bg-gradient-to-r from-orange-600/40 via-red-600/35 to-zinc-950 text-orange-200 shadow-[0_0_10px_rgba(249,115,22,0.3)] tracking-wide",
  // Iconic Black & Pink glow
  blackpink:
    "border-pink-400/75 bg-gradient-to-r from-zinc-950 via-pink-950/85 to-pink-500/40 text-pink-200 shadow-[0_0_12px_rgba(244,114,182,0.35)] tracking-wide",
  // Purple ARMY glow
  bts:
    "border-purple-400/75 bg-gradient-to-r from-purple-700/45 to-violet-500/30 text-purple-100 shadow-[0_0_12px_rgba(168,85,247,0.35)] tracking-wide",
  // Apricot & Neon Magenta
  twice:
    "border-pink-400/70 bg-gradient-to-r from-orange-500/35 to-fuchsia-500/35 text-orange-100 shadow-[0_0_10px_rgba(249,115,22,0.28)] tracking-wide",
  // Pastel Rose Pink
  snsd:
    "border-pink-300/70 bg-gradient-to-r from-pink-400/35 to-rose-400/25 text-pink-100 shadow-[0_0_10px_rgba(244,114,182,0.28)] tracking-wide",
  girlsgeneration:
    "border-pink-300/70 bg-gradient-to-r from-pink-400/35 to-rose-400/25 text-pink-100 shadow-[0_0_10px_rgba(244,114,182,0.28)] tracking-wide",
  // Pastel Coral
  redvelvet:
    "border-rose-400/70 bg-gradient-to-r from-rose-500/40 to-orange-400/25 text-rose-100 shadow-[0_0_10px_rgba(251,113,133,0.3)] tracking-wide",
  // Aurora Violet & Cyan
  aespa:
    "border-cyan-300/70 bg-gradient-to-r from-violet-600/40 via-fuchsia-500/25 to-cyan-400/35 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.3)] tracking-wide",
  // Denim Blue
  newjeans:
    "border-sky-400/75 bg-gradient-to-r from-blue-600/40 to-sky-400/30 text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.3)] tracking-wide",
  njz:
    "border-sky-400/75 bg-gradient-to-r from-blue-600/40 to-sky-400/30 text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.3)] tracking-wide",
  // Crimson / Rose
  ive:
    "border-rose-400/70 bg-gradient-to-r from-rose-600/40 to-pink-400/25 text-rose-100 shadow-[0_0_10px_rgba(244,63,94,0.3)] tracking-wide",
  // Rose Quartz & Serenity
  izone:
    "border-pink-300/70 bg-gradient-to-r from-pink-400/35 via-purple-400/25 to-sky-400/35 text-pink-100 shadow-[0_0_10px_rgba(244,114,182,0.28)] tracking-wide",
  seventeen:
    "border-rose-300/70 bg-gradient-to-r from-rose-400/35 to-sky-400/35 text-rose-100 shadow-[0_0_10px_rgba(251,113,133,0.25)] tracking-wide",
  // Fearless Blue
  lesserafim:
    "border-blue-400/75 bg-gradient-to-r from-blue-700/45 to-indigo-500/30 text-blue-100 shadow-[0_0_10px_rgba(96,165,250,0.3)] tracking-wide",
  // Cosmic Silver
  exo:
    "border-slate-300/70 bg-gradient-to-r from-slate-200/25 via-slate-400/20 to-zinc-600/35 text-slate-100 shadow-[0_0_10px_rgba(203,213,225,0.25)] tracking-wide",
  // Crown Gold
  bigbang:
    "border-amber-400/75 bg-gradient-to-r from-amber-500/40 via-yellow-500/25 to-zinc-950 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.35)] tracking-wide",
  // Crimson Red & Black
  babymonster:
    "border-red-500/75 bg-gradient-to-r from-red-600/45 via-red-950/80 to-zinc-950 text-red-200 shadow-[0_0_12px_rgba(239,68,68,0.35)] tracking-wide",
  // Neon Red & Chic Violet
  gidle:
    "border-rose-400/70 bg-gradient-to-r from-red-600/40 to-purple-600/35 text-rose-100 shadow-[0_0_10px_rgba(244,63,94,0.3)] tracking-wide",
  idle:
    "border-rose-400/70 bg-gradient-to-r from-red-600/40 to-purple-600/35 text-rose-100 shadow-[0_0_10px_rgba(244,63,94,0.3)] tracking-wide",
  // Pearl Aqua
  shinee:
    "border-teal-300/75 bg-gradient-to-r from-teal-400/35 to-cyan-400/30 text-teal-100 shadow-[0_0_12px_rgba(45,212,191,0.35)] tracking-wide",
  // Pearl Neo Champagne
  nct:
    "border-lime-400/75 bg-gradient-to-r from-lime-400/35 to-emerald-500/25 text-lime-200 shadow-[0_0_12px_rgba(163,230,53,0.32)] tracking-wide",
  nct127:
    "border-lime-400/75 bg-gradient-to-r from-lime-400/35 to-emerald-500/25 text-lime-200 shadow-[0_0_12px_rgba(163,230,53,0.32)] tracking-wide",
  nctdream:
    "border-lime-400/75 bg-gradient-to-r from-lime-400/35 to-emerald-500/25 text-lime-200 shadow-[0_0_12px_rgba(163,230,53,0.32)] tracking-wide",
  wayv:
    "border-lime-400/75 bg-gradient-to-r from-lime-400/35 to-emerald-500/25 text-lime-200 shadow-[0_0_12px_rgba(163,230,53,0.32)] tracking-wide",
  // Neon Magenta
  itzy:
    "border-fuchsia-400/75 bg-gradient-to-r from-fuchsia-600/40 to-pink-500/30 text-fuchsia-100 shadow-[0_0_10px_rgba(232,121,249,0.3)] tracking-wide",
  "2ne1":
    "border-fuchsia-400/75 bg-gradient-to-r from-fuchsia-600/40 via-zinc-950 to-pink-500/35 text-fuchsia-200 shadow-[0_0_12px_rgba(232,121,249,0.35)] tracking-wide",
  // Radish Green
  mamamoo:
    "border-emerald-300/70 bg-gradient-to-r from-emerald-500/35 to-lime-400/25 text-emerald-100 tracking-wide",
  // Scuba Blue & Ultra Violet
  gfriend:
    "border-indigo-300/70 bg-gradient-to-r from-sky-400/30 via-indigo-400/30 to-violet-400/30 text-indigo-100 tracking-wide",
  straykids:
    "border-red-400/75 bg-gradient-to-r from-red-600/40 to-zinc-900 text-red-100 shadow-[0_0_10px_rgba(239,68,68,0.3)] tracking-wide",
  txt:
    "border-cyan-400/70 bg-gradient-to-r from-cyan-500/35 to-blue-500/30 text-cyan-100 tracking-wide",
  enhypen:
    "border-orange-400/70 bg-gradient-to-r from-orange-600/35 to-rose-600/30 text-orange-100 tracking-wide",
  illit:
    "border-pink-300/70 bg-gradient-to-r from-pink-400/30 to-amber-300/25 text-pink-100 tracking-wide",
  nmixx:
    "border-sky-400/70 bg-gradient-to-r from-blue-500/35 to-teal-400/30 text-sky-100 tracking-wide",
  kissoflife:
    "border-rose-400/75 bg-gradient-to-r from-rose-500/40 to-amber-400/25 text-rose-100 tracking-wide",
  cherrybullet:
    "border-rose-400/75 bg-gradient-to-r from-rose-500/40 to-pink-500/30 text-rose-100 tracking-wide",
  // Vietnamese Crews
  spacespeakers:
    "border-amber-400/75 bg-gradient-to-r from-amber-500/35 via-zinc-900 to-amber-600/25 text-amber-200 shadow-[0_0_10px_rgba(245,158,11,0.3)] tracking-wide",
  gerdnang:
    "border-cyan-400/70 bg-gradient-to-r from-cyan-500/35 to-indigo-500/30 text-cyan-100 shadow-[0_0_10px_rgba(34,211,238,0.28)] tracking-wide",
};

const CUSTOM_ACCENT_PALETTE = [
  "border-pink-400/60 bg-gradient-to-r from-pink-500/30 to-rose-500/20 text-pink-100 tracking-wide",
  "border-violet-400/60 bg-gradient-to-r from-violet-500/30 to-indigo-500/20 text-violet-100 tracking-wide",
  "border-cyan-400/60 bg-gradient-to-r from-cyan-500/30 to-sky-500/20 text-cyan-100 tracking-wide",
  "border-amber-400/60 bg-gradient-to-r from-amber-500/30 to-orange-500/20 text-amber-100 tracking-wide",
  "border-emerald-400/60 bg-gradient-to-r from-emerald-500/30 to-teal-500/20 text-emerald-100 tracking-wide",
];

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getArtistBadgeStyle(badge: string): string {
  const normalized = badge.trim().toLowerCase();
  if (normalized === "active") {
    return "border-emerald-500/35 bg-emerald-500/12 text-emerald-300";
  }
  if (normalized === "hiatus") {
    return "border-amber-500/35 bg-amber-500/12 text-amber-300";
  }
  if (normalized === "inactive" || normalized === "retired") {
    return "border-slate-400/35 bg-slate-500/15 text-slate-300";
  }
  if (normalized === "disband" || normalized === "disbanded") {
    return "border-rose-500/35 bg-rose-500/12 text-rose-300";
  }
  if (/^gen\s*[1-5]$/.test(normalized)) {
    return "border-violet-500/35 bg-violet-500/12 text-violet-300";
  }
  if (FORMAT_SET.has(normalized)) {
    return "border-sky-500/35 bg-sky-500/12 text-sky-300";
  }

  const groupKey = normalized.replace(/[^a-z0-9]/g, "");
  if (groupKey && GROUP_BADGE_THEMES[groupKey]) {
    return GROUP_BADGE_THEMES[groupKey];
  }

  // Any other custom group/crew badge gets a sleek deterministic gradient so it stands out from status pills.
  return CUSTOM_ACCENT_PALETTE[hashString(groupKey || normalized) % CUSTOM_ACCENT_PALETTE.length];
}
