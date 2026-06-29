import { notFound } from "next/navigation";
import { fetchPersonDetails, fetchPersonCredits } from "@/lib/tmdb";
import PersonClient from "./person-client";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function PersonPage({ params }: PageProps) {
  const { id } = await params;

  let person: any;
  let credits: any;
  try {
    person = await fetchPersonDetails(id);
    credits = await fetchPersonCredits(id);
  } catch (err) {
    console.error("Error loading person details/credits:", err);
    notFound();
  }

  return (
    <PersonClient person={person} credits={credits} />
  );
}
