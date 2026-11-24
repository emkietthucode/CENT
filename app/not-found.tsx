import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <p className="text-sm font-bold uppercase tracking-widest text-primary">404</p>
      <h1 className="text-3xl font-black">Page not found</h1>
      <p className="max-w-md text-muted-foreground">
        This title or page does not exist, or it is no longer available.
      </p>
      <Link href="/" className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">
        Back to home
      </Link>
    </main>
  );
}
