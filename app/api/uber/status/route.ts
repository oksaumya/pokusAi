import { NextResponse } from "next/server";
import { hasStorageState } from "@/lib/scraper/browserManager";
import {
  getRideCountsBySource,
  getLastScrapeSession,
  getRideHistoryCount,
} from "@/lib/db/queries/rides";

export const runtime = "nodejs";

/** GET /api/uber/status — overview of Uber integration state */
export async function GET() {
  try {
    const connected = hasStorageState();
    const totalRides = getRideHistoryCount();
    const countsBySource = getRideCountsBySource();
    const lastScrape = getLastScrapeSession();

    return NextResponse.json({
      uber: {
        connected,
        lastScrape: lastScrape
          ? {
              timestamp: lastScrape.started_at,
              tripsImported: lastScrape.trips_imported,
              status: lastScrape.status,
            }
          : null,
      },
      rides: {
        total: totalRides,
        scraped: countsBySource["scraped"] ?? 0,
        seeded: countsBySource["seed"] ?? 0,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
