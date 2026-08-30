import { notFound } from "next/navigation";
import { getFollowedArtistById } from "@/lib/music-server";
import { ArtistDetailClient } from "./artist-detail-client";
import { MusicHeader } from "@/components/music-header";
import { Footer } from "@/components/footer";

export const revalidate = 0;

export default async function ArtistDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const artist = await getFollowedArtistById(id);

  if (!artist) {
    notFound();
  }

  return (
    <div className="cinematic-shell min-h-screen bg-background flex flex-col">
      <MusicHeader />
      <main className="cinematic-container py-8 flex-1">
        <ArtistDetailClient artist={artist} />
      </main>
      <Footer />
    </div>
  );
}
