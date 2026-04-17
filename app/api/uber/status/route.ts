import { NextResponse } from "next/server";
import { hasStorageState } from "@/lib/scraper/browserManager";
import {
  getRideCountsBySource,
  getLastScrapeSession,
  getScrapedRideSummary,
} from "@/lib/db/queries/rides";

export const runtime = "nodejs";

/** GET /api/uber/status — overview of Uber integration state */
export async function GET() {
  try {
    const connected = hasStorageState();
    const countsBySource = getRideCountsBySource();
    const lastScrape = getLastScrapeSession();
    const rideSummary = getScrapedRideSummary();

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
        scraped: countsBySource["scraped"] ?? 0,
      },
      rideSummary,
    });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
