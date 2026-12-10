import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Copy, Info, Loader2, TriangleAlert } from "lucide-react";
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
import type { DomainRecord } from "@/data/types";
import { adminApi } from "@/lib/admin-api";

export const Route = createFileRoute("/domains")({
  head: () => ({
    meta: [
      { title: "Domain Management — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "Track custom domains, DNS verification and SSL for creator websites.",
      },
      { property: "og:title", content: "Domain Management — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Track custom domains, DNS verification and SSL for creator websites.",
      },
    ],
  }),
  component: DomainsPage,
});

interface DnsProbeRecord {
  type: string;
  host: string;
  expected: string;
  detected: string;
  status: string;
}

function DomainsPage() {
  const [domainList, setDomainList] = useState<DomainRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [instructions, setInstructions] = useState<DomainRecord | null>(null);
  const [diagnosing, setDiagnosing] = useState<DomainRecord | null>(null);
  const [disconnectInfo, setDisconnectInfo] = useState<DomainRecord | null>(null);

  const loadDomains = useCallback(() => {
    setLoading(true);
    setError(null);
    adminApi
      .getDomains()
      .then((res: any) => {
        const list = res?.results || (Array.isArray(res) ? res : []);
        const mapped: DomainRecord[] = list.map((d: any) => ({
          id: String(d.id),
          creator: d.creator_name || d.creator || "—",
          domain: d.domain || d.custom_domain || "",
          type: (d.domain_type || d.type || "custom").toLowerCase() as DomainRecord["type"],
          verification: (
            d.verification_status ||
            d.verification ||
            d.status ||
            "pending"
          ).toLowerCase() as DomainRecord["verification"],
          ssl: (d.ssl_status || d.ssl || "pending").toLowerCase() as DomainRecord["ssl"],
          websiteStatus: (
            d.website_status || "published"
          ).toLowerCase() as DomainRecord["websiteStatus"],
          created: d.created_at ? new Date(d.created_at).toLocaleDateString() : "—",
          dnsTxtToken: d.dns_txt_token || "",
        }));
        setDomainList(mapped);
      })
      .catch((err: any) => {
        const msg = err?.response?.data?.detail || err?.message || "Failed to load domains";
        setError(msg);
        toast.error("Failed to load domains", { description: msg });
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadDomains();
  }, [loadDomains]);

  const copyInstructions = async (d: DomainRecord) => {
    const txtToken = d.dnsTxtToken || `verify=${d.id.toLowerCase()}`;
    const text = [
      `DNS Records for ${d.domain}:`,
      `A     | @            | 76.76.21.21`,
      `CNAME | www          | sites.influencers.com`,
      `TXT   | _influencers | ${txtToken}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("DNS instructions copied", { description: d.domain });
    } catch {
      toast.error("Could not access clipboard");
    }
  };

  const columns: Column<DomainRecord>[] = [
    {
      key: "creator",
      header: "Creator",
      cell: (r) => <span className="text-sm font-medium">{r.creator}</span>,
    },
    {
      key: "domain",
      header: "Domain",
      cell: (r) => <span className="num text-xs text-primary">{r.domain}</span>,
    },
    {
      key: "type",
      header: "Type",
      cell: (r) => <span className="text-xs capitalize">{r.type}</span>,
    },
    {
      key: "verification",
      header: "Verification",
      cell: (r) => <StatusBadge value={r.verification} />,
    },
    { key: "ssl", header: "SSL", cell: (r) => <StatusBadge value={r.ssl} /> },
    { key: "website", header: "Website", cell: (r) => <StatusBadge value={r.websiteStatus} /> },
    {
      key: "created",
      header: "Created",
      secondary: true,
      cell: (r) => <span className="num text-xs text-muted-foreground">{r.created}</span>,
    },
  ];

  const filters: FilterDef<DomainRecord>[] = [
    {
      key: "verification",
      label: "Verification",
      options: ["verified", "pending", "failed"],
      match: (r, v) => r.verification === v,
    },
    {
      key: "ssl",
      label: "SSL",
      options: ["active", "pending", "failed"],
      match: (r, v) => r.ssl === v,
    },
    { key: "type", label: "Type", options: ["custom", "subdomain"], match: (r, v) => r.type === v },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Domains"
        description="Custom domains and subdomains connected to creator websites."
      />

      <DataTable
        rows={domainList}
        columns={columns}
        filters={filters}
        loading={loading}
        error={error}
        onRetry={loadDomains}
        getId={(r) => r.id}
        searchPlaceholder="Search domain or creator…"
        search={(r, t) =>
          r.domain.toLowerCase().includes(t) || r.creator.toLowerCase().includes(t)
        }
        mobileCard={(r) => (
          <>
            <p className="num truncate text-sm font-semibold text-primary">{r.domain}</p>
            <p className="truncate text-xs text-muted-foreground">{r.creator}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <StatusBadge value={r.verification} />
              <StatusBadge value={r.ssl} />
              <span className="ml-auto text-xs capitalize text-muted-foreground">{r.type}</span>
            </div>
          </>
        )}
        rowAction={(r) => (
          <ActionMenu
            items={[
              { label: "Verify DNS", onSelect: () => setDiagnosing(r) },
              { label: "View instructions", onSelect: () => setInstructions(r) },
              {
                label: "Disconnect info",
                onSelect: () => setDisconnectInfo(r),
                separatorBefore: true,
              },
            ]}
          />
        )}
      />

      <Dialog open={Boolean(instructions)} onOpenChange={(o) => !o && setInstructions(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>DNS instructions</DialogTitle>
            <DialogDescription>
              Required DNS records at the registrar for {instructions?.domain}.
            </DialogDescription>
          </DialogHeader>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="num w-full min-w-[420px] text-xs">
              <thead className="bg-muted/60 text-left text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Host</th>
                  <th className="px-3 py-2">Value</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-border">
                  <td className="px-3 py-2">A</td>
                  <td className="px-3 py-2">@</td>
                  <td className="px-3 py-2">76.76.21.21</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-3 py-2">CNAME</td>
                  <td className="px-3 py-2">www</td>
                  <td className="px-3 py-2">sites.influencers.com</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-3 py-2">TXT</td>
                  <td className="px-3 py-2">_influencers</td>
                  <td className="px-3 py-2">
                    {instructions?.dnsTxtToken || `verify=${instructions?.id.toLowerCase()}`}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setInstructions(null)}>
              Close
            </Button>
            <Button onClick={() => instructions && void copyInstructions(instructions)}>
              <Copy className="size-4" /> Copy DNS instructions
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DnsDiagnostics
        domain={diagnosing}
        onClose={() => setDiagnosing(null)}
        onVerified={(id, verification, ssl) => {
          setDomainList((prev) =>
            prev.map((d) =>
              d.id === id
                ? {
                    ...d,
                    verification: verification.toLowerCase() as DomainRecord["verification"],
                    ssl: ssl.toLowerCase() as DomainRecord["ssl"],
                  }
                : d,
            ),
          );
        }}
      />

      <Dialog open={Boolean(disconnectInfo)} onOpenChange={(o) => !o && setDisconnectInfo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Info className="size-4 text-muted-foreground" /> Disconnect {disconnectInfo?.domain}
            </DialogTitle>
            <DialogDescription>
              Direct domain disconnection is not supported from the admin console. The creator can
              update or disconnect their custom domain from their Creator Hub website settings.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDisconnectInfo(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DnsDiagnostics({
  domain,
  onClose,
  onVerified,
}: {
  domain: DomainRecord | null;
  onClose: () => void;
  onVerified: (id: string, verification: string, ssl: string) => void;
}) {
  const [checking, setChecking] = useState(false);
  const [records, setRecords] = useState<DnsProbeRecord[]>([]);
  const [errorMsg, setErrorMsg] = useState("");
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (!domain) return;
    let active = true;
    setChecking(true);
    setErrorMsg("");

    adminApi
      .verifyDomainDns(domain.id)
      .then((res: any) => {
        if (!active) return;
        const list: DnsProbeRecord[] = Array.isArray(res?.dns_records) ? res.dns_records : [];
        setRecords(list);
        if (res?.verification_status || res?.ssl_status) {
          onVerified(
            domain.id,
            res.verification_status || domain.verification,
            res.ssl_status || domain.ssl,
          );
        }
      })
      .catch((err: any) => {
        if (!active) return;
        setErrorMsg(
          err?.response?.data?.detail || err?.message || "Failed to execute live DNS check.",
        );
        setRecords([]);
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [domain, run]);

  const allOk = records.length > 0 && records.every((r) => r.status === "matched");

  return (
    <Dialog open={Boolean(domain)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>DNS diagnostics</DialogTitle>
          <DialogDescription>Live DNS lookup for {domain?.domain}.</DialogDescription>
        </DialogHeader>

        {errorMsg && (
          <div className="rounded-md bg-destructive/10 p-3 text-xs text-destructive">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {checking ? (
            <div className="flex items-center gap-2 rounded-lg border border-border p-4 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Running live DNS probe...
            </div>
          ) : records.length === 0 && !errorMsg ? (
            <div className="rounded-lg border border-border p-4 text-center text-sm text-muted-foreground">
              No DNS records were returned for this domain.
            </div>
          ) : (
            records.map((r) => {
              const ok = r.status === "matched";
              return (
                <div
                  key={`${r.type}-${r.host}`}
                  className="flex items-start gap-3 rounded-lg border border-border p-3"
                >
                  {ok ? (
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
                  ) : (
                    <TriangleAlert className="mt-0.5 size-5 shrink-0 text-destructive" />
                  )}
                  <div className="num min-w-0 flex-1 text-xs">
                    <p className="text-sm font-semibold">
                      {r.type} <span className="font-normal text-muted-foreground">{r.host}</span>
                    </p>
                    <p className="truncate text-muted-foreground">Expected: {r.expected}</p>
                    <p className={ok ? "truncate text-success" : "truncate text-destructive"}>
                      Found: {r.detected}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {!checking && !errorMsg && records.length > 0 && (
          <p
            className={
              allOk ? "text-sm font-medium text-success" : "text-sm font-medium text-destructive"
            }
          >
            {allOk
              ? "All records resolve correctly. SSL is active."
              : "Some records are missing or mismatched. Share the DNS instructions with the creator."}
          </p>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" className="h-10" onClick={onClose}>
            Close
          </Button>
          <Button className="h-10" disabled={checking} onClick={() => setRun((n) => n + 1)}>
            Re-run check
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
