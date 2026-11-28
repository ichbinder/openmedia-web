import { describe, it, expect, vi, beforeEach } from "vitest";
import { loginUser, logoutUser, getCurrentUser, safeRedirectPath } from "@/lib/auth";

// Mock global fetch
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

// Mock localStorage
const storage: Record<string, string> = {};
vi.stubGlobal("localStorage", {
  getItem: (key: string) => storage[key] ?? null,
  setItem: (key: string, val: string) => { storage[key] = val; },
  removeItem: (key: string) => { delete storage[key]; },
});

beforeEach(() => {
  mockFetch.mockReset();
  Object.keys(storage).forEach((k) => delete storage[k]);
});

describe("Auth Module", () => {
  describe("loginUser", () => {
    it("gibt User bei erfolgreichem Login und speichert Token", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          user: { id: "1", email: "test@test.de", name: "Test" },
          token: "jwt-login-token",
        }),
      });

      const result = await loginUser({ email: "test@test.de", password: "123456" });

      expect(result.success).toBe(true);
      expect(storage["openmedia_token"]).toBe("jwt-login-token");
    });

    it("gibt Fehler bei falschen Credentials", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: "E-Mail oder Passwort ist falsch." }),
      });

      const result = await loginUser({ email: "test@test.de", password: "wrong" });

      expect(result.success).toBe(false);
    });
  });

  describe("logoutUser", () => {
    it("löscht Token aus localStorage und das Sitzungs-Cookie über die Logout-Route", async () => {
      storage["openmedia_token"] = "some-token";
      mockFetch.mockResolvedValueOnce({ ok: true });

      await logoutUser();

      expect(storage["openmedia_token"]).toBeUndefined();
      expect(mockFetch).toHaveBeenCalledWith("/api/backend/auth/logout", { method: "POST" });
    });
  });

  describe("getCurrentUser", () => {
    it("gibt SessionResult mit User bei gültigem Token", async () => {
      storage["openmedia_token"] = "valid-token";

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ user: { id: "1", email: "test@test.de", name: "Test" } }),
      });

      const result = await getCurrentUser();
      expect(result.user).toMatchObject({ email: "test@test.de" });
      expect(result.wasRejected).toBe(false);

      // Should send Authorization header
      expect(mockFetch).toHaveBeenCalledWith("/api/backend/auth/me", expect.objectContaining({
        headers: { Authorization: "Bearer valid-token" },
      }));
    });

    it("gibt SessionResult mit user=null und wasRejected=false ohne Token wenn /me leer antwortet", async () => {
      // Without a token the proxy still calls /me (which may use a httpOnly cookie).
      // If the response is 200 with user=null, that's a clean "no session" outcome.
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ user: null }),
      });

      const result = await getCurrentUser();
      expect(result.user).toBeNull();
      expect(result.wasRejected).toBe(false);

      // Verify /me is still called even without a token (httpOnly cookie fallback)
      expect(mockFetch).toHaveBeenCalledWith(
        "/api/backend/auth/me",
        expect.objectContaining({ headers: {} }),
      );
    });

    it("löscht Token und setzt wasRejected=true bei 401", async () => {
      storage["openmedia_token"] = "expired-token";

      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ error: "Unauthorized" }),
      });

      const result = await getCurrentUser();
      expect(result.user).toBeNull();
      expect(result.wasRejected).toBe(true);
      expect(storage["openmedia_token"]).toBeUndefined();
    });

    it("meldet keine abgelaufene Sitzung bei 401 ohne Token (erster Besuch)", async () => {
      mockFetch.mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({}) });

      const result = await getCurrentUser();
      expect(result.wasRejected).toBe(false);
    });

    it("gibt user=null und wasRejected=false bei Netzwerk-Fehler", async () => {
      storage["openmedia_token"] = "some-token";
      mockFetch.mockRejectedValueOnce(new Error("Network error"));

      const result = await getCurrentUser();
      expect(result.user).toBeNull();
      expect(result.wasRejected).toBe(false);
    });
  });
});

describe("safeRedirectPath", () => {
  it.each([
    ["/movie/550?tab=cast", "/movie/550?tab=cast"],
    [null, "/"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["/\t/evil.example", "/"],
    ["https://evil.example/login", "/"],
    ["javascript:alert(1)", "/"],
    ["http://[", "/"],
  ])("%s → %s", (raw, expected) => {
    expect(safeRedirectPath(raw)).toBe(expected);
  });
});
