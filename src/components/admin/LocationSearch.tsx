import { useEffect, useState } from "react";
import { MapPin, Search, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { apiClient } from "@/lib/api-client";

export interface PickedLocation {
  label: string;
  lat: number;
  lng: number;
}

/**
 * Global location search — countries, regions, cities, areas and postcodes.
 * Queries backend location taxonomy and OpenStreetMap Nominatim geocoding.
 */
export function LocationSearch({
  value,
  onChange,
}: {
  value: PickedLocation | null;
  onChange: (v: PickedLocation | null) => void;
}) {
  const [q, setQ] = useState("");
  const [localResults, setLocalResults] = useState<PickedLocation[]>([]);
  const [remote, setRemote] = useState<PickedLocation[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setLocalResults([]);
      setRemote([]);
      return;
    }

    const ctrl = new AbortController();
    const t = setTimeout(() => {
      apiClient
        .get("/public/taxonomies/locations/", {
          params: { search: trimmed },
          signal: ctrl.signal,
        })
        .then((res) => {
          const rows = res.data?.results || (Array.isArray(res.data) ? res.data : []);
          const mapped: PickedLocation[] = rows
            .filter((r: any) => r.latitude != null && r.longitude != null)
            .slice(0, 5)
            .map((r: any) => ({
              label: r.full_path || (r.country_code ? `${r.name}, ${r.country_code}` : r.name),
              lat: Number(r.latitude),
              lng: Number(r.longitude),
            }));
          setLocalResults(mapped);
        })
        .catch(() => {});

      if (trimmed.length >= 3) {
        fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(trimmed)}`,
          { signal: ctrl.signal, headers: { Accept: "application/json" } },
        )
          .then((r) => r.json())
          .then((rows: { display_name: string; lat: string; lon: string }[]) =>
            setRemote(
              rows.map((r) => ({ label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) })),
            ),
          )
          .catch(() => {});
      }
    }, 350);

    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const results = [
    ...localResults,
    ...remote.filter(
      (r) => !localResults.some((l) => r.label.startsWith(l.label.split(",")[0] ?? "")),
    ),
  ];

  if (value) {
    return (
      <div className="flex h-9 items-center gap-2 rounded-md border border-input bg-background px-3 text-sm">
        <MapPin className="size-4 shrink-0 text-primary" />
        <span className="flex-1 truncate">{value.label}</span>
        <button type="button" aria-label="Clear location" onClick={() => onChange(null)}>
          <X className="size-4 text-muted-foreground" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search any city, country or postcode…"
        className="pl-9"
      />
      {open && results.length > 0 && (
        <div className="absolute z-[1000] mt-1 w-full overflow-hidden rounded-md border border-border bg-popover shadow-lg">
          {results.slice(0, 8).map((r) => (
            <button
              type="button"
              key={`${r.label}-${r.lat}`}
              className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange(r);
                setQ("");
                setOpen(false);
              }}
            >
              <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              <span className="line-clamp-2">{r.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
