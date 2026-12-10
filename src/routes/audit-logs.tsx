import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Monitor } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column, type FilterDef } from "@/components/admin/DataTable";
import { StatusBadge } from "@/components/admin/StatusBadge";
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
import type { AuditLog } from "@/data/types";
import { adminApi } from "@/lib/admin-api";
import { exportToCsv } from "@/lib/csv-export";

export const Route = createFileRoute("/audit-logs")({
  head: () => ({
    meta: [
      { title: "Audit Logs — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "A full trail of every administrative action taken on the platform.",
      },
      { property: "og:title", content: "Audit Logs — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "A full trail of every administrative action on the platform.",
      },
    ],
  }),
  component: AuditLogsPage,
});

type AuditLogRow = AuditLog & {
  createdAt: string;
  fullUserAgent: string;
  metadata?: unknown;
};

function AuditLogsPage() {
  const [logsList, setLogsList] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AuditLogRow | null>(null);

  const loadLogs = useCallback(() => {
    setLoading(true);
    setError(null);
    adminApi
      .getAuditLogs()
      .then((res: any) => {
        const list = res?.results || (Array.isArray(res) ? res : []);
        const mapped: AuditLogRow[] = list.map((l: any) => ({
          id: String(l.id),
          datetime: l.created_at ? new Date(l.created_at).toLocaleString() : "—",
          createdAt: l.created_at || "",
          admin: l.admin_email || l.admin_name || "System Admin",
          action: l.action || "Action",
          entity: l.entity || l.target_model || "Entity",
          entityId: l.entity_id || l.target_object_id || "—",
          ip: l.ip_address || l.ip || "—",
          device: l.user_agent ? l.user_agent.slice(0, 20) : "—",
          fullUserAgent: l.user_agent || "—",
          metadata: l.metadata ?? l.details ?? l.changes ?? undefined,
          result: ((l.result || l.status || "SUCCESS").toUpperCase() === "FAILED"
            ? "failed"
            : "success") as AuditLog["result"],
        }));
        setLogsList(mapped);
      })
      .catch((err: any) => {
        const msg = err?.response?.data?.detail || err?.message || "Failed to load audit logs";
        setError(msg);
        toast.error("Failed to load audit logs", { description: msg });
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const columns: Column<AuditLogRow>[] = [
    {
      key: "datetime",
      header: "Date / time",
      cell: (r) => <span className="num text-xs font-medium">{r.datetime}</span>,
    },
    { key: "admin", header: "Admin", cell: (r) => <span className="num text-xs">{r.admin}</span> },
    {
      key: "action",
      header: "Action",
      cell: (r) => <span className="text-sm font-medium">{r.action}</span>,
    },
    { key: "entity", header: "Entity", cell: (r) => <span className="text-xs">{r.entity}</span> },
    {
      key: "entityId",
      header: "Entity ID",
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.entityId}</span>,
    },
    {
      key: "device",
      header: "IP / device",
      secondary: true,
      cell: (r) => (
        <span className="num inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <Monitor className="size-3.5" />
          {r.ip} · {r.device}
        </span>
      ),
    },
    {
      key: "result",
      header: "Result",
      cell: (r) => <StatusBadge value={r.result} />,
    },
  ];

  const filters: FilterDef<AuditLogRow>[] = [
    {
      key: "admin",
      label: "Admin",
      options: [...new Set(logsList.map((l) => l.admin))],
      match: (r, v) => r.admin === v,
    },
    {
      key: "action",
      label: "Action",
      options: [...new Set(logsList.map((l) => l.action))],
      match: (r, v) => r.action === v,
    },
    {
      key: "entity",
      label: "Entity",
      options: [...new Set(logsList.map((l) => l.entity))],
      match: (r, v) => r.entity === v,
    },
    {
      key: "result",
      label: "Result",
      options: ["success", "failed"],
      match: (r, v) => r.result === v,
    },
    {
      key: "date",
      label: "Date",
      options: ["Last 7 days", "Last 30 days"],
      match: (r, v) => {
        const ts = new Date(r.createdAt || r.datetime).getTime();
        if (Number.isNaN(ts)) return false;
        const days = (Date.now() - ts) / 86400000;
        return v === "Last 7 days" ? days <= 7 : days <= 30;
      },
    },
  ];

  const handleExportCsv = () => {
    if (!logsList.length) {
      toast.info("No audit logs available to export.");
      return;
    }
    exportToCsv(
      "audit-logs.csv",
      [
        { header: "Timestamp", accessor: (l) => l.createdAt || l.datetime },
        { header: "Admin", accessor: (l) => l.admin },
        { header: "Action", accessor: (l) => l.action },
        { header: "Entity", accessor: (l) => l.entity },
        { header: "Entity ID", accessor: (l) => l.entityId },
        { header: "IP Address", accessor: (l) => l.ip },
        { header: "Device / User-Agent", accessor: (l) => l.fullUserAgent },
        { header: "Status", accessor: (l) => l.result },
      ],
      logsList,
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Audit logs"
        description="Accountability trail for every administrative action."
        actions={
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="size-4" /> Export
          </Button>
        }
      />

      <DataTable
        rows={logsList}
        columns={columns}
        filters={filters}
        loading={loading}
        error={error}
        onRetry={loadLogs}
        getId={(r) => r.id}
        pageSize={15}
        onRowClick={setSelectedLog}
        searchPlaceholder="Search action, admin or entity ID…"
        search={(r, t) =>
          r.action.toLowerCase().includes(t) ||
          r.admin.toLowerCase().includes(t) ||
          r.entityId.toLowerCase().includes(t)
        }
        mobileCard={(r) => (
          <>
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold">{r.action}</p>
              <StatusBadge value={r.result} className="ml-auto" />
            </div>
            <p className="num mt-1 text-xs text-muted-foreground">
              {r.entity} · {r.entityId}
            </p>
            <p className="num text-xs text-muted-foreground">
              {r.admin} · {r.datetime}
            </p>
            <p className="num text-[11px] text-muted-foreground">
              {r.ip} · {r.device}
            </p>
          </>
        )}
        rowAction={(r) => (
          <ActionMenu items={[{ label: "View details", onSelect: () => setSelectedLog(r) }]} />
        )}
      />

      <Dialog open={Boolean(selectedLog)} onOpenChange={(o) => !o && setSelectedLog(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{selectedLog?.action}</DialogTitle>
            <DialogDescription className="num">{selectedLog?.datetime}</DialogDescription>
          </DialogHeader>
          {selectedLog && (
            <div className="space-y-3 text-sm">
              <dl className="divide-y divide-border/70">
                {[
                  ["Admin", selectedLog.admin],
                  ["Entity", `${selectedLog.entity} (${selectedLog.entityId})`],
                  ["IP Address", selectedLog.ip],
                  ["Result", selectedLog.result],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 py-1.5">
                    <dt className="text-xs text-muted-foreground">{k}</dt>
                    <dd className="num min-w-0 break-all text-right font-medium capitalize">{v}</dd>
                  </div>
                ))}
              </dl>
              <div>
                <p className="mb-1 text-xs text-muted-foreground">User-Agent</p>
                <p className="break-all rounded-md bg-muted p-2 font-mono text-[11px]">
                  {selectedLog.fullUserAgent}
                </p>
              </div>
              {selectedLog.metadata !== undefined && (
                <div>
                  <p className="mb-1 text-xs text-muted-foreground">Metadata</p>
                  <pre className="max-h-48 overflow-auto rounded-md bg-muted p-2 font-mono text-[11px]">
                    {typeof selectedLog.metadata === "string"
                      ? selectedLog.metadata
                      : JSON.stringify(selectedLog.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedLog(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
