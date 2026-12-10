import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck, Ban } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  const [tab, setTab] = useState<"ALL" | SafetyAlertStatus>("ALL");

  useEffect(() => {
    chatSafetyAdapter
      .listAlerts()
      .then(setAlerts)
      .catch((err: any) => {
        toast.error("Failed to load safety alerts", {
          description: err?.response?.data?.detail || err?.message,
        });
      });
  }, []);

  const handleAction = async (id: string, status: SafetyAlertStatus, label: string) => {
    try {
      const updated = await chatSafetyAdapter.updateAlertStatus(id, status);
      setAlerts((prev) => prev.map((a) => (a.id === id ? updated : a)));
      toast.success(`Alert marked as ${label}`);
    } catch (err: any) {
      toast.error("Failed to update safety alert", {
        description: err?.response?.data?.detail || err?.message,
      });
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Pending Review" value={String(flaggedCount)} icon={ShieldAlert} />
        <StatCard label="Warnings Issued" value={String(warnedCount)} icon={AlertTriangle} />
        <StatCard label="Restricted Threads" value={String(restrictedCount)} icon={Ban} />
        <StatCard label="Total Blocked Leaks" value={String(alerts.length)} icon={ShieldCheck} />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
        <TabsList>
          <TabsTrigger value="ALL">All Alerts ({alerts.length})</TabsTrigger>
          <TabsTrigger value="FLAGGED">Flagged ({flaggedCount})</TabsTrigger>
          <TabsTrigger value="WARNED">Warned ({warnedCount})</TabsTrigger>
          <TabsTrigger value="DISMISSED">Dismissed</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="space-y-3">
        {visible.length === 0 ? (
          <div className="panel p-8 text-center text-sm text-muted-foreground">
            No safety alerts in this filter. All chat channels are clean.
          </div>
        ) : (
          visible.map((item) => (
            <div
              key={item.id}
              className="panel flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={item.status === "FLAGGED" ? "destructive" : "secondary"}>
                    {item.status}
                  </Badge>
                  <span className="text-xs font-bold">{item.senderName}</span>
                  <span className="text-[11px] text-muted-foreground">
                    ({item.senderRole}) → {item.counterpartyName}
                  </span>
                  <span className="text-[10px] text-muted-foreground">· {item.timestamp}</span>
                </div>

                <p className="text-xs font-medium text-muted-foreground">
                  Campaign: <strong className="text-foreground">{item.campaignTitle}</strong>
                </p>

                <div className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs font-mono text-foreground">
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

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleAction(item.id, "WARNED", "Warning Issued")}
                  disabled={item.status === "WARNED"}
                >
                  <AlertTriangle className="size-3.5" /> Issue Warning
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleAction(item.id, "DISMISSED", "Dismissed")}
                  disabled={item.status === "DISMISSED"}
                >
                  <CheckCircle2 className="size-3.5" /> Dismiss
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => void handleAction(item.id, "RESTRICTED", "Restricted")}
                  disabled={item.status === "RESTRICTED"}
                >
                  <Ban className="size-3.5" /> Restrict Thread
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
