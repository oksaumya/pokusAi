import { NextResponse } from "next/server";
import { scrapeUberTrips } from "@/lib/scraper/uberTripScraper";
import { mapScrapedTrips } from "@/lib/scraper/uberTripMapper";
import {
  insertScrapedRide,
  insertScrapeSession,
  completeScrapeSession,
} from "@/lib/db/queries/rides";
import { hasStorageState } from "@/lib/scraper/browserManager";

export const runtime = "nodejs";

/** POST /api/uber/import-trips — scrape and import Uber trip history */
export async function POST(request: Request) {
  if (!hasStorageState()) {
    return NextResponse.json(
      { error: "Not authenticated. Call POST /api/uber/auth first." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const maxTrips = (body as { maxTrips?: number }).maxTrips ?? 60;

    const sessionId = insertScrapeSession("trip_history", Date.now());

    // Scrape trips from Uber
    const scrapedTrips = await scrapeUberTrips(maxTrips);

    // Map to DB schema
    const mappedRows = mapScrapedTrips(scrapedTrips);

    // Insert into DB, deduplicating by uber_trip_id
    let imported = 0;
    for (const row of mappedRows) {
      if (insertScrapedRide(row)) imported++;
    }

    completeScrapeSession(sessionId, imported);

    return NextResponse.json({
      success: true,
      scraped: scrapedTrips.length,
      mapped: mappedRows.length,
      imported,
      sessionId,
    });
  } catch (err) {
    return NextResponse.json(
      { error: String(err) },
      { status: 500 }
    );
  }
}
