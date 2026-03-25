import { seedRideHistory } from "./rideSeeder";
import { seedFoodHistory } from "./foodSeeder";
import { logger } from "../utils/logger";

export function seedIfEmpty(): void {
  logger.info("seed", "Checking if seeding is needed...");
  seedRideHistory();
  seedFoodHistory();
  logger.info("seed", "Seeding complete");
}
