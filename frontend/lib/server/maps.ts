import "server-only";

import { HttpError } from "./http";

/**
 * Nearest eye-care facilities for a referred patient, using Google Maps Platform:
 *   1. Places API (New) Text Search finds eye hospitals around the clinic (Pro fields only).
 *   2. Routes API computeRouteMatrix gives the drive time and distance to each, with traffic.
 * Only the clinic's coordinates go to Google, never patient data. Results are cached per ~100 m cell
 * for an hour to save quota; daily quota caps in the Cloud console are the hard limit.
 */

export interface Facility {
  id: string;
  name: string;
  address: string;
  maps_url: string;
  location: { lat: number; lng: number };
  drive_seconds: number | null;
  distance_meters: number | null;
}

export interface FacilitiesResult {
  origin: { lat: number; lng: number; source: "device" | "default" };
  facilities: Facility[];
}

const SEARCH_RADII_M = [30_000, 50_000]; // Places caps the bias circle at 50 km
const MAX_RESULTS = 5;
const SHOW = 3;
const TIMEOUT_MS = 10_000;
const CACHE_MS = 60 * 60_000;
const cache = new Map<string, { at: number; facilities: Facility[] }>();

function serverKey(): string {
  const k = process.env.GOOGLE_MAPS_SERVER_KEY?.trim();
  if (!k) throw new HttpError(503, "Facility search is not configured.", "maps_not_configured");
  return k;
}

/** Default origin when the device location is not shared: "lat,lng" in REFERRAL_DEFAULT_ORIGIN. */
export function defaultOrigin(): { lat: number; lng: number } | null {
  const [lat, lng] = (process.env.REFERRAL_DEFAULT_ORIGIN ?? "").split(",").map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

async function google<T>(url: string, fieldMask: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "X-Goog-Api-Key": serverKey(), "X-Goog-FieldMask": fieldMask },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(504, "Google Maps did not answer in time. Try again.", "maps_timeout");
  }
  if (res.status === 429) throw new HttpError(429, "Facility search limit reached for today.", "maps_quota");
  if (!res.ok) {
    console.warn(`[maps] ${new URL(url).pathname} HTTP ${res.status}`);
    throw new HttpError(502, "Facility search failed. Try again.", "maps_error");
  }
  return (await res.json()) as T;
}

interface PlacesResponse {
  places?: { id: string; displayName?: { text: string }; formattedAddress?: string; googleMapsUri?: string; location: { latitude: number; longitude: number } }[];
}

async function searchEyeCare(origin: { lat: number; lng: number }): Promise<Facility[]> {
  for (const radius of SEARCH_RADII_M) {
    const data = await google<PlacesResponse>(
      "https://places.googleapis.com/v1/places:searchText",
      "places.id,places.displayName,places.formattedAddress,places.location,places.googleMapsUri",
      {
        textQuery: "eye hospital",
        maxResultCount: MAX_RESULTS,
        languageCode: "en",
        regionCode: "PK",
        locationBias: { circle: { center: { latitude: origin.lat, longitude: origin.lng }, radius } },
      },
    );
    const places = data.places ?? [];
    if (places.length) {
      return places.map((p) => ({
        id: p.id,
        name: p.displayName?.text ?? "Eye-care facility",
        address: p.formattedAddress ?? "",
        maps_url: p.googleMapsUri ?? `https://www.google.com/maps/search/?api=1&query_place_id=${p.id}`,
        location: { lat: p.location.latitude, lng: p.location.longitude },
        drive_seconds: null,
        distance_meters: null,
      }));
    }
  }
  return [];
}

interface MatrixElement {
  destinationIndex: number;
  duration?: string; // "123s"
  distanceMeters?: number;
  condition?: string;
}

async function addDriveTimes(origin: { lat: number; lng: number }, facilities: Facility[]): Promise<void> {
  const elements = await google<MatrixElement[]>(
    "https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix",
    "destinationIndex,duration,distanceMeters,condition",
    {
      origins: [{ waypoint: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } } }],
      destinations: facilities.map((f) => ({
        waypoint: { location: { latLng: { latitude: f.location.lat, longitude: f.location.lng } } },
      })),
      travelMode: "DRIVE",
      routingPreference: "TRAFFIC_AWARE",
    },
  );
  for (const e of elements) {
    const f = facilities[e.destinationIndex];
    if (!f || e.condition !== "ROUTE_EXISTS") continue;
    f.drive_seconds = e.duration ? Number.parseInt(e.duration, 10) : null;
    f.distance_meters = e.distanceMeters ?? null;
  }
}

export async function nearestEyeCare(origin: { lat: number; lng: number }): Promise<Facility[]> {
  const key = `${origin.lat.toFixed(3)},${origin.lng.toFixed(3)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.facilities;

  const facilities = await searchEyeCare(origin);
  if (facilities.length) {
    try {
      await addDriveTimes(origin, facilities);
    } catch (err) {
      // Facilities without drive times are still useful; keep them in search order.
      console.warn("[maps] route matrix failed:", err instanceof Error ? err.message : err);
    }
  }
  const sorted = facilities
    .sort((a, b) => (a.drive_seconds ?? Number.POSITIVE_INFINITY) - (b.drive_seconds ?? Number.POSITIVE_INFINITY))
    .slice(0, SHOW);
  cache.set(key, { at: Date.now(), facilities: sorted });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return sorted;
}
