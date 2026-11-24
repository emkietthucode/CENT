import { getPlaylistTracks } from "@/lib/music-server";
import { MusicHeader } from "@/components/music-header";
import { Footer } from "@/components/footer";
import { PlaylistsClient } from "./playlists-client";
import type { MusicArtistType, MusicPlaylistTrack } from "@/types";

export const revalidate = 0;

export default async function MusicPlaylistsPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const params = await searchParams;
  const rawType = params.type?.trim().toUpperCase();
  const initialType: MusicArtistType =
    rawType && ["KPOP", "USUK", "VPOP", "RAP", "JPOP"].includes(rawType)
      ? (rawType as MusicArtistType)
      : "VPOP";

  let initialTracks: MusicPlaylistTrack[] = [];
  try {
    initialTracks = await getPlaylistTracks();
  } catch {
    initialTracks = [];
  }

  return (
    <div className="cinematic-shell min-h-screen bg-background flex flex-col">
      <MusicHeader />
      <main className="mx-auto w-full max-w-[1440px] px-4 md:px-8 py-8 flex-1">
        <PlaylistsClient initialTracks={initialTracks} initialType={initialType} />
      </main>
      <Footer />
    </div>
  );
}
