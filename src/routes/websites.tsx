import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Globe, MousePointerClick, Layers } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column, type FilterDef } from "@/components/admin/DataTable";
import { StatCard } from "@/components/admin/StatCard";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ActionMenu } from "@/components/admin/ActionMenu";
import { ConfirmDialog, saved } from "@/components/admin/Dialogs";
import { compact } from "@/data/mock";
import type { Website } from "@/data/types";
import { adminApi } from "@/lib/admin-api";
import { getPublicDomain, getPublicPortfolioUrl } from "@/lib/api-client";

export const Route = createFileRoute("/websites")({
  head: () => ({
    meta: [
      { title: "Creator Websites — Influencers.com SaaS Manager" },
      {
        name: "description",
        content:
          "Every creator website built on Influencers.com, with templates, domains and traffic.",
      },
      { property: "og:title", content: "Creator Websites — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Every creator website with templates, domains and traffic.",
      },
    ],
  }),
  component: WebsitesPage,
});

const STATUSES = ["draft", "published", "suspended", "domain pending", "domain connected"];

function WebsitesPage() {
  const [websitesList, setWebsitesList] = useState<Website[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingToggle, setPendingToggle] = useState<{
    site: Website;
    to: "suspended" | "published";
  } | null>(null);
  const publicDomain = getPublicDomain();

  const loadWebsites = useCallback(() => {
    setLoading(true);
    setError(null);
    adminApi
      .getWebsites()
      .then((res: any) => {
        const list = res?.results || (Array.isArray(res) ? res : []);
        const mapped = list.map((w: any) => ({
          id: String(w.id),
          creator: w.creator_name || w.creator || "Creator",
          creatorId: String(w.creator_id || w.creatorId || ""),
          url: w.url || w.public_url || w.full_url || getPublicPortfolioUrl(w.subdomain) || "",
          template: w.theme || w.template || "Standard",
          status: (w.status || "published").toLowerCase() as Website["status"],
          domain:
            w.custom_domain || w.domain || (w.subdomain ? `${w.subdomain}.${publicDomain}` : "—"),
          visitors: w.page_views || w.visitors_count || w.visitors || 0,
          created: w.created_at ? new Date(w.created_at).toLocaleDateString() : "—",
          updated: w.updated_at ? new Date(w.updated_at).toLocaleDateString() : "—",
        }));
        setWebsitesList(mapped);
      })
      .catch((err: any) => {
        const msg = err?.response?.data?.detail || err?.message || "Failed to load websites";
        setError(msg);
        toast.error("Failed to load websites", { description: msg });
      })
      .finally(() => setLoading(false));
  }, [publicDomain]);

  useEffect(() => {
    loadWebsites();
  }, [loadWebsites]);

  const published = websitesList.filter((w) => w.status === "published").length;
  const visitors = websitesList.reduce((a, w) => a + (w.visitors || 0), 0);
  const templates = [...new Set(websitesList.map((w) => w.template))];

  const columns: Column<Website>[] = [
    {
      key: "creator",
      header: "Creator",
      cell: (r) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{r.creator}</p>
          <p className="num truncate text-xs text-muted-foreground">{r.creatorId}</p>
        </div>
      ),
    },
    {
      key: "url",
      header: "Website URL",
      cell: (r) => <span className="num text-xs text-primary">{r.url || "—"}</span>,
    },
    {
      key: "template",
      header: "Template",
      cell: (r) => <span className="text-xs">{r.template}</span>,
    },
    { key: "status", header: "Status", cell: (r) => <StatusBadge value={r.status} /> },
    {
      key: "domain",
      header: "Domain",
      secondary: true,
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.domain}</span>,
    },
    {
      key: "visitors",
      header: "Visitors",
      cell: (r) => <span className="num text-sm font-semibold">{compact(r.visitors)}</span>,
    },
    {
      key: "created",
      header: "Created",
      secondary: true,
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.created}</span>,
    },
    {
      key: "updated",
      header: "Updated",
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.updated}</span>,
    },
  ];

  const filters: FilterDef<Website>[] = [
    { key: "status", label: "Status", options: STATUSES, match: (r, v) => r.status === v },
    { key: "template", label: "Template", options: templates, match: (r, v) => r.template === v },
    {
      key: "domainType",
      label: "Domain type",
      options: ["custom", "subdomain"],
      match: (r, v) =>
        v === "subdomain"
          ? r.domain.endsWith(publicDomain) || r.domain.endsWith("influencers.com")
          : !r.domain.endsWith(publicDomain) && !r.domain.endsWith("influencers.com"),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Websites"
        description="Creator websites hosted on the Influencers.com website builder."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          loading={loading}
          label="Total websites"
          value={String(websitesList.length)}
          icon={Globe}
        />
        <StatCard loading={loading} label="Published" value={String(published)} icon={Layers} />
        <StatCard
          loading={loading}
          label="Visitors (30d)"
          value={compact(visitors)}
          icon={MousePointerClick}
        />
      </div>

      <DataTable
        rows={websitesList}
        columns={columns}
        filters={filters}
        loading={loading}
        error={error}
        onRetry={loadWebsites}
        getId={(r) => r.id}
        searchPlaceholder="Search creator or URL…"
        search={(r, t) => r.creator.toLowerCase().includes(t) || r.url.toLowerCase().includes(t)}
        mobileCard={(r) => (
          <>
            <p className="truncate text-sm font-semibold">{r.creator}</p>
            <p className="num truncate text-xs text-primary">{r.url || "—"}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <StatusBadge value={r.status} />
              <span className="text-xs text-muted-foreground">{r.template}</span>
              <span className="num ml-auto text-xs font-semibold">
                {compact(r.visitors)} visits
              </span>
            </div>
          </>
        )}
        rowAction={(r) => (
          <ActionMenu
            items={[
              {
                label: "Preview",
                disabled: !r.url,
                onSelect: () => {
                  if (!r.url) {
                    toast.info("No public URL available for this site");
                    return;
                  }
                  window.open(r.url, "_blank", "noopener,noreferrer");
                },
              },
              ...(r.status === "suspended"
                ? [
                    {
                      label: "Reactivate",
                      separatorBefore: true,
                      onSelect: () => setPendingToggle({ site: r, to: "published" }),
                    },
                  ]
                : [
                    {
                      label: "Suspend",
                      destructive: true,
                      separatorBefore: true,
                      onSelect: () => setPendingToggle({ site: r, to: "suspended" }),
                    },
                  ]),
            ]}
          />
        )}
      />

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        onOpenChange={(o) => !o && setPendingToggle(null)}
        title={
          pendingToggle?.to === "suspended"
            ? `Suspend ${pendingToggle.site.creator}'s website?`
            : `Reactivate ${pendingToggle?.site.creator ?? ""}'s website?`
        }
        description={
          pendingToggle?.to === "suspended"
            ? "Visitors will no longer be able to reach this bio website until reactivated."
            : "This bio website will become publicly accessible again."
        }
        confirmLabel={pendingToggle?.to === "suspended" ? "Suspend website" : "Reactivate website"}
        destructive={pendingToggle?.to === "suspended"}
        onConfirm={async () => {
          if (!pendingToggle) return;
          const next = pendingToggle.to;
          try {
            await adminApi.moderateWebsite(pendingToggle.site.id, {
              status: next === "suspended" ? "SUSPENDED" : "PUBLISHED",
            });
            setWebsitesList((all) =>
              all.map((x) => (x.id === pendingToggle.site.id ? { ...x, status: next } : x)),
            );
            saved(
              next === "suspended" ? "Website suspended" : "Website reactivated",
              pendingToggle.site.url || pendingToggle.site.creator,
            );
          } catch (err: any) {
            toast.error("Failed to update website status", {
              description: err?.response?.data?.detail || err?.message,
            });
            throw err;
          }
        }}
      />
    </div>
  );
}
