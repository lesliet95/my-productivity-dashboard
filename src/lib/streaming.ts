export interface StreamingProvider {
  name: string;
  logo: string; // full image URL
}

export interface StreamingLookup {
  tmdbId: number;
  year?: string;
  providers: StreamingProvider[];
}

const API = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p/w92";
const REGION = process.env.TMDB_REGION || "US";

type TmdbProvider = { provider_id: number; provider_name: string; logo_path: string; display_priority?: number };
type TmdbRegion = { flatrate?: TmdbProvider[]; free?: TmdbProvider[]; ads?: TmdbProvider[] };

export function streamingEnabled(): boolean {
  return !!process.env.TMDB_API_KEY;
}

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T | null> {
  const key = process.env.TMDB_API_KEY;
  if (!key) return null;
  // Accept either a v4 "API Read Access Token" (long JWT) or a v3 "API Key".
  const isToken = key.length > 60;
  const url = new URL(API + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  if (!isToken) url.searchParams.set("api_key", key);
  try {
    const res = await fetch(url, {
      headers: isToken ? { Authorization: `Bearer ${key}`, accept: "application/json" } : { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/** Find a title on TMDB and return where it streams (subscription, free or with ads) in REGION. */
export async function lookupStreaming(title: string, type: "tv" | "movie", tmdbId?: number): Promise<StreamingLookup | null> {
  let id = tmdbId;
  let year: string | undefined;
  if (!id) {
    const search = await tmdb<{ results: { id: number; first_air_date?: string; release_date?: string }[] }>(
      `/search/${type}`, { query: title, include_adult: "false" },
    );
    const hit = search?.results?.[0];
    if (!hit) return null;
    id = hit.id;
    year = (hit.first_air_date || hit.release_date || "").slice(0, 4) || undefined;
  }

  const data = await tmdb<{ results: Record<string, TmdbRegion> }>(`/${type}/${id}/watch/providers`);
  if (!data) return null;
  const region = data.results?.[REGION] ?? {};
  const seen = new Set<number>();
  const providers: StreamingProvider[] = [];
  for (const p of [...(region.flatrate ?? []), ...(region.free ?? []), ...(region.ads ?? [])]
    .sort((a, b) => (a.display_priority ?? 99) - (b.display_priority ?? 99))) {
    if (seen.has(p.provider_id)) continue;
    seen.add(p.provider_id);
    providers.push({ name: p.provider_name, logo: IMG + p.logo_path });
  }
  return { tmdbId: id, year, providers };
}
