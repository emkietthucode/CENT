import "server-only";

const OMDB_KEYS = [
  process.env.OMDB_API_KEY,
  process.env.OMDB_API_KEY_2ND,
  process.env.OMDB_API_KEY_3RD,
].filter((key): key is string => !!key);

// How long a key that ran out of requests is skipped before it is tried again.
const EXHAUSTED_COOLDOWN_MS = 60 * 60 * 1000;
const exhaustedUntil = new Map<string, number>();

/**
 * Calls OMDb with the first key that still has requests left. Returns null when no
 * key is usable or the request fails. Key values are never logged, only their position.
 */
export async function fetchOmdb<T extends { Error?: string }>(params: Record<string, string>): Promise<T | null> {
  if (OMDB_KEYS.length === 0) {
    console.warn("[omdb] OMDB_API_KEY is not set; skipping OMDb");
    return null;
  }

  for (const [index, key] of OMDB_KEYS.entries()) {
    if ((exhaustedUntil.get(key) ?? 0) > Date.now()) continue;

    const query = new URLSearchParams({ apikey: key, ...params });
    let res: Response;
    try {
      res = await fetch(`https://www.omdbapi.com/?${query.toString()}`, { next: { revalidate: 86400 } });
    } catch {
      console.error("[omdb] Request failed");
      return null;
    }

    const body: T | null = await res.json().catch(() => null);
    if (res.status === 401 || /limit/i.test(body?.Error ?? "")) {
      exhaustedUntil.set(key, Date.now() + EXHAUSTED_COOLDOWN_MS);
      console.warn(`[omdb] Key #${index + 1} was rejected or is out of requests`);
      continue;
    }
    return res.ok ? body : null;
  }
  return null;
}
