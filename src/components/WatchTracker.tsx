"use client";

import { useState, useTransition } from "react";
import { useToast } from "@/components/ToastProvider";
import {
  addWatchItem, updateWatchItem, deleteWatchItem,
  type WatchItem, type WatchlistData, type WatchStatus, type WatchType,
} from "@/lib/actions/watchlist";
import {
  Tv, Film, Plus, Trash2, Play, Check, Bookmark, Star, Minus, ChevronDown, ChevronUp, Search, X,
} from "lucide-react";
import { cn } from "@/lib/utils";

// ── Constants ──────────────────────────────────────────────────────────────────

const STATUSES: { key: WatchStatus; label: string; empty: string; icon: typeof Play }[] = [
  { key: "watching", label: "Currently watching", empty: "Nothing in progress", icon: Play },
  { key: "want",     label: "Want to watch",      empty: "Add something to look forward to", icon: Bookmark },
  { key: "watched",  label: "Watched",            empty: "Nothing finished yet", icon: Check },
];

const STATUS_ACCENT: Record<WatchStatus, string> = {
  watching: "#a65e46", // bronze
  want:     "#3d6080", // slate
  watched:  "#2f6b4f", // green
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
            className={cn((value ?? 0) >= n ? "fill-amber-500 text-amber-600" : "text-gray-700/40")} />
        </button>
      ))}
    </div>
  );
}

// ── Episode stepper (TV, currently watching) ──────────────────────────────────

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-1 text-xs text-gray-700">
      <span className="font-semibold">{label}</span>
      <button type="button" onClick={() => onChange(Math.max(1, value - 1))}
        className="w-5 h-5 rounded flex items-center justify-center bg-gray-100 hover:bg-gray-200" title={`Previous ${label === "S" ? "season" : "episode"}`}>
        <Minus size={10} />
      </button>
      <span className="w-5 text-center font-semibold tabular-nums text-gray-900">{value}</span>
      <button type="button" onClick={() => onChange(value + 1)}
        className="w-5 h-5 rounded flex items-center justify-center bg-gray-100 hover:bg-gray-200" title={`Next ${label === "S" ? "season" : "episode"}`}>
        <Plus size={10} />
      </button>
    </div>
  );
}

// ── Item card ─────────────────────────────────────────────────────────────────

function WatchCard({ item, onUpdate, onMove, onDelete }: {
  item: WatchItem;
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
    <li className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 shadow-sm">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900 leading-snug break-words">{item.title}</p>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            {item.platform && <span className="badge-pewter">{item.platform}</span>}
            {item.type === "tv" && item.status === "watching" && item.season && (
              <span className="text-xs text-gray-700">S{item.season} · E{item.episode ?? 1}</span>
            )}
            {item.status === "watched" && item.finishedAt && (
              <span className="text-xs text-gray-700">
                Finished {new Date(item.finishedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </span>
            )}
          </div>
        </div>
        <button onClick={() => setOpen((o) => !o)} title={open ? "Close details" : "Edit details"}
          className="p-1 rounded text-gray-700 hover:bg-gray-100 shrink-0">
          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
      </div>

      {item.notes && !open && <p className="text-xs text-gray-700 mt-1.5 whitespace-pre-wrap">{item.notes}</p>}

      {/* Status-specific controls */}
      {item.status === "watching" && item.type === "tv" && (
        <div className="flex items-center gap-3 mt-2">
          <Stepper label="S" value={item.season ?? 1}
            onChange={(v) => onUpdate(item.id, { season: v, episode: 1 })} />
          <Stepper label="E" value={item.episode ?? 1}
            onChange={(v) => onUpdate(item.id, { season: item.season ?? 1, episode: v })} />
        </div>
      )}
      {item.status === "watched" && (
        <div className="mt-1.5">
          <StarRating value={item.rating} onChange={(v) => onUpdate(item.id, { rating: v })} />
        </div>
      )}

      {/* Move + delete */}
      <div className="flex items-center gap-1.5 mt-2 flex-wrap">
        {moves.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => onMove(item.id, key)}
            className="flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-md bg-gray-100 text-gray-800 hover:bg-gray-200 transition-colors">
            <Icon size={11} style={{ color: STATUS_ACCENT[key] }} />
            {key === "watched" ? "Mark watched" : key === "watching" ? "Start watching" : "Want to watch"}
            <span className="sr-only">{label}</span>
          </button>
        ))}
        <button onClick={() => onDelete(item.id)} title="Delete"
          className="ml-auto p-1 rounded text-gray-700 hover:text-red-600 transition-colors">
          <Trash2 size={13} />
        </button>
      </div>

      {open && (
        <div className="mt-3 space-y-2 border-t border-gray-200 pt-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title"
            className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-300" />
          <input value={platform} onChange={(e) => setPlatform(e.target.value)} placeholder="Where to watch (Netflix, Max, theater…)"
            className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-300" />
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes" rows={2}
            className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-300 resize-y" />
          <div className="flex justify-end gap-2">
            <button onClick={() => { setTitle(item.title); setPlatform(item.platform ?? ""); setNotes(item.notes ?? ""); setOpen(false); }}
              className="text-xs text-gray-700 px-3 py-1.5 hover:text-gray-900">Cancel</button>
            <button onClick={saveDetails} disabled={!title.trim()} className="btn-primary text-xs px-3 py-1.5 disabled:opacity-50">Save</button>
          </div>
        </div>
      )}
    </li>
  );
}

// ── Column ────────────────────────────────────────────────────────────────────

function StatusColumn({ status, type, items, onAdd, onUpdate, onMove, onDelete }: {
  status: (typeof STATUSES)[number];
  type: WatchType;
  items: WatchItem[];
  onAdd: (title: string, status: WatchStatus) => void;
  onUpdate: (id: string, patch: Partial<WatchItem>, msg?: string) => void;
  onMove: (id: string, status: WatchStatus) => void;
  onDelete: (id: string) => void;
}) {
  const [draft, setDraft] = useState("");
  const Icon = status.icon;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = draft.trim();
    if (!t) return;
    onAdd(t, status.key);
    setDraft("");
  }

  return (
    <section className="card-flat p-4 flex flex-col">
      <div className="flex items-center gap-2 mb-3">
        <span className="w-6 h-6 rounded-md flex items-center justify-center text-white" style={{ background: STATUS_ACCENT[status.key] }}>
          <Icon size={13} />
        </span>
        <h2 className="text-sm font-bold uppercase tracking-wider text-gray-900">{status.label}</h2>
        <span className="badge-bronze ml-auto">{items.length}</span>
      </div>

      <form onSubmit={submit} className="flex gap-1.5 mb-3">
        <input value={draft} onChange={(e) => setDraft(e.target.value)}
          placeholder={`Add a ${TYPE_LABEL[type].singular}…`}
          className="flex-1 min-w-0 border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm text-gray-900 bg-white placeholder:text-gray-700/60 focus:outline-none focus:ring-2 focus:ring-indigo-300" />
        <button type="submit" disabled={!draft.trim()} title="Add"
          className="px-2.5 rounded-lg text-white disabled:opacity-40 transition-opacity" style={{ background: "var(--mahogany)" }}>
          <Plus size={15} />
        </button>
      </form>

      {items.length === 0 ? (
        <p className="text-xs text-gray-700 text-center py-6 italic">{status.empty}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <WatchCard key={item.id} item={item} onUpdate={onUpdate} onMove={onMove} onDelete={onDelete} />
          ))}
        </ul>
      )}
    </section>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function WatchTracker({ initialData }: { initialData: WatchlistData }) {
  const [items, setItems] = useState<WatchItem[]>(initialData.items);
  const [type, setType] = useState<WatchType>("tv");
  const [query, setQuery] = useState("");
  const [, startTransition] = useTransition();
  const { toast } = useToast();

  const q = query.trim().toLowerCase();
  const visible = items.filter((i) => i.type === type && (!q || i.title.toLowerCase().includes(q) || (i.platform ?? "").toLowerCase().includes(q)));

  function handleAdd(title: string, status: WatchStatus) {
    const now = new Date().toISOString();
    const item: WatchItem = {
      id: crypto.randomUUID(), title, type, status, addedAt: now,
      ...(status === "watched" ? { finishedAt: now } : {}),
      ...(status === "watching" && type === "tv" ? { season: 1, episode: 1 } : {}),
    };
    setItems((prev) => [...prev, item]);
    toast(`Added “${title}” ✓`);
    startTransition(() => addWatchItem(item));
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
      ...(status === "watching" && item.type === "tv" && !item.season ? { season: 1, episode: 1 } : {}),
    };
    const label = STATUSES.find((s) => s.key === status)!.label;
    handleUpdate(id, patch, `Moved to ${label} ✓`);
  }

  function handleDelete(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    toast("Removed", "delete");
    startTransition(() => deleteWatchItem(id));
  }

  return (
    <div>
      {/* Toolbar: TV / Movies toggle + search */}
      <div className="flex items-center gap-3 mb-5 flex-wrap">
        <div className="flex rounded-xl overflow-hidden border border-gray-200 bg-white">
          {(["tv", "movie"] as const).map((t) => {
            const { plural, icon: Icon } = TYPE_LABEL[t];
            const count = items.filter((i) => i.type === t).length;
            const active = type === t;
            return (
              <button key={t} onClick={() => setType(t)}
                className={cn("flex items-center gap-2 px-4 py-2 text-sm font-semibold transition-colors", active ? "text-white" : "text-gray-800 hover:bg-gray-100")}
                style={active ? { background: "var(--mahogany)" } : {}}>
                <Icon size={15} />
                {plural}
                <span className={cn("text-[11px] px-1.5 rounded-full", active ? "bg-white/20" : "bg-gray-100")}>{count}</span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[180px] sm:max-w-xs sm:ml-auto">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-700" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search titles…"
            className="w-full border border-gray-200 rounded-lg pl-8 pr-7 py-2 text-sm text-gray-900 bg-white placeholder:text-gray-700/60 focus:outline-none focus:ring-2 focus:ring-indigo-300" />
          {query && (
            <button onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-700" title="Clear search">
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {STATUSES.map((s) => (
          <StatusColumn key={s.key} status={s} type={type}
            items={sortItems(visible.filter((i) => i.status === s.key), s.key)}
            onAdd={handleAdd} onUpdate={handleUpdate} onMove={handleMove} onDelete={handleDelete} />
        ))}
      </div>
    </div>
  );
}
