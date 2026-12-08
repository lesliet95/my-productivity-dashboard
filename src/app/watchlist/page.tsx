export const dynamic = "force-dynamic";

import { Limelight, Bebas_Neue } from "next/font/google";
import { getWatchlist } from "@/lib/actions/watchlist";
import { streamingEnabled } from "@/lib/streaming";
import WatchTracker from "@/components/WatchTracker";

const marquee = Limelight({ weight: "400", subsets: ["latin"], variable: "--font-marquee", display: "swap" });
const display = Bebas_Neue({ weight: "400", subsets: ["latin"], variable: "--font-display", display: "swap" });

export default async function WatchlistPage() {
  const data = await getWatchlist();

  return (
    <div className={`max-w-6xl mx-auto ${marquee.variable} ${display.variable}`}>
      <WatchTracker initialData={data} streaming={streamingEnabled()} />
    </div>
  );
}
