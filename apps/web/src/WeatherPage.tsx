import type {
  LocationKind,
  ProviderDescriptor,
  ResolvedLocation,
  SavedLocation,
  WeatherResponse,
} from "@weather/contracts";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";

import {
  isEditableTarget,
  isUnmodifiedShortcut,
  type KeyboardShortcutEvent,
} from "./keyboard-shortcuts.js";
import { ProviderChooser } from "./ProviderChooser.js";
import { WeatherView } from "./WeatherView.js";

export type SearchState = "idle" | "loading" | "success" | "error";
export type ForecastState = "idle" | "loading" | "refreshing" | "success" | "error";

const LOCATION_KIND_LABEL: Record<LocationKind, string> = {
  city: "City",
  town: "Town",
  village: "Village",
  airport: "Airport",
  postcode: "Postcode",
  point_of_interest: "Place",
  coordinates: "Coordinates",
  other: "Place",
};

const QUICK_LOCATIONS = [
  {
    label: "London, UK",
    location: {
      id: "quick:london-uk",
      displayName: "London, United Kingdom",
      kind: "city",
      coordinates: { latitude: 51.5074, longitude: -0.1278 },
      timezone: "Europe/London",
    },
  },
  {
    label: "Birmingham, UK",
    location: {
      id: "quick:birmingham-uk",
      displayName: "Birmingham, United Kingdom",
      kind: "city",
      coordinates: { latitude: 52.4862, longitude: -1.8904 },
      timezone: "Europe/London",
    },
  },
  {
    label: "Tokyo, Japan",
    location: {
      id: "quick:tokyo-japan",
      displayName: "Tokyo, Japan",
      kind: "city",
      coordinates: { latitude: 35.6762, longitude: 139.6503 },
      timezone: "Asia/Tokyo",
    },
  },
  {
    label: "California, USA",
    location: {
      id: "quick:california-usa",
      displayName: "California, United States",
      kind: "coordinates",
      coordinates: { latitude: 37.2502, longitude: -119.7513 },
      timezone: "America/Los_Angeles",
    },
  },
  {
    label: "Warsaw, Poland",
    location: {
      id: "quick:warsaw-poland",
      displayName: "Warsaw, Poland",
      kind: "city",
      coordinates: { latitude: 52.2297, longitude: 21.0122 },
      timezone: "Europe/Warsaw",
    },
  },
] satisfies readonly { label: string; location: ResolvedLocation }[];

export interface LocationPickerProps {
  query: string;
  results: ResolvedLocation[];
  recentLocations?: readonly ResolvedLocation[];
  searchState: SearchState;
  message?: string;
  showQuickLocations?: boolean;
  onQueryChange(query: string): void;
  onSelectLocation(location: ResolvedLocation): void;
  onUseCurrentLocation(): void;
}

export function nextActiveResultIndex(
  currentIndex: number,
  resultCount: number,
  direction: 1 | -1,
) {
  if (resultCount === 0) return -1;
  if (currentIndex < 0) return direction === 1 ? 0 : resultCount - 1;
  return (currentIndex + direction + resultCount) % resultCount;
}

export function isLocationSearchShortcut(event: KeyboardShortcutEvent) {
  return isUnmodifiedShortcut(event, "/");
}

function DeviceLocationIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="6.5" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      <circle className="device-location-icon-dot" cx="12" cy="12" r="2" />
    </svg>
  );
}

function locationLabel(location: ResolvedLocation) {
  const { displayName, administrativeArea, countryCode } = location;
  const [name, ...regions] = displayName.split(", ");
  const parts = new Set([name, administrativeArea, ...regions]);
  if (regions.length === 0) parts.add(countryCode);
  return [...parts].filter(Boolean).join(", ");
}

export function LocationPicker({
  query,
  results,
  recentLocations = [],
  searchState,
  message,
  showQuickLocations = false,
  onQueryChange,
  onSelectLocation,
  onUseCurrentLocation,
}: LocationPickerProps) {
  const resultsId = useId();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const activeOptionRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(results.length > 0);
  const [activeResultIndex, setActiveResultIndex] = useState(-1);

  const term = query.trim().toLocaleLowerCase();
  const recents = recentLocations.filter((location) =>
    locationLabel(location).toLocaleLowerCase().includes(term),
  );
  const seen = new Set(recents.map((location) => location.id));
  const liveResults = results.filter(({ id }) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const options = [...recents, ...liveResults];
  const expanded = open && options.length > 0;
  const activeResult = expanded ? options[activeResultIndex] : undefined;

  useEffect(() => {
    function handleShortcut(event: globalThis.KeyboardEvent) {
      if (
        !isLocationSearchShortcut(event) ||
        isEditableTarget(event.target) ||
        searchInputRef.current === null
      ) {
        return;
      }

      event.preventDefault();
      searchInputRef.current.focus();
    }

    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, []);

  useEffect(() => {
    activeOptionRef.current?.scrollIntoView({ block: "nearest" });
  }, [activeResultIndex]);

  function closeResults() {
    setOpen(false);
    setActiveResultIndex(-1);
  }

  function choose(location: ResolvedLocation) {
    closeResults();
    onSelectLocation(location);
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (options.length === 0) return;
      event.preventDefault();
      setOpen(true);
      setActiveResultIndex((currentIndex) =>
        nextActiveResultIndex(
          currentIndex,
          options.length,
          event.key === "ArrowDown" ? 1 : -1,
        ),
      );
      return;
    }

    if (event.key === "Enter" && activeResult !== undefined) {
      event.preventDefault();
      choose(activeResult);
      return;
    }

    if (event.key === "Escape" && open) {
      event.preventDefault();
      closeResults();
      onQueryChange("");
    }
  }

  function renderGroup(label: string, locations: ResolvedLocation[], offset = 0) {
    if (!expanded || locations.length === 0) return null;
    return (
      <div role="group" aria-label={label}>
        {recents.length > 0 && (
          <p className="card-label" aria-hidden="true">
            {label}
          </p>
        )}
        {locations.map((location, index) => {
          const optionIndex = offset + index;
          const active = activeResultIndex === optionIndex;
          return (
            <button
              key={location.id}
              ref={active ? activeOptionRef : null}
              id={`${resultsId}-option-${optionIndex}`}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={active}
              onMouseMove={() => setActiveResultIndex(optionIndex)}
              onClick={() => {
                choose(location);
                searchInputRef.current?.blur();
              }}
            >
              <span>{locationLabel(location)}</span>
              <small>
                {LOCATION_KIND_LABEL[location.kind]} · {location.timezone}
              </small>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className="location-picker">
      <label
        className="location-search-label control-label-with-shortcut"
        htmlFor={`${resultsId}-search`}
      >
        <span>Find a place</span>
        <kbd
          className="keyboard-shortcut"
          aria-hidden="true"
          title="Press / to search"
        >
          /
        </kbd>
      </label>
      <div className="search-row">
        <input
          ref={searchInputRef}
          id={`${resultsId}-search`}
          type="search"
          value={query}
          placeholder="City or postcode"
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-keyshortcuts="/"
          aria-controls={resultsId}
          aria-expanded={expanded}
          {...(activeResult === undefined
            ? {}
            : { "aria-activedescendant": `${resultsId}-option-${activeResultIndex}` })}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={closeResults}
          onChange={(event) => {
            setOpen(true);
            setActiveResultIndex(-1);
            onQueryChange(event.target.value);
          }}
          onKeyDown={handleKeyDown}
        />
        <button
          type="button"
          className="device-location-button"
          aria-label="Use device location"
          title="Use device location"
          onClick={onUseCurrentLocation}
        >
          <DeviceLocationIcon />
        </button>
      </div>
      <div
        id={resultsId}
        className="search-results"
        role="listbox"
        aria-label="Places"
        onMouseDown={(event) => event.preventDefault()}
      >
        {renderGroup("Recent locations", recents)}
        {renderGroup("Search results", liveResults, recents.length)}
      </div>
      <div className="search-message" aria-live="polite">
        {open && searchState === "loading" && "Searching…"}
        {open && searchState === "success" && options.length === 0 &&
          "No places found."}
        {open && searchState === "error" &&
          "Location search is temporarily unavailable."}
        {message}
      </div>
      {showQuickLocations && !expanded && term.length === 0 && (
        <div className="quick-locations" aria-label="Suggested locations">
          <p>Popular places</p>
          <div>
            {QUICK_LOCATIONS.map(({ label, location }) => (
              <button
                key={location.id}
                type="button"
                onClick={() => onSelectLocation(location)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export interface SelectedLocationCardProps {
  selected: SavedLocation;
  currentInstant?: string;
}

export function SelectedLocationCard({
  selected,
  currentInstant,
}: SelectedLocationCardProps) {
  const { location } = selected;
  const [now, setNow] = useState(() =>
    currentInstant === undefined ? new Date() : new Date(currentInstant),
  );

  useEffect(() => {
    if (currentInstant !== undefined) {
      setNow(new Date(currentInstant));
      return undefined;
    }

    const interval = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(interval);
  }, [currentInstant]);

  const localTime = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: location.timezone,
  }).format(now);

  return (
    <article className="selected-location">
      <div>
        <p className="card-label">Selected location</p>
        <h2>{location.displayName}</h2>
        <p>
          {LOCATION_KIND_LABEL[location.kind]} · {" "}
          {location.coordinates.latitude.toFixed(3)}, {" "}
          {location.coordinates.longitude.toFixed(3)} · {location.timezone}
        </p>
      </div>
      <div className="selected-location-time">
        <span>Local time</span>
        <time dateTime={now.toISOString()}>{localTime}</time>
      </div>
    </article>
  );
}

export function ForecastLoading() {
  return (
    <section className="forecast-loading" aria-live="polite">
      <span className="loading-orb" />
      <div>
        <strong>Fetching the forecast</strong>
        <p>Current conditions, hourly outlook, and the next seven days.</p>
      </div>
    </section>
  );
}

export interface WeatherPageProps {
  query: string;
  results: ResolvedLocation[];
  recentLocations?: readonly ResolvedLocation[];
  searchState: SearchState;
  selected?: SavedLocation;
  locationMessage?: string;
  weather?: WeatherResponse;
  forecastState: ForecastState;
  forecastMessage?: string;
  providers: ProviderDescriptor[];
  providerMessage?: string;
  weatherStale?: boolean;
  currentInstant?: string;
  onQueryChange(query: string): void;
  onSelectLocation(location: ResolvedLocation): void;
  onUseCurrentLocation(): void;
  onSelectProvider(providerId: string): void;
}

export function WeatherPage({
  query,
  results,
  recentLocations = [],
  searchState,
  selected,
  locationMessage,
  weather,
  forecastState,
  forecastMessage,
  providers,
  providerMessage,
  weatherStale = false,
  currentInstant,
  onQueryChange,
  onSelectLocation,
  onUseCurrentLocation,
  onSelectProvider,
}: WeatherPageProps) {
  const selectedProvider = providers.find(
    (provider) => provider.id === selected?.providerId,
  );
  return (
    <main className="shell">
      <section className="hero">
        <div className={`page-controls${selected ? " has-provider" : ""}`}>
          <LocationPicker
            query={query}
            results={results}
            recentLocations={recentLocations}
            searchState={searchState}
            showQuickLocations={selected === undefined}
            {...(locationMessage === undefined ? {} : { message: locationMessage })}
            onQueryChange={onQueryChange}
            onSelectLocation={onSelectLocation}
            onUseCurrentLocation={onUseCurrentLocation}
          />
          {selected && (
            <ProviderChooser
              providers={providers}
              selectedProviderId={selected.providerId}
              {...(providerMessage === undefined
                ? {}
                : { message: providerMessage })}
              onSelect={onSelectProvider}
            />
          )}
        </div>
        {selected && (
          <SelectedLocationCard
            selected={selected}
            {...(currentInstant === undefined ? {} : { currentInstant })}
          />
        )}
        {selected && forecastState === "loading" && <ForecastLoading />}
        {selected && weather && (
          <WeatherView
            weather={weather}
            {...(selectedProvider === undefined
              ? {}
              : { provider: selectedProvider })}
            refreshing={forecastState === "refreshing"}
            stale={weatherStale}
            {...(forecastMessage === undefined
              ? {}
              : { message: forecastMessage })}
          />
        )}
        {selected && forecastState === "error" && !weather && (
          <p className="forecast-error" role="alert">
            {forecastMessage}
          </p>
        )}
      </section>
    </main>
  );
}
