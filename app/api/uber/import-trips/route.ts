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

    if (scrapedTrips.length === 0) {
      completeScrapeSession(sessionId, 0);
      return NextResponse.json({
        success: false,
        scraped: 0,
        mapped: 0,
        imported: 0,
        sessionId,
        message: "No trips could be scraped. The Uber page structure may have changed, or there are no trips in your history.",
        warnings: ["No trip links found on https://riders.uber.com/trips — check if you are logged in and have trip history."],
      });
    }

    // Map to DB schema
    const mappedRows = mapScrapedTrips(scrapedTrips);

    // Insert into DB, deduplicating by uber_trip_id
    let imported = 0;
    let duplicates = 0;
    for (const row of mappedRows) {
      if (insertScrapedRide(row)) {
        imported++;
      } else {
        duplicates++;
      }
    }

    completeScrapeSession(sessionId, imported);

    // Build warnings for the response
    const warnings: string[] = [];
    const unmapped = scrapedTrips.length - mappedRows.length;
    if (unmapped > 0) {
      warnings.push(`${unmapped} trip(s) skipped during mapping (missing fare & duration — may be cancelled trips)`);
    }
    if (duplicates > 0) {
      warnings.push(`${duplicates} trip(s) already existed in the database (duplicates skipped)`);
    }

    const noFare = scrapedTrips.filter(t => t.fare === 0).length;
    if (noFare > 0) {
      warnings.push(`${noFare} trip(s) have fare=₹0 — price could not be extracted from the trip page`);
    }

    const noAddress = scrapedTrips.filter(t => !t.pickupAddress && !t.dropoffAddress).length;
    if (noAddress > 0) {
      warnings.push(`${noAddress} trip(s) have no addresses — address elements not found on trip page`);
    }

    return NextResponse.json({
      success: imported > 0 || mappedRows.length > 0,
      scraped: scrapedTrips.length,
      mapped: mappedRows.length,
      imported,
      duplicates,
      sessionId,
      ...(warnings.length > 0 && { warnings }),
      ...(imported === 0 && mappedRows.length > 0 && {
        message: "All scraped trips already exist in the database.",
      }),
    });
  } catch (err) {
    return NextResponse.json(
      { error: String(err) },
      { status: 500 }
    );
  }
}
