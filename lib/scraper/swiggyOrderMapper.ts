import { logger } from "../utils/logger";
import type { ScrapedOrder } from "./swiggyOrderScraper";
import type { FoodHistoryRow } from "../db/queries/food";

/**
 * Generate a stable restaurant ID from the name.
 * Normalizes to lowercase, strips special chars, replaces spaces with underscores.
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
 * Maps a scraped Swiggy order to the food_history row format.
 */
export function mapScrapedOrderToRow(
  order: ScrapedOrder
): (Omit<FoodHistoryRow, "id"> & { swiggy_order_id: string; data_source: string }) | null {
  const date = new Date(order.timestamp);
  const dayOfWeek = date.getDay();
  const hour = date.getHours();
  const minute = date.getMinutes();

  if (order.totalAmount === 0 && order.items.length === 0) {
    logger.warn("swiggyOrderMapper", `Skipping order ${order.swiggyOrderId}: no items or total`);
    return null;
  }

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
    cuisine_type: order.cuisineType || "Indian",
    items: JSON.stringify(order.items),
    total_amount: totalAmount,
    delivery_min: order.deliveryMin,
    swiggy_order_id: order.swiggyOrderId,
    data_source: "scraped",
  };
}

/**
 * Maps an array of scraped orders, filtering out unmappable ones.
 */
export function mapScrapedOrders(
  orders: ScrapedOrder[]
): Array<Omit<FoodHistoryRow, "id"> & { swiggy_order_id: string; data_source: string }> {
  const mapped = orders
    .map(mapScrapedOrderToRow)
    .filter((r): r is NonNullable<typeof r> => r !== null);

  logger.info("swiggyOrderMapper", `Mapped ${mapped.length}/${orders.length} orders`);
  return mapped;
}
