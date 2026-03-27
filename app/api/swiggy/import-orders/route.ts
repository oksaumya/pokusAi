import { NextResponse } from "next/server";
import { scrapeSwiggyOrders } from "@/lib/scraper/swiggyOrderScraper";
import { mapScrapedOrders } from "@/lib/scraper/swiggyOrderMapper";
import { insertScrapedFoodOrder } from "@/lib/db/queries/food";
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

    const sessionId = insertScrapeSession("food_order_history", Date.now());

    const scrapedOrders = await scrapeSwiggyOrders(maxOrders);
    const mappedRows = mapScrapedOrders(scrapedOrders);

    let imported = 0;
    for (const row of mappedRows) {
      if (insertScrapedFoodOrder(row)) imported++;
    }

    completeScrapeSession(sessionId, imported);

    return NextResponse.json({
      success: true,
      scraped: scrapedOrders.length,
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
