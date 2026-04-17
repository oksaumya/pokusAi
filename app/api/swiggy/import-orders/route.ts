import { NextResponse } from "next/server";
import { scrapeSwiggyOrders } from "@/lib/scraper/swiggyOrderScraper";
import { mapScrapedOrders } from "@/lib/scraper/swiggyOrderMapper";
import { insertScrapedFoodOrder, cleanupCorruptedOrders } from "@/lib/db/queries/food";
import {
  insertScrapeSession,
  completeScrapeSession,
} from "@/lib/db/queries/rides";
import { hasSwiggySession } from "@/lib/scraper/swiggyAuth";

export const runtime = "nodejs";

/** POST /api/swiggy/import-orders — scrape and import Swiggy order history */
export async function POST(request: Request) {
  if (!hasSwiggySession()) {
    return NextResponse.json(
      { error: "Not authenticated. Call POST /api/swiggy/auth first." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const maxOrders = (body as { maxOrders?: number }).maxOrders ?? 60;

    // Clean up any previously corrupted data before importing
    const cleaned = cleanupCorruptedOrders();

    const sessionId = insertScrapeSession("food_order_history", Date.now());

    const scrapedOrders = await scrapeSwiggyOrders(maxOrders);

    if (scrapedOrders.length === 0) {
      completeScrapeSession(sessionId, 0);
      return NextResponse.json({
        success: false,
        scraped: 0,
        mapped: 0,
        imported: 0,
        cleaned,
        sessionId,
        message:
          "No orders could be scraped. " +
          "Both API intercept and DOM fallback returned 0 orders. " +
          "Swiggy's page/API structure may have changed, or there are no orders in your history.",
        warnings: [
          "No order data found — check if you are logged in and have order history on Swiggy.",
          "If this persists, try re-authenticating via POST /api/swiggy/auth.",
        ],
      });
    }

    // Determine extraction method from first order
    const extractionMethod = scrapedOrders[0]?.extractionMethod ?? "unknown";

    const mappedRows = mapScrapedOrders(scrapedOrders);

    let imported = 0;
    let duplicates = 0;
    for (const row of mappedRows) {
      if (insertScrapedFoodOrder(row)) {
        imported++;
      } else {
        duplicates++;
      }
    }

    completeScrapeSession(sessionId, imported);

    // Build warnings
    const warnings: string[] = [];
    const unmapped = scrapedOrders.length - mappedRows.length;
    if (unmapped > 0) {
      warnings.push(
        `${unmapped} order(s) rejected during validation (corrupted restaurant names, ₹0 with generic items, etc.)`
      );
    }
    if (duplicates > 0) {
      warnings.push(`${duplicates} order(s) already existed in the database (duplicates skipped)`);
    }
    if (cleaned > 0) {
      warnings.push(`${cleaned} previously corrupted order(s) were cleaned up before import`);
    }

    const zeroTotal = scrapedOrders.filter((o) => o.totalAmount === 0).length;
    if (zeroTotal > 0 && extractionMethod === "dom_fallback") {
      warnings.push(
        `${zeroTotal} order(s) have total=₹0 — price extraction may have failed (used DOM fallback)`
      );
    }

    return NextResponse.json({
      success: imported > 0 || mappedRows.length > 0,
      scraped: scrapedOrders.length,
      mapped: mappedRows.length,
      imported,
      duplicates,
      cleaned,
      extractionMethod,
      sessionId,
      ...(warnings.length > 0 && { warnings }),
      ...(imported === 0 && mappedRows.length > 0 && {
        message: "All scraped orders already exist in the database.",
      }),
    });
  } catch (err) {
    return NextResponse.json(
      { error: String(err) },
      { status: 500 }
    );
  }
}
