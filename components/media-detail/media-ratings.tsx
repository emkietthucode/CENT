import { formatCount } from "@/lib/tmdb";
import type { OMDBRatings } from "@/lib/omdb";

interface MediaRatingsProps {
  ratings: OMDBRatings;
  imdbVotes?: string;
  tmdbScore?: number;
  tmdbVotes?: number;
}

interface RatingItem {
  source: string;
  score: string;
  suffix: string;
  /** Position on the source's scale, 0-100, so that every bar reads the same way. */
  percent: number;
  note: string;
}

function votesNote(votes: number): string {
  return votes > 0 ? `${formatCount(votes)} votes` : "";
}

function metacriticNote(score: number): string {
  if (score >= 81) return "Acclaimed";
  if (score >= 61) return "Favorable";
  if (score >= 40) return "Mixed";
  return "Unfavorable";
}

function buildItems({ ratings, imdbVotes, tmdbScore, tmdbVotes }: MediaRatingsProps): RatingItem[] {
  const items: RatingItem[] = [];

  const imdb = parseFloat(ratings.imdb ?? "");
  if (Number.isFinite(imdb)) {
    items.push({
      source: "IMDb",
      score: imdb.toFixed(1),
      suffix: "/10",
      percent: imdb * 10,
      note: votesNote(parseInt(String(imdbVotes).replace(/,/g, ""), 10) || 0),
    });
  }

  const tomatometer = parseInt(ratings.rottenTomatoes ?? "", 10);
  if (Number.isFinite(tomatometer)) {
    items.push({
      source: "Tomatometer",
      score: String(tomatometer),
      suffix: "%",
      percent: tomatometer,
      note: tomatometer >= 60 ? "Fresh" : "Rotten",
    });
  }

  if (tmdbScore && tmdbVotes) {
    items.push({
      source: "TMDB",
      score: tmdbScore.toFixed(1),
      suffix: "/10",
      percent: tmdbScore * 10,
      note: votesNote(tmdbVotes),
    });
  }

  const metascore = parseInt(ratings.metacritic ?? "", 10);
  if (Number.isFinite(metascore)) {
    items.push({
      source: "Metacritic",
      score: String(metascore),
      suffix: "/100",
      percent: metascore,
      note: metacriticNote(metascore),
    });
  }

  return items;
}

// Static class names so Tailwind can see them. Cells stay equal width for any count.
const LAYOUT: Record<number, string> = {
  1: "grid-cols-1 max-w-[180px]",
  2: "grid-cols-2 max-w-sm",
  3: "grid-cols-3 max-w-lg",
  4: "grid-cols-2 sm:grid-cols-4 max-w-2xl",
};

export function MediaRatings(props: MediaRatingsProps) {
  const items = buildItems(props);
  if (items.length === 0) return null;

  return (
    <dl className={`grid gap-px overflow-hidden rounded-xl border border-border/70 bg-border/70 ${LAYOUT[items.length]}`}>
      {items.map((item) => (
        <div key={item.source} className="flex flex-col bg-card px-4 py-3">
          <dt className="truncate text-xs font-medium text-muted-foreground">{item.source}</dt>
          <dd className="mt-1.5 flex items-baseline gap-0.5">
            <span className="text-2xl font-bold leading-none tracking-tight text-white tabular-nums">{item.score}</span>
            <span className="text-xs text-muted-foreground">{item.suffix}</span>
          </dd>
          <dd aria-hidden className="mt-2.5 h-1 overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-primary/80"
              style={{ width: `${Math.min(100, Math.max(0, item.percent))}%` }}
            />
          </dd>
          <dd className="mt-2 min-h-4 truncate text-xs leading-4 text-muted-foreground">{item.note}</dd>
        </div>
      ))}
    </dl>
  );
}
