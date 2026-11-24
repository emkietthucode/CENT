import type { Metadata } from "next";
import DiaryPage from "./diary-client";

export const metadata: Metadata = {
  title: "Diary",
};

export default function Page() {
  return <DiaryPage />;
}
