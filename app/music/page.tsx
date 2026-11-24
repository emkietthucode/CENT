import { getFollowedArtists } from "@/lib/music-server";
import { MusicClient } from "@/components/music-client";
import { MusicHeader } from "@/components/music-header";
import { Footer } from "@/components/footer";
import type { MusicArtist } from "@/types";

export const revalidate = 0; // Dynamic server fetching

export default async function MusicPage() {
  let initialArtists: MusicArtist[] = [];
  let initialLoadError: string | undefined;

  try {
    initialArtists = await getFollowedArtists();
  } catch {
    initialLoadError = "Unable to load your music library. Please try again.";
  }

  return (
    <div className="cinematic-shell min-h-screen bg-background flex flex-col">
      <MusicHeader />
      <main className="mx-auto w-full max-w-[1440px] px-4 md:px-8 py-8 flex-1">
        <MusicClient
          initialArtists={initialArtists}
          initialLoadError={initialLoadError}
        />
      </main>
      <Footer />
    </div>
  );
}
