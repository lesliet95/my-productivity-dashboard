"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useToast } from "@/components/ToastProvider";
import {
  addWatchItem, updateWatchItem, deleteWatchItem, refreshStreaming, suggestTitles,
  type WatchItem, type WatchlistData, type WatchStatus, type WatchType, type StreamingResult,
} from "@/lib/actions/watchlist";
import type { TitleSuggestion } from "@/lib/streaming";
import {
  Tv, Film, Plus, Trash2, Star, ChevronDown, ChevronUp, Search, X,
  RefreshCw, Loader2, MoreHorizontal, ArrowRight, Undo2, ArrowUpDown, Ban, Bookmark, Library as LibraryIcon, Clapperboard,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PopcornLine, Sunburst, Diamond } from "@/components/cinema/Popcorn";

// ── Constants ──────────────────────────────────────────────────────────────────

const STATUSES: { key: WatchStatus; label: string; short: string; kicker: string; empty: string }[] = [
  { key: "watching", label: "Currently watching", short: "Watching",      kicker: "Now showing",    empty: "Nothing on the screen tonight." },
  { key: "want",     label: "Want to watch",      short: "Want to watch", kicker: "Coming soon",    empty: "Add something to look forward to." },
  { key: "watched",  label: "Watched",            short: "Watched",       kicker: "Credits rolled", empty: "Nothing finished yet." },
];

const STATUS_ACCENT: Record<WatchStatus, string> = {
  watching: "#d9a093", // dusty rose
  want:     "#c9a96a", // champagne
  watched:  "#a9b79a", // sage
};

const TYPE_LABEL: Record<WatchType, { plural: string; singular: string; icon: typeof Tv }> = {
  tv:    { plural: "TV Shows", singular: "show",  icon: Tv },
  movie: { plural: "Movies",   singular: "movie", icon: Film },
};

type SortKey = "recent" | "title" | "rating" | "year";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "recent", label: "Recently added" },
  { key: "title",  label: "Title A–Z" },
  { key: "rating", label: "Your rating" },
  { key: "year",   label: "Release year" },
];

function sortItems(items: WatchItem[], status: WatchStatus, sort: SortKey) {
  const recent = (a: WatchItem, b: WatchItem) =>
    status === "watched"
      ? (b.finishedAt ?? b.addedAt).localeCompare(a.finishedAt ?? a.addedAt)
      : b.addedAt.localeCompare(a.addedAt);
  return [...items].sort((a, b) => {
    if (!!a.spotlight !== !!b.spotlight) return a.spotlight ? -1 : 1; // spotlighted titles first
    if (sort === "title") return a.title.localeCompare(b.title);
    if (sort === "rating") return (b.rating ?? 0) - (a.rating ?? 0) || recent(a, b);
    if (sort === "year") return (b.year ?? "").localeCompare(a.year ?? "") || recent(a, b);
    return recent(a, b);
  });
}

/** The services shown in the filter bar. TMDB variants ("… with Ads", "Premium", etc.) map onto these. */
const FILTER_SERVICES: { name: string; match: RegExp }[] = [
  { name: "Netflix",     match: /netflix/i },
  { name: "Prime Video", match: /amazon prime|prime video/i },
  { name: "HBO Max",     match: /\bhbo\b|^max\b|\bmax amazon channel/i },
  { name: "Disney+",     match: /disney/i },
  { name: "Hulu",        match: /hulu/i },
  { name: "Paramount+",  match: /paramount/i },
  { name: "Peacock",     match: /peacock/i },
  { name: "Apple TV+",   match: /apple tv/i },
];

/** Streaming services for a title: auto-detected ones plus the manual "where to watch" note. */
function platformNames(i: WatchItem): string[] {
  const names = (i.providers ?? []).map((p) => p.name);
  const manual = i.platform?.trim();
  if (manual && !names.some((n) => n.toLowerCase() === manual.toLowerCase())) names.push(manual);
  return names;
}

const STREAMING_FIELDS = ["tmdbId", "year", "poster", "watchLink", "providers", "providersCheckedAt"] as const;

function streamingPatch(item: WatchItem): Partial<WatchItem> {
  const patch: Partial<WatchItem> = {};
  for (const k of STREAMING_FIELDS) (patch as Record<string, unknown>)[k] = item[k];
  return patch;
}

/** Closes a popover when clicking outside it or pressing Escape. */
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) closeRef.current(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return ref;
}

// ── Small pieces ──────────────────────────────────────────────────────────────

function StarRating({ value, onChange }: { value?: number; onChange: (v: number | undefined) => void }) {
  return (
    <div className="flex items-center gap-0.5" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" title={`${n} star${n > 1 ? "s" : ""}`}
          onClick={() => onChange(value === n ? undefined : n)}
          className="p-0.5 transition-transform hover:scale-110">
          <Star size={14} className={cn((value ?? 0) >= n ? "fill-[#c9a96a] text-[#c9a96a]" : "text-[#b5aa98]/35")} />
        </button>
      ))}
    </div>
  );
}

function Poster({ src, title, className }: { src?: string | null; title: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={`${title} poster`} loading="lazy" onError={() => setFailed(true)} draggable={false}
      className={cn("object-cover rounded-[3px] ring-1 ring-[#efe6d6]/10 shadow-md shadow-black/40", className)} />;
  }
  return (
    <div className={cn("rounded-[3px] border border-[#c9a96a]/20 bg-[#13110f] flex items-center justify-center text-[#c9a96a]/50", className)}>
      <PopcornLine size={18} />
    </div>
  );
}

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
  const logos = (
    <>
      {shown.map((p) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={p.name} src={p.logo} alt={p.name} title={item.watchLink ? `Watch on ${p.name}` : p.name} draggable={false}
          className="w-6 h-6 rounded-md shadow ring-1 ring-[#efe6d6]/15 object-cover" />
      ))}
      {extra.length > 0 && (
        <span className="text-[10px] font-semibold cinema-muted" title={extra.map((p) => p.name).join(", ")}>+{extra.length}</span>
      )}
    </>
  );
  return item.watchLink ? (
    <a href={item.watchLink} target="_blank" rel="noopener noreferrer" draggable={false}
      className="flex items-center gap-1 rounded-md hover:opacity-80 transition-opacity" title="Open where to watch">
      {logos}
    </a>
  ) : (
    <span className="flex items-center gap-1">{logos}</span>
  );
}

// ── Card ──────────────────────────────────────────────────────────────────────

function CardMenu({ item, onMove, onDelete, onToggleAbandoned, onToggleSpotlight }: {
  onToggleSpotlight: (id: string) => void;
  item: WatchItem;
  onMove: (id: string, status: WatchStatus) => void;
  onDelete: (id: string) => void;
  onToggleAbandoned: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} title="Move or remove" aria-haspopup="menu" aria-expanded={open}
        className={cn("p-1.5 rounded-md cinema-muted hover:text-[#dcc394] hover:bg-[#efe6d6]/5", open && "text-[#dcc394] bg-[#efe6d6]/5")}>
        <MoreHorizontal size={15} />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full mt-1 z-30 w-52 rounded-lg border border-[#c9a96a]/25 bg-[#1c1916] shadow-xl shadow-black/50 py-1">
          {STATUSES.filter((s) => s.key !== item.status).map((s) => (
            <button key={s.key} role="menuitem" onClick={() => { setOpen(false); onMove(item.id, s.key); }}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#efe6d6] hover:bg-[#efe6d6]/5 text-left">
              <ArrowRight size={12} style={{ color: STATUS_ACCENT[s.key] }} /> Move to {s.label}
            </button>
          ))}
          <div className="my-1 h-px bg-[#efe6d6]/10" />
          <button role="menuitem" onClick={() => { setOpen(false); onToggleSpotlight(item.id); }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#efe6d6] hover:bg-[#efe6d6]/5 text-left">
            <Bookmark size={12} className="text-[#c9a96a]" /> {item.spotlight ? "Remove from spotlight" : "Add to spotlight"}
          </button>
          <button role="menuitem" onClick={() => { setOpen(false); onToggleAbandoned(item.id); }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#efe6d6] hover:bg-[#efe6d6]/5 text-left">
            <Ban size={12} className="text-[#b5aa98]" /> {item.abandoned ? "Remove abandoned tag" : "Tag as abandoned"}
          </button>
          <button role="menuitem" onClick={() => { setOpen(false); onDelete(item.id); }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#d9a093] hover:bg-[#efe6d6]/5 text-left">
            <Trash2 size={12} /> Remove
          </button>
        </div>
      )}
    </div>
  );
}

function WatchCard({ item, detecting, streaming, onUpdate, onMove, onDelete, onRedetect, onDragStart, onDragEnd }: {
  item: WatchItem;
  detecting: boolean;
  streaming: boolean;
  onUpdate: (id: string, patch: Partial<WatchItem>, msg?: string) => void;
  onMove: (id: string, status: WatchStatus) => void;
  onDelete: (id: string) => void;
  onRedetect: (id: string) => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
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

  return (
    <li className={cn("cinema-card pr-2 py-2.5", item.spotlight && "is-spotlight", !open && "lg:cursor-grab lg:active:cursor-grabbing")}
      draggable={!open}
      onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", item.id); onDragStart(item.id); }}
      onDragEnd={onDragEnd}>
      <div className="flex items-start gap-3">
        {streaming && <Poster src={item.poster} title={item.title} className={cn("w-11 h-16 shrink-0", item.abandoned && "grayscale opacity-60")} />}
        <div className="flex-1 min-w-0">
          <p className={cn("cinema-font-marquee text-[17px] leading-snug break-words text-[#efe6d6]", item.abandoned && "opacity-60")}>
            {item.title}
            {item.year && <span className="cinema-muted"> ({item.year})</span>}
          </p>
          {item.spotlight && (
            <span className="inline-flex items-center gap-1 mt-1 mr-1.5 px-2 py-0.5 rounded-full bg-[#c9a96a]/15 border border-[#c9a96a]/50 text-[#dcc394] cinema-smallcaps !text-[9px] !tracking-[0.18em]">
              <Bookmark size={9} className="fill-[#c9a96a]" /> Spotlight
            </span>
          )}
          {item.abandoned && (
            <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full border border-[#d9a093]/40 text-[#d9a093] cinema-smallcaps !text-[9px] !tracking-[0.18em]"
              title={item.abandonedAt ? `Abandoned ${new Date(item.abandonedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : "Abandoned"}>
              <Ban size={9} /> Abandoned
            </span>
          )}
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            {streaming && <ProviderLogos item={item} detecting={detecting} />}
            {item.platform && <span className="text-[11px] px-2 py-0.5 rounded-full cinema-chip">{item.platform}</span>}
          </div>
          {item.status === "watched" && (
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <StarRating value={item.rating} onChange={(v) => onUpdate(item.id, { rating: v })} />
              {item.finishedAt && (
                <span className="text-[11px] cinema-muted">
                  {new Date(item.finishedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </span>
              )}
            </div>
          )}
          {item.notes && !open && <p className="text-xs cinema-muted mt-1.5 whitespace-pre-wrap">{item.notes}</p>}
        </div>
        <div className="flex items-center shrink-0 -mt-0.5">
          <button onClick={() => onUpdate(item.id, { spotlight: !item.spotlight }, item.spotlight ? "Removed from spotlight" : "Added to spotlight ✓")}
            title={item.spotlight ? "Remove from spotlight" : "Spotlight — mark as especially interested"} aria-pressed={!!item.spotlight}
            className={cn("p-1.5 rounded-md transition-colors", item.spotlight ? "text-[#dcc394]" : "cinema-muted hover:text-[#dcc394] hover:bg-[#efe6d6]/5")}>
            <Bookmark size={15} className={cn(item.spotlight && "fill-[#c9a96a]")} />
          </button>
          <button onClick={() => setOpen((o) => !o)} title={open ? "Close details" : "Edit details"}
            className="p-1.5 rounded-md cinema-muted hover:text-[#dcc394] hover:bg-[#efe6d6]/5">
            {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
          <CardMenu item={item} onMove={onMove} onDelete={onDelete}
            onToggleSpotlight={(id) => onUpdate(id, { spotlight: !item.spotlight }, item.spotlight ? "Removed from spotlight" : "Added to spotlight ✓")}
            onToggleAbandoned={(id) => onUpdate(id, item.abandoned
              ? { abandoned: false, abandonedAt: undefined }
              : { abandoned: true, abandonedAt: new Date().toISOString() }, item.abandoned ? "Abandoned tag removed" : "Tagged as abandoned")} />
        </div>
      </div>

      {open && (
        <div className="mt-3 space-y-2 border-t border-[#c9a96a]/20 pt-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title"
            className="w-full cinema-input px-2.5 py-1.5 text-sm" />
          <input value={platform} onChange={(e) => setPlatform(e.target.value)}
            placeholder={streaming ? "Extra note on where to watch (optional)" : "Where to watch (Netflix, Max, theater…)"}
            className="w-full cinema-input px-2.5 py-1.5 text-sm" />
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" rows={2}
            className="w-full cinema-input px-2.5 py-1.5 text-sm resize-y" />
          <div className="flex justify-end gap-2">
            {streaming && (
              <button onClick={() => onRedetect(item.id)} disabled={detecting} title="Search again for this title on TMDB"
                className="mr-auto flex items-center gap-1 whitespace-nowrap text-xs cinema-muted px-2 py-1.5 hover:text-[#c9a96a] disabled:opacity-50">
                <RefreshCw size={12} className={cn(detecting && "animate-spin")} /> Re-detect
              </button>
            )}
            <button onClick={() => { setTitle(item.title); setPlatform(item.platform ?? ""); setNotes(item.notes ?? ""); setOpen(false); }}
              className="text-xs cinema-muted px-3 py-1.5 hover:text-[#efe6d6]">Cancel</button>
            <button onClick={saveDetails} disabled={!title.trim()} className="cinema-btn-gold rounded-lg font-semibold text-xs px-3 py-1.5 disabled:opacity-50">Save</button>
          </div>
        </div>
      )}
    </li>
  );
}

// ── Add box with TMDB suggestions ─────────────────────────────────────────────

function AddTitle({ type, status, streaming, onAdd }: {
  type: WatchType;
  status: WatchStatus;
  streaming: boolean;
  onAdd: (title: string, status: WatchStatus, pick?: TitleSuggestion) => void;
}) {
  const [draft, setDraft] = useState("");
  const [results, setResults] = useState<TitleSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const ref = useDismiss(open, () => setOpen(false));
  const seq = useRef(0);

  useEffect(() => {
    const q = draft.trim();
    if (!streaming || q.length < 2) { seq.current++; setResults([]); setLoading(false); return; }
    const mine = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      const found = await suggestTitles(q, type).catch(() => [] as TitleSuggestion[]);
      if (mine !== seq.current) return; // a newer search is running
      setResults(found);
      setHighlight(-1);
      setLoading(false);
    }, 300);
    return () => clearTimeout(t);
  }, [draft, type, streaming]);

  function add(pick?: TitleSuggestion) {
    const t = (pick?.title ?? draft).trim();
    if (!t) return;
    onAdd(t, status, pick);
    setDraft("");
    setResults([]);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" && results.length) { e.preventDefault(); setOpen(true); setHighlight((h) => (h + 1) % results.length); }
    else if (e.key === "ArrowUp" && results.length) { e.preventDefault(); setHighlight((h) => (h <= 0 ? results.length - 1 : h - 1)); }
    else if (e.key === "Escape") setOpen(false);
  }

  const showList = open && draft.trim().length >= 2 && (loading || results.length > 0);

  return (
    <div ref={ref} className="relative mb-3">
      <form onSubmit={(e) => { e.preventDefault(); add(highlight >= 0 ? results[highlight] : undefined); }} className="flex gap-1.5">
        <input value={draft} onChange={(e) => { setDraft(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKeyDown}
          placeholder={`Add a ${TYPE_LABEL[type].singular}…`} role="combobox" aria-expanded={showList} aria-autocomplete="list"
          className="flex-1 min-w-0 cinema-input px-2.5 py-1.5 text-sm" />
        <button type="submit" disabled={!draft.trim()} title="Add" className="px-2.5 rounded-lg cinema-btn">
          <Plus size={15} />
        </button>
      </form>
      {showList && (
        <ul role="listbox" className="absolute left-0 right-0 top-full mt-1 z-40 rounded-lg border border-[#c9a96a]/25 bg-[#1c1916] shadow-xl shadow-black/50 overflow-hidden">
          {loading && results.length === 0 && (
            <li className="px-3 py-3 text-xs cinema-muted flex items-center gap-2"><Loader2 size={12} className="animate-spin" /> Searching…</li>
          )}
          {results.map((r, i) => (
            <li key={r.tmdbId} role="option" aria-selected={i === highlight}>
              <button type="button" onMouseEnter={() => setHighlight(i)} onClick={() => add(r)}
                className={cn("w-full flex items-center gap-3 px-2.5 py-2 text-left", i === highlight ? "bg-[#efe6d6]/[0.06]" : "")}>
                <Poster src={r.poster} title={r.title} className="w-8 h-12 shrink-0" />
                <span className="min-w-0">
                  <span className="block cinema-font-marquee text-[15px] text-[#efe6d6] truncate">{r.title}</span>
                  <span className="block text-[11px] cinema-muted">{r.year ?? "Year unknown"}</span>
                </span>
              </button>
            </li>
          ))}
          {results.length > 0 && (
            <li className="px-3 py-1.5 text-[10px] cinema-muted border-t border-[#efe6d6]/10">
              Press Enter to add “{draft.trim()}” as typed
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

// ── Column ────────────────────────────────────────────────────────────────────

function StatusColumn({ status, type, items, detecting, streaming, dragging, onAdd, onUpdate, onMove, onDelete, onRedetect, onDragStart, onDragEnd }: {
  status: (typeof STATUSES)[number];
  type: WatchType;
  items: WatchItem[];
  detecting: Set<string>;
  streaming: boolean;
  dragging: WatchItem | null;
  onAdd: (title: string, status: WatchStatus, pick?: TitleSuggestion) => void;
  onUpdate: (id: string, patch: Partial<WatchItem>, msg?: string) => void;
  onMove: (id: string, status: WatchStatus) => void;
  onDelete: (id: string) => void;
  onRedetect: (id: string) => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
}) {
  const [over, setOver] = useState(false);
  const canDrop = !!dragging && dragging.status !== status.key;

  return (
    <section
      className={cn("cinema-panel p-4 flex flex-col transition-colors", canDrop && "!border-dashed !border-[#c9a96a]/40", over && canDrop && "!bg-[#1d1a16] !border-[#c9a96a]")}
      onDragOver={(e) => { if (canDrop) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (dragging && canDrop) onMove(dragging.id, status.key); onDragEnd(); }}>
      <div className="hidden lg:flex items-end gap-3 pb-3 mb-4 border-b border-[#c9a96a]/20">
        <div className="min-w-0">
          <p className="cinema-smallcaps" style={{ color: STATUS_ACCENT[status.key] }}>{status.kicker}</p>
          <h2 className="cinema-font-marquee italic text-2xl leading-tight text-[#efe6d6] mt-1">{status.label}</h2>
        </div>
        <span className="cinema-count ml-auto">{String(items.length).padStart(2, "0")}</span>
      </div>

      <AddTitle type={type} status={status.key} streaming={streaming} onAdd={onAdd} />

      {over && canDrop && <p className="text-xs text-[#dcc394] text-center py-2">Drop to move to {status.label}</p>}

      {items.length === 0 ? (
        <p className="text-xs cinema-muted text-center py-8 italic">{status.empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <WatchCard key={item.id} item={item} detecting={detecting.has(item.id)} streaming={streaming}
              onUpdate={onUpdate} onMove={onMove} onDelete={onDelete} onRedetect={onRedetect}
              onDragStart={onDragStart} onDragEnd={onDragEnd} />
          ))}
        </ul>
      )}
    </section>
  );
}

// ── Library (everything watched) ──────────────────────────────────────────────

function LibraryTile({ item, onOpen }: { item: WatchItem; onOpen: () => void }) {
  const logo = item.providers?.[0];
  const finished = item.finishedAt
    ? new Date(item.finishedAt).toLocaleDateString("en-US", { month: "short", year: "numeric" })
    : null;
  return (
    <li>
      <button onClick={onOpen} title={`${item.title}: open details`}
        className="group block w-full text-left focus:outline-none">
        <div className={cn("relative rounded-[4px] transition-transform duration-200 group-hover:-translate-y-0.5 group-focus-visible:ring-2 group-focus-visible:ring-[#c9a96a]",
          item.spotlight && "ring-1 ring-[#c9a96a] shadow-[0_0_18px_rgba(201,169,106,0.25)]")}>
          <Poster src={item.poster} title={item.title}
            className={cn("w-full aspect-[2/3]", item.abandoned && "grayscale opacity-55")} />
          {logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo.logo} alt={logo.name} title={logo.name} draggable={false}
              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-md ring-1 ring-black/40 shadow-md object-cover" />
          )}
          {item.spotlight && (
            <span className="absolute top-1.5 left-1.5 w-6 h-6 rounded-md bg-[#13110f]/80 flex items-center justify-center" title="Spotlight">
              <Bookmark size={12} className="fill-[#c9a96a] text-[#c9a96a]" />
            </span>
          )}
          {item.abandoned && (
            <span className="absolute bottom-1.5 left-1.5 right-1.5 text-center rounded bg-[#13110f]/85 text-[#d9a093] cinema-smallcaps !text-[8px] !tracking-[0.18em] py-0.5">
              Abandoned
            </span>
          )}
        </div>
        <p className="cinema-font-marquee text-[15px] leading-tight text-[#efe6d6] mt-2 line-clamp-2 group-hover:text-[#dcc394]">{item.title}</p>
        <p className="text-[11px] cinema-muted mt-0.5">
          {[item.year, finished && `seen ${finished}`].filter(Boolean).join(" · ")}
        </p>
        {item.rating ? (
          <div className="flex gap-0.5 mt-1" aria-label={`${item.rating} stars`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} size={10} className={cn(item.rating! >= n ? "fill-[#c9a96a] text-[#c9a96a]" : "text-[#b5aa98]/30")} />
            ))}
          </div>
        ) : (
          <p className="text-[10px] cinema-muted italic mt-1">Not rated</p>
        )}
      </button>
    </li>
  );
}

function LibraryView({ items, total, type, streaming, filtering, onAdd, onOpen }: {
  items: WatchItem[];
  total: number;
  type: WatchType;
  streaming: boolean;
  filtering: boolean;
  onAdd: (title: string, status: WatchStatus, pick?: TitleSuggestion) => void;
  onOpen: (id: string) => void;
}) {
  return (
    <section className="cinema-panel p-4 sm:p-6">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2 sm:gap-y-3 pb-4 mb-5 border-b border-[#c9a96a]/20">
        <div>
          <p className="hidden sm:block cinema-smallcaps" style={{ color: STATUS_ACCENT.watched }}>Credits rolled</p>
          <h2 className="hidden sm:block cinema-font-marquee italic text-3xl leading-tight text-[#efe6d6] mt-1">The Library</h2>
          <p className="text-xs cinema-muted sm:mt-1">
            {filtering ? `${items.length} of ${total} ${(type === "tv" ? "TV shows" : "movies")}` : `${total} ${(type === "tv" ? "TV shows" : "movies")} watched`}
          </p>
        </div>
        <div className="w-full sm:w-72 sm:ml-auto">
          <AddTitle type={type} status="watched" streaming={streaming} onAdd={onAdd} />
        </div>
      </div>
      {items.length === 0 ? (
        <p className="text-sm cinema-muted text-center py-12 italic">
          {filtering ? "Nothing in the library matches." : "Nothing finished yet. Titles you mark as watched are kept here."}
        </p>
      ) : (
        <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-4 gap-y-6">
          {items.map((item) => <LibraryTile key={item.id} item={item} onOpen={() => onOpen(item.id)} />)}
        </ul>
      )}
    </section>
  );
}

function DetailsDialog({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const ref = useDismiss(true, onClose);
  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div ref={ref} className="cinema-panel w-full max-w-md p-4 shadow-2xl shadow-black/60">
        <div className="flex items-center justify-between mb-3">
          <p className="cinema-smallcaps cinema-gold">From the library</p>
          <button onClick={onClose} className="p-1 rounded-md cinema-muted hover:text-[#efe6d6]" title="Close"><X size={15} /></button>
        </div>
        <ul>{children}</ul>
      </div>
    </div>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function WatchTracker({ initialData, streaming }: { initialData: WatchlistData; streaming: boolean }) {
  const [items, setItems] = useState<WatchItem[]>(initialData.items);
  const [type, setType] = useState<WatchType>("tv");
  const [query, setQuery] = useState("");
  const [platform, setPlatform] = useState<string | null>(null); // FILTER_SERVICES name
  const [sort, setSort] = useState<SortKey>("recent");
  const [spotlightOnly, setSpotlightOnly] = useState(false);
  const [mobileTab, setMobileTab] = useState<WatchStatus>("watching");
  const [view, setView] = useState<"now" | "library">("now");
  const [libQuery, setLibQuery] = useState(""); // the Library keeps its own search and sort
  const [libSort, setLibSort] = useState<SortKey>("recent");
  const [openId, setOpenId] = useState<string | null>(null);
  const [libDropOver, setLibDropOver] = useState(false);
  const inLibrary = view === "library";
  const [detecting, setDetecting] = useState<Set<string>>(new Set());
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [undo, setUndo] = useState<WatchItem | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout>>();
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

  // Fill in platforms and posters for titles that were added before those lookups existed.
  const backfilled = useRef(false);
  useEffect(() => {
    if (!streaming || backfilled.current) return;
    backfilled.current = true;
    const ids = initialData.items.filter((i) => !i.providersCheckedAt || i.poster === undefined).map((i) => i.id);
    if (ids.length) runDetection(ids, () => refreshStreaming({ ids }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streaming]);

  useEffect(() => () => clearTimeout(undoTimer.current), []);

  // Filter bar: a fixed set of services, with counts and a logo taken from any matching title.
  const ofType = items.filter((i) => i.type === type);
  const services = FILTER_SERVICES.map((svc) => {
    const matching = ofType.filter((i) => platformNames(i).some((n) => svc.match.test(n)));
    const logo = ofType.flatMap((i) => i.providers ?? []).find((p) => svc.match.test(p.name))?.logo;
    return { ...svc, count: matching.length, logo };
  });
  const activeService = services.find((s) => s.name === platform) ?? null;

  const q = (inLibrary ? libQuery : query).trim().toLowerCase();
  const visible = ofType.filter((i) => {
    const names = platformNames(i);
    if (activeService && !names.some((n) => activeService.match.test(n))) return false;
    if (spotlightOnly && !i.spotlight) return false;
    return !q || i.title.toLowerCase().includes(q) || names.some((n) => n.toLowerCase().includes(q));
  });
  const byStatus = (s: WatchStatus) => sortItems(visible.filter((i) => i.status === s), s, s === "watched" ? libSort : sort);
  const NOW_STATUSES = STATUSES.filter((s) => s.key !== "watched");

  function handleAdd(title: string, status: WatchStatus, pick?: TitleSuggestion) {
    const now = new Date().toISOString();
    const item: WatchItem = {
      id: crypto.randomUUID(), title, type, status, addedAt: now,
      ...(status === "watched" ? { finishedAt: now } : {}),
      ...(pick ? { tmdbId: pick.tmdbId, year: pick.year, poster: pick.poster } : {}),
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
    if (!item || item.status === status) return;
    const patch: Partial<WatchItem> = {
      status,
      finishedAt: status === "watched" ? new Date().toISOString() : undefined,
    };
    const label = status === "watched" ? "your Library" : STATUSES.find((s) => s.key === status)!.label;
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
    const item = items.find((i) => i.id === id);
    if (!item) return;
    setItems((prev) => prev.filter((i) => i.id !== id));
    startTransition(() => deleteWatchItem(id));
    clearTimeout(undoTimer.current);
    setUndo(item);
    undoTimer.current = setTimeout(() => setUndo(null), 7000);
  }

  function handleUndo() {
    if (!undo) return;
    const item = undo;
    clearTimeout(undoTimer.current);
    setUndo(null);
    setItems((prev) => (prev.some((i) => i.id === item.id) ? prev : [...prev, item]));
    startTransition(() => { addWatchItem(item); });
    toast(`Restored “${item.title}”`);
  }

  const dragging = draggingId ? items.find((i) => i.id === draggingId) ?? null : null;
  const openItem = openId ? items.find((i) => i.id === openId) ?? null : null;

  const counts = {
    watching: ofType.filter((i) => i.status === "watching").length,
    want: ofType.filter((i) => i.status === "want").length,
    watched: ofType.filter((i) => i.status === "watched").length,
  };

  return (
    <div className="cinema">
      {/* ── Hero ── */}
      <div className="cinema-hero px-5 sm:px-10 pt-10 pb-8 text-center overflow-hidden rounded-t-[1.25rem]">
        <Sunburst className="absolute left-1/2 -translate-x-1/2 bottom-0 w-[640px] max-w-none text-[#c9a96a] opacity-[0.16] pointer-events-none" />
        <div className="relative">
          <PopcornLine size={34} className="mx-auto text-[#c9a96a]" />
          <p className="cinema-smallcaps cinema-gold mt-3">The Screening Room</p>
          <h1 className="cinema-font-marquee text-4xl sm:text-6xl font-light text-[#efe6d6] mt-2 tracking-tight">
            Movies <span className="italic text-[#dcc394]">&amp;</span> Television
          </h1>
          <div className="flex items-center justify-center gap-3 mt-4 text-[#c9a96a]">
            <span className="cinema-rule w-16 sm:w-24" />
            <Diamond />
            <span className="cinema-rule w-16 sm:w-24" />
          </div>
          <p className="cinema-smallcaps cinema-muted mt-4 flex flex-wrap justify-center gap-x-4 gap-y-1">
            <span className="whitespace-nowrap">{counts.watching} now showing</span>
            <span className="whitespace-nowrap">{counts.want} coming soon</span>
            <span className="whitespace-nowrap">{counts.watched} in the library</span>
          </p>
        </div>
      </div>

      <div className="px-3 sm:px-8 pb-8 pt-6">
        {!streaming && (
          <div className="mb-4 rounded-lg cinema-chip px-4 py-2.5 text-xs">
            Posters and streaming logos are off: this deployment doesn&apos;t have a <code className="font-mono">TMDB_API_KEY</code>.
            Add it in Vercel (Settings → Environment Variables, Production checked), then redeploy.
          </div>
        )}

        {/* View switch: what's on now vs. the Library of everything watched.
            The Library tab also takes a dragged card to mark it watched. */}
        <div className="grid grid-cols-2 sm:flex sm:justify-center sm:gap-12 mb-5 sm:mb-6 border-b border-[#c9a96a]/20" role="tablist" aria-label="View">
          {([
            { key: "now", label: "Now & Next", icon: Clapperboard, count: counts.watching + counts.want },
            { key: "library", label: "The Library", icon: LibraryIcon, count: counts.watched },
          ] as const).map((v) => {
            const active = view === v.key;
            const dropTarget = v.key === "library" && !!dragging && dragging.status !== "watched";
            return (
              <button key={v.key} role="tab" aria-selected={active} onClick={() => setView(v.key)}
                onDragOver={(e) => { if (dropTarget) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setLibDropOver(true); } }}
                onDragLeave={() => setLibDropOver(false)}
                onDrop={(e) => { e.preventDefault(); setLibDropOver(false); if (dropTarget) handleMove(dragging!.id, "watched"); setDraggingId(null); }}
                className={cn("flex items-center justify-center gap-2 pb-3 pt-1 px-2 border-b-2 -mb-px transition-colors whitespace-nowrap",
                  active ? "border-[#c9a96a] text-[#efe6d6]" : "border-transparent cinema-muted hover:text-[#dcc394]",
                  dropTarget && "rounded-t-lg border-dashed !border-[#c9a96a]/60 text-[#dcc394]",
                  dropTarget && libDropOver && "bg-[#c9a96a]/10")}>
                <v.icon size={16} className={cn("shrink-0", active && "text-[#c9a96a]")} />
                <span className="cinema-font-marquee italic text-lg sm:text-2xl leading-none">
                  {dropTarget ? "Drop to mark watched" : v.label}
                </span>
                <span className="text-[11px] text-[#c9a96a] not-italic">{v.count}</span>
              </button>
            );
          })}
        </div>

        {/* Toolbar: TV / Movies toggle, sort, refresh, search */}
        <div className="flex items-center gap-2 sm:gap-3 mb-4 flex-wrap">
          <div className="flex rounded-full overflow-hidden cinema-chip p-1 gap-1">
            {(["tv", "movie"] as const).map((t) => {
              const { plural, icon: Icon } = TYPE_LABEL[t];
              const count = items.filter((i) => i.type === t).length;
              const active = type === t;
              return (
                <button key={t} onClick={() => setType(t)}
                  className={cn("flex items-center gap-2 px-4 py-1.5 rounded-full text-sm transition-colors",
                    active ? "cinema-chip-active" : "text-[#efe6d6] hover:text-[#dcc394]")}>
                  <Icon size={15} />
                  <span className="cinema-font-marquee text-[15px]">{plural}</span>
                  <span className={cn("text-[11px] px-1.5 rounded-full", active ? "bg-[#c9a96a]/20" : "bg-[#efe6d6]/10")}>{count}</span>
                </button>
              );
            })}
          </div>

          <button onClick={() => setSpotlightOnly((v) => !v)} aria-pressed={spotlightOnly}
            title="Show only titles you've spotlighted"
            className={cn("flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium sm:order-last", spotlightOnly ? "cinema-chip-active" : "cinema-chip")}>
            <Bookmark size={13} className={cn(spotlightOnly && "fill-[#c9a96a]")} /> Spotlight
            <span className="text-[10px] opacity-75">{ofType.filter((i) => i.spotlight).length}</span>
          </button>

          <label className="flex items-center gap-1.5 pl-3 pr-2 py-2 rounded-lg text-xs cinema-chip cursor-pointer sm:order-last">
            <ArrowUpDown size={13} className="cinema-muted" />
            <span className="sr-only">Sort by</span>
            <select value={inLibrary ? libSort : sort} onChange={(e) => (inLibrary ? setLibSort : setSort)(e.target.value as SortKey)}
              className="bg-transparent text-[#efe6d6] text-xs pr-1 focus:outline-none cursor-pointer appearance-none">
              {SORTS.map((s) => (
                <option key={s.key} value={s.key} className="bg-[#1c1916]">
                  {inLibrary && s.key === "recent" ? "Recently finished" : s.label}
                </option>
              ))}
            </select>
            <ChevronDown size={12} className="cinema-muted pointer-events-none" />
          </label>


          {streaming && (
            <button onClick={handleRefreshAll} disabled={detecting.size > 0}
              title="Check every title again for where it streams now"
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium cinema-chip disabled:opacity-50 sm:order-last">
              <RefreshCw size={13} className={cn(detecting.size > 0 && "animate-spin")} /> <span className="hidden sm:inline">Update platforms</span><span className="sr-only sm:hidden">Update platforms</span>
            </button>
          )}
          <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[180px] sm:max-w-xs sm:ml-auto">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 cinema-muted" />
            <input value={inLibrary ? libQuery : query} onChange={(e) => (inLibrary ? setLibQuery : setQuery)(e.target.value)}
              placeholder={inLibrary ? "Search your library…" : "Search titles or platforms…"}
              className="w-full cinema-input pl-8 pr-7 py-2 text-sm" />
            {(inLibrary ? libQuery : query) && (
              <button onClick={() => (inLibrary ? setLibQuery : setQuery)("")} className="absolute right-2 top-1/2 -translate-y-1/2 cinema-muted" title="Clear search">
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 mb-5 overflow-x-auto sm:flex-wrap pb-1 -mx-1 px-1" aria-label="Filter by streaming service">
          <span className="cinema-smallcaps cinema-muted mr-2 shrink-0">Streaming on</span>
          <button onClick={() => setPlatform(null)}
            className={cn("px-3 py-1.5 rounded-full text-xs font-medium shrink-0", !activeService ? "cinema-chip-active" : "cinema-chip")}>
            All
          </button>
          {services.map((svc) => {
            const active = activeService?.name === svc.name;
            return (
              <button key={svc.name} onClick={() => setPlatform(active ? null : svc.name)}
                className={cn("flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-xs font-medium shrink-0",
                  active ? "cinema-chip-active" : "cinema-chip", !svc.count && !active && "opacity-50")}>
                {svc.logo
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={svc.logo} alt="" className="w-5 h-5 rounded-full object-cover" />
                  : <span className="w-5 h-5 rounded-full bg-[#c9a96a]/15 flex items-center justify-center text-[10px] font-bold">{svc.name[0]}</span>}
                {svc.name}
                <span className="text-[10px] opacity-75">{svc.count}</span>
              </button>
            );
          })}
        </div>

        {/* Phone and tablet: one list at a time */}
        {!inLibrary && <>
        <div className="lg:hidden grid grid-cols-2 mb-4 border-b border-[#c9a96a]/20" role="tablist">
          {NOW_STATUSES.map((s) => {
            const active = mobileTab === s.key;
            return (
              <button key={s.key} role="tab" aria-selected={active} onClick={() => setMobileTab(s.key)}
                className={cn("pb-2.5 pt-1 text-center border-b-2 -mb-px transition-colors", active ? "border-[#c9a96a]" : "border-transparent")}>
                <span className="block cinema-smallcaps !text-[9px] !tracking-[0.2em]" style={{ color: active ? STATUS_ACCENT[s.key] : undefined }}>{s.kicker}</span>
                <span className={cn("block cinema-font-marquee italic text-[16px] mt-0.5 leading-tight", active ? "text-[#efe6d6]" : "cinema-muted")}>
                  {s.short}
                  <span className="not-italic text-[13px] text-[#c9a96a] ml-1">{byStatus(s.key).length}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {NOW_STATUSES.map((s) => (
            <div key={s.key} className={cn(mobileTab !== s.key && "hidden lg:block")}>
              <StatusColumn status={s} type={type} items={byStatus(s.key)}
                detecting={detecting} streaming={streaming} dragging={dragging}
                onAdd={handleAdd} onUpdate={handleSaveDetails} onMove={handleMove} onDelete={handleDelete} onRedetect={handleRedetect}
                onDragStart={setDraggingId} onDragEnd={() => setDraggingId(null)} />
            </div>
          ))}
        </div>
        </>}

        {inLibrary && (
          <LibraryView items={byStatus("watched")} total={counts.watched} type={type} streaming={streaming}
            filtering={!!q || !!activeService || spotlightOnly} onAdd={handleAdd} onOpen={setOpenId} />
        )}
      </div>

      {openItem && (
        <DetailsDialog onClose={() => setOpenId(null)}>
          <WatchCard item={openItem} detecting={detecting.has(openItem.id)} streaming={streaming}
            onUpdate={handleSaveDetails} onMove={(id, st) => { handleMove(id, st); setOpenId(null); }}
            onDelete={(id) => { handleDelete(id); setOpenId(null); }} onRedetect={handleRedetect}
            onDragStart={() => {}} onDragEnd={() => {}} />
        </DetailsDialog>
      )}

      {/* Undo bar */}
      {undo && (
        <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-24 md:bottom-8 z-50 flex items-center gap-3 rounded-full border border-[#c9a96a]/30 bg-[#1c1916] pl-4 pr-1.5 py-1.5 shadow-2xl shadow-black/50 text-sm text-[#efe6d6]">
          <span className="max-w-[55vw] truncate">Removed “{undo.title}”</span>
          <button onClick={handleUndo} className="flex items-center gap-1.5 rounded-full cinema-btn-gold px-3 py-1 text-xs font-semibold">
            <Undo2 size={12} /> Undo
          </button>
        </div>
      )}
    </div>
  );
}
