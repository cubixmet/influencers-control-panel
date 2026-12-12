import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Download, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column, type FilterDef } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { UserAvatar } from "@/components/admin/UserAvatar";
import { ActionMenu } from "@/components/admin/ActionMenu";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  FormDialog,
  FormDrawer,
  ReasonDialog,
  saved,
  type FieldDef,
} from "@/components/admin/Dialogs";
import { CATEGORY_NAMES, COUNTRY_OPTIONS, CITY_OPTIONS, compact } from "@/data/mock";
import type { Influencer } from "@/data/types";
import { adminApi } from "@/lib/admin-api";
import { exportToCsv } from "@/lib/csv-export";

export const Route = createFileRoute("/influencers/")({
  head: () => ({
    meta: [
      { title: "Influencer Management — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "Search, filter, verify and moderate every creator on Influencers.com.",
      },
      { property: "og:title", content: "Influencer Management — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Search, filter, verify and moderate every creator on the platform.",
      },
    ],
  }),
  component: InfluencersPage,
});

const PLATFORMS = [
  "Instagram",
  "YouTube",
  "Facebook",
  "TikTok",
  "X",
  "LinkedIn",
  "Snapchat",
  "Threads",
  "Pinterest",
  "Twitch",
];

function InfluencersPage() {
  const [rows, setRows] = useState<Influencer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchInfluencers = () => {
    setLoading(true);
    setError(null);
    adminApi
      .getInfluencers()
      .then((res: any) => {
        const raw = res.results || (Array.isArray(res) ? res : []);
        const list: Influencer[] = raw.map((i: any) => ({
          id: String(i.id),
          name: i.name || i.display_name || i.handle || "Creator",
          handle: i.handle || "",
          avatar: i.avatar || i.photo_url || "",
          bio: i.bio || "",
          categories: Array.isArray(i.categories) ? i.categories : [],
          languages: Array.isArray(i.languages)
            ? i.languages
            : Array.isArray(i.location?.languages)
              ? i.location.languages
              : [],
          location: {
            city: i.location?.city || i.primary_city || "—",
            country: i.location?.country || "—",
            countryCode: i.location?.countryCode || "",
            lat: typeof i.location?.lat === "number" ? i.location.lat : 0,
            lng: typeof i.location?.lng === "number" ? i.location.lng : 0,
            currency: i.location?.currency || i.currency || "INR",
            languages: Array.isArray(i.location?.languages) ? i.location.languages : [],
            district: i.location?.district || "",
            region: i.location?.region || "",
          },
          serviceLocations: [],
          travelAvailable: Boolean(i.travel_available),
          remoteAvailable: Boolean(i.remote_available),
          currency: i.currency || i.location?.currency || "INR",
          followers: Number(i.followers || 0),
          engagement: typeof i.engagement === "number" ? i.engagement : 0,
          platforms: Array.isArray(i.platforms) ? i.platforms : [],
          socials: [],
          portfolio: [],
          services: [],
          verification: (
            i.verification ||
            i.verification_status ||
            "unverified"
          ).toLowerCase() as Influencer["verification"],
          websiteStatus: (i.websiteStatus || "none").toLowerCase() as Influencer["websiteStatus"],
          websiteUrl: i.websiteUrl,
          status: (i.status || "active").toLowerCase() as Influencer["status"],
          subscription: i.subscription || "Free",
          joined: i.joined || (i.created_at ? new Date(i.created_at).toLocaleDateString() : "—"),
          lastLogin: "—",
          activity: [],
        }));
        setRows(list);
      })
      .catch((err: any) => {
        const msg = err?.response?.data?.detail || err?.message || "Failed to load influencers";
        setError(msg);
        toast.error("Failed to load influencers", { description: msg });
        setRows([]);
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchInfluencers();
  }, []);

  const [adding, setAdding] = useState(false);
  const [moderating, setModerating] = useState<Influencer | null>(null);
  const [verifying, setVerifying] = useState<Influencer | null>(null);
  const [toggling, setToggling] = useState<{ i: Influencer; to: Influencer["status"] } | null>(
    null,
  );
  const update = (id: string, patch: Partial<Influencer>) =>
    setRows((rs) => rs.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  const addFields: FieldDef[] = [
    { name: "name", label: "Full name", required: true },
    { name: "handle", label: "Handle", placeholder: "@creator", required: true },
    { name: "email", label: "Email", type: "email", required: true },
    {
      name: "category",
      label: "Primary category",
      type: "select",
      options: CATEGORY_NAMES,
      required: true,
    },
    { name: "tier", label: "Starting tier", type: "select", options: ["Free", "Pro", "Premium"] },
  ];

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
        { value: "REJECTED", label: "Rejected" },
      ],
      required: true,
    },
  ];

  const columns: Column<Influencer>[] = [
    {
      key: "profile",
      header: "Creator",
      cell: (r) => (
        <Link to="/influencers/$id" params={{ id: r.id }} className="flex items-center gap-2.5">
          <UserAvatar src={r.avatar} name={r.name} />
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium hover:underline">{r.name}</span>
            <span className="num block truncate text-xs text-muted-foreground">@{r.handle}</span>
          </span>
        </Link>
      ),
    },
    {
      key: "category",
      header: "Category",
      cell: (r) => (
        <span className="text-xs">{r.categories.length > 0 ? r.categories.join(", ") : "—"}</span>
      ),
    },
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
      key: "followers",
      header: "Followers",
      cell: (r) => <span className="num text-sm font-semibold">{compact(r.followers)}</span>,
    },
    {
      key: "platforms",
      header: "Platforms",
      secondary: true,
      cell: (r) => (
        <span className="flex flex-wrap gap-1">
          {r.platforms.length === 0 ? (
            <span className="text-xs text-muted-foreground">—</span>
          ) : (
            r.platforms.map((p) => (
              <span
                key={p}
                className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium"
              >
                {p}
              </span>
            ))
          )}
        </span>
      ),
    },
    {
      key: "verification",
      header: "Verification",
      cell: (r) => <StatusBadge value={r.verification} />,
    },
    {
      key: "website",
      header: "Website",
      secondary: true,
      cell: (r) => <StatusBadge value={r.websiteStatus} />,
    },
    { key: "status", header: "Status", cell: (r) => <StatusBadge value={r.status} /> },
    {
      key: "joined",
      header: "Joined",
      secondary: true,
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.joined}</span>,
    },
  ];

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

  const filters: FilterDef<Influencer>[] = [
    {
      key: "category",
      label: "Category",
      options: CATEGORY_NAMES,
      match: (r, v) => r.categories.includes(v),
    },
    {
      key: "country",
      label: "Country",
      options: countryOptions,
      match: (r, v) => r.location.country === v,
    },
    { key: "city", label: "City", options: cityOptions, match: (r, v) => r.location.city === v },
    {
      key: "status",
      label: "Status",
      options: ["active", "suspended", "pending"],
      match: (r, v) => r.status === v,
    },
    {
      key: "verification",
      label: "Verification",
      options: ["verified", "pending", "unverified"],
      match: (r, v) => r.verification === v,
    },
    {
      key: "website",
      label: "Website status",
      options: ["published", "draft", "suspended", "none"],
      match: (r, v) => r.websiteStatus === v,
    },
    {
      key: "platform",
      label: "Social platform",
      options: PLATFORMS,
      match: (r, v) => r.platforms.includes(v),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Influencers"
        description={
          loading
            ? "Loading creator accounts..."
            : `${rows.length} creator accounts registered on platform.`
        }
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                exportToCsv(
                  "influencers.csv",
                  [
                    { header: "ID", accessor: (i) => i.id },
                    { header: "Name", accessor: (i) => i.name },
                    { header: "Handle", accessor: (i) => i.handle },
                    { header: "Status", accessor: (i) => i.status },
                    { header: "Verification", accessor: (i) => i.verification },
                    { header: "Followers", accessor: (i) => i.followers },
                    { header: "Engagement", accessor: (i) => i.engagement },
                    { header: "Subscription", accessor: (i) => i.subscription },
                    { header: "City", accessor: (i) => i.location?.city || "" },
                    { header: "Country", accessor: (i) => i.location?.country || "" },
                  ],
                  rows,
                )
              }
            >
              <Download className="size-4" /> Export
            </Button>
            <Button size="sm" onClick={() => setAdding(true)}>
              <UserPlus className="size-4" /> Add Influencer
            </Button>
          </>
        }
      />

      <DataTable
        rows={rows}
        columns={columns}
        filters={filters}
        loading={loading}
        error={error}
        onRetry={fetchInfluencers}
        getId={(r) => r.id}
        searchPlaceholder="Search by name, handle or city…"
        search={(r, t) =>
          r.name.toLowerCase().includes(t) ||
          r.handle.toLowerCase().includes(t) ||
          (r.location?.city || "").toLowerCase().includes(t)
        }
        mobileCard={(r) => (
          <Link to="/influencers/$id" params={{ id: r.id }} className="block">
            <div className="flex items-center gap-2.5">
              <UserAvatar src={r.avatar} name={r.name} size={36} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{r.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {r.categories[0] || "General"} · {r.location.city},{" "}
                  {r.location.countryCode || r.location.country}
                </p>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <StatusBadge value={r.status} />
              <StatusBadge value={r.verification} />
              <span className="num ml-auto text-xs font-semibold">
                {compact(r.followers)} followers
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
                  <Link to="/influencers/$id" params={{ id: r.id }}>
                    View
                  </Link>
                ),
              },
              { label: "Moderate", onSelect: () => setModerating(r) },
              { label: "Verify", onSelect: () => setVerifying(r) },
              ...(r.status !== "active"
                ? [{ label: "Activate", onSelect: () => setToggling({ i: r, to: "active" }) }]
                : []),
              ...(r.status !== "suspended"
                ? [
                    {
                      label: "Suspend",
                      onSelect: () => setToggling({ i: r, to: "suspended" }),
                      destructive: true,
                      separatorBefore: true,
                    },
                  ]
                : []),
            ]}
          />
        )}
      />

      <FormDialog
        open={adding}
        onOpenChange={setAdding}
        title="Add influencer"
        description="Manually onboard a creator. They receive an email to finish setting up their profile."
        fields={addFields}
        initial={{ tier: "Free" }}
        submitLabel="Create creator"
        onSubmit={async (v) => {
          try {
            await adminApi.createInfluencer({
              name: String(v["name"] || "").trim(),
              handle: String(v["handle"] || "").trim(),
              email: String(v["email"] || "").trim(),
              category: String(v["category"] || ""),
              tier: String(v["tier"] || "Free"),
            });
            toast.success("Creator created", {
              description: `${String(v["name"])} (${String(v["handle"])}) was successfully onboarded.`,
            });
            fetchInfluencers();
          } catch (err: any) {
            const errorMsg =
              err.response?.data?.handle?.[0] ||
              err.response?.data?.email?.[0] ||
              err.response?.data?.detail ||
              err.message ||
              "Could not create creator.";
            toast.error("Failed to add influencer", { description: errorMsg });
            throw err;
          }
        }}
      />
      <FormDrawer
        open={Boolean(moderating)}
        onOpenChange={(o) => !o && setModerating(null)}
        title={`Moderate ${moderating?.name ?? "creator"}`}
        description="Update account status and verification state."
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
            await adminApi.moderateInfluencer(moderating.id, {
              status: nextStatus,
              verification_status: nextVerification,
            });
            update(moderating.id, {
              status: nextStatus.toLowerCase() as Influencer["status"],
              verification: (nextVerification === "REJECTED"
                ? "unverified"
                : nextVerification.toLowerCase()) as Influencer["verification"],
            });
            saved("Creator updated", moderating.name);
          } catch (err: any) {
            toast.error("Failed to update creator", {
              description: err?.response?.data?.detail || err?.message,
            });
            throw err;
          }
        }}
      />
      <VerifyDialog
        creator={verifying}
        onClose={() => setVerifying(null)}
        onDecide={async (c, d, note) => {
          const nextStatus = d === "approve" ? "VERIFIED" : d === "reject" ? "REJECTED" : "PENDING";
          try {
            await adminApi.moderateInfluencer(c.id, {
              verification_status: nextStatus,
              ...(note.trim() ? { note: note.trim() } : {}),
            });
            update(c.id, {
              verification:
                d === "approve" ? "verified" : d === "reject" ? "unverified" : "pending",
            });
            saved(
              d === "approve"
                ? "Creator verified"
                : d === "reject"
                  ? "Verification rejected"
                  : "More information requested",
              c.name,
            );
          } catch (err: any) {
            toast.error("Failed to update verification status", {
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
            ? `Suspend ${toggling.i.name}?`
            : `Activate ${toggling?.i.name ?? ""}?`
        }
        confirmLabel={toggling?.to === "suspended" ? "Suspend account" : "Activate account"}
        destructive={toggling?.to === "suspended"}
        onConfirm={async (reason) => {
          if (!toggling) return;
          const nextStatus = toggling.to === "suspended" ? "SUSPENDED" : "ACTIVE";
          try {
            await adminApi.moderateInfluencer(toggling.i.id, {
              status: nextStatus,
              reason,
            });
            update(toggling.i.id, { status: toggling.to });
            saved(
              toggling.to === "suspended" ? "Account suspended" : "Account activated",
              toggling.i.name,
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

type Decision = "approve" | "reject" | "info";

function VerifyDialog({
  creator,
  onClose,
  onDecide,
}: {
  creator: Influencer | null;
  onClose: () => void;
  onDecide: (c: Influencer, d: Decision, note: string) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    setNote("");
    setNoteError(null);
  }, [creator]);
  const decide = async (d: Decision) => {
    if (!creator) return;
    if ((d === "reject" || d === "info") && !note.trim()) {
      setNoteError(
        d === "reject"
          ? "Please provide a reason before rejecting verification."
          : "Please specify what information is needed.",
      );
      return;
    }
    setNoteError(null);
    setSubmitting(true);
    try {
      await onDecide(creator, d, note);
      onClose();
    } catch {
      // Keep dialog open on error
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <Dialog open={Boolean(creator)} onOpenChange={(o) => !o && !submitting && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Verification review</DialogTitle>
          <DialogDescription>Decide on the verification badge for this creator.</DialogDescription>
        </DialogHeader>
        {creator && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
              <UserAvatar src={creator.avatar} name={creator.name} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{creator.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  @{creator.handle} · {compact(creator.followers)} followers ·{" "}
                  {creator.platforms.length} platforms
                </p>
              </div>
              <StatusBadge value={creator.verification} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="vnote">Note to creator (required for reject / request info)</Label>
              <Textarea
                id="vnote"
                rows={3}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  if (noteError) setNoteError(null);
                }}
                aria-invalid={Boolean(noteError)}
                placeholder="e.g. Please upload a government ID that matches your profile name."
              />
              {noteError && (
                <p className="text-xs text-destructive" role="alert">
                  {noteError}
                </p>
              )}
            </div>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10"
            disabled={submitting}
            onClick={() => void decide("info")}
          >
            Request info
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="h-10"
            disabled={submitting}
            onClick={() => void decide("reject")}
          >
            Reject
          </Button>
          <Button
            type="button"
            className="h-10"
            disabled={submitting}
            onClick={() => void decide("approve")}
          >
            Approve
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
