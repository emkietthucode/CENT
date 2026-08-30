import { getFollowedArtists } from "@/lib/music-server";
import { MusicClient } from "@/components/music-client";
import { MusicHeader } from "@/components/music-header";
import { Footer } from "@/components/footer";

export const revalidate = 0; // Dynamic server fetching

export default async function MusicPage() {
  let initialArtists: any[] = [];
  let initialLoadError: string | undefined;

  try {
    initialArtists = await getFollowedArtists();
  } catch {
    initialLoadError = "Unable to load your music library. Please try again.";
  }

  return (
    <div className="cinematic-shell min-h-screen bg-background flex flex-col">
      <MusicHeader />
      <main className="cinematic-container py-8 flex-1">
        <MusicClient
          initialArtists={initialArtists}
          initialLoadError={initialLoadError}
        />
      </main>
      <Footer />
    </div>
  );
}
