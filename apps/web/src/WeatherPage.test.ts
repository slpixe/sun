import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { mockLocation, mockSearchResults } from "./stories/fixtures.js";
import {
  isLocationSearchShortcut,
  LocationPicker,
  nextActiveResultIndex,
} from "./WeatherPage.js";

describe("nextActiveResultIndex", () => {
  it("starts at the first result when moving down", () => {
    expect(nextActiveResultIndex(-1, 3, 1)).toBe(0);
  });

  it("starts at the last result when moving up", () => {
    expect(nextActiveResultIndex(-1, 3, -1)).toBe(2);
  });

  it("wraps in either direction", () => {
    expect(nextActiveResultIndex(2, 3, 1)).toBe(0);
    expect(nextActiveResultIndex(0, 3, -1)).toBe(2);
  });

  it("does not activate a result when the list is empty", () => {
    expect(nextActiveResultIndex(-1, 0, 1)).toBe(-1);
  });
});

describe("isLocationSearchShortcut", () => {
  it("recognizes an unmodified forward slash", () => {
    expect(isLocationSearchShortcut({ key: "/" })).toBe(true);
  });

  it("ignores other keys, modifiers, and handled events", () => {
    expect(isLocationSearchShortcut({ key: "f" })).toBe(false);
    expect(isLocationSearchShortcut({ key: "/", ctrlKey: true })).toBe(false);
    expect(isLocationSearchShortcut({ key: "/", metaKey: true })).toBe(false);
    expect(isLocationSearchShortcut({ key: "/", altKey: true })).toBe(false);
    expect(
      isLocationSearchShortcut({ key: "/", defaultPrevented: true }),
    ).toBe(false);
  });
});

describe("LocationPicker", () => {
  const callbacks = {
    onQueryChange: () => undefined,
    onSelectLocation: () => undefined,
    onUseCurrentLocation: () => undefined,
  };

  it("keeps popular places and a collapsed combobox on a first visit", () => {
    const html = renderToStaticMarkup(
      createElement(LocationPicker, {
        ...callbacks,
        query: "",
        results: [],
        searchState: "idle",
        showQuickLocations: true,
      }),
    );
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Popular places");
    expect(html).not.toContain("Recent locations");
  });

  it("groups matching recents above unique live results and distinguishes namesakes", () => {
    const html = renderToStaticMarkup(
      createElement(LocationPicker, {
        ...callbacks,
        query: " LON ",
        recentLocations: [
          { ...mockLocation, id: "other", displayName: "Paris, France" },
          { ...mockLocation, displayName: "London" },
        ],
        results: mockSearchResults,
        searchState: "success",
      }),
    );
    expect(html).toContain('role="group" aria-label="Recent locations"');
    expect(html).not.toContain("Paris");
    expect(html).toContain("London, England, GB");
    expect(html.indexOf("London, England, GB")).toBeLessThan(
      html.indexOf("London, Ontario, Canada"),
    );
    expect(html.match(/role="option"/g)).toHaveLength(mockSearchResults.length);
  });
});
