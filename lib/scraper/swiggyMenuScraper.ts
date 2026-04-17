import { getSwiggyContext } from "./swiggyAuth";
import { LOCATIONS } from "../seed/patterns";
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

// Default lat/lng for API calls (Koramangala, Bangalore)
const DEFAULT_LAT = LOCATIONS.home.lat;
const DEFAULT_LNG = LOCATIONS.home.lng;

/**
 * Scrapes live restaurant data from Swiggy using their internal API.
 * Strategy 1: Direct API call via context.request (fastest, no page needed).
 * Strategy 2: Navigate to restaurant page and intercept /dapi/menu/ response.
 * Strategy 3: DOM-based fallback (last resort).
 */
export async function scrapeSwiggyRestaurant(
  restaurantName: string,
  itemNames: string[]
): Promise<PlatformFoodOption | null> {
  logger.info("swiggyMenuScraper", `Fetching live data for: ${restaurantName}`);

  const context = await getSwiggyContext();

  // ── Strategy 1: Direct API calls ──────────────────────────
  try {
    const result = await fetchViaApi(context, restaurantName, itemNames);
    if (result) return result;
  } catch (err) {
    logger.warn("swiggyMenuScraper", `API strategy failed: ${err}`);
  }

  // ── Strategy 2: Navigate + intercept API response ──────────
  try {
    const result = await fetchViaPageIntercept(context, restaurantName, itemNames);
    if (result) return result;
  } catch (err) {
    logger.warn("swiggyMenuScraper", `Page intercept strategy failed: ${err}`);
  }

  logger.warn(
    "swiggyMenuScraper",
    `All strategies failed for "${restaurantName}". Swiggy's API/page structure may have changed.`
  );
  return null;
}

// ──────────────────────────────────────────────────────────────
// Strategy 1: Direct API call
// ──────────────────────────────────────────────────────────────

async function fetchViaApi(
  context: Awaited<ReturnType<typeof getSwiggyContext>>,
  restaurantName: string,
  itemNames: string[]
): Promise<PlatformFoodOption | null> {
  // Search for restaurant
  const searchUrl =
    `https://www.swiggy.com/dapi/restaurants/search/v3?str=${encodeURIComponent(restaurantName)}` +
    `&lat=${DEFAULT_LAT}&lng=${DEFAULT_LNG}`;

  const searchResp = await context.request.get(searchUrl, {
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
    },
    timeout: 10_000,
  });

  if (!searchResp.ok()) {
    logger.warn(
      "swiggyMenuScraper",
      `Search API returned ${searchResp.status()} for "${restaurantName}". ` +
      (searchResp.status() === 403
        ? "Swiggy may be blocking API access — session might need refresh."
        : "Endpoint may have changed.")
    );
    return null;
  }

  const searchJson = await searchResp.json() as Record<string, unknown>;

  // Extract restaurant ID from search results
  const restaurantId = extractRestaurantId(searchJson, restaurantName);
  if (!restaurantId) {
    logger.warn(
      "swiggyMenuScraper",
      `Restaurant "${restaurantName}" not found in search results. ` +
      `Search response keys: [${Object.keys(searchJson).join(", ")}]`
    );
    return null;
  }

  logger.debug("swiggyMenuScraper", `Found restaurant ID: ${restaurantId}`);

  // Fetch menu
  const menuUrl =
    `https://www.swiggy.com/dapi/menu/pl?page-type=REGULAR_MENU&complete-menu=true` +
    `&lat=${DEFAULT_LAT}&lng=${DEFAULT_LNG}&restaurantId=${restaurantId}`;

  const menuResp = await context.request.get(menuUrl, {
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
    },
    timeout: 10_000,
  });

  if (!menuResp.ok()) {
    logger.warn("swiggyMenuScraper", `Menu API returned ${menuResp.status()} for restaurant ${restaurantId}`);
    return null;
  }

  const menuJson = await menuResp.json() as Record<string, unknown>;
  return parseMenuResponse(menuJson, restaurantName, itemNames);
}

// ──────────────────────────────────────────────────────────────
// Strategy 2: Navigate + network intercept
// ──────────────────────────────────────────────────────────────

async function fetchViaPageIntercept(
  context: Awaited<ReturnType<typeof getSwiggyContext>>,
  restaurantName: string,
  itemNames: string[]
): Promise<PlatformFoodOption | null> {
  const page = await context.newPage();

  try {
    let menuJson: Record<string, unknown> | null = null;

    page.on("response", async (response) => {
      const url = response.url();
      if (
        url.includes("/dapi/menu/") &&
        response.status() === 200 &&
        response.headers()["content-type"]?.includes("json")
      ) {
        try {
          menuJson = (await response.json()) as Record<string, unknown>;
        } catch { /* not JSON */ }
      }
    });

    // Search for restaurant and navigate
    const searchQuery = encodeURIComponent(restaurantName);
    await page.goto(`https://www.swiggy.com/search?query=${searchQuery}`, {
      waitUntil: "networkidle",
      timeout: 15_000,
    });

    if (page.url().includes("login")) {
      throw new Error("Session expired");
    }

    await page.waitForTimeout(2000 + Math.random() * 1000);

    // Click first restaurant result
    const restaurantLink = page.locator(
      'a[href*="restaurant"], [class*="restaurant"], [class*="RestaurantCard"]'
    ).first();

    try {
      await restaurantLink.click({ timeout: 5000 });
      await page.waitForLoadState("networkidle", { timeout: 10_000 });
      await page.waitForTimeout(2000);
    } catch {
      logger.warn("swiggyMenuScraper", "Could not click restaurant link");
      return null;
    }

    if (menuJson) {
      logger.info("swiggyMenuScraper", "Intercepted menu API response");
      return parseMenuResponse(menuJson, restaurantName, itemNames);
    }

    // Last resort: DOM-based extraction (kept from original code)
    return await extractFromDom(page, restaurantName, itemNames);
  } finally {
    await page.close();
  }
}

// ──────────────────────────────────────────────────────────────
// JSON parsing helpers
// ──────────────────────────────────────────────────────────────

function extractRestaurantId(searchJson: Record<string, unknown>, targetName: string): string | null {
  // Swiggy search API nests results in various paths
  const data = searchJson.data as Record<string, unknown> | undefined;
  if (!data) return null;

  // Try to find cards/restaurants in the response
  const candidates: Array<Record<string, unknown>> = [];

  // Recursive search for objects with restaurant ID
  function collect(obj: unknown, depth = 0): void {
    if (depth > 8 || !obj || typeof obj !== "object") return;
    if (Array.isArray(obj)) {
      for (const item of obj) collect(item, depth + 1);
      return;
    }
    const record = obj as Record<string, unknown>;
    // Look for objects that have both a name/restaurant_name and id/resId
    if (
      (record.name || record.restaurant_name || record.text) &&
      (record.id || record.resId || record.restaurant_id)
    ) {
      candidates.push(record);
    }
    for (const val of Object.values(record)) {
      collect(val, depth + 1);
    }
  }

  collect(data);

  const target = targetName.toLowerCase();
  for (const c of candidates) {
    const name = String(c.name ?? c.restaurant_name ?? c.text ?? "").toLowerCase();
    if (name.includes(target) || target.includes(name)) {
      return String(c.id ?? c.resId ?? c.restaurant_id ?? "");
    }
  }

  // If no name match, return first candidate
  if (candidates.length > 0) {
    return String(candidates[0].id ?? candidates[0].resId ?? candidates[0].restaurant_id ?? "");
  }

  return null;
}

function parseMenuResponse(
  menuJson: Record<string, unknown>,
  restaurantName: string,
  targetItems: string[]
): PlatformFoodOption | null {
  const data = menuJson.data as Record<string, unknown> | undefined;
  if (!data) {
    logger.warn(
      "swiggyMenuScraper",
      `Menu response has no 'data' field. Keys: [${Object.keys(menuJson).join(", ")}]`
    );
    return null;
  }

  // Extract restaurant info
  let deliveryEta = 30;
  let deliveryFee = 0;
  let isOpen = true;

  // Search for SLA/delivery info
  function findDeliveryInfo(obj: unknown, depth = 0): void {
    if (depth > 6 || !obj || typeof obj !== "object") return;
    if (Array.isArray(obj)) {
      for (const item of obj) findDeliveryInfo(item, depth + 1);
      return;
    }
    const record = obj as Record<string, unknown>;

    // Delivery time (SLA)
    if (record.deliveryTime && typeof record.deliveryTime === "number") {
      deliveryEta = record.deliveryTime as number;
    } else if (record.minDeliveryTime && record.maxDeliveryTime) {
      deliveryEta = Math.round(
        (Number(record.minDeliveryTime) + Number(record.maxDeliveryTime)) / 2
      );
    } else if (record.sla && typeof record.sla === "object") {
      const sla = record.sla as Record<string, unknown>;
      if (sla.deliveryTime) deliveryEta = Number(sla.deliveryTime);
    }

    // Delivery fee
    if (record.deliveryFee !== undefined) {
      deliveryFee = Number(record.deliveryFee) / 100; // Swiggy stores in paise
    } else if (record.feeDetails && typeof record.feeDetails === "object") {
      const fee = record.feeDetails as Record<string, unknown>;
      if (fee.totalFee) deliveryFee = Number(fee.totalFee) / 100;
    }

    // Open status
    if (record.isOpen === false || record.opened === false) {
      isOpen = false;
    }
    if (record.availability && typeof record.availability === "object") {
      const avail = record.availability as Record<string, unknown>;
      if (avail.opened === false) isOpen = false;
    }

    for (const val of Object.values(record)) {
      findDeliveryInfo(val, depth + 1);
    }
  }

  findDeliveryInfo(data);

  if (!isOpen) {
    logger.warn("swiggyMenuScraper", `${restaurantName} is currently closed on Swiggy.`);
    return null;
  }

  // Extract menu items
  const allItems: Array<{ name: string; price: number }> = [];

  function findMenuItems(obj: unknown, depth = 0): void {
    if (depth > 10 || !obj || typeof obj !== "object") return;
    if (Array.isArray(obj)) {
      for (const item of obj) findMenuItems(item, depth + 1);
      return;
    }
    const record = obj as Record<string, unknown>;

    // Look for item cards with name + price
    if (record.name && typeof record.name === "string" && record.price !== undefined) {
      const price = Number(record.price) / 100; // paise to rupees
      if (price > 0 && price < 5000) {
        allItems.push({ name: record.name, price });
      }
    } else if (record.name && typeof record.name === "string" && record.defaultPrice !== undefined) {
      const price = Number(record.defaultPrice) / 100;
      if (price > 0 && price < 5000) {
        allItems.push({ name: record.name, price });
      }
    }

    for (const val of Object.values(record)) {
      findMenuItems(val, depth + 1);
    }
  }

  findMenuItems(data);

  if (allItems.length === 0) {
    logger.warn(
      "swiggyMenuScraper",
      `No menu items extracted from API response for "${restaurantName}". ` +
      `Menu JSON keys at depth 1: [${Object.keys(data).join(", ")}]`
    );
  }

  // Match requested items
  const matchedItems: Array<{ name: string; price: number }> = [];
  for (const targetName of targetItems) {
    const target = targetName.toLowerCase();
    const match = allItems.find((i) => i.name.toLowerCase().includes(target));
    if (match) matchedItems.push(match);
  }

  const finalItems = matchedItems.length > 0
    ? matchedItems
    : allItems.slice(0, 3);

  const totalPrice = finalItems.reduce((s, i) => s + i.price, 0) + deliveryFee;

  const result: PlatformFoodOption = {
    platform: "swiggy",
    displayName: "Swiggy",
    restaurantName,
    items: finalItems,
    totalPrice,
    deliveryEta,
    deliveryFee,
    dataSource: "live" as const,
  };

  logger.info(
    "swiggyMenuScraper",
    `Live data: ${restaurantName} — ETA=${deliveryEta}min, ₹${Math.round(totalPrice)}, ${finalItems.length} items`
  );

  return result;
}

// ──────────────────────────────────────────────────────────────
// DOM fallback (last resort)
// ──────────────────────────────────────────────────────────────

async function extractFromDom(
  page: Awaited<ReturnType<Awaited<ReturnType<typeof getSwiggyContext>>["newPage"]>>,
  restaurantName: string,
  itemNames: string[]
): Promise<PlatformFoodOption | null> {
  logger.info("swiggyMenuScraper", "Falling back to DOM extraction");

  const restaurantData = await page.evaluate((targetItems: string[]) => {
    const bodyText = document.body.innerText;

    let deliveryEta = 30;
    const etaMatch = bodyText.match(/(\d+)\s*[-–]\s*(\d+)\s*min/i);
    if (etaMatch) {
      deliveryEta = Math.round((parseInt(etaMatch[1]) + parseInt(etaMatch[2])) / 2);
    } else {
      const singleEta = bodyText.match(/(\d+)\s*min(?:s|utes)?(?:\s+delivery)?/i);
      if (singleEta) deliveryEta = parseInt(singleEta[1]);
    }

    let deliveryFee = 0;
    const feeMatch = bodyText.match(/(?:delivery\s*(?:fee|charge))[:\s]*[₹]\s?(\d+)/i);
    if (feeMatch) deliveryFee = parseInt(feeMatch[1]);
    else if (bodyText.toLowerCase().includes("free delivery")) deliveryFee = 0;
    else deliveryFee = 30;

    const isOpen = !bodyText.toLowerCase().includes("currently unavailable") &&
      !bodyText.toLowerCase().includes("currently closed") &&
      !bodyText.toLowerCase().includes("not accepting orders");

    const items: Array<{ name: string; price: number }> = [];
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

    const matchedItems: Array<{ name: string; price: number }> = [];
    for (const targetName of targetItems) {
      const target = targetName.toLowerCase();
      const match = items.find((i) => i.name.toLowerCase().includes(target));
      if (match) matchedItems.push(match);
    }

    const finalItems = matchedItems.length > 0 ? matchedItems : items.slice(0, 3);

    return {
      deliveryEta,
      deliveryFee,
      isOpen,
      items: finalItems,
      totalPrice: finalItems.reduce((s, i) => s + i.price, 0) + deliveryFee,
    };
  }, itemNames);

  if (!restaurantData.isOpen) {
    logger.warn("swiggyMenuScraper", `${restaurantName} is currently closed (DOM).`);
    return null;
  }

  if (restaurantData.items.length === 0) {
    logger.warn(
      "swiggyMenuScraper",
      `No menu items found via DOM for "${restaurantName}". Page structure may have changed.`
    );
  }

  return {
    platform: "swiggy",
    displayName: "Swiggy",
    restaurantName,
    items: restaurantData.items,
    totalPrice: restaurantData.totalPrice,
    deliveryEta: restaurantData.deliveryEta,
    deliveryFee: restaurantData.deliveryFee,
    dataSource: "live" as const,
  };
}
