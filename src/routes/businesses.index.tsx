import { useCallback, useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column, type FilterDef } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { UserAvatar } from "@/components/admin/UserAvatar";
import { ActionMenu } from "@/components/admin/ActionMenu";
import { Button } from "@/components/ui/button";
import { FormDrawer, ReasonDialog, saved, type FieldDef } from "@/components/admin/Dialogs";
import { COUNTRY_OPTIONS, CITY_OPTIONS } from "@/data/mock";
import type { Business } from "@/data/types";
import { adminApi } from "@/lib/admin-api";
import { exportToCsv } from "@/lib/csv-export";

export const Route = createFileRoute("/businesses/")({
  head: () => ({
    meta: [
      { title: "Business Management — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "Manage every business account, subscription and campaign owner on the platform.",
      },
      { property: "og:title", content: "Business Management — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Manage business accounts, subscriptions and campaign owners.",
      },
    ],
  }),
  component: BusinessesPage,
});

function BusinessesPage() {
  const [rows, setRows] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBusinesses = useCallback(() => {
    setLoading(true);
    setError(null);
    let active = true;
    adminApi
      .getBusinesses()
      .then((res: any) => {
        if (!active) return;
        const list = res.results || (Array.isArray(res) ? res : []);
        const mapped: Business[] = list.map((b: any) => ({
          id: String(b.id),
          name: b.company_name || b.name || "Brand",
          logo: b.logo_url || "",
          type: b.business_type || b.type || "Brand",
          location: {
            city: b.location?.city || b.hq_city || "—",
            country: b.location?.country || "—",
            countryCode: b.location?.countryCode || "",
            region: "",
            district: "",
            lat: 0,
            lng: 0,
            currency: "INR",
            languages: [],
          },
          operatingLocations: [],
          currency: "INR",
          contactName: b.contact_name || "—",
          email: b.email || b.user?.email || "",
          phone: b.contact_phone || b.phone || "",
          campaigns: b.campaigns ?? b.campaigns_count ?? 0,
          subscription: b.subscription || b.subscription_plan || "Free",
          status: (b.status || "active").toLowerCase() as Business["status"],
          verification: (
            b.verification ||
            b.verification_status ||
            "unverified"
          ).toLowerCase() as Business["verification"],
          joined: b.joined || (b.created_at ? new Date(b.created_at).toLocaleDateString() : "—"),
          about: b.about || "",
          activity: [],
        }));
        setRows(mapped);
      })
      .catch((err: any) => {
        if (!active) return;
        const msg = err?.response?.data?.detail || err?.message || "Failed to load businesses";
        setError(msg);
        toast.error("Failed to load businesses", { description: msg });
        setRows([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return loadBusinesses();
  }, [loadBusinesses]);

  const [moderating, setModerating] = useState<Business | null>(null);
  const [toggling, setToggling] = useState<{ b: Business; to: Business["status"] } | null>(null);

  const moderateFields: FieldDef[] = [
    {
      name: "status",
      label: "Account status",
      type: "select",
      options: [
        { value: "ACTIVE", label: "Active" },
        { value: "SUSPENDED", label: "Suspended" },
        { value: "PENDING", label: "Pending" },
      ],
      required: true,
    },
    {
      name: "verification_status",
      label: "Verification status",
      type: "select",
      options: [
        { value: "VERIFIED", label: "Verified" },
        { value: "PENDING", label: "Pending" },
        { value: "UNVERIFIED", label: "Unverified" },
      ],
      required: true,
    },
  ];

  const typeOptions = useMemo(
    () => Array.from(new Set(rows.map((r) => r.type).filter(Boolean))).sort(),
    [rows],
  );
  const countryOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...COUNTRY_OPTIONS,
          ...rows.map((r) => r.location.country).filter((c) => c && c !== "—"),
        ]),
      ).sort(),
    [rows],
  );
  const cityOptions = useMemo(
    () =>
      Array.from(
        new Set([
          ...CITY_OPTIONS,
          ...rows.map((r) => r.location.city).filter((c) => c && c !== "—"),
        ]),
      ).sort(),
    [rows],
  );
  const subscriptionOptions = useMemo(
    () => Array.from(new Set(rows.map((r) => r.subscription).filter(Boolean))).sort(),
    [rows],
  );

  const columns: Column<Business>[] = [
    {
      key: "business",
      header: "Business",
      cell: (r) => (
        <Link to="/businesses/$id" params={{ id: r.id }} className="flex items-center gap-2.5">
          <UserAvatar src={r.logo} name={r.name} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium hover:underline">{r.name}</span>
            <span className="num block truncate text-xs text-muted-foreground">{r.id}</span>
          </span>
        </Link>
      ),
    },
    { key: "type", header: "Type", cell: (r) => <span className="text-xs">{r.type}</span> },
    {
      key: "location",
      header: "Location",
      cell: (r) => (
        <span className="text-xs">
          {r.location.city}
          <span className="block text-muted-foreground">{r.location.country}</span>
        </span>
      ),
    },
    {
      key: "contact",
      header: "Contact",
      secondary: true,
      cell: (r) => (
        <span className="text-xs">
          {r.contactName}
          <span className="num block text-muted-foreground">{r.email}</span>
        </span>
      ),
    },
    {
      key: "campaigns",
      header: "Campaigns",
      cell: (r) => <span className="num text-sm font-semibold">{r.campaigns}</span>,
    },
    {
      key: "subscription",
      header: "Subscription",
      cell: (r) => (
        <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold">
          {r.subscription}
        </span>
      ),
    },
    { key: "status", header: "Status", cell: (r) => <StatusBadge value={r.status} /> },
    {
      key: "joined",
      header: "Joined",
      secondary: true,
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.joined}</span>,
    },
  ];

  const filters: FilterDef<Business>[] = [
    { key: "type", label: "Business type", options: typeOptions, match: (r, v) => r.type === v },
    {
      key: "country",
      label: "Country",
      options: countryOptions,
      match: (r, v) => r.location.country === v,
    },
    { key: "city", label: "City", options: cityOptions, match: (r, v) => r.location.city === v },
    {
      key: "subscription",
      label: "Subscription",
      options: subscriptionOptions,
      match: (r, v) => r.subscription === v,
    },
    {
      key: "status",
      label: "Status",
      options: ["active", "suspended", "pending"],
      match: (r, v) => r.status === v,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Businesses"
        description={
          loading
            ? "Loading brand accounts..."
            : `${rows.length} brand accounts across all markets.`
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              exportToCsv(
                "businesses.csv",
                [
                  { header: "ID", accessor: (b) => b.id },
                  { header: "Name", accessor: (b) => b.name },
                  { header: "Type", accessor: (b) => b.type },
                  { header: "Email", accessor: (b) => b.email },
                  { header: "Phone", accessor: (b) => b.phone },
                  { header: "Status", accessor: (b) => b.status },
                  { header: "Verification", accessor: (b) => b.verification },
                  { header: "Subscription", accessor: (b) => b.subscription },
                  { header: "City", accessor: (b) => b.location?.city || "" },
                  { header: "Country", accessor: (b) => b.location?.country || "" },
                ],
                rows,
              )
            }
          >
            <Download className="size-4" /> Export
          </Button>
        }
      />

      <DataTable
        rows={rows}
        columns={columns}
        filters={filters}
        loading={loading}
        error={error}
        onRetry={loadBusinesses}
        getId={(r) => r.id}
        searchPlaceholder="Search business, contact or city…"
        search={(r, t) =>
          r.name.toLowerCase().includes(t) ||
          r.contactName.toLowerCase().includes(t) ||
          (r.location?.city || "").toLowerCase().includes(t)
        }
        mobileCard={(r) => (
          <Link to="/businesses/$id" params={{ id: r.id }} className="block">
            <div className="flex items-center gap-2.5">
              <UserAvatar src={r.logo} name={r.name} size={36} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{r.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {r.type} · {r.location?.city || "—"},{" "}
                  {r.location?.countryCode || r.location?.country || "—"}
                </p>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <StatusBadge value={r.status} />
              <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[11px] font-semibold">
                {r.subscription}
              </span>
              <span className="num ml-auto text-xs text-muted-foreground">
                {r.campaigns} campaigns
              </span>
            </div>
          </Link>
        )}
        rowAction={(r) => (
          <ActionMenu
            items={[
              {
                label: "View",
                node: (
                  <Link to="/businesses/$id" params={{ id: r.id }}>
                    View
                  </Link>
                ),
              },
              { label: "Moderate", onSelect: () => setModerating(r) },
              {
                label: "View Campaigns",
                node: (
                  <Link to="/campaigns" search={{ business: r.name } as never}>
                    View Campaigns
                  </Link>
                ),
              },
              ...(r.status !== "active"
                ? [{ label: "Activate", onSelect: () => setToggling({ b: r, to: "active" }) }]
                : []),
              ...(r.status !== "suspended"
                ? [
                    {
                      label: "Suspend",
                      onSelect: () => setToggling({ b: r, to: "suspended" }),
                      destructive: true,
                      separatorBefore: true,
                    },
                  ]
                : []),
            ]}
          />
        )}
      />

      <FormDrawer
        open={Boolean(moderating)}
        onOpenChange={(o) => !o && setModerating(null)}
        title={`Moderate ${moderating?.name ?? "business"}`}
        description="Update account access and verification clearance."
        fields={moderateFields}
        initial={
          moderating
            ? {
                status: moderating.status.toUpperCase(),
                verification_status: moderating.verification.toUpperCase(),
              }
            : {}
        }
        onSubmit={async (v) => {
          if (!moderating) return;
          const nextStatus = String(v["status"]);
          const nextVerification = String(v["verification_status"]);
          try {
            await adminApi.moderateBusiness(moderating.id, {
              status: nextStatus,
              verification_status: nextVerification,
            });
            setRows((rs) =>
              rs.map((b) =>
                b.id === moderating.id
                  ? {
                      ...b,
                      status: nextStatus.toLowerCase() as Business["status"],
                      verification: nextVerification.toLowerCase() as Business["verification"],
                    }
                  : b,
              ),
            );
            saved("Business updated", moderating.name);
          } catch (err: any) {
            toast.error("Failed to update business", {
              description: err?.response?.data?.detail || err?.message,
            });
            throw err;
          }
        }}
      />
      <ReasonDialog
        open={Boolean(toggling)}
        onOpenChange={(o) => !o && setToggling(null)}
        title={
          toggling?.to === "suspended"
            ? `Suspend ${toggling.b.name}?`
            : `Activate ${toggling?.b.name ?? ""}?`
        }
        description={
          toggling?.to === "suspended"
            ? "The business loses access to campaigns and messaging until reactivated."
            : "The business regains full access."
        }
        confirmLabel={toggling?.to === "suspended" ? "Suspend account" : "Activate account"}
        destructive={toggling?.to === "suspended"}
        onConfirm={async (reason) => {
          if (!toggling) return;
          const nextStatus = toggling.to === "suspended" ? "SUSPENDED" : "ACTIVE";
          try {
            await adminApi.moderateBusiness(toggling.b.id, {
              status: nextStatus,
              reason,
            });
            setRows((rs) =>
              rs.map((b) => (b.id === toggling.b.id ? { ...b, status: toggling.to } : b)),
            );
            saved(
              toggling.to === "suspended" ? "Account suspended" : "Account activated",
              toggling.b.name,
            );
          } catch (err: any) {
            toast.error("Failed to update account status", {
              description: err?.response?.data?.detail || err?.message,
            });
            throw err;
          }
        }}
      />
    </div>
  );
}
