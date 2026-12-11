"use client";

import { Crosshair, Loader2, MapPin, Navigation } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, getFacilities, type FacilitiesResponse, type Facility } from "@/lib/client/api";
import type { Urgency } from "@/lib/types";
import { cn } from "@/lib/utils";

function driveTime(s: number | null): string | null {
  if (s == null) return null;
  const min = Math.max(1, Math.round(s / 60));
  return min < 60 ? `${min} min drive` : `${Math.floor(min / 60)} h ${min % 60} min drive`;
}

function distance(m: number | null): string | null {
  if (m == null) return null;
  return m < 1000 ? `${m} m` : `${(m / 1000).toFixed(1)} km`;
}

function directionsUrl(f: Facility): string {
  const q = new URLSearchParams({ api: "1", destination: f.name, destination_place_id: f.id, travelmode: "driving" });
  return `https://www.google.com/maps/dir/?${q}`;
}

/**
 * Where a referred patient can go next: the nearest eye-care facilities with drive time,
 * from Google Places + Routes. Closing the gap between "referred" and "seen by a specialist".
 */
export function NearestEyeCare({ screeningId, urgency }: { screeningId: string; urgency: Urgency }) {
  const [data, setData] = useState<FacilitiesResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refining, setRefining] = useState(false);

  const store = useCallback(
    (p: Promise<FacilitiesResponse>) =>
      p
        .then((r) => {
          setData(r);
          setError(null);
        })
        .catch((e) => setError(e instanceof ApiError ? e.message : "Could not load nearby eye care.")),
    [],
  );

  // First load uses the default clinic area, so a result never waits on a permission prompt.
  useEffect(() => {
    void store(getFacilities(screeningId));
  }, [screeningId, store]);

  function locateClinic() {
    if (!("geolocation" in navigator)) {
      setError("This device cannot share its location.");
      return;
    }
    setRefining(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void store(getFacilities(screeningId, { lat: pos.coords.latitude, lng: pos.coords.longitude })).finally(() =>
          setRefining(false),
        );
      },
      () => {
        setRefining(false);
        setError("Location was not shared, so times are from the default clinic area.");
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600_000 },
    );
  }

  const loading = refining || (!data && !error);
  const fromDevice = data?.origin.source === "device";

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-xl font-medium tracking-tight">
          Nearest eye care
          {!fromDevice && (
            <Button size="sm" variant="outline" onClick={locateClinic} disabled={loading}>
              {refining ? <Loader2 className="animate-spin" /> : <Crosshair />} Use this clinic&apos;s location
            </Button>
          )}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          {urgency === "urgent"
            ? "Send the patient to one of these today or tomorrow."
            : "Help the patient choose where to book the specialist visit."}{" "}
          {data && (fromDevice ? "Drive times from this clinic, with current traffic." : "Drive times from the default clinic area.")}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading && !data ? (
          <div className="space-y-3" aria-busy="true" aria-label="Finding nearby eye care">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[68px] animate-pulse rounded-2xl bg-white/[0.04]" />
            ))}
          </div>
        ) : data && data.facilities.length > 0 ? (
          <ol className={cn("space-y-2.5 transition-opacity", loading && "opacity-50")}>
            {data.facilities.map((f, i) => (
              <li key={f.id} className="flex items-start gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-3.5">
                <MapPin className={cn("mt-0.5 size-4 shrink-0", i === 0 ? "text-foreground" : "text-muted-foreground")} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-medium leading-snug">{f.name}</p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">{f.address}</p>
                  <p className="mt-1 text-sm">
                    {[driveTime(f.drive_seconds), distance(f.distance_meters)].filter(Boolean).join(" · ") || "Drive time unavailable"}
                  </p>
                </div>
                <Button asChild size="sm" variant="outline" className="shrink-0">
                  <a href={directionsUrl(f)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${f.name}`}>
                    <Navigation /> Directions
                  </a>
                </Button>
              </li>
            ))}
          </ol>
        ) : !error ? (
          <p className="text-sm text-muted-foreground">No eye-care facility found within 50 km. Refer to the district hospital.</p>
        ) : null}
        {error && <p className="text-sm text-muted-foreground">{error}</p>}
        <p className="text-xs text-muted-foreground">Results from Google Maps</p>
      </CardContent>
    </Card>
  );
}
