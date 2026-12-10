import { useState } from "react";
import { createFileRoute, Link, notFound, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, EyeOff, Lock, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/admin/StatusBadge";
import { UserAvatar } from "@/components/admin/UserAvatar";
import { ReasonDialog, saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { compact, money } from "@/data/mock";
import type { Requirement } from "@/data/types";
import { adminApi } from "@/lib/admin-api";

interface LoadedRequirement extends Requirement {
  brief: string;
  budgetMin: number;
  budgetMax: number;
  radiusKm: number | null;
  minFollowers: number | null;
  languages: string[];
  interested: Array<{
    id: string;
    name: string;
    avatar: string;
    city: string;
    followers: number;
    date: string;
  }>;
}

export const Route = createFileRoute("/requirements/$id")({
  loader: async ({ params }) => {
    try {
      const live = await adminApi.getRequirementDetail(params.id);
      if (live && live.id) {
        const budgetMax = (live.max_budget_cents || live.budget_max_cents || 0) / 100;
        const budgetMin = (live.min_budget_cents || live.budget_min_cents || 0) / 100;
        const rawInterested = Array.isArray(live.applications)
          ? live.applications
          : Array.isArray(live.proposals)
            ? live.proposals
            : Array.isArray(live.interested_creators)
              ? live.interested_creators
              : [];
        const interested = rawInterested.map((c: any) => ({
          id: String(c.creator_id || c.influencer_id || c.creator || c.id || ""),
          name: c.creator_name || c.influencer_name || c.name || "Creator",
          avatar: c.creator_photo || c.avatar || "",
          city: c.city || c.location || "—",
          followers: Number(c.followers || c.followers_count || 0),
          date: c.created_at ? new Date(c.created_at).toLocaleDateString() : c.date || "—",
        }));
        const languages = Array.isArray(live.languages)
          ? live.languages
              .map((l: any) => (typeof l === "string" ? l : l.name || l.code || ""))
              .filter(Boolean)
          : [];

        return {
          requirement: {
            id: String(live.id),
            title: live.title || "Requirement",
            business: live.business_name || "Partner Business",
            category: live.category_name || "General",
            status: (live.status || "OPEN").toLowerCase() as Requirement["status"],
            created: live.created_at ? new Date(live.created_at).toLocaleDateString() : "Recent",
            currency: live.currency || "INR",
            location: live.location_text || "Remote",
            budget: budgetMax,
            creatorsNeeded: live.creators_needed || 1,
            applications: live.applications_count || live.proposals_count || interested.length || 0,
            brief:
              live.description ||
              live.brief ||
              live.requirements_text ||
              "No requirement description provided.",
            budgetMin,
            budgetMax,
            radiusKm: typeof live.radius_km === "number" ? live.radius_km : null,
            minFollowers: typeof live.min_followers === "number" ? live.min_followers : null,
            languages,
            interested,
          } as LoadedRequirement,
        };
      }
      throw notFound();
    } catch (err: any) {
      console.error("Failed to load live requirement:", err);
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
          { title: "Requirement unavailable — SaaS Manager" },
          { name: "robots", content: "noindex" },
        ],
      };
    const title = `${loaderData.requirement.id} moderation — SaaS Manager`;
    const description = `Moderate “${loaderData.requirement.title}” posted by ${loaderData.requirement.business}.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  notFoundComponent: () => (
    <div className="panel flex flex-col items-center gap-3 p-8 text-center">
      <p className="text-sm font-semibold">Requirement not found</p>
      <Button asChild variant="outline" size="sm">
        <Link to="/requirements">Back to requirements</Link>
      </Button>
    </div>
  ),
  component: RequirementDetail,
});

function RequirementDetail() {
  const { requirement } = Route.useLoaderData();
  const navigate = useNavigate();
  const [status, setStatus] = useState<Requirement["status"]>(requirement.status);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);

  const act = async (s: Requirement["status"], label: string) => {
    setBusy(true);
    try {
      await adminApi.moderateRequirement(requirement.id, { status: s.toUpperCase() });
      setStatus(s);
      saved(label, requirement.title);
    } catch (err: any) {
      toast.error("Failed to update requirement", {
        description: err?.response?.data?.detail || err?.message,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/requirements"
        className="inline-flex w-fit items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" /> All requirements
      </Link>

      <div className="panel flex flex-col gap-3 p-4 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="num text-xs text-muted-foreground">{requirement.id}</p>
            <StatusBadge value={status} />
          </div>
          <h1 className="mt-1 text-xl font-bold tracking-tight">{requirement.title}</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {requirement.business} · {requirement.category} · posted {requirement.created}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
          <Button
            variant="outline"
            className="h-10"
            disabled={busy || status === "featured"}
            onClick={() => void act("featured", "Featured on marketplace")}
          >
            <Star className="size-4" /> Feature on Marketplace
          </Button>
          <Button
            variant="outline"
            className="h-10"
            disabled={busy || status === "hidden"}
            onClick={() => void act("hidden", "Hidden from feed")}
          >
            <EyeOff className="size-4" /> Hide from Feed
          </Button>
          <Button
            variant="outline"
            className="h-10"
            disabled={busy || status === "closed"}
            onClick={() => void act("closed", "Submissions closed")}
          >
            <Lock className="size-4" /> Close Submissions
          </Button>
          <Button
            variant="destructive"
            className="h-10"
            disabled={busy}
            onClick={() => setRemoving(true)}
          >
            <Trash2 className="size-4" /> Remove
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row">
        <section className="panel p-4 lg:flex-1">
          <h2 className="text-sm font-semibold">Business brief</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{requirement.brief}</p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [
                "Budget range",
                requirement.budgetMin > 0
                  ? `${money(requirement.budgetMin, requirement.currency)} – ${money(requirement.budgetMax, requirement.currency)}`
                  : money(requirement.budgetMax, requirement.currency),
              ],
              ["Creators needed", String(requirement.creatorsNeeded)],
              [
                "Location",
                requirement.radiusKm
                  ? `${requirement.location} · ${requirement.radiusKm} km`
                  : requirement.location,
              ],
              [
                "Min. followers",
                requirement.minFollowers != null ? compact(requirement.minFollowers) : "—",
              ],
            ].map(([k, v]) => (
              <div key={k} className="rounded-lg border border-border p-3">
                <p className="text-[11px] uppercase text-muted-foreground">{k}</p>
                <p className="num mt-0.5 text-sm font-semibold">{v}</p>
              </div>
            ))}
          </div>
          {requirement.languages.length > 0 && (
            <p className="mt-3 text-xs text-muted-foreground">
              Languages: {requirement.languages.join(", ")}
            </p>
          )}
        </section>

        <section className="panel overflow-hidden lg:w-96 lg:shrink-0">
          <div className="border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold">
              Interested creators ({requirement.interested.length})
            </h2>
          </div>
          {requirement.interested.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No creator applications submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-border/70">
              {requirement.interested.map((c, idx) =>
                c.id ? (
                  <Link
                    key={`${c.id}-${idx}`}
                    to="/influencers/$id"
                    params={{ id: c.id }}
                    className="flex min-h-[52px] items-center gap-3 px-4 py-2.5 hover:bg-muted/40"
                  >
                    <UserAvatar src={c.avatar} name={c.name} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{c.name}</p>
                      <p className="num text-xs text-muted-foreground">
                        {c.city} · {compact(c.followers)}
                      </p>
                    </div>
                    <span className="num text-xs text-muted-foreground">{c.date}</span>
                  </Link>
                ) : (
                  <div
                    key={`anon-${idx}`}
                    className="flex min-h-[52px] items-center gap-3 px-4 py-2.5"
                  >
                    <UserAvatar src={c.avatar} name={c.name} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{c.name}</p>
                      <p className="num text-xs text-muted-foreground">
                        {c.city} · {compact(c.followers)}
                      </p>
                    </div>
                    <span className="num text-xs text-muted-foreground">{c.date}</span>
                  </div>
                ),
              )}
            </div>
          )}
        </section>
      </div>

      <ReasonDialog
        open={removing}
        onOpenChange={setRemoving}
        title="Remove this requirement?"
        description="It disappears from the marketplace and the business is notified."
        confirmLabel="Remove requirement"
        destructive
        onConfirm={async (reason) => {
          setBusy(true);
          try {
            await adminApi.moderateRequirement(requirement.id, { status: "HIDDEN", reason });
            saved("Requirement removed", requirement.title);
            void navigate({ to: "/requirements" });
          } catch (err: any) {
            toast.error("Failed to remove requirement", {
              description: err?.response?.data?.detail || err?.message,
            });
            throw err;
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
