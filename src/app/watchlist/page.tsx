export const dynamic = "force-dynamic";

import { Cormorant_Garamond } from "next/font/google";
import { getWatchlist } from "@/lib/actions/watchlist";
import { streamingEnabled } from "@/lib/streaming";
import WatchTracker from "@/components/WatchTracker";

const serif = Cormorant_Garamond({
  weight: ["300", "400", "500", "600"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-marquee",
  display: "swap",
});

export default async function WatchlistPage() {
  const data = await getWatchlist();

  return (
    <div className={`max-w-6xl mx-auto ${serif.variable}`}>
      <WatchTracker initialData={data} streaming={streamingEnabled()} />
    </div>
  );
}
