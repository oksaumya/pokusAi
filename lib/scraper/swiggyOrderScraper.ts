import { getSwiggyContext } from "./swiggyAuth";
import { logger } from "../utils/logger";

export interface ScrapedOrder {
  swiggyOrderId: string;
  timestamp: number;
  restaurantName: string;
  cuisineType: string;
  items: Array<{ name: string; price: number }>;
  totalAmount: number;
  deliveryMin: number;
  platform: string;
  extractionMethod: "api_intercept" | "dom_fallback";
}

/** Known Swiggy UI strings that are NOT restaurant names */
const UI_TEXT_BLOCKLIST = new Set([
  "my account", "view details", "sign in", "login", "logout",
  "help", "support", "reorder", "delivered", "cancelled",
  "show more", "load more", "view more", "swiggy", "cart",
  "search", "offers", "my orders", "track order", "home",
  "re-order", "view order details", "rate order",
]);

const MONTH_MAP: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

// ──────────────────────────────────────────────────────────────
// Date parsing (unchanged — handles relative + absolute formats)
// ──────────────────────────────────────────────────────────────

function parseSwiggyDate(text: string): number | null {
  if (!text) return null;
  const now = Date.now();
  const lower = text.trim().toLowerCase();

  if (lower.includes("today")) return now;
  if (lower.includes("yesterday")) return now - 86_400_000;

  const daysAgo = lower.match(/(\d+)\s*days?\s*ago/);
  if (daysAgo) return now - parseInt(daysAgo[1]) * 86_400_000;

  const weeksAgo = lower.match(/(\d+)\s*weeks?\s*ago/);
  if (weeksAgo) return now - parseInt(weeksAgo[1]) * 7 * 86_400_000;

  const monthsAgo = lower.match(/(\d+)\s*months?\s*ago/);
  if (monthsAgo) return now - parseInt(monthsAgo[1]) * 30 * 86_400_000;

  // "15 Dec 2024"
  const dmy = text.match(/(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})/i);
  if (dmy) {
    return new Date(parseInt(dmy[3]), MONTH_MAP[dmy[2].toLowerCase()], parseInt(dmy[1])).getTime();
  }

  // "Dec 15, 2024"
  const mdy = text.match(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2}),?\s*(\d{4})/i);
  if (mdy) {
    return new Date(parseInt(mdy[3]), MONTH_MAP[mdy[1].toLowerCase()], parseInt(mdy[2])).getTime();
  }

  // "15 Dec" (no year)
  const dm = text.match(/(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i);
  if (dm) {
    const year = new Date().getFullYear();
    const ts = new Date(year, MONTH_MAP[dm[2].toLowerCase()], parseInt(dm[1])).getTime();
    return ts > now
      ? new Date(year - 1, MONTH_MAP[dm[2].toLowerCase()], parseInt(dm[1])).getTime()
      : ts;
  }

  // ISO / epoch
  const native = Date.parse(text);
  return isNaN(native) ? null : native;
}

// ──────────────────────────────────────────────────────────────
// Strategy 1: Intercept Swiggy's internal /dapi/order/ API
// ──────────────────────────────────────────────────────────────

interface ApiOrder {
  orderId: string;
  restaurantName: string;
  cuisineType: string;
  items: Array<{ name: string; price: number }>;
  totalAmount: number;
  deliveryMin: number;
  timestamp: number;
}

/**
 * Parse orders from Swiggy's internal API JSON response.
 * Swiggy's API returns structured order data — field names may vary,
 * so we try multiple known field paths with discovery logging.
 */
function parseApiResponse(json: unknown): ApiOrder[] {
  const orders: ApiOrder[] = [];

  if (!json || typeof json !== "object") return orders;
  const data = json as Record<string, unknown>;

  // Swiggy nests orders in various paths — try common ones
  let rawOrders: unknown[] = [];

  if (Array.isArray(data.orders)) {
    rawOrders = data.orders;
  } else if (data.data && typeof data.data === "object") {
    const inner = data.data as Record<string, unknown>;
    if (Array.isArray(inner.orders)) {
      rawOrders = inner.orders;
    } else if (Array.isArray(inner.allOrders)) {
      rawOrders = inner.allOrders;
    }
  } else if (data.statusMessage === "success" && data.data) {
    // Another Swiggy API pattern
    const inner = data.data as Record<string, unknown>;
    for (const key of Object.keys(inner)) {
      if (Array.isArray(inner[key])) {
        rawOrders = inner[key] as unknown[];
        break;
      }
    }
  }

  if (rawOrders.length === 0) {
    // Discovery logging: show top-level keys so dev can update field paths
    const topKeys = Object.keys(data).slice(0, 15);
    let dataKeys: string[] = [];
    if (data.data && typeof data.data === "object") {
      dataKeys = Object.keys(data.data as Record<string, unknown>).slice(0, 15);
    }
    logger.info(
      "swiggyOrderScraper",
      `API response structure — top keys: [${topKeys.join(", ")}]` +
      (dataKeys.length > 0 ? `, data keys: [${dataKeys.join(", ")}]` : "") +
      `. Sample: ${JSON.stringify(data).substring(0, 300)}`
    );
    return orders;
  }

  for (const raw of rawOrders) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;

    // Extract order ID — try multiple field names
    const orderId = String(
      o.order_id ?? o.orderId ?? o.id ?? o.order_uuid ?? ""
    );

    // Extract restaurant name
    const restaurantName = String(
      o.restaurant_name ??
      o.restaurantName ??
      (o.restaurant && typeof o.restaurant === "object" ? (o.restaurant as Record<string, unknown>).name : undefined) ??
      o.resName ??
      ""
    ).trim();

    // Extract cuisine
    const cuisineType = String(
      o.restaurant_cuisine ??
      o.cuisineType ??
      o.cuisine ??
      (o.restaurant && typeof o.restaurant === "object" ? (o.restaurant as Record<string, unknown>).cuisine : undefined) ??
      ""
    ).trim();

    // Extract items
    const items: Array<{ name: string; price: number }> = [];
    const rawItems = o.order_items ?? o.orderItems ?? o.items ?? o.order_details ?? [];
    if (Array.isArray(rawItems)) {
      for (const item of rawItems) {
        if (item && typeof item === "object") {
          const i = item as Record<string, unknown>;
          const name = String(i.name ?? i.item_name ?? i.itemName ?? "").trim();
          const price = Number(
            i.final_price ?? i.price ?? i.total_price ?? i.subtotal ?? i.item_total ?? 0
          );
          if (name) items.push({ name, price });
        }
      }
    }

    // Extract total
    const totalAmount = Number(
      o.order_total ?? o.total_amount ?? o.totalAmount ?? o.payable_amount ??
      o.order_total_with_tip ?? o.bill_total ?? o.net_total ?? 0
    );

    // Extract delivery time
    const deliveryMin = Number(
      o.delivery_time_in_seconds ? Number(o.delivery_time_in_seconds) / 60 :
      o.actual_sla_time ?? o.delivery_time ?? o.mCancellationTime ?? 30
    );

    // Extract timestamp
    let timestamp = 0;
    const rawTime = o.order_time ?? o.ordered_time ?? o.created_at ?? o.order_date ?? "";
    if (typeof rawTime === "number") {
      // Epoch seconds or milliseconds
      timestamp = rawTime > 1e12 ? rawTime : rawTime * 1000;
    } else if (typeof rawTime === "string" && rawTime) {
      const parsed = parseSwiggyDate(rawTime);
      if (parsed !== null) timestamp = parsed;
      else {
        const nativeParsed = Date.parse(rawTime);
        if (!isNaN(nativeParsed)) timestamp = nativeParsed;
      }
    }

    // Skip if we can't identify the restaurant
    if (!restaurantName || UI_TEXT_BLOCKLIST.has(restaurantName.toLowerCase())) {
      continue;
    }

    orders.push({
      orderId: orderId || `api-${orders.length}`,
      restaurantName,
      cuisineType,
      items: items.length > 0 ? items : totalAmount > 0
        ? [{ name: `${restaurantName} order`, price: totalAmount }]
        : [],
      totalAmount,
      deliveryMin: Math.round(deliveryMin),
      timestamp,
    });
  }

  return orders;
}

// ──────────────────────────────────────────────────────────────
// Strategy 2: DOM fallback (kept as safety net, with blocklist)
// ──────────────────────────────────────────────────────────────

function isValidRestaurantName(name: string): boolean {
  if (!name || name.length <= 2) return false;
  if (UI_TEXT_BLOCKLIST.has(name.toLowerCase())) return false;
  // Reject strings that look like dates or status text
  if (/^(delivered|cancelled|order\s*#|pending)/i.test(name)) return false;
  return true;
}

// ──────────────────────────────────────────────────────────────
// Main export
// ──────────────────────────────────────────────────────────────

export async function scrapeSwiggyOrders(maxOrders = 60): Promise<ScrapedOrder[]> {
  logger.info("swiggyOrderScraper", `Scraping up to ${maxOrders} orders...`);

  const context = await getSwiggyContext();
  const page = await context.newPage();

  try {
    // ── Strategy 1: Intercept /dapi/order/ API responses ──────
    const apiResponses: unknown[] = [];

    page.on("response", async (response) => {
      const url = response.url();
      if (
        url.includes("/dapi/order/") &&
        response.status() === 200 &&
        response.headers()["content-type"]?.includes("json")
      ) {
        try {
          const json = await response.json();
          apiResponses.push(json);
          logger.debug("swiggyOrderScraper", `Intercepted API response from: ${url}`);
        } catch {
          // Response wasn't JSON — skip
        }
      }
    });

    // Navigate to orders page (triggers the API calls we intercept)
    await page.goto("https://www.swiggy.com/my-account/orders", {
      waitUntil: "networkidle",
      timeout: 25_000,
    });

    if (page.url().includes("login")) {
      throw new Error("Session expired — please re-authenticate via /api/swiggy/auth");
    }

    // Scroll to trigger pagination API calls
    let previousHeight = 0;
    let scrollAttempts = 0;
    const MAX_SCROLL = 15;

    while (scrollAttempts < MAX_SCROLL) {
      const showMoreBtn = page.locator(
        'button:has-text("Show More"), button:has-text("Load More"), button:has-text("View More"), [class*="showMore"], [class*="loadMore"]'
      );
      try {
        await showMoreBtn.first().click({ timeout: 2000 });
        await page.waitForTimeout(2000);
      } catch {
        const currentHeight = await page.evaluate(() => document.body.scrollHeight);
        if (currentHeight === previousHeight) break;
        previousHeight = currentHeight;
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(2000 + Math.random() * 1000);
      }
      scrollAttempts++;
    }

    // Small wait for any trailing API responses
    await page.waitForTimeout(1500);

    // ── Parse intercepted API data ──────────────────────────
    let apiOrders: ApiOrder[] = [];
    for (const resp of apiResponses) {
      const parsed = parseApiResponse(resp);
      apiOrders.push(...parsed);
    }

    // Deduplicate by orderId
    const seen = new Set<string>();
    apiOrders = apiOrders.filter((o) => {
      if (seen.has(o.orderId)) return false;
      seen.add(o.orderId);
      return true;
    });

    if (apiOrders.length > 0) {
      logger.info(
        "swiggyOrderScraper",
        `API intercept: extracted ${apiOrders.length} orders from ${apiResponses.length} API response(s)`
      );

      return apiOrders.slice(0, maxOrders).map((o) => ({
        swiggyOrderId: o.orderId,
        timestamp: o.timestamp || Date.now(),
        restaurantName: o.restaurantName,
        cuisineType: o.cuisineType || inferCuisine(o.restaurantName, o.items),
        items: o.items,
        totalAmount: o.totalAmount,
        deliveryMin: o.deliveryMin || 30,
        platform: "swiggy",
        extractionMethod: "api_intercept" as const,
      }));
    }

    logger.warn(
      "swiggyOrderScraper",
      `API intercept found 0 orders from ${apiResponses.length} response(s). ` +
      `Falling back to DOM parsing. Swiggy's API structure may have changed.`
    );

    // ── Strategy 2: DOM fallback with blocklist validation ─────
    const orders = await page.evaluate((limit: number) => {
      const results: Array<{
        orderId: string;
        restaurantName: string;
        dateText: string;
        items: Array<{ name: string; price: number }>;
        total: number;
        cuisineType: string;
      }> = [];

      // Try structured elements first
      const orderCards = document.querySelectorAll(
        '[class*="orderCard"], [class*="order-card"], [class*="OrderCard"], ' +
        '[data-testid*="order"], [class*="order_card"], [class*="styles_container"]'
      );

      if (orderCards.length > 0) {
        for (const card of Array.from(orderCards).slice(0, limit)) {
          const text = card.textContent ?? "";

          const nameEl = card.querySelector(
            '[class*="restaurant"], [class*="Restaurant"], [class*="name"], h3, h4'
          );
          const restaurantName = nameEl?.textContent?.trim() ?? "";

          let dateText = "";
          const dateEl = card.querySelector('[class*="date"], [class*="Date"], [class*="time"], time');
          if (dateEl?.textContent?.trim()) {
            dateText = dateEl.textContent.trim();
          }
          if (!dateText) {
            const chunks = text.split(/\s{2,}|\n/).map((l) => l.trim()).filter(Boolean);
            for (const chunk of chunks) {
              if (/today|yesterday|\d+\s*(?:day|week|month)s?\s*ago|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(chunk)) {
                dateText = chunk;
                break;
              }
            }
          }

          const itemEls = card.querySelectorAll('[class*="item"], [class*="Item"], li');
          const items: Array<{ name: string; price: number }> = [];
          for (const el of Array.from(itemEls)) {
            const itemText = el.textContent?.trim() ?? "";
            const priceMatch = itemText.match(/[₹](\d+(?:\.\d+)?)/);
            const price = priceMatch ? parseFloat(priceMatch[1]) : 0;
            const name = itemText.replace(/[₹]\d+(?:\.\d+)?/, "").trim();
            if (name) items.push({ name, price });
          }

          const totalMatch = text.match(/(?:total|amount)[:\s]*[₹]?\s?(\d+(?:\.\d+)?)/i)
            ?? text.match(/[₹]\s?(\d+(?:\.\d+)?)/);
          const total = totalMatch ? parseFloat(totalMatch[1]) : 0;

          const linkEl = card.querySelector("a[href*='order']");
          const orderIdMatch = (linkEl as HTMLAnchorElement)?.href?.match(/order[_-]?id[=\/]([a-zA-Z0-9-]+)/i);
          const orderId = orderIdMatch?.[1] ?? `dom-${results.length}`;

          if (restaurantName) {
            results.push({
              orderId,
              restaurantName,
              dateText,
              items: items.length > 0 ? items : [{ name: "Order", price: total }],
              total,
              cuisineType: "",
            });
          }
        }
      }

      // Text-based fallback
      if (results.length === 0) {
        const bodyText = document.body.innerText;
        const orderBlocks = bodyText.split(/(?=(?:Delivered|Cancelled|Order #))/i);

        for (const block of orderBlocks.slice(0, limit)) {
          const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
          if (lines.length < 2) continue;

          let restaurantName = "";
          let dateText = "";
          const items: Array<{ name: string; price: number }> = [];
          let total = 0;

          for (const line of lines) {
            if (/today|yesterday|\d+\s*(?:day|week|month)s?\s*ago|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(line)) {
              if (!dateText) dateText = line;
              continue;
            }

            const totalMatch = line.match(/[₹]\s?(\d+(?:\.\d+)?)/);
            if (!restaurantName && !totalMatch && line.length > 2 && line.length < 60) {
              restaurantName = line;
              continue;
            }

            if (totalMatch) {
              const price = parseFloat(totalMatch[1]);
              if (price > total) total = price;
              const itemName = line.replace(/[₹]\s?\d+(?:\.\d+)?/, "").replace(/x\s?\d+/, "").trim();
              if (itemName) items.push({ name: itemName, price });
            }
          }

          if (restaurantName) {
            results.push({
              orderId: `parsed-${results.length}`,
              restaurantName,
              dateText,
              items: items.length > 0 ? items : [{ name: "Order", price: total }],
              total,
              cuisineType: "",
            });
          }
        }
      }

      return results;
    }, maxOrders);

    // Filter out UI text that leaked through
    const validOrders = orders.filter((o) => isValidRestaurantName(o.restaurantName));

    if (validOrders.length < orders.length) {
      const rejected = orders.length - validOrders.length;
      logger.warn(
        "swiggyOrderScraper",
        `DOM fallback: rejected ${rejected} order(s) with invalid restaurant names ` +
        `(UI text like "${orders.find((o) => !isValidRestaurantName(o.restaurantName))?.restaurantName}")`
      );
    }

    if (validOrders.length === 0) {
      logger.warn(
        "swiggyOrderScraper",
        "No valid orders found via API intercept or DOM fallback. " +
        "Swiggy's page/API structure may have changed. " +
        "Check the API response structure logs above for debugging."
      );
      return [];
    }

    // Map DOM orders to ScrapedOrder
    const detailedOrders: ScrapedOrder[] = [];
    let skippedDate = 0;

    for (const order of validOrders) {
      const timestamp = parseSwiggyDate(order.dateText);

      if (timestamp === null) {
        logger.warn(
          "swiggyOrderScraper",
          `Could not parse date "${order.dateText || "(empty)"}" for "${order.restaurantName}" — skipping. ` +
          `Expected: "Today", "Yesterday", "X days ago", "15 Dec 2024", "Dec 15, 2024".`
        );
        skippedDate++;
        continue;
      }

      detailedOrders.push({
        swiggyOrderId: order.orderId,
        timestamp,
        restaurantName: order.restaurantName,
        cuisineType: order.cuisineType || inferCuisine(order.restaurantName, order.items),
        items: order.items,
        totalAmount: order.total || order.items.reduce((s, i) => s + i.price, 0),
        deliveryMin: 30,
        platform: "swiggy",
        extractionMethod: "dom_fallback",
      });
    }

    if (skippedDate > 0) {
      logger.warn("swiggyOrderScraper", `Skipped ${skippedDate} order(s): date could not be parsed`);
    }

    logger.info(
      "swiggyOrderScraper",
      `DOM fallback: scraped ${detailedOrders.length} valid orders`
    );
    return detailedOrders;
  } finally {
    await page.close();
  }
}

// ──────────────────────────────────────────────────────────────
// Cuisine inference
// ──────────────────────────────────────────────────────────────

function inferCuisine(
  restaurantName: string,
  items: Array<{ name: string; price: number }>
): string {
  const text = `${restaurantName} ${items.map((i) => i.name).join(" ")}`.toLowerCase();

  if (text.includes("biryani") || text.includes("hyderabadi")) return "Biryani";
  if (text.includes("pizza") || text.includes("domino") || text.includes("papa john")) return "Pizza";
  if (text.includes("burger") || text.includes("mcdonald") || text.includes("kfc")) return "Fast Food";
  if (text.includes("chinese") || text.includes("manchurian") || text.includes("noodle") || text.includes("hakka")) return "Chinese";
  if (text.includes("dosa") || text.includes("idli") || text.includes("south indian") || text.includes("upma")) return "South Indian";
  if (text.includes("north indian") || text.includes("paneer") || text.includes("dal") || text.includes("roti")) return "North Indian";
  if (text.includes("thai") || text.includes("pad")) return "Thai";
  if (text.includes("sushi") || text.includes("japanese")) return "Japanese";
  if (text.includes("cake") || text.includes("dessert") || text.includes("sweet")) return "Desserts";
  if (text.includes("salad") || text.includes("healthy") || text.includes("bowl") || text.includes("quinoa")) return "Healthy";
  if (text.includes("bbq") || text.includes("barbeque") || text.includes("grill")) return "BBQ";
  if (text.includes("momos") || text.includes("tibetan")) return "Tibetan";
  if (text.includes("wrap") || text.includes("shawarma") || text.includes("kebab")) return "Middle Eastern";
  if (text.includes("ice cream") || text.includes("gelato") || text.includes("frozen")) return "Desserts";
  if (text.includes("coffee") || text.includes("cafe") || text.includes("tea") || text.includes("chai")) return "Cafe";
  if (text.includes("thali") || text.includes("curry") || text.includes("masala")) return "Indian";

  return "Other";
}
