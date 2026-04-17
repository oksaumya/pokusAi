import { NextResponse } from "next/server";
import { hasSwiggySession } from "@/lib/scraper/swiggyAuth";
import {
  getFoodCountsBySource,
  getScrapedFoodSummary,
  getDataQualityInfo,
} from "@/lib/db/queries/food";
import { getLastScrapeSession } from "@/lib/db/queries/rides";

export const runtime = "nodejs";

/** GET /api/swiggy/status — overview of Swiggy integration state */
export async function GET() {
  try {
    const connected = hasSwiggySession();
    const countsBySource = getFoodCountsBySource();
    const lastScrape = getLastScrapeSession();
    const foodSummary = getScrapedFoodSummary();
    const dataQuality = getDataQualityInfo();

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
        scraped: countsBySource["scraped"] ?? 0,
      },
      foodSummary,
      dataQuality: {
        totalScraped: dataQuality.totalScraped,
        zeroTotalCount: dataQuality.zeroTotalCount,
        ...(dataQuality.suspiciousNames.length > 0 && {
          suspiciousRestaurants: dataQuality.suspiciousNames,
        }),
        healthy: dataQuality.totalScraped > 0 && dataQuality.zeroTotalCount === 0,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
