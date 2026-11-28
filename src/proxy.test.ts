// @vitest-environment node
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { config, proxy } from "./proxy";
import { hasValidSession } from "@/lib/session";

afterEach(() => vi.unstubAllGlobals());

function request(path: string, init: { method?: string; token?: string; headers?: Record<string, string> } = {}) {
  const headers = new Headers(init.headers);
  if (init.token) headers.set("cookie", `cinescope_token=${init.token}`);
  return new NextRequest(`http://web${path}`, { method: init.method ?? "GET", headers });
}

function stubBackend(status: number) {
  const fetchMock = vi.fn(async () => new Response(null, { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const passesThrough = (res: Response) => res.headers.get("x-middleware-next") === "1";

describe("proxy without login", () => {
  it("shows the login page", async () => {
    expect(passesThrough(await proxy(request("/login")))).toBe(true);
  });

  it("redirects every other page to the login and remembers where to go back", async () => {
    stubBackend(401);
    const res = await proxy(request("/movie/550?tab=cast"));

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://web/login?redirect=%2Fmovie%2F550%3Ftab%3Dcast");
  });

  it("redirects the start page without a redirect parameter", async () => {
    const res = await proxy(request("/"));

    expect(res.headers.get("location")).toBe("http://web/login");
  });

  it("no longer offers the registration", async () => {
    const res = await proxy(request("/register"));

    expect(res.headers.get("location")).toBe("http://web/login?redirect=%2Fregister");
  });

  it("refuses image optimization so no cache file gets written", async () => {
    const res = await proxy(request("/_next/image?url=https%3A%2F%2Fimage.tmdb.org%2Ft%2Fp%2Fw500%2Fa.jpg&w=640&q=75"));

    expect(res.status).toBe(401);
  });

  it("refuses a Server Action posted to the login page", async () => {
    const res = await proxy(request("/login", { method: "POST", headers: { "next-action": "abc" } }));

    expect(res.status).toBe(401);
  });

  it("does not accept a made-up cookie", async () => {
    stubBackend(401);
    const res = await proxy(request("/serien", { token: "forged" }));

    expect(res.status).toBe(307);
  });
});

describe("proxy with login", () => {
  it("lets pages and images through after the backend accepted the cookie", async () => {
    const fetchMock = stubBackend(200);

    expect(passesThrough(await proxy(request("/serien", { token: "valid-1" })))).toBe(true);
    expect(passesThrough(await proxy(request("/_next/image?url=x&w=64&q=75", { token: "valid-1" })))).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:4000/auth/me",
      expect.objectContaining({ headers: { Authorization: "Bearer valid-1" } }),
    );
  });
});

describe("hasValidSession", () => {
  it("shares one backend check between parallel requests", async () => {
    const fetchMock = stubBackend(200);

    await Promise.all([hasValidSession("parallel"), hasValidSession("parallel"), hasValidSession("parallel")]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks again after a rejected token instead of remembering the rejection", async () => {
    const fetchMock = stubBackend(500);
    expect(await hasValidSession("flaky")).toBe(false);

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));
    expect(await hasValidSession("flaky")).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("treats an unreachable backend as logged out", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("ECONNREFUSED"))));

    expect(await hasValidSession("offline")).toBe(false);
  });
});

describe("matcher", () => {
  it.each(["/", "/movie/550", "/login", "/_next/image?url=x&w=64&q=75", "/file.svg"])("runs for %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
  });

  it.each(["/_next/static/chunks/app.js", "/api/backend/auth/login", "/favicon.ico", "/robots.txt"])(
    "skips %s",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
    },
  );
});
