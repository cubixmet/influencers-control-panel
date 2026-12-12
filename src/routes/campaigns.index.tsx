import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, Download, Megaphone, Sparkles, Users, Wallet, X } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column, type FilterDef } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { StatCard } from "@/components/admin/StatCard";
import { ActionMenu } from "@/components/admin/ActionMenu";
import { ConfirmDialog, saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { CATEGORY_NAMES, money } from "@/data/mock";
import type { Campaign } from "@/data/types";
import { adminApi } from "@/lib/admin-api";
import { exportToCsv } from "@/lib/csv-export";

export const Route = createFileRoute("/campaigns/")({
  validateSearch: (search: Record<string, unknown>): { business?: string } =>
    typeof search["business"] === "string" && search["business"]
      ? { business: search["business"] }
      : {},
  head: () => ({
    meta: [
      { title: "Campaign Management — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "Monitor every brand campaign across the Influencers.com marketplace.",
      },
      { property: "og:title", content: "Campaign Management — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Monitor every brand campaign across the marketplace.",
      },
    ],
  }),
  component: CampaignsPage,
});

const STATUSES: Campaign["status"][] = [
  "draft",
  "published",
  "applications",
  "shortlisted",
  "active",
  "content submitted",
  "completed",
  "cancelled",
];

type CampaignRow = Campaign & { createdAt: string; featured: boolean };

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

function CampaignsPage() {
  const navigate = useNavigate();
  const { business: businessFilter } = Route.useSearch();
  const [campaignsList, setCampaignsList] = useState<CampaignRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<CampaignRow | null>(null);

  const loadCampaigns = useCallback(() => {
    setLoading(true);
    setError(null);
    adminApi
      .getCampaigns()
      .then((res: any) => {
        const list = res?.results || (Array.isArray(res) ? res : []);
        setCampaignsList(
          list.map((c: any) => ({
            id: String(c.id),
            title: c.title,
            businessId: String(c.business_id || c.businessId || ""),
            business: c.business_name || c.business || "Business",
            category: c.category_name || c.category || "General",
            budget: c.budget ?? Math.round((c.total_budget_cents || 0) / 100),
            creators: c.creators ?? c.creators_needed ?? 0,
            applications: c.applications_count ?? c.applications ?? 0,
            status: (c.status || "draft").toLowerCase().replace(/_/g, " ") as Campaign["status"],
            created: c.created_at ? new Date(c.created_at).toLocaleDateString() : "—",
            createdAt: c.created_at || "",
            deadline: c.deadline || "—",
            location: c.location_text || c.location || "—",
            currency: c.currency || "INR",
            featured: Boolean(c.is_featured),
          })),
        );
      })
      .catch((err: any) => {
        const msg = err?.response?.data?.detail || err?.message || "Failed to load campaigns";
        setError(msg);
        toast.error("Failed to load campaigns", { description: msg });
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadCampaigns();
  }, [loadCampaigns]);

  const visibleRows = useMemo(
    () =>
      businessFilter
        ? campaignsList.filter((c) => c.business.toLowerCase() === businessFilter.toLowerCase())
        : campaignsList,
    [campaignsList, businessFilter],
  );

  const totalBudgetText = useMemo(() => formatMixedTotals(visibleRows), [visibleRows]);
  const active = visibleRows.filter((c) => c.status === "active").length;
  const completed = visibleRows.filter((c) => c.status === "completed").length;
  const creators = visibleRows.reduce((a, c) => a + c.creators, 0);

  const businessOptions = useMemo(
    () => Array.from(new Set(campaignsList.map((c) => c.business).filter(Boolean))).sort(),
    [campaignsList],
  );

  const columns: Column<CampaignRow>[] = [
    {
      key: "campaign",
      header: "Campaign",
      cell: (r) => (
        <Link to="/campaigns/$id" params={{ id: r.id }} className="group/link block min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-medium group-hover/link:underline">{r.title}</p>
            {r.featured && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-foreground">
                <Sparkles className="size-2.5" /> Featured
              </span>
            )}
          </div>
          <p className="num truncate text-xs text-muted-foreground">
            {r.id} · {r.location}
          </p>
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
      key: "budget",
      header: "Budget",
      cell: (r) => <span className="num text-sm font-semibold">{money(r.budget, r.currency)}</span>,
    },
    {
      key: "creators",
      header: "Creators",
      cell: (r) => (
        <span className="num text-xs">
          {r.creators} <span className="text-muted-foreground">· {r.applications} apps</span>
        </span>
      ),
    },
    { key: "status", header: "Status", cell: (r) => <StatusBadge value={r.status} /> },
    {
      key: "created",
      header: "Created",
      secondary: true,
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.created}</span>,
    },
    {
      key: "deadline",
      header: "Deadline",
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.deadline}</span>,
    },
  ];

  const filters: FilterDef<CampaignRow>[] = [
    { key: "status", label: "Status", options: STATUSES, match: (r, v) => r.status === v },
    {
      key: "category",
      label: "Category",
      options: CATEGORY_NAMES,
      match: (r, v) => r.category === v,
    },
    {
      key: "business",
      label: "Business",
      options: businessOptions,
      match: (r, v) => r.business === v,
    },
    {
      key: "budget",
      label: "Budget",
      options: ["Under 50K", "50K – 200K", "Above 200K"],
      match: (r, v) =>
        v === "Under 50K"
          ? r.budget < 50000
          : v === "50K – 200K"
            ? r.budget >= 50000 && r.budget <= 200000
            : r.budget > 200000,
    },
    {
      key: "date",
      label: "Date",
      options: ["Last 30 days", "Last 90 days", "Older"],
      match: (r, v) => {
        const ts = new Date(r.createdAt || r.created).getTime();
        if (Number.isNaN(ts)) return false;
        const days = (Date.now() - ts) / 86400000;
        return v === "Last 30 days" ? days <= 30 : v === "Last 90 days" ? days <= 90 : days > 90;
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Campaigns"
        description="Every campaign created by businesses on the platform."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              exportToCsv(
                "campaigns.csv",
                [
                  { header: "ID", accessor: (c) => c.id },
                  { header: "Title", accessor: (c) => c.title },
                  { header: "Business", accessor: (c) => c.business },
                  { header: "Category", accessor: (c) => c.category },
                  { header: "Budget", accessor: (c) => c.budget },
                  { header: "Currency", accessor: (c) => c.currency },
                  { header: "Status", accessor: (c) => c.status },
                  { header: "Creators", accessor: (c) => c.creators },
                  { header: "Applications", accessor: (c) => c.applications },
                  { header: "Created", accessor: (c) => c.created },
                  { header: "Deadline", accessor: (c) => c.deadline },
                ],
                visibleRows,
              )
            }
          >
            <Download className="size-4" /> Export
          </Button>
        }
      />

      {businessFilter && (
        <div className="panel flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
          <span>
            Scoped to business: <strong>{businessFilter}</strong>
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => void navigate({ to: "/campaigns", search: {} })}
          >
            <X className="size-3.5" /> Show all campaigns
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          loading={loading}
          label="Total campaigns"
          value={String(visibleRows.length)}
          icon={Megaphone}
        />
        <StatCard loading={loading} label="Active now" value={String(active)} icon={Megaphone} />
        <StatCard
          loading={loading}
          label="Completed"
          value={String(completed)}
          icon={CheckCircle2}
        />
        <StatCard
          loading={loading}
          label="Committed budget"
          value={totalBudgetText}
          icon={Wallet}
          hint={`${creators} creator slots`}
        />
      </div>

      <DataTable
        rows={visibleRows}
        columns={columns}
        filters={filters}
        loading={loading}
        error={error}
        onRetry={loadCampaigns}
        getId={(r) => r.id}
        searchPlaceholder="Search campaign or business…"
        search={(r, t) =>
          r.title.toLowerCase().includes(t) || r.business.toLowerCase().includes(t)
        }
        onRowClick={(r) => navigate({ to: "/campaigns/$id", params: { id: r.id } })}
        mobileCard={(r) => (
          <Link to="/campaigns/$id" params={{ id: r.id }} className="block">
            <p className="truncate text-sm font-semibold hover:underline">{r.title}</p>
            <p className="truncate text-xs text-muted-foreground">
              {r.business} · {r.category}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <StatusBadge value={r.status} />
              {r.featured && <StatusBadge value="featured" />}
              <span className="num text-xs font-semibold">{money(r.budget, r.currency)}</span>
              <span className="num ml-auto inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Users className="size-3" /> {r.creators}
              </span>
            </div>
          </Link>
        )}
        rowAction={(r) => (
          <ActionMenu
            items={[
              {
                label: "View campaign",
                node: (
                  <Link to="/campaigns/$id" params={{ id: r.id }}>
                    View campaign
                  </Link>
                ),
              },
              {
                label: r.featured ? "Unfeature campaign" : "Feature campaign",
                onSelect: async () => {
                  const nextFeatured = !r.featured;
                  try {
                    await adminApi.moderateCampaign(r.id, { is_featured: nextFeatured });
                    setCampaignsList((all) =>
                      all.map((c) => (c.id === r.id ? { ...c, featured: nextFeatured } : c)),
                    );
                    saved(
                      nextFeatured ? "Campaign featured" : "Campaign unfeatured",
                      r.title,
                    );
                  } catch (err: any) {
                    toast.error("Failed to update featured status", {
                      description: err?.response?.data?.detail || err?.message,
                    });
                  }
                },
              },
              ...(r.status !== "cancelled"
                ? [
                    {
                      label: "Cancel campaign",
                      destructive: true,
                      separatorBefore: true,
                      onSelect: () => setCancelling(r),
                    },
                  ]
                : []),
            ]}
          />
        )}
      />

      <ConfirmDialog
        open={Boolean(cancelling)}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={`Cancel "${cancelling?.title ?? "campaign"}"?`}
        description="Cancelling stops creator applications and marks this campaign as cancelled."
        confirmLabel="Cancel campaign"
        destructive
        onConfirm={async () => {
          if (!cancelling) return;
          try {
            await adminApi.moderateCampaign(cancelling.id, { status: "CANCELLED" });
            setCampaignsList((all) =>
              all.map((c) => (c.id === cancelling.id ? { ...c, status: "cancelled" } : c)),
            );
            saved("Campaign cancelled", cancelling.title);
          } catch (err: any) {
            toast.error("Failed to cancel campaign", {
              description: err?.response?.data?.detail || err?.message,
            });
            throw err;
          }
        }}
      />
    </div>
  );
}
