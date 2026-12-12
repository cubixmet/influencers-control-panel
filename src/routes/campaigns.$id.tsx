import { useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, Calendar, Lock, Target, Users } from "lucide-react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/admin/StatusBadge";
import { UserAvatar } from "@/components/admin/UserAvatar";
import { ConfirmDialog, saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { money } from "@/data/mock";
import type { Campaign, CampaignBid } from "@/data/types";
import { adminApi } from "@/lib/admin-api";

const STATUSES: Campaign["status"][] = [
  "draft",
  "published",
  "applications",
  "shortlisted",
  "active",
  "content submitted",
  "completed",
  "cancelled",
];

interface LoadedCampaign extends Campaign {
  objective: string;
  targetAudience: string;
  deliverables: string[];
  escrow: string;
  bids: Array<CampaignBid & { date?: string }>;
}

export const Route = createFileRoute("/campaigns/$id")({
  loader: async ({ params }) => {
    try {
      const live = await adminApi.getCampaignDetail(params.id);
      if (live && live.id) {
        const deliverablesRaw = String(live.deliverables_spec || live.deliverables || "").trim();
        const deliverables = deliverablesRaw
          ? deliverablesRaw
              .split(/\n|;/)
              .map((s: string) => s.trim())
              .filter(Boolean)
          : [];
        const bids = Array.isArray(live.bids)
          ? live.bids.map((b: any) => ({
              id: String(b.id),
              influencerId: String(b.creator || b.influencerId || ""),
              name: b.creator_name || b.name || "Creator",
              avatar: b.creator_photo || b.avatar || "",
              category: b.category || "—",
              followers: b.followers || 0,
              fee: b.fee ?? Math.round((b.proposed_fee_cents || 0) / 100),
              currency: b.currency || live.currency || "INR",
              pitch: b.pitch || b.pitch_text || "",
              match: b.match || 0,
              status: (b.status || "pending").toLowerCase() as CampaignBid["status"],
              date: b.date || "",
            }))
          : [];

        const mapped: LoadedCampaign = {
          id: String(live.id),
          title: live.title || "Campaign",
          businessId: String(live.business_id || live.businessId || ""),
          business: live.business_name || live.business || "Business",
          category: live.category_name || live.category || "General",
          budget: live.budget ?? Math.round((live.total_budget_cents || 0) / 100),
          creators: live.creators ?? live.creators_needed ?? 0,
          applications: live.applications_count ?? bids.length,
          status: (live.status || "draft").toLowerCase().replace(/_/g, " ") as Campaign["status"],
          created: live.created_at ? new Date(live.created_at).toLocaleDateString() : "—",
          deadline: live.deadline || "—",
          location: live.location_text || live.location || "—",
          currency: live.currency || "INR",
          objective: live.objective || "Not specified.",
          targetAudience: live.target_audience || "Not specified.",
          deliverables,
          escrow: String(live.escrow_status || "not funded")
            .toLowerCase()
            .replace(/_/g, " "),
          bids,
        };
        return { campaign: mapped };
      }
      throw notFound();
    } catch (err: any) {
      console.error("Failed to load live campaign:", err);
      if (err?.response?.status === 404 || err?.isNotFound) {
        throw notFound();
      }
      throw err;
    }
  },
  head: ({ loaderData }) => {
    if (!loaderData)
      return {
        meta: [
          { title: "Campaign unavailable — SaaS Manager" },
          { name: "robots", content: "noindex" },
        ],
      };
    const title = `${loaderData.campaign.title} — Campaign detail`;
    const description = `Brief, escrow and creator bids for ${loaderData.campaign.title} by ${loaderData.campaign.business}.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  notFoundComponent: CampaignNotFound,
  component: CampaignDetail,
});

function CampaignNotFound() {
  return (
    <div className="panel p-8 text-center">
      <p className="text-sm font-semibold">Campaign not found</p>
      <Button asChild variant="outline" size="sm" className="mt-3">
        <Link to="/campaigns">Back to campaigns</Link>
      </Button>
    </div>
  );
}

function CampaignDetail() {
  const { campaign } = Route.useLoaderData();
  const [status, setStatus] = useState<Campaign["status"]>(campaign.status);
  const [savingStatus, setSavingStatus] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const bids = campaign.bids;

  const applyStatusChange = async (nextStatus: Campaign["status"]) => {
    const prevStatus = status;
    setStatus(nextStatus);
    setSavingStatus(true);
    try {
      await adminApi.moderateCampaign(campaign.id, {
        status: nextStatus.toUpperCase().replace(/ /g, "_"),
      });
      saved("Campaign status changed", nextStatus);
    } catch (err: any) {
      setStatus(prevStatus);
      toast.error("Failed to update campaign status", {
        description: err?.response?.data?.detail || err?.message,
      });
      throw err;
    } finally {
      setSavingStatus(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/campaigns"
        className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> All campaigns
      </Link>

      <div className="panel flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <p className="num text-xs text-muted-foreground">{campaign.id}</p>
          <h1 className="text-xl font-bold tracking-tight">{campaign.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            {campaign.businessId ? (
              <Link
                to="/businesses/$id"
                params={{ id: campaign.businessId }}
                className="font-medium text-primary hover:underline"
              >
                {campaign.business}
              </Link>
            ) : (
              <span className="font-medium text-foreground">{campaign.business}</span>
            )}
            <span className="rounded-full border border-border bg-muted px-2 py-0.5 font-semibold">
              {campaign.category}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-primary/20 bg-accent px-2 py-0.5 font-semibold capitalize text-accent-foreground">
              <Lock className="size-3" /> {campaign.escrow} ·{" "}
              {money(campaign.budget, campaign.currency)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Status</span>
          <Select
            value={status}
            disabled={savingStatus}
            onValueChange={(v) => {
              const nextStatus = v as Campaign["status"];
              if (nextStatus === "cancelled" && status !== "cancelled") {
                setConfirmCancel(true);
                return;
              }
              void applyStatusChange(nextStatus);
            }}
          >
            <SelectTrigger aria-label="Campaign status" className="h-10 w-full capitalize sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s} className="capitalize">
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row">
        <section className="panel p-4 lg:w-80 lg:shrink-0">
          <h2 className="text-sm font-semibold">Campaign brief</h2>
          <dl className="mt-3 flex flex-col gap-3 text-sm">
            <div className="flex gap-2">
              <Target className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div>
                <dt className="text-xs text-muted-foreground">Objective</dt>
                <dd className="font-medium">{campaign.objective}</dd>
              </div>
            </div>
            <div className="flex gap-2">
              <Users className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div>
                <dt className="text-xs text-muted-foreground">Target audience</dt>
                <dd className="font-medium">{campaign.targetAudience}</dd>
              </div>
            </div>
            <div className="flex gap-2">
              <Calendar className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div>
                <dt className="text-xs text-muted-foreground">Deadline</dt>
                <dd className="num font-medium">{campaign.deadline}</dd>
              </div>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Deliverables</dt>
              <dd>
                {campaign.deliverables.length === 0 ? (
                  <p className="mt-1 text-sm text-muted-foreground">No deliverables listed.</p>
                ) : (
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                    {campaign.deliverables.map((d) => (
                      <li key={d}>{d}</li>
                    ))}
                  </ul>
                )}
              </dd>
            </div>
          </dl>
        </section>

        <section id="bids" className="panel min-w-0 flex-1 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold">Creator applications &amp; bids</h2>
            <span className="num text-xs text-muted-foreground">
              {bids.filter((b) => b.status === "accepted").length} accepted · {bids.length} total
            </span>
          </div>
          {bids.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No creator bids submitted for this campaign yet.
            </div>
          ) : (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[700px] text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/50 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                      {["Influencer", "Proposed fee", "Pitch", "Submitted", "Status"].map((h) => (
                        <th key={h} className="px-3 py-2.5 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bids.map((b) => (
                      <tr
                        key={b.id}
                        className="group border-b border-border/70 last:border-0 hover:bg-muted/40"
                      >
                        <td className="px-3 py-2.5">
                          {b.influencerId ? (
                            <Link
                              to="/influencers/$id"
                              params={{ id: b.influencerId }}
                              className="flex items-center gap-2"
                            >
                              <UserAvatar src={b.avatar} name={b.name} size={30} />
                              <span className="truncate font-medium hover:underline">{b.name}</span>
                            </Link>
                          ) : (
                            <div className="flex items-center gap-2">
                              <UserAvatar src={b.avatar} name={b.name} size={30} />
                              <span className="truncate font-medium">{b.name}</span>
                            </div>
                          )}
                        </td>
                        <td className="num px-3 py-2.5 font-semibold">
                          {money(b.fee, b.currency)}
                        </td>
                        <td className="max-w-[20rem] px-3 py-2.5 text-xs text-muted-foreground">
                          <p className="line-clamp-2">{b.pitch || "—"}</p>
                        </td>
                        <td className="num px-3 py-2.5 text-xs text-muted-foreground">
                          {b.date || "—"}
                        </td>
                        <td className="px-3 py-2.5">
                          <StatusBadge value={b.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-2 p-3 md:hidden">
                {bids.map((b) => (
                  <div key={b.id} className="rounded-lg border border-border p-3">
                    <div className="flex items-center gap-2.5">
                      <UserAvatar src={b.avatar} name={b.name} size={36} />
                      <div className="min-w-0 flex-1">
                        {b.influencerId ? (
                          <Link
                            to="/influencers/$id"
                            params={{ id: b.influencerId }}
                            className="block truncate text-sm font-semibold hover:underline"
                          >
                            {b.name}
                          </Link>
                        ) : (
                          <p className="truncate text-sm font-semibold">{b.name}</p>
                        )}
                        <p className="num text-xs text-muted-foreground">{b.date || "—"}</p>
                      </div>
                      <StatusBadge value={b.status} />
                    </div>
                    <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{b.pitch}</p>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="num text-sm font-bold">{money(b.fee, b.currency)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title={`Cancel "${campaign.title}"?`}
        description="Cancelling stops creator applications and marks this campaign as cancelled."
        confirmLabel="Cancel campaign"
        destructive
        onConfirm={() => applyStatusChange("cancelled")}
      />
    </div>
  );
}
