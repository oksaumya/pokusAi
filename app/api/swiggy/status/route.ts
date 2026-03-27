import { NextResponse } from "next/server";
import { hasSwiggySession } from "@/lib/scraper/swiggyAuth";
import { getFoodCountsBySource, getFoodHistoryCount } from "@/lib/db/queries/food";
import { getLastScrapeSession } from "@/lib/db/queries/rides";

export const runtime = "nodejs";

/** GET /api/swiggy/status — overview of Swiggy integration state */
export async function GET() {
  try {
    const connected = hasSwiggySession();
    const totalOrders = getFoodHistoryCount();
    const countsBySource = getFoodCountsBySource();

    // Get the last food-specific scrape session
    const lastScrape = getLastScrapeSession();

    return NextResponse.json({
      swiggy: {
        connected,
        lastScrape: lastScrape
          ? {
              timestamp: lastScrape.started_at,
              ordersImported: lastScrape.trips_imported,
              status: lastScrape.status,
            }
          : null,
      },
      orders: {
        total: totalOrders,
        scraped: countsBySource["scraped"] ?? 0,
        seeded: countsBySource["seed"] ?? 0,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
