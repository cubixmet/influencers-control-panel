import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { CheckCircle2, Eye, Film, Flag, ShieldAlert, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/admin/PageHeader";
import { StatCard } from "@/components/admin/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  const [tab, setTab] = useState<"ALL" | "FLAGGED" | "ACTIVE" | "REMOVED">("ALL");

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getSocialPosts();
      setItems(Array.isArray(res?.results) ? res.results : []);
    } catch {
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
    } catch {
      toast.error("Could not update post moderation state.");
    }
  };

  const flaggedCount = items.filter((i) => i.moderation_status === "FLAGGED").length;
  const featuredCount = items.filter((i) => i.is_featured).length;
  const removedCount = items.filter((i) => i.moderation_status === "REMOVED").length;
  const visible = items.filter((i) => tab === "ALL" || i.moderation_status === tab);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Feed Posts & Collab Moderation"
        description="Spotlight top Creator × Business collaborations on Explore Feed or remove flagged posts."
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Showcase Posts" value={String(items.length)} icon={Film} />
        <StatCard label="Flagged / Reported" value={String(flaggedCount)} icon={ShieldAlert} />
        <StatCard label="Featured on Explore" value={String(featuredCount)} icon={Sparkles} />
        <StatCard label="Removed Posts" value={String(removedCount)} icon={Trash2} />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="ALL">All ({items.length})</TabsTrigger>
          <TabsTrigger value="FLAGGED">Flagged ({flaggedCount})</TabsTrigger>
          <TabsTrigger value="ACTIVE">Active</TabsTrigger>
          <TabsTrigger value="REMOVED">Removed ({removedCount})</TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="panel p-8 text-center text-sm text-muted-foreground">Loading posts...</div>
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
                  <div className="size-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                    {firstMedia ? (
                      firstMedia.media_type === "VIDEO" ? (
                        <video
                          src={firstMedia.media_url}
                          poster={firstMedia.thumbnail_url || undefined}
                          muted
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <img
                          src={firstMedia.media_url}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      )
                    ) : null}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          item.moderation_status === "REMOVED"
                            ? "destructive"
                            : item.moderation_status === "FLAGGED"
                              ? "outline"
                              : "secondary"
                        }
                      >
                        {item.moderation_status}
                      </Badge>
                      {item.is_featured && (
                        <Badge className="bg-amber-500/15 text-amber-700 border-amber-500/30">
                          <Sparkles className="mr-1 size-3" /> Featured
                        </Badge>
                      )}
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
                        <span className="text-xs text-primary font-medium">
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
                    <p className="flex items-center gap-3 text-[11px] text-muted-foreground">
                      <span>{item.post.post_type}</span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="size-3" /> {item.post.views_count} views
                      </span>
                      <span>{item.post.saves_count} saves</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant={item.is_featured ? "secondary" : "outline"}
                    onClick={() =>
                      void handleModerate(
                        item.id,
                        { is_featured: !item.is_featured },
                        item.is_featured ? "Removed from Featured" : "Featured on Explore Feed!",
                      )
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
                        )
                      }
                    >
                      <CheckCircle2 className="size-3.5" /> Approve / Restore
                    </Button>
                  )}
                  {item.moderation_status !== "REMOVED" && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        void handleModerate(
                          item.id,
                          { moderation_status: "REMOVED", note: "Hidden by moderator" },
                          "Post removed from public feed",
                        )
                      }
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
    </div>
  );
}
