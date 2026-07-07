"use client";

import { useState, useMemo, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Calendar,
  MapPin,
  Star,
  Film,
  Tv,
  Search,
  ArrowUpDown,
  User,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { getPosterUrl, getYear, formatCount } from "@/lib/tmdb";
import { getOmdbData, parseOMDBRatings } from "@/lib/omdb";

interface TMDBMovie {
  id: number;
  media_type?: "movie" | "tv";
  title: string;
  original_title: string;
  release_date: string;
  poster_path: string | null;
  backdrop_path: string | null;
  overview: string;
  vote_average: number;
  vote_count: number;
  popularity: number;
  original_language: string;
  character?: string;
  job?: string;
  genre_ids?: number[];
}

interface PersonClientProps {
  person: {
    id: number;
    name: string;
    profile_path: string | null;
    biography?: string;
    birthday?: string | null;
    deathday?: string | null;
    place_of_birth?: string | null;
    known_for_department?: string;
    popularity?: number;
  };
  credits: {
    cast: TMDBMovie[];
    crew: TMDBMovie[];
  };
}

export default function PersonClient({ person, credits }: PersonClientProps) {
  // Navigation Search Query (shared header search state)
  const [headerSearch, setHeaderSearch] = useState("");

  // Split cast credits into acting (scripted) and variety (gameshow/reality/talk shows/self appearances)
  const { actingCredits, varietyCredits } = useMemo(() => {
    const acting: TMDBMovie[] = [];
    const variety: TMDBMovie[] = [];
    
    (credits.cast || []).forEach((m) => {
      // Reality (10764), Talk (10767), News (10763), Documentary (99)
      const isVarietyGenre = m.genre_ids?.some(id => 
        id === 10764 || id === 10767 || id === 10763 || id === 99
      );
      
      const char = m.character?.toLowerCase() || "";
      const isSelfChar = 
        char.includes("self") || 
        char.includes("himself") || 
        char.includes("herself") || 
        char.includes("host") || 
        char.includes("guest") ||
        char.includes("panelist") ||
        char.includes("contestant") ||
        char.includes("judge");

      if (isVarietyGenre || isSelfChar) {
        variety.push(m);
      } else {
        acting.push(m);
      }
    });

    return { actingCredits: acting, varietyCredits: variety };
  }, [credits.cast]);

  // Deduplicate crew credits by movie ID, merging roles
  const mergedCrew = useMemo(() => {
    const map = new Map<string, TMDBMovie>();
    (credits.crew || []).forEach((item) => {
      const key = `${item.media_type}-${item.id}`;
      if (map.has(key)) {
        const existing = map.get(key)!;
        if (item.job && existing.job && !existing.job.includes(item.job)) {
          existing.job = `${existing.job}, ${item.job}`;
        }
      } else {
        map.set(key, { ...item });
      }
    });
    return Array.from(map.values());
  }, [credits.crew]);

  const hasActing = actingCredits.length > 0;
  const hasVariety = varietyCredits.length > 0;
  const hasCrew = mergedCrew.length > 0;

  const [activeTab, setActiveTab] = useState<"acting" | "variety" | "crew">(
    hasActing ? "acting" : hasVariety ? "variety" : "crew"
  );

  // Biography expansion
  const [bioExpanded, setBioExpanded] = useState(false);

  // Local filtering/sorting states
  const [searchQuery, setSearchQuery] = useState("");
  const [mediaFilter, setMediaFilter] = useState<"all" | "movie" | "tv">("all");
  const [sortBy, setSortBy] = useState<"date-desc" | "date-asc" | "rating" | "popularity">("popularity");

  // Determine active list
  const activeList = useMemo(() => {
    if (activeTab === "acting") return actingCredits;
    if (activeTab === "variety") return varietyCredits;
    return mergedCrew;
  }, [activeTab, actingCredits, varietyCredits, mergedCrew]);

  // Filter & Sort filmography
  const processedList = useMemo(() => {
    let result = [...activeList];

    // 1. Filter by search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (m) =>
          m.title.toLowerCase().includes(q) ||
          m.original_title?.toLowerCase().includes(q) ||
          m.character?.toLowerCase().includes(q) ||
          m.job?.toLowerCase().includes(q)
      );
    }

    // 2. Filter by media type
    if (mediaFilter !== "all") {
      result = result.filter((m) => m.media_type === mediaFilter);
    }

    // 3. Sort
    result.sort((a, b) => {
      if (sortBy === "popularity") {
        return (b.popularity || 0) - (a.popularity || 0);
      }
      if (sortBy === "rating") {
        return (b.vote_average || 0) - (a.vote_average || 0);
      }

      // Dates
      const dateA = a.release_date ? new Date(a.release_date).getTime() : 0;
      const dateB = b.release_date ? new Date(b.release_date).getTime() : 0;

      if (sortBy === "date-desc") {
        return dateB - dateA;
      }
      if (sortBy === "date-asc") {
        return dateA - dateB;
      }
      return 0;
    });

    return result;
  }, [activeList, searchQuery, mediaFilter, sortBy]);

  // General details
  const age = useMemo(() => {
    if (!person.birthday) return null;
    const birth = new Date(person.birthday);
    const end = person.deathday ? new Date(person.deathday) : new Date();
    let computedAge = end.getFullYear() - birth.getFullYear();
    const monthDiff = end.getMonth() - birth.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && end.getDate() < birth.getDate())) {
      computedAge--;
    }
    return computedAge;
  }, [person.birthday, person.deathday]);

  return (
    <div className="min-h-screen bg-background">
      <Header
        searchQuery={headerSearch}
        onSearchChange={setHeaderSearch}
        onLogClick={() => {}} // Handle log modal if needed
      />

      <main className="mx-auto max-w-[1200px] px-4 py-8">
        {/* ── Person Header Section ── */}
        <div className="flex flex-col md:flex-row gap-8 items-start mb-10 pb-8 border-b border-border/40">
          {/* Profile Photo */}
          <div className="relative h-72 w-48 flex-shrink-0 overflow-hidden rounded-lg bg-secondary border border-border/40 shadow-2xl mx-auto md:mx-0">
            {person.profile_path ? (
              <Image
                src={`https://image.tmdb.org/t/p/h632${person.profile_path}`}
                alt={person.name}
                fill
                className="object-cover"
                sizes="192px"
                priority
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-muted-foreground/60">
                <User className="h-16 w-16" />
              </div>
            )}
          </div>

          {/* Info Details */}
          <div className="flex-1 min-w-0">
            <h1 className="text-4xl md:text-5xl font-black text-white tracking-tight text-center md:text-left">
              {person.name}
            </h1>
            <p className="mt-2 text-sm font-semibold uppercase tracking-wider text-primary text-center md:text-left">
              {person.known_for_department}
            </p>

            {/* Born / Birthplace Info */}
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 justify-center md:justify-start text-sm text-[#9ab]">
              {person.birthday && (
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span>
                    Born: {person.birthday}{" "}
                    {age !== null && `(age ${age}${person.deathday ? ", deceased" : ""})`}
                  </span>
                </div>
              )}
              {person.place_of_birth && (
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span>Place of Birth: {person.place_of_birth}</span>
                </div>
              )}
            </div>

            {/* Biography */}
            {person.biography && (
              <div className="mt-6">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  Biography
                </h3>
                <p
                  className={`text-sm leading-relaxed text-foreground/90 transition-all ${
                    !bioExpanded ? "line-clamp-4" : ""
                  }`}
                >
                  {person.biography}
                </p>
                {person.biography.length > 280 && (
                  <button
                    onClick={() => setBioExpanded(!bioExpanded)}
                    className="mt-2 flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-primary transition-colors hover:text-accent"
                  >
                    {bioExpanded ? (
                      <>
                        Show Less <ChevronUp className="h-3 w-3" />
                      </>
                    ) : (
                      <>
                        Read More <ChevronDown className="h-3 w-3" />
                      </>
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── Tabs & Controls ── */}
        <div className="flex flex-col gap-6 mb-8">
          {/* Tab Selector */}
          <div className="flex border-b border-border/40">
            {hasActing && (
              <button
                onClick={() => setActiveTab("acting")}
                className={`px-6 py-3.5 text-xs font-bold uppercase tracking-widest border-b-2 transition-all ${
                  activeTab === "acting"
                    ? "border-primary text-white"
                    : "border-transparent text-muted-foreground hover:text-white"
                }`}
              >
                Acting ({actingCredits.length})
              </button>
            )}
            {hasVariety && (
              <button
                onClick={() => setActiveTab("variety")}
                className={`px-6 py-3.5 text-xs font-bold uppercase tracking-widest border-b-2 transition-all ${
                  activeTab === "variety"
                    ? "border-primary text-white"
                    : "border-transparent text-muted-foreground hover:text-white"
                }`}
              >
                Variety & Game Shows ({varietyCredits.length})
              </button>
            )}
            {hasCrew && (
              <button
                onClick={() => setActiveTab("crew")}
                className={`px-6 py-3.5 text-xs font-bold uppercase tracking-widest border-b-2 transition-all ${
                  activeTab === "crew"
                    ? "border-primary text-white"
                    : "border-transparent text-muted-foreground hover:text-white"
                }`}
              >
                Directing / Crew ({mergedCrew.length})
              </button>
            )}
          </div>

          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {/* Search Input */}
            <div className="relative flex-1 max-w-sm">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                <Search className="h-4 w-4 text-muted-foreground" />
              </span>
              <input
                type="text"
                placeholder="Filter by title, character, role..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-10 rounded border border-border/40 bg-card pl-9 pr-4 text-sm text-white placeholder:text-muted-foreground focus:border-primary focus:outline-none transition-all"
              />
            </div>

            {/* Select Options */}
            <div className="flex flex-wrap items-center gap-3">
              {/* Media Type Filter */}
              <div className="flex items-center gap-2 rounded border border-border/40 bg-card/50 px-3 py-1.5">
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                  Type:
                </span>
                <select
                  value={mediaFilter}
                  onChange={(e) => setMediaFilter(e.target.value as any)}
                  className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
                >
                  <option value="all" className="bg-background">
                    All
                  </option>
                  <option value="movie" className="bg-background">
                    Movies
                  </option>
                  <option value="tv" className="bg-background">
                    TV Series
                  </option>
                </select>
              </div>

              {/* Sort Dropdown */}
              <div className="flex items-center gap-2 rounded border border-border/40 bg-card/50 px-3 py-1.5">
                <ArrowUpDown className="h-3 w-3 text-muted-foreground" />
                <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                  Sort:
                </span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
                >
                  <option value="popularity" className="bg-background">
                    Popularity
                  </option>
                  <option value="rating" className="bg-background">
                    Highest Rating
                  </option>
                  <option value="date-desc" className="bg-background">
                    Newest Date
                  </option>
                  <option value="date-asc" className="bg-background">
                    Oldest Date
                  </option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* ── Filmography Grid ── */}
        {processedList.length > 0 ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {processedList.map((movie, index) => (
              <PersonMovieCard
                key={`${movie.media_type}-${movie.id}-${index}-${movie.character || movie.job || ""}`}
                movie={movie}
                isActingTab={activeTab === "acting" || activeTab === "variety"}
              />
            ))}
          </div>
        ) : (
          <div className="py-20 text-center text-muted-foreground border border-dashed border-border/40 rounded-lg">
            No filmography entries match the selected filters.
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

// ─── PersonMovieCard component (highly customized for cast/crew context) ───
function PersonMovieCard({
  movie,
  isActingTab,
}: {
  movie: TMDBMovie;
  isActingTab: boolean;
}) {
  const posterUrl = getPosterUrl(movie.poster_path, "w342");
  const year = getYear(movie.release_date);
  const isTV = movie.media_type === "tv";
  const href = isTV ? `/tv/${movie.id}` : `/movie/${movie.id}`;

  const tmdbRating = movie.vote_average ? movie.vote_average.toFixed(1) : "0.0";

  // Load OMDB Ratings on hover/render
  const [omdbRatings, setOmdbRatings] = useState<{
    imdb?: string;
    rottenTomatoes?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const loadOmdb = async () => {
      const y = getYear(movie.release_date);
      const data = await getOmdbData(
        movie.id,
        movie.title,
        y,
        movie.media_type ?? "movie",
        tmdbRating
      );
      if (active && data) {
        setOmdbRatings(parseOMDBRatings(data));
      }
    };
    loadOmdb();
    return () => {
      active = false;
    };
  }, [movie, tmdbRating]);

  return (
    <div className="flex flex-col h-full group/card">
      {/* Poster wrapper */}
      <Link href={href} className="relative aspect-[2/3] overflow-hidden rounded-md border border-transparent bg-card transition-all duration-200 group-hover/card:border-primary group-hover/card:shadow-lg group-hover/card:shadow-primary/10">
        <Image
          src={posterUrl}
          alt={movie.title}
          fill
          className="object-cover transition-transform duration-300 group-hover/card:scale-105"
          sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, 16vw"
        />

        {/* Media Tag */}
        {isTV ? (
          <div className="absolute left-2 top-2 flex items-center gap-0.5 rounded bg-indigo-300/90 px-1.5 py-0.5 backdrop-blur-sm select-none">
            <Tv className="h-2.5 w-2.5 text-white" />
            <span className="text-[9px] font-bold text-white uppercase">TV</span>
          </div>
        ) : (
          <div className="absolute left-2 top-2 flex items-center gap-0.5 rounded bg-primary/95 px-1.5 py-0.5 backdrop-blur-sm select-none">
            <Film className="h-2.5 w-2.5 text-white" />
            <span className="text-[9px] font-bold text-white uppercase">Movie</span>
          </div>
        )}

        {/* Rating overlay badge */}
        {parseFloat(tmdbRating) > 0 && (
          <div className="absolute right-2 top-2 flex items-center gap-0.5 rounded bg-black/75 px-1.5 py-0.5 backdrop-blur-sm select-none">
            <Star className="h-2.5 w-2.5 fill-accent text-accent" />
            <span className="text-[9px] font-extrabold text-white">
              {tmdbRating}
            </span>
          </div>
        )}
      </Link>

      {/* Meta Text details */}
      <div className="mt-3 flex-1 flex flex-col justify-between min-w-0">
        <div>
          {/* Film Title */}
          <Link
            href={href}
            className="text-sm font-bold text-white transition-colors hover:text-primary line-clamp-2 leading-tight"
          >
            {movie.title}
          </Link>

          {/* Character or Crew Role */}
          {isActingTab ? (
            movie.character ? (
              <p className="text-xs text-muted-foreground/80 italic mt-1 line-clamp-2 leading-snug">
                as <span className="text-[#9ab] not-italic">{movie.character}</span>
              </p>
            ) : null
          ) : movie.job ? (
            <p className="text-xs text-muted-foreground/80 font-medium mt-1 line-clamp-2">
              {movie.job}
            </p>
          ) : null}
        </div>

        {/* Year and secondary scores */}
        <div className="mt-2 flex items-center gap-2.5 text-[11px] text-muted-foreground select-none">
          {year && <span className="font-semibold">{year}</span>}
          {omdbRatings?.imdb && (
            <span className="flex items-center gap-0.5 text-white" title="IMDb Score">
              <span className="bg-[#f5c518] text-black font-extrabold px-0.5 py-px rounded-[2px] text-[8px] leading-none tracking-tighter scale-90">
                IMDb
              </span>
              {omdbRatings.imdb}
            </span>
          )}
          {omdbRatings?.rottenTomatoes && (
            <span className="flex items-center gap-0.5 text-white" title="Rotten Tomatoes">
              <span>🍅</span>
              {omdbRatings.rottenTomatoes}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
