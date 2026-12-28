import { afterEach, describe, expect, it, vi } from "vitest";

import preview from "../../../api/preview.js";
import { fetchProviders, searchLocations } from "./api.js";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Sun web previews", () => {
  const origin = "https://sun-example.vercel.app";

  it("routes browser searches through the preview, including spaces and language", async () => {
    vi.stubEnv("VITE_VERCEL_ENV", "preview");
    vi.stubEnv("VITE_API_BASE_URL", "https://sun-api.slpixe.com");
    vi.stubGlobal("location", new URL(origin));
    vi.stubGlobal("navigator", { language: "en-GB" });
    const send = vi.fn(async (_url: URL) => Response.json({ results: [] }));
    vi.stubGlobal("fetch", send);
    await searchLocations("New York");
    expect(send.mock.calls[0]?.[0].href).toBe(
      origin +
        "/api/preview?route=%2Fv1%2Flocations%2Fsearch&q=New+York&language=en",
    );
  });

  it.each([
    [
      "production",
      "https://sun-api.slpixe.com/",
      "https://sun.slpixe.com",
      "https://sun-api.slpixe.com/v1/providers",
    ],
    [
      "development",
      "",
      "http://localhost:3000",
      "http://127.0.0.1:3001/v1/providers",
    ],
    ["", "", origin, origin + "/api/preview?route=%2Fv1%2Fproviders"],
  ])(
    "selects the API for %s at %s on %s",
    async (mode, base, site, expected) => {
      vi.stubEnv("VITE_VERCEL_ENV", mode);
      vi.stubEnv("VITE_API_BASE_URL", base);
      vi.stubGlobal("location", new URL(site));
      const send = vi.fn(async (_url: URL) => Response.json([]));
      vi.stubGlobal("fetch", send);
      await fetchProviders();
      expect(send.mock.calls[0]?.[0].href).toBe(expected);
    },
  );

  it.each([
    ["/v1/providers", "", ""],
    [
      "/v1/locations/search",
      "&q=New+York&language=en",
      "?q=New+York&language=en",
    ],
    [
      "/v1/weather",
      "&provider=open-meteo&lat=51.5&lon=-0.1&timezone=Europe%2FLondon&include=airQuality%2Cpollen&elevation=10",
      "?provider=open-meteo&lat=51.5&lon=-0.1&timezone=Europe%2FLondon&include=airQuality%2Cpollen&elevation=10",
    ],
  ])(
    "forwards only the public query for %s",
    async (route, query, expected) => {
      vi.stubEnv("VERCEL_ENV", "preview");
      const send = vi.fn(async (_url: URL, _init: RequestInit) =>
        Response.json(
          { results: [] },
          { headers: { "set-cookie": "ignored=1" } },
        ),
      );
      vi.stubGlobal("fetch", send);
      const response = await preview.fetch(
        new Request(
          origin + "/api/preview?route=" + route + query + "&unused=value",
          { headers: { cookie: "private=1", authorization: "private" } },
        ),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ results: [] });
      expect(response.headers.has("set-cookie")).toBe(false);
      expect(send).toHaveBeenCalledTimes(1);
      const [url, init] = send.mock.calls[0]!;
      expect(url.href).toBe("https://sun-api.slpixe.com" + route + expected);
      expect(init.headers).toEqual({ accept: "application/json" });
      expect(init.redirect).toBe("error");
    },
  );

  it.each([
    ["production", "GET", "/v1/weather", 404],
    ["development", "GET", "/v1/providers", 404],
    ["", "GET", "/v1/providers", 404],
    ["preview", "POST", "/v1/providers", 405],
    ["preview", "GET", "https://example.org/v1/weather", 404],
    ["preview", "GET", "/health", 404],
  ] as const)(
    "blocks %s %s %s without an upstream request",
    async (target, method, route, status) => {
      vi.stubEnv("VERCEL_ENV", target);
      const send = vi.fn();
      vi.stubGlobal("fetch", send);
      const res = await preview.fetch(
        new Request(origin + "/api/preview?route=" + route, { method }),
      );
      expect(res.status).toBe(status);
      expect(send).not.toHaveBeenCalled();
    },
  );

  it("preserves API limits and handles transport errors without exposing details", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const request = new Request(origin + "/api/preview?route=/v1/weather");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json({}, { status: 429, headers: { "retry-after": "60" } }),
        )
        .mockRejectedValueOnce(new Error("private transport details")),
    );
    const limited = await preview.fetch(request);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBe("60");
    const failed = await preview.fetch(request);
    expect(failed.status).toBe(502);
    expect(await failed.json()).toEqual({ error: "Weather API unavailable" });
  });
});
