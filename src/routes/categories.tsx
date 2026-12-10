import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { saved } from "@/components/admin/Dialogs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  const loadCategories = useCallback(async () => {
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
      toast.error("Failed to load categories", {
        description: err?.response?.data?.detail || err?.message,
      });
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

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((c, i) => (
          <div key={c.id} className="panel flex items-center gap-3 p-3">
            <span className="num grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-xs font-bold text-muted-foreground">
              {c.order}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{c.name}</p>
              <p className="num text-xs text-muted-foreground">{c.creators} creators</p>
            </div>
            <StatusBadge value={c.status} />
            <div className="flex flex-col">
              <Button
                variant="ghost"
                size="icon"
                className="size-6"
                disabled={i === 0}
                onClick={() => void move(i, -1)}
                aria-label="Move up"
              >
                <ArrowUp className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-6"
                disabled={i === items.length - 1}
                onClick={() => void move(i, 1)}
                aria-label="Move down"
              >
                <ArrowDown className="size-3.5" />
              </Button>
            </div>
            <div className="flex flex-col items-end gap-1">
              <Switch
                checked={c.status === "active"}
                onCheckedChange={() => void toggle(c)}
                aria-label="Enabled"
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "Edit category" : "Add category"}</DialogTitle>
            <DialogDescription>
              Categories drive creator discovery, filters and campaign matching.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="catname">Category name</Label>
            <Input
              id="catname"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Street Food"
            />
          </div>
          <DialogFooter>
            <Button disabled={saving || !name.trim()} onClick={() => void save()}>
              {saving ? "Saving..." : editing ? "Save changes" : "Add category"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
