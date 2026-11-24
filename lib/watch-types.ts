export interface WatchEpisode {
  name: string;
  slug: string;
  embed: string | null;
  video: string | null;
}

export interface WatchServer {
  name: string;
  episodes: WatchEpisode[];
}
