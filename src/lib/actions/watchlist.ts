"use server";

import { getData, setData } from "./userData";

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

export async function addWatchItem(item: WatchItem): Promise<void> {
  const current = await getWatchlist();
  if (current.items.some((i) => i.id === item.id)) return;
  await setData(KEY, { items: [...current.items, item] }, PATH);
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
