import {
  getCountryCode,
  type ParsedDiaryEntry,
  type RecapStats,
} from "@/lib/recap-stats";

export type RecapThemeId = "letterboxd" | "pantone26" | "teal26" | "cherry26";
export type RecapSlideId = "overview" | "movies" | "tv" | "releases";

export interface RecapTheme {
  id: RecapThemeId;
  name: string;
  swatch: string;
  bgTop: string;
  bgBottom: string;
  glowA: string;
  glowB: string;
  accent: string;
  accentAlt: string;
  accentThird: string;
  accentSoft: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  cardBg: string;
  cardBorder: string;
  isLight: boolean;
}

export const RECAP_THEMES: Record<RecapThemeId, RecapTheme> = {
  letterboxd: {
    id: "letterboxd",
    name: "Letterboxd Slate",
    swatch: "linear-gradient(135deg, #14181c 0%, #1d242c 48%, #00e054 78%, #ff8000 100%)",
    bgTop: "#111519",
    bgBottom: "#181e24",
    glowA: "rgba(0, 224, 84, 0.18)",
    glowB: "rgba(64, 188, 244, 0.16)",
    accent: "#00e054",
    accentAlt: "#ff8000",
    accentThird: "#40bcf4",
    accentSoft: "rgba(0, 224, 84, 0.16)",
    textPrimary: "#ffffff",
    textSecondary: "#d8e0e8",
    textMuted: "#9ab",
    cardBg: "rgba(255, 255, 255, 0.055)",
    cardBorder: "rgba(153, 170, 187, 0.22)",
    isLight: false,
  },
  pantone26: {
    id: "pantone26",
    name: "Mocha · Cloud · Aqua",
    swatch: "linear-gradient(135deg, #A47864 0%, #F0EEE9 50%, #7DC2CC 100%)",
    bgTop: "#F3F1EC",
    bgBottom: "#E7E1D7",
    glowA: "rgba(125, 194, 204, 0.34)",
    glowB: "rgba(164, 120, 100, 0.24)",
    accent: "#A47864",
    accentAlt: "#7B5240",
    accentThird: "#3B94A1",
    accentSoft: "rgba(164, 120, 100, 0.18)",
    textPrimary: "#241914",
    textSecondary: "#4B3A32",
    textMuted: "#7C6A60",
    cardBg: "rgba(255, 255, 255, 0.62)",
    cardBorder: "rgba(164, 120, 100, 0.28)",
    isLight: true,
  },
  teal26: {
    id: "teal26",
    name: "Transformative '26",
    swatch: "linear-gradient(135deg, #071318 0%, #164E63 50%, #2DD4BF 80%, #A3E635 100%)",
    bgTop: "#061116",
    bgBottom: "#0C212A",
    glowA: "rgba(45, 212, 191, 0.22)",
    glowB: "rgba(163, 230, 53, 0.14)",
    accent: "#2DD4BF",
    accentAlt: "#A3E635",
    accentThird: "#38BDF8",
    accentSoft: "rgba(45, 212, 191, 0.16)",
    textPrimary: "#F0FDFA",
    textSecondary: "#CCFBF1",
    textMuted: "#7FA6B0",
    cardBg: "rgba(255, 255, 255, 0.055)",
    cardBorder: "rgba(45, 212, 191, 0.24)",
    isLight: false,
  },
  cherry26: {
    id: "cherry26",
    name: "Velvet Cherry",
    swatch: "linear-gradient(135deg, #130710 0%, #4C1D3D 48%, #FB7185 78%, #F5C77E 100%)",
    bgTop: "#130710",
    bgBottom: "#220C1A",
    glowA: "rgba(251, 113, 133, 0.24)",
    glowB: "rgba(245, 199, 126, 0.16)",
    accent: "#FB7185",
    accentAlt: "#F5C77E",
    accentThird: "#C084FC",
    accentSoft: "rgba(251, 113, 133, 0.18)",
    textPrimary: "#FFF5F7",
    textSecondary: "#FDE2E7",
    textMuted: "#C996A8",
    cardBg: "rgba(255, 255, 255, 0.06)",
    cardBorder: "rgba(251, 113, 133, 0.26)",
    isLight: false,
  },
};

export interface RecapCustomOptions {
  themeId: RecapThemeId;
  handle: string;
  headline: string;
  showRatings: boolean;
  showWatermark: boolean;
  wallGrid: "3x3" | "4x4";
  pinnedMovies: ParsedDiaryEntry[];
  pinnedTv: ParsedDiaryEntry[];
  pinnedReleases: ParsedDiaryEntry[];
}

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;

const FONT_SANS = '"Inter", "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MONO = '"JetBrains Mono", "Consolas", monospace';

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

export function loadProxiedPoster(
  posterPath: string | null | undefined,
  size: "w342" | "w500" = "w500"
): Promise<HTMLImageElement | null> {
  if (!posterPath) return Promise.resolve(null);
  const key = `${size}:${posterPath}`;
  const existing = imageCache.get(key);
  if (existing) return existing;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `/api/recap/poster?path=${encodeURIComponent(posterPath)}&size=${size}`;
  });
  imageCache.set(key, promise);
  return promise;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawRoundedCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  lineWidth = 2
) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 0
) {
  ctx.save();
  if (radius > 0) {
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
  }
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let drawW = w;
  let drawH = h;
  let drawX = x;
  let drawY = y;
  if (imgRatio > boxRatio) {
    drawH = h;
    drawW = h * imgRatio;
    drawX = x - (drawW - w) / 2;
  } else {
    drawW = w;
    drawH = w / imgRatio;
    drawY = y - (drawH - h) / 2;
  }
  ctx.drawImage(img, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function truncateLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 2 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out.trimEnd()}…`;
}

function drawBackground(
  ctx: CanvasRenderingContext2D,
  theme: RecapTheme,
  backdropImg?: HTMLImageElement | null
) {
  const bgGrad = ctx.createLinearGradient(0, 0, 0, STORY_HEIGHT);
  bgGrad.addColorStop(0, theme.bgTop);
  bgGrad.addColorStop(1, theme.bgBottom);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

  if (backdropImg) {
    ctx.save();
    ctx.globalAlpha = theme.isLight ? 0.08 : 0.18;
    ctx.filter = "blur(55px) saturate(1.2)";
    drawCoverImage(ctx, backdropImg, -60, -60, STORY_WIDTH + 120, STORY_HEIGHT + 120);
    ctx.restore();

    const scrim = ctx.createLinearGradient(0, 0, 0, STORY_HEIGHT);
    if (theme.isLight) {
      scrim.addColorStop(0, "rgba(240, 238, 233, 0.80)");
      scrim.addColorStop(0.55, "rgba(240, 238, 233, 0.90)");
      scrim.addColorStop(1, "rgba(231, 225, 215, 0.97)");
    } else {
      scrim.addColorStop(0, "rgba(17, 21, 25, 0.65)");
      scrim.addColorStop(0.5, "rgba(17, 21, 25, 0.88)");
      scrim.addColorStop(1, "rgba(17, 21, 25, 0.97)");
    }
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  }

  const g1 = ctx.createRadialGradient(180, 220, 20, 180, 220, 620);
  g1.addColorStop(0, theme.glowA);
  g1.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

  const g2 = ctx.createRadialGradient(920, 1580, 20, 920, 1580, 640);
  g2.addColorStop(0, theme.glowB);
  g2.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

  ctx.save();
  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, 36, 36, STORY_WIDTH - 72, STORY_HEIGHT - 72, 34);
  ctx.stroke();
  ctx.restore();
}

function drawStoryChrome(
  ctx: CanvasRenderingContext2D,
  theme: RecapTheme,
  options: RecapCustomOptions,
  yearLabel: string,
  slideTag: string
) {
  ctx.save();
  // Letterboxd-inspired 3-dot motif top-left
  const dotColors = [theme.accentAlt, theme.accent, theme.accentThird];
  dotColors.forEach((c, i) => {
    ctx.beginPath();
    ctx.arc(88 + i * 24, 104, 8, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  });

  ctx.font = `700 22px ${FONT_MONO}`;
  ctx.fillStyle = theme.textSecondary;
  ctx.textAlign = "left";
  ctx.fillText(slideTag.toUpperCase(), 170, 112);

  if (options.handle.trim()) {
    ctx.font = `600 23px ${FONT_SANS}`;
    ctx.fillStyle = theme.textMuted;
    ctx.textAlign = "right";
    ctx.fillText(options.handle.trim(), STORY_WIDTH - 80, 112);
  }

  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(80, 142);
  ctx.lineTo(STORY_WIDTH - 80, 142);
  ctx.stroke();

  if (options.showWatermark) {
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(80, STORY_HEIGHT - 128);
    ctx.lineTo(STORY_WIDTH - 80, STORY_HEIGHT - 128);
    ctx.stroke();

    ctx.font = `800 24px ${FONT_MONO}`;
    ctx.fillStyle = theme.textPrimary;
    ctx.textAlign = "left";
    ctx.fillText("CENT", 80, STORY_HEIGHT - 82);

    ctx.font = `600 20px ${FONT_MONO}`;
    ctx.fillStyle = theme.textMuted;
    ctx.textAlign = "right";
    ctx.fillText(`${yearLabel} YEAR IN REVIEW`, STORY_WIDTH - 80, STORY_HEIGHT - 82);
  }
  ctx.restore();
}

function drawPosterWallSlide(
  ctx: CanvasRenderingContext2D,
  theme: RecapTheme,
  options: RecapCustomOptions,
  yearLabel: string,
  title: string,
  subtitle: string,
  slideTag: string,
  items: ParsedDiaryEntry[],
  images: (HTMLImageElement | null)[]
) {
  const cols = options.wallGrid === "4x4" ? 4 : 3;
  const rows = options.wallGrid === "4x4" ? 4 : 3;
  const totalSlots = cols * rows;

  drawBackground(ctx, theme, images[0]);
  drawStoryChrome(ctx, theme, options, yearLabel, slideTag);

  ctx.textAlign = "left";
  ctx.font = `900 72px ${FONT_SANS}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.fillText(title, 80, 240);

  ctx.font = `700 25px ${FONT_MONO}`;
  ctx.fillStyle = theme.accent;
  ctx.fillText(subtitle, 80, 290);

  // Preserve exact 2:3 poster aspect ratio (zero cropping!) and center in available frame
  const padX = 72;
  const gap = cols === 4 ? 16 : 22;
  const availW = STORY_WIDTH - padX * 2;
  const startY = 334;
  const endY = STORY_HEIGHT - 156;
  const availH = endY - startY;

  const maxCellW = (availW - gap * (cols - 1)) / cols;
  const maxCellH = (availH - gap * (rows - 1)) / rows;
  let cellW = maxCellW;
  let cellH = cellW * 1.5;
  if (cellH > maxCellH) {
    cellH = maxCellH;
    cellW = cellH / 1.5;
  }

  const gridW = cellW * cols + gap * (cols - 1);
  const gridH = cellH * rows + gap * (rows - 1);
  const originX = (STORY_WIDTH - gridW) / 2;
  const originY = startY + (availH - gridH) / 2;

  for (let i = 0; i < totalSlots; i += 1) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = originX + col * (cellW + gap);
    const cy = originY + row * (cellH + gap);
    const img = images[i];
    const item = items[i];

    if (img) {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 20;
      ctx.shadowOffsetY = 8;
      drawCoverImage(ctx, img, cx, cy, cellW, cellH, 16);
      ctx.restore();

      ctx.save();
      roundRectPath(ctx, cx, cy, cellW, cellH, 16);
      ctx.strokeStyle = theme.cardBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      if (options.showRatings && item && item.rating > 0) {
        const badgeW = cols === 4 ? 72 : 88;
        const badgeH = cols === 4 ? 32 : 38;
        drawRoundedCard(
          ctx,
          cx + cellW - badgeW - 10,
          cy + cellH - badgeH - 10,
          badgeW,
          badgeH,
          10,
          "rgba(10, 12, 16, 0.88)",
          theme.accent,
          1.5
        );
        ctx.font = `800 ${cols === 4 ? 18 : 21}px ${FONT_MONO}`;
        ctx.fillStyle = theme.accent;
        ctx.textAlign = "center";
        ctx.fillText(
          `★${item.rating.toFixed(1)}`,
          cx + cellW - badgeW / 2 - 10,
          cy + cellH - badgeH / 2 - (cols === 4 ? 3 : 2)
        );
      }
    } else if (item) {
      drawRoundedCard(ctx, cx, cy, cellW, cellH, 16, theme.cardBg, theme.cardBorder, 1.5);
      ctx.font = `700 20px ${FONT_SANS}`;
      ctx.fillStyle = theme.textMuted;
      ctx.textAlign = "center";
      ctx.fillText(truncateLine(ctx, item.title, cellW - 24), cx + cellW / 2, cy + cellH / 2);
    } else {
      drawRoundedCard(ctx, cx, cy, cellW, cellH, 16, theme.cardBg, theme.cardBorder, 1);
    }
  }
}

/**
 * Render one of the 3 curated 1080x1920 Story slides:
 * 1. "overview" — Editorial Letterboxd-style Year in Review (KPIs, Standout Posters, Genre/Nation DNA, Rating Curve)
 * 2. "movies"   — Dedicated Movies Poster Wall (3x3 or 4x4, exact 2:3 zero-crop)
 * 3. "tv"       — Dedicated TV Series Poster Wall (3x3 or 4x4, exact 2:3 zero-crop)
 */
export async function renderRecapStoryToCanvas(
  canvas: HTMLCanvasElement,
  slideId: RecapSlideId,
  stats: RecapStats,
  options: RecapCustomOptions
): Promise<void> {
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const theme = RECAP_THEMES[options.themeId];
  const yearLabel = stats.year === "all" ? "ALL-TIME" : String(stats.year);

  if (slideId === "movies") {
    const totalSlots = options.wallGrid === "4x4" ? 16 : 9;
    const seen = new Set<string>();
    const list: ParsedDiaryEntry[] = [];
    for (const item of [...options.pinnedMovies, ...stats.moviePosterPool]) {
      const k = `${item.media_type}-${item.tmdb_id}`;
      if (seen.has(k) || !item.poster_path) continue;
      seen.add(k);
      list.push(item);
      if (list.length >= totalSlots) break;
    }
    const images = await Promise.all(
      list.map((item) => loadProxiedPoster(item.poster_path, options.wallGrid === "4x4" ? "w342" : "w500"))
    );
    const avgNote = options.showRatings && stats.movieAvgRating > 0 ? `  ·  AVG ${stats.movieAvgRating.toFixed(2)}★` : "";
    drawPosterWallSlide(
      ctx,
      theme,
      options,
      yearLabel,
      `${yearLabel} MOVIES`,
      `${stats.movieCount} FILMS WATCHED${avgNote}`,
      `${yearLabel} · MOVIES WALL`,
      list,
      images
    );
    return;
  }

  if (slideId === "tv") {
    const totalSlots = options.wallGrid === "4x4" ? 16 : 9;
    const seen = new Set<string>();
    const list: ParsedDiaryEntry[] = [];
    for (const item of [...options.pinnedTv, ...stats.tvPosterPool]) {
      const k = `${item.media_type}-${item.tmdb_id}`;
      if (seen.has(k) || !item.poster_path) continue;
      seen.add(k);
      list.push(item);
      if (list.length >= totalSlots) break;
    }
    const images = await Promise.all(
      list.map((item) => loadProxiedPoster(item.poster_path, options.wallGrid === "4x4" ? "w342" : "w500"))
    );
    const avgNote = options.showRatings && stats.tvAvgRating > 0 ? `  ·  AVG ${stats.tvAvgRating.toFixed(2)}★` : "";
    drawPosterWallSlide(
      ctx,
      theme,
      options,
      yearLabel,
      `${yearLabel} TV SERIES`,
      `${stats.tvCount} SERIES WATCHED${avgNote}`,
      `${yearLabel} · TV WALL`,
      list,
      images
    );
    return;
  }

  if (slideId === "releases") {
    const totalSlots = options.wallGrid === "4x4" ? 16 : 9;
    const seen = new Set<string>();
    const list: ParsedDiaryEntry[] = [];
    for (const item of [...options.pinnedReleases, ...stats.releasePosterPool]) {
      const k = `${item.media_type}-${item.tmdb_id}`;
      if (seen.has(k) || !item.poster_path) continue;
      seen.add(k);
      list.push(item);
      if (list.length >= totalSlots) break;
    }
    const images = await Promise.all(
      list.map((item) => loadProxiedPoster(item.poster_path, options.wallGrid === "4x4" ? "w342" : "w500"))
    );
    const avgNote =
      options.showRatings && stats.releaseAvgRating > 0
        ? `  ·  AVG ${stats.releaseAvgRating.toFixed(2)}★`
        : "";
    drawPosterWallSlide(
      ctx,
      theme,
      options,
      yearLabel,
      `${stats.releaseYear} RELEASES`,
      `${stats.releaseCount} MOVIES & SERIES${avgNote}`,
      `${stats.releaseYear} · NEW RELEASES`,
      list,
      images
    );
    return;
  }

  // ═══ SLIDE 1: OVERVIEW (Editorial Poster + DNA + Letterboxd Rating Curve) ═══
  // Pick 3 standout posters: #1 Movie, #1 TV Series, + next highest standout
  const standoutPicks: { tag: string; color: string; entry: ParsedDiaryEntry }[] = [];
  const usedStandout = new Set<string>();
  const topMovie = options.pinnedMovies[0] ?? stats.moviePosterPool[0];
  const topTv = options.pinnedTv[0] ?? stats.tvPosterPool[0];
  if (topMovie) {
    usedStandout.add(`${topMovie.media_type}-${topMovie.tmdb_id}`);
    standoutPicks.push({ tag: "TOP FILM", color: theme.accent, entry: topMovie });
  }
  if (topTv) {
    usedStandout.add(`${topTv.media_type}-${topTv.tmdb_id}`);
    standoutPicks.push({ tag: "TOP SERIES", color: theme.accentThird, entry: topTv });
  }
  const thirdPool = [...stats.moviePosterPool, ...stats.tvPosterPool].sort(
    (a, b) => (b.rating ?? 0) - (a.rating ?? 0)
  );
  for (const cand of thirdPool) {
    const k = `${cand.media_type}-${cand.tmdb_id}`;
    if (usedStandout.has(k)) continue;
    usedStandout.add(k);
    standoutPicks.push({
      tag: cand.media_type === "movie" ? "STANDOUT FILM" : "STANDOUT TV",
      color: theme.accentAlt,
      entry: cand,
    });
    if (standoutPicks.length >= 3) break;
  }

  const [heroPoster, ...standoutImgs] = await Promise.all([
    loadProxiedPoster(
      stats.heroBackdropPath ?? stats.moviePosterPool[0]?.poster_path ?? stats.tvPosterPool[0]?.poster_path,
      "w500"
    ),
    ...standoutPicks.map((p) => loadProxiedPoster(p.entry.poster_path, "w500")),
  ]);

  drawBackground(ctx, theme, heroPoster);
  drawStoryChrome(ctx, theme, options, yearLabel, `${yearLabel} · YEAR IN REVIEW`);

  // Header: Giant Year + Total Watched side-by-side (kept crisp per user preference)
  ctx.textAlign = "left";
  ctx.font = `700 22px ${FONT_MONO}`;
  ctx.fillStyle = theme.accent;
  ctx.fillText((options.headline.trim() || "YEAR IN FILM & TELEVISION").toUpperCase(), 80, 206);

  ctx.font = `900 148px ${FONT_SANS}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.fillText(yearLabel, 74, 344);

  ctx.textAlign = "right";
  ctx.font = `900 112px ${FONT_SANS}`;
  ctx.fillStyle = theme.accent;
  ctx.fillText(String(stats.total), STORY_WIDTH - 80, 304);

  ctx.font = `700 22px ${FONT_MONO}`;
  ctx.fillStyle = theme.textSecondary;
  const yoyText =
    stats.yoyPercent !== null && typeof stats.year === "number"
      ? `TITLES · ${stats.yoyPercent >= 0 ? "+" : ""}${stats.yoyPercent}% VS ${stats.year - 1}`
      : "TITLES LOGGED";
  ctx.fillText(yoyText, STORY_WIDTH - 80, 344);

  // Row 1: 4-Column KPI Strip (Movies | TV Series | Est. Hours | 4★+ Rated / Avg)
  const kpis = [
    { label: "MOVIES", value: String(stats.movieCount), color: theme.accent },
    { label: "TV SERIES", value: String(stats.tvCount), color: theme.accentThird },
    { label: "EST. HOURS", value: `${stats.estimatedHours}h`, color: theme.accentAlt },
    {
      label: options.showRatings ? "AVG RATING" : "4★+ RATED",
      value: options.showRatings && stats.ratedCount > 0 ? `${stats.avgRating.toFixed(2)}★` : String(stats.highRatedCount),
      color: theme.textPrimary,
    },
  ];
  const kpiGap = 18;
  const kpiW = (STORY_WIDTH - 160 - kpiGap * 3) / 4;
  for (let i = 0; i < kpis.length; i += 1) {
    const kx = 80 + i * (kpiW + kpiGap);
    drawRoundedCard(ctx, kx, 384, kpiW, 136, 22, theme.cardBg, theme.cardBorder, 1.5);
    ctx.textAlign = "center";
    ctx.font = `700 17px ${FONT_MONO}`;
    ctx.fillStyle = theme.textMuted;
    ctx.fillText(kpis[i].label, kx + kpiW / 2, 424);
    ctx.font = `900 44px ${FONT_SANS}`;
    ctx.fillStyle = kpis[i].color;
    ctx.fillText(kpis[i].value, kx + kpiW / 2, 486);
  }

  // Row 2: STANDOUT SPOTLIGHT — 3 Real 2:3 Posters (Visual Anchor!)
  const spotY = 548;
  const spotH = 516;
  drawRoundedCard(ctx, 80, spotY, STORY_WIDTH - 160, spotH, 28, theme.cardBg, theme.cardBorder, 1.5);

  ctx.textAlign = "left";
  ctx.font = `700 20px ${FONT_MONO}`;
  ctx.fillStyle = theme.accent;
  ctx.fillText("HIGHEST RATED SPOTLIGHT", 114, spotY + 46);

  if (stats.highRatedCount > 0) {
    ctx.textAlign = "right";
    ctx.font = `700 18px ${FONT_MONO}`;
    ctx.fillStyle = theme.textMuted;
    ctx.fillText(`${stats.highRatedCount} TITLES RATED 4★+`, STORY_WIDTH - 114, spotY + 46);
  }

  const pGap = 28;
  const pW = 264;
  const pH = 368; // near-exact 2:3
  const totalPW = pW * 3 + pGap * 2;
  const pStartX = (STORY_WIDTH - totalPW) / 2;
  const pTopY = spotY + 72;

  standoutPicks.forEach((pick, idx) => {
    const px = pStartX + idx * (pW + pGap);
    const img = standoutImgs[idx];

    if (img) {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 10;
      drawCoverImage(ctx, img, px, pTopY, pW, pH, 16);
      ctx.restore();

      ctx.save();
      roundRectPath(ctx, px, pTopY, pW, pH, 16);
      ctx.strokeStyle = theme.cardBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    } else {
      drawRoundedCard(ctx, px, pTopY, pW, pH, 16, theme.cardBg, theme.cardBorder, 1.5);
    }

    // Category pill top-left on poster
    drawRoundedCard(ctx, px + 10, pTopY + 10, 146, 30, 8, "rgba(10, 12, 16, 0.86)", pick.color, 1.5);
    ctx.font = `800 14px ${FONT_MONO}`;
    ctx.fillStyle = pick.color;
    ctx.textAlign = "center";
    ctx.fillText(pick.tag, px + 10 + 73, pTopY + 30);

    // Rating badge bottom-right on poster
    if (options.showRatings && pick.entry.rating > 0) {
      drawRoundedCard(ctx, px + pW - 86, pTopY + pH - 44, 76, 34, 9, "rgba(10, 12, 16, 0.9)", theme.accent, 1.5);
      ctx.font = `800 19px ${FONT_MONO}`;
      ctx.fillStyle = theme.accent;
      ctx.textAlign = "center";
      ctx.fillText(`★${pick.entry.rating.toFixed(1)}`, px + pW - 48, pTopY + pH - 20);
    }

    // Title below poster
    ctx.textAlign = "left";
    ctx.font = `800 21px ${FONT_SANS}`;
    ctx.fillStyle = theme.textPrimary;
    ctx.fillText(truncateLine(ctx, pick.entry.title, pW), px, pTopY + pH + 34);

    ctx.font = `600 16px ${FONT_MONO}`;
    ctx.fillStyle = theme.textMuted;
    ctx.fillText(
      `${pick.entry.year ?? "—"} · ${pick.entry.media_type === "movie" ? "FILM" : "SERIES"}`,
      px,
      pTopY + pH + 58
    );
  });

  // Row 3: Two-Column Visual DNA — Left: Genre DNA (Segmented Bar) | Right: World Cinema (ISO Chips)
  const halfGap = 24;
  const halfW = (STORY_WIDTH - 160 - halfGap) / 2;
  const row3Y = 1090;
  const row3H = 318;

  // Left: Genre DNA
  drawRoundedCard(ctx, 80, row3Y, halfW, row3H, 28, theme.cardBg, theme.cardBorder, 1.5);
  ctx.textAlign = "left";
  ctx.font = `700 19px ${FONT_MONO}`;
  ctx.fillStyle = theme.accent;
  ctx.fillText("GENRE DNA", 112, row3Y + 46);

  const topGenres = stats.topGenres.slice(0, 4);
  const segPalette = [theme.accent, theme.accentThird, theme.accentAlt, "#a78bfa"];
  const segX = 112;
  const segW = halfW - 64;
  const segY = row3Y + 66;
  const segH = 18;

  if (topGenres.length > 0) {
    const sumG = topGenres.reduce((s, g) => s + g.count, 0) || 1;
    let curX = segX;
    topGenres.forEach((g, idx) => {
      const pieceW =
        idx === topGenres.length - 1
          ? segX + segW - curX
          : Math.max(24, Math.round((g.count / sumG) * segW) - 4);
      drawRoundedCard(ctx, curX, segY, Math.max(12, pieceW), segH, 6, segPalette[idx % segPalette.length]);
      curX += pieceW + 4;
    });

    topGenres.forEach((g, idx) => {
      const gy = row3Y + 126 + idx * 46;
      ctx.beginPath();
      ctx.arc(122, gy - 7, 6, 0, Math.PI * 2);
      ctx.fillStyle = segPalette[idx % segPalette.length];
      ctx.fill();

      ctx.textAlign = "left";
      ctx.font = `700 22px ${FONT_SANS}`;
      ctx.fillStyle = theme.textPrimary;
      ctx.fillText(truncateLine(ctx, g.name, halfW - 180), 140, gy);

      ctx.textAlign = "right";
      ctx.font = `700 20px ${FONT_MONO}`;
      ctx.fillStyle = idx === 0 ? theme.accent : theme.textSecondary;
      ctx.fillText(`${g.count} · ${g.percent}%`, 80 + halfW - 32, gy);
    });
  } else {
    ctx.font = `500 20px ${FONT_SANS}`;
    ctx.fillStyle = theme.textMuted;
    ctx.fillText("No genre data yet", 112, row3Y + 140);
  }

  // Right: World Cinema
  const rightX = 80 + halfW + halfGap;
  drawRoundedCard(ctx, rightX, row3Y, halfW, row3H, 28, theme.cardBg, theme.cardBorder, 1.5);
  ctx.textAlign = "left";
  ctx.font = `700 19px ${FONT_MONO}`;
  ctx.fillStyle = theme.accentThird;
  ctx.fillText("WORLD CINEMA", rightX + 32, row3Y + 46);

  const nations = stats.topCountries.slice(0, 4);
  nations.forEach((c, idx) => {
    const ny = row3Y + 94 + idx * 52;
    const code = getCountryCode(c.name);
    drawRoundedCard(
      ctx,
      rightX + 32,
      ny - 24,
      46,
      32,
      8,
      idx === 0 ? theme.accentSoft : theme.cardBg,
      idx === 0 ? theme.accentThird : theme.cardBorder,
      1.2
    );
    ctx.textAlign = "center";
    ctx.font = `800 16px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? theme.accentThird : theme.textSecondary;
    ctx.fillText(code, rightX + 32 + 23, ny - 2);

    ctx.textAlign = "left";
    ctx.font = `700 22px ${FONT_SANS}`;
    ctx.fillStyle = theme.textPrimary;
    ctx.fillText(truncateLine(ctx, c.name, halfW - 180), rightX + 90, ny);

    ctx.textAlign = "right";
    ctx.font = `800 21px ${FONT_MONO}`;
    ctx.fillStyle = idx === 0 ? theme.accentThird : theme.textSecondary;
    ctx.fillText(String(c.count), rightX + halfW - 32, ny);
  });

  // Row 4: Letterboxd Rating Curve (Left) + Milestones Stack (Right)
  const row4Y = 1434;
  const row4H = 326;
  const curveW = 564;
  const mileX = 80 + curveW + halfGap;
  const mileW = STORY_WIDTH - 80 - mileX;

  // Left: Letterboxd Rating Histogram
  drawRoundedCard(ctx, 80, row4Y, curveW, row4H, 28, theme.cardBg, theme.cardBorder, 1.5);
  ctx.textAlign = "left";
  ctx.font = `700 19px ${FONT_MONO}`;
  ctx.fillStyle = theme.accent;
  ctx.fillText("RATING CURVE", 112, row4Y + 46);

  ctx.textAlign = "right";
  ctx.font = `800 20px ${FONT_MONO}`;
  ctx.fillStyle = theme.textPrimary;
  ctx.fillText(`AVG ${stats.avgRating.toFixed(2)}★`, 80 + curveW - 32, row4Y + 46);

  const dist = stats.ratingDistribution;
  const maxDist = Math.max(1, ...dist.map((d) => d.count));
  const peakRatingCount = Math.max(...dist.map((d) => d.count));
  const barAreaX = 112;
  const barAreaW = curveW - 64;
  const slotW = barAreaW / dist.length;
  const barW = Math.floor(slotW * 0.68);
  const barBaseY = row4Y + 266;
  const barMaxH = 162;

  dist.forEach((b, idx) => {
    const bh = b.count > 0 ? Math.max(12, Math.round((b.count / maxDist) * barMaxH)) : 6;
    const bx = barAreaX + idx * slotW + (slotW - barW) / 2;
    const by = barBaseY - bh;
    const isPeak = b.count > 0 && b.count === peakRatingCount;
    const fill = isPeak
      ? theme.accent
      : b.rating >= 4
        ? theme.accentThird
        : b.count > 0
          ? theme.accentSoft
          : theme.cardBorder;

    drawRoundedCard(ctx, bx, by, barW, bh, 7, fill);
    if (b.count > 0) {
      ctx.textAlign = "center";
      ctx.font = `700 16px ${FONT_MONO}`;
      ctx.fillStyle = isPeak ? theme.accent : theme.textMuted;
      ctx.fillText(String(b.count), bx + barW / 2, by - 8);
    }
  });

  // Star axis labels (★ left, ★★★★★ right)
  ctx.textAlign = "left";
  ctx.font = `700 18px ${FONT_MONO}`;
  ctx.fillStyle = theme.accent;
  ctx.fillText("★", barAreaX, barBaseY + 34);

  ctx.textAlign = "right";
  ctx.fillText("★★★★★", barAreaX + barAreaW, barBaseY + 34);

  // Right: 3 Meaningful Taste Metrics (New Releases share, Film vs TV Avg, 4★+ Hit Rate)
  const mileGap = 16;
  const tileH = (row4H - mileGap * 2) / 3;
  const releaseShare = stats.total > 0 ? Math.round((stats.releaseCount / stats.total) * 100) : 0;
  const highRatePct = stats.ratedCount > 0 ? Math.round((stats.highRatedCount / stats.ratedCount) * 100) : 0;
  const movieAvgText = stats.movieAvgRating > 0 ? `${stats.movieAvgRating.toFixed(1)}★` : "—";
  const tvAvgText = stats.tvAvgRating > 0 ? `${stats.tvAvgRating.toFixed(1)}★` : "—";
  const avgPerMonth = (stats.total / 12).toFixed(1);

  const milestones = [
    {
      label: `${stats.releaseYear} RELEASES`,
      value: `${stats.releaseCount} titles · ${releaseShare}%`,
      accent: theme.accent,
    },
    {
      label: "FILM vs TV AVG",
      value: `${movieAvgText}  ·  ${tvAvgText}`,
      accent: theme.accentThird,
    },
    {
      label: options.showRatings ? "4★+ STANDOUTS" : "MONTHLY PACE",
      value: options.showRatings
        ? `${stats.highRatedCount} titles · ${highRatePct}%`
        : `${avgPerMonth} titles / mo`,
      accent: theme.accentAlt,
    },
  ];

  milestones.forEach((m, idx) => {
    const ty = row4Y + idx * (tileH + mileGap);
    drawRoundedCard(ctx, mileX, ty, mileW, tileH, 20, theme.cardBg, theme.cardBorder, 1.5);
    ctx.textAlign = "left";
    ctx.font = `700 15px ${FONT_MONO}`;
    ctx.fillStyle = m.accent;
    ctx.fillText(m.label, mileX + 24, ty + 34);

    ctx.font = `800 24px ${FONT_SANS}`;
    ctx.fillStyle = theme.textPrimary;
    ctx.fillText(truncateLine(ctx, m.value, mileW - 48), mileX + 24, ty + 74);
  });
}
