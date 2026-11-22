// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { DELETE, GET, POST } from "./route";

afterEach(() => vi.unstubAllGlobals());

it("forwards the query string to the backend", async () => {
  const fetchMock = vi.fn(async () => Response.json({ candidates: [] }));
  vi.stubGlobal("fetch", fetchMock);
  const req = new NextRequest("http://web/api/backend/series/candidates?tmdbId=95396&season=2&episode=5");

  await GET(req, { params: Promise.resolve({ path: ["series", "candidates"] }) });

  expect(fetchMock).toHaveBeenCalledWith(
    "http://localhost:4000/series/candidates?tmdbId=95396&season=2&episode=5",
    expect.anything(),
  );
});

it("passes a 204 without body through instead of failing with 502", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
  const req = new NextRequest("http://web/api/backend/suggestions/dismiss", {
    method: "POST",
    body: JSON.stringify({ kind: "movie", tmdbId: 1204680 }),
  });

  const res = await POST(req, { params: Promise.resolve({ path: ["suggestions", "dismiss"] }) });

  expect(res.status).toBe(204);
  expect(await res.text()).toBe("");
});

it("passes a 204 for DELETE through as well", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
  const req = new NextRequest("http://web/api/backend/ratings/movie/1", { method: "DELETE" });

  const res = await DELETE(req, { params: Promise.resolve({ path: ["ratings", "movie", "1"] }) });

  expect(res.status).toBe(204);
});
