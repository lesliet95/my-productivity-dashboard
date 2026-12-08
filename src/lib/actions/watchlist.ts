"use server";

import { getData, setData } from "./userData";
import { lookupStreaming, searchTmdb, streamingEnabled, TmdbError, type StreamingProvider, type TitleSuggestion } from "@/lib/streaming";

export type WatchType = "tv" | "movie";
export type WatchStatus = "watching" | "want" | "watched";

export interface WatchItem {
  id: string;
  title: string;
  type: WatchType;
  status: WatchStatus;
  addedAt: string;
  finishedAt?: string;
  rating?: number; // 1–5
  spotlight?: boolean; // especially interested — highlighted and listed first
  abandoned?: boolean; // gave up on it partway
  abandonedAt?: string;
  notes?: string;
  platform?: string;
  // Auto-detected streaming info (TMDB)
  tmdbId?: number;
  year?: string;
  providers?: StreamingProvider[];
  providersCheckedAt?: string;
  poster?: string | null; // null = checked, TMDB has none
  watchLink?: string;
}

export type WatchlistData = {
  items: WatchItem[];
};

const KEY = "watchlist_v1";
const PATH = "/watchlist";
const FALLBACK: WatchlistData = { items: [] };

export async function getWatchlist(): Promise<WatchlistData> {
  return getData<WatchlistData>(KEY, FALLBACK);
}

export type StreamingResult = { items: WatchItem[]; error?: string };

async function withStreaming(item: WatchItem, refresh = false): Promise<WatchItem> {
  const found = await lookupStreaming(item.title, item.type, refresh ? item.tmdbId : undefined);
  const now = new Date().toISOString();
  // No TMDB match: mark as checked so the card says "Not on streaming" instead of retrying forever.
  if (!found) return { ...item, providers: [], providersCheckedAt: now, poster: item.poster ?? null };
  return {
    ...item,
    tmdbId: found.tmdbId,
    year: found.year ?? item.year,
    poster: found.poster,
    watchLink: found.watchLink,
    providers: found.providers,
    providersCheckedAt: now,
  };
}

/** Saves a new title, then auto-detects where it streams. */
export async function addWatchItem(item: WatchItem): Promise<StreamingResult> {
  const current = await getWatchlist();
  if (!current.items.some((i) => i.id === item.id)) {
    await setData(KEY, { items: [...current.items, item] }, PATH);
  }
  // Already looked up (e.g. restored with Undo): nothing more to do.
  if (!streamingEnabled() || item.providersCheckedAt) return { items: [item] };
  // A suggestion picked from the dropdown carries its TMDB id; otherwise search by title.
  return refreshStreaming({ ids: [item.id], research: !item.tmdbId });
}

/**
 * Re-checks streaming platforms for the given titles (or all titles of a type when ids is omitted).
 * research=true ignores the saved TMDB match and searches by title again.
 */
export async function refreshStreaming(opts: { ids?: string[]; type?: WatchType; research?: boolean }): Promise<StreamingResult> {
  if (!streamingEnabled()) return { items: [], error: "TMDB_API_KEY isn't set on this deployment." };
  const current = await getWatchlist();
  const targets = current.items.filter((i) =>
    opts.ids ? opts.ids.includes(i.id) : !opts.type || i.type === opts.type);

  // Look up a few at a time to stay well under TMDB's rate limit.
  const updated: WatchItem[] = [];
  let error: string | undefined;
  for (let n = 0; n < targets.length && !error; n += 5) {
    const batch = await Promise.all(targets.slice(n, n + 5).map(async (i) => {
      try {
        return await withStreaming(opts.research ? { ...i, tmdbId: undefined } : i, !opts.research);
      } catch (e) {
        error = e instanceof TmdbError ? e.message : "Streaming lookup failed.";
        if (!(e instanceof TmdbError)) console.error("[tmdb] lookup failed", i.title, e);
        return null;
      }
    }));
    for (const u of batch) if (u) updated.push(u);
  }
  if (!updated.length) return { items: [], error };

  const byId = new Map(updated.map((i) => [i.id, i]));
  // Re-read so edits made while the lookups ran aren't lost.
  const latest = await getWatchlist();
  const merged = latest.items.map((i) => {
    const u = byId.get(i.id);
    return u ? {
      ...i, tmdbId: u.tmdbId ?? i.tmdbId, year: u.year, poster: u.poster, watchLink: u.watchLink,
      providers: u.providers, providersCheckedAt: u.providersCheckedAt,
    } : i;
  });
  await setData(KEY, { items: merged }, PATH);
  return { items: merged.filter((i) => byId.has(i.id)), error };
}

/** Title suggestions for the add box (empty when TMDB isn't configured or fails). */
export async function suggestTitles(query: string, type: WatchType): Promise<TitleSuggestion[]> {
  if (!streamingEnabled() || query.trim().length < 2) return [];
  try {
    return await searchTmdb(query.trim(), type);
  } catch {
    return [];
  }
}

export async function updateWatchItem(
  id: string,
  patch: Partial<Omit<WatchItem, "id" | "addedAt">>,
): Promise<void> {
  const current = await getWatchlist();
  await setData(
    KEY,
    { items: current.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) },
    PATH,
  );
}

export async function deleteWatchItem(id: string): Promise<void> {
  const current = await getWatchlist();
  await setData(KEY, { items: current.items.filter((i) => i.id !== id) }, PATH);
}
