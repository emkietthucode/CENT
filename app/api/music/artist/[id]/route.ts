import { NextResponse } from "next/server";
import { getFollowedArtistById, deleteFollowArtist, isUuid } from "@/lib/music-server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      return NextResponse.json(
        { success: false, error: "Invalid artist ID" },
        { status: 400 }
      );
    }

    const artist = await getFollowedArtistById(id);
    if (!artist) {
      return NextResponse.json(
        { success: false, error: "Artist not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, data: artist });
  } catch (error) {
    console.error("[Music artist GET]", error);
    return NextResponse.json(
      { success: false, error: "Unable to load artist" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      return NextResponse.json(
        { success: false, error: "Invalid artist ID" },
        { status: 400 }
      );
    }

    const success = await deleteFollowArtist(id);
    return NextResponse.json({ success });
  } catch (error) {
    console.error("[Music artist DELETE]", error);
    return NextResponse.json(
      { success: false, error: "Unable to delete artist" },
      { status: 500 }
    );
  }
}
