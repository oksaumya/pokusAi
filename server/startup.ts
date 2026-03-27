import { runMigrations } from "../lib/db/schema";
import { startTriggerLoop } from "../lib/triggers/triggerLoop";
import { logger } from "../lib/utils/logger";
import { hasStorageState } from "../lib/scraper/browserManager";
import { hasSwiggySession } from "../lib/scraper/swiggyAuth";
import { getRideHistoryCount } from "../lib/db/queries/rides";
import { getFoodHistoryCount } from "../lib/db/queries/food";
import { seedIfEmpty } from "../lib/seed";

export async function initializeServer(): Promise<void> {
  logger.info("startup", "Initializing server...");

  try {
    runMigrations();
    logger.info("startup", "DB migrations complete");

    // Seed demo data if DB is empty
    seedIfEmpty();

    const rideCount = getRideHistoryCount();
    const foodCount = getFoodHistoryCount();
    logger.info("startup", `Data: ${rideCount} rides, ${foodCount} food orders in DB`);

    if (rideCount === 0 && foodCount === 0) {
      logger.info("startup", "No data yet — connect Uber and/or Swiggy to import real history");
    }

    // Check platform integration status
    if (hasStorageState()) {
      logger.info("startup", "Uber live data: ENABLED (session found)");
    } else {
      logger.info("startup", "Uber live data: DISABLED (run POST /api/uber/auth to connect)");
    }

    if (hasSwiggySession()) {
      logger.info("startup", "Swiggy live data: ENABLED (session found)");
    } else {
      logger.info("startup", "Swiggy live data: DISABLED (run POST /api/swiggy/auth to connect)");
    }

    startTriggerLoop();
    logger.info("startup", "Trigger loop started");
  } catch (err) {
    logger.error("startup", "Server initialization failed", err);
    throw err;
  }
}
