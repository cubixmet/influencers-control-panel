import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";
import { toast } from "sonner";

import { PageHeader, EmptyState } from "@/components/admin/PageHeader";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { UserAvatar } from "@/components/admin/UserAvatar";
import { ReasonDialog } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { VerificationItem } from "@/data/types";
import { adminApi } from "@/lib/admin-api";

export const Route = createFileRoute("/verification")({
  head: () => ({
    meta: [
      { title: "Verification Center — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "Review creator, social account and business verification requests in one queue.",
      },
      { property: "og:title", content: "Verification Center — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Review creator, social and business verification requests.",
      },
    ],
  }),
  component: VerificationPage,
});

function Queue({
  items,
  loading,
  busyId,
  onApprove,
  onRequestReason,
}: {
  items: VerificationItem[];
  loading: boolean;
  busyId: string | null;
  onApprove: (item: VerificationItem) => void;
  onRequestReason: (
    item: VerificationItem,
    status: "info requested" | "rejected",
    label: string,
  ) => void;
}) {
  if (loading) {
    return (
      <div className="panel divide-y divide-border/70">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={`vsk-${i}`} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
            <Skeleton className="size-10 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-3 w-64" />
            </div>
            <Skeleton className="h-8 w-40" />
          </div>
        ))}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="panel">
        <EmptyState
          title="Queue is clear"
          description="Nothing waiting for review in this category."
        />
      </div>
    );
  }
  return (
    <div className="panel divide-y divide-border/70">
      {items.map((v) => {
        const isBusy = busyId === v.id;
        const nameNode =
          v.kind === "creator" ? (
            <Link
              to="/influencers/$id"
              params={{ id: v.id }}
              className="truncate text-sm font-semibold hover:underline"
            >
              {v.user}
            </Link>
          ) : v.kind === "business" ? (
            <Link
              to="/businesses/$id"
              params={{ id: v.id }}
              className="truncate text-sm font-semibold hover:underline"
            >
              {v.user}
            </Link>
          ) : (
            <p className="truncate text-sm font-semibold">{v.user}</p>
          );

        return (
          <div key={v.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
            <UserAvatar name={v.user} size={38} />
            <div className="min-w-0 flex-1">
              {nameNode}
              <p className="truncate text-xs text-muted-foreground">{v.detail}</p>
              <p className="num mt-0.5 text-[11px] text-muted-foreground">Submitted {v.submitted}</p>
            </div>
            <StatusBadge value={v.status} />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={isBusy || v.status === "approved"}
                onClick={() => onApprove(v)}
              >
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={isBusy || v.status === "info requested"}
                onClick={() => onRequestReason(v, "info requested", "More information requested")}
              >
                Request info
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={isBusy || v.status === "rejected"}
                onClick={() => onRequestReason(v, "rejected", "Verification rejected")}
              >
                Reject
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function VerificationPage() {
  const [items, setItems] = useState<VerificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reasonTarget, setReasonTarget] = useState<{
    item: VerificationItem;
    status: "info requested" | "rejected";
    label: string;
  } | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getVerificationQueue();
      setItems(Array.isArray(res) ? (res as VerificationItem[]) : []);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || "Failed to load verification queue";
      setError(msg);
      toast.error("Failed to load verification queue", { description: msg });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const decide = async (
    id: string,
    status: VerificationItem["status"],
    label: string,
    note?: string,
  ) => {
    const item = items.find((i) => i.id === id);
    if (!item) return;

    setBusyId(id);
    try {
      if (item.kind === "creator") {
        await adminApi.moderateInfluencer(id, {
          verification_status:
            status === "approved" ? "VERIFIED" : status === "rejected" ? "REJECTED" : "PENDING",
          ...(note ? { note } : {}),
        });
      } else if (item.kind === "business") {
        await adminApi.moderateBusiness(id, {
          verification_status:
            status === "approved" ? "VERIFIED" : status === "rejected" ? "REJECTED" : "PENDING",
          ...(note ? { reason: note } : {}),
        });
      } else if (item.kind === "social") {
        await adminApi.reviewPlatformRequest(id, {
          status:
            status === "approved" ? "APPROVED" : status === "rejected" ? "REJECTED" : "PENDING",
          ...(note ? { review_note: note } : {}),
        });
      }

      setItems((s) => s.map((i) => (i.id === id ? { ...i, status } : i)));
      toast.success(`${label}: ${item.user}`);
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.message || "Action failed";
      toast.error(`Failed to update ${item.user}`, { description: msg });
      throw err;
    } finally {
      setBusyId(null);
    }
  };

  const byKind = (kind: VerificationItem["kind"]) => items.filter((i) => i.kind === kind);
  const pending = (kind: VerificationItem["kind"]) =>
    byKind(kind).filter((i) => i.status === "pending").length;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Verification centre"
        description={
          loading
            ? "Loading verification queue…"
            : `${items.filter((i) => i.status === "pending").length} items awaiting a decision.`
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
          <Button variant="outline" size="sm" onClick={() => void loadQueue()}>
            Retry
          </Button>
        </div>
      )}

      <Tabs defaultValue="creator">
        <TabsList className="flex h-auto min-h-9 w-full flex-wrap justify-start">
          <TabsTrigger value="creator">Creators ({pending("creator")})</TabsTrigger>
          <TabsTrigger value="social">Social accounts ({pending("social")})</TabsTrigger>
          <TabsTrigger value="business">Businesses ({pending("business")})</TabsTrigger>
        </TabsList>
        <TabsContent value="creator" className="mt-3">
          <Queue
            items={byKind("creator")}
            loading={loading}
            busyId={busyId}
            onApprove={(item) => void decide(item.id, "approved", "Verification approved")}
            onRequestReason={(item, status, label) => setReasonTarget({ item, status, label })}
          />
        </TabsContent>
        <TabsContent value="social" className="mt-3">
          <Queue
            items={byKind("social")}
            loading={loading}
            busyId={busyId}
            onApprove={(item) => void decide(item.id, "approved", "Verification approved")}
            onRequestReason={(item, status, label) => setReasonTarget({ item, status, label })}
          />
        </TabsContent>
        <TabsContent value="business" className="mt-3">
          <Queue
            items={byKind("business")}
            loading={loading}
            busyId={busyId}
            onApprove={(item) => void decide(item.id, "approved", "Verification approved")}
            onRequestReason={(item, status, label) => setReasonTarget({ item, status, label })}
          />
        </TabsContent>
      </Tabs>

      <ReasonDialog
        open={Boolean(reasonTarget)}
        onOpenChange={(o) => !o && setReasonTarget(null)}
        title={
          reasonTarget?.status === "rejected"
            ? `Reject ${reasonTarget.item.user}?`
            : `Request info from ${reasonTarget?.item.user ?? ""}?`
        }
        description={
          reasonTarget?.status === "rejected"
            ? "Provide a reason for rejecting this verification request."
            : "Explain what additional documentation or details are needed."
        }
        confirmLabel={reasonTarget?.status === "rejected" ? "Reject" : "Send request"}
        destructive={reasonTarget?.status === "rejected"}
        onConfirm={async (reason) => {
          if (!reasonTarget) return;
          await decide(reasonTarget.item.id, reasonTarget.status, reasonTarget.label, reason);
        }}
      />
    </div>
  );
}
