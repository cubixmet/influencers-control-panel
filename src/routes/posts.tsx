import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { AlertCircle, CheckCircle2, Eye, Film, Flag, Play, ShieldAlert, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ReasonDialog } from "@/components/admin/Dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { adminApi } from "@/lib/admin-api";

export const Route = createFileRoute("/posts")({
  head: () => ({
    meta: [
      { title: "Feed Posts Moderation — Influencers.com SaaS Manager" },
      {
        name: "description",
        content:
          "Review public Creator & Brand showcase posts, feature top collabs, or hide reported content.",
      },
    ],
  }),
  component: AdminPostsModerationPage,
});

interface AdminPostItem {
  id: string;
  moderation_status: "ACTIVE" | "FLAGGED" | "REMOVED";
  is_featured: boolean;
  is_public: boolean;
  open_reports_count: number;
  created_at: string;
  post: {
    id: string;
    post_type: string;
    caption: string;
    views_count: number;
    saves_count: number;
    author: {
      role: string;
      handle: string;
      display_name: string;
      avatar_url: string;
    };
    accepted_collaborators: Array<{
      handle: string;
      display_name: string;
    }>;
    media_items: Array<{
      id: string;
      media_type: "IMAGE" | "VIDEO";
      media_url: string;
      thumbnail_url: string;
    }>;
  };
}

function AdminPostsModerationPage() {
  const [items, setItems] = useState<AdminPostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"ALL" | "FLAGGED" | "ACTIVE" | "REMOVED">("ALL");
  const [removing, setRemoving] = useState<AdminPostItem | null>(null);
  const [previewPost, setPreviewPost] = useState<AdminPostItem | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getSocialPosts();
      setItems(Array.isArray(res?.results) ? res.results : []);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || err?.message || "Failed to load social feed posts.";
      setError(msg);
      toast.error("Failed to load social feed posts.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const handleModerate = async (
    id: string,
    payload: { moderation_status?: string; is_featured?: boolean; note?: string },
    successMsg: string,
  ) => {
    try {
      const updated = await adminApi.moderateSocialPost(id, payload);
      setItems((prev) => prev.map((item) => (item.id === id ? updated : item)));
      toast.success(successMsg);
    } catch (err) {
      toast.error("Could not update post moderation state.");
      throw err;
    }
  };

  const flaggedCount = items.filter((i) => i.moderation_status === "FLAGGED").length;
  const featuredCount = items.filter((i) => i.is_featured).length;
  const removedCount = items.filter((i) => i.moderation_status === "REMOVED").length;
  const visible = items.filter((i) => tab === "ALL" || i.moderation_status === tab);

  const previewMedia = previewPost?.post.media_items?.[0];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Feed Posts & Collab Moderation"
        description="Spotlight top Creator × Business collaborations on Explore Feed or remove flagged posts."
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
          <Button variant="outline" size="sm" onClick={() => void loadPosts()}>
            Retry
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          loading={loading}
          label="Total Showcase Posts"
          value={String(items.length)}
          icon={Film}
        />
        <StatCard
          loading={loading}
          label="Flagged / Reported"
          value={String(flaggedCount)}
          icon={ShieldAlert}
        />
        <StatCard
          loading={loading}
          label="Featured on Explore"
          value={String(featuredCount)}
          icon={Sparkles}
        />
        <StatCard
          loading={loading}
          label="Removed Posts"
          value={String(removedCount)}
          icon={Trash2}
        />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList className="flex w-full flex-nowrap justify-start overflow-x-auto sm:w-fit">
          <TabsTrigger value="ALL">All ({items.length})</TabsTrigger>
          <TabsTrigger value="FLAGGED">Flagged ({flaggedCount})</TabsTrigger>
          <TabsTrigger value="ACTIVE">Active</TabsTrigger>
          <TabsTrigger value="REMOVED">Removed ({removedCount})</TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={`psk-${i}`} className="panel flex items-center gap-4 p-4">
              <Skeleton className="size-20 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-56" />
                <Skeleton className="h-3 w-full max-w-md" />
                <Skeleton className="h-3 w-32" />
              </div>
              <Skeleton className="h-9 w-40" />
            </div>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="panel p-8 text-center text-sm text-muted-foreground">
          No showcase posts in this moderation filter.
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((item) => {
            const firstMedia = item.post.media_items?.[0];
            return (
              <div
                key={item.id}
                className="panel flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <button
                    type="button"
                    disabled={!firstMedia}
                    onClick={() => firstMedia && setPreviewPost(item)}
                    aria-label={firstMedia ? `Preview post media by @${item.post.author.handle}` : "No media"}
                    className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted disabled:cursor-default"
                  >
                    {firstMedia ? (
                      firstMedia.media_type === "VIDEO" ? (
                        <>
                          <video
                            src={firstMedia.media_url}
                            poster={firstMedia.thumbnail_url || undefined}
                            muted
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 grid place-items-center bg-black/25 text-white">
                            <Play className="size-5" />
                          </span>
                        </>
                      ) : (
                        <img
                          src={firstMedia.media_url}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      )
                    ) : null}
                  </button>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge value={item.moderation_status.toLowerCase()} />
                      {item.is_featured && <StatusBadge value="featured" />}
                      {item.open_reports_count > 0 && (
                        <Badge variant="destructive" className="text-[10px]">
                          <Flag className="mr-1 size-3" /> {item.open_reports_count} open report(s)
                        </Badge>
                      )}
                      <span className="text-xs font-semibold">
                        @{item.post.author.handle || item.post.author.display_name} (
                        {item.post.author.role})
                      </span>
                      {item.post.accepted_collaborators.length > 0 && (
                        <span className="text-xs font-medium text-primary">
                          ×{" "}
                          {item.post.accepted_collaborators
                            .map((c) => `@${c.handle || c.display_name}`)
                            .join(", ")}
                        </span>
                      )}
                    </div>

                    <p className="line-clamp-2 text-xs text-foreground">
                      {item.post.caption || "No caption"}
                    </p>
                    <p className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
                      <span>{item.post.post_type}</span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="size-3" /> {item.post.views_count} views
                      </span>
                      <span>{item.post.saves_count} saves</span>
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={item.is_featured ? "secondary" : "outline"}
                    onClick={() =>
                      void handleModerate(
                        item.id,
                        { is_featured: !item.is_featured },
                        item.is_featured ? "Removed from Featured" : "Featured on Explore Feed!",
                      ).catch(() => {})
                    }
                  >
                    <Sparkles className="size-3.5" />
                    {item.is_featured ? "Unfeature" : "Feature"}
                  </Button>
                  {item.moderation_status !== "ACTIVE" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        void handleModerate(
                          item.id,
                          { moderation_status: "ACTIVE", note: "Approved by staff" },
                          "Post restored to public feed",
                        ).catch(() => {})
                      }
                    >
                      <CheckCircle2 className="size-3.5" /> Approve / Restore
                    </Button>
                  )}
                  {item.moderation_status !== "REMOVED" && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => setRemoving(item)}
                    >
                      <Trash2 className="size-3.5" /> Remove
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ReasonDialog
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove post from feed?"
        description="Provide a moderation reason for hiding this showcase post."
        confirmLabel="Remove post"
        destructive
        onConfirm={async (reason) => {
          if (!removing) return;
          await handleModerate(
            removing.id,
            { moderation_status: "REMOVED", note: reason },
            "Post removed from public feed",
          );
        }}
      />

      <Dialog open={Boolean(previewPost)} onOpenChange={(o) => !o && setPreviewPost(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              @{previewPost?.post.author.handle || previewPost?.post.author.display_name}
            </DialogTitle>
            <DialogDescription className="line-clamp-2">
              {previewPost?.post.caption || previewPost?.post.post_type}
            </DialogDescription>
          </DialogHeader>
          {previewMedia ? (
            previewMedia.media_type === "VIDEO" ? (
              <video
                src={previewMedia.media_url}
                poster={previewMedia.thumbnail_url || undefined}
                controls
                className="max-h-[65vh] w-full rounded-md bg-black"
              />
            ) : (
              <img
                src={previewMedia.media_url}
                alt={previewPost?.post.caption || "Post media"}
                className="max-h-[65vh] w-full rounded-md object-contain"
              />
            )
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
