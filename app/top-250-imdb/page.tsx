import type { Metadata } from "next";
import { getTopIMDBMovies } from "@/lib/top-imdb-data";
import Top250IMDBPage from "./top-250-imdb-client";

export const metadata: Metadata = {
  title: "Top 250 IMDb",
};

export default function Page() {
  return <Top250IMDBPage movies={getTopIMDBMovies()} />;
}
