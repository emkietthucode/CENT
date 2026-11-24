import type { Metadata } from "next";
import WatchlistPage from "./watchlist-client";

export const metadata: Metadata = {
  title: "Watchlist",
};

export default function Page() {
  return <WatchlistPage />;
}
