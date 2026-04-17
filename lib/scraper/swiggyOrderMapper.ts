import { logger } from "../utils/logger";
import type { ScrapedOrder } from "./swiggyOrderScraper";
import type { FoodHistoryRow } from "../db/queries/food";

/** Known Swiggy UI strings that are NOT restaurant names */
const UI_TEXT_BLOCKLIST = new Set([
  "my account", "view details", "sign in", "login", "logout",
  "help", "support", "reorder", "delivered", "cancelled",
  "show more", "load more", "view more", "swiggy", "cart",
  "search", "offers", "my orders", "track order", "home",
  "re-order", "view order details", "rate order",
]);

/** Shared blocklist for use by other modules (e.g., food trigger guard) */
export { UI_TEXT_BLOCKLIST };

/**
 * Generate a stable restaurant ID from the name.
 */
function toRestaurantId(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, "_")
    .substring(0, 40);
}

/**
 * Validates that a restaurant name looks real (not UI text or garbage).
 */
function isValidRestaurantName(name: string): boolean {
  if (!name || name.length <= 2) return false;
  if (UI_TEXT_BLOCKLIST.has(name.toLowerCase().trim())) return false;
  // Reject strings that look like status text
  if (/^(delivered|cancelled|order\s*#|pending|refund)/i.test(name)) return false;
  return true;
}

/**
 * Checks if items are all generic fallbacks (no real data extracted).
 */
function hasOnlyGenericItems(items: Array<{ name: string; price: number }>): boolean {
  if (items.length === 0) return true;
  return items.every(
    (i) => (i.name === "Order" && i.price === 0) || i.name === ""
  );
}

/**
 * Maps a scraped Swiggy order to the food_history row format.
 * Returns null (with clear log) if the order appears to be corrupted/invalid.
 */
export function mapScrapedOrderToRow(
  order: ScrapedOrder
): (Omit<FoodHistoryRow, "id"> & { swiggy_order_id: string; data_source: string }) | null {
  // Validation 1: Restaurant name must be real
  if (!isValidRestaurantName(order.restaurantName)) {
    logger.warn(
      "swiggyOrderMapper",
      `Rejecting order ${order.swiggyOrderId}: restaurant name "${order.restaurantName}" ` +
      `appears to be Swiggy UI text, not a real restaurant. Data extraction likely failed.`
    );
    return null;
  }

  // Validation 2: Must have SOME meaningful data
  if (order.totalAmount === 0 && hasOnlyGenericItems(order.items)) {
    logger.warn(
      "swiggyOrderMapper",
      `Rejecting order ${order.swiggyOrderId} ("${order.restaurantName}"): ` +
      `total is ₹0 and items are generic. Price/item extraction failed.`
    );
    return null;
  }

  // Validation 3: Items can't all be generic
  if (hasOnlyGenericItems(order.items) && order.totalAmount > 0) {
    logger.info(
      "swiggyOrderMapper",
      `Order ${order.swiggyOrderId} ("${order.restaurantName}"): items could not be extracted individually. ` +
      `Using total ₹${order.totalAmount} as single line item.`
    );
    // Replace generic items with a meaningful entry
    order.items = [{ name: `${order.restaurantName} order`, price: order.totalAmount }];
  }

  const date = new Date(order.timestamp);
  const dayOfWeek = date.getDay();
  const hour = date.getHours();
  const minute = date.getMinutes();

  const totalAmount = order.totalAmount > 0
    ? order.totalAmount
    : order.items.reduce((s, i) => s + i.price, 0);

  return {
    timestamp: order.timestamp,
    day_of_week: dayOfWeek,
    hour,
    minute,
    platform: "swiggy",
    restaurant_id: toRestaurantId(order.restaurantName),
    restaurant_name: order.restaurantName,
    cuisine_type: order.cuisineType || "Other",
    items: JSON.stringify(order.items),
    total_amount: totalAmount,
    delivery_min: order.deliveryMin,
    swiggy_order_id: order.swiggyOrderId,
    data_source: "scraped",
  };
}

/**
 * Maps an array of scraped orders, filtering out unmappable/corrupted ones.
 */
export function mapScrapedOrders(
  orders: ScrapedOrder[]
): Array<Omit<FoodHistoryRow, "id"> & { swiggy_order_id: string; data_source: string }> {
  const mapped = orders
    .map(mapScrapedOrderToRow)
    .filter((r): r is NonNullable<typeof r> => r !== null);

  const skipped = orders.length - mapped.length;
  if (skipped > 0) {
    logger.warn(
      "swiggyOrderMapper",
      `${skipped}/${orders.length} order(s) rejected during validation. ` +
      `Common causes: UI text as restaurant name, ₹0 total with generic items, or name too short.`
    );
  }

  const zeroTotal = mapped.filter((r) => r.total_amount === 0).length;
  if (zeroTotal > 0) {
    logger.warn(
      "swiggyOrderMapper",
      `${zeroTotal} order(s) have ₹0 total — price extraction may have failed.`
    );
  }

  logger.info("swiggyOrderMapper", `Mapped ${mapped.length}/${orders.length} orders`);
  return mapped;
}
