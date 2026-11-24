import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { CustomizablePoster } from "@/components/customizable-poster";
import { DetailHeader } from "@/components/detail-header";
import { Footer } from "@/components/footer";
import { MediaRatings } from "@/components/media-detail/media-ratings";
import type { OMDBRatings } from "@/lib/omdb";
import { getBackdropUrl, getPosterUrl, getYear } from "@/lib/tmdb";
import { formatDate } from "@/lib/utils";
import type { TMDBAlternativeTitle, TMDBMovieDetail } from "@/types";

export interface CreditPerson {
  id: number;
  name: string;
}

export interface CreditGroup {
  label: string;
  people: CreditPerson[];
}

interface MediaDetailViewProps {
  media: TMDBMovieDetail;
  mediaType: "movie" | "tv";
  customPosterPath?: string | null;
  customBackdropPath?: string | null;
  /** Type-specific facts shown between the year and the language, e.g. runtime or seasons. */
  facts: string[];
  crew: CreditGroup[];
  ratings: OMDBRatings;
  imdbVotes?: string;
  logBox: ReactNode;
  /** Sections below the credits, e.g. seasons and episodes. */
  children?: ReactNode;
}

/** One entry per person, in the original order: a person can hold several crew jobs. */
export function uniquePeople<T extends CreditPerson>(people: T[]): T[] {
  const seen = new Set<number>();
  return people.filter((person) => {
    if (seen.has(person.id)) return false;
    seen.add(person.id);
    return true;
  });
}

function formatReleaseDate(value: string | undefined): string | null {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  return formatDate(new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-4 border-b border-border/60 pb-2 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
      {children}
    </h2>
  );
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[84px_minmax(0,1fr)] gap-3">
      <dt className="text-xs leading-5 text-muted-foreground">{label}</dt>
      <dd className="text-sm leading-5 text-foreground/90">{children}</dd>
    </div>
  );
}

export function MediaDetailView({
  media,
  mediaType,
  customPosterPath,
  customBackdropPath,
  facts,
  crew,
  ratings,
  imdbVotes,
  logBox,
  children,
}: MediaDetailViewProps) {
  const posterUrl = getPosterUrl(customPosterPath || media.poster_path, "w500");
  const backdropUrl = getBackdropUrl(customBackdropPath || media.backdrop_path, "w1280");

  const year = getYear(media.release_date);
  const metaItems = [
    year ? String(year) : null,
    ...facts,
    media.original_language ? media.original_language.toUpperCase() : null,
  ].filter(Boolean);

  const cast = media.credits?.cast?.slice(0, 6) ?? [];
  const crewGroups = crew.filter((group) => group.people.length > 0);

  const releaseDate = formatReleaseDate(media.release_date);
  const studios = media.production_companies?.map((c) => c.name) ?? [];
  const networks = media.networks?.map((n) => n.name) ?? [];
  const countries = media.production_countries?.map((c) => c.name) ?? [];
  const altTitlesRaw: TMDBAlternativeTitle[] =
    media.alternative_titles?.titles ?? media.alternative_titles?.results ?? [];
  const altTitles = altTitlesRaw.filter((t) => t.title && t.title !== media.title).slice(0, 5);

  return (
    <div className="cinematic-shell min-h-screen bg-background">
      <DetailHeader
        currentMedia={{
          id: media.id,
          title: media.title,
          media_type: mediaType,
          poster_path: media.poster_path,
          release_date: media.release_date,
        }}
      />

      {backdropUrl && (
        <div className="relative mx-auto h-[240px] max-w-[1200px] bg-background sm:h-[380px] lg:h-[480px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={backdropUrl} alt="" className="h-full w-full object-cover object-top" />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `
                linear-gradient(to bottom, #0a0c12 0%, transparent 18%, transparent 40%, rgba(10, 12, 18, 0.82) 74%, #0a0c12 100%),
                linear-gradient(to right, #0a0c12 0%, transparent 12%, transparent 88%, #0a0c12 100%)
              `,
            }}
          />
        </div>
      )}

      <div className="cinematic-container">
        {/* Phone: poster + title, then the rest stacked. Desktop: poster | info | log box. */}
        <div
          className={`relative z-10 grid grid-cols-[112px_minmax(0,1fr)] gap-x-4 gap-y-6 sm:grid-cols-[200px_minmax(0,1fr)] sm:grid-rows-[auto_1fr] sm:gap-x-8 lg:grid-cols-[200px_minmax(0,1fr)_260px] ${
            backdropUrl ? "-mt-20 sm:-mt-32 lg:-mt-40" : "mt-8"
          }`}
        >
          <div className="sm:row-span-2">
            <CustomizablePoster
              tmdbId={media.id}
              mediaType={mediaType}
              title={media.title}
              defaultPosterPath={media.poster_path}
              defaultBackdropPath={media.backdrop_path}
              currentPosterPath={customPosterPath || null}
              currentBackdropPath={customBackdropPath || null}
              posterUrl={posterUrl}
            />
          </div>

          <header className="min-w-0 self-end sm:self-start sm:pt-6">
            <h1 className="text-2xl font-black leading-tight tracking-tight text-white sm:text-4xl">{media.title}</h1>
            {media.tagline && <p className="mt-2 text-sm italic text-foreground/70">{media.tagline}</p>}
            {metaItems.length > 0 && (
              <p className="mt-3 text-sm text-foreground/80 tabular-nums">{metaItems.join(" · ")}</p>
            )}
            {media.genres?.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {media.genres.map((g) => (
                  <li
                    key={g.id}
                    className="rounded-full border border-border bg-background/60 px-2.5 py-0.5 text-xs text-foreground/80"
                  >
                    {g.name}
                  </li>
                ))}
              </ul>
            )}
          </header>

          <div className="col-span-2 min-w-0 space-y-6 sm:col-span-1 sm:col-start-2">
            {media.overview && (
              <p className="max-w-2xl text-sm leading-relaxed text-foreground/90">{media.overview}</p>
            )}
            <MediaRatings
              ratings={ratings}
              imdbVotes={imdbVotes}
              tmdbScore={media.vote_average}
              tmdbVotes={media.vote_count}
            />
          </div>

          <div className="col-span-2 min-w-0 lg:col-span-1 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:pt-6">
            {logBox}
          </div>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-8 lg:grid-cols-3 lg:gap-12">
          {cast.length > 0 && (
            <section>
              <SectionTitle>Cast</SectionTitle>
              <ul className="space-y-3">
                {cast.map((actor) => (
                  <li key={actor.id}>
                    <Link href={`/person/${actor.id}`} className="group flex items-center gap-3">
                      <span className="relative h-10 w-10 flex-shrink-0 overflow-hidden rounded-full bg-secondary">
                        {actor.profile_path ? (
                          <Image
                            src={`https://image.tmdb.org/t/p/w185${actor.profile_path}`}
                            alt=""
                            fill
                            className="object-cover"
                            sizes="40px"
                          />
                        ) : (
                          <span className="flex h-full items-center justify-center text-sm font-bold text-muted-foreground">
                            {actor.name.charAt(0)}
                          </span>
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-white transition-colors group-hover:text-primary">
                          {actor.name}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{actor.character}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {crewGroups.length > 0 && (
            <section>
              <SectionTitle>Crew</SectionTitle>
              <dl className="space-y-3">
                {crewGroups.map((group) => (
                  <InfoRow key={group.label} label={group.label}>
                    <ul className="space-y-1">
                      {group.people.map((person) => (
                        <li key={person.id}>
                          <Link
                            href={`/person/${person.id}`}
                            className="font-medium text-white transition-colors hover:text-primary"
                          >
                            {person.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </InfoRow>
                ))}
              </dl>
            </section>
          )}

          <section>
            <SectionTitle>Details</SectionTitle>
            <dl className="space-y-3">
              {releaseDate && (
                <InfoRow label={mediaType === "tv" ? "First aired" : "Released"}>{releaseDate}</InfoRow>
              )}
              {networks.length > 0 && <InfoRow label="Network">{networks.join(", ")}</InfoRow>}
              {studios.length > 0 && <InfoRow label="Studios">{studios.join(", ")}</InfoRow>}
              {countries.length > 0 && <InfoRow label="Country">{countries.join(", ")}</InfoRow>}
              {altTitles.length > 0 && (
                <InfoRow label="Also known as">
                  <ul className="space-y-1">
                    {altTitles.map((t, i) => (
                      <li key={`${t.title}-${i}`}>
                        {t.title}
                        {t.iso_3166_1 && <span className="ml-1.5 text-xs text-muted-foreground">{t.iso_3166_1}</span>}
                      </li>
                    ))}
                  </ul>
                </InfoRow>
              )}
            </dl>
          </section>
        </div>

        {children}

        <div className="pb-16" />
      </div>

      <Footer />
    </div>
  );
}
