import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, ChevronRight, MapPin, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, PageHeader } from "@/components/admin/PageHeader";
import { saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LEVEL_LABEL, LOCATION_LEVELS, type LocationLevel } from "@/data/geo";
import { Switch } from "@/components/ui/switch";
import type { LocationNode } from "@/data/types";
import { cn } from "@/lib/utils";
import { adminApi } from "@/lib/admin-api";

export const Route = createFileRoute("/locations")({
  head: () => ({
    meta: [
      { title: "Locations — Influencers.com SaaS Manager" },
      {
        name: "description",
        content:
          "Global location hierarchy — countries, regions, districts, cities and areas — powering creator discovery worldwide.",
      },
      { property: "og:title", content: "Locations — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Global location hierarchy powering creator discovery worldwide.",
      },
    ],
  }),
  component: LocationsPage,
});

function Node({
  node,
  depth,
  forceExpand,
  onToggle,
  onEdit,
}: {
  node: LocationNode;
  depth: number;
  forceExpand: boolean | null;
  onToggle: (node: LocationNode, active: boolean) => void;
  onEdit: (node: LocationNode) => void;
}) {
  const [open, setOpen] = useState(depth < 1);
  useEffect(() => {
    if (forceExpand !== null) setOpen(forceExpand);
  }, [forceExpand]);
  const hasChildren = Boolean(node.children?.length);
  const normalizedType = (node.type || "city").toLowerCase() as LocationLevel;
  const label = LEVEL_LABEL[normalizedType];
  const levelText = label ? label.split(" /")[0] : String(node.type || "Location");

  return (
    <div>
      <div
        className="flex flex-wrap items-center gap-2 border-b border-border/70 py-2 pr-3 transition-colors hover:bg-muted/40"
        style={{ paddingLeft: 12 + Math.min(depth, 4) * 14 }}
      >
        <div className="flex min-w-[180px] flex-1 items-center gap-2">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-muted"
              aria-expanded={open}
              aria-label={`${open ? "Collapse" : "Expand"} ${node.name}`}
            >
              <ChevronRight className={cn("size-4 transition-transform", open && "rotate-90")} />
            </button>
          ) : (
            <span className="grid size-8 shrink-0 place-items-center">
              <MapPin className="size-3.5 text-muted-foreground" />
            </span>
          )}
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{node.name}</span>
          <span className="shrink-0 rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
            {levelText}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Switch
            checked={node.status !== "inactive"}
            aria-label={`Toggle ${node.name}`}
            onCheckedChange={(v) => onToggle(node, v)}
          />
          <span className="num w-20 text-right text-xs text-muted-foreground">
            {node.creators || 0} creators
          </span>
          <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" onClick={() => onEdit(node)}>
            Edit
          </Button>
        </div>
      </div>
      {open &&
        node.children?.map((child) => (
          <Node
            key={child.id}
            node={child}
            depth={depth + 1}
            forceExpand={forceExpand}
            onToggle={onToggle}
            onEdit={onEdit}
          />
        ))}
    </div>
  );
}

function filterTree(nodes: LocationNode[], q: string): LocationNode[] {
  const needle = q.trim().toLowerCase();
  if (!needle) return nodes;
  return nodes
    .map((n) => {
      const children = n.children ? filterTree(n.children, needle) : undefined;
      const matches = n.name.toLowerCase().includes(needle);
      if (!matches && (!children || children.length === 0)) return null;
      return { ...n, ...(children ? { children } : {}) };
    })
    .filter((x): x is LocationNode => x !== null);
}

function updateNodeInTree(
  nodes: LocationNode[],
  id: string,
  patch: Partial<LocationNode>,
): LocationNode[] {
  return nodes.map((n) => ({
    ...(n.id === id ? { ...n, ...patch } : n),
    ...(n.children ? { children: updateNodeInTree(n.children, id, patch) } : {}),
  }));
}

function LocationsPage() {
  const [items, setItems] = useState<LocationNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [expandAll, setExpandAll] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState<string>("city");
  const [parent, setParent] = useState<string>("");
  const [name, setName] = useState<string>("");
  const [latitude, setLatitude] = useState<string>("");
  const [longitude, setLongitude] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const [editingNode, setEditingNode] = useState<LocationNode | null>(null);
  const [editName, setEditName] = useState("");
  const [editActive, setEditActive] = useState(true);
  const [editSaving, setEditSaving] = useState(false);

  const loadLocations = useCallback(() => {
    setLoading(true);
    setError(null);
    adminApi
      .getLocations()
      .then((res: any) => {
        const raw = res?.results || (Array.isArray(res) ? res : []);
        const mapNode = (r: any): LocationNode => {
          const item: LocationNode = {
            id: String(r.id),
            name: r.name,
            type: (r.type || "city").toLowerCase() as LocationNode["type"],
            creators: r.creators || 0,
            status: r.is_active === false ? "inactive" : "active",
          };
          if (Array.isArray(r.children) && r.children.length > 0) {
            item.children = r.children.map(mapNode);
          }
          return item;
        };

        const topLevel = raw.filter((r: any) => !r.parent);
        const childMap = new Map<string, any[]>();
        raw.forEach((r: any) => {
          if (r.parent) {
            const pId = typeof r.parent === "object" ? String(r.parent.id) : String(r.parent);
            if (!childMap.has(pId)) childMap.set(pId, []);
            childMap.get(pId)!.push(r);
          }
        });

        const buildTree = (nodes: any[]): LocationNode[] =>
          nodes.map((n) => {
            const nId = String(n.id);
            const item = mapNode(n);
            if (childMap.has(nId)) {
              item.children = buildTree(childMap.get(nId)!);
            }
            return item;
          });

        const tree = topLevel.length > 0 ? buildTree(topLevel) : raw.map(mapNode);
        setItems(tree);
      })
      .catch((err: any) => {
        const msg = err?.response?.data?.detail || err?.message || "Failed to load locations";
        setError(msg);
        toast.error("Failed to load locations", { description: msg });
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadLocations();
  }, [loadLocations]);

  const handleToggle = async (node: LocationNode, v: boolean) => {
    const prevStatus: "active" | "inactive" = node.status ?? "active";
    setItems((tree) => updateNodeInTree(tree, node.id, { status: v ? "active" : "inactive" }));
    try {
      await adminApi.updateLocation(node.id, { is_active: v });
      toast.success(`Location ${node.name} ${v ? "activated" : "deactivated"}`);
    } catch (err: any) {
      setItems((tree) => updateNodeInTree(tree, node.id, { status: prevStatus }));
      toast.error("Failed to update location", {
        description: err?.response?.data?.detail || err?.message,
      });
    }
  };

  const handleOpenEdit = (node: LocationNode) => {
    setEditingNode(node);
    setEditName(node.name);
    setEditActive(node.status !== "inactive");
  };

  const handleSaveEdit = async () => {
    if (!editingNode || !editName.trim()) return;
    setEditSaving(true);
    try {
      await adminApi.updateLocation(editingNode.id, {
        name: editName.trim(),
        is_active: editActive,
      });
      saved("Location updated", editName.trim());
      setEditingNode(null);
      loadLocations();
    } catch (err: any) {
      toast.error("Failed to update location", {
        description: err?.response?.data?.detail || err?.message,
      });
    } finally {
      setEditSaving(false);
    }
  };

  const latErr =
    latitude.trim() !== "" &&
    (Number.isNaN(Number(latitude)) || Number(latitude) < -90 || Number(latitude) > 90)
      ? "Latitude must be between -90 and 90"
      : null;
  const lngErr =
    longitude.trim() !== "" &&
    (Number.isNaN(Number(longitude)) || Number(longitude) < -180 || Number(longitude) > 180)
      ? "Longitude must be between -180 and 180"
      : null;

  const handleAddLocation = async () => {
    if (!name.trim()) {
      toast.error("Location name is required.");
      return;
    }
    if (latErr || lngErr) {
      toast.error(latErr || lngErr || "Invalid coordinates");
      return;
    }
    setSubmitting(true);
    try {
      await adminApi.createLocation({
        name: name.trim(),
        type: level,
        parent: parent.trim() || undefined,
        latitude: latitude.trim() ? Number(latitude) : undefined,
        longitude: longitude.trim() ? Number(longitude) : undefined,
      });
      saved("Location added", name.trim());
      setOpen(false);
      setName("");
      setParent("");
      setLatitude("");
      setLongitude("");
      loadLocations();
    } catch (err: any) {
      const msg =
        err?.response?.data?.detail ||
        err?.response?.data?.name?.[0] ||
        "Failed to create location";
      toast.error("Failed to add location", { description: msg });
    } finally {
      setSubmitting(false);
    }
  };

  const visibleItems = useMemo(() => filterTree(items, searchTerm), [items, searchTerm]);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Locations"
        description="Country → region / state / province → district / county → city → area. Levels adapt per country; not every country uses every level."
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="size-4" /> Add location
          </Button>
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
          <Button variant="outline" size="sm" onClick={loadLocations}>
            Retry
          </Button>
        </div>
      )}

      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search locations…"
              aria-label="Search locations"
              className="h-9 pl-8 pr-8 text-sm"
            />
            {searchTerm && (
              <button
                type="button"
                aria-label="Clear location search"
                onClick={() => setSearchTerm("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setExpandAll((prev) => (prev === true ? false : true))}
          >
            {expandAll === true ? "Collapse all" : "Expand all"}
          </Button>
        </div>

        {loading ? (
          <div className="divide-y divide-border/70">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={`lsk-${i}`} className="flex items-center justify-between gap-3 px-4 py-3">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-5 w-28" />
              </div>
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          searchTerm ? (
            <EmptyState
              title="No locations match your search"
              description="Try a different name or clear the search filter."
              action={
                <Button variant="outline" size="sm" onClick={() => setSearchTerm("")}>
                  Clear search
                </Button>
              }
            />
          ) : (
            <EmptyState
              title="No locations yet"
              description="Add countries, regions, and cities to power creator discovery."
              action={
                <Button size="sm" onClick={() => setOpen(true)}>
                  <Plus className="size-4" /> Add location
                </Button>
              }
            />
          )
        ) : (
          visibleItems.map((n) => (
            <Node
              key={n.id}
              node={n}
              depth={0}
              forceExpand={searchTerm.trim() ? true : expandAll}
              onToggle={(node, v) => void handleToggle(node, v)}
              onEdit={handleOpenEdit}
            />
          ))
        )}
      </div>

      <Dialog open={open} onOpenChange={(o) => !submitting && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add location</DialogTitle>
            <DialogDescription>
              Locations are used for creator filters, requirements and campaign targeting.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="loc-level">Level</Label>
              <Select value={level} onValueChange={setLevel}>
                <SelectTrigger id="loc-level">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LOCATION_LEVELS.map((l) => (
                    <SelectItem key={l} value={l}>
                      {LEVEL_LABEL[l]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="parent">Parent</Label>
              <Input
                id="parent"
                value={parent}
                onChange={(e) => setParent(e.target.value)}
                placeholder="e.g. United Arab Emirates or leave empty for a country"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="locname">
                Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="locname"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Downtown, Shoreditch, Marina"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="lat">Latitude (-90 to 90)</Label>
                <Input
                  id="lat"
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  aria-invalid={Boolean(latErr)}
                  placeholder="25.2048"
                />
                {latErr && (
                  <p className="text-xs text-destructive" role="alert">
                    {latErr}
                  </p>
                )}
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="lng">Longitude (-180 to 180)</Label>
                <Input
                  id="lng"
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  aria-invalid={Boolean(lngErr)}
                  placeholder="55.2708"
                />
                {lngErr && (
                  <p className="text-xs text-destructive" role="alert">
                    {lngErr}
                  </p>
                )}
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={submitting || !name.trim() || Boolean(latErr || lngErr)}
              onClick={() => void handleAddLocation()}
            >
              {submitting ? "Adding…" : "Add location"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editingNode)} onOpenChange={(o) => !o && !editSaving && setEditingNode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit location</DialogTitle>
            <DialogDescription>
              Update the display name or active status for {editingNode?.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="edit-loc-name">Name</Label>
              <Input
                id="edit-loc-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <Label htmlFor="edit-loc-active" className="text-sm font-normal">
                Active in discovery
              </Label>
              <Switch
                id="edit-loc-active"
                checked={editActive}
                onCheckedChange={setEditActive}
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={editSaving}
              onClick={() => setEditingNode(null)}
            >
              Cancel
            </Button>
            <Button disabled={editSaving || !editName.trim()} onClick={() => void handleSaveEdit()}>
              {editSaving ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
