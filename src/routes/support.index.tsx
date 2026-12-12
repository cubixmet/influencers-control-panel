import { useCallback, useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { LifeBuoy, Timer, CheckCircle2, AlertTriangle, Download } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column, type FilterDef } from "@/components/admin/DataTable";
import { StatCard } from "@/components/admin/StatCard";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ActionMenu } from "@/components/admin/ActionMenu";
import { ConfirmDialog, saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import type { Ticket } from "@/data/types";
import { adminApi } from "@/lib/admin-api";
import { exportToCsv } from "@/lib/csv-export";

export const Route = createFileRoute("/support/")({
  head: () => ({
    meta: [
      { title: "Support Tickets — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "Triage and resolve support tickets from creators and businesses.",
      },
      { property: "og:title", content: "Support Tickets — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Triage and resolve support tickets from creators and businesses.",
      },
    ],
  }),
  component: SupportPage,
});

function SupportPage() {
  const navigate = useNavigate();
  const [ticketsList, setTicketsList] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [closing, setClosing] = useState<Ticket | null>(null);

  const loadTickets = useCallback(() => {
    setLoading(true);
    setError(null);
    adminApi
      .getSupportTickets()
      .then((res: any) => {
        const list = res?.results || (Array.isArray(res) ? res : []);
        const mapped: Ticket[] = list.map((t: any) => ({
          id: String(t.id),
          user: t.user || t.user_name || t.user_email || "User",
          subject: t.subject || "Support Inquiry",
          category: t.category || "General",
          priority: (t.priority || "medium").toLowerCase() as Ticket["priority"],
          status: (t.status || "open").toLowerCase().replace(/_/g, " ") as Ticket["status"],
          created: t.created || (t.created_at ? new Date(t.created_at).toLocaleDateString() : "—"),
          assignee: t.assignee || t.assignee_name || "Unassigned",
        }));
        setTicketsList(mapped);
      })
      .catch((err: any) => {
        const msg = err?.response?.data?.detail || err?.message || "Failed to load support tickets";
        setError(msg);
        toast.error("Failed to load support tickets", { description: msg });
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const open = ticketsList.filter((t) => t.status === "open").length;
  const progress = ticketsList.filter((t) => t.status === "in progress").length;
  const urgent = ticketsList.filter((t) => t.priority === "urgent").length;
  const resolved = ticketsList.filter(
    (t) => t.status === "resolved" || t.status === "closed",
  ).length;

  const columns: Column<Ticket>[] = [
    {
      key: "id",
      header: "Ticket",
      cell: (r) => (
        <Link
          to="/support/$id"
          params={{ id: r.id }}
          className="num text-xs font-semibold hover:underline"
        >
          {r.id}
        </Link>
      ),
    },
    {
      key: "subject",
      header: "Subject",
      cell: (r) => (
        <Link to="/support/$id" params={{ id: r.id }} className="group/link block min-w-0">
          <p className="truncate text-sm font-medium group-hover/link:underline">{r.subject}</p>
          <p className="truncate text-xs text-muted-foreground">{r.user}</p>
        </Link>
      ),
    },
    {
      key: "category",
      header: "Category",
      cell: (r) => <span className="text-xs">{r.category}</span>,
    },
    { key: "priority", header: "Priority", cell: (r) => <StatusBadge value={r.priority} /> },
    { key: "status", header: "Status", cell: (r) => <StatusBadge value={r.status} /> },
    {
      key: "created",
      header: "Created",
      secondary: true,
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.created}</span>,
    },
    {
      key: "assignee",
      header: "Assigned",
      cell: (r) => <span className="text-xs">{r.assignee}</span>,
    },
  ];

  const filters: FilterDef<Ticket>[] = [
    {
      key: "status",
      label: "Status",
      options: ["open", "in progress", "waiting", "resolved", "closed"],
      match: (r, v) => r.status === v,
    },
    {
      key: "priority",
      label: "Priority",
      options: ["low", "medium", "high", "urgent"],
      match: (r, v) => r.priority === v,
    },
    {
      key: "category",
      label: "Category",
      options: ["Account", "Billing", "Website", "Domain", "Campaign", "Verification"],
      match: (r, v) => r.category === v,
    },
    {
      key: "assignee",
      label: "Assignee",
      options: [...new Set(ticketsList.map((t) => t.assignee))],
      match: (r, v) => r.assignee === v,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Support"
        description="Tickets raised by creators and businesses."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              exportToCsv(
                "support-tickets.csv",
                [
                  { header: "ID", accessor: (t) => t.id },
                  { header: "Subject", accessor: (t) => t.subject },
                  { header: "User", accessor: (t) => t.user },
                  { header: "Status", accessor: (t) => t.status },
                  { header: "Priority", accessor: (t) => t.priority },
                  { header: "Category", accessor: (t) => t.category },
                  { header: "Created", accessor: (t) => t.created },
                ],
                ticketsList,
              )
            }
          >
            <Download className="size-4" /> Export
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard loading={loading} label="Open" value={String(open)} icon={LifeBuoy} />
        <StatCard loading={loading} label="In progress" value={String(progress)} icon={Timer} />
        <StatCard loading={loading} label="Urgent" value={String(urgent)} icon={AlertTriangle} />
        <StatCard loading={loading} label="Resolved" value={String(resolved)} icon={CheckCircle2} />
      </div>

      <DataTable
        rows={ticketsList}
        columns={columns}
        filters={filters}
        loading={loading}
        error={error}
        onRetry={loadTickets}
        getId={(r) => r.id}
        searchPlaceholder="Search ticket, subject or user…"
        search={(r, t) =>
          r.id.toLowerCase().includes(t) ||
          r.subject.toLowerCase().includes(t) ||
          r.user.toLowerCase().includes(t)
        }
        onRowClick={(r) => navigate({ to: "/support/$id", params: { id: r.id } })}
        mobileCard={(r) => (
          <Link to="/support/$id" params={{ id: r.id }} className="block">
            <div className="flex items-center gap-2">
              <p className="num text-xs font-semibold">{r.id}</p>
              <StatusBadge value={r.priority} className="ml-auto" />
            </div>
            <p className="mt-1 truncate text-sm font-medium hover:underline">{r.subject}</p>
            <p className="truncate text-xs text-muted-foreground">{r.user}</p>
            <div className="mt-2 flex items-center gap-2">
              <StatusBadge value={r.status} />
              <span className="ml-auto text-xs text-muted-foreground">{r.assignee}</span>
            </div>
          </Link>
        )}
        rowAction={(r) => (
          <ActionMenu
            items={[
              {
                label: "Open ticket",
                node: (
                  <Link to="/support/$id" params={{ id: r.id }}>
                    Open ticket
                  </Link>
                ),
              },
              ...(r.status !== "resolved" && r.status !== "closed"
                ? [
                    {
                      label: "Mark resolved",
                      onSelect: async () => {
                        try {
                          await adminApi.updateSupportTicket(r.id, { status: "RESOLVED" });
                          setTicketsList((all) =>
                            all.map((t) => (t.id === r.id ? { ...t, status: "resolved" } : t)),
                          );
                          saved("Ticket resolved", r.id);
                        } catch (err: any) {
                          toast.error("Failed to resolve ticket", {
                            description: err?.response?.data?.detail || err?.message,
                          });
                        }
                      },
                    },
                  ]
                : []),
              ...(r.status !== "closed"
                ? [
                    {
                      label: "Close",
                      destructive: true,
                      separatorBefore: true,
                      onSelect: () => setClosing(r),
                    },
                  ]
                : []),
            ]}
          />
        )}
      />

      <ConfirmDialog
        open={Boolean(closing)}
        onOpenChange={(o) => !o && setClosing(null)}
        title={`Close ticket ${closing?.id ?? ""}?`}
        description="Closing archives this support thread and marks it complete."
        confirmLabel="Close ticket"
        destructive
        onConfirm={async () => {
          if (!closing) return;
          try {
            await adminApi.updateSupportTicket(closing.id, { status: "CLOSED" });
            setTicketsList((all) =>
              all.map((t) => (t.id === closing.id ? { ...t, status: "closed" } : t)),
            );
            saved("Ticket closed", closing.id);
          } catch (err: any) {
            toast.error("Failed to close ticket", {
              description: err?.response?.data?.detail || err?.message,
            });
            throw err;
          }
        }}
      />
    </div>
  );
}
