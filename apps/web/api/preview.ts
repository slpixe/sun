import { env } from "node:process";

// A signed-in preview has its own origin. Only forward the public reads the
// PWA uses, never its Vercel cookies, request headers or a user-supplied URL.
const routes = new Map([
  ["/v1/providers", []],
  ["/v1/locations/search", ["q", "language"]],
  [
    "/v1/weather",
    ["provider", "lat", "lon", "timezone", "include", "elevation"],
  ],
]);

export default {
  async fetch(request: Request): Promise<Response> {
    if (env.VERCEL_ENV !== "preview")
      return new Response(null, { status: 404 });
    if (request.method !== "GET") {
      return new Response(null, { status: 405, headers: { Allow: "GET" } });
    }

    const params = new URL(request.url).searchParams;
    const route = params.get("route") ?? "";
    const allowed = routes.get(route);
    if (!allowed) return new Response(null, { status: 404 });

    const url = new URL(route, "https://sun-api.slpixe.com");
    for (const key of allowed) {
      const value = params.get(key);
      if (value !== null) url.searchParams.set(key, value);
    }

    try {
      const upstream = await fetch(url, {
        headers: { accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
      });
      const headers = new Headers({
        "content-type": "application/json",
        "cache-control": "private, no-store",
      });
      const retryAfter = upstream.headers.get("retry-after");
      if (retryAfter) headers.set("retry-after", retryAfter);
      return new Response(upstream.body, { status: upstream.status, headers });
    } catch {
      return Response.json(
        { error: "Weather API unavailable" },
        { status: 502 },
      );
    }
  },
};
