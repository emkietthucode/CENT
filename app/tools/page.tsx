import type { Metadata } from "next";
import ToolsPage from "./tools-client";

export const metadata: Metadata = {
  title: "Tools",
};

export default function Page() {
  return <ToolsPage />;
}
