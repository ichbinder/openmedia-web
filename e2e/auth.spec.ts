import { test, expect, type Page } from "@playwright/test";

const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:4000";
const testEmail = `e2e-${Date.now()}@test.de`;
const testPassword = "test123";
const testName = "E2E Tester";
const posterUrl = "/_next/image?url=https%3A%2F%2Fimage.tmdb.org%2Ft%2Fp%2Fw500%2Fa.jpg&w=640&q=75";

async function login(page: Page, password = testPassword) {
  await page.goto("/login");
  await page.fill("#email", testEmail);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
}

test.describe("Auth Flow", () => {
  test.beforeAll(async () => {
    const res = await fetch(`${BACKEND_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: testEmail, password: testPassword, name: testName }),
    });
    expect(res.status).toBe(201);
  });

  test("Login → User im Header", async ({ page }) => {
    await login(page);
    await expect(page).toHaveURL("/", { timeout: 10000 });
    await expect(page.locator("header")).toContainText(testName);
  });

  test("Logout → Anmeldeseite, Startseite danach zu", async ({ page }) => {
    await login(page);
    await expect(page).toHaveURL("/", { timeout: 10000 });

    await page.locator("header button").first().click();
    await expect(page).toHaveURL("/login");
    await expect(page.locator("header")).toContainText("Anmelden");

    await page.goto("/");
    await expect(page).toHaveURL("/login");
  });

  test("Login → Session überlebt Reload", async ({ page }) => {
    await login(page);
    await expect(page).toHaveURL("/", { timeout: 10000 });
    await expect(page.locator("header")).toContainText(testName);

    await page.reload();
    await expect(page.locator("header")).toContainText(testName);
  });

  test("Login mit falschem Passwort zeigt Fehler", async ({ page }) => {
    await login(page, "falsches-passwort");

    await expect(page.locator("text=falsch")).toBeVisible({ timeout: 5000 });
    await expect(page).toHaveURL(/\/login/);
  });

  test("Geschützte Route → Anmeldung, danach zurück", async ({ page }) => {
    await page.goto("/watchlist");
    await expect(page).toHaveURL("/login?redirect=%2Fwatchlist");

    await page.fill("#email", testEmail);
    await page.fill("#password", testPassword);
    await page.click("button[type=submit]");
    await expect(page).toHaveURL("/watchlist", { timeout: 10000 });
  });
});

test.describe("Login-Wand", () => {
  test("Registrierung gibt es nicht mehr", async ({ page }) => {
    await page.goto("/register");
    await expect(page).toHaveURL("/login?redirect=%2Fregister");
    await expect(page.locator("main")).not.toContainText("Registrieren");
  });

  test("Bilder werden ohne Login nicht erzeugt", async ({ request }) => {
    const res = await request.get(posterUrl);
    expect(res.status()).toBe(401);
  });
});
