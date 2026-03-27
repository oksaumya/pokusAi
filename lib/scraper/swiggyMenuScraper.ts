import { getSwiggyContext } from "./swiggyAuth";
import { logger } from "../utils/logger";
import type { PlatformFoodOption } from "../live/pricingMock";

export interface SwiggyRestaurantLive {
  restaurantName: string;
  deliveryEta: number;
  deliveryFee: number;
  items: Array<{ name: string; price: number }>;
  totalPrice: number;
  isOpen: boolean;
}

/**
 * Scrapes live restaurant data (menu prices, delivery ETA, fees) from Swiggy.
 * Searches for the restaurant by name and extracts current info.
 */
export async function scrapeSwiggyRestaurant(
  restaurantName: string,
  itemNames: string[]
): Promise<PlatformFoodOption | null> {
  logger.info("swiggyMenuScraper", `Scraping live data for: ${restaurantName}`);

  const context = await getSwiggyContext();
  const page = await context.newPage();

  try {
    // Search for the restaurant on Swiggy
    const searchQuery = encodeURIComponent(restaurantName);
    await page.goto(`https://www.swiggy.com/search?query=${searchQuery}`, {
      waitUntil: "networkidle",
      timeout: 15_000,
    });

    if (page.url().includes("login")) {
      throw new Error("Session expired");
    }

    await page.waitForTimeout(2000 + Math.random() * 1000);

    // Click the first matching restaurant result
    const restaurantLink = page.locator(
      `a[href*="restaurant"], [class*="restaurant"], [class*="RestaurantCard"]`
    ).first();

    try {
      await restaurantLink.click({ timeout: 5000 });
      await page.waitForLoadState("networkidle", { timeout: 10_000 });
    } catch {
      logger.warn("swiggyMenuScraper", "Could not click restaurant link, trying direct page parse");
    }

    await page.waitForTimeout(2000);

    // Extract restaurant info from the page
    const restaurantData = await page.evaluate((targetItems: string[]) => {
      const bodyText = document.body.innerText;

      // Extract delivery time — patterns like "25-30 min", "30 mins"
      let deliveryEta = 30;
      const etaMatch = bodyText.match(/(\d+)\s*[-–]\s*(\d+)\s*min/i);
      if (etaMatch) {
        deliveryEta = Math.round((parseInt(etaMatch[1]) + parseInt(etaMatch[2])) / 2);
      } else {
        const singleEta = bodyText.match(/(\d+)\s*min(?:s|utes)?(?:\s+delivery)?/i);
        if (singleEta) deliveryEta = parseInt(singleEta[1]);
      }

      // Extract delivery fee
      let deliveryFee = 0;
      const feeMatch = bodyText.match(/(?:delivery\s*(?:fee|charge))[:\s]*[₹]\s?(\d+)/i);
      if (feeMatch) {
        deliveryFee = parseInt(feeMatch[1]);
      } else {
        const freeDelivery = bodyText.toLowerCase().includes("free delivery");
        deliveryFee = freeDelivery ? 0 : 30;
      }

      // Check if restaurant is open
      const isOpen = !bodyText.toLowerCase().includes("currently unavailable") &&
        !bodyText.toLowerCase().includes("currently closed") &&
        !bodyText.toLowerCase().includes("not accepting orders");

      // Extract menu items with prices
      const items: Array<{ name: string; price: number }> = [];

      // Look for menu item elements
      const menuItemEls = document.querySelectorAll(
        '[class*="menuItem"], [class*="MenuItem"], [class*="item-card"], [data-testid*="menu-item"], [class*="styles_itemInfo"]'
      );

      if (menuItemEls.length > 0) {
        for (const el of Array.from(menuItemEls)) {
          const text = el.textContent ?? "";
          const nameEl = el.querySelector('[class*="name"], [class*="Name"], h3, h4');
          const priceEl = el.querySelector('[class*="price"], [class*="Price"]');

          const name = nameEl?.textContent?.trim() ?? "";
          const priceMatch = (priceEl?.textContent ?? text).match(/[₹]\s?(\d+)/);
          const price = priceMatch ? parseInt(priceMatch[1]) : 0;

          if (name && price > 0) {
            items.push({ name, price });
          }
        }
      }

      // Fallback: parse menu from body text
      if (items.length === 0) {
        // Look for lines with ₹ prices that could be menu items
        const lines = bodyText.split("\n");
        for (const line of lines) {
          const priceMatch = line.match(/[₹]\s?(\d+)/);
          if (priceMatch) {
            const price = parseInt(priceMatch[1]);
            const name = line.replace(/[₹]\s?\d+/, "").replace(/Add$|ADD$/i, "").trim();
            if (name && name.length > 2 && name.length < 60 && price >= 30 && price <= 2000) {
              items.push({ name, price });
            }
          }
        }
      }

      // Match requested items if possible
      const matchedItems: Array<{ name: string; price: number }> = [];
      for (const targetName of targetItems) {
        const target = targetName.toLowerCase();
        const match = items.find((i) => i.name.toLowerCase().includes(target));
        if (match) {
          matchedItems.push(match);
        }
      }

      // If no matches, use first few items from menu
      const finalItems = matchedItems.length > 0
        ? matchedItems
        : items.slice(0, 3);

      return {
        deliveryEta,
        deliveryFee,
        isOpen,
        items: finalItems,
        totalPrice: finalItems.reduce((s, i) => s + i.price, 0) + deliveryFee,
      };
    }, itemNames);

    if (!restaurantData.isOpen) {
      logger.info("swiggyMenuScraper", `${restaurantName} is currently closed`);
      return null;
    }

    const result: PlatformFoodOption = {
      platform: "swiggy",
      displayName: "Swiggy",
      restaurantName,
      items: restaurantData.items,
      totalPrice: restaurantData.totalPrice,
      deliveryEta: restaurantData.deliveryEta,
      deliveryFee: restaurantData.deliveryFee,
      dataSource: "live" as const,
    };

    logger.info(
      "swiggyMenuScraper",
      `Live data: ${restaurantName} — ETA=${restaurantData.deliveryEta}min, ₹${restaurantData.totalPrice}`
    );

    return result;
  } catch (err) {
    logger.error("swiggyMenuScraper", `Scraping failed for ${restaurantName}`, err);
    return null;
  } finally {
    await page.close();
  }
}
