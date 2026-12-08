"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useToast } from "@/components/ToastProvider";
import {
  addWatchItem, updateWatchItem, deleteWatchItem, refreshStreaming,
  type WatchItem, type WatchlistData, type WatchStatus, type WatchType, type StreamingResult,
} from "@/lib/actions/watchlist";
import {
  Tv, Film, Plus, Trash2, Play, Check, Bookmark, Star, ChevronDown, ChevronUp, Search, X,
  RefreshCw, Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PopcornBucket, Kernel } from "@/components/cinema/Popcorn";

// ── Constants ──────────────────────────────────────────────────────────────────

const STATUSES: { key: WatchStatus; label: string; kicker: string; emoji: string; empty: string; icon: typeof Play }[] = [
  { key: "watching", label: "Currently watching", kicker: "Now showing",    emoji: "🎬", empty: "The screen is dark. What's playing?", icon: Play },
  { key: "want",     label: "Want to watch",      kicker: "Coming soon",    emoji: "🎟️", empty: "No tickets yet. Add something to look forward to.", icon: Bookmark },
  { key: "watched",  label: "Watched",            kicker: "Credits rolled", emoji: "🍿", empty: "Nothing finished yet.", icon: Check },
];

const STATUS_ACCENT: Record<WatchStatus, string> = {
  watching: "#ff6b7d", // marquee red
  want:     "#f5c84c", // butter gold
  watched:  "#8fdcaa", // mint
};

const TYPE_LABEL: Record<WatchType, { plural: string; singular: string; icon: typeof Tv }> = {
  tv:    { plural: "TV Shows", singular: "show",  icon: Tv },
  movie: { plural: "Movies",   singular: "movie", icon: Film },
};

function sortItems(items: WatchItem[], status: WatchStatus) {
  return [...items].sort((a, b) => {
    if (status === "watched") return (b.finishedAt ?? b.addedAt).localeCompare(a.finishedAt ?? a.addedAt);
    return b.addedAt.localeCompare(a.addedAt);
  });
}

// ── Star rating ───────────────────────────────────────────────────────────────

function StarRating({ value, onChange }: { value?: number; onChange: (v: number | undefined) => void }) {
  return (
    <div className="flex items-center gap-0.5" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" title={`${n} star${n > 1 ? "s" : ""}`}
          onClick={() => onChange(value === n ? undefined : n)}
          className="p-0.5 transition-transform hover:scale-110">
          <Star size={14}
            className={cn((value ?? 0) >= n ? "fill-[#f5c84c] text-[#f5c84c]" : "text-[#d3c2ab]/40")} />
        </button>
      ))}
    </div>
  );
}

// ── Streaming platform logos ──────────────────────────────────────────────────

function ProviderLogos({ item, detecting }: { item: WatchItem; detecting: boolean }) {
  if (detecting) {
    return (
      <span className="flex items-center gap-1 text-xs cinema-muted">
        <Loader2 size={11} className="animate-spin" /> Finding where to watch…
      </span>
    );
  }
  const providers = item.providers ?? [];
  if (!providers.length) {
    return item.providersCheckedAt ? <span className="text-xs cinema-muted italic">Not on streaming</span> : null;
  }
  const shown = providers.slice(0, 3);
  const extra = providers.slice(3);
  return (
    <span className="flex items-center gap-1">
      {shown.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={p.name} src={p.logo} alt={p.name} title={p.name}
          className="w-6 h-6 rounded-md shadow ring-1 ring-[#f5c84c]/30 object-cover" />
      ))}
      {extra.length > 0 && (
        <span className="text-[10px] font-semibold cinema-muted" title={extra.map((p) => p.name).join(", ")}>+{extra.length}</span>
      )}
    </span>
  );
}

// ── Item card ─────────────────────────────────────────────────────────────────

function WatchCard({ item, detecting, streaming, onUpdate, onMove, onDelete, onRedetect }: {
  item: WatchItem;
  detecting: boolean;
  streaming: boolean;
  onRedetect: (id: string) => void;
  onUpdate: (id: string, patch: Partial<WatchItem>, msg?: string) => void;
  onMove: (id: string, status: WatchStatus) => void;
  onDelete: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [platform, setPlatform] = useState(item.platform ?? "");
  const [notes, setNotes] = useState(item.notes ?? "");

  function saveDetails() {
    const t = title.trim();
    if (!t) return;
    onUpdate(item.id, { title: t, platform: platform.trim() || undefined, notes: notes.trim() || undefined }, "Saved ✓");
    setOpen(false);
  }

  const moves = STATUSES.filter((s) => s.key !== item.status);

  return (
    <li className="cinema-card pr-3 py-2.5">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-semibold leading-snug break-words text-[#f8efe0]">
            {item.title}
            {item.year && <span className="font-normal cinema-muted"> ({item.year})</span>}
          </p>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            {streaming && <ProviderLogos item={item} detecting={detecting} />}
            {item.platform && <span className="text-[11px] px-2 py-0.5 rounded-full cinema-chip">{item.platform}</span>}
            {item.status === "watched" && item.finishedAt && (
              <span className="text-xs cinema-muted">
                Finished {new Date(item.finishedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </span>
            )}
          </div>
        </div>
        <button onClick={() => setOpen((o) => !o)} title={open ? "Close details" : "Edit details"}
          className="p-1 rounded cinema-muted hover:text-[#f5c84c] shrink-0">
          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {item.notes && !open && <p className="text-xs cinema-muted mt-1.5 whitespace-pre-wrap">{item.notes}</p>}

      {/* Status-specific controls */}
      {item.status === "watched" && (
        <div className="mt-1.5">
          <StarRating value={item.rating} onChange={(v) => onUpdate(item.id, { rating: v })} />
        </div>
      )}

      {/* Move + delete */}
      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
        {moves.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => onMove(item.id, key)}
            className="flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-md cinema-chip">
            <Icon size={11} style={{ color: STATUS_ACCENT[key] }} />
            {key === "watched" ? "Mark watched" : key === "watching" ? "Start watching" : "Want to watch"}
            <span className="sr-only">{label}</span>
          </button>
        ))}
        <button onClick={() => onDelete(item.id)} title="Delete"
          className="ml-auto p-1 rounded cinema-muted hover:text-[#ff6b7d] transition-colors">
          <Trash2 size={13} />
        </button>
      </div>

      {open && (
        <div className="mt-3 space-y-2 border-t border-[#f5c84c]/20 pt-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title"
            className="w-full cinema-input px-2.5 py-1.5 text-sm" />
          <input value={platform} onChange={(e) => setPlatform(e.target.value)} placeholder={streaming ? "Extra note on where to watch (optional)" : "Where to watch (Netflix, Max, theater…)"}
            className="w-full cinema-input px-2.5 py-1.5 text-sm" />
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" rows={2}
            className="w-full cinema-input px-2.5 py-1.5 text-sm resize-y" />
          <div className="flex justify-end gap-2">
            {streaming && (
              <button onClick={() => onRedetect(item.id)} disabled={detecting} title="Search again for where this streams"
                className="mr-auto flex items-center gap-1 whitespace-nowrap text-xs cinema-muted px-2 py-1.5 hover:text-[#f5c84c] disabled:opacity-50">
                <RefreshCw size={12} className={cn(detecting && "animate-spin")} /> Re-detect
              </button>
            )}
            <button onClick={() => { setTitle(item.title); setPlatform(item.platform ?? ""); setNotes(item.notes ?? ""); setOpen(false); }}
              className="text-xs cinema-muted px-3 py-1.5 hover:text-[#f8efe0]">Cancel</button>
            <button onClick={saveDetails} disabled={!title.trim()} className="cinema-btn-gold rounded-lg font-semibold text-xs px-3 py-1.5 disabled:opacity-50">Save</button>
          </div>
        </div>
      )}
    </li>
  );
}

// ── Column ────────────────────────────────────────────────────────────────────

function StatusColumn({ status, type, items, detecting, streaming, onAdd, onUpdate, onMove, onDelete, onRedetect }: {
  status: (typeof STATUSES)[number];
  type: WatchType;
  items: WatchItem[];
  detecting: Set<string>;
  streaming: boolean;
  onRedetect: (id: string) => void;
  onAdd: (title: string, status: WatchStatus) => void;
  onUpdate: (id: string, patch: Partial<WatchItem>, msg?: string) => void;
  onMove: (id: string, status: WatchStatus) => void;
  onDelete: (id: string) => void;
}) {
  const [draft, setDraft] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = draft.trim();
    if (!t) return;
    onAdd(t, status.key);
    setDraft("");
  }

  return (
    <section className="cinema-panel p-4 flex flex-col">
      <div className="flex items-center gap-3 mb-3">
        <span className="text-2xl leading-none" aria-hidden="true">{status.emoji}</span>
        <div className="min-w-0">
          <p className="cinema-font-display text-[11px] uppercase" style={{ color: STATUS_ACCENT[status.key] }}>{status.kicker}</p>
          <h2 className="cinema-font-display text-xl uppercase leading-none text-[#f8efe0]">{status.label}</h2>
        </div>
        <span className="cinema-ticket ml-auto text-xs font-bold px-3 py-1">{items.length}</span>
      </div>

      <form onSubmit={submit} className="flex gap-1.5 mb-3">
        <input value={draft} onChange={(e) => setDraft(e.target.value)}
          placeholder={`Add a ${TYPE_LABEL[type].singular}…`}
          className="flex-1 min-w-0 cinema-input px-2.5 py-1.5 text-sm" />
        <button type="submit" disabled={!draft.trim()} title="Add"
          className="px-2.5 rounded-lg cinema-btn transition-opacity">
          <Plus size={15} />
        </button>
      </form>

      {items.length === 0 ? (
        <p className="text-xs cinema-muted text-center py-8 italic">{status.empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <WatchCard key={item.id} item={item} detecting={detecting.has(item.id)} streaming={streaming}
              onUpdate={onUpdate} onMove={onMove} onDelete={onDelete} onRedetect={onRedetect} />
          ))}
        </ul>
      )}
    </section>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────

const NOT_STREAMING = "__not_streaming__";

/** Streaming services for a title: auto-detected ones plus the manual "where to watch" note. */
function platformNames(i: WatchItem): string[] {
  const names = (i.providers ?? []).map((p) => p.name);
  const manual = i.platform?.trim();
  if (manual && !names.some((n) => n.toLowerCase() === manual.toLowerCase())) names.push(manual);
  return names;
}

const STREAMING_FIELDS = ["tmdbId", "year", "providers", "providersCheckedAt"] as const;

function streamingPatch(item: WatchItem): Partial<WatchItem> {
  const patch: Partial<WatchItem> = {};
  for (const k of STREAMING_FIELDS) (patch as Record<string, unknown>)[k] = item[k];
  return patch;
}

export default function WatchTracker({ initialData, streaming }: { initialData: WatchlistData; streaming: boolean }) {
  const [items, setItems] = useState<WatchItem[]>(initialData.items);
  const [type, setType] = useState<WatchType>("tv");
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState<string | null>(null); // provider name, or NOT_STREAMING
  const [detecting, setDetecting] = useState<Set<string>>(new Set());
  const [, startTransition] = useTransition();
  const { toast } = useToast();

  function markDetecting(ids: string[], on: boolean) {
    setDetecting((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });
  }

  function applyStreaming(updated: WatchItem[]) {
    const byId = new Map(updated.map((u) => [u.id, u]));
    setItems((prev) => prev.map((i) => (byId.has(i.id) ? { ...i, ...streamingPatch(byId.get(i.id)!) } : i)));
  }

  async function runDetection(ids: string[], work: () => Promise<StreamingResult>) {
    markDetecting(ids, true);
    try {
      const res = await work();
      applyStreaming(res.items);
      if (res.error) toast(res.error, "error");
    } catch {
      toast("Couldn't look up streaming platforms", "error");
    } finally {
      markDetecting(ids, false);
    }
  }

  // Fill in platforms for titles that were added before streaming lookup was set up.
  const backfilled = useRef(false);
  useEffect(() => {
    if (!streaming || backfilled.current) return;
    backfilled.current = true;
    const ids = initialData.items.filter((i) => !i.providersCheckedAt).map((i) => i.id);
    if (ids.length) runDetection(ids, () => refreshStreaming({ ids }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streaming]);

  // Platforms used by this type's titles, most common first.
  const ofType = items.filter((i) => i.type === type);
  const platformMap = new Map<string, { name: string; logo?: string; count: number }>();
  for (const i of ofType) {
    for (const name of platformNames(i)) {
      const logo = i.providers?.find((p) => p.name === name)?.logo;
      const entry = platformMap.get(name) ?? { name, logo, count: 0 };
      entry.count += 1;
      entry.logo ??= logo;
      platformMap.set(name, entry);
    }
  }
  const platforms = Array.from(platformMap.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const notStreamingCount = ofType.filter((i) => i.providersCheckedAt && platformNames(i).length === 0).length;
  const activePlatform = platform && (platform === NOT_STREAMING ? notStreamingCount > 0 : platformMap.has(platform)) ? platform : null;

  const q = query.trim().toLowerCase();
  const visible = ofType.filter((i) => {
    const names = platformNames(i);
    if (activePlatform === NOT_STREAMING && (names.length || !i.providersCheckedAt)) return false;
    if (activePlatform && activePlatform !== NOT_STREAMING && !names.includes(activePlatform)) return false;
    return !q || i.title.toLowerCase().includes(q) || names.some((n) => n.toLowerCase().includes(q));
  });

  function handleAdd(title: string, status: WatchStatus) {
    const now = new Date().toISOString();
    const item: WatchItem = {
      id: crypto.randomUUID(), title, type, status, addedAt: now,
      ...(status === "watched" ? { finishedAt: now } : {}),
    };
    setItems((prev) => [...prev, item]);
    toast(`Added “${title}” ✓`);
    if (streaming) {
      runDetection([item.id], () => addWatchItem(item));
    } else {
      startTransition(() => { addWatchItem(item); });
    }
  }

  function handleUpdate(id: string, patch: Partial<WatchItem>, msg?: string) {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    if (msg) toast(msg);
    startTransition(() => updateWatchItem(id, patch));
  }

  function handleMove(id: string, status: WatchStatus) {
    const item = items.find((i) => i.id === id);
    if (!item) return;
    const patch: Partial<WatchItem> = {
      status,
      finishedAt: status === "watched" ? new Date().toISOString() : undefined,
    };
    const label = STATUSES.find((s) => s.key === status)!.label;
    handleUpdate(id, patch, `Moved to ${label} ✓`);
  }

  function handleRedetect(id: string) {
    runDetection([id], () => refreshStreaming({ ids: [id], research: true }));
  }

  function handleSaveDetails(id: string, patch: Partial<WatchItem>, msg?: string) {
    const before = items.find((i) => i.id === id);
    const titleChanged = !!patch.title && before && patch.title !== before.title;
    if (!titleChanged || !streaming) return handleUpdate(id, patch, msg);
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    if (msg) toast(msg);
    // Save the new title first, then search for the renamed title.
    runDetection([id], async () => {
      await updateWatchItem(id, patch);
      return refreshStreaming({ ids: [id], research: true });
    });
  }

  function handleRefreshAll() {
    const ids = items.filter((i) => i.type === type).map((i) => i.id);
    if (!ids.length) return;
    runDetection(ids, () => refreshStreaming({ type }));
  }

  function handleDelete(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    toast("Removed", "delete");
    startTransition(() => deleteWatchItem(id));
  }

  const counts = {
    watching: ofType.filter((i) => i.status === "watching").length,
    want: ofType.filter((i) => i.status === "want").length,
    watched: ofType.filter((i) => i.status === "watched").length,
  };

  return (
    <div className="cinema">
      {/* ── Marquee hero ── */}
      <div className="cinema-curtain px-4 sm:px-8 pt-9 pb-8">
        <Kernel size={22} className="cinema-kernel left-[6%] top-12" />
        <Kernel size={16} className="cinema-kernel left-[16%] bottom-6" style={{ animationDelay: "-2s" }} />
        <Kernel size={18} className="cinema-kernel right-[30%] top-10 hidden sm:block" style={{ animationDelay: "-4s" }} />
        <div className="relative max-w-3xl mx-auto flex items-center gap-4 sm:gap-6">
          <div className="cinema-sign flex-1 px-4 sm:px-6 py-3">
            <div className="cinema-bulbs" />
            <div className="text-center py-2">
              <p className="cinema-font-display text-xs sm:text-sm uppercase cinema-gold">Tonight&apos;s feature</p>
              <h1 className="cinema-font-marquee cinema-glow text-3xl sm:text-5xl text-[#ffe7a3] leading-tight">Movies &amp; TV</h1>
              <p className="cinema-font-display text-[11px] sm:text-xs uppercase cinema-muted mt-1">
                {counts.watching} now showing · {counts.want} coming soon · {counts.watched} seen
              </p>
            </div>
            <div className="cinema-bulbs alt" />
          </div>
          <PopcornBucket size={110} className="shrink-0 hidden sm:block drop-shadow-[0_8px_20px_rgba(0,0,0,0.5)] -rotate-6" />
          <PopcornBucket size={64} className="shrink-0 sm:hidden drop-shadow-[0_6px_14px_rgba(0,0,0,0.5)] -rotate-6" />
        </div>
      </div>

      <div className="px-3 sm:px-6 pb-6 pt-5">
        {!streaming && (
          <div className="mb-4 rounded-lg cinema-chip px-4 py-2.5 text-xs">
            Streaming logos are off: this deployment doesn&apos;t have a <code className="font-mono">TMDB_API_KEY</code>.
            Add it in Vercel (Settings → Environment Variables, Production checked), then redeploy.
          </div>
        )}

        {/* Toolbar: TV / Movies toggle + search */}
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <div className="flex rounded-xl overflow-hidden cinema-chip p-1 gap-1">
            {(["tv", "movie"] as const).map((t) => {
              const { plural, icon: Icon } = TYPE_LABEL[t];
              const count = items.filter((i) => i.type === t).length;
              const active = type === t;
              return (
                <button key={t} onClick={() => setType(t)}
                  className={cn("flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors",
                    active ? "cinema-chip-active" : "text-[#f8efe0] hover:bg-[#f8efe0]/10")}>
                  <Icon size={15} />
                  <span className="cinema-font-display text-base uppercase">{plural}</span>
                  <span className={cn("text-[11px] px-1.5 rounded-full", active ? "bg-black/15" : "bg-[#f8efe0]/10")}>{count}</span>
                </button>
              );
            })}
          </div>

          {streaming && (
            <button onClick={handleRefreshAll} disabled={detecting.size > 0}
              title="Check every title again for where it streams now"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium cinema-chip disabled:opacity-50 sm:order-last">
              <RefreshCw size={13} className={cn(detecting.size > 0 && "animate-spin")} /> Update platforms
            </button>
          )}

          <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[180px] sm:max-w-xs sm:ml-auto">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 cinema-muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search titles or platforms…"
              className="w-full cinema-input pl-8 pr-7 py-2 text-sm" />
            {query && (
              <button onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 cinema-muted" title="Clear search">
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {(platforms.length > 0 || notStreamingCount > 0) && (
          <div className="flex items-center gap-1.5 mb-5 flex-wrap" aria-label="Filter by streaming platform">
            <span className="cinema-font-display text-xs uppercase cinema-muted mr-1">Streaming on</span>
            <button onClick={() => setPlatform(null)}
              className={cn("px-3 py-1.5 rounded-full text-xs font-medium", !activePlatform ? "cinema-chip-active" : "cinema-chip")}>
              All
            </button>
            {platforms.map((p) => {
              const active = activePlatform === p.name;
              return (
                <button key={p.name} onClick={() => setPlatform(active ? null : p.name)}
                  className={cn("flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-xs font-medium", active ? "cinema-chip-active" : "cinema-chip")}>
                  {p.logo
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={p.logo} alt="" className="w-5 h-5 rounded-full object-cover" />
                    : <span className="w-5 h-5 rounded-full bg-[#f5c84c]/20 flex items-center justify-center text-[10px] font-bold">{p.name[0]}</span>}
                  {p.name}
                  <span className="text-[10px] opacity-75">{p.count}</span>
                </button>
              );
            })}
            {notStreamingCount > 0 && (
              <button onClick={() => setPlatform(activePlatform === NOT_STREAMING ? null : NOT_STREAMING)}
                className={cn("px-3 py-1.5 rounded-full text-xs font-medium", activePlatform === NOT_STREAMING ? "cinema-chip-active" : "cinema-chip")}>
                Not on streaming <span className="text-[10px] opacity-75">{notStreamingCount}</span>
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {STATUSES.map((s) => (
            <StatusColumn key={s.key} status={s} type={type}
              items={sortItems(visible.filter((i) => i.status === s.key), s.key)}
              detecting={detecting} streaming={streaming}
              onAdd={handleAdd} onUpdate={handleSaveDetails} onMove={handleMove} onDelete={handleDelete} onRedetect={handleRedetect} />
          ))}
        </div>
      </div>
    </div>
  );
}
