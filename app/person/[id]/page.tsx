import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fetchPersonDetails, fetchPersonCredits } from "@/lib/tmdb";
import PersonClient from "./person-client";

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;

  try {
    const person = await fetchPersonDetails(id);
    return {
      title: person.name,
    };
  } catch {
    return {
      title: "Person",
    };
  }
}

export default async function PersonPage({ params }: PageProps) {
  const { id } = await params;

  let person: Awaited<ReturnType<typeof fetchPersonDetails>>;
  let credits: Awaited<ReturnType<typeof fetchPersonCredits>>;
  try {
    [person, credits] = await Promise.all([fetchPersonDetails(id), fetchPersonCredits(id)]);
  } catch (err) {
    console.error("Error loading person details/credits:", err);
    notFound();
  }

  return (
    <PersonClient person={person} credits={credits} />
  );
}
