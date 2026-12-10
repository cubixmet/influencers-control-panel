import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, ClipboardList, Download, Users, Wallet } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column, type FilterDef } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { StatCard } from "@/components/admin/StatCard";
import { ActionMenu } from "@/components/admin/ActionMenu";
import { ConfirmDialog, saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { CATEGORY_NAMES, COUNTRY_OPTIONS, money } from "@/data/mock";
import type { Requirement } from "@/data/types";
import { adminApi } from "@/lib/admin-api";
import { exportToCsv } from "@/lib/csv-export";

export const Route = createFileRoute("/requirements/")({
  head: () => ({
    meta: [
      { title: "Requirements — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "Moderate creator requirements posted by businesses worldwide.",
      },
      { property: "og:title", content: "Requirements — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Moderate creator requirements posted by businesses worldwide.",
      },
    ],
  }),
  component: RequirementsPage,
});

function formatMixedTotals(items: { budget: number; currency: string }[]) {
  if (items.length === 0) return money(0);
  const byCurrency = new Map<string, number>();
  for (const item of items) {
    const cur = item.currency || "INR";
    byCurrency.set(cur, (byCurrency.get(cur) || 0) + (item.budget || 0));
  }
  return Array.from(byCurrency.entries())
    .map(([cur, amt]) => money(amt, cur))
    .join(" + ");
}

function RequirementsPage() {
  const navigate = useNavigate();
  const [requirementsList, setRequirementsList] = useState<Requirement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    req: Requirement;
    status: "hidden" | "closed";
  } | null>(null);

  const loadRequirements = useCallback(() => {
    setLoading(true);
    setError(null);
    adminApi
      .getRequirements()
      .then((res: any) => {
        const list = res?.results || (Array.isArray(res) ? res : []);
        const mapped = list.map((r: any) => ({
          id: String(r.id),
          title: r.title,
          business: r.business_name || r.business || "Business",
          category: r.category_name || r.category || "General",
          status: (r.status || "OPEN").toLowerCase() as Requirement["status"],
          created: r.created_at ? new Date(r.created_at).toLocaleDateString() : "Recent",
          currency: r.currency || "INR",
          location: r.location_text || r.location || "Remote",
          budget: (r.max_budget_cents || r.budget_max_cents || 0) / 100,
          creatorsNeeded: r.creators_needed || 1,
          applications: r.applications_count || r.proposals_count || 0,
        }));
        setRequirementsList(mapped);
      })
      .catch((err: any) => {
        const msg = err?.response?.data?.detail || err?.message || "Failed to load requirements";
        setError(msg);
        toast.error("Failed to load requirements", { description: msg });
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadRequirements();
  }, [loadRequirements]);

  const totalBudgetText = useMemo(() => formatMixedTotals(requirementsList), [requirementsList]);
  const openCount = requirementsList.filter((r) => r.status === "open").length;
  const totalApps = requirementsList.reduce((a, r) => a + (r.applications || 0), 0);
  const totalNeeded = requirementsList.reduce((a, r) => a + (r.creatorsNeeded || 0), 0);

  const locationOptions = useMemo(() => {
    const fromRows = requirementsList
      .map((r) => r.location.split(",").pop()?.trim() || r.location)
      .filter(Boolean);
    return Array.from(new Set(["Remote", ...COUNTRY_OPTIONS, ...fromRows])).sort();
  }, [requirementsList]);

  const columns: Column<Requirement>[] = [
    {
      key: "requirement",
      header: "Requirement",
      cell: (r) => (
        <Link to="/requirements/$id" params={{ id: r.id }} className="group/link block min-w-0">
          <p className="truncate text-sm font-medium group-hover/link:underline">{r.title}</p>
          <p className="num truncate text-xs text-muted-foreground">{r.id}</p>
        </Link>
      ),
    },
    {
      key: "business",
      header: "Business",
      cell: (r) => <span className="text-xs">{r.business}</span>,
    },
    {
      key: "category",
      header: "Category",
      cell: (r) => <span className="text-xs">{r.category}</span>,
    },
    {
      key: "location",
      header: "Location",
      cell: (r) => <span className="text-xs">{r.location}</span>,
    },
    {
      key: "budget",
      header: "Budget",
      cell: (r) => <span className="num text-sm font-semibold">{money(r.budget, r.currency)}</span>,
    },
    {
      key: "needed",
      header: "Creators",
      cell: (r) => <span className="num text-xs">{r.creatorsNeeded}</span>,
    },
    {
      key: "apps",
      header: "Applications",
      cell: (r) => <span className="num text-xs font-semibold">{r.applications}</span>,
    },
    { key: "status", header: "Status", cell: (r) => <StatusBadge value={r.status} /> },
    {
      key: "created",
      header: "Created",
      secondary: true,
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.created}</span>,
    },
  ];

  const filters: FilterDef<Requirement>[] = [
    {
      key: "status",
      label: "Status",
      options: ["open", "featured", "hidden", "closed"],
      match: (r, v) => r.status === v,
    },
    {
      key: "category",
      label: "Category",
      options: CATEGORY_NAMES,
      match: (r, v) => r.category === v,
    },
    {
      key: "location",
      label: "Country",
      options: locationOptions,
      match: (r, v) => {
        const needle = v.toLowerCase();
        const loc = r.location.toLowerCase();
        return loc === needle || loc.split(",").some((part) => part.trim() === needle) || loc.includes(needle);
      },
    },
    {
      key: "business",
      label: "Business",
      options: [...new Set(requirementsList.map((r) => r.business))],
      match: (r, v) => r.business === v,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Requirements"
        description="Business-created influencer requirements awaiting moderation."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              exportToCsv(
                "requirements.csv",
                [
                  { header: "ID", accessor: (r) => r.id },
                  { header: "Title", accessor: (r) => r.title },
                  { header: "Business", accessor: (r) => r.business },
                  { header: "Category", accessor: (r) => r.category },
                  { header: "Status", accessor: (r) => r.status },
                  { header: "Budget", accessor: (r) => r.budget },
                  { header: "Applications", accessor: (r) => r.applications },
                  { header: "Created", accessor: (r) => r.created },
                ],
                requirementsList,
              )
            }
          >
            <Download className="size-4" /> Export
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          loading={loading}
          label="Total requirements"
          value={String(requirementsList.length)}
          icon={ClipboardList}
        />
        <StatCard loading={loading} label="Open" value={String(openCount)} icon={CheckCircle2} />
        <StatCard loading={loading} label="Total applications" value={String(totalApps)} icon={Users} />
        <StatCard
          loading={loading}
          label="Total budget"
          value={totalBudgetText}
          icon={Wallet}
          hint={`${totalNeeded} creators needed`}
        />
      </div>

      <DataTable
        rows={requirementsList}
        columns={columns}
        filters={filters}
        loading={loading}
        error={error}
        onRetry={loadRequirements}
        getId={(r) => r.id}
        searchPlaceholder="Search requirement or business…"
        search={(r, t) =>
          r.title.toLowerCase().includes(t) || r.business.toLowerCase().includes(t)
        }
        onRowClick={(r) => navigate({ to: "/requirements/$id", params: { id: r.id } })}
        mobileCard={(r) => (
          <Link to="/requirements/$id" params={{ id: r.id }} className="block">
            <p className="truncate text-sm font-semibold hover:underline">{r.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {r.business} · {r.location}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <StatusBadge value={r.status} />
              <span className="num text-xs font-semibold">{money(r.budget, r.currency)}</span>
              <span className="num ml-auto text-xs text-muted-foreground">
                {r.applications} applications
              </span>
            </div>
          </Link>
        )}
        rowAction={(r) => (
          <ActionMenu
            items={[
              {
                label: "View requirement",
                node: (
                  <Link to="/requirements/$id" params={{ id: r.id }}>
                    View requirement
                  </Link>
                ),
              },
              ...(r.status !== "featured"
                ? [
                    {
                      label: "Feature",
                      onSelect: async () => {
                        try {
                          await adminApi.moderateRequirement(r.id, { status: "FEATURED" });
                          setRequirementsList((all) =>
                            all.map((x) => (x.id === r.id ? { ...x, status: "featured" } : x)),
                          );
                          saved("Requirement featured", r.title);
                        } catch (err: any) {
                          toast.error("Failed to feature requirement", {
                            description: err?.response?.data?.detail || err?.message,
                          });
                        }
                      },
                    },
                  ]
                : []),
              ...(r.status !== "hidden"
                ? [
                    {
                      label: "Hide",
                      onSelect: () => setPendingAction({ req: r, status: "hidden" }),
                    },
                  ]
                : []),
              ...(r.status !== "closed"
                ? [
                    {
                      label: "Close",
                      destructive: true,
                      separatorBefore: true,
                      onSelect: () => setPendingAction({ req: r, status: "closed" }),
                    },
                  ]
                : []),
            ]}
          />
        )}
      />

      <ConfirmDialog
        open={Boolean(pendingAction)}
        onOpenChange={(o) => !o && setPendingAction(null)}
        title={
          pendingAction?.status === "closed"
            ? `Close "${pendingAction.req.title}"?`
            : `Hide "${pendingAction?.req.title ?? ""}"?`
        }
        description={
          pendingAction?.status === "closed"
            ? "Closing stops new creator submissions on this requirement."
            : "Hiding removes this requirement from public creator feeds."
        }
        confirmLabel={pendingAction?.status === "closed" ? "Close requirement" : "Hide requirement"}
        destructive={pendingAction?.status === "closed"}
        onConfirm={async () => {
          if (!pendingAction) return;
          const next = pendingAction.status;
          try {
            await adminApi.moderateRequirement(pendingAction.req.id, { status: next.toUpperCase() });
            setRequirementsList((all) =>
              all.map((x) => (x.id === pendingAction.req.id ? { ...x, status: next } : x)),
            );
            saved(
              next === "closed" ? "Requirement closed" : "Requirement hidden",
              pendingAction.req.title,
            );
          } catch (err: any) {
            toast.error(`Failed to ${next} requirement`, {
              description: err?.response?.data?.detail || err?.message,
            });
            throw err;
          }
        }}
      />
    </div>
  );
}
