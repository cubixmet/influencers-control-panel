import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertCircle, AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck, Ban } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ReasonDialog } from "@/components/admin/Dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  chatSafetyAdapter,
  type AdminSafetyAlert,
  type SafetyAlertStatus,
} from "@/lib/chat-safety-adapter";

export const Route = createFileRoute("/chat-safety")({
  head: () => ({
    meta: [
      { title: "Chat Safety Monitor — Influencers.com SaaS Manager" },
      {
        name: "description",
        content:
          "Monitor blocked contact sharing, phone number leaks, and off-platform bypass attempts.",
      },
    ],
  }),
  component: ChatSafetyPage,
});

const VIOLATION_LABEL: Record<string, string> = {
  PHONE_NUMBER: "Mobile Number",
  OBFUSCATED_CONTACT: "Obfuscated Digits",
  EMAIL_ADDRESS: "Email Leak",
  UPI_PAYMENT: "Direct UPI / Payment",
  EXTERNAL_MESSENGER: "WhatsApp / External Link",
};

function ChatSafetyPage() {
  const [alerts, setAlerts] = useState<AdminSafetyAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"ALL" | SafetyAlertStatus>("ALL");
  const [pendingReason, setPendingReason] = useState<{
    item: AdminSafetyAlert;
    status: "WARNED" | "RESTRICTED";
    label: string;
  } | null>(null);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await chatSafetyAdapter.listAlerts();
      setAlerts(list);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || "Failed to load safety alerts";
      setError(msg);
      toast.error("Failed to load safety alerts", { description: msg });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  const handleAction = async (
    id: string,
    status: SafetyAlertStatus,
    label: string,
    note?: string,
  ) => {
    try {
      const updated = await chatSafetyAdapter.updateAlertStatus(id, status, note);
      setAlerts((prev) => prev.map((a) => (a.id === id ? updated : a)));
      toast.success(`Alert marked as ${label}`);
    } catch (err: any) {
      toast.error("Failed to update safety alert", {
        description: err?.response?.data?.detail || err?.message,
      });
      throw err;
    }
  };

  const flaggedCount = alerts.filter((a) => a.status === "FLAGGED").length;
  const warnedCount = alerts.filter((a) => a.status === "WARNED").length;
  const restrictedCount = alerts.filter((a) => a.status === "RESTRICTED").length;

  const visible = alerts.filter((a) => tab === "ALL" || a.status === tab);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Chat Safety & Anti-Leakage"
        description="Automated escrow protection log for blocked phone numbers, UPI IDs, and off-platform contact attempts."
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
          <Button variant="outline" size="sm" onClick={() => void loadAlerts()}>
            Retry
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          loading={loading}
          label="Pending Review"
          value={String(flaggedCount)}
          icon={ShieldAlert}
        />
        <StatCard
          loading={loading}
          label="Warnings Issued"
          value={String(warnedCount)}
          icon={AlertTriangle}
        />
        <StatCard
          loading={loading}
          label="Restricted Threads"
          value={String(restrictedCount)}
          icon={Ban}
        />
        <StatCard
          loading={loading}
          label="Total Blocked Leaks"
          value={String(alerts.length)}
          icon={ShieldCheck}
        />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
        <TabsList className="flex w-full flex-nowrap justify-start overflow-x-auto sm:w-auto">
          <TabsTrigger value="ALL">All Alerts ({alerts.length})</TabsTrigger>
          <TabsTrigger value="FLAGGED">Flagged ({flaggedCount})</TabsTrigger>
          <TabsTrigger value="WARNED">Warned ({warnedCount})</TabsTrigger>
          <TabsTrigger value="RESTRICTED">Restricted ({restrictedCount})</TabsTrigger>
          <TabsTrigger value="DISMISSED">Dismissed</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="space-y-3">
        {loading ? (
          Array.from({ length: 3 }, (_, i) => (
            <div key={`csk-${i}`} className="panel space-y-2.5 p-4">
              <Skeleton className="h-4 w-56" />
              <Skeleton className="h-3 w-40" />
              <Skeleton className="h-10 w-full" />
            </div>
          ))
        ) : visible.length === 0 ? (
          <div className="panel p-8 text-center text-sm text-muted-foreground">
            No safety alerts in this filter. All chat channels are clean.
          </div>
        ) : (
          visible.map((item) => (
            <div
              key={item.id}
              className="panel flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge value={item.status.toLowerCase()} />
                  <span className="text-xs font-bold">{item.senderName}</span>
                  <span className="text-[11px] text-muted-foreground">
                    ({item.senderRole}) → {item.counterpartyName}
                  </span>
                  <span className="text-[10px] text-muted-foreground">· {item.timestamp}</span>
                </div>

                <p className="text-xs font-medium text-muted-foreground">
                  Campaign: <strong className="text-foreground">{item.campaignTitle}</strong>
                </p>

                <div className="break-words rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 font-mono text-xs text-foreground">
                  “{item.maskedSnippet}”
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {item.violations.map((v) => (
                    <Badge key={v} variant="outline" className="text-[10px]">
                      {VIOLATION_LABEL[v] || v}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setPendingReason({ item, status: "WARNED", label: "Warning Issued" })
                  }
                  disabled={item.status === "WARNED"}
                >
                  <AlertTriangle className="size-3.5" /> Issue Warning
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleAction(item.id, "DISMISSED", "Dismissed").catch(() => {})}
                  disabled={item.status === "DISMISSED"}
                >
                  <CheckCircle2 className="size-3.5" /> Dismiss
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() =>
                    setPendingReason({ item, status: "RESTRICTED", label: "Restricted" })
                  }
                  disabled={item.status === "RESTRICTED"}
                >
                  <Ban className="size-3.5" /> Restrict Thread
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      <ReasonDialog
        open={Boolean(pendingReason)}
        onOpenChange={(o) => !o && setPendingReason(null)}
        title={
          pendingReason?.status === "RESTRICTED"
            ? `Restrict thread for ${pendingReason.item.senderName}?`
            : `Issue warning to ${pendingReason?.item.senderName ?? ""}?`
        }
        description={
          pendingReason?.status === "RESTRICTED"
            ? "Restricting locks messaging on this collaboration thread."
            : "Record the warning reason sent to the participant."
        }
        confirmLabel={
          pendingReason?.status === "RESTRICTED" ? "Restrict thread" : "Issue warning"
        }
        destructive={pendingReason?.status === "RESTRICTED"}
        onConfirm={async (reason) => {
          if (!pendingReason) return;
          await handleAction(
            pendingReason.item.id,
            pendingReason.status,
            pendingReason.label,
            reason,
          );
        }}
      />
    </div>
  );
}
