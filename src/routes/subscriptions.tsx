import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertCircle, Check, CreditCard, Plus, Users, Wallet } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { money } from "@/data/mock";
import type { Plan } from "@/data/types";
import { adminApi } from "@/lib/admin-api";

export const Route = createFileRoute("/subscriptions")({
  head: () => ({
    meta: [
      { title: "Subscriptions — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "Create and tune the influencer and business subscription plans.",
      },
      { property: "og:title", content: "Subscriptions — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Create and tune influencer and business subscription plans.",
      },
    ],
  }),
  component: SubscriptionsPage,
});

function mapPlanFromApi(p: any): Plan {
  const audienceStr = String(p.audience || p.account_type || "").toUpperCase();
  const isInfluencer =
    audienceStr === "INFLUENCER" ||
    (audienceStr !== "BUSINESS" &&
      (p.name?.toLowerCase().includes("creator") || p.name?.toLowerCase().includes("influencer")));

  const features = Array.isArray(p.features_list)
    ? p.features_list.map(String)
    : Array.isArray(p.features)
      ? p.features.map(String)
      : [];

  return {
    id: String(p.id),
    name: p.name,
    audience: isInfluencer ? "Influencer" : "Business",
    price: (p.price_cents || 0) / 100,
    status: (p.is_active === false
      ? "inactive"
      : (p.status || "active").toLowerCase()) as Plan["status"],
    features,
    activeUsers: p.active_subscriptions_count || p.activeUsers || 0,
    monthlyRevenue: ((p.price_cents || 0) * (p.active_subscriptions_count || 0)) / 100,
  };
}

function PlanGrid({
  items,
  loading,
  onToggle,
  onEdit,
}: {
  items: Plan[];
  loading: boolean;
  onToggle: (id: string) => void;
  onEdit: (p: Plan) => void;
}) {
  if (loading) {
    return (
      <div className="grid gap-3 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={`psk-${i}`} className="panel space-y-3 p-4">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-20 w-full" />
          </div>
        ))}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="panel col-span-3 p-8 text-center text-sm text-muted-foreground">
        No plans configured yet.
      </div>
    );
  }
  return (
    <div className="grid gap-3 lg:grid-cols-3">
      {items.map((p) => (
        <div key={p.id} className="panel flex flex-col p-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold">{p.name}</p>
              <p className="num mt-0.5 text-2xl font-bold">
                {p.price === 0 ? "Free" : money(p.price)}
                {p.price > 0 && (
                  <span className="text-sm font-medium text-muted-foreground">/mo</span>
                )}
              </p>
            </div>
            <StatusBadge value={p.status} />
          </div>

          <ul className="mt-3 flex flex-1 flex-col gap-1.5">
            {(p.features || []).map((f) => (
              <li key={f} className="flex items-start gap-2 text-xs">
                <Check className="mt-0.5 size-3.5 shrink-0 text-success" />
                {f}
              </li>
            ))}
          </ul>

          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-3">
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">Active users</p>
              <p className="num text-sm font-bold">{p.activeUsers.toLocaleString("en-IN")}</p>
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase text-muted-foreground">Monthly revenue</p>
              <p className="num text-sm font-bold">{money(p.monthlyRevenue)}</p>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between">
            <Button variant="outline" size="sm" onClick={() => onEdit(p)}>
              Edit plan
            </Button>
            <Switch
              checked={p.status === "active"}
              onCheckedChange={() => onToggle(p.id)}
              aria-label={`Enable ${p.name}`}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function SubscriptionsPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [creatingOpen, setCreatingOpen] = useState(false);

  // Controlled Edit modal fields
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("0");
  const [editFeatures, setEditFeatures] = useState("");
  const [editSaving, setEditSaving] = useState(false);

  // Controlled Add modal fields
  const [newName, setNewName] = useState("");
  const [newAudience, setNewAudience] = useState<"Influencer" | "Business">("Influencer");
  const [newPrice, setNewPrice] = useState("1999");
  const [newFeatures, setNewFeatures] = useState("");
  const [createSaving, setCreateSaving] = useState(false);

  const openEditor = (p: Plan) => {
    setEditing(p);
    setEditName(p.name);
    setEditPrice(String(p.price));
    setEditFeatures((p.features || []).join("\n"));
  };

  const loadPlans = useCallback(() => {
    setLoading(true);
    setError(null);
    adminApi
      .getBillingPlans()
      .then((res: any) => {
        const list = res?.results || (Array.isArray(res) ? res : []);
        setPlans(list.map(mapPlanFromApi));
      })
      .catch((err: any) => {
        const msg =
          err?.response?.data?.detail || err?.message || "Failed to load subscription plans";
        setError(msg);
        toast.error("Failed to load subscription plans", { description: msg });
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const toggle = async (id: string) => {
    const target = plans.find((p) => p.id === id);
    if (!target) return;
    const nextStatus: Plan["status"] = target.status === "active" ? "inactive" : "active";
    setPlans((s) => s.map((p) => (p.id === id ? { ...p, status: nextStatus } : p)));
    try {
      await adminApi.updateBillingPlan(id, { is_active: nextStatus === "active" });
      saved("Plan status updated", `${target.name} is now ${nextStatus}`);
    } catch (err: any) {
      setPlans((s) => s.map((p) => (p.id === id ? { ...p, status: target.status } : p)));
      toast.error("Failed to update plan status", {
        description: err?.response?.data?.detail || err?.message,
      });
    }
  };

  const mrr = plans.reduce((a, p) => a + p.monthlyRevenue, 0);
  const paidUsers = plans.filter((p) => p.price > 0).reduce((a, p) => a + p.activeUsers, 0);
  const editPriceErr =
    editPrice.trim() === "" || Number.isNaN(Number(editPrice)) || Number(editPrice) < 0
      ? "Enter a valid non-negative price"
      : null;
  const newPriceErr =
    newPrice.trim() === "" || Number.isNaN(Number(newPrice)) || Number(newPrice) < 0
      ? "Enter a valid non-negative price"
      : null;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Subscriptions"
        description="Plans, limits and revenue for creators and businesses."
        actions={
          <Button size="sm" onClick={() => setCreatingOpen(true)}>
            <Plus className="size-4" /> Add plan
          </Button>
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
          <Button variant="outline" size="sm" onClick={loadPlans}>
            Retry
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard loading={loading} label="MRR" value={money(mrr)} icon={Wallet} />
        <StatCard
          loading={loading}
          label="Paid accounts"
          value={paidUsers.toLocaleString("en-IN")}
          icon={Users}
        />
        <StatCard
          loading={loading}
          label="Plans live"
          value={String(plans.filter((p) => p.status === "active").length)}
          icon={CreditCard}
        />
        <StatCard
          loading={loading}
          label="ARPU"
          value={money(Math.round(mrr / Math.max(1, paidUsers)))}
          icon={Wallet}
        />
      </div>

      <Tabs defaultValue="Influencer">
        <TabsList>
          <TabsTrigger value="Influencer">Influencer plans</TabsTrigger>
          <TabsTrigger value="Business">Business plans</TabsTrigger>
        </TabsList>
        <TabsContent value="Influencer" className="mt-3">
          <PlanGrid
            loading={loading}
            items={plans.filter((p) => p.audience === "Influencer")}
            onToggle={(id) => void toggle(id)}
            onEdit={openEditor}
          />
        </TabsContent>
        <TabsContent value="Business" className="mt-3">
          <PlanGrid
            loading={loading}
            items={plans.filter((p) => p.audience === "Business")}
            onToggle={(id) => void toggle(id)}
            onEdit={openEditor}
          />
        </TabsContent>
      </Tabs>

      {/* Edit Existing Plan Dialog */}
      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && !editSaving && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Edit {editing?.audience} · {editing?.name}
            </DialogTitle>
            <DialogDescription>
              Update pricing and included features for this subscription plan.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="edit-name">Plan Name</Label>
              <Input
                id="edit-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="price">Monthly price (INR)</Label>
              <Input
                id="price"
                type="number"
                min={0}
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
                aria-invalid={Boolean(editPriceErr)}
              />
              {editPriceErr && (
                <p className="text-xs text-destructive" role="alert">
                  {editPriceErr}
                </p>
              )}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="edit-features">Features (one per line)</Label>
              <Textarea
                id="edit-features"
                rows={4}
                value={editFeatures}
                onChange={(e) => setEditFeatures(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={editSaving}
              onClick={() => setEditing(null)}
            >
              Cancel
            </Button>
            <Button
              disabled={editSaving || !editName.trim() || Boolean(editPriceErr)}
              onClick={async () => {
                if (!editing || editPriceErr) return;
                const parsedFeatures = editFeatures
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean);
                const updatedPrice = Math.max(0, Number(editPrice));
                const updatedName = editName.trim();
                setEditSaving(true);
                try {
                  const res = await adminApi.updateBillingPlan(editing.id, {
                    name: updatedName,
                    price_cents: Math.round(updatedPrice * 100),
                    features_list: parsedFeatures,
                  });
                  const mapped = mapPlanFromApi(res);
                  setPlans((prev) => prev.map((p) => (p.id === editing.id ? mapped : p)));
                  saved("Plan updated", `${editing.audience} · ${updatedName}`);
                  setEditing(null);
                } catch (err: any) {
                  toast.error("Failed to update plan", {
                    description: err?.response?.data?.detail || err?.message,
                  });
                } finally {
                  setEditSaving(false);
                }
              }}
            >
              {editSaving ? "Saving…" : "Save plan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create New Plan Dialog */}
      <Dialog open={creatingOpen} onOpenChange={(o) => !createSaving && setCreatingOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Subscription Plan</DialogTitle>
            <DialogDescription>
              Create a new Influencer or Business subscription tier.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="new-audience">Audience</Label>
                <Select
                  value={newAudience}
                  onValueChange={(v) => setNewAudience(v as "Influencer" | "Business")}
                >
                  <SelectTrigger id="new-audience">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Influencer">Influencer</SelectItem>
                    <SelectItem value="Business">Business</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="new-price">Monthly price (INR)</Label>
                <Input
                  id="new-price"
                  type="number"
                  min={0}
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  aria-invalid={Boolean(newPriceErr)}
                />
                {newPriceErr && (
                  <p className="text-xs text-destructive" role="alert">
                    {newPriceErr}
                  </p>
                )}
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="new-name">Plan Name</Label>
              <Input
                id="new-name"
                placeholder="e.g. Elite Creator, Growth Brand"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="new-features">Included Features (one per line)</Label>
              <Textarea
                id="new-features"
                rows={4}
                placeholder="Custom domain&#10;Verified badge&#10;Priority support"
                value={newFeatures}
                onChange={(e) => setNewFeatures(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={createSaving}
              onClick={() => setCreatingOpen(false)}
            >
              Cancel
            </Button>
            <Button
              disabled={createSaving || !newName.trim() || Boolean(newPriceErr)}
              onClick={async () => {
                if (!newName.trim() || newPriceErr) return;
                const featuresArr = newFeatures
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean);
                const priceNum = Math.max(0, Number(newPrice));
                setCreateSaving(true);
                try {
                  const res = await adminApi.createBillingPlan({
                    name: newName.trim(),
                    audience: newAudience.toUpperCase(),
                    price_cents: Math.round(priceNum * 100),
                    currency: "INR",
                    interval: "MONTHLY",
                    features_list: featuresArr,
                    is_active: true,
                  });
                  const created = mapPlanFromApi(res);
                  setPlans((prev) => [...prev, created]);
                  saved("Plan created", `${created.audience} · ${created.name}`);
                  setNewName("");
                  setNewFeatures("");
                  setCreatingOpen(false);
                } catch (err: any) {
                  toast.error("Failed to create plan", {
                    description: err?.response?.data?.detail || err?.message,
                  });
                } finally {
                  setCreateSaving(false);
                }
              }}
            >
              {createSaving ? "Creating…" : "Create plan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
