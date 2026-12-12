import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { AlertCircle, ArrowDown, ArrowUp, Plus } from "lucide-react";
import { toast } from "sonner";

import { EmptyState, PageHeader } from "@/components/admin/PageHeader";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Category } from "@/data/types";
import { adminApi } from "@/lib/admin-api";

export const Route = createFileRoute("/categories")({
  head: () => ({
    meta: [
      { title: "Categories — Influencers.com SaaS Manager" },
      {
        name: "description",
        content: "Manage the creator categories that power discovery across the platform.",
      },
      { property: "og:title", content: "Categories — Influencers.com SaaS Manager" },
      {
        property: "og:description",
        content: "Manage the creator categories that power discovery.",
      },
    ],
  }),
  component: CategoriesPage,
});

function CategoriesPage() {
  const [items, setItems] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getCategories();
      const list = res?.results || (Array.isArray(res) ? res : []);
      const mapped: Category[] = list.map((c: any, i: number) => ({
        id: String(c.id),
        name: c.name,
        slug: c.slug || c.name.toLowerCase().replace(/\s+/g, "-"),
        creators: c.creator_count ?? c.creators ?? 0,
        order: c.order ?? i + 1,
        status: (c.is_active === false
          ? "inactive"
          : (c.status || "active").toLowerCase()) as Category["status"],
      }));
      setItems(mapped);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || "Failed to load categories";
      setError(msg);
      toast.error("Failed to load categories", { description: msg });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const move = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    const prev = items;
    const next = [...items];
    const a = next[index]!;
    const b = next[target]!;
    next[index] = b;
    next[target] = a;
    const reindexed = next.map((c, i) => ({ ...c, order: i + 1 }));
    setItems(reindexed);

    try {
      await adminApi.reorderCategories(reindexed.map((c) => ({ id: c.id, order: c.order })));
      saved("Category order updated");
    } catch (err: any) {
      setItems(prev);
      toast.error("Failed to reorder categories", {
        description: err?.response?.data?.detail || err?.message,
      });
    }
  };

  const toggle = async (cat: Category) => {
    const nextActive = cat.status !== "active";
    const nextStatus: Category["status"] = nextActive ? "active" : "inactive";
    setItems((s) => s.map((c) => (c.id === cat.id ? { ...c, status: nextStatus } : c)));

    try {
      await adminApi.updateCategory(cat.id, { is_active: nextActive });
      saved(nextActive ? "Category enabled" : "Category disabled", cat.name);
    } catch (err: any) {
      setItems((s) => s.map((c) => (c.id === cat.id ? { ...c, status: cat.status } : c)));
      toast.error("Failed to update category", {
        description: err?.response?.data?.detail || err?.message,
      });
    }
  };

  const save = async () => {
    const value = name.trim();
    if (!value) return;
    const slug = value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    setSaving(true);
    try {
      if (editing) {
        await adminApi.updateCategory(editing.id, { name: value, slug });
        saved("Category updated", value);
      } else {
        await adminApi.createCategory({
          name: value,
          slug,
          order: items.length + 1,
        });
        saved("Category created", value);
      }
      setOpen(false);
      setEditing(null);
      setName("");
      await loadCategories();
    } catch (err: any) {
      toast.error("Failed to save category", {
        description:
          err?.response?.data?.detail ||
          err?.response?.data?.name?.[0] ||
          err?.response?.data?.slug?.[0] ||
          err?.message,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Categories"
        description="Reorder, rename and disable creator categories."
        actions={
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setName("");
              setOpen(true);
            }}
          >
            <Plus className="size-4" /> Add Category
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
          <Button variant="outline" size="sm" onClick={() => void loadCategories()}>
            Retry
          </Button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={`csk-${i}`} className="panel flex items-center gap-3 p-3">
              <Skeleton className="size-8 rounded-lg" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-6 w-14" />
            </div>
          ))}
        </div>
      ) : items.length === 0 && !error ? (
        <div className="panel">
          <EmptyState
            title="No categories yet"
            description="Create creator categories to drive discovery and campaign matching."
            action={
              <Button
                size="sm"
                onClick={() => {
                  setEditing(null);
                  setName("");
                  setOpen(true);
                }}
              >
                <Plus className="size-4" /> Add Category
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((c, i) => (
            <div key={c.id} className="panel flex flex-wrap items-center gap-2 p-3 sm:gap-3">
              <span className="num grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-xs font-bold text-muted-foreground">
                {c.order}
              </span>
              <div className="min-w-[140px] flex-1">
                <p className="truncate text-sm font-semibold">{c.name}</p>
                <p className="num text-xs text-muted-foreground">{c.creators} creators</p>
              </div>
              <StatusBadge value={c.status} />
              <div className="flex flex-col gap-0.5">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  disabled={i === 0}
                  onClick={() => void move(i, -1)}
                  aria-label={`Move ${c.name} up`}
                >
                  <ArrowUp className="size-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  disabled={i === items.length - 1}
                  onClick={() => void move(i, 1)}
                  aria-label={`Move ${c.name} down`}
                >
                  <ArrowDown className="size-4" />
                </Button>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Switch
                  checked={c.status === "active"}
                  onCheckedChange={() => void toggle(c)}
                  aria-label={`Enable ${c.name}`}
                />
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-xs"
                  onClick={() => {
                    setEditing(c);
                    setName(c.name);
                    setOpen(true);
                  }}
                >
                  Edit
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={(o) => !saving && setOpen(o)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit category" : "Add category"}</DialogTitle>
            <DialogDescription>
              Categories drive creator discovery, filters and campaign matching.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
            className="flex flex-col gap-4"
          >
            <div className="grid gap-1.5">
              <Label htmlFor="catname">
                Category name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="catname"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Street Food"
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !name.trim()}>
                {saving ? "Saving…" : editing ? "Save changes" : "Add category"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
