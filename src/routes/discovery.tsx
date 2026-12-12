import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { AlertCircle, BadgeCheck, Columns2, List, Map as MapIcon, SlidersHorizontal, X } from "lucide-react";

import { PageHeader } from "@/components/admin/PageHeader";
import { UserAvatar } from "@/components/admin/UserAvatar";
import { LocationSearch, type PickedLocation } from "@/components/admin/LocationSearch";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { CATEGORY_NAMES, COUNTRY_OPTIONS, LANGUAGE_OPTIONS, compact } from "@/data/mock";
import { distanceKm, placeLabel } from "@/data/geo";
import { cn } from "@/lib/utils";
import type { Influencer, SocialPlatform } from "@/data/types";
import { adminApi } from "@/lib/admin-api";

const WorldMap = lazy(() =>
  import("@/components/admin/WorldMap").then((m) => ({ default: m.WorldMap })),
);

export const Route = createFileRoute("/discovery")({
  head: () => ({
    meta: [
      { title: "Creator Map — Influencers.com SaaS Manager" },
      {
        name: "description",
        content:
          "Discover influencers anywhere in the world with a global map, radius search and filters.",
      },
      { property: "og:title", content: "Creator Map — Influencers.com SaaS Manager" },
      { property: "og:description", content: "Discover influencers anywhere in the world." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      { rel: "stylesheet", href: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" },
      {
        rel: "stylesheet",
        href: "https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css",
      },
      {
        rel: "stylesheet",
        href: "https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.Default.css",
      },
    ],
  }),
  component: DiscoveryPage,
});

const ANY = "__any";
const RADII = ["10", "25", "50", "100", "250", "500"];
const FOLLOWERS = [
  { v: "0", l: "Any" },
  { v: "10000", l: "10K+" },
  { v: "50000", l: "50K+" },
  { v: "100000", l: "100K+" },
  { v: "500000", l: "500K+" },
];

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { v: string; l: string }[];
}) {
  const id = `discovery-filter-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="h-9">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.v} value={o.v}>
              {o.l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

const anyOf = (label: string, list: string[]) => [
  { v: ANY, l: `Any ${label}` },
  ...list.map((x) => ({ v: x, l: x })),
];

function DiscoveryPage() {
  const [influencersList, setInfluencersList] = useState<Influencer[]>([]);
  const [platformsList, setPlatformsList] = useState<SocialPlatform[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loc, setLoc] = useState<PickedLocation | null>(null);
  const [radius, setRadius] = useState("50");
  const [country, setCountry] = useState(ANY);
  const [category, setCategory] = useState(ANY);
  const [language, setLanguage] = useState(ANY);
  const [platform, setPlatform] = useState(ANY);
  const [followers, setFollowers] = useState("0");
  const [verified, setVerified] = useState(ANY);
  const [view, setView] = useState<"split" | "map" | "list">("split");
  const [mobileMap, setMobileMap] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const hasFilters =
    Boolean(loc) ||
    radius !== "50" ||
    country !== ANY ||
    category !== ANY ||
    language !== ANY ||
    platform !== ANY ||
    followers !== "0" ||
    verified !== ANY;

  const clearFilters = () => {
    setLoc(null);
    setRadius("50");
    setCountry(ANY);
    setCategory(ANY);
    setLanguage(ANY);
    setPlatform(ANY);
    setFollowers("0");
    setVerified(ANY);
  };

  const loadDiscovery = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [iRes, pRes] = await Promise.allSettled([
        adminApi.getInfluencers(),
        adminApi.getSocialPlatforms(),
      ]);
      if (iRes.status === "rejected") {
        setError("Failed to load creators for map discovery.");
      }
      if (iRes.status === "fulfilled") {
        const raw = iRes.value?.results || (Array.isArray(iRes.value) ? iRes.value : []);
        const list = raw.map((item: any) => ({
          ...item,
          id: String(item.id),
          name: item.name || item.display_name || item.handle || "Creator",
          avatar: item.avatar || item.photo_url || "",
          categories:
            Array.isArray(item.categories) && item.categories.length > 0 ? item.categories : [],
          location: {
            city: item.location?.city || item.primary_city || "—",
            country: item.location?.country || "—",
            countryCode: item.location?.countryCode || "",
            lat: typeof item.location?.lat === "number" ? item.location.lat : 0,
            lng: typeof item.location?.lng === "number" ? item.location.lng : 0,
            currency: item.location?.currency || "INR",
            languages: Array.isArray(item.location?.languages) ? item.location.languages : [],
            district: item.location?.district || "",
            region: item.location?.region || "",
          },
          serviceLocations:
            Array.isArray(item.serviceLocations) && item.serviceLocations.length > 0
              ? item.serviceLocations
              : [],
          languages:
            Array.isArray(item.languages) && item.languages.length > 0
              ? item.languages
              : Array.isArray(item.location?.languages)
                ? item.location.languages
                : [],
          platforms: Array.isArray(item.platforms) ? item.platforms : [],
          followers: item.followers || 0,
          engagement: typeof item.engagement === "number" ? item.engagement : 0,
          verification: (item.verification || "unverified").toLowerCase(),
        }));
        setInfluencersList(list);
      }
      if (pRes.status === "fulfilled") {
        const list = pRes.value?.results || (Array.isArray(pRes.value) ? pRes.value : []);
        setPlatformsList(list);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDiscovery();
  }, [loadDiscovery]);

  const results = useMemo(
    () =>
      influencersList.filter(
        (i) =>
          (!loc ||
            (i.location &&
              typeof i.location.lat === "number" &&
              typeof i.location.lng === "number" &&
              distanceKm(loc, i.location) <= Number(radius))) &&
          (country === ANY || i.location?.country === country) &&
          (category === ANY || (i.categories || []).includes(category)) &&
          (language === ANY || (i.languages || []).includes(language)) &&
          (platform === ANY || (i.platforms || []).includes(platform)) &&
          (i.followers || 0) >= Number(followers) &&
          (verified === ANY || i.verification === verified),
      ),
    [influencersList, loc, radius, country, category, language, platform, followers, verified],
  );

  const markers = useMemo(
    () =>
      results
        .filter(
          (i) =>
            i.location &&
            typeof i.location.lat === "number" &&
            typeof i.location.lng === "number" &&
            !isNaN(i.location.lat) &&
            !isNaN(i.location.lng),
        )
        .map((i) => ({
          id: i.id,
          lat: i.location.lat,
          lng: i.location.lng,
          title: i.name,
          subtitle: `${(i.categories && i.categories[0]) || "Creator"} · ${i.location?.city ? placeLabel(i.location) : "Global"} · ${compact(i.followers || 0)}`,
        })),
    [results],
  );
  const center = useMemo(() => (loc ? { ...loc, radiusKm: Number(radius) } : null), [loc, radius]);

  const filters = (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label className="text-xs text-muted-foreground">Location</Label>
        <LocationSearch value={loc} onChange={setLoc} />
      </div>
      <FilterSelect
        label="Radius"
        value={radius}
        onChange={setRadius}
        options={RADII.map((r) => ({ v: r, l: `${r} km` }))}
      />
      <FilterSelect
        label="Country"
        value={country}
        onChange={setCountry}
        options={anyOf("country", COUNTRY_OPTIONS)}
      />
      <FilterSelect
        label="Category"
        value={category}
        onChange={setCategory}
        options={anyOf("category", CATEGORY_NAMES)}
      />
      <FilterSelect
        label="Language"
        value={language}
        onChange={setLanguage}
        options={anyOf("language", LANGUAGE_OPTIONS)}
      />
      <FilterSelect
        label="Social platform"
        value={platform}
        onChange={setPlatform}
        options={anyOf(
          "platform",
          platformsList.filter((p: any) => p.status === "active").map((p: any) => p.name),
        )}
      />
      <FilterSelect
        label="Followers"
        value={followers}
        onChange={setFollowers}
        options={FOLLOWERS}
      />
      <FilterSelect
        label="Verification"
        value={verified}
        onChange={setVerified}
        options={[
          { v: ANY, l: "Any status" },
          { v: "verified", l: "Verified" },
          { v: "pending", l: "Pending" },
          { v: "unverified", l: "Unverified" },
        ]}
      />
      {hasFilters && (
        <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={clearFilters}>
          <X className="size-3.5" /> Clear filters
        </Button>
      )}
    </div>
  );

  const map = (
    <ClientOnly fallback={<div className="h-full w-full animate-pulse bg-muted" />}>
      <Suspense fallback={<div className="h-full w-full animate-pulse bg-muted" />}>
        <WorldMap
          markers={markers}
          center={center}
          onSelect={setSelected}
          className="h-full w-full"
        />
      </Suspense>
    </ClientOnly>
  );

  const list = (
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
      {loading ? (
        Array.from({ length: 4 }, (_, idx) => (
          <div key={`dsk-${idx}`} className="panel flex items-center gap-3 p-3">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-48" />
            </div>
            <Skeleton className="h-5 w-14" />
          </div>
        ))
      ) : (
        <>
          {results.map((i) => (
            <Link
              key={i.id}
              to="/influencers/$id"
              params={{ id: i.id }}
              className={cn(
                "panel flex items-center gap-3 p-3 transition-colors hover:border-primary/50",
                selected === i.id && "border-primary ring-1 ring-primary",
              )}
            >
              <UserAvatar name={i.name} src={i.avatar} size={40} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 truncate text-sm font-semibold">
                  {i.name}
                  {i.verification === "verified" && <BadgeCheck className="size-3.5 text-primary" />}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {(Array.isArray(i.categories) && i.categories.length > 0
                    ? i.categories
                    : ["General"]
                  ).join(", ")}{" "}
                  · {i.location?.city ? placeLabel(i.location) : "Global"}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  Available:{" "}
                  {(Array.isArray(i.serviceLocations) && i.serviceLocations.length > 0
                    ? i.serviceLocations
                    : ["Worldwide"]
                  ).join(" · ")}
                </p>
              </div>
              <div className="text-right">
                <p className="num text-sm font-bold">{compact(i.followers || 0)}</p>
                <p className="num text-[11px] text-muted-foreground">
                  {i.engagement > 0 ? `${i.engagement}% eng.` : "—"}
                </p>
              </div>
            </Link>
          ))}
          {results.length === 0 && (
            <div className="panel flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
              <p>No creators match. Try a larger radius or another location.</p>
              {hasFilters && (
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  <X className="size-3.5" /> Clear filters
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Creator Map"
        description="Discover influencers anywhere in the world by location, radius and audience filters."
        actions={
          <ToggleGroup
            type="single"
            value={view}
            onValueChange={(v) => v && setView(v as typeof view)}
            className="hidden rounded-md border border-border lg:flex"
          >
            <ToggleGroupItem value="list" aria-label="List view">
              <List className="size-4" />
            </ToggleGroupItem>
            <ToggleGroupItem value="split" aria-label="Split view">
              <Columns2 className="size-4" />
            </ToggleGroupItem>
            <ToggleGroupItem value="map" aria-label="Map view">
              <MapIcon className="size-4" />
            </ToggleGroupItem>
          </ToggleGroup>
        }
      />

      {error && (
        <div
          className="panel flex flex-wrap items-center justify-between gap-2 border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm"
          role="alert"
        >
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadDiscovery()}>
            Retry
          </Button>
        </div>
      )}

      {/* Mobile controls */}
      <div className="flex items-center gap-2 lg:hidden">
        <div className="flex-1">
          <LocationSearch value={loc} onChange={setLoc} />
        </div>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Filters">
              <SlidersHorizontal className="size-4" />
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto">
            <SheetHeader>
              <SheetTitle>Filters</SheetTitle>
            </SheetHeader>
            <div className="p-4">
              {filters}
              <div className="mt-4 flex justify-end">
                <SheetClose asChild>
                  <Button size="sm">Done</Button>
                </SheetClose>
              </div>
            </div>
          </SheetContent>
        </Sheet>
        <Button
          variant="outline"
          size="icon"
          aria-label="Toggle map"
          onClick={() => setMobileMap((m) => !m)}
        >
          {mobileMap ? <List className="size-4" /> : <MapIcon className="size-4" />}
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        <span className="num font-semibold text-foreground">{results.length}</span> creators
        {loc ? ` within ${radius} km of ${loc.label.split(",")[0]}` : " worldwide"}
      </p>

      {/* Mobile body */}
      <div className="lg:hidden">
        {mobileMap ? (
          <div className="h-[65vh] overflow-hidden rounded-lg border border-border">{map}</div>
        ) : (
          list
        )}
      </div>

      {/* Desktop body */}
      <div className="hidden gap-4 lg:grid lg:grid-cols-[240px_1fr]">
        <aside className="panel h-fit p-4">{filters}</aside>
        <div className={cn("grid gap-4", view === "split" && "xl:grid-cols-[1fr_380px]")}>
          {view !== "list" && (
            <div
              className={cn(
                "overflow-hidden rounded-lg border border-border",
                view === "map" ? "h-[680px]" : "h-[560px]",
              )}
            >
              {map}
            </div>
          )}
          {view !== "map" && (
            <div className={cn(view === "split" && "xl:max-h-[560px] xl:overflow-y-auto")}>
              {list}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
