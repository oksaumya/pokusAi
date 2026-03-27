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
}

/**
 * Scrapes order history from Swiggy's "My Orders" page.
 * Swiggy shows past orders at swiggy.com/my-account/orders
 */
export async function scrapeSwiggyOrders(maxOrders = 60): Promise<ScrapedOrder[]> {
  logger.info("swiggyOrderScraper", `Scraping up to ${maxOrders} orders...`);

  const context = await getSwiggyContext();
  const page = await context.newPage();

  try {
    await page.goto("https://www.swiggy.com/my-account/orders", {
      waitUntil: "networkidle",
      timeout: 20_000,
    });

    if (page.url().includes("login")) {
      throw new Error("Session expired — please re-authenticate via /api/swiggy/auth");
    }

    // Wait for order cards to render
    await page.waitForSelector(
      '[class*="order"], [data-testid*="order"], [class*="Order"]',
      { timeout: 10_000 }
    ).catch(() => {
      logger.warn("swiggyOrderScraper", "Primary selectors not found, trying body parse...");
    });

    // Scroll to load more orders (Swiggy uses infinite scroll / "Show More")
    let previousHeight = 0;
    let scrollAttempts = 0;
    const MAX_SCROLL = 15;

    while (scrollAttempts < MAX_SCROLL) {
      // Click "Show More" / "Load More" button if present
      const showMoreBtn = page.locator(
        'button:has-text("Show More"), button:has-text("Load More"), button:has-text("View More"), [class*="showMore"], [class*="loadMore"]'
      );
      try {
        await showMoreBtn.first().click({ timeout: 2000 });
        await page.waitForTimeout(2000);
      } catch {
        // No button — try scrolling
        const currentHeight = await page.evaluate(() => document.body.scrollHeight);
        if (currentHeight === previousHeight) break;
        previousHeight = currentHeight;
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(2000 + Math.random() * 1000);
      }
      scrollAttempts++;
    }

    // Extract order data from the page
    const orders = await page.evaluate((limit: number) => {
      const results: Array<{
        orderId: string;
        restaurantName: string;
        dateText: string;
        items: Array<{ name: string; price: number }>;
        total: number;
        deliveryTime: string;
        cuisineType: string;
      }> = [];

      // Swiggy order cards contain: restaurant name, items, total, date, delivery time
      // Try multiple selector strategies

      // Strategy 1: Look for structured order card elements
      const orderCards = document.querySelectorAll(
        '[class*="orderCard"], [class*="order-card"], [class*="OrderCard"], [data-testid*="order"]'
      );

      if (orderCards.length > 0) {
        for (const card of Array.from(orderCards).slice(0, limit)) {
          const text = card.textContent ?? "";

          // Restaurant name — usually the most prominent text
          const nameEl = card.querySelector(
            '[class*="restaurant"], [class*="Restaurant"], [class*="name"], h3, h4'
          );
          const restaurantName = nameEl?.textContent?.trim() ?? "";

          // Date
          const dateEl = card.querySelector(
            '[class*="date"], [class*="Date"], [class*="time"], time'
          );
          const dateText = dateEl?.textContent?.trim() ?? "";

          // Items
          const itemEls = card.querySelectorAll(
            '[class*="item"], [class*="Item"], li'
          );
          const items: Array<{ name: string; price: number }> = [];
          for (const el of Array.from(itemEls)) {
            const itemText = el.textContent?.trim() ?? "";
            const priceMatch = itemText.match(/[₹](\d+(?:\.\d+)?)/);
            const price = priceMatch ? parseFloat(priceMatch[1]) : 0;
            const name = itemText.replace(/[₹]\d+(?:\.\d+)?/, "").trim();
            if (name) items.push({ name, price });
          }

          // Total
          const totalMatch = text.match(/(?:total|amount)[:\s]*[₹]?\s?(\d+(?:\.\d+)?)/i);
          const total = totalMatch ? parseFloat(totalMatch[1]) : 0;

          // Order ID — from data attributes or URL
          const linkEl = card.querySelector("a[href*='order']");
          const orderIdMatch = (linkEl as HTMLAnchorElement)?.href?.match(/order[_-]?id[=\/]([a-zA-Z0-9-]+)/i);
          const orderId = orderIdMatch?.[1] ?? `order-${results.length}`;

          if (restaurantName) {
            results.push({
              orderId,
              restaurantName,
              dateText,
              items: items.length > 0 ? items : [{ name: "Order", price: total }],
              total,
              deliveryTime: "",
              cuisineType: "",
            });
          }
        }
      }

      // Strategy 2: Fallback — parse from body text using patterns
      if (results.length === 0) {
        const bodyText = document.body.innerText;

        // Swiggy order listing typically shows:
        // Restaurant Name
        // Item1 x 1, Item2 x 2
        // ₹ Total
        // Date
        const orderBlocks = bodyText.split(/(?=(?:Delivered|Cancelled|Order #))/i);

        for (const block of orderBlocks.slice(0, limit)) {
          const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
          if (lines.length < 2) continue;

          // Find restaurant name (typically a line without ₹ or special chars)
          let restaurantName = "";
          const dateText = "";
          const items: Array<{ name: string; price: number }> = [];
          let total = 0;

          for (const line of lines) {
            const totalMatch = line.match(/[₹]\s?(\d+(?:\.\d+)?)/);
            if (totalMatch && !restaurantName) continue;

            if (!restaurantName && line.length > 2 && line.length < 50 && !line.match(/[₹$]/)) {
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
              deliveryTime: "",
              cuisineType: "",
            });
          }
        }
      }

      return results;
    }, maxOrders);

    // Now scrape individual order details for more accurate data
    const detailedOrders: ScrapedOrder[] = [];

    for (const order of orders) {
      let timestamp = 0;

      // Parse date
      if (order.dateText) {
        const parsed = Date.parse(order.dateText);
        if (!isNaN(parsed)) timestamp = parsed;
      }

      // If no date parsed, try to get it from the order detail page
      if (timestamp === 0) {
        // Use approximate date — go back proportionally
        const idx = orders.indexOf(order);
        timestamp = Date.now() - idx * 2 * 86_400_000; // rough estimate: 1 order every 2 days
      }

      detailedOrders.push({
        swiggyOrderId: order.orderId,
        timestamp,
        restaurantName: order.restaurantName,
        cuisineType: order.cuisineType || inferCuisine(order.restaurantName, order.items),
        items: order.items,
        totalAmount: order.total || order.items.reduce((s, i) => s + i.price, 0),
        deliveryMin: 30, // Default — will be refined if we scrape detail pages
        platform: "swiggy",
      });
    }

    logger.info("swiggyOrderScraper", `Successfully scraped ${detailedOrders.length} orders`);
    return detailedOrders;
  } finally {
    await page.close();
  }
}

/**
 * Infer cuisine type from restaurant name and items.
 */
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
  if (text.includes("bbq") || text.includes("barbeque") || text.includes("grill")) return "Indian";

  return "Indian"; // Default for Bangalore
}
