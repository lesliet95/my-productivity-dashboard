export const dynamic = "force-dynamic";

import { getWatchlist } from "@/lib/actions/watchlist";
import { streamingEnabled } from "@/lib/streaming";
import WatchTracker from "@/components/WatchTracker";

export default async function WatchlistPage() {
  const data = await getWatchlist();

  return (
    <div className="max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Movies &amp; TV</h1>
        <p className="text-sm text-gray-700 mt-1">What you&apos;re watching, what you&apos;ve finished, and what&apos;s next.</p>
      </div>
      <WatchTracker initialData={data} streaming={streamingEnabled()} />
    </div>
  );
}
