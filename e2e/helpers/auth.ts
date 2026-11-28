import { randomBytes } from "node:crypto";
import type { Page } from "@playwright/test";

/**
 * A freshly registered E2E test user — contains the credentials the spec
 * used, the user's token (read from localStorage after login), and the
 * display name. Use together with `cleanupTestUser` in afterEach/afterAll
 * so each spec leaves the db-test database clean.
 */
export interface E2EUser {
  email: string;
  password: string;
  name: string;
  token: string;
}

const DEFAULT_PASSWORD = "e2e-test-password-1234";
const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:4000";

/**
 * Generate a unique E2E user identity. Email is prefixed with `e2e-` so
 * the cleanup helper can safely wildcard-delete test users from db-test
 * without touching real fixtures.
 */
export function generateE2EUserData(): Omit<E2EUser, "token"> {
  const suffix = `${Date.now()}-${randomBytes(4).toString("hex")}`;
  return {
    email: `e2e-${suffix}@test.local`,
    password: DEFAULT_PASSWORD,
    name: `E2E ${suffix.slice(-6)}`,
  };
}

/**
 * Create a new user through the backend (sign-up only exists while the API
 * runs with NODE_ENV=test; the web app has no /register page) and log them
 * in through the frontend /login flow, which sets the session cookie the
 * login wall checks. Returns the credentials and the localStorage token.
 */
export async function registerE2EUser(
  page: Page,
  overrides: Partial<Omit<E2EUser, "token">> = {},
): Promise<E2EUser> {
  const identity = { ...generateE2EUserData(), ...overrides };

  const res = await fetch(`${BACKEND_URL}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(identity),
  });
  if (res.status !== 201) {
    throw new Error(`[e2e-auth] Register failed ${res.status} for ${identity.email}`);
  }

  const token = await loginE2EUser(page, identity.email, identity.password);
  return { ...identity, token };
}

/**
 * Log an existing user in via the frontend /login flow. Returns the
 * refreshed token from localStorage. Use this when a second browser
 * context needs to authenticate as a user that was previously registered
 * (e.g. the multi-user hash-sharing spec).
 */
export async function loginE2EUser(
  page: Page,
  email: string,
  password: string,
): Promise<string> {
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");

  await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
    timeout: 15000,
  });

  const token = await page.evaluate(() =>
    window.localStorage.getItem("openmedia_token"),
  );
  if (!token) {
    throw new Error(`[e2e-auth] Login succeeded but no token in localStorage for ${email}`);
  }
  return token;
}
