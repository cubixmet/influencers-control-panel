import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/admin/StatusBadge";
import { UserAvatar } from "@/components/admin/UserAvatar";
import { FormDialog, ReasonDialog, saved, type FieldDef } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { money } from "@/data/mock";
import { adminApi } from "@/lib/admin-api";
import type { Business, Campaign, Payment, Requirement } from "@/data/types";

export const Route = createFileRoute("/businesses/$id")({
  loader: async ({ params }) => {
    try {
      const biz = await adminApi.getBusinessDetail(params.id);
      if (biz && biz.id) {
        let subscriptionPlan = biz.subscription || "";
        if (!subscriptionPlan && biz.company_name) {
          try {
            const listRes = await adminApi.getBusinesses({ search: biz.company_name });
            const list = listRes?.results || (Array.isArray(listRes) ? listRes : []);
            const match = list.find((item: any) => String(item.id) === String(biz.id));
            if (match?.subscription) {
              subscriptionPlan = match.subscription;
            }
          } catch {
            // ignore optional lookup
          }
        }
        const hqDetails = biz.hq_location_details;
        const countryCode = hqDetails?.country_code || "";
        const countryName =
          countryCode === "IN"
            ? "India"
            : countryCode === "US"
              ? "United States"
              : countryCode || "—";

        const mapped = {
          id: String(biz.id),
          name: biz.company_name || biz.name || "Brand",
          logo: biz.logo_url || biz.logo || "",
          type: biz.business_type || biz.type || "Brand",
          email: biz.contact_email || biz.email || "",
          phone: biz.contact_phone || biz.phone || "—",
          contactName: biz.contact_name || "—",
          about: biz.about || "No profile bio provided.",
          location: {
            city: hqDetails?.name || "—",
            country: countryName,
          },
          status: (biz.status || "active").toLowerCase() as Business["status"],
          verification: (
            biz.verification_status ||
            biz.verification ||
            "unverified"
          ).toLowerCase() as Business["verification"],
          subscription: subscriptionPlan || "—",
          joined: biz.created_at ? new Date(biz.created_at).toLocaleDateString() : "—",
        };
        return { business: mapped };
      }
      throw notFound();
    } catch (err: any) {
      console.error("Failed to load live business:", err);
      if (err?.response?.status === 404 || err?.isNotFound) {
        throw notFound();
      }
      throw err;
    }
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [
          { title: "Business unavailable — SaaS Manager" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const title = `${loaderData.business.name} — Business account`;
    return {
      meta: [
        { title },
        { name: "description", content: loaderData.business.about },
        { property: "og:title", content: title },
        { property: "og:description", content: loaderData.business.about },
      ],
    };
  },
  notFoundComponent: () => (
    <div className="panel flex flex-col items-center gap-3 p-8 text-center">
      <p className="text-sm font-semibold">Business not found</p>
      <Button asChild variant="outline" size="sm">
        <Link to="/businesses">Back to businesses</Link>
      </Button>
    </div>
  ),
  component: BusinessDetail,
});

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border/70 py-2 last:border-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="min-w-0 break-all text-right text-sm font-medium">{value}</span>
    </div>
  );
}

function BusinessDetail() {
  const router = useRouter();
  const { business: biz } = Route.useLoaderData();
  const [bizCampaigns, setBizCampaigns] = useState<Campaign[]>([]);
  const [bizRequirements, setBizRequirements] = useState<Requirement[]>([]);
  const [bizPayments, setBizPayments] = useState<Payment[]>([]);
  const [relatedLoading, setRelatedLoading] = useState(true);
  const [relatedError, setRelatedError] = useState<string | null>(null);
  const [moderating, setModerating] = useState(false);
  const [statusReasonOpen, setStatusReasonOpen] = useState(false);

  const loadRelated = useCallback(async () => {
    setRelatedLoading(true);
    setRelatedError(null);
    try {
      const [cRes, rRes, pRes] = await Promise.allSettled([
        adminApi.getCampaigns({ business_id: biz.id }),
        adminApi.getRequirements({ business: biz.name }),
        adminApi.getPayments({ search: biz.email || biz.name }),
      ]);
      const failedCount = [cRes, rRes, pRes].filter((r) => r.status === "rejected").length;
      if (failedCount > 0) {
        setRelatedError("Some business activity records failed to load.");
      }
      if (cRes.status === "fulfilled") {
        const val = cRes.value?.results || (Array.isArray(cRes.value) ? cRes.value : []);
        const filtered = val.filter((c: any) => !c.business_id || String(c.business_id) === biz.id);
        setBizCampaigns(
          filtered.map((c: any) => ({
            id: String(c.id),
            title: c.title,
            businessId: String(c.business_id || biz.id),
            business: c.business_name || c.business || biz.name,
            category: c.category_name || c.category || "General",
            budget: c.budget ?? Math.round((c.total_budget_cents || 0) / 100),
            creators: c.creators ?? c.creators_needed ?? 0,
            applications: c.applications_count ?? 0,
            status: (c.status || "draft").toLowerCase().replace(/_/g, " ") as Campaign["status"],
            created: c.created_at ? new Date(c.created_at).toLocaleDateString() : "—",
            deadline: c.deadline || "—",
            location: c.location_text || c.location || "—",
            currency: c.currency || "INR",
          })),
        );
      }
      if (rRes.status === "fulfilled") {
        const val = rRes.value?.results || (Array.isArray(rRes.value) ? rRes.value : []);
        const filtered = val.filter(
          (r: any) => !r.business || String(r.business) === biz.id || r.business_name === biz.name,
        );
        setBizRequirements(
          filtered.map((r: any) => ({
            id: String(r.id),
            title: r.title,
            business: r.business_name || biz.name,
            category: r.category_name || "General",
            location: r.location_text || "Remote",
            currency: r.currency || "INR",
            budget: Math.round((r.max_budget_cents || r.budget_max_cents || 0) / 100),
            creatorsNeeded: r.creators_needed || 1,
            applications: r.applications_count ?? r.proposals_count ?? 0,
            status: (r.status || "open").toLowerCase() as Requirement["status"],
            created: r.created_at ? new Date(r.created_at).toLocaleDateString() : "—",
          })),
        );
      }
      if (pRes.status === "fulfilled") {
        const val = pRes.value?.results || (Array.isArray(pRes.value) ? pRes.value : []);
        setBizPayments(
          val.map((p: any) => ({
            id: String(p.id),
            user: p.user_email || p.customer_name || biz.name,
            type: p.payment_type || p.transaction_type || "Subscription",
            amount: (p.amount_cents || 0) / 100,
            currency: p.currency || "INR",
            status: (p.status || "paid").toLowerCase() as Payment["status"],
            method: p.method || p.payment_method || "—",
            date: p.created_at ? new Date(p.created_at).toLocaleDateString() : "—",
          })),
        );
      }
    } finally {
      setRelatedLoading(false);
    }
  }, [biz.id, biz.name, biz.email]);

  useEffect(() => {
    void loadRelated();
  }, [loadRelated]);

  const handleToggleStatus = async (reason: string) => {
    const nextStatus = biz.status === "suspended" ? "ACTIVE" : "SUSPENDED";
    try {
      await adminApi.moderateBusiness(biz.id, { status: nextStatus, reason });
      saved(nextStatus === "SUSPENDED" ? "Account suspended" : "Account reactivated", biz.name);
      void router.invalidate();
    } catch (err: any) {
      toast.error("Failed to update business status", {
        description: err?.response?.data?.detail || err?.message,
      });
      throw err;
    }
  };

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

  const locationDisplay =
    biz.location.city === "—" && biz.location.country === "—"
      ? "Location not set"
      : [biz.location.city, biz.location.country].filter((x) => x && x !== "—").join(", ");

  return (
    <div className="flex flex-col gap-4">
      <Button asChild variant="ghost" size="sm" className="w-fit gap-1.5 px-2">
        <Link to="/businesses">
          <ArrowLeft className="size-4" /> Back to businesses
        </Link>
      </Button>

      <div className="panel p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <UserAvatar src={biz.logo} name={biz.name} size={64} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight">{biz.name}</h1>
              <StatusBadge value={biz.status} />
              <StatusBadge value={biz.verification} />
            </div>
            <p className="num text-sm text-muted-foreground">
              {biz.type} · {locationDisplay}
            </p>
            <p className="mt-2 max-w-2xl text-sm">{biz.about}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setModerating(true)}>
              Moderate
            </Button>
            <Button
              variant={biz.status === "suspended" ? "default" : "destructive"}
              size="sm"
              onClick={() => setStatusReasonOpen(true)}
            >
              {biz.status === "suspended" ? "Reactivate" : "Suspend"}
            </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="panel p-4">
          <h3 className="mb-2 text-sm font-semibold">Contact</h3>
          <Field label="Contact person" value={biz.contactName} />
          <Field label="Email" value={biz.email || "—"} />
          <Field label="Phone" value={biz.phone} />
          <Field label="Category" value={biz.type} />
          <Field label="Joined" value={biz.joined} />
        </div>
        <div className="panel p-4">
          <h3 className="mb-2 text-sm font-semibold">Subscription</h3>
          <Field label="Plan" value={biz.subscription} />
          <Field label="Account status" value={<StatusBadge value={biz.status} />} />
          <Field label="Verification" value={<StatusBadge value={biz.verification} />} />
        </div>
        <div className="panel p-4">
          <h3 className="mb-2 text-sm font-semibold">Usage</h3>
          <Field label="Campaigns" value={bizCampaigns.length} />
          <Field label="Requirements" value={bizRequirements.length} />
          <Field label="Payments" value={bizPayments.length} />
        </div>
      </div>

      {relatedError && (
        <div
          className="panel flex flex-wrap items-center justify-between gap-2 border-destructive/30 bg-destructive/5 px-4 py-2.5 text-sm"
          role="alert"
        >
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            <span>{relatedError}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadRelated()}>
            Retry
          </Button>
        </div>
      )}

      <Tabs defaultValue="campaigns">
        <TabsList className="flex h-auto min-h-9 w-full flex-wrap justify-start">
          <TabsTrigger value="campaigns">Campaigns ({bizCampaigns.length})</TabsTrigger>
          <TabsTrigger value="requirements">Requirements ({bizRequirements.length})</TabsTrigger>
          <TabsTrigger value="payments">Payments ({bizPayments.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="campaigns" className="mt-3">
          <div className="panel divide-y divide-border/70">
            {relatedLoading ? (
              Array.from({ length: 3 }, (_, i) => (
                <div key={`cs-${i}`} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-36" />
                  </div>
                  <Skeleton className="h-5 w-16" />
                </div>
              ))
            ) : (
              <>
                {bizCampaigns.length === 0 && (
                  <p className="p-4 text-sm text-muted-foreground">No campaigns yet.</p>
                )}
                {bizCampaigns.map((c) => (
                  <Link
                    key={c.id}
                    to="/campaigns/$id"
                    params={{ id: c.id }}
                    className="flex flex-wrap items-center gap-2 px-4 py-2.5 hover:bg-muted/40"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{c.title}</p>
                      <p className="num text-xs text-muted-foreground">
                        {c.category} · {c.creators} creators · due {c.deadline}
                      </p>
                    </div>
                    <span className="num text-sm font-semibold">{money(c.budget, c.currency)}</span>
                    <StatusBadge value={c.status} />
                  </Link>
                ))}
              </>
            )}
          </div>
        </TabsContent>

        <TabsContent value="requirements" className="mt-3">
          <div className="panel divide-y divide-border/70">
            {relatedLoading ? (
              Array.from({ length: 3 }, (_, i) => (
                <div key={`rs-${i}`} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-36" />
                  </div>
                  <Skeleton className="h-5 w-16" />
                </div>
              ))
            ) : (
              <>
                {bizRequirements.length === 0 && (
                  <p className="p-4 text-sm text-muted-foreground">No requirements posted.</p>
                )}
                {bizRequirements.map((r) => (
                  <Link
                    key={r.id}
                    to="/requirements/$id"
                    params={{ id: r.id }}
                    className="flex flex-wrap items-center gap-2 px-4 py-2.5 hover:bg-muted/40"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{r.title}</p>
                      <p className="num text-xs text-muted-foreground">
                        {r.applications} applications · {r.creatorsNeeded} needed
                      </p>
                    </div>
                    <span className="num text-sm font-semibold">{money(r.budget, r.currency)}</span>
                    <StatusBadge value={r.status} />
                  </Link>
                ))}
              </>
            )}
          </div>
        </TabsContent>

        <TabsContent value="payments" className="mt-3">
          <div className="panel divide-y divide-border/70">
            {relatedLoading ? (
              Array.from({ length: 3 }, (_, i) => (
                <div key={`ps-${i}`} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3 w-36" />
                  </div>
                  <Skeleton className="h-5 w-16" />
                </div>
              ))
            ) : (
              <>
                {bizPayments.length === 0 && (
                  <p className="p-4 text-sm text-muted-foreground">No payments recorded.</p>
                )}
                {bizPayments.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="num truncate text-sm font-medium">{p.id}</p>
                      <p className="num text-xs text-muted-foreground">
                        {p.type} · {p.method} · {p.date}
                      </p>
                    </div>
                    <span className="num text-sm font-semibold">{money(p.amount, p.currency)}</span>
                    <StatusBadge value={p.status} />
                  </div>
                ))}
              </>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <FormDialog
        open={moderating}
        onOpenChange={setModerating}
        title={`Moderate ${biz.name}`}
        fields={moderateFields}
        initial={{
          status: biz.status.toUpperCase(),
          verification_status: biz.verification.toUpperCase(),
        }}
        onSubmit={async (v) => {
          try {
            await adminApi.moderateBusiness(biz.id, {
              status: String(v["status"]),
              verification_status: String(v["verification_status"]),
            });
            saved("Business updated", biz.name);
            void router.invalidate();
          } catch (err: any) {
            toast.error("Failed to update business", {
              description: err?.response?.data?.detail || err?.message,
            });
            throw err;
          }
        }}
      />

      <ReasonDialog
        open={statusReasonOpen}
        onOpenChange={setStatusReasonOpen}
        title={biz.status === "suspended" ? `Reactivate ${biz.name}?` : `Suspend ${biz.name}?`}
        description={
          biz.status === "suspended"
            ? "The business regains access to campaigns and messaging."
            : "The business loses access to campaigns and messaging until reactivated."
        }
        confirmLabel={biz.status === "suspended" ? "Reactivate account" : "Suspend account"}
        destructive={biz.status !== "suspended"}
        onConfirm={handleToggleStatus}
      />
    </div>
  );
}
