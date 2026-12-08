"use server";

import { getData, setData } from "./userData";
import { lookupStreaming, streamingEnabled, type StreamingProvider } from "@/lib/streaming";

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
  notes?: string;
  platform?: string;
  season?: number; // TV progress
  episode?: number;
  // Auto-detected streaming info (TMDB)
  tmdbId?: number;
  year?: string;
  providers?: StreamingProvider[];
  providersCheckedAt?: string;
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

async function withStreaming(item: WatchItem, refresh = false): Promise<WatchItem> {
  if (!streamingEnabled()) return item;
  const found = await lookupStreaming(item.title, item.type, refresh ? item.tmdbId : undefined);
  if (!found) return item;
  return {
    ...item,
    tmdbId: found.tmdbId,
    year: found.year ?? item.year,
    providers: found.providers,
    providersCheckedAt: new Date().toISOString(),
  };
}

/** Saves a new title, then auto-detects where it streams. Returns the saved item. */
export async function addWatchItem(item: WatchItem): Promise<WatchItem> {
  const current = await getWatchlist();
  if (!current.items.some((i) => i.id === item.id)) {
    await setData(KEY, { items: [...current.items, item] }, PATH);
  }
  if (!streamingEnabled()) return item;
  const [updated] = await refreshStreaming({ ids: [item.id], research: true });
  return updated ?? item;
}

/**
 * Re-checks streaming platforms for the given titles (or all titles of a type when ids is omitted).
 * A title whose name changed is searched again from scratch. Returns the updated items.
 */
export async function refreshStreaming(opts: { ids?: string[]; type?: WatchType; research?: boolean }): Promise<WatchItem[]> {
  if (!streamingEnabled()) return [];
  const current = await getWatchlist();
  const targets = current.items.filter((i) =>
    opts.ids ? opts.ids.includes(i.id) : !opts.type || i.type === opts.type);
  // Look up a few at a time to stay well under TMDB's rate limit.
  const updated: WatchItem[] = [];
  for (let n = 0; n < targets.length; n += 5) {
    updated.push(...await Promise.all(targets.slice(n, n + 5).map((i) =>
      withStreaming(opts.research ? { ...i, tmdbId: undefined } : i, !opts.research))));
  }
  const byId = new Map(updated.map((i) => [i.id, i]));
  // Re-read so edits made while the lookups ran aren't lost.
  const latest = await getWatchlist();
  const merged = latest.items.map((i) => {
    const u = byId.get(i.id);
    return u ? { ...i, tmdbId: u.tmdbId ?? i.tmdbId, year: u.year, providers: u.providers, providersCheckedAt: u.providersCheckedAt } : i;
  });
  await setData(KEY, { items: merged }, PATH);
  return merged.filter((i) => byId.has(i.id));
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
