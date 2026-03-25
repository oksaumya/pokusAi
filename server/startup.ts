import { runMigrations } from "../lib/db/schema";
import { seedIfEmpty } from "../lib/seed/index";
import { startTriggerLoop } from "../lib/triggers/triggerLoop";
import { logger } from "../lib/utils/logger";

export async function initializeServer(): Promise<void> {
  logger.info("startup", "Initializing server...");

  try {
    runMigrations();
    logger.info("startup", "DB migrations complete");

    seedIfEmpty();
    logger.info("startup", "Seed complete");

    startTriggerLoop();
    logger.info("startup", "Trigger loop started");
  } catch (err) {
    logger.error("startup", "Server initialization failed", err);
    throw err;
  }
}
