import type { ResolvedLocation } from "@weather/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { loadRecentLocations, rememberLocation } from "./recent-locations.js";
import { mockLocation as london } from "./stories/fixtures.js";

const newYork: ResolvedLocation = {
  id: "mock:new-york",
  displayName: "New York, United States",
  kind: "city",
  coordinates: { latitude: 40.7128, longitude: -74.006 },
  timezone: "America/New_York",
};

function stubStorage(saved: string | null = null) {
  vi.stubGlobal("window", {
    localStorage: {
      getItem: () => saved,
      setItem(_key: string, value: string) {
        saved = value;
      },
    },
  });
  return () => saved;
}

describe("recent locations", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("starts empty and persists just the latest selection for each location ID", () => {
    const stored = stubStorage();
    expect(loadRecentLocations()).toEqual([]);
    const first = rememberLocation(london, []);
    expect(rememberLocation(newYork, first)).toEqual([newYork, london]);

    const renamed = { ...london, displayName: "London, UK" };
    const next = rememberLocation(renamed, loadRecentLocations());
    expect(next).toEqual([renamed, newYork]);
    expect(loadRecentLocations()).toEqual(next);
    expect(stored()).toBe(JSON.stringify(next));
  });

  it("keeps the newest five distinct IDs even when names are identical", () => {
    const places = Array.from({ length: 6 }, (_, id) => ({
      ...london,
      id: String(id),
    }));
    stubStorage(JSON.stringify([places[0], ...places]));
    expect(loadRecentLocations()).toEqual(places.slice(0, 5));
    const recent = places.reduce<ResolvedLocation[]>(
      (previous, place) => rememberLocation(place, previous),
      [],
    );
    expect(recent).toEqual(places.slice(1).reverse());
    expect(loadRecentLocations()).toEqual(recent);
  });

  it("ignores corrupt storage and skips invalid entries without losing good ones", () => {
    stubStorage("invalid json");
    expect(loadRecentLocations()).toEqual([]);
    stubStorage("{}");
    expect(loadRecentLocations()).toEqual([]);
    stubStorage(
      JSON.stringify([
        null,
        "unselected query",
        { ...london, coordinates: { latitude: 91, longitude: 0 } },
        { ...london, timezone: "Not/AZone" },
        { ...newYork, extra: "not part of a location" },
      ]),
    );
    expect(loadRecentLocations()).toEqual([newYork]);
  });

  it("retains selections in memory when access is blocked or writes fail", () => {
    vi.stubGlobal("window", {
      get localStorage() {
        throw new Error("blocked");
      },
    });
    const first = rememberLocation(london, loadRecentLocations());
    expect(first).toEqual([london]);
    vi.stubGlobal("window", {
      localStorage: {
        setItem() {
          throw new Error("full");
        },
      },
    });
    expect(rememberLocation(newYork, first)).toEqual([newYork, london]);
  });
});
