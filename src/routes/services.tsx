import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Plus } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, PageHeader } from "@/components/admin/PageHeader";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { FormDialog, saved, type FieldDef } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { money } from "@/data/mock";
import type { ServiceType } from "@/data/types";
import { adminApi } from "@/lib/admin-api";

export const Route = createFileRoute("/services")({
  head: () => ({
    meta: [
      { title: "Creator Services — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "Manage the deliverables creators can sell: reels, posts, UGC, reviews and more.",
      },
      { property: "og:title", content: "Creator Services — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Manage the deliverables creators can sell across the platform.",
      },
    ],
  }),
  component: ServicesPage,
});

type ServiceRow = ServiceType & { deliverables?: string };

function ServicesPage() {
  const [items, setItems] = useState<ServiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [platformOptions, setPlatformOptions] = useState<string[]>(["Any"]);

  const loadServices = useCallback(() => {
    setLoading(true);
    setError(null);
    adminApi
      .getServiceTypes()
      .then((res: any) => {
        const raw = res?.results || (Array.isArray(res) ? res : []);
        const mapped: ServiceRow[] = raw.map((r: any) => ({
          id: String(r.id),
          name: r.name,
          platform: r.platform_name || "Any",
          avgPrice: Number(r.avg_price) || 0,
          creators: Number(r.creators_count ?? r.creators ?? 0),
          status: r.is_active === false ? "inactive" : "active",
          deliverables: r.deliverables_template || r.deliverables || "",
        }));
        setItems(mapped);
      })
      .catch((err: any) => {
        const msg = err?.response?.data?.detail || err?.message || "Failed to load service types";
        setError(msg);
        toast.error("Failed to load service types", { description: msg });
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadServices();
    adminApi
      .getSocialPlatforms()
      .then((res: any) => {
        const raw = res?.results || (Array.isArray(res) ? res : []);
        const names: string[] = raw.map((p: any) => String(p.name || "")).filter(Boolean);
        setPlatformOptions([...Array.from(new Set(names)), "Any"]);
      })
      .catch(() => {});
  }, [loadServices]);

  const toggle = async (id: string, currentStatus: string) => {
    const nextActive = currentStatus !== "active";
    setItems((s) =>
      s.map((x) => (x.id === id ? { ...x, status: nextActive ? "active" : "inactive" } : x)),
    );
    try {
      await adminApi.updateServiceType(id, { is_active: nextActive });
      saved(nextActive ? "Service enabled" : "Service disabled");
    } catch (err: any) {
      setItems((s) =>
        s.map((x) => (x.id === id ? { ...x, status: currentStatus as ServiceType["status"] } : x)),
      );
      toast.error("Failed to update service status", {
        description: err?.response?.data?.detail || err?.message,
      });
    }
  };

  const [editing, setEditing] = useState<ServiceRow | "new" | null>(null);
  const current = editing && editing !== "new" ? editing : null;
  const fields: FieldDef[] = [
    { name: "name", label: "Service name", required: true },
    {
      name: "platform",
      label: "Parent platform",
      type: "select",
      options: platformOptions,
      required: true,
    },
    { name: "avgPrice", label: "Benchmark avg price", type: "number", required: true },
    {
      name: "deliverables",
      label: "Deliverables spec",
      type: "textarea",
      placeholder: "e.g. 1 × 30–60s vertical video, raw files, 2 revisions",
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Services"
        description="Service types creators can offer to businesses."
        actions={
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="size-4" /> Add service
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
          <Button variant="outline" size="sm" onClick={loadServices}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={`ssk-${i}`} className="panel space-y-3 p-4">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-6 w-24" />
              <Skeleton className="h-8 w-full" />
            </div>
          ))}
        </div>
      ) : items.length === 0 && !error ? (
        <div className="panel">
          <EmptyState
            title="No service types yet"
            description="Define deliverable service types creators can price and offer to brands."
            action={
              <Button size="sm" onClick={() => setEditing("new")}>
                <Plus className="size-4" /> Add service
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((s) => (
            <div key={s.id} className="panel p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{s.name}</p>
                  <p className="text-xs text-muted-foreground">{s.platform}</p>
                </div>
                <StatusBadge value={s.status} />
              </div>
              <div className="mt-3 flex items-end justify-between">
                <div>
                  <p className="text-[11px] uppercase text-muted-foreground">Avg price</p>
                  <p className="num text-lg font-bold">{money(s.avgPrice)}</p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase text-muted-foreground">Creators</p>
                  <p className="num text-lg font-bold">{s.creators}</p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-9 px-3 text-xs"
                  onClick={() => setEditing(s)}
                >
                  Edit
                </Button>
                <Switch
                  checked={s.status === "active"}
                  onCheckedChange={() => void toggle(s.id, s.status)}
                  aria-label={`Enable ${s.name}`}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <FormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        title={current ? `Edit ${current.name}` : "Add service"}
        fields={fields}
        initial={
          current
            ? {
                name: current.name,
                platform: current.platform,
                avgPrice: String(current.avgPrice),
                deliverables: current.deliverables ?? "",
              }
            : {}
        }
        submitLabel={current ? "Save changes" : "Add service"}
        onSubmit={async (v) => {
          const patch = {
            name: String(v["name"]),
            platform: String(v["platform"]),
            avgPrice: Number(v["avgPrice"]) || 0,
            deliverables: String(v["deliverables"] || ""),
          };
          try {
            if (current) {
              await adminApi.updateServiceType(current.id, patch);
              saved("Service updated", patch.name);
            } else {
              await adminApi.createServiceType(patch);
              saved("Service added", patch.name);
            }
            loadServices();
          } catch (err: any) {
            const msg = err?.response?.data?.detail || err?.message || "Could not save service";
            toast.error("Save failed", { description: msg });
            throw err;
          }
        }}
      />
    </div>
  );
}
