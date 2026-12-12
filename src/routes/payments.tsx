import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowDownRight, CheckCircle2, Clock, Download, ExternalLink } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { DataTable, type Column, type FilterDef } from "@/components/admin/DataTable";
import { StatCard } from "@/components/admin/StatCard";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ActionMenu } from "@/components/admin/ActionMenu";
import { ReasonDialog, saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { money } from "@/data/mock";
import type { Payment } from "@/data/types";
import { adminApi } from "@/lib/admin-api";
import { exportToCsv } from "@/lib/csv-export";

export const Route = createFileRoute("/payments")({
  head: () => ({
    meta: [
      { title: "Payments — Influencers.com SaaS Manager" },
      {
        name: "description",
        content:
          "Every transaction on the platform: subscriptions, campaigns, services and refunds.",
      },
      { property: "og:title", content: "Payments — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Every transaction: subscriptions, campaigns, services and refunds.",
      },
    ],
  }),
  component: PaymentsPage,
});

type PaymentRow = Payment & { dateAt: string };

function formatCurrencyTotals(items: PaymentRow[]): string {
  if (items.length === 0) return money(0);
  const totals = new Map<string, number>();
  for (const p of items) {
    const cur = p.currency || "INR";
    totals.set(cur, (totals.get(cur) ?? 0) + p.amount);
  }
  return Array.from(totals.entries())
    .map(([cur, amt]) => money(amt, cur))
    .join(" + ");
}

function PaymentsPage() {
  const [paymentsList, setPaymentsList] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PaymentRow | null>(null);
  const [refunding, setRefunding] = useState<PaymentRow | null>(null);

  const loadPayments = useCallback(() => {
    setLoading(true);
    setError(null);
    adminApi
      .getPayments()
      .then((res: any) => {
        const list = res?.results || (Array.isArray(res) ? res : []);
        const mapped: PaymentRow[] = list.map((p: any) => ({
          id: String(p.id),
          user: p.user_email || p.customer_name || p.user || "User",
          type: (p.payment_type ||
            p.transaction_type ||
            p.type ||
            "Subscription") as Payment["type"],
          amount: (p.amount_cents || 0) / 100,
          currency: p.currency || "INR",
          status: (p.status || "paid").toLowerCase() as Payment["status"],
          method: p.method || p.payment_method || "—",
          gatewayReference: p.gateway_reference || "",
          receiptUrl: p.receipt_url || "",
          refundedAmount: p.refunded_amount_cents ? p.refunded_amount_cents / 100 : undefined,
          refundReason: p.refund_reason || "",
          date: p.created_at ? new Date(p.created_at).toLocaleDateString() : "—",
          dateAt: p.created_at || "",
        }));
        setPaymentsList(mapped);
      })
      .catch((err: any) => {
        const msg = err?.response?.data?.detail || err?.message || "Failed to load payments";
        setError(msg);
        toast.error("Failed to load payments", { description: msg });
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const paid = paymentsList.filter((p) => p.status === "paid");
  const pending = paymentsList.filter((p) => p.status === "pending");
  const refunded = paymentsList.filter((p) => p.status === "refunded");

  const columns: Column<PaymentRow>[] = [
    {
      key: "id",
      header: "Transaction",
      cell: (r) => <span className="num text-xs font-semibold">{r.id}</span>,
    },
    {
      key: "user",
      header: "User / business",
      cell: (r) => <span className="text-sm">{r.user}</span>,
    },
    { key: "type", header: "Type", cell: (r) => <span className="text-xs">{r.type}</span> },
    {
      key: "amount",
      header: "Amount",
      cell: (r) => <span className="num text-sm font-semibold">{money(r.amount, r.currency)}</span>,
    },
    { key: "status", header: "Status", cell: (r) => <StatusBadge value={r.status} /> },
    {
      key: "method",
      header: "Method",
      secondary: true,
      cell: (r) => <span className="text-xs">{r.method}</span>,
    },
    {
      key: "date",
      header: "Date",
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.date}</span>,
    },
  ];

  const filters: FilterDef<PaymentRow>[] = [
    {
      key: "status",
      label: "Status",
      options: ["paid", "pending", "failed", "refunded"],
      match: (r, v) => r.status === v,
    },
    {
      key: "type",
      label: "Type",
      options: ["Subscription", "Campaign", "Service", "Domain"],
      match: (r, v) => r.type.toLowerCase().includes(v.toLowerCase()),
    },
    {
      key: "method",
      label: "Method",
      options: ["UPI", "Card", "Netbanking", "Wallet"],
      match: (r, v) => r.method.toLowerCase() === v.toLowerCase(),
    },
    {
      key: "date",
      label: "Date",
      options: ["Last 30 days", "Last 90 days", "Older"],
      match: (r, v) => {
        const ts = new Date(r.dateAt || r.date).getTime();
        if (Number.isNaN(ts)) return false;
        const days = (Date.now() - ts) / 86400000;
        return v === "Last 30 days" ? days <= 30 : v === "Last 90 days" ? days <= 90 : days > 90;
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Payments"
        description="All money movement across subscriptions, campaigns and services."
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              exportToCsv(
                "payments.csv",
                [
                  { header: "ID", accessor: (p) => p.id },
                  { header: "User", accessor: (p) => p.user },
                  { header: "Amount", accessor: (p) => p.amount },
                  { header: "Currency", accessor: (p) => p.currency },
                  { header: "Status", accessor: (p) => p.status },
                  { header: "Method", accessor: (p) => p.method },
                  { header: "Date", accessor: (p) => p.date },
                ],
                paymentsList,
              )
            }
          >
            <Download className="size-4" /> Export
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          loading={loading}
          label="Collected"
          value={formatCurrencyTotals(paid)}
          icon={CheckCircle2}
        />
        <StatCard
          loading={loading}
          label="Pending"
          value={formatCurrencyTotals(pending)}
          icon={Clock}
        />
        <StatCard
          loading={loading}
          label="Refunded"
          value={formatCurrencyTotals(refunded)}
          icon={ArrowDownRight}
        />
        <StatCard
          loading={loading}
          label="Transactions"
          value={String(paymentsList.length)}
          icon={CheckCircle2}
        />
      </div>

      <DataTable
        rows={paymentsList}
        columns={columns}
        filters={filters}
        loading={loading}
        error={error}
        onRetry={loadPayments}
        getId={(r) => r.id}
        searchPlaceholder="Search transaction or user…"
        search={(r, t) => r.id.toLowerCase().includes(t) || r.user.toLowerCase().includes(t)}
        mobileCard={(r) => (
          <>
            <div className="flex items-center gap-2">
              <p className="num text-sm font-semibold">{r.id}</p>
              <StatusBadge value={r.status} className="ml-auto" />
            </div>
            <p className="mt-1 truncate text-xs text-muted-foreground">{r.user}</p>
            <p className="num mt-1 text-sm font-bold">
              {money(r.amount, r.currency)}{" "}
              <span className="text-xs font-normal text-muted-foreground">
                · {r.type} · {r.method}
              </span>
            </p>
          </>
        )}
        rowAction={(r) => (
          <ActionMenu
            items={[
              { label: "View receipt", onSelect: () => setReceipt(r) },
              ...(r.status !== "refunded" && r.status !== "failed"
                ? [
                    {
                      label: "Refund",
                      destructive: true,
                      separatorBefore: true,
                      onSelect: () => setRefunding(r),
                    },
                  ]
                : []),
            ]}
          />
        )}
      />

      <ReasonDialog
        open={Boolean(refunding)}
        onOpenChange={(o) => !o && setRefunding(null)}
        title={`Refund ${refunding ? money(refunding.amount, refunding.currency) : ""}?`}
        description={`Issue a full refund for transaction ${refunding?.id ?? ""} (${refunding?.user ?? ""}).`}
        confirmLabel="Issue refund"
        destructive
        onConfirm={async (reason) => {
          if (!refunding) return;
          try {
            await adminApi.refundPayment(refunding.id, {
              refund_amount_cents: Math.round(refunding.amount * 100),
              reason,
            });
            setPaymentsList((all) =>
              all.map((p) =>
                p.id === refunding.id
                  ? {
                      ...p,
                      status: "refunded",
                      refundedAmount: refunding.amount,
                      refundReason: reason,
                    }
                  : p,
              ),
            );
            saved("Refund initiated", refunding.id);
          } catch (err: any) {
            toast.error("Failed to initiate refund", {
              description: err?.response?.data?.detail || err?.message,
            });
            throw err;
          }
        }}
      />

      <Dialog open={Boolean(receipt)} onOpenChange={(o) => !o && setReceipt(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Payment receipt</DialogTitle>
            <DialogDescription className="num">{receipt?.id}</DialogDescription>
          </DialogHeader>
          {receipt && (
            <dl className="divide-y divide-border/70 text-sm">
              {[
                ["Account", receipt.user],
                ["Type", receipt.type],
                ["Amount", `${money(receipt.amount, receipt.currency)} (${receipt.currency})`],
                ["Status", receipt.status],
                ["Method", receipt.method],
                ["Gateway reference", receipt.gatewayReference || "—"],
                ["Date", receipt.date],
                ...(receipt.refundedAmount !== undefined
                  ? [["Refunded", money(receipt.refundedAmount, receipt.currency)]]
                  : []),
                ...(receipt.refundReason ? [["Refund reason", receipt.refundReason]] : []),
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2">
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="num min-w-0 break-all text-right font-medium capitalize">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          <DialogFooter className="gap-2">
            {receipt?.receiptUrl && (
              <Button variant="outline" asChild>
                <a href={receipt.receiptUrl} target="_blank" rel="noopener noreferrer">
                  Open gateway receipt <ExternalLink className="size-3.5" />
                </a>
              </Button>
            )}
            <Button onClick={() => setReceipt(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
