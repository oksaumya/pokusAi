import { chromium, type Browser, type BrowserContext } from "playwright";
import path from "path";
import fs from "fs";
import { logger } from "../utils/logger";

const STORAGE_STATE_PATH = path.join(process.cwd(), "data", "uber-storage-state.json");

let _browser: Browser | null = null;
let _context: BrowserContext | null = null;

export function getStorageStatePath(): string {
  return STORAGE_STATE_PATH;
}

export function hasStorageState(): boolean {
  return fs.existsSync(STORAGE_STATE_PATH);
}

async function ensureBrowser(): Promise<Browser> {
  if (_browser && _browser.isConnected()) return _browser;
  _browser = await chromium.launch({ headless: true, channel: "chrome" });
  logger.info("browserManager", "Headless Chrome launched");
  return _browser;
}

export async function getAuthenticatedContext(): Promise<BrowserContext> {
  if (_context) {
    try {
      // Quick session check — if context is still alive, reuse it
      const pages = _context.pages();
      if (pages.length >= 0) return _context;
    } catch {
      _context = null;
    }
  }

  if (!hasStorageState()) {
    throw new Error("No Uber session found. Please log in first via /api/uber/auth");
  }

  const browser = await ensureBrowser();
  _context = await browser.newContext({
    storageState: STORAGE_STATE_PATH,
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    viewport: { width: 1280, height: 800 },
  });

  logger.info("browserManager", "Authenticated context created from stored session");
  return _context;
}

/**
 * Opens a HEADED (visible) browser for the user to log in to Uber manually.
 * Waits until the user completes login, then saves session cookies.
 * Returns true if login succeeded.
 */
export async function launchLoginFlow(): Promise<boolean> {
  logger.info("browserManager", "Launching headed browser for Uber login...");

  const headed = await chromium.launch({
    headless: false,
    channel: "chrome",
    slowMo: 100,
    args: ["--disable-blink-features=AutomationControlled"],
  });

  const context = await headed.newContext({
    viewport: { width: 1280, height: 800 },
  });

  // Remove webdriver flag to avoid bot detection
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => false });
  });

  const page = await context.newPage();

  try {
    await page.goto("https://auth.uber.com/v2/", { waitUntil: "networkidle" });

    // Wait for the user to complete login — detected by navigating away from auth.uber.com
    // Give them up to 10 minutes
    logger.info("browserManager", "Waiting for user to complete Uber login (up to 10 min)...");

    await page.waitForURL(
      (url) => !url.hostname.includes("auth.uber.com"),
      { timeout: 600_000 }
    );

    logger.info("browserManager", `Login redirect detected: ${page.url()}`);

    // Navigate to riders page to ensure session is fully established
    await page.goto("https://riders.uber.com/trips", {
      waitUntil: "networkidle",
      timeout: 30_000,
    });

    // Verify we're actually logged in (not redirected back to auth)
    const currentUrl = page.url();
    if (currentUrl.includes("auth.uber.com")) {
      logger.error("browserManager", "Login failed — redirected back to auth page");
      return false;
    }

    // Save session state
    const dir = path.dirname(STORAGE_STATE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    await context.storageState({ path: STORAGE_STATE_PATH });
    logger.info("browserManager", "Uber session saved successfully");

    // Invalidate existing headless context so it picks up new session
    if (_context) {
      await _context.close().catch(() => {});
      _context = null;
    }

    return true;
  } catch (err) {
    logger.error("browserManager", "Login flow failed", err);
    return false;
  } finally {
    await headed.close();
  }
}

/**
 * Check if stored session is still valid by navigating to Uber.
 */
export async function isSessionValid(): Promise<boolean> {
  if (!hasStorageState()) return false;

  try {
    const ctx = await getAuthenticatedContext();
    const page = await ctx.newPage();

    try {
      await page.goto("https://riders.uber.com/trips", {
        waitUntil: "networkidle",
        timeout: 10_000,
      });

      const isLoggedIn = !page.url().includes("auth.uber.com");
      return isLoggedIn;
    } finally {
      await page.close();
    }
  } catch {
    return false;
  }
}

export async function closeBrowser(): Promise<void> {
  if (_context) {
    await _context.close().catch(() => {});
    _context = null;
  }
  if (_browser) {
    await _browser.close().catch(() => {});
    _browser = null;
  }
}
