import { chromium, type Browser, type BrowserContext } from "playwright";
import path from "path";
import fs from "fs";
import { logger } from "../utils/logger";

const STORAGE_STATE_PATH = path.join(process.cwd(), "data", "swiggy-storage-state.json");

let _browser: Browser | null = null;
let _context: BrowserContext | null = null;

export function getSwiggyStoragePath(): string {
  return STORAGE_STATE_PATH;
}

export function hasSwiggySession(): boolean {
  return fs.existsSync(STORAGE_STATE_PATH);
}

async function ensureBrowser(): Promise<Browser> {
  if (_browser && _browser.isConnected()) return _browser;
  // Use real Chrome to avoid Swiggy's bot detection
  _browser = await chromium.launch({
    headless: true,
    channel: "chrome",
  });
  logger.info("swiggyAuth", "Headless Chrome launched");
  return _browser;
}

export async function getSwiggyContext(): Promise<BrowserContext> {
  if (_context) {
    try {
      _context.pages();
      return _context;
    } catch {
      _context = null;
    }
  }

  if (!hasSwiggySession()) {
    throw new Error("No Swiggy session found. Please log in first via /api/swiggy/auth");
  }

  const browser = await ensureBrowser();
  _context = await browser.newContext({
    storageState: STORAGE_STATE_PATH,
    viewport: { width: 1280, height: 800 },
  });

  logger.info("swiggyAuth", "Authenticated context created from stored session");
  return _context;
}

/**
 * Opens a HEADED browser for the user to log in to Swiggy manually.
 * Uses the real installed Chrome to bypass Swiggy's bot detection (403).
 * Swiggy uses OTP-based phone login — user enters phone + OTP in the browser.
 */
export async function launchSwiggyLoginFlow(): Promise<boolean> {
  logger.info("swiggyAuth", "Launching Chrome for Swiggy login...");

  const headed = await chromium.launch({
    headless: false,
    channel: "chrome",
    slowMo: 100,
    args: [
      "--disable-blink-features=AutomationControlled",
    ],
  });

  const context = await headed.newContext({
    viewport: { width: 1280, height: 800 },
  });

  // Remove the webdriver flag that Swiggy checks for bot detection
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "webdriver", { get: () => false });
  });

  const page = await context.newPage();

  try {
    await page.goto("https://www.swiggy.com", { waitUntil: "networkidle" });

    // Click Sign In button if visible
    const signInBtn = page.locator('a[href*="login"], button:has-text("Sign in"), button:has-text("Login"), [data-testid="login"]');
    try {
      await signInBtn.first().click({ timeout: 5000 });
    } catch {
      logger.info("swiggyAuth", "No sign-in button found, user may need to navigate manually");
    }

    // Wait for the user to complete login (up to 10 minutes)
    logger.info("swiggyAuth", "Waiting for user to complete Swiggy login (up to 10 min)...");

    await page.waitForFunction(
      () => {
        const body = document.body.innerText.toLowerCase();
        const hasAccount =
          body.includes("my account") ||
          body.includes("logout") ||
          body.includes("sign out") ||
          body.includes("orders");

        return hasAccount && !document.querySelector('[data-testid="login-modal"]');
      },
      { timeout: 600_000 }
    );

    logger.info("swiggyAuth", "Login detected");

    // Navigate to orders page to verify session is fully established
    await page.goto("https://www.swiggy.com/my-account/orders", {
      waitUntil: "networkidle",
      timeout: 30_000,
    });

    const currentUrl = page.url();
    if (currentUrl.includes("login")) {
      logger.error("swiggyAuth", "Login failed — redirected to login page");
      return false;
    }

    // Save session state
    const dir = path.dirname(STORAGE_STATE_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    await context.storageState({ path: STORAGE_STATE_PATH });
    logger.info("swiggyAuth", "Swiggy session saved successfully");

    if (_context) {
      await _context.close().catch(() => {});
      _context = null;
    }

    return true;
  } catch (err) {
    logger.error("swiggyAuth", "Login flow failed", err);
    return false;
  } finally {
    await headed.close();
  }
}

export async function isSwiggySessionValid(): Promise<boolean> {
  if (!hasSwiggySession()) return false;

  try {
    const ctx = await getSwiggyContext();
    const page = await ctx.newPage();

    try {
      await page.goto("https://www.swiggy.com/my-account/orders", {
        waitUntil: "networkidle",
        timeout: 10_000,
      });

      const isLoggedIn = !page.url().includes("login");
      return isLoggedIn;
    } finally {
      await page.close();
    }
  } catch {
    return false;
  }
}

export async function closeSwiggyBrowser(): Promise<void> {
  if (_context) {
    await _context.close().catch(() => {});
    _context = null;
  }
  if (_browser) {
    await _browser.close().catch(() => {});
    _browser = null;
  }
}
