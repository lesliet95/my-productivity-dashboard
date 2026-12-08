export interface StreamingProvider {
  name: string;
  logo: string; // full image URL
}

export interface StreamingLookup {
  tmdbId: number;
  year?: string;
  poster: string | null; // full image URL
  watchLink?: string;    // TMDB "where to watch" page for the region
  providers: StreamingProvider[];
}

export interface TitleSuggestion {
  tmdbId: number;
  title: string;
  year?: string;
  poster: string | null;
}

const API = "https://api.themoviedb.org/3";
const IMG = "https://image.tmdb.org/t/p/w92";
const POSTER = "https://image.tmdb.org/t/p/w185";
const REGION = process.env.TMDB_REGION || "US";

type TmdbProvider = { provider_id: number; provider_name: string; logo_path: string; display_priority?: number };
type TmdbRegion = { flatrate?: TmdbProvider[]; free?: TmdbProvider[]; ads?: TmdbProvider[] };

export class TmdbError extends Error {}

function apiKey(): string {
  // Tolerate stray whitespace or quotes pasted into the Vercel env var.
  // Also drop a pasted "Bearer " prefix or "TMDB_API_KEY=" and any spaces/line breaks (real keys have none).
  return (process.env.TMDB_API_KEY ?? "")
    .trim()
    .replace(/^TMDB_API_KEY\s*=\s*/i, "")
    .replace(/^["']+|["']+$/g, "")
    .replace(/^bearer\s+/i, "")
    .replace(/\s+/g, "");
}

export function streamingEnabled(): boolean {
  return apiKey().length > 0;
}

async function tmdb<T>(path: string, params: Record<string, string> = {}): Promise<T | null> {
  const key = apiKey();
  if (!key) throw new TmdbError("TMDB_API_KEY isn't set on this deployment.");
  // Accept either a v4 "API Read Access Token" (a long JWT starting with eyJ) or a v3 "API Key".
  const looksLikeToken = key.startsWith("eyJ") || key.length > 60;
  const attempt = async (asToken: boolean) => {
    const url = new URL(API + path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    if (!asToken) url.searchParams.set("api_key", key);
    return fetch(url, {
      headers: asToken ? { Authorization: `Bearer ${key}`, accept: "application/json" } : { accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  };
  let res: Response;
  try {
    res = await attempt(looksLikeToken);
    if (res.status === 401) res = await attempt(!looksLikeToken);
  } catch (e) {
    console.error("[tmdb] request failed", path, e);
    throw new TmdbError("Couldn't reach TMDB.");
  }
  if (res.status === 401) {
    console.error("[tmdb] 401 unauthorized", path, await res.text().catch(() => ""));
    // Describe the key's shape (never its value) so a wrong paste is easy to spot.
    const shape = looksLikeToken
      ? `a ${key.length}-character read access token`
      : `a ${key.length}-character API key (a v3 key is 32 letters and numbers)`;
    throw new TmdbError(`TMDB rejected the API key. Vercel has ${shape}. Check TMDB_API_KEY in Vercel.`);
  }
  if (res.status === 404) return null;
  if (!res.ok) {
    console.error("[tmdb] HTTP", res.status, path);
    throw new TmdbError(`TMDB returned an error (${res.status}).`);
  }
  return (await res.json()) as T;
}

type TmdbHit = { id: number; name?: string; title?: string; first_air_date?: string; release_date?: string; poster_path?: string | null; popularity?: number };

const yearOf = (h: TmdbHit) => (h.first_air_date || h.release_date || "").slice(0, 4) || undefined;
const posterOf = (h: { poster_path?: string | null }) => (h.poster_path ? POSTER + h.poster_path : null);

/** Title suggestions for the add box. */
export async function searchTmdb(query: string, type: "tv" | "movie"): Promise<TitleSuggestion[]> {
  const search = await tmdb<{ results: TmdbHit[] }>(`/search/${type}`, { query, include_adult: "false" });
  return (search?.results ?? []).slice(0, 6).map((h) => ({
    tmdbId: h.id, title: h.name || h.title || query, year: yearOf(h), poster: posterOf(h),
  }));
}

/** Find a title on TMDB (or use a known id) and return its poster and where it streams in REGION. */
export async function lookupStreaming(title: string, type: "tv" | "movie", tmdbId?: number): Promise<StreamingLookup | null> {
  let id = tmdbId;
  let year: string | undefined;
  let poster: string | null = null;
  if (!id) {
    const search = await tmdb<{ results: TmdbHit[] }>(`/search/${type}`, { query: title, include_adult: "false" });
    const hit = search?.results?.[0];
    if (!hit) return null;
    id = hit.id;
    year = yearOf(hit);
    poster = posterOf(hit);
  } else {
    const details = await tmdb<TmdbHit>(`/${type}/${id}`);
    if (details) { year = yearOf(details); poster = posterOf(details); }
  }

  const data = await tmdb<{ results: Record<string, TmdbRegion & { link?: string }> }>(`/${type}/${id}/watch/providers`);
  const region = data?.results?.[REGION] ?? {};
  const seen = new Set<number>();
  const providers: StreamingProvider[] = [];
  for (const p of [...(region.flatrate ?? []), ...(region.free ?? []), ...(region.ads ?? [])]
    .sort((a, b) => (a.display_priority ?? 99) - (b.display_priority ?? 99))) {
    if (seen.has(p.provider_id)) continue;
    seen.add(p.provider_id);
    providers.push({ name: p.provider_name, logo: IMG + p.logo_path });
  }
  return { tmdbId: id, year, poster, watchLink: region.link, providers };
}
