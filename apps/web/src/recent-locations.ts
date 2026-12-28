import {
  ResolvedLocationSchema,
  WeatherQuerySchema,
  type ResolvedLocation,
} from "@weather/contracts";

const STORAGE_KEY = "sun:recent-locations";
const MAX_RECENT_LOCATIONS = 5;

function recentLocationsFrom(value: unknown): ResolvedLocation[] {
  if (!Array.isArray(value)) return [];

  const recent: ResolvedLocation[] = [];
  for (const item of value) {
    const parsed = ResolvedLocationSchema.safeParse(item);
    if (!parsed.success) continue;
    const { id, displayName, timezone } = parsed.data;
    if (
      !id.trim() ||
      !displayName.trim() ||
      recent.some((place) => place.id === id)
    ) {
      continue;
    }

    // The selected location's clock needs a valid IANA timezone.
    const zone = WeatherQuerySchema.shape.timezone.safeParse(timezone);
    if (!zone.success) continue;
    recent.push({ ...parsed.data, timezone: zone.data });
    if (recent.length === MAX_RECENT_LOCATIONS) break;
  }
  return recent;
}

export function loadRecentLocations(): ResolvedLocation[] {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === null ? [] : recentLocationsFrom(JSON.parse(saved));
  } catch {
    return [];
  }
}

export function rememberLocation(
  location: ResolvedLocation,
  recent: readonly ResolvedLocation[],
): ResolvedLocation[] {
  const next = recentLocationsFrom([location, ...recent]);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Keep the updated list in memory even when storage is blocked or full.
  }
  return next;
}
