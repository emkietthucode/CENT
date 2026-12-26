import { NextResponse } from "next/server";
import {
  getFollowedArtistById,
  deleteFollowArtist,
  hideArtistRelease,
  unhideArtistRelease,
  isUuid,
} from "@/lib/music-server";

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

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!isUuid(id)) {
      return NextResponse.json({ success: false, error: "Invalid artist ID" }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ success: false, error: "Invalid request body" }, { status: 400 });
    }

    if (body.action === "hide_release") {
      if (!isUuid(body.releaseId)) {
        return NextResponse.json({ success: false, error: "Invalid release ID" }, { status: 400 });
      }
      const result = await hideArtistRelease(id, body.releaseId);
      if (!result.success) {
        return NextResponse.json({ success: false, error: result.error || "Unable to hide release" }, { status: result.status ?? 500 });
      }
      const updated = await getFollowedArtistById(id);
      return NextResponse.json({ success: true, data: updated, hiddenTitle: result.hiddenTitle });
    }

    if (body.action === "unhide_release") {
      const title = typeof body.title === "string" ? body.title.trim() : "";
      if (!title || title.length > 300) {
        return NextResponse.json({ success: false, error: "Invalid release title" }, { status: 400 });
      }
      const result = await unhideArtistRelease(id, title);
      if (!result.success) {
        return NextResponse.json({ success: false, error: result.error || "Unable to unhide release" }, { status: result.status ?? 500 });
      }
      const updated = await getFollowedArtistById(id);
      return NextResponse.json({ success: true, data: updated });
    }

    return NextResponse.json({ success: false, error: "Unsupported action" }, { status: 400 });
  } catch (error) {
    console.error("[Music artist PATCH]", error);
    return NextResponse.json({ success: false, error: "Unable to update artist releases" }, { status: 500 });
  }
}
