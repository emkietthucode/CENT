"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <h1 className="text-3xl font-black">Something went wrong</h1>
      <p className="max-w-md text-muted-foreground">
        A data source may be temporarily unavailable. Please try again.
      </p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground"
        >
          Try again
        </button>
        <Link href="/" className="rounded-lg border border-border px-4 py-2 text-sm font-bold">
          Back to home
        </Link>
      </div>
    </main>
  );
}
